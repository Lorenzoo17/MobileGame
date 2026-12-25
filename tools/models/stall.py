"""Le anteprime dei giochi da bancarella: Luci nella notte, Sotto il cilindro, Il pannello dei premi, Lo scrigno, Il biglietto.

Sono grandi circa 3, con il centro vicino all'origine, e guardano verso -y.

    blender --background --factory-startup --python tools/models/stall.py
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from friends import SHAPES, face_on  # noqa: E402
from kit import TINT, ball, bezier, box, export, finish, grid, lathe, plate, slab, star_outline, thick, tube  # noqa: E402
from palette import CREAM, INK, ORANGE, RED, SKY, VIOLET, WHITE, WOOD, YELLOW  # noqa: E402

NIGHT, GOLD, GOLD_DARK = "#2b1f66", "#ffd43b", "#e8a91c"


def up(part, y=0.0):
    """Mette in piedi un pezzo fatto in piano: quello che stava sopra guarda verso -y."""
    return part.at(tilt=90).at(y=y)


def rounded(w, h, corner, count):
    """Tanti punti alla stessa distanza lungo un rettangolo dagli angoli tondi."""
    path = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(9):
            a = math.pi / 2 * (q + i / 8)
            path.append((sx * (w / 2 - corner) + math.cos(a) * corner, sy * (h / 2 - corner) + math.sin(a) * corner))
    steps = [math.dist(a, b) for a, b in zip(path, [*path[1:], path[0]])]
    out, total = [], sum(steps)
    for k in range(count):
        want, i = total * k / count, 0
        while want > steps[i]:
            want, i = want - steps[i], i + 1
        (x0, y0), (x1, y1) = path[i], path[(i + 1) % len(path)]
        out.append((x0 + (x1 - x0) * want / steps[i], y0 + (y1 - y0) * want / steps[i]))
    return out


# --- Luci nella notte ---


def tent(rx, ry, high, drop, colors, sectors=16):
    """Un tetto da tendone, a spicchi, con l'orlo a festoni."""
    n = sectors * 6
    turns = [2 * math.pi * i / n for i in range(n)]
    hem = [-drop * (0.45 + 0.55 * abs(math.sin(sectors * a / 2)) ** 0.7) for a in turns]
    rows = [[(math.cos(a) * rx, math.sin(a) * ry, z) for a, z in zip(turns, hem)]]
    for k, z in ((1.0, 0.0), (0.97, 0.03), (0.7, 0.2), (0.44, 0.42), (0.22, 0.7), (0.05, 1.0)):
        rows.append([(math.cos(a) * rx * k, math.sin(a) * ry * k, z * high) for a in turns])
    roof = grid(rows, colors[0], closed=True, smooth=50)
    return roof.paint(colors[1], lambda c, _: math.floor((math.atan2(c.y / ry, c.x / rx) + math.pi) / (2 * math.pi / sectors)) % 2 == 0)


LAMPS = [(x, z) for z in (0.38, -0.38) for x in (-0.82, 0, 0.82)]


def booth():
    parts = [up(slab(3.05, 1.95, 0.5, RED, corner=0.34, r=0.08), 0.25), up(slab(2.62, 1.52, 0.06, NIGHT, corner=0.2, r=0.02), -0.225)]
    parts += [ball(0.062, "#ffe27a", 10, 6).at(x=x, y=-0.262, z=z) for x, z in rounded(2.84, 1.74, 0.27, 30)]
    for x, z in LAMPS:
        parts.append(up(lathe([(0.35, 0), (0.35, 0.05), (0.32, 0.07), (0.29, 0.05), (0, 0.05)], VIOLET, 28)).at(x=x, y=-0.28, z=z))
    parts.append(tent(1.78, 0.72, 0.8, 0.3, (RED, CREAM)).at(z=1.16))
    parts.append(ball(0.13, YELLOW, 16, 10).at(z=2.0))
    return finish(parts, reach=0.35, sun=0.3)


def lamp(shape):
    dome = up(lathe([(0.29, 0), (0.29, 0.05), (0.26, 0.11), (0.15, 0.16), (0, 0.175)], TINT, 32, smooth=80))
    return finish([dome, *face_on(dome, shape, 0.3)], reach=0.05)


