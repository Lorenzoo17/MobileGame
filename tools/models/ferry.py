"""I modelli del Traghetto: la barca, le tre isole, il porto e la boa.

    blender --background --factory-startup --python tools/models/ferry.py
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, Part, ball, box, export, finish, grid, group, lathe, slab, thick, tube  # noqa: E402

INK, WHITE, CREAM = "#1d1445", "#ffffff", "#fff4e0"
WOOD, WOOD_DARK, WOOD_LIGHT = "#c98f5b", "#a5683a", "#e8b57c"
GLASS, GLASS_LIGHT = "#2f5fae", "#8fd0ff"
SUN_YELLOW, CORAL, ORANGE = "#ffc531", "#ff5a5f", "#ff8a3d"
SAND, SAND_WET, GRASS, GRASS_DARK = "#ffe0a3", "#f0c07c", "#6bd482", "#3fb765"
STONE = "#b9b3cf"


# --- La barca: prua verso +x ---


def plan(a, k=1.0, bow=1.0):
    """Il contorno dello scafo visto dall'alto: poppa tonda, prua a punta."""
    c, s = math.cos(a), math.sin(a)
    ahead = (c + 1) / 2
    x = c * (1.3 * bow if c > 0 else 1.12) * (k if c < 0 else 0.35 + 0.65 * k)
    y = math.copysign(abs(s) ** (0.62 + 0.62 * ahead**1.5), s) * 0.62 * k
    return x, y


def sheer(x):
    return 0.27 * (x / 1.3) ** 2 if x > 0 else 0.07 * (x / 1.12) ** 2


def hull_ring(k, z, bow=1.0, sides=40):
    lift = max(0, (z + 0.28) / 0.64)
    return [(x, y, z + sheer(x) * lift) for x, y in (plan(2 * math.pi * i / sides, k, bow) for i in range(sides))]


