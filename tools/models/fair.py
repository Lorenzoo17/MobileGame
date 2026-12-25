"""Le cose della fiera che fanno da contorno a più di un gioco: l'albero, il chioschetto, i ciuffi d'erba.

    blender --background --factory-startup --python tools/models/fair.py
"""

import math
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, box, export, finish, lathe, slab, tube  # noqa: E402
from palette import CREAM, GRASS_DARK, INK, LEAF, LEAF_LIGHT, WHITE, WOOD, WOOD_DARK, WOOD_LIGHT, YELLOW  # noqa: E402


def puffs(r, color, light, count=11, bump=0.3, sides=26, rows=16, squash=0.94, turn=0.0):
    """Una chioma a sbuffi: una sola pelle che si gonfia, non tante palle una dentro l'altra."""
    golden = math.pi * (3 - math.sqrt(5))
    tops = []
    for i in range(count):
        z = 1 - 2 * (i + 0.5) / count
        w = math.sqrt(1 - z * z)
        tops.append(Vector((math.cos(i * golden + turn) * w, math.sin(i * golden + turn) * w, z)))

    def puff(p):
        way = p.normalized()
        near = max(way.dot(t) for t in tops)
        return p * (1 - bump + bump * max(0, (near - 0.45) / 0.55) ** 0.6)

    crown = ball(r, color, sides, rows, squash).warp(puff)
    crown.smooth = 60
    return crown.paint(light, lambda c, n: c.z > r * 0.34 and n.z > 0.45)


def tree():
    trunk = lathe([(0.13, 0), (0.1, 0.06), (0.078, 0.18), (0.075, 0.42)], WOOD_DARK, 10)
    return finish([trunk, puffs(0.5, LEAF, LEAF_LIGHT).at(z=0.74)], reach=0.4, sun=0.35, floor=0)


def tuft():
    blades = [
        lathe([(0.034, 0), (0.03, 0.06), (0, 0.17)], GRASS_DARK, 6).at(turn=t, lean=s) for t, s in ((0, 0), (20, 27), (200, 25), (110, 22), (290, 24))
    ]
    return finish(blades, reach=0.15, floor=0)


def flower():
    parts = [tube([(0, 0, 0), (0.01, 0, 0.1)], 0.014, GRASS_DARK, 5)]
    parts.append(lathe([(0.03, 0.1), (0.075, 0.115), (0.07, 0.135), (0.02, 0.14)], TINT, 20, lambda a, i: 1 + 0.28 * math.cos(5 * a)))
    parts.append(ball(0.032, YELLOW, 8, 5, 0.6).at(z=0.142))
    return finish(parts, reach=0.12, floor=0)


def scallops(w, d, z, drop, count_w, count_d, colors, thickness=0.03):
    """Il bordo a festoni di una tenda, su tutti e quattro i lati."""
    parts = []
    for turn, long, deep, count in ((0, w, d, count_w), (180, w, d, count_w), (90, d, w, count_d), (270, d, w, count_d)):
        size = long / count
        for i in range(count):
            half = lathe([(0, 0), (0.5, 0), (0.5, 1), (0, 1)], colors[i % 2], 12, smooth=30)
            half.warp(lambda p: (p.x, min(p.y, 0.12), p.z))
            half.at(size=(size, drop * 2, thickness)).at(tilt=90)
            half.warp(lambda p: (p.x, p.y, p.z - drop * 0.24))
            parts.append(half.at(x=(i + 0.5) * size - long / 2, y=-deep / 2 + thickness / 2).at(turn=turn).at(z=z))
    return parts


def kiosk():
    """Il chioschetto: il banco di legno, la finestra aperta e la tenda a spicchi della tinta scelta."""
    parts = [box(1.02, 0.82, 0.07, WOOD_DARK, r=0.02), box(0.96, 0.76, 0.36, CREAM, r=0.03, cut=0.2).at(z=0.05)]
    for x in (-0.32, 0, 0.32):
        parts.append(box(0.2, 0.02, 0.2, WOOD_LIGHT, r=0.008, segments=1).at(x=x, y=-0.385, z=0.13))
    parts.append(slab(1.08, 0.9, 0.06, WOOD, corner=0.05, r=0.02).at(z=0.4))
    parts.append(box(0.9, 0.5, 0.4, INK, r=0.02).at(y=0.1, z=0.44))
    for x in (-0.44, 0.44):
        for y in (-0.36, 0.34):
            parts.append(box(0.07, 0.07, 0.4, WHITE, r=0.015, segments=1).at(x=x, y=y, z=0.44))
    # La tenda: un tetto a padiglione appena concavo, uno spicchio sì e uno no.
    sides, rows = 32, ((0.0, 0.0), (0.0, 0.05), (0.3, 0.17), (0.62, 0.33), (0.86, 0.47), (1.0, 0.56))
    w, d = 1.2, 1.02
    verts, faces = [], []

    def rim(a):
        c, s = math.cos(a), math.sin(a)
        k = 1 / max(abs(c), abs(s))
        return c * k * w / 2, s * k * d / 2

    from kit import Part

    for t, z in rows:
        for i in range(sides):
            x, y = rim(2 * math.pi * (i + 0.5) / sides)
            verts.append((x * (1 - t) * 0.985 + x * 0.015, y * (1 - t) * 0.985 + y * 0.015, 0.84 + z))
    for r in range(len(rows) - 1):
        for i in range(sides):
            k = (i + 1) % sides
            faces.append((r * sides + i, r * sides + k, (r + 1) * sides + k, (r + 1) * sides + i))
    faces.append(tuple(reversed(range(sides))))
    roof = Part(verts, faces, TINT, 50)
    roof.paint(CREAM, lambda c, n: n.z > -0.5 and math.floor((math.atan2(c.y / d, c.x / w) + math.pi) / (math.pi / 8) + 0.5) % 2)
    parts.append(roof)
    parts += scallops(w, d, 0.87, 0.1, 6, 6, (TINT, CREAM))
    parts.append(ball(0.085, YELLOW, 12, 8).at(z=1.44))
    return finish(parts, reach=0.4, sun=0.35, floor=0)


def crate():
    parts = [box(0.74, 0.74, 0.66, WOOD, r=0.02).at(z=0.04)]
    for z in (0.0, 0.6):
        for turn in (0, 90, 180, 270):
            parts.append(box(0.86, 0.1, 0.13, WOOD_DARK, r=0.025).at(y=-0.38, z=z).at(turn=turn))
    for turn in (45, 135, 225, 315):
        parts.append(box(0.13, 0.13, 0.72, WOOD_DARK, r=0.03).at(turn=-45).at(x=0.52).at(turn=turn).at(z=0.005))
    for turn in (0, 90, 180, 270):
        # Una tavola di traverso su ogni fianco, e le assi in piedi.
        parts.append(box(0.8, 0.045, 0.11, WOOD_LIGHT, r=0.015, segments=1).at(z=-0.055).at(lean=-34).at(y=-0.385, z=0.365).at(turn=turn))
    for x in (-0.24, 0, 0.24):
        parts.append(box(0.215, 0.7, 0.05, WOOD_LIGHT if x else "#dca56c", r=0.018, segments=1).at(x=x, z=0.68))
    return finish(parts, reach=0.3, sun=0.3, floor=0)


if __name__ == "__main__":
    export("fair", {"tree": tree(), "kiosk": kiosk(), "tuft": tuft(), "flower": flower()})