def halo():
    """I raggi attorno alla luce accesa."""
    rays = []
    for i in range(12):
        c, s = math.cos(math.pi * i / 6), math.sin(math.pi * i / 6)
        rays.append(tube([(c * r, -0.05, s * r) for r in (0.365, 0.375, 0.45, 0.46)], lambda u: 0.012 if u in (0, 1) else 0.026, "#fff1a8", 7))
    return finish(rays, reach=0.01)


# --- Sotto il cilindro ---


def cup():
    profile = [(0.47, 0), (0.5, 0.03), (0.5, 0.15), (0.47, 0.18), (0.445, 0.185), (0.415, 0.94), (0.45, 0.95), (0.47, 0.98), (0.47, 1.08), (0.44, 1.11), (0.38, 1.11), (0.36, 1.07), (0, 1.07)]
    skin = lathe(profile, RED, 40, smooth=45)
    skin.paint(GOLD, lambda c, n: c.z < 0.184 or c.z > 0.945)
    skin.paint("#c93a45", lambda c, n: c.z > 1.05 and math.hypot(c.x, c.y) < 0.36)
    parts = [skin]
    star = up(plate(star_outline(5, 0.17, 0.085, soft=0.14), 0.05, CREAM, r=0.012), -0.41).at(z=0.54)
    parts.append(star.at())
    return finish(parts, reach=0.12)


def table():
    parts = [slab(3.8, 1.75, 0.2, WOOD, corner=0.2, r=0.05).at(z=-0.2), slab(3.46, 1.42, 0.05, "#2fa67a", corner=0.12, r=0.015).at(z=-0.02)]
    parts.append(tube([(x, y, 0.032) for x, y in rounded(3.2, 1.16, 0.1, 60)], 0.012, "#8fe0b8", 5, closed=True))
    # La mantovana sotto il bordo.
    n = 90
    for s in (-1, 1):
        drop = [[(-1.75 + 3.5 * i / n, s * 0.79, z(i)) for i in range(n + 1)] for z in (lambda i: -0.16, lambda i: -0.3 - 0.16 * abs(math.sin(math.pi * 9 * i / n)) ** 0.7)]
        cloth = grid(drop, RED)
        cloth.paint(CREAM, lambda c, _: math.floor((c.x + 1.75) / (3.5 / 9)) % 2 == 1)
        parts.append(thick(cloth, 0.05))
    return finish(parts, reach=0.25)


def star():
    body = up(plate(star_outline(5, 0.36, 0.19, soft=0.16), 0.18, GOLD, r=0.05, segments=3), 0.09)
    return finish([body, *face_on(body, "tondo", 0.24, z=-0.01)], reach=0.05)


# --- Il pannello dei premi: le stesse figure del gioco, in rilievo sui tasti ---


def circle(r, n=28, sx=1.0, sy=1.0, x=0.0, y=0.0):
    return [(x + math.cos(2 * math.pi * i / n) * r * sx, y + math.sin(2 * math.pi * i / n) * r * sy) for i in range(n)]


def smooth_outline(points, steps=5):
    """Un contorno chiuso e morbido che passa per i punti."""
    n = len(points)
    out = []
    for i in range(n):
        a, b, c, d = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        for k in range(steps):
            t = k / steps
            out.append(tuple(0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t**3) for p, q, r, s in zip(a, b, c, d)))
    return out


def relief(outline, color, z=0.0, h=0.035):
    return plate(outline, h, color, r=0.012, smooth=60).at(z=z)


def eye(x, y, z, r=0.022):
    return relief(circle(r, 12), INK, z, 0.015).at(x=x, y=y)


def duck():
    body = smooth_outline([(-0.18, 0.02), (-0.13, -0.1), (0, -0.14), (0.12, -0.1), (0.15, 0), (0.06, 0.05), (-0.06, 0)])
    return [relief(body, YELLOW), relief(circle(0.095), YELLOW, 0.012).at(x=0.06, y=0.09), relief(smooth_outline([(0.13, 0.12), (0.22, 0.09), (0.14, 0.05)], 4), ORANGE, 0.006), eye(0.075, 0.115, 0.045)]