def boat():
    navy, tinted = "#28407d", TINT
    bottom = grid([hull_ring(0.3, -0.28, 0.5), hull_ring(0.66, -0.26, 0.72), hull_ring(0.82, -0.17, 0.82), hull_ring(0.88, -0.08, 0.88)], navy, closed=True)
    bottom.bm.faces.new(list(reversed(bottom.bm.verts[:40]))) if bottom.bm.verts.ensure_lookup_table() is None else None
    line = grid([hull_ring(0.885, -0.08, 0.885), hull_ring(0.915, -0.02, 0.915)], WHITE, closed=True)
    side = grid([hull_ring(0.91, -0.02, 0.91), hull_ring(0.95, 0.1, 0.94), hull_ring(0.985, 0.24, 0.975), hull_ring(1, 0.36)], tinted, closed=True)
    inside = grid([hull_ring(0.99, 0.36, 0.99), hull_ring(0.93, 0.34, 0.95), hull_ring(0.9, 0.24, 0.93)], CREAM, closed=True)
    deck = grid([hull_ring(k, 0.24, b) for k, b in ((0.91, 0.94), (0.7, 0.8), (0.45, 0.6), (0.2, 0.4), (0.02, 0.3))], WOOD_LIGHT, closed=True)
    rail = tube(hull_ring(1, 0.385), 0.05, WHITE, sides=8, closed=True)
    parts = [bottom, line, side, inside, deck, rail]

    # La cabina, con il tetto che sporge, e sopra la plancia.
    def slope(p, front, back, base, top):
        t = (p.z - base) / (top - base)
        p.x += t * (-front if p.x > 0 else back)
        return p

    lower = slab(1.12, 0.84, 0.42, WHITE, corner=0.13, r=0.03).warp(lambda p: slope(p, 0.05, 0.02, 0, 0.42)).at(x=-0.22, z=0.22)
    eaves = slab(1.22, 0.97, 0.075, WHITE, corner=0.16, r=0.03).at(x=-0.23, z=0.62)
    bridge = slab(0.56, 0.66, 0.36, WHITE, corner=0.12, r=0.02, segments=1).warp(lambda p: slope(p, 0.07, 0, 0, 0.36)).at(x=0.0, z=0.67)
    pane = slab(0.578, 0.678, 0.17, GLASS, corner=0.125, r=0.012, segments=1).warp(lambda p: slope(p, 0.035, 0, 0, 0.17)).at(x=-0.015, z=0.78)
    cap = slab(0.74, 0.84, 0.11, tinted, corner=0.18, r=0.045, segments=3).at(x=0.0, z=1.0)
    parts += [lower, eaves, bridge, pane, cap]
    for y in (-0.17, 0.17):
        parts.append(box(0.05, 0.05, 0.19, WHITE, r=0.015, segments=1).warp(lambda p: slope(p, 0.0, 0.0, 0, 1)).at(x=0.252, y=y, z=0.775, lean=-8))

    for flank in (-1, 1):
        for x in (-0.58, -0.32):
            parts.append(slab(0.21, 0.21, 0.03, GLASS, corner=0.06, r=0.012, segments=1).at(tilt=90).at(x=x, y=flank * 0.415 + 0.015, z=0.455))
            parts.append(slab(0.035, 0.13, 0.02, GLASS_LIGHT, corner=0.016, r=0, turns=3).at(tilt=90, lean=24).at(x=x - 0.035, y=flank * 0.428 + 0.01, z=0.46))
        ring = tube([(math.cos(a) * 0.105, 0, math.sin(a) * 0.105) for a in (math.pi * i / 8 for i in range(16))], 0.038, WHITE, sides=7, closed=True)
        ring.paint(ORANGE, lambda c, n: math.cos(4 * math.atan2(c.z, c.x)) > 0.1)
        parts.append(ring.at(x=0.06, y=flank * 0.435, z=0.44))
        for a in (2.05, 1.62, 1.2):
            x, y = plan(a, 0.955)
            turn = math.degrees(math.atan2(plan(a + 0.05, 0.955)[1] - y, plan(a + 0.05, 0.955)[0] - x)) + 180
            rim = lathe([(0.08, -0.03), (0.082, 0.015), (0.066, 0.03), (0.055, 0.016), (0, 0.022)], WHITE, 16, smooth=70)
            port = [rim.paint(GLASS, lambda c, n: math.hypot(c.x, c.y) < 0.05).at(tilt=98)]
            for p in port:
                p.at(turn=turn)
                p.at(x=x, y=-y - 0.012, z=0.14 + sheer(x) * 0.65)
                parts.append(p if flank < 0 else p.at(size=(1, -1, 1)))

    # Il fumaiolo, un po' inclinato all'indietro.
    funnel = lathe([(0.185, 0), (0.175, 0.2), (0.17, 0.34), (0.166, 0.42), (0.175, 0.44), (0.178, 0.54), (0.16, 0.56), (0.12, 0.555), (0.11, 0.46), (0, 0.45)], SUN_YELLOW, 20)
    funnel.paint(INK, lambda c, n: c.z > 0.425).paint(WHITE, lambda c, n: 0.2 < c.z < 0.34)
    parts += [funnel.at(x=-0.55, z=0.67, lean=-9), lathe([(0.24, 0), (0.24, 0.035), (0.2, 0.06)], WHITE, 20).at(x=-0.54, z=0.67)]

    # Il pennoncino di prua e la bitta.
    parts.append(tube([(1.0, 0, 0.36), (1.0, 0, 0.92)], 0.02, WHITE, sides=6))
    parts.append(ball(0.04, SUN_YELLOW, 8, 5).at(x=1.0, z=0.94))
    flag = grid([[(1.0 - 0.36 * u, 0.035 * math.sin(u * 6), 0.89 - 0.02 * u - v * 0.2 * (1 - 0.92 * u)) for v in (0, 0.5, 1)] for u in (0, 0.2, 0.4, 0.6, 0.8, 1)], SUN_YELLOW)
    parts.append(thick(flag, 0.02))
    parts.append(lathe([(0.05, 0), (0.045, 0.1), (0.075, 0.11), (0.07, 0.15), (0, 0.16)], INK, 10).at(x=0.72, z=0.28))
    return finish(parts, reach=0.45)


