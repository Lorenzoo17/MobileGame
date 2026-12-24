"""Attrezzi comuni per costruire i modelli 3D dell'app con Blender.

Ogni gioco ha il suo file (ferry.py, ...), che compone le parti e chiama `export`.
Si lancia senza aprire la finestra di Blender:

    blender --background --factory-startup --python tools/models/ferry.py

Qui dentro l'alto è +z e chi guarda sta verso -y; nel file .glb l'alto diventa +y e chi guarda sta verso +z.
"""

import json
import math
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon  # noqa: F401  (comodo nei modelli)

OUT = Path(__file__).resolve().parents[2] / "src/features/play/scene/models"

# La stessa luce di scene/Toon.tsx, in coordinate di Blender.
SUN = Vector((-4, -5, 8)).normalized()
# Il colore delle ombre: viola, mai grigio.
SHADE = (0.42, 0.34, 0.66)
# Le facce di questo colore prendono la tinta scelta dall'app (per esempio lo scafo di ogni giocatore).
TINT = "tint"


def linear(color):
    if color == TINT:
        return (1.0, 1.0, 1.0)
    rgb = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)


class Part:
    """Un pezzo di modello: una maglia e un colore per faccia."""

    def __init__(self, verts, faces, color, smooth=40):
        self.bm = bmesh.new()
        made = [self.bm.verts.new(v) for v in verts]
        self.colors = []
        slot = self.bm.faces.layers.int.new("paint")
        for face in faces:
            made_face = self.bm.faces.new([made[i] for i in face])
            made_face[slot] = self._slot(color)
        self.smooth = smooth
        self.bm.normal_update()

    def _slot(self, color):
        if color not in self.colors:
            self.colors.append(color)
        return self.colors.index(color)

    def paint(self, color, where):
        """Colora le facce per cui `where(centro, normale)` è vero."""
        slot = self.bm.faces.layers.int["paint"]
        for face in self.bm.faces:
            if where(face.calc_center_median(), face.normal):
                face[slot] = self._slot(color)
        return self

    def bevel(self, radius, segments=2, angle=30):
        edges = [e for e in self.bm.edges if e.is_manifold and e.calc_face_angle(0) > math.radians(angle)]
        bmesh.ops.bevel(
            self.bm, geom=edges, offset=radius, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True
        )
        self.bm.normal_update()
        return self

    def cut(self, length):
        """Infittisce i lati lunghi, perché le ombre cotte nei vertici abbiano dove posarsi."""
        for _ in range(4):
            long = [e for e in self.bm.edges if e.calc_length() > length]
            if not long:
                break
            bmesh.ops.subdivide_edges(self.bm, edges=long, cuts=1, use_grid_fill=True)
        self.bm.normal_update()
        return self

    def warp(self, move):
        for v in self.bm.verts:
            v.co = Vector(move(v.co.copy()))
        self.bm.normal_update()
        return self

    def at(self, x=0, y=0, z=0, turn=0, tilt=0, lean=0, size=1):
        """Sposta il pezzo. turn gira attorno all'alto, tilt verso chi guarda, lean di lato (in gradi)."""
        size = (size,) * 3 if isinstance(size, (int, float)) else size
        turns = Matrix.Rotation(math.radians(turn), 4, "Z")
        turns @= Matrix.Rotation(math.radians(tilt), 4, "X") @ Matrix.Rotation(math.radians(lean), 4, "Y")
        self.bm.transform(Matrix.Translation((x, y, z)) @ turns @ Matrix.Diagonal((*size, 1)))
        if size[0] * size[1] * size[2] < 0:
            bmesh.ops.reverse_faces(self.bm, faces=self.bm.faces[:])
        self.bm.normal_update()
        return self

    def copy(self):
        twin = object.__new__(Part)
        twin.bm, twin.colors, twin.smooth = self.bm.copy(), list(self.colors), self.smooth
        return twin


def box(w, d, h, color, r=0.04, segments=2, cut=None):
    """Scatola con gli spigoli tondi, appoggiata su z = 0."""
    x, y = w / 2, d / 2
    verts = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    part = Part(verts, faces, color)
    if cut:
        part.cut(cut)
    return part.bevel(r, segments) if r else part


