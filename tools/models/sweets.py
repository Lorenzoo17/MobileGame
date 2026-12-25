"""Le anteprime dei giochi golosi: Gelati al volo, Sciroppo nei tubi, Popcorn al volo.

Sono grandi circa 3, con il centro vicino all'origine, e guardano verso -y.

    blender --background --factory-startup --python tools/models/sweets.py
"""

import math
import random
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from fair import puffs  # noqa: E402
from friends import face_on  # noqa: E402
from kit import ball, bezier, disc, drape, export, finish, grid, lathe, tube  # noqa: E402
from palette import BLUSH, CREAM, INK, RED, SKY, VIOLET, WHITE, YELLOW  # noqa: E402


def up(part, y=0.0):
    """Mette in piedi un pezzo fatto in piano: quello che stava sopra guarda verso -y."""
    return part.at(tilt=90).at(y=y)


# --- Gelati al volo ---


def scoop(r, color, seed):
    """Una pallina con l'orlo che cola: sopra è liscia, sotto è tutta riccioli."""
    rng = random.Random(seed)
    lobes = [(2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / 9, rng.uniform(0.7, 1.2)) for i in range(9)]

    def wave(a, i):
        if i > 4:
            return 1
        curl = max(k * max(0, math.cos((a - t + math.pi) % (2 * math.pi) - math.pi)) ** 26 for t, k in lobes)
        return 1 + (0.02 + 0.09 * curl) * (1 - i / 5)

    profile = [(0.82, -0.52), (1.03, -0.46), (1.07, -0.32), (1.0, -0.18), (0.985, 0.08), (0.93, 0.36), (0.8, 0.6), (0.58, 0.815), (0.3, 0.955), (0, 1)]
    return lathe([(a * r, z * r) for a, z in profile], color, 72, wave, smooth=75)


def gelato():
    cone_top, cone_low, tall = 0.54, 0.05, 1.42
    parts = [lathe([(0, -tall), (cone_low, -tall + 0.03), (cone_top, 0), (0, 0)], "#f0b260", 40, smooth=45)]
    # La cialda a quadretti: righe che salgono girando nei due versi.
    for way in (-1, 1):
        for k in range(9):
            line = []
            for i in range(13):
                u = i / 12 * 0.97 + 0.02
                a = way * (2 * math.pi * k / 9 + 1.5 * u)
                r = cone_low + (cone_top - cone_low) * u + 0.004
                line.append((math.cos(a) * r, math.sin(a) * r, -tall + 0.03 + (tall - 0.03) * u))
            parts.append(tube(line, 0.018, "#cf8438", 6))
    parts.append(lathe([(0.5, -0.1), (0.6, -0.08), (0.64, 0), (0.62, 0.06), (0.4, 0.07)], "#ffc985", 40))
    low, mid, top = scoop(0.62, "#ff8fb8", 1).at(z=0.36), scoop(0.55, "#a3dd72", 2).at(z=0.99), scoop(0.46, "#ffe05a", 3).at(z=1.55)
    parts += [low, mid, top, *face_on(low, "tondo", 0.52, z=0.42)]
    parts += [drape(disc(0.075, 0.05, "#ff5f93", 0.012).at(x=s * 0.33, z=0.3), low) for s in (-1, 1)]
    # Gli zuccherini sulla pallina in cima.
    rng = random.Random(8)
    for i in range(26):
        z = 0.92 - 0.75 * (i + 0.5) / 26
        a = i * 2.39996
        way = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        side = way.orthogonal().normalized() * math.cos(i * 1.7) + way.cross(way.orthogonal().normalized()) * math.sin(i * 1.7)
        at = way * 0.465 + Vector((0, 0, 1.55))
        parts.append(tube([at - side * 0.045, at - side * 0.03, at + side * 0.03, at + side * 0.045], lambda u: 0.008 if u in (0, 1) else 0.02, ("#ff5f93", SKY, WHITE, "#8f6bff")[rng.randrange(4)], 6))
    parts.append(ball(0.17, RED, 22, 14).at(z=2.12))
    parts.append(tube(bezier([(0, 0, 2.26), (0.04, 0, 2.42), (0.16, 0, 2.54)], 5), 0.022, "#3f8f4c", 7))
    # Il biscotto infilato di lato.
    wafer = tube([(0, 0, 0), (0, 0, 0.85)], 0.085, "#e2a258", 18, smooth=50)
    wafer.paint("#b46a34", lambda c, n: (math.atan2(c.y, c.x) / (2 * math.pi) + c.z * 2.4) % 0.5 < 0.2)
    parts.append(wafer.at(lean=32).at(x=0.3, y=0.2, z=1.5))
    return finish(parts, reach=0.25)