# --- Le isole: 1.2 di larghezza, il prato a 0.2 di altezza ---


def island(seed):
    rng = random.Random(seed)
    a, b, c = (rng.uniform(0, 6.28) for _ in range(3))
    shore = lambda t, i: 1 + 0.05 * math.sin(2 * t + a) + 0.035 * math.sin(3 * t + b)  # noqa: E731
    lawn = lambda t, i: shore(t, i) * (1 + 0.03 * math.sin(6 * t + c) * (1 if i < 4 else 0.4))  # noqa: E731
    beach = lathe([(0.5, -0.1), (0.585, -0.07), (0.6, -0.015), (0.575, 0.035), (0.51, 0.065), (0.42, 0.08), (0.3, 0.085)], SAND, 36, shore, smooth=70)
    beach.paint(SAND_WET, lambda p, n: p.z < 0.01)
    grass = lathe([(0.41, 0.06), (0.45, 0.085), (0.462, 0.125), (0.44, 0.16), (0.38, 0.185), (0.27, 0.198), (0.14, 0.203), (0, 0.205)], GRASS, 40, lawn, smooth=70)
    grass.paint(GRASS_DARK, lambda p, n: p.z < 0.105)
    grass.paint("#7ee094", lambda p, n: p.z > 0.199)
    parts = [beach, grass]
    for t, r, s in ((rng.uniform(3.4, 4.0), 0.5, 0.085), (rng.uniform(5.6, 6.1), 0.51, 0.065)):
        parts.append(rock(s, rng).at(x=math.cos(t) * r, y=math.sin(t) * r, z=0.07))
    for t in (rng.uniform(2.5, 2.9), rng.uniform(0.2, 0.7)):
        parts += group(tuft(), x=math.cos(t) * 0.33, y=math.sin(t) * 0.33, z=0.185)
    return parts


def rock(size, rng):
    bumps = [rng.uniform(0, 6.28) for _ in range(3)]
    stone = ball(size, STONE, 9, 6, 0.75)
    return stone.warp(lambda p: p * (1 + 0.14 * math.sin(p.x * 30 + bumps[0]) + 0.12 * math.sin(p.y * 28 + bumps[1])))


def tuft():
    return [
        lathe([(0.028, 0), (0.024, 0.05), (0, 0.13)], GRASS_DARK, 6).at(turn=t, lean=s)
        for t, s in ((0, 0), (20, 26), (200, 24), (110, 22))
    ]


def palm():
    trunk = []
    steps = 15
    for i in range(steps):
        u = i / (steps - 1)
        trunk.append((0.02 + 0.2 * u**1.7, 0.15 - 0.02 * u, 0.17 + 0.62 * u))
    stem = tube(trunk, lambda u: (0.075 - 0.032 * u) * (1.13 if round(u * (steps - 1)) % 2 else 0.94), WOOD, sides=12, smooth=45)
    top = trunk[-1]
    parts = [stem]
    for i in range(7):
        turn = i * 360 / 7 + 12
        size = 1 if i % 2 else 0.9
        rows = []
        for n in range(9):
            u = n / 8
            width = 0.105 * math.sin(math.pi * (0.1 + 0.9 * u) ** 0.85) * (0.72 if n % 2 and n > 1 else 1) + 0.002
            x, z = 0.44 * u * (1 - 0.12 * u), 0.15 * math.sin(math.pi * u * 0.75) - 0.25 * u**2
            rows.append([(x - 0.03 * u, -width, z - width * 0.55), (x, 0, z), (x - 0.03 * u, width, z - width * 0.55)])
        leaf = thick(grid(rows, GRASS_DARK if i % 2 else "#2ca55a", smooth=45), 0.018)
        parts.append(leaf.at(size=size).at(x=top[0], y=top[1], z=top[2] + (0.02 if i % 2 else 0), turn=turn))
    for t in (200, 290, 340):
        parts.append(ball(0.052, WOOD_DARK, 9, 6).at(x=top[0] + 0.065 * math.cos(math.radians(t)), y=top[1] + 0.065 * math.sin(math.radians(t)), z=top[2] - 0.05))
    return finish(island(3) + parts, reach=0.35, sun=0.45, floor=-0.1)


