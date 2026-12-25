"""I sei personaggi dell'app, con la stessa sagoma e la stessa faccia degli avatar (src/components/Avatar.tsx).

Sono larghi circa 2, con il centro nell'origine, e guardano verso +x. Il colore lo sceglie l'app.

    blender --background --factory-startup --python tools/models/friends.py
"""

import math
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, bezier, box, disc, drape, export, finish, flow, grid, group, lathe, loft, thick, tube  # noqa: E402
from palette import INK, WHITE  # noqa: E402

SHAPES = ("tondo", "quadro", "fiore", "fantasma", "trifoglio", "goccia")


def across(px):
    return (px - 50) / 46


def up(py):
    return (50 - py) / 46


def pillow(radius, depth, sides=48, bend=1.0):
    """Una sagoma gonfiata come un cuscino: radius(angolo) è il contorno visto da davanti."""
    rows = 12
    ring = [(max(1e-7 if 0 < i < rows else 0, math.sin(math.pi * i / rows) ** bend), -math.cos(math.pi * i / rows) * depth) for i in range(rows + 1)]
    ring[0], ring[-1] = (0, -depth), (0, depth)

    def wave(a, i):
        # Verso il centro la sagoma torna tonda: niente pieghe dove i petali si incontrano.
        near = min(1, ring[i][0] ** 1.5)
        return 0.8 + (radius(a) - 0.8) * near

    return lathe(ring, TINT, sides, wave, smooth=80).at(tilt=90)


def of_circles(circles):
    """Il contorno di più cerchi uniti, visto dal centro."""

    def radius(a):
        c, s = math.cos(a), math.sin(a)
        far = 0
        for x, y, r in circles:
            along = x * c + y * s
            off = r * r - (x * x + y * y - along * along)
            if off > 0:
                far = max(far, along + math.sqrt(off))
        return far

    return radius


def body(shape):
    if shape == "tondo":
        return ball(1, TINT, 32, 18)
    if shape == "quadro":
        return box(1.8, 1.7, 1.8, TINT, r=0.52, segments=5).at(z=-0.9)
    if shape == "fiore":
        return pillow(lambda a: 0.83 + 0.17 * abs(math.cos(4 * a)) ** 0.75, 0.72, 64, 0.85)
    if shape == "trifoglio":
        # Nel lathe girato in piedi l'angolo gira al contrario in alto: il contorno è simmetrico, basta l'altezza.
        soft = of_circles([(across(50), up(31), 0.587), (across(29), up(66), 0.587), (across(71), up(66), 0.587), (0, 0, 0.5)])
        return pillow(lambda a: soft(a), 0.7, 64, 0.85)
    if shape == "fantasma":
        dome = [(math.sin(math.pi / 2 * i / 8) * 0.87, 0.1 + math.cos(math.pi / 2 * i / 8) * 0.86) for i in range(8, -1, -1)]
        profile = [(0.6, -0.8), (0.8, -0.93), (0.9, -0.9), (0.89, -0.7), (0.88, -0.3), *dome]
        profile[-1] = (0, profile[-1][1])
        skin = lathe(profile, TINT, 40, smooth=80)
        return skin.warp(lambda p: (p.x, p.y, p.z - (0.1 * math.cos(6 * math.atan2(p.y, p.x) + math.pi) if p.z < -0.75 else 0)))
    # La goccia: tonda sotto, con la punta morbida in alto.
    profile = [(0, -0.98), (0.3, -0.945), (0.56, -0.82), (0.76, -0.6), (0.85, -0.32), (0.84, -0.06), (0.74, 0.2), (0.56, 0.46), (0.37, 0.7), (0.22, 0.88), (0.1, 0.98), (0, 1.0)]
    return lathe([tuple(p) for p in bezier([(r, 0, z) for r, z in profile], 2) for p in [(max(0, p.x), p.z)]][:-1] + [(0, 1.0)], TINT, 32, smooth=80)


def line(points, r=0.062):
    """Un tratto della faccia: gli stessi segni dell'avatar, con le punte tonde."""
    path = bezier([(x, 0, z) for x, z in points], 5)
    return tube(path, lambda u: r * (0.6 if u in (0, 1) else 1), INK, 7)


def curve(px, py, cx, cy, ex, ey):
    """Un tratto «q» dell'SVG: parte da (px, py), tira verso (cx, cy) e finisce in (ex, ey), misurati dalla partenza."""
    return [(across(px + 2 * t * (1 - t) * cx + t * t * ex), up(py + 2 * t * (1 - t) * cy + t * t * ey)) for t in (0, 0.25, 0.5, 0.75, 1)]


def dot(px, py, rx=5, ry=7, color=INK, dome=0.05):
    return disc(rx / 46 * 1.12, ry / 46 * 1.12, color, dome, 16).at(x=across(px), z=up(py))