def slab(w, d, h, color, corner=0.1, r=0.03, turns=5, segments=2):
    """Lastra dagli angoli ben tondi, appoggiata su z = 0."""
    outline = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(turns):
            a = math.pi / 2 * (q + i / (turns - 1))
            outline.append((sx * (w / 2 - corner) + math.cos(a) * corner, sy * (d / 2 - corner) + math.sin(a) * corner))
    n = len(outline)
    verts = [(x, y, 0) for x, y in outline] + [(x, y, h) for x, y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return Part(verts, faces, color, smooth=50).bevel(r, segments, angle=50)


def lathe(profile, color, sides=18, wave=None, smooth=50):
    """Fa girare un profilo [(raggio, altezza), ...] dal basso in alto. wave(angolo, i) allarga o stringe il raggio."""
    verts, faces, rings = [], [], []
    for i, (radius, height) in enumerate(profile):
        if radius < 1e-6:
            rings.append([len(verts)] * sides)
            verts.append((0, 0, height))
            continue
        rings.append(list(range(len(verts), len(verts) + sides)))
        for s in range(sides):
            a = 2 * math.pi * s / sides
            k = radius * (wave(a, i) if wave else 1)
            verts.append((math.cos(a) * k, math.sin(a) * k, height))
    for low, high in zip(rings, rings[1:]):
        for s in range(sides):
            n = (s + 1) % sides
            face = [low[s], low[n], high[n], high[s]]
            faces.append(tuple(dict.fromkeys(face)))
    if profile[0][0] > 1e-6:
        faces.append(tuple(reversed(rings[0])))
    if profile[-1][0] > 1e-6:
        faces.append(tuple(rings[-1]))
    return Part(verts, faces, color, smooth)


def ball(r, color, sides=14, rows=8, squash=1.0):
    ring = [(math.sin(math.pi * i / rows) * r, -math.cos(math.pi * i / rows) * r * squash) for i in range(rows + 1)]
    ring[0], ring[-1] = (0, ring[0][1]), (0, ring[-1][1])
    return lathe(ring, color, sides, smooth=80)


def tube(path, radius, color, sides=8, closed=False, smooth=60):
    """Un tubo lungo un percorso; radius può essere un numero o una funzione della posizione da 0 a 1."""
    points = [Vector(p) for p in path]
    n = len(points)
    size = radius if callable(radius) else (lambda _: radius)
    verts, faces = [], []
    side = None
    for i, p in enumerate(points):
        ahead = points[(i + 1) % n] if closed or i < n - 1 else p
        behind = points[i - 1] if closed or i > 0 else p
        along = (ahead - behind).normalized()
        if side is None:
            side = along.cross(Vector((0, 0, 1)) if abs(along.z) < 0.9 else Vector((0, 1, 0))).normalized()
        side = (side - along * side.dot(along)).normalized()
        up = along.cross(side)
        r = size(i / max(1, n - 1))
        for s in range(sides):
            a = 2 * math.pi * s / sides
            verts.append(p + (side * math.cos(a) + up * math.sin(a)) * r)
    for i in range(n if closed else n - 1):
        for s in range(sides):
            t, j = (s + 1) % sides, (i + 1) % n
            faces.append((i * sides + s, i * sides + t, j * sides + t, j * sides + s))
    if not closed:
        faces.append(tuple(reversed(range(sides))))
        faces.append(tuple(range((n - 1) * sides, n * sides)))
    part = Part(verts, faces, color, smooth)
    bmesh.ops.recalc_face_normals(part.bm, faces=part.bm.faces[:])
    return part


def grid(rows, color, closed=False, smooth=60):
    """Una pelle tesa fra file di punti, tutte lunghe uguali."""
    width = len(rows[0])
    verts = [p for row in rows for p in row]
    faces = []
    for i in range(len(rows) - 1):
        for j in range(width if closed else width - 1):
            k = (j + 1) % width
            faces.append((i * width + j, i * width + k, (i + 1) * width + k, (i + 1) * width + j))
    return Part(verts, faces, color, smooth)


def thick(part, depth):
    """Dà spessore a una pelle: la seconda faccia sta `depth` più in basso, lungo la normale."""
    bmesh.ops.solidify(part.bm, geom=part.bm.faces[:], thickness=depth)
    bmesh.ops.recalc_face_normals(part.bm, faces=part.bm.faces[:])
    part.bm.normal_update()
    return part


def group(parts, **where):
    return [p.copy().at(**where) for p in parts]


# --- Dalle parti al modello finito ---


def _corners(part):
    """Le facce a triangoli: per ogni angolo la posizione, la normale morbida e il colore."""
    mesh = bpy.data.meshes.new("pezzo")
    bmesh.ops.triangulate(part.bm, faces=part.bm.faces[:])
    limit = math.radians(part.smooth)
    for face in part.bm.faces:
        face.smooth = True
    for edge in part.bm.edges:
        edge.smooth = not edge.is_manifold or edge.calc_face_angle(0) < limit
    slot = part.bm.faces.layers.int["paint"]
    paints = [part.colors[f[slot]] for f in part.bm.faces]
    part.bm.to_mesh(mesh)
    # Le facce grandi contano di più: sugli smussi la luce scorre morbida e il piano resta piano.
    weight = {}
    sums = [Vector() for _ in range(len(mesh.loops))]
    fans = _fans(mesh)
    for loops in fans:
        total = Vector()
        for loop, poly in loops:
            total += mesh.polygons[poly].normal * mesh.polygons[poly].area
        for loop, _ in loops:
            sums[loop] = total.normalized() if total.length > 1e-12 else mesh.polygons[0].normal
    corners = []
    for poly in mesh.polygons:
        for loop in poly.loop_indices:
            corners.append((mesh.vertices[mesh.loops[loop].vertex_index].co.copy(), sums[loop], paints[poly.index]))
    bpy.data.meshes.remove(mesh)
    return corners


def _fans(mesh):
    """Gli angoli attorno a un vertice che non sono divisi da uno spigolo vivo."""
    edge_polys = {}
    for poly in mesh.polygons:
        for loop in poly.loop_indices:
            edge_polys.setdefault(mesh.loops[loop].edge_index, []).append(poly.index)
    at_vertex = {}
    for poly in mesh.polygons:
        for loop in poly.loop_indices:
            at_vertex.setdefault(mesh.loops[loop].vertex_index, []).append((loop, poly.index))
    vertex_edges = {}
    for edge in mesh.edges:
        for v in edge.vertices:
            vertex_edges.setdefault(v, []).append(edge)
    fans = []
    for vertex, loops in at_vertex.items():
        group_of = {poly: poly for _, poly in loops}

        def root(p):
            while group_of[p] != p:
                p = group_of[p]
            return p

        for edge in vertex_edges[vertex]:
            polys = edge_polys.get(edge.index, [])
            if not edge.use_edge_sharp and len(polys) == 2:
                group_of[root(polys[0])] = root(polys[1])
        split = {}
        for loop, poly in loops:
            split.setdefault(root(poly), []).append((loop, poly))
        fans.extend(split.values())
    return fans


def _hemisphere(count):
    golden = math.pi * (3 - math.sqrt(5))
    out = []
    for i in range(count):
        r = math.sqrt((i + 0.5) / count)
        out.append((math.cos(i * golden) * r, math.sin(i * golden) * r, math.sqrt(max(0, 1 - r * r))))
    return out


RAYS = _hemisphere(56)


def finish(parts, reach=0.5, sun=0.0, floor=None):
    """Unisce le parti e cuoce nei vertici le ombre degli angoli; con sun > 0 anche quella portata dal sole."""
    corners = [c for part in parts for c in _corners(part)]
    points = [c[0] for c in corners]
    tris = [(i, i + 1, i + 2) for i in range(0, len(points), 3)]
    tree = BVHTree.FromPolygons(points, tris)
    cache, out = {}, []
    for position, normal, paint in corners:
        key = tuple(round(v, 4) for v in (*position, *normal))
        if key not in cache:
            side = normal.orthogonal().normalized()
            up = normal.cross(side)
            start = position + normal * 0.012
            open_ = 0.0
            for x, y, z in RAYS:
                ray = side * x + up * y + normal * z
                _, _, _, far = tree.ray_cast(start, ray, reach)
                if far is None and floor is not None and ray.z < 0:
                    drop = (start.z - floor) / -ray.z
                    far = drop if 0 <= drop < reach else None
                open_ += 1 if far is None else (far / reach) ** 1.5 * 0.8
            light = open_ / len(RAYS)
            if sun and normal.dot(SUN) > 0:
                around = [SUN, (SUN + side * 0.09).normalized(), (SUN - side * 0.09).normalized(), (SUN + up * 0.09).normalized(), (SUN - up * 0.09).normalized()]
                hit = sum(tree.ray_cast(start, ray, 4)[0] is not None for ray in around) / len(around)
                light *= 1 - hit * sun
            cache[key] = light
        out.append((position, normal, paint, cache[key]))
    # I triangoli sepolti dentro altri pezzi non li vede nessuno.
    kept = []
    for i in range(0, len(out), 3):
        if max(c[3] for c in out[i : i + 3]) > 0.015:
            kept.extend(out[i : i + 3])
    return kept


SCALE = 1 / 8192  # posizioni intere a 16 bit: da -4 a +4, passo di un decimillesimo


def export(name, models):
    """Scrive tutti i modelli di un gioco in un solo .glb compatto (posizioni a 16 bit, normali e colori a 8)."""
    blob, views, accessors, meshes, nodes = bytearray(), [], [], [], []

    def add(data, target, **accessor):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
        if "stride" in accessor:
            views[-1]["byteStride"] = accessor.pop("stride")
        blob.extend(data)
        accessors.append({"bufferView": len(views) - 1, **accessor})
        return len(accessors) - 1

    for label, corners in models.items():
        index, order, faces = {}, [], []
        for position, normal, paint, light in corners:
            k = max(0.0, min(1.0, light))
            base = linear(paint)
            rgb = [round(255 * min(1, b * (s + (1 - s) * k))) for b, s in zip(base, SHADE)]
            x, y, z = position
            nx, ny, nz = normal
            item = (
                (round(x / SCALE), round(z / SCALE), round(-y / SCALE)),
                (round(nx * 127), round(nz * 127), round(-ny * 127)),
                (*rgb, 0 if paint == TINT else 255),
            )
            if item not in index:
                index[item] = len(order)
                order.append(item)
            faces.append(index[item])
        slim = [f for i in range(0, len(faces), 3) for f in faces[i : i + 3] if len(set(faces[i : i + 3])) == 3]
        spots = [i[0] for i in order]
        low, high = [min(s[a] for s in spots) for a in range(3)], [max(s[a] for s in spots) for a in range(3)]
        assert max(map(abs, low + high)) < 32767 and len(order) < 65535, label
        position = add(b"".join(struct.pack("<hhhxx", *s) for s in spots), 34962, stride=8, componentType=5122, count=len(order), type="VEC3", min=low, max=high)
        normal = add(b"".join(struct.pack("<bbbx", *i[1]) for i in order), 34962, stride=4, componentType=5120, normalized=True, count=len(order), type="VEC3")
        color = add(b"".join(struct.pack("<BBBB", *i[2]) for i in order), 34962, stride=4, componentType=5121, normalized=True, count=len(order), type="VEC4")
        faces_ = add(struct.pack(f"<{len(slim)}H", *slim), 34963, componentType=5123, count=len(slim), type="SCALAR")
        meshes.append({"name": label, "primitives": [{"attributes": {"POSITION": position, "NORMAL": normal, "COLOR_0": color}, "indices": faces_}]})
        nodes.append({"name": label, "mesh": len(meshes) - 1, "scale": [SCALE] * 3})
        print(f"  {label}: {len(order)} vertici, {len(slim) // 3} triangoli")

    while len(blob) % 4:
        blob.append(0)
    doc = {
        "asset": {"version": "2.0", "generator": "tools/models/kit.py"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.glb"
    path.write_bytes(
        struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(text) + 8 + len(blob))
        + struct.pack("<I4s", len(text), b"JSON") + text
        + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob)
    )
    print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB")