def cottage(w, d, h, roof, ridge, wall=CREAM, door=WOOD_DARK):
    """Una casetta con il tetto a file di tegole; la facciata guarda verso -y."""
    parts = [box(w, d, h, wall, r=0.03, cut=0.16)]
    # I due triangoli sotto il tetto.
    y, x = d / 2 - 0.005, w / 2 - 0.012
    gable = Part([(-x, -y, h - 0.03), (-x, y, h - 0.03), (-x, 0, h + ridge), (x, -y, h - 0.03), (x, y, h - 0.03), (x, 0, h + ridge)], [(0, 2, 1), (3, 4, 5), (0, 3, 5, 2), (1, 2, 5, 4)], wall)
    parts.append(gable)
    rows, over = 3, 0.05
    shades = {CORAL: "#f0484f", "#3f6fe0": "#335fca"}
    run = d / 2 + 0.03
    slant = math.atan2(ridge + 0.02, d / 2)
    length = run / math.cos(slant)
    for flank in (-1, 1):
        for i in range(rows):
            tile = box(w + 2 * over + 0.014 * i, length / rows + 0.03, 0.05, shades[roof] if i % 2 else roof, r=0.02)
            tile.at(y=-(i + 0.5) * length / rows, z=-0.014 * i)
            tile.at(z=h + ridge + 0.012, tilt=math.degrees(slant))
            parts.append(tile if flank < 0 else tile.at(turn=180))
    parts.append(tube([(-w / 2 - over - 0.012, 0, h + ridge + 0.05), (w / 2 + over + 0.012, 0, h + ridge + 0.05)], 0.035, roof, sides=8))
    parts.append(box(0.115, 0.03, 0.2, door, r=0.012).at(x=-w * 0.2, y=-d / 2 - 0.002, z=0))
    parts.append(ball(0.012, SUN_YELLOW, 6, 4).at(x=-w * 0.2 + 0.035, y=-d / 2 - 0.022, z=0.1))
    parts.append(box(0.15, 0.03, 0.14, WHITE, r=0.012).at(x=w * 0.2, y=-d / 2 - 0.002, z=0.1))
    parts.append(box(0.11, 0.03, 0.1, GLASS, r=0.008, segments=1).at(x=w * 0.2, y=-d / 2 - 0.01, z=0.12))
    return parts


def house():
    parts = group(cottage(0.44, 0.34, 0.35, CORAL, 0.17), y=0.17, z=0.19)
    parts.append(box(0.085, 0.085, 0.24, CREAM, r=0.015).at(x=0.12, y=0.24, z=0.62))
    parts.append(box(0.115, 0.115, 0.045, CORAL, r=0.015).at(x=0.12, y=0.24, z=0.85))
    for x, s in ((-0.3, 0.085), (0.32, 0.075)):
        parts.append(ball(s, GRASS_DARK, 14, 8).at(x=x, y=0.08, z=0.23))
    return finish(island(8) + parts, reach=0.35, sun=0.45, floor=-0.1)


def pine():
    def tree(size):
        parts = [lathe([(0.06, 0), (0.045, 0.2)], WOOD_DARK, 8)]
        for i, (r, z, h, color) in enumerate(((0.3, 0.13, 0.32, "#178048"), (0.235, 0.32, 0.29, "#1f9455"), (0.165, 0.5, 0.27, "#2eab66"))):
            skirt = lambda t, k, i=i: 1 + 0.09 * math.cos(7 * t + i * 1.4) * (1 if k < 3 else 0.3)  # noqa: E731
            tier = lathe([(r * 0.45, z + 0.05), (r * 0.93, z - 0.01), (r, z + 0.012), (r * 0.9, z + 0.05), (r * 0.52, z + h * 0.5), (r * 0.2, z + h * 0.85), (0, z + h)], color, 35, skirt, smooth=60)
            parts.append(tier)
        return group(parts, size=size)

    parts = group(tree(1), x=0.06, y=0.15, z=0.18) + group(tree(0.62), x=-0.24, y=0.1, z=0.18, turn=30)
    return finish(island(14) + parts, reach=0.35, sun=0.45, floor=-0.1)


