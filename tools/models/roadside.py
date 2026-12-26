"""I modelli di Strada libera: la macchina, gli ostacoli e quello che c'è ai lati della strada. Se ne vedono tanti insieme,
quindi pochi triangoli.

Un'unità è un metro, una corsia è larga 2,6. Tutto poggia a terra con il centro nell'origine; i veicoli vanno verso +y,
cioè lontano da chi guarda, il resto guarda verso -y. La macchina di chi gioca non ha nessuno al volante: ce lo mette l'app.

    blender --background --factory-startup --python tools/models/roadside.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, box, export, finish, grid, lathe, loft, plate, slab, star_outline, thick, tube  # noqa: E402
from palette import CREAM, INK, LEAF, LEAF_LIGHT, MINT, ORANGE, PINK, RED, SKY, STEEL, VIOLET, WHITE, WOOD, WOOD_DARK, YELLOW  # noqa: E402

GLOW = "#fff1a8"


def wheel(r=0.42, wide=0.34):
    """Una ruota da sola, con il centro nell'origine e l'asse lungo x: la fa girare l'app (WHEELS, in RoadScene.tsx).
    I tasselli e i raggi a due colori servono a vedere che gira."""
    h = wide / 2
    side = [(0, h), (r * 0.5, h * 0.92), (r * 0.58, h), (r * 0.9, h)]
    tire = lathe([*[(a, -b) for a, b in side], (r, -h * 0.55), (r, h * 0.55), *reversed(side)], VIOLET, 16, smooth=30)
    turn = lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi / n))  # noqa: E731
    tire.paint("#7e70bd", lambda c, n: math.hypot(c.x, c.y) > r * 0.92 and turn(c, 16) % 2 == 0)
    tire.paint(CREAM, lambda c, n: math.hypot(c.x, c.y) < r * 0.55)
    tire.paint(RED, lambda c, n: math.hypot(c.x, c.y) < r * 0.5 and turn(c, 8) % 2 == 0)
    return finish([tire.at(lean=90)], reach=0.05)


def ahead(parts):
    """Da +x a +y: si guida lontano da chi guarda."""
    return [p.at(turn=90) for p in parts]


def rear_lights(x, y, z, r=0.15):
    return [ball(r, RED, 10, 6).at(x=x, y=s * y, z=z) for s in (-1, 1)]


def plate_at(x, z, w=0.62, color=YELLOW):
    return slab(w, 0.26, 0.05, color, corner=0.06, r=0.015, segments=1, turns=3).at(tilt=90).at(turn=-90).at(x=x, z=z)


def car():
    body = loft([(-1.72, 0.62, 0.42, 0.9), (-1.6, 0.86, 0.34, 1.1), (-1.2, 0.95, 0.3, 1.2), (-0.3, 0.97, 0.3, 1.16), (0.5, 0.95, 0.3, 1.1), (1.2, 0.88, 0.32, 0.98), (1.58, 0.74, 0.38, 0.84), (1.72, 0.52, 0.46, 0.7)], TINT, 20, 0.6, 60)
    body.paint(WHITE, lambda c, n: abs(c.y) < 0.2 and n.z > 0.35)
    parts = [body]
    ring = [(-0.42 + 0.8 * math.cos(a), 0.7 * math.sin(a), 1.2) for a in (2 * math.pi * i / 20 for i in range(20))]
    parts.append(tube(ring, 0.1, CREAM, 6, closed=True))
    parts.append(lathe([(1, 0), (0.5, 0.004), (0, 0.004)], INK, 20).at(size=(0.78, 0.68, 1)).at(x=-0.42, z=1.215))
    turns = [i / 6 - 0.5 for i in range(7)]
    pane = [[(0.52 - 0.34 * (1 - math.cos(t * 2.4)) - 0.2 * h, 1.56 * t * (1 - 0.12 * h), 1.1 + 0.5 * h) for t in turns] for h in (0, 1)]
    parts.append(thick(grid(pane, SKY), 0.05))
    parts.append(tube([pane[0][0], *pane[1], pane[0][-1]], 0.05, WHITE, 6))
    for s in (-1, 1):
        parts.append(tube([(s * 1.5, -0.86, 0.46), (s * 1.74, -0.5, 0.46), (s * 1.8, 0, 0.46), (s * 1.74, 0.5, 0.46), (s * 1.5, 0.86, 0.46)], 0.1, STEEL, 7))
    parts += rear_lights(-1.62, 0.58, 0.86)
    parts.append(plate_at(-1.78, 0.68))
    return finish(ahead(parts), reach=0.6, floor=0)


def taxi():
    body = loft([(-1.8, 0.66, 0.42, 0.9), (-1.68, 0.88, 0.34, 1.08), (-1.1, 0.96, 0.3, 1.16), (0.8, 0.95, 0.3, 1.12), (1.5, 0.84, 0.34, 0.98), (1.8, 0.6, 0.44, 0.8)], YELLOW, 18, 0.55, 60)
    cabin = loft([(-1.15, 0.62, 1.0, 1.2), (-0.8, 0.76, 1.0, 1.72), (0.25, 0.76, 1.0, 1.72), (0.75, 0.68, 1.0, 1.15)], YELLOW, 18, 0.5, 50)
    cabin.paint(SKY, lambda c, n: 1.14 < c.z < 1.62 and abs(n.z) < 0.85)
    parts = [body, cabin]
    # La striscia a scacchi sul baule e il cartello sul tetto.
    for i in range(6):
        parts.append(box(0.06, 0.26, 0.13, INK, r=0.01, segments=1).at(x=-1.755, y=-0.65 + i * 0.26, z=0.86 if i % 2 else 0.73))
    parts.append(box(0.34, 0.86, 0.3, CREAM, r=0.07).at(x=-0.25, z=1.7))
    parts.append(box(0.36, 0.5, 0.12, INK, r=0.02, segments=1).at(x=-0.25, z=1.79))
    parts += rear_lights(-1.7, 0.72, 0.94, 0.13)
    parts.append(tube([(-1.62, -0.88, 0.44), (-1.84, -0.5, 0.44), (-1.88, 0, 0.44), (-1.84, 0.5, 0.44), (-1.62, 0.88, 0.44)], 0.1, STEEL, 7))
    return finish(ahead(parts), reach=0.6, floor=0)


def van():
    body = loft([(-2.3, 0.94, 0.42, 2.3), (-2.2, 1.02, 0.36, 2.42), (1.1, 1.02, 0.36, 2.42), (1.35, 0.98, 0.36, 2.3), (1.75, 0.96, 0.36, 1.45), (2.2, 0.88, 0.4, 1.25), (2.3, 0.7, 0.5, 1.0)], CREAM, 24, 0.35, 50).cut(0.6)
    body.paint(PINK, lambda c, n: c.z < 1.12)
    body.paint(SKY, lambda c, n: c.x > 1.3 and c.z > 1.45)
    parts = [body]
    # Il finestrino dietro e la tendina a festoni.
    parts.append(slab(1.3, 0.62, 0.05, SKY, corner=0.14, r=0.015, segments=1, turns=4).at(tilt=90).at(turn=-90).at(x=-2.3, z=1.86))
    for i in range(5):
        flap = plate([(-0.19, 0), (0.19, 0), (0.19, 0.2), (0.1, 0.31), (0, 0.34), (-0.1, 0.31), (-0.19, 0.2)], 0.08, RED if i % 2 == 0 else WHITE, 0.01, 1)
        parts.append(flap.at(tilt=-90).at(turn=-90).at(x=-2.32, y=(i - 2) * 0.38, z=1.5))
    parts += rear_lights(-2.26, 0.78, 0.86, 0.14)
    parts.append(plate_at(-2.34, 0.7))
    cone = lathe([(0.2, 0), (0.44, 0.6), (0.48, 0.64), (0.4, 0.7)], "#f0b05f", 14, smooth=35)
    scoop = lathe([(0.1, -0.05), (0.52, -0.05), (0.56, 0.06), (0.47, 0.16), (0.44, 0.34), (0.26, 0.54), (0, 0.62)], "#ff9cc6", 16, smooth=80)
    parts += [cone.at(x=-1.1, z=2.36), scoop.at(x=-1.1, z=3.02), ball(0.15, RED, 10, 6).at(x=-1.1, z=3.68)]
    return finish(ahead(parts), reach=0.7, floor=0)


def cones():
    parts = []
    for x, s in ((-0.74, 0.92), (0.74, 0.92), (0, 1.1)):
        foot = slab(0.72, 0.72, 0.1, ORANGE, corner=0.12, r=0.03, segments=1, turns=3)
        tall = lathe([(0.27, 0.08), (0.195, 0.36), (0.19, 0.36), (0.13, 0.6), (0.127, 0.6), (0.07, 0.84), (0, 0.87)], ORANGE, 12, smooth=50)
        tall.paint(WHITE, lambda c, n: 0.36 < c.z < 0.6)
        parts += [p.at(size=s).at(x=x, y=0 if x else -0.12) for p in (foot, tall)]
    return finish(parts, reach=0.4, floor=0)


def barrier():
    parts = []
    for x in (-0.8, 0.8):
        parts.append(box(0.13, 0.13, 1.35, STEEL, r=0.03, segments=1).at(x=x, y=0.06))
        parts.append(box(0.16, 0.8, 0.12, STEEL, r=0.04, segments=1).at(x=x, y=0.05))
        parts.append(ball(0.13, YELLOW, 10, 6).at(x=x, y=0.06, z=1.46))
    for z in (0.52, 1.0):
        board = grid([[(-1.1 + 0.22 * i + (0.17 if j else 0), 0, z + 0.34 * j) for i in range(10)] for j in range(2)], WHITE)
        board.warp(lambda p: (max(-1.08, min(1.08, p.x)), p.y, p.z))
        board.paint(RED, lambda c, n: math.floor((c.x - (c.z - z) * 0.5 + 1.1) / 0.22) % 2 == 0)
        parts.append(thick(board, 0.12).at(y=-0.06))
    return finish(parts, reach=0.4, floor=0)


def tyres():
    parts = []
    for x, y, z, color in ((-0.52, 0, 0, WHITE), (0.52, 0, 0, RED), (-0.52, 0, 0.42, RED), (0.52, 0, 0.42, WHITE), (0, 0, 0.84, YELLOW)):
        tire = lathe([(0.26, 0.04), (0.42, 0), (0.51, 0.08), (0.52, 0.14), (0.52, 0.28), (0.51, 0.34), (0.42, 0.42), (0.26, 0.38), (0.24, 0.2)], VIOLET, 16, smooth=50)
        tire.paint(color, lambda c, n: 0.14 < c.z < 0.28 and math.hypot(c.x, c.y) > 0.45)
        parts.append(tire.at(x=x, y=y, z=z))
        parts.append(lathe([(0.27, 0), (0, 0.001)], INK, 12).at(x=x, y=y, z=z + 0.26))
    return finish(parts, reach=0.3, floor=0)


def beach_ball():
    skin = ball(0.95, WHITE, 18, 12)
    colors = [RED, WHITE, YELLOW, SKY, WHITE, MINT]
    for i, color in enumerate(colors):
        skin.paint(color, lambda c, n, i=i: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 3)) % 6 == i and abs(c.z) < 0.88)
    return finish([skin.at(lean=62).at(turn=30)], reach=0.05)


def arrow():
    """La freccia del taxi, in piedi, verso +x."""
    shape = [(-0.8, -0.28), (0.1, -0.28), (0.1, -0.68), (0.9, 0), (0.1, 0.68), (0.1, 0.28), (-0.8, 0.28)]
    rim = plate([(x * 1.16 + (0.0 if abs(y) < 0.5 else -0.05), y * 1.3) for x, y in shape], 0.14, WHITE, 0.02, 1).at(tilt=90)
    core = plate(shape, 0.24, RED, 0.03, 1).at(tilt=90).at(y=0.05)
    return finish([rim, core], reach=0.05)


def bang():
    star = plate(star_outline(9, 1.5, 0.85), 0.16, YELLOW, 0.03, 1).at(tilt=90)
    inner = plate(star_outline(9, 0.95, 0.55, turn=80), 0.3, WHITE, 0.03, 1).at(tilt=90).at(y=0.07)
    return finish([star, inner], reach=0.05)


# --- Ai lati della strada ---


def leaf(turn, drop, color, long=2.1):
    blade = loft([(0, 0.1, -0.02, 0.05), (long * 0.3, 0.36, -0.03, 0.05), (long * 0.7, 0.32, -0.03, 0.04), (long, 0, 0, 0)], color, 6)
    return blade.warp(lambda p: (p.x * 0.96, p.y, p.z + 0.32 * p.x - drop * p.x * p.x - 0.35 * abs(p.y))).at(turn=turn)


def palm():
    path = [(0, 0, 0), (0.06, 0, 1.4), (0.24, 0, 2.8), (0.55, 0, 4.2)]
    trunk = tube(path, lambda t: 0.24 - 0.09 * t, WOOD, 7)
    parts = [trunk]
    for i in range(7):
        parts.append(leaf(i * 360 / 7 + 10, 0.36 if i % 2 else 0.3, LEAF if i % 2 else LEAF_LIGHT).at(x=0.55, z=4.2))
    parts += [ball(0.17, WOOD_DARK, 8, 5).at(x=0.55 + dx, y=dy, z=4.06) for dx, dy in ((0.2, -0.14), (-0.16, -0.16))]
    return finish(parts, reach=0.7, floor=0)


def umbrella():
    parts = [tube([(0, 0, 0), (0, 0, 2.4)], 0.06, WHITE, 6)]
    top = lathe([(1.55, 1.85), (1.35, 2.13), (0.9, 2.4), (0.4, 2.55), (0, 2.6)], RED, 16, smooth=40, caps=False)
    top.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 4)) % 2)
    parts += [thick(top, 0.06), ball(0.1, YELLOW, 8, 5).at(z=2.64)]
    parts.append(slab(0.85, 1.9, 0.07, SKY, corner=0.12, r=0.02, segments=1, turns=3).at(turn=14).at(x=1.35, y=-0.35))
    return finish(parts, reach=0.8, floor=0)


def tree():
    trunk = lathe([(0.3, 0), (0.2, 0.3), (0.18, 1.3)], WOOD_DARK, 7)
    crown = ball(1.35, LEAF, 14, 9, 0.95)
    crown.warp(lambda p: p * (1 + 0.09 * math.sin(5 * math.atan2(p.y, p.x)) * math.cos(3 * p.z)))
    crown.paint(LEAF_LIGHT, lambda c, n: c.z > 0.5)
    return finish([trunk, crown.at(z=2.3)], reach=0.8, floor=0)


def hay():
    roll = lathe([(0.9, -0.7), (1, -0.62), (1, 0.62), (0.9, 0.7), (0.62, 0.7), (0.6, 0.66), (0.34, 0.66), (0.32, 0.7), (0, 0.7)], "#e8b04a", 16, smooth=40)
    roll.paint("#f6cf77", lambda c, n: n.z > 0.5 and math.hypot(c.x, c.y) < 0.9)
    return finish([roll.at(tilt=90).at(turn=24).at(z=0.98)], reach=0.6, floor=0)


def sunflower():
    parts = [tube([(0, 0, 0), (0.03, 0, 0.9), (0, -0.05, 1.7)], 0.06, LEAF, 5)]
    for s in (-1, 1):
        parts.append(loft([(0, 0.05, -0.02, 0.02), (0.3, 0.17, -0.02, 0.02), (0.62, 0, 0, 0)], LEAF_LIGHT, 5).at(lean=-28).at(turn=90 - s * 80).at(z=0.8 + 0.15 * s))
    petals = lathe([(0.3, 0), (0.62, 0.03), (0.6, 0.08), (0.28, 0.1)], "#ffc531", 24, lambda a, i: 1 + 0.16 * math.cos(12 * a), smooth=40)
    parts += [petals.at(tilt=72).at(z=1.75, y=-0.05), lathe([(0.32, 0), (0.3, 0.14), (0, 0.19)], WOOD_DARK, 12).at(tilt=72).at(z=1.75, y=-0.06)]
    return finish(parts, reach=0.4, floor=0)


def tent():
    """Un tendone della fiera, della tinta scelta."""
    sides = 16
    wall = lathe([(2.1, 0), (2.1, 1.7)], TINT, sides, smooth=30, caps=False)
    roof = lathe([(2.45, 1.55), (2.4, 1.75), (1.2, 2.75), (0.35, 3.8), (0, 4)], TINT, sides, smooth=30, caps=False)
    for part in (wall, roof):
        part.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi / sides)) % 2)
    door = lathe([(1, 0), (0, 0.001)], INK, 14).at(size=(0.6, 0.95, 1)).at(tilt=90).at(y=-2.12, z=0.5)
    flag = plate([(0, 0), (0.95, 0.27), (0, 0.55)], 0.05, YELLOW, 0.01, 1).at(tilt=90).at(z=4.35)
    return finish([wall, roof, door, tube([(0, 0, 3.8), (0, 0, 4.95)], 0.05, WHITE, 5), flag], reach=0.7, floor=0)


def sailboat():
    """Una barca a vela sul mare, di fianco: si vede da lontano, quindi è semplice."""
    hull = loft([(-3.2, 0.5, 0.5, 1.5), (-2.8, 1.0, 0.0, 1.5), (0.5, 1.15, -0.2, 1.4), (2.6, 0.7, 0.1, 1.6), (3.7, 0.08, 1.2, 1.8)], RED, 14, 0.7, 50)
    hull.paint(WHITE, lambda c, n: c.z > 1.0)
    big = plate([(-0.15, 0), (-0.15, 7.2), (-2.9, 0)], 0.12, WHITE, 0.02, 1).at(tilt=90).at(z=2.3)
    small = plate([(0.2, 0), (0.2, 5.6), (2.7, 0)], 0.12, YELLOW, 0.02, 1).at(tilt=90).at(z=2.3)
    return finish([hull, big, small, tube([(0, 0, 1.2), (0, 0, 9.8)], 0.11, WOOD, 6)], reach=0.5)


def lamp():
    parts = [lathe([(0.26, 0), (0.24, 0.2), (0.09, 0.32), (0.08, 3.5)], VIOLET, 8), ball(0.42, GLOW, 12, 8).at(z=3.85)]
    parts.append(lathe([(0.4, 4.1), (0.2, 4.35), (0, 4.38)], VIOLET, 10))
    return finish(parts, reach=0.05)


export(
    "roadside",
    {
        "car": car(), "taxi": taxi(), "furgone": van(), "coni": cones(), "transenna": barrier(), "gomme": tyres(), "pallone": beach_ball(),
        "arrow": arrow(), "bang": bang(), "ruota": wheel(), "barca": sailboat(),
        "palma": palm(), "ombrellone": umbrella(), "albero": tree(), "fieno": hay(), "girasole": sunflower(), "tendone": tent(), "lampione": lamp(),
    },
)