def bear():
    fur = "#b9764a"
    parts = [relief(circle(0.055, 18), fur, -0.004).at(x=s * 0.11, y=0.11) for s in (-1, 1)]
    parts += [relief(circle(0.15, 28, 1.05), fur), relief(circle(0.065, 20, 1.15), CREAM, 0.03, 0.02).at(y=-0.045), relief(circle(0.024, 12, 1.3), INK, 0.045, 0.018).at(y=-0.02)]
    return [*parts, eye(-0.06, 0.04, 0.03), eye(0.06, 0.04, 0.03)]


def lolly():
    spiral = [(math.cos(5.2 * math.pi * u) * 0.105 * u, 0.06 + math.sin(5.2 * math.pi * u) * 0.105 * u, 0.036) for u in (i / 40 for i in range(41))]
    return [relief([(-0.016, -0.2), (0.016, -0.2), (0.016, -0.05), (-0.016, -0.05)], WHITE, 0, 0.025), relief(circle(0.135, 28, y=0.06), "#a978f0"), tube(spiral, 0.013, WHITE, 6)]


def fish():
    parts = [relief(smooth_outline([(-0.1, 0), (-0.2, 0.09), (-0.19, 0), (-0.2, -0.09)], 4), "#3d9fe0"), relief(circle(0.14, 28, 1.1, 0.72, x=0.03), SKY, 0.006)]
    return [*parts, eye(0.1, 0.03, 0.04), tube([(0.03, 0.06, 0.042), (0.005, 0, 0.042), (0.03, -0.06, 0.042)], 0.01, "#3d9fe0", 6)]


def spinner():
    body = smooth_outline([(-0.17, 0.05), (0, 0.09), (0.17, 0.05), (0.08, -0.08), (0, -0.19), (-0.08, -0.08)], 5)
    band = [(-0.155, 0.045), (0.155, 0.045), (0.125, -0.01), (-0.125, -0.01)]
    return [relief([(-0.02, 0.05), (0.02, 0.05), (0.02, 0.17), (-0.02, 0.17)], RED), relief(circle(0.035, 14, y=0.17), RED, 0.004), relief(body, "#3fbf74", 0.006), relief(band, YELLOW, 0.03, 0.02)]


def balloon():
    return [relief(circle(0.12, 28, 1, 1.18, y=0.05), RED), relief([(-0.03, -0.12), (0.03, -0.12), (0, -0.08)], RED), relief(circle(0.024, 12, 0.7, 1.4, x=-0.05, y=0.09), WHITE, 0.028, 0.015), tube([(0, -0.12, 0.01), (0.025, -0.15, 0.01), (-0.015, -0.18, 0.01), (0.01, -0.21, 0.01)], 0.009, WHITE, 6)]


KEYS = [[duck, bear, lolly], [fish, spinner, duck], [lolly, balloon, bear]]
# Il percorso acceso: prima riga, poi colonna, poi riga, come nel gioco.
LIT = [(0, 0), (1, 0), (1, 1), (2, 1)]


def machine():
    teal, side, on = "#3aa6a0", "#2a7f88", "#8dee8f"
    parts = [up(slab(2.5, 2.6, 0.75, teal, corner=0.3, r=0.07), 0.375)]
    parts[0].paint(side, lambda c, n: n.y > -0.2 and n.z < 0.5)
    parts.append(up(slab(2.16, 2.16, 0.05, NIGHT, corner=0.2, r=0.02), -0.35).at(z=0.06))
    place = lambda r, c: ((c - 1) * 0.68, 0.06 + (1 - r) * 0.68)  # noqa: E731
    for r, row in enumerate(KEYS):
        for c, figure in enumerate(row):
            x, z = place(r, c)
            lit = (r, c) in LIT
            top = slab(0.56, 0.56, 0.15, on if lit else CREAM, corner=0.12, r=0.035)
            parts += [up(p).at(x=x, y=-0.38, z=z) for p in [top, *(q.at(z=0.145) for q in figure())]]
    for a, b in zip(LIT, LIT[1:]):
        (x0, z0), (x1, z1) = place(*a), place(*b)
        link = box(0.2 if x0 != x1 else 0.16, 0.16 if x0 != x1 else 0.2, 0.09, on, r=0.02)
        parts.append(up(link).at(x=(x0 + x1) / 2, y=-0.38, z=(z0 + z1) / 2))
    # L'insegna con le lampadine e la stella.
    parts.append(up(slab(2.3, 0.56, 0.42, RED, corner=0.24, r=0.05), 0.2).at(z=1.5))
    parts += [ball(0.075, "#ffe27a", 14, 9).at(x=x, y=-0.23, z=1.5) for x in (-0.88, -0.62, -0.36, 0.36, 0.62, 0.88)]
    parts.append(up(plate(star_outline(5, 0.3, 0.15, soft=0.15), 0.12, GOLD, r=0.03), -0.19).at(z=1.5))
    parts += [slab(0.5, 0.6, 0.14, VIOLET, corner=0.08, r=0.03).at(x=x, z=-1.42) for x in (-0.8, 0.8)]
    return finish(parts, reach=0.2)


