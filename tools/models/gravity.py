"""L'anteprima di La casa sottosopra: una casetta della fiera a testa in giù, e chi ci corre sopra.

    blender --background --factory-startup --python tools/models/gravity.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from friends import body, face_on  # noqa: E402
from kit import ball, box, export, finish, lathe, plate, slab, tube  # noqa: E402
from palette import CORAL, CREAM, INK, MINT, SKY, VIOLET, YELLOW  # noqa: E402


def house():
    """La casetta in piedi, con la base a z = 0: la capovolge l'app."""
    walls = slab(1.5, 1.3, 1.15, CREAM, corner=0.12, r=0.04)
    walls.warp(lambda v: (v.x * (1 + 0.1 * v.z), v.y * (1 + 0.1 * v.z), v.z))
    parts = [walls, slab(1.62, 1.42, 0.16, VIOLET, corner=0.14, r=0.04)]
    # Il tetto a due falde, un po' insellato, a file di tegole.
    for row in range(5):
        k = row / 5
        wide = 2.05 * (1 - k * 0.12)
        for s in (-1, 1):
            tile = box(wide, 0.36, 0.11, CORAL if row % 2 else "#e8604f", r=0.04)
            parts.append(tile.at(tilt=-s * 44).at(y=s * (0.86 - row * 0.19), z=1.12 + row * 0.185))
    parts.append(tube([(-0.92, 0, 2.08), (0, 0, 2.02), (0.92, 0, 2.08)], 0.09, YELLOW, 10))
    for s in (-1, 1):
        parts.append(plate([(-0.7, 0), (0.7, 0), (0, 0.86)], 0.1, CREAM, r=0.02).at(tilt=90).at(turn=90).at(x=s * 0.78 - 0.05, z=1.12))
        parts.append(ball(0.15, YELLOW, 14, 8).at(size=(0.45, 1, 1)).at(x=s * 0.85, z=1.45))
    parts.append(box(0.3, 0.3, 0.8, VIOLET, r=0.05).at(x=0.5, y=0.35, z=1.55))
    parts.append(slab(0.42, 0.42, 0.12, YELLOW, corner=0.08, r=0.03).at(x=0.5, y=0.35, z=2.32))
    # La porta tonda e le due finestre accese.
    door = [(-0.24, 0), (0.24, 0), (0.24, 0.46)] + [(0.24 * math.cos(a), 0.46 + 0.24 * math.sin(a)) for a in (math.pi * i / 10 for i in range(1, 10))] + [(-0.24, 0.46)]
    parts.append(plate([(x * 1.28, y * 1.12) for x, y in door], 0.08, VIOLET, r=0.02).at(tilt=90).at(y=-0.66, z=0.14))
    parts.append(plate(door, 0.08, MINT, r=0.02).at(tilt=90).at(y=-0.7, z=0.14))
    parts.append(ball(0.045, YELLOW, 10, 6).at(x=0.13, y=-0.79, z=0.5))
    for s in (-1, 1):
        parts.append(slab(0.4, 0.44, 0.08, VIOLET, corner=0.12, r=0.02).at(tilt=90).at(x=s * 0.53, y=-0.68, z=0.68))
        parts.append(slab(0.29, 0.33, 0.08, "#ffe08a", corner=0.09, r=0.02).at(tilt=90).at(x=s * 0.53, y=-0.71, z=0.68))
        parts.append(box(0.04, 0.03, 0.33, VIOLET, r=0.008).at(x=s * 0.53, y=-0.8, z=0.52))
    return finish(parts, reach=0.4)


def runner():
    head = body("goccia")
    head.paint(SKY, lambda c, n: True)
    parts = [p.at(size=0.4).at(z=0.55) for p in [head, *face_on(head, "goccia", 1)]]
    for s in (-1, 1):
        parts.append(tube([(s * 0.13, 0, 0.24), (s * 0.17, -0.02, 0.05)], 0.05, INK, 8))
    return finish(parts, reach=0.25)


def coin():
    parts = [lathe([(0, -0.05), (0.24, -0.05), (0.28, 0), (0.24, 0.05), (0, 0.05)], YELLOW, 24, smooth=35).at(tilt=90)]
    for s in (-1, 1):
        parts.append(lathe([(0, 0), (0.16, 0), (0.15, 0.025), (0, 0.025)], "#ef8f1c", 18).at(tilt=90 * s).at(y=-s * 0.05))
    return finish(parts, reach=0.15)


export("gravitypreview", {"house": house(), "runner": runner(), "coin": coin()})