# --- Sciroppo nei tubi ---


def granita():
    """Il tubo dello sciroppo che finisce sopra a una granita sorridente."""
    glass, syrup = "#bfe6ff", "#ff5a72"
    parts = []
    pipe = bezier([(-1.62, 0, 1.75), (-0.9, 0, 1.75), (-0.3, 0, 1.66), (0, 0, 1.3), (0, 0, 0.98)], 10)
    parts.append(tube(pipe, 0.24, syrup, 24))
    # Il riflesso lungo il vetro.
    shine = [(p.x - 0.02, p.y - 0.17, p.z + 0.175) for p in pipe[4:22]]
    parts.append(tube(shine, lambda u: 0.012 + 0.022 * math.sin(math.pi * u), WHITE, 7))
    collar = [(0.25, -0.13), (0.33, -0.13), (0.36, -0.09), (0.36, 0.09), (0.33, 0.13), (0.25, 0.13)]
    parts += [lathe(collar, YELLOW, 32).at(lean=90).at(x=-1.55, z=1.75), lathe(collar, YELLOW, 32).at(z=0.98)]
    parts += [lathe([(0, -0.1), (0.25, -0.1)], INK, 24).flip().at(z=0.98), lathe([(0, 0), (0.25, 0)], INK, 24).flip().at(lean=90).at(x=-1.66, z=1.75)]
    cup = lathe([(0, -1.6), (0.52, -1.6), (0.57, -1.56), (0.84, -0.32), (0.84, -0.28)], glass, 48, smooth=50)
    parts += [cup, lathe([(0.8, -0.33), (0.88, -0.32), (0.92, -0.26), (0.88, -0.19), (0.78, -0.19)], WHITE, 48)]
    parts += face_on(cup, "tondo", 0.86, z=-0.92)
    parts += [drape(disc(0.1, 0.07, BLUSH, 0.014).at(x=s * 0.48, z=-1.0), cup) for s in (-1, 1)]
    # Il ghiaccio tritato, già rosso in cima.
    ice = puffs(0.82, "#ffaab8", "#ffaab8", count=30, bump=0.12, sides=44, rows=26, squash=0.66)
    ice.at(z=-0.26)
    pool = lathe([(0.5, 0.0), (0.5, 0.02), (0.44, 0.045), (0.3, 0.05), (0.15, 0.05), (0, 0.05)], syrup, 48, lambda a, i: 1 + 0.13 * math.cos(5 * a) * (i < 4), smooth=80)
    parts += [ice, drape(pool, ice, along=(0, 0, -1))]
    straw = tube([(0.38, 0.14, -0.2), (0.62, 0.2, 0.5), (0.66, 0.21, 0.62), (0.98, 0.21, 0.8)], 0.08, YELLOW, 16)
    straw.paint(WHITE, lambda c, n: math.floor(c.z / 0.12) % 2 == 0 and c.z < 0.55)
    parts.append(straw)
    return finish(parts, reach=0.3)


def drop():
    """Una goccia di sciroppo."""
    return finish([lathe([(0, -0.14), (0.08, -0.12), (0.135, -0.04), (0.13, 0.04), (0.08, 0.14), (0.03, 0.22), (0, 0.25)], "#ff5a72", 22, smooth=80)], reach=0.01)


# --- Popcorn al volo ---