# --- Lo scrigno dei premi ---


def arch(w, deep, tall, color, r=0.03):
    """Un mezzo barile lungo x, con lo spigolo di dietro nell'origine."""
    n = 18
    outline = [(-math.sin(math.pi * i / n) * tall, -deep / 2 + math.cos(math.pi * i / n) * deep / 2) for i in range(n + 1)]
    return plate(outline, w, color, r=r, smooth=45).at(lean=90).at(x=-w / 2)


def token(x, y, z, tilt, lean):
    r, h = 0.2, 0.035
    piece = lathe([(0, -h), (r * 0.94, -h), (r, -h * 0.5), (r, h * 0.5), (r * 0.94, h), (r * 0.78, h), (r * 0.74, h * 0.5), (0, h * 0.5)], GOLD, 22, smooth=40)
    piece.paint("#ffe58a", lambda c, n: c.z > 0 and math.hypot(c.x, c.y) < r * 0.76)
    return piece.at(tilt=tilt, lean=lean).at(x=x, y=y, z=z)


def chest():
    w, d, h = 2.6, 1.5, 1.15
    tan, dark = "#d08a50", "#8a4a26"
    parts = [box(w, d, h, tan, r=0.05).at(z=-h)]
    for z in (-0.4, -0.77):
        parts.append(box(w + 0.012, d + 0.012, 0.028, dark, r=0).at(z=z))
    strap = [(-1.0, 0.24), (1.0, 0.24)]
    for x, wide in strap:
        parts.append(box(wide, d + 0.09, h + 0.03, GOLD, r=0.035).at(x=x, z=-h - 0.02))
        parts += [ball(0.045, GOLD_DARK, 10, 6, 0.6).at(tilt=90).at(x=x, y=-d / 2 - 0.045, z=z) for z in (-0.18, -0.95)]
    parts.append(box(w + 0.05, d + 0.05, 0.1, GOLD, r=0.03).at(z=-0.06))
    parts.append(box(w - 0.24, d - 0.24, 0.02, dark, r=0).at(z=0.035))
    # Il mucchio di gettoni.
    parts.append(ball(1, GOLD_DARK, 26, 12).at(size=(1.08, 0.56, 0.24)).at(z=0.03))
    rng = random.Random(5)
    for i in range(40):
        a, k = i * 2.39996, math.sqrt((i + 0.5) / 40)
        x, y = math.cos(a) * k * 0.98, math.sin(a) * k * 0.48
        z = 0.09 + 0.24 * math.sqrt(max(0, 1 - k * k)) + rng.uniform(0, 0.03)
        parts.append(token(x, y, z, rng.uniform(-6, 30) - y * 25, rng.uniform(-14, 14) + x * 16))
    # Il coperchio, aperto: gira sullo spigolo di dietro.
    lid = [arch(w, d, 0.62, "#e09b5d")]
    lid += [arch(wide, d + 0.08, 0.66, GOLD).at(x=x, y=0.04) for x, wide in strap]
    lid.append(box(w + 0.04, d + 0.04, 0.09, GOLD, r=0.03).at(y=-d / 2, z=-0.05))
    lid.append(box(w - 0.26, d - 0.26, 0.03, RED, r=0.012).at(y=-d / 2, z=-0.075))
    parts += [p.at(z=0.1).at(tilt=-68).at(y=d / 2 - 0.02, z=0.05) for p in lid]
    # La serratura, ad anelli come nel gioco.
    rings = [(0.52, 0.1, GOLD), (0.44, 0.115, NIGHT), (0.37, 0.13, GOLD), (0.31, 0.145, RED), (0.2, 0.16, CREAM), (0.09, 0.17, INK)]
    parts += [up(lathe([(r, 0), (r, k - 0.02), (r - 0.02, k), (0, k)], color, 36), -d / 2 - 0.02).at(z=-0.56) for r, k, color in rings]
    return finish(parts, reach=0.3, sun=0.3)