FACES = {
    "tondo": lambda: [dot(37, 45), dot(63, 45), line(curve(36, 61, 14, 13, 28, 0))],
    "quadro": lambda: [dot(36, 44, 11, 11, WHITE, 0.05), dot(64, 44, 11, 11, WHITE, 0.05), dot(39, 45, dome=0.085), dot(67, 45, dome=0.085), line([(across(41), up(68)), (across(59), up(68))])],
    "fiore": lambda: [line(curve(32, 48, 6, -9, 12, 0)), line(curve(56, 48, 6, -9, 12, 0)), line(curve(40, 60, 10, 10, 20, 0))],
    "fantasma": lambda: [dot(37, 43), dot(63, 43), dot(50, 63, 6, 8)],
    "trifoglio": lambda: [dot(39, 47), line([(across(56), up(47)), (across(68), up(47))]), line(curve(39, 62, 12, 11, 23, -1))],
    "goccia": lambda: [line([(across(31), up(55)), (across(44), up(55))]), line([(across(56), up(55)), (across(69), up(55))]), dot(38, 60, dome=0.04), dot(63, 60, dome=0.04), line(curve(45, 76, 7, 4, 13, -2))],
}
# Dove sta la mascherina: l'altezza degli occhi, e quanto è alta.
MASKS = {"tondo": (0.14, 0.27), "quadro": (0.14, 0.27), "fiore": (0.1, 0.25), "fantasma": (0.18, 0.26), "trifoglio": (0.08, 0.25), "goccia": (-0.16, 0.26)}


def face_on(skin, shape, size, x=0, z=0, out=0.0):
    """La faccia di un personaggio su una cosa qualunque, che guarda verso -y; out la stacca un po' dalle curve strette."""
    return [drape(p.at(size=size).at(x=x, y=-out, z=z), skin) for p in FACES[shape]()]


def friend(shape):
    skin = body(shape)
    face = [drape(p, skin) for p in FACES[shape]()]
    return finish([p.at(turn=90) for p in [skin, *face]], reach=0.6)


def masked(shape):
    """Il ladro: la mascherina gira tutta intorno alla testa e si annoda dietro."""
    skin = body(shape)
    middle, half = MASKS[shape]
    twin = skin.copy()
    tree = BVHTree.FromBMesh(twin.bm)
    sides, rows = 48, []
    for v in (-1, -0.8, -0.4, 0, 0.4, 0.8, 1):
        row = []
        for i in range(sides):
            a = 2 * math.pi * i / sides - math.pi / 2
            front = max(0, -math.sin(a)) ** 0.7
            tall = half * (0.42 + 0.58 * front)
            # Un piccolo arco sopra il naso, come nelle maschere dei fumetti.
            nose = 0.1 * math.exp(-((a + math.pi / 2) / 0.16) ** 2) * (v < 0)
            z = middle + v * tall + nose
            way = Vector((math.cos(a), math.sin(a), 0))
            hit = tree.ray_cast(way * 4 + Vector((0, 0, z)), -way)[0]
            row.append(hit + way * (0.045 if abs(v) < 0.9 else 0.004))
        rows.append(row)
    mask = grid(rows, INK, closed=True, smooth=70)
    parts = [skin, mask]
    for x in (-0.285, 0.285):
        parts.append(drape(disc(0.165, 0.185, WHITE, 0.05, 20).at(x=x, z=middle + 0.01), mask))
        parts.append(drape(disc(0.082, 0.1, INK, 0.075, 14).at(x=x * 0.88, z=middle), mask))
    parts += [drape(line(curve(40, 0, 10, 9, 20, 0)).at(z=middle - half - 0.24 - up(0)), skin)]
    back = tree.ray_cast(Vector((0, 4, middle)), Vector((0, -1, 0)))[0]
    parts.append(ball(0.12, INK, 12, 8).at(x=0, y=back.y + 0.05, z=middle))
    for side in (-1, 1):
        tail = grid([[(side * (0.05 + 0.34 * u), back.y + 0.08 + 0.16 * u, middle - 0.05 - 0.34 * u + w * (0.05 + 0.08 * u)) for w in (-1, 0, 1)] for u in (0, 0.3, 0.6, 1)], INK)
        parts.append(thick(tail, 0.04))
    return finish([p.at(turn=90) for p in parts], reach=0.6)


def feet():
    """Le due scarpine di chi cammina: con size 0,3 la testa sta a 0,42 da terra."""
    shoe = loft(flow([(-0.09, 0, 0.05, 0.05), (-0.075, 0.045, 0.0, 0.1), (0, 0.062, 0, 0.115), (0.08, 0.066, 0, 0.09), (0.125, 0.045, 0.0, 0.065), (0.14, 0, 0.03, 0.03)], 2), INK, 12)
    return finish(group([shoe], y=-0.11) + group([shoe], y=0.11), reach=0.2, floor=0)


if __name__ == "__main__":
    export("friends", {**{shape: friend(shape) for shape in SHAPES}, "feet": feet()})
    # Con la mascherina ce n'è uno per file: il Ladro di caramelle scarica solo il proprio.
    for shape in SHAPES:
        export(f"mask-{shape}", {shape: masked(shape)})