# --- Il porto e la boa ---


def harbour():
    rng = random.Random(5)
    parts = []
    boards = 12
    for i in range(boards):
        color = (WOOD, WOOD_LIGHT, "#d79f6a")[(i * 2 + i // 3) % 3]
        plank = box(2.6 / boards - 0.014, 0.8 + rng.uniform(-0.03, 0.03), 0.075, color, r=0.016, segments=1, cut=0.22)
        parts.append(plank.at(x=-1.3 + (i + 0.5) * 2.6 / boards, y=rng.uniform(-0.012, 0.012), z=0.03))
    for y in (-0.3, 0.3):
        parts.append(box(2.5, 0.09, 0.09, WOOD_DARK, r=0.015, segments=1).at(y=y, z=-0.05))
    for x in (-1.26, -0.42, 0.42, 1.26):
        for y in (-0.41, 0.41):
            parts.append(lathe([(0.06, -0.2), (0.06, 0.17), (0.075, 0.18), (0.07, 0.215), (0, 0.235)], WOOD_DARK, 12).at(x=x, y=y).paint(WHITE, lambda c, n: c.z > 0.172))
    parts += group(cottage(0.46, 0.4, 0.42, "#3f6fe0", 0.2), x=-0.92, y=0.13, z=0.1)
    parts += group(cottage(0.46, 0.4, 0.36, "#3f6fe0", 0.18, wall="#ffe9c4", door="#2e8f84"), x=0.92, y=0.13, z=0.1)
    # Una cassa e un barile che aspettano di partire.
    parts.append(box(0.17, 0.17, 0.16, WOOD_LIGHT, r=0.02).at(x=0.5, y=0.2, z=0.105, turn=14))
    parts.append(lathe([(0.068, 0), (0.08, 0.035), (0.086, 0.04), (0.088, 0.06), (0.086, 0.065), (0.09, 0.1), (0.086, 0.135), (0.088, 0.14), (0.086, 0.16), (0.08, 0.165), (0.068, 0.2), (0.055, 0.19), (0, 0.19)], WOOD_DARK, 18).at(x=-0.5, y=0.22, z=0.105).paint(SUN_YELLOW, lambda c, n: any(z < c.z - 0.105 < z + 0.03 for z in (0.036, 0.136)) and n.z < 0.8))
    return finish(parts, reach=0.35, sun=0.45, floor=-0.14)


def buoy():
    ring = tube([(math.cos(a) * 0.35, math.sin(a) * 0.35, 0.04) for a in (2 * math.pi * i / 40 for i in range(40))], 0.115, WHITE, sides=12, closed=True)
    ring.paint(CORAL, lambda c, n: math.sin(4 * math.atan2(c.y, c.x) + 0.8) > 0)
    body = lathe([(0.3, 0.02), (0.295, 0.1), (0.25, 0.22), (0.205, 0.36), (0.165, 0.5), (0.13, 0.6), (0.12, 0.62)], CORAL, 24)
    body.paint(WHITE, lambda c, n: 0.22 < c.z < 0.36)
    plate = lathe([(0.12, 0.6), (0.17, 0.61), (0.17, 0.645), (0.1, 0.66)], INK, 20)
    lamp = lathe([(0.1, 0.65), (0.115, 0.7), (0.105, 0.78), (0.06, 0.83), (0, 0.845)], SUN_YELLOW, 20, smooth=80)
    knob = ball(0.035, INK, 8, 5).at(z=0.86)
    # Spunta sopra il cartellino «Boa» senza uscire dalla mappa.
    tower = [p.warp(lambda p: (p.x, p.y, p.z * 1.08)) for p in (body, plate, lamp, knob)]
    return finish([ring, *tower], reach=0.35, floor=-0.06)


# La barca sta da sola: la pagina Oggi ha bisogno solo di lei.
export("boat", {"boat": boat()})
export("ferry", {"palm": palm(), "house": house(), "pine": pine(), "harbour": harbour(), "buoy": buoy()})