def hairpin():
    """La forcina, con la punta nell'origine: gira attorno alla serratura."""
    legs = bezier([(-0.03, 0, 0), (-0.05, 0, 0.3), (-0.06, 0, 0.62), (0, 0, 0.74), (0.06, 0, 0.62), (0.05, 0, 0.3), (0.03, 0, 0)], 5)
    star = up(plate(star_outline(5, 0.17, 0.085, soft=0.14), 0.07, "#ff8fc7", r=0.02), 0.035).at(z=0.76)
    return finish([tube(legs, 0.032, CREAM, 8), star], reach=0.06)


# --- Il biglietto segreto ---


def ticket():
    """Un biglietto della tinta scelta: a sinistra il tagliando con la stella, a destra le figure."""
    w, h, cut, bite = 1.4, 0.68, -0.72, 0.13
    outline = []
    for i in range(9):
        a = math.pi + math.pi * i / 8
        outline.append((cut - math.cos(a) * -bite, h + math.sin(a) * bite))
    top = [(-w + 0.12, h), *[(cut + math.cos(math.pi + math.pi * i / 10) * bite, h + math.sin(math.pi + math.pi * i / 10) * bite) for i in range(11)], (w - 0.12, h)]
    bottom = [(x, -y) for x, y in reversed(top)]
    corner = lambda sx, sy: [(sx * (w - 0.12) + math.cos(a) * 0.12, sy * (h - 0.12) + math.sin(a) * 0.12) for a in (math.atan2(sy, sx) + math.pi / 4 * k for k in (-0.6, -0.2, 0.2, 0.6))]  # noqa: E731
    outline = [*bottom[::-1], *corner(1, -1), *corner(1, 1), *top[::-1], *corner(-1, 1), *corner(-1, -1)]
    parts = [plate(outline, 0.1, TINT, r=0.025)]
    parts.append(slab(1.82, 1.08, 0.025, CREAM, corner=0.14, r=0.008).at(x=0.36, z=0.092))
    parts += [box(0.045, 0.1, 0.02, INK, r=0.008).at(x=cut, y=y, z=0.09) for y in (-0.36, -0.18, 0, 0.18, 0.36)]
    parts.append(plate(star_outline(5, 0.24, 0.12, soft=0.14), 0.07, WHITE, r=0.02).at(x=-1.08, z=0.08))
    heart = smooth_outline([(0, 0.1), (0.12, 0.2), (0.24, 0.1), (0.16, -0.09), (0, -0.23), (-0.16, -0.09), (-0.24, 0.1), (-0.12, 0.2)])
    arc = [(math.cos(a) * 0.24, math.sin(a) * 0.24) for a in (math.radians(60 + 240 * i / 16) for i in range(17))]
    inner = [(0.09 + math.cos(a) * 0.19, 0.03 + math.sin(a) * 0.19) for a in (math.radians(278 - 194 * i / 14) for i in range(15))]
    gem = [(-0.14, 0.17), (0.14, 0.17), (0.25, 0.05), (0, -0.24), (-0.25, 0.05)]
    parts += [plate(heart, 0.07, "#ff6fae", r=0.025, smooth=60).at(x=-0.24, z=0.1), plate([*arc, *inner], 0.07, "#8f6bff", r=0.018).at(x=0.36, z=0.1), plate(gem, 0.07, SKY, r=0.03).at(x=0.96, z=0.1)]
    parts.append(plate([(-0.09, 0.05), (0.09, 0.05), (0, -0.13)], 0.02, WHITE, r=0.006).at(x=0.96, z=0.165))
    return finish([up(p) for p in parts], reach=0.1)


export("lights", {"booth": booth(), "halo": halo(), **{shape: lamp(shape) for shape in SHAPES}})
export("cups", {"cup": cup(), "table": table(), "star": star()})
export("panel", {"machine": machine()})
export("chest", {"chest": chest(), "hairpin": hairpin()})
export("ticket", {"ticket": ticket()})