def kernel(r, seed):
    """Un popcorn scoppiato: una nuvoletta sola, con il cuore giallo."""
    skin = puffs(r, "#fffaf0", WHITE, count=7, bump=0.5, sides=26, rows=16, turn=seed * 1.3)
    skin.paint("#ffdf86", lambda c, n: c.length < r * 0.8)
    return skin.at(turn=seed * 77, tilt=seed * 41, lean=seed * 59)


def bucket():
    stripes, n = 16, 96
    low, high, top = 0.8, 1.12, 0.75
    turns = [2 * math.pi * i / n for i in range(n)]
    crest = [0.13 * abs(math.sin(stripes * a / 2)) ** 0.7 for a in turns]
    wall = [[(math.cos(a) * low, math.sin(a) * low, -1.15) for a in turns], [(math.cos(a) * (low + 0.02), math.sin(a) * (low + 0.02), -1.08) for a in turns]]
    for k in (0.35, 0.7):
        wall.append([(math.cos(a) * (low + (high - low) * k), math.sin(a) * (low + (high - low) * k), -1.15 + (top + 1.15) * k) for a in turns])
    wall.append([(math.cos(a) * (high + 0.01), math.sin(a) * (high + 0.01), top + c - 0.02) for a, c in zip(turns, crest)])
    wall.append([(math.cos(a) * (high - 0.05), math.sin(a) * (high - 0.05), top + c - 0.02) for a, c in zip(turns, crest)])
    wall.append([(math.cos(a) * (high - 0.12), math.sin(a) * (high - 0.12), 0.4) for a in turns])
    side = grid(wall, RED, closed=True, smooth=50)
    side.paint(WHITE, lambda c, _: math.floor((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi / stripes)) % 2 == 0)
    parts = [side, lathe([(0, -1.15), (low, -1.15)], RED, 40).flip(), ball(1, "#ffe9a8", 28, 12).at(size=(0.98, 0.98, 0.42)).at(z=0.58)]
    heap = [(0.8, 12, 0.72, 0.27), (0.52, 8, 0.93, 0.29), (0.2, 3, 1.13, 0.3)]
    seed = 0
    for ring, count, z, r in heap:
        for i in range(count):
            seed += 1
            a = 2 * math.pi * (i + 0.5 * (count % 3)) / count + ring
            parts.append(kernel(r, seed).at(x=math.cos(a) * ring, y=math.sin(a) * ring, z=z + 0.04 * math.sin(seed * 2.1)))
    return finish(parts, reach=0.3)


def gauge():
    """Il quadrante con le fasce del gioco: rosso, verde, azzurro. La lancetta è a parte."""
    plate_ = lathe([(0.66, 0), (0.66, 0.1), (0.63, 0.14), (0.56, 0.14), (0.54, 0.1), (0, 0.1)], YELLOW, 44, smooth=45)
    plate_.paint(CREAM, lambda c, n: math.hypot(c.x, c.y) < 0.54 and c.z > 0.05)
    parts = [plate_]
    for start, end, color in ((155, 122, RED), (118, 62, "#4cc96a"), (58, 25, "#4aa8ff")):
        turns = [math.radians(start + (end - start) * i / 10) for i in range(11)]
        band = grid([[(math.cos(a) * r, math.sin(a) * r, 0.112) for a in turns] for r in (0.5, 0.3)], color)
        parts.append(band.flip())
    parts.append(lathe([(0.13, 0), (0.13, 0.2), (0.09, 0.23), (0, 0.235)], VIOLET, 24).at(y=-0.05))
    return finish([up(p) for p in parts], reach=0.05)


def needle():
    """La lancetta, con il perno nell'origine."""
    return finish([tube([(0, 0, 0), (0, 0, 0.3), (0, 0, 0.5)], lambda u: 0.035 * (1 - u) + 0.012, INK, 10)], reach=0.01)


export("gelato", {"gelato": gelato()})
export("granita", {"granita": granita(), "drop": drop()})
export("popcorn", {"bucket": bucket(), "corn": finish([kernel(0.27, 3)], reach=0.15), "gauge": gauge(), "needle": needle()})
