"""La locomotiva, il vagone e il gettone per l'anteprima di Trenino a gettoni (il gioco è disegnato).

Il trenino va verso +x e poggia su z = 0.

    blender --background --factory-startup --python tools/models/train.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, bezier, box, export, finish, grid, lathe, slab, tube  # noqa: E402
from palette import CREAM, INK, RED, VIOLET, WHITE, YELLOW  # noqa: E402

GOLD, GOLD_DARK = "#ffd43b", "#e8a91c"


def wheel(x, y, r):
    """Una ruota in piedi, con il cerchione giallo verso fuori."""
    h = 0.045
    tire = lathe([(r * 0.4, -h), (r * 0.88, -h), (r, -h * 0.5), (r, h * 0.5), (r * 0.88, h), (r * 0.66, h), (r * 0.6, h * 0.6), (r * 0.3, h * 0.8), (0, h * 1.2)], VIOLET, 20, smooth=45)
    tire.paint(YELLOW, lambda c, n: c.z > 0 and math.hypot(c.x, c.y) < r * 0.62)
    return tire.at(tilt=90 if y < 0 else -90).at(x=x, y=y, z=r)


def loco():
    parts = [box(0.8, 0.4, 0.12, VIOLET, r=0.03).at(z=0.13)]
    # La caldaia tonda, con gli anelli e il muso.
    boiler = lathe([(0.19, 0), (0.205, 0.02), (0.205, 0.31), (0.19, 0.35), (0.13, 0.375), (0, 0.38)], TINT, 28, smooth=60).at(lean=90)
    parts.append(boiler.at(x=0.0, z=0.415))
    for x in (0.1, 0.27):
        parts.append(tube([(x, 0.208 * math.cos(a), 0.415 + 0.208 * math.sin(a)) for a in (2 * math.pi * i / 28 for i in range(28))], 0.016, YELLOW, 7, closed=True))
    parts.append(lathe([(0.088, 0), (0.092, 0.03), (0.08, 0.05), (0, 0.055)], YELLOW, 18).at(lean=90).at(x=0.362, z=0.415))
    parts.append(lathe([(0.06, 0), (0.05, 0.02), (0, 0.032)], WHITE, 16).at(lean=90).at(x=0.408, z=0.415))
    # Il fumaiolo a imbuto e la cupola.
    parts.append(lathe([(0.075, 0), (0.06, 0.04), (0.055, 0.16), (0.11, 0.27), (0.12, 0.3), (0.12, 0.34), (0.09, 0.345), (0.075, 0.3), (0, 0.29)], VIOLET, 22, smooth=45).at(x=0.22, z=0.6))
    parts.append(lathe([(0.07, 0), (0.07, 0.05), (0.05, 0.085), (0, 0.1)], YELLOW, 18).at(x=0.045, z=0.6))
    # La cabina aperta: chi guida ci sta seduto dentro.
    n = 36

    def rounded(a, k=1.0):
        c, s = math.cos(a), math.sin(a)
        return -0.2 + math.copysign(abs(c) ** 0.45, c) * 0.225 * k, math.copysign(abs(s) ** 0.45, s) * 0.275 * k

    walls = [(0.96, 0.2), (1.0, 0.23), (1.0, 0.56)]
    parts.append(grid([[(*rounded(2 * math.pi * i / n, k), z) for i in range(n)] for k, z in walls], TINT, closed=True, smooth=50))
    parts.append(tube([(*rounded(2 * math.pi * i / n), 0.575) for i in range(n)], 0.032, CREAM, 8, closed=True))
    floor = [[(*rounded(2 * math.pi * i / n, k), 0.52) for i in range(n)] for k in (0.98, 0.02)]
    parts.append(grid(floor, INK, closed=True))
    # Il paraurti e le ruote.
    parts.append(slab(0.11, 0.52, 0.13, RED, corner=0.05, r=0.025).at(x=0.4, z=0.08))
    parts += [wheel(x, y, r) for x, r in ((-0.22, 0.155), (0.17, 0.115)) for y in (-0.265, 0.265)]
    return finish(parts, reach=0.22, floor=0)


def wagon():
    parts = [box(0.92, 0.12, 0.07, VIOLET, r=0.02).at(z=0.13), box(0.62, 0.38, 0.09, VIOLET, r=0.025).at(z=0.14)]
    n = 40

    def rounded(a, k=1.0):
        c, s = math.cos(a), math.sin(a)
        return math.copysign(abs(c) ** 0.4, c) * 0.335 * k, math.copysign(abs(s) ** 0.4, s) * 0.26 * k

    rows = [(0.02, 0.21), (0.84, 0.21), (0.9, 0.235), (1.04, 0.5)]
    tub = grid([[(*rounded(2 * math.pi * i / n, k), z) for i in range(n)] for k, z in rows], TINT, closed=True, smooth=50)
    inside = grid([[(*rounded(2 * math.pi * i / n, k), z) for i in range(n)] for k, z in ((1.0, 0.5), (0.9, 0.33), (0.02, 0.32))], INK, closed=True, smooth=50)
    parts += [tub, inside, tube([(*rounded(2 * math.pi * i / n, 1.03), 0.5) for i in range(n)], 0.032, CREAM, 8, closed=True)]
    parts += [wheel(x, y, 0.12) for x in (-0.2, 0.2) for y in (-0.25, 0.25)]
    return finish(parts, reach=0.22, floor=0)


def coin():
    """Il gettone, in piedi verso -y, con le mosse che dà (TOKEN_MOVES in shared/train.ts)."""
    body = lathe([(0, -0.045), (0.23, -0.045), (0.25, -0.06), (0.29, -0.06), (0.315, -0.035), (0.315, 0.035), (0.29, 0.06), (0.25, 0.06), (0.23, 0.045), (0, 0.045)], GOLD, 36, smooth=40)
    body.paint(GOLD_DARK, lambda c, n: math.hypot(c.x, c.y) < 0.232)
    body.at(tilt=90)
    parts = [body]
    for turn in (0, 180):
        plus = [[(-0.165, 0, 0), (-0.035, 0, 0)], [(-0.1, 0, -0.065), (-0.1, 0, 0.065)]]
        three = bezier([(0.02, 0, 0.09), (0.085, 0, 0.115), (0.135, 0, 0.06), (0.07, 0, 0.005), (0.145, 0, -0.055), (0.085, 0, -0.12), (0.01, 0, -0.085)], 4)
        for path in [*plus, three]:
            parts.append(tube(path, 0.026, WHITE, 8).at(y=-0.05).at(turn=turn))
            parts += [ball(0.026, WHITE, 8, 6).at(x=p[0], y=-0.05, z=p[2]).at(turn=turn) for p in (path[0], path[-1])]
    return finish(parts, reach=0.06)


export("loco", {"loco": loco(), "wagon": wagon(), "coin": coin()})
