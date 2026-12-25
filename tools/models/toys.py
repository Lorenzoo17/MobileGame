"""Le anteprime dei giochi con i giocattoli: Torre di peluche, La valigia, Rullo, Corsa, Biglie, La banda, Taglia il filo.

Sono grandi circa 3, con il centro vicino all'origine, e guardano verso -y.

    blender --background --factory-startup --python tools/models/toys.py
"""

import math
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from friends import face_on  # noqa: E402
from kit import TINT, ball, bezier, box, disc, drape, export, finish, flow, grid, lathe, loft, plate, slab, star_outline, thick, tube  # noqa: E402
from palette import BLUSH, CREAM, GRASS_DARK, INK, PINK, RED, SKY, STEEL, VIOLET, WHITE, WOOD_LIGHT, YELLOW  # noqa: E402

GOLD = "#ffd43b"


def up(part, y=0.0):
    """Mette in piedi un pezzo fatto in piano: quello che stava sopra guarda verso -y."""
    return part.at(tilt=90).at(y=y)


# --- Torre di peluche ---


def plush(w, color, light, face, h=0.62):
    """Un cuscino di peluche con la faccia, le guance e le zampette."""
    d = 0.86
    skin = box(w, d, h, color, r=h * 0.42, segments=5, cut=0.35).at(z=-h / 2)
    skin.warp(lambda p: (p.x * (1 + 0.05 * math.cos(math.pi * p.z / h)), p.y * (1 + 0.12 * math.cos(math.pi * p.x / w)), p.z * (1 + 0.06 * math.cos(math.pi * p.x / w))))
    skin.smooth = 80
    parts = [skin, *face_on(skin, face, 0.42, z=0.03)]
    parts += [drape(disc(0.06, 0.045, BLUSH, 0.012).at(x=s * 0.27, z=-0.07), skin) for s in (-1, 1)]
    for s in (-1, 1):
        paw = ball(0.13, light, 16, 10).at(size=(1, 0.8, 0.9))
        parts.append(paw.at(x=s * (w / 2 - 0.26), y=-d / 2 - 0.02, z=-h * 0.24))
    return parts


def tower():
    """Il piedistallo e i quattro peluche già impilati, un po' storti."""
    parts = [slab(2.2, 1.15, 0.3, "#2a7f78", corner=0.16, r=0.05).at(z=-0.3), slab(2.24, 1.19, 0.08, YELLOW, corner=0.17, r=0.03).at(z=-0.14)]
    pile = [(0, 1.8, SKY, "#b7e4ff", "quadro"), (0.15, 1.6, PINK, "#ffd3ea", "fiore"), (-0.02, 1.4, "#7fe0c2", "#c4f5e4", "tondo"), (0.13, 1.25, "#c6ee52", "#e6fa9f", "fantasma")]
    for i, (x, w, color, light, face) in enumerate(pile):
        parts += [p.at(x=x, z=0.3 + i * 0.585) for p in plush(w, color, light, face)]
    return finish(parts, reach=0.35, sun=0.25)


def kitten():
    """Il gattino appeso alla gru: il gancio sta a z = 0,85."""
    parts = plush(1.15, GOLD, "#fff0b3", "tondo")
    for s in (-1, 1):
        ear = lathe([(0.17, 0), (0.15, 0.1), (0.07, 0.25), (0, 0.29)], GOLD, 18, smooth=70).at(size=(1, 0.6, 1)).at(lean=s * 14)
        inner = lathe([(0.1, 0), (0.08, 0.07), (0.03, 0.17), (0, 0.19)], PINK, 14, smooth=70).at(size=(1, 0.5, 1)).at(lean=s * 14)
        parts += [ear.at(x=s * 0.36, z=0.24), inner.at(x=s * 0.365, y=-0.06, z=0.27)]
    parts.append(tube(bezier([(0.5, 0.2, -0.1), (0.72, 0.25, -0.05), (0.8, 0.25, 0.14), (0.72, 0.22, 0.28)], 5), lambda u: 0.07 - 0.02 * u, GOLD, 12))
    # La pinza della gru.
    parts += [lathe([(0.13, 0), (0.13, 0.12), (0.09, 0.17), (0, 0.18)], VIOLET, 20).at(z=0.62), ball(0.09, YELLOW, 14, 9).at(z=0.84)]
    for a in (30, 150, 270):
        parts.append(tube(bezier([(0.08, 0, 0.68), (0.3, 0, 0.6), (0.33, 0, 0.42), (0.24, 0, 0.27)], 5), 0.04, STEEL, 9).at(turn=a))
    return finish(parts, reach=0.25)


# --- La valigia dei premi ---

CELL = 0.46


def rim(w, d, corner, n=8):
    out = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n):
            a = math.pi / 2 * (q + i / (n - 1))
            out.append((sx * (w / 2 - corner) + math.cos(a) * corner, sy * (d / 2 - corner) + math.sin(a) * corner))
    return out


def tray(w, d, h, color, lining, wall=0.13, corner=0.26):
    """Mezza valigia: il guscio fuori e la fodera dentro, con il fondo a z = 0."""
    ring = lambda k, z: [(x, y, z) for x, y in rim(w - 2 * k, d - 2 * k, max(0.05, corner - k * 0.8))]  # noqa: E731
    shell = grid([ring(0.05, 0), ring(0.01, 0.03), ring(0, 0.07), ring(0, h - 0.04), ring(0.03, h), ring(wall, h)], color, closed=True, smooth=45)
    bottom = plate(rim(w - 0.1, d - 0.1, corner), 0.02, color, r=0)
    inside = grid([ring(wall, h), ring(wall, 0.1)], lining, closed=True, smooth=30)
    floor = plate(rim(w - 2 * wall, d - 2 * wall, 0.16), 0.02, lining, r=0).at(z=0.085)
    return [shell, bottom, inside, floor]


def piece(cells, color, light):
    """Un premio a caselle, tutto d'un pezzo: gira attorno alle caselle e stacca un filo dai vicini."""
    edges = {}
    for x, y in cells:
        for (ax, ay), (bx, by), beside in (((0, 0), (1, 0), (0, -1)), ((1, 0), (1, 1), (1, 0)), ((1, 1), (0, 1), (0, 1)), ((0, 1), (0, 0), (-1, 0))):
            if (x + beside[0], y + beside[1]) not in cells:
                edges[(x + ax, y + ay)] = (x + bx, y + by)
    start = min(edges)
    loop, here = [start], edges[start]
    while here != start:
        loop.append(here)
        here = edges[here]
    out, gap, n = [], 0.025, len(loop)
    for i in range(n):
        before, at, after = (Vector(loop[(i + k) % n]) for k in (-1, 0, 1))
        a, b = (at - before).normalized(), (after - at).normalized()
        if (a - b).length < 1e-6:
            continue
        inward = Vector((-a.y - b.y, a.x + b.x))
        out.append(tuple(at * CELL + inward * gap))
    parts = [plate(out, 0.3, color, r=0.05, segments=3)]
    parts += [slab(0.27, 0.27, 0.02, light, corner=0.07, r=0.008).at(x=(x + 0.5) * CELL, y=(y + 0.5) * CELL, z=0.293) for x, y in cells]
    return parts


PRIZES = [
    ([(0, 0), (0, 1), (1, 0)], "#ff8270", "#ffb3a6"),
    ([(2, 0), (3, 0), (4, 0)], SKY, "#b7e4ff"),
    ([(0, 2), (1, 2), (1, 1), (2, 1)], GOLD, "#fff0a6"),
]


def suitcase():
    w, d = 5 * CELL + 0.34, 3 * CELL + 0.34
    leather, dark, lining = "#b4713f", "#8a4f2a", "#3d2f78"
    parts = tray(w, d, 0.42, leather, lining)
    parts += [slab(CELL - 0.05, CELL - 0.05, 0.015, "#54449c", corner=0.06, r=0).at(x=(x - 2) * CELL, y=(y - 1) * CELL, z=0.1) for x in range(5) for y in range(3)]
    for cells, color, light in PRIZES:
        parts += [p.at(x=-2.5 * CELL, y=-1.5 * CELL, z=0.115) for p in piece(cells, color, light)]
    # Gli angoli rinforzati, i fermagli e la maniglia davanti.
    for x in (-0.72, 0.72):
        parts.append(box(0.2, 0.07, 0.24, YELLOW, r=0.025).at(x=x, y=-d / 2 - 0.02, z=0.14))
    parts.append(tube(bezier([(-0.34, -d / 2 + 0.02, 0.2), (-0.32, -d / 2 - 0.17, 0.2), (0, -d / 2 - 0.23, 0.2), (0.32, -d / 2 - 0.17, 0.2), (0.34, -d / 2 + 0.02, 0.2)], 6), 0.055, dark, 12))
    # Il coperchio, aperto all'indietro.
    lid = tray(w, d, 0.3, leather, lining)
    lid += [box(0.1, d - 0.3, 0.02, RED, r=0.006).at(x=x, z=0.1) for x in (-0.55, 0.55)]
    lid.append(plate(star_outline(5, 0.34, 0.17, soft=0.15), 0.05, YELLOW, r=0.015).at(z=0.1))
    # Il fondo del coperchio guarda chi gioca: gira attorno al bordo di dietro.
    parts += [p.at(y=d / 2).at(tilt=72).at(y=d / 2 + 0.12, z=0.34) for p in lid]
    return finish(parts, reach=0.3, sun=0.25)


def falling():
    """Il premio che scende nel posto libero: il suo angolo sta nello stesso punto della valigia."""
    cells = [(3, 1), (4, 1), (3, 2), (4, 2)]
    return finish([p.at(x=-2.5 * CELL, y=-1.5 * CELL, z=0.115) for p in piece(cells, "#6fd98a", "#b4f2c0")], reach=0.1)


# --- Rullo di colore ---


def tile():
    skin = slab(0.95, 0.95, 0.26, TINT, corner=0.12, r=0.045, segments=3).at(z=-0.26)
    return finish([skin], reach=0.01)


def block():
    """Il blocco in piedi, alto due caselle, con lo spigolo di destra nell'origine."""
    skin = box(0.9, 0.9, 1.9, TINT, r=0.13, segments=4)
    return finish([p.at(x=-0.5) for p in [skin, *face_on(skin, "quadro", 0.42, z=1.35)]], reach=0.05)


# --- Corsa al tramonto ---


def hedgehog():
    """Il riccio, che guarda verso +x: il muso chiaro e gli aculei all'indietro."""
    spine, dark, skin = "#7a4d33", "#5a3626", "#f2cda0"
    body = loft(flow([(-0.62, 0, 0.3, 0.3), (-0.5, 0.33, 0.08, 0.62), (-0.1, 0.5, 0.03, 0.86), (0.3, 0.42, 0.04, 0.72), (0.5, 0.3, 0.07, 0.52)], 4), spine, 24)
    head = loft(flow([(0.18, 0.36, 0.08, 0.62), (0.45, 0.33, 0.07, 0.57), (0.66, 0.19, 0.12, 0.4), (0.84, 0.08, 0.17, 0.3), (0.88, 0, 0.23, 0.23)], 4), skin, 22)
    parts = [body, head, ball(0.075, INK, 14, 9).at(x=0.88, z=0.25)]
    golden = math.pi * (3 - math.sqrt(5))
    for i in range(130):
        z = 1 - (i + 0.5) / 130 * 1.05
        r = math.sqrt(max(0, 1 - z * z))
        way = Vector((math.cos(i * golden) * r, math.sin(i * golden) * r, z))
        if way.x > 0.62 or (way.x > 0.35 and z < 0.35):
            continue
        root = Vector((-0.1 + way.x * 0.5, way.y * 0.44, 0.36 + way.z * 0.44))
        # Gli aculei escono e si piegano un po' verso la coda.
        aim = (way + Vector((-0.55, 0, 0.12))).normalized()
        parts.append(tube([root, root + aim * 0.13, root + aim * 0.27], lambda u: 0.062 * (1 - u) + 0.006, dark if i % 3 else "#a06c49", 6))
    for s in (-1, 1):
        parts.append(ball(0.052, INK, 12, 8).at(x=0.62, y=s * 0.2, z=0.4))
        parts.append(ball(0.09, skin, 12, 8).at(size=(0.6, 0.5, 1)).at(x=0.36, y=s * 0.33, z=0.58))
        parts += [ball(0.1, "#d9a874", 12, 8).at(size=(1.25, 0.8, 0.6)).at(x=x, y=s * 0.24, z=0.05) for x in (-0.3, 0.32)]
    return finish(parts, reach=0.22, floor=0)


def tuft():
    """Un ciuffo d'erba con un fiore."""
    blades = [lathe([(0.055, 0), (0.05, 0.1), (0.025, 0.24), (0, 0.34)], GRASS_DARK, 8).at(lean=s).at(turn=t) for t, s in ((0, 0), (20, 30), (200, 28), (110, 24), (290, 26))]
    petals = [ball(0.055, PINK, 10, 6, 0.6).at(x=math.cos(a) * 0.075, z=math.sin(a) * 0.075) for a in (2 * math.pi * i / 5 for i in range(5))]
    flower = [p.at(x=0.13, y=-0.05, z=0.42) for p in [*petals, ball(0.05, YELLOW, 10, 6).at(y=-0.03)]]
    return finish([*blades, tube([(0, 0, 0), (0.06, -0.02, 0.2), (0.13, -0.04, 0.4)], 0.018, GRASS_DARK, 6), *flower], reach=0.15)


# --- La pista delle biglie ---


def lane():
    """La pista di legno con le sponde rosse e il bersaglio in fondo."""
    w, long = 1.9, 3.1
    parts = []
    for i in range(5):
        x = (i - 2) * w / 5
        parts.append(box(w / 5 - 0.008, long, 0.2, "#f3c98b" if i % 2 else "#ecbd78", r=0.012, segments=1).at(x=x, z=-0.2))
    for s in (-1, 1):
        parts.append(slab(0.2, long + 0.2, 0.4, RED, corner=0.09, r=0.045).at(x=s * (w / 2 + 0.09), z=-0.22))
    parts.append(slab(w + 0.38, 0.2, 0.4, RED, corner=0.09, r=0.045).at(y=long / 2 + 0.09, z=-0.22))
    for i, (r, color) in enumerate(((0.68, RED), (0.52, CREAM), (0.36, RED), (0.19, YELLOW))):
        parts.append(lathe([(r, 0), (r, 0.006 + i * 0.005), (0, 0.006 + i * 0.005)], color, 40).at(y=0.8))
    parts.append(box(w - 0.1, 0.05, 0.008, CREAM, r=0).at(y=-1.15))
    peg = lathe([(0.17, 0), (0.17, 0.07), (0.1, 0.1), (0.09, 0.26), (0.17, 0.3), (0.18, 0.36), (0.12, 0.42), (0, 0.44)], SKY, 24, smooth=60)
    peg.paint(WHITE, lambda c, n: 0.1 < c.z < 0.28)
    parts.append(peg.at(x=-0.52, y=-0.15))
    return finish(parts, reach=0.25, sun=0.3)


def marble():
    """Una biglia di vetro della tinta scelta, con la sua spirale chiara."""
    glass = ball(0.22, TINT, 40, 24)
    glass.paint(WHITE, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 20) + 0.01) % 20 < 4)

    def twist(p):
        a = p.z * 7
        return p.x * math.cos(a) - p.y * math.sin(a), p.x * math.sin(a) + p.y * math.cos(a), p.z

    # Prima si colorano gli spicchi, poi la biglia si torce: le righe girano e restano nette.
    return finish([glass.warp(twist)], reach=0.01)


# --- La banda stonata ---


def drum():
    parts = [lathe([(1.0, -0.5), (1.03, -0.25), (1.03, 0.25), (1.0, 0.5)], RED, 44, smooth=70)]
    for z in (-0.5, 0.5):
        parts.append(lathe([(0.96, -0.1), (1.08, -0.1), (1.11, -0.06), (1.11, 0.06), (1.08, 0.1), (0.98, 0.1), (0.96, 0.05)], YELLOW, 44).at(z=z))
    parts += [lathe([(0.98, 0.545), (0.95, 0.565), (0, 0.575)], CREAM, 40), lathe([(0, -0.56), (0.98, -0.56)], VIOLET, 40).flip()]
    zig = 11
    path = []
    for i in range(zig * 2):
        a = math.pi * i / zig - math.pi / 2 + math.pi / zig / 2
        path.append((math.cos(a) * 1.055, math.sin(a) * 1.055, 0.38 if i % 2 else -0.38))
    for a, b in zip(path, [*path[1:], path[0]]):
        mids = [Vector(a).lerp(Vector(b), k / 6) for k in range(7)]
        parts.append(tube([(p.x * 1.055 / math.hypot(p.x, p.y), p.y * 1.055 / math.hypot(p.x, p.y), p.z) for p in mids], 0.028, CREAM, 7))
    parts += [ball(0.06, YELLOW, 12, 8).at(x=p[0], y=p[1], z=p[2]) for p in path]
    return finish(parts, reach=0.25)


def stick():
    """Una bacchetta impugnata nell'origine: la punta sta verso +x."""
    return finish([tube([(-0.2, 0, 0), (0.4, 0, 0), (1.0, 0, 0)], lambda u: 0.062 - 0.022 * u, WOOD_LIGHT, 12), ball(0.12, CREAM, 18, 12).at(x=1.05), tube([(-0.2, 0, 0), (0.12, 0, 0)], 0.068, RED, 12)], reach=0.08)


def note():
    """Una nota della tinta scelta, in piedi verso -y."""
    head = ball(0.19, TINT, 20, 12).at(size=(1.25, 0.6, 0.9)).at(lean=-18)
    flag = loft(flow([(0.0, 0.05, 0.62, 0.84), (0.16, 0.05, 0.5, 0.72), (0.27, 0.04, 0.34, 0.52), (0.3, 0.0, 0.26, 0.28)], 3), TINT, 12)
    return finish([head, tube([(0, 0, 0), (0, 0, 0.8)], 0.05, TINT, 10).at(x=0.19), flag.at(x=0.17)], reach=0.05)


# --- Taglia il filo ---


def bomb():
    """La bomba di coriandoli, con la faccina e la miccia che esce dal tappo."""
    skin = ball(1.12, "#4a3aa8", 48, 30)
    parts = [skin, *face_on(skin, "quadro", 1.02, z=0.02, out=0.03)]
    parts += [drape(disc(0.15, 0.1, "#ff8fc7", 0.02).at(x=s * 0.62, z=-0.2), skin) for s in (-1, 1)]
    parts.append(lathe([(0.4, 1.0), (0.46, 1.03), (0.46, 1.27), (0.41, 1.32), (0.2, 1.33), (0.16, 1.3), (0, 1.3)], YELLOW, 32, smooth=45))
    parts.append(tube(bezier(FUSE, 10), 0.075, CREAM, 12))
    return finish(parts, reach=0.2)


FUSE = [(0, 0, 1.28), (0.05, 0, 1.55), (0.36, 0, 1.76), (0.8, 0, 1.66), (1.15, 0, 1.72)]


def spark():
    """La scintilla: due stelle una dentro l'altra."""
    big = up(plate(star_outline(8, 0.3, 0.15), 0.06, "#ff9f1c", r=0.015), 0.03)
    small = up(plate(star_outline(8, 0.19, 0.1), 0.12, "#fff1a8", r=0.02), 0.06).at(lean=22)
    return finish([big, small], reach=0.01)


def blade():
    """Mezza forbice, con il perno nell'origine: la lama va verso -x e l'anello verso +x."""
    steel = plate([(0.12, 0.05), (0.1, -0.06), (-0.62, -0.02), (-0.7, 0.02), (-0.5, 0.09), (-0.1, 0.1)], 0.05, STEEL, r=0.014)
    ring = [(0.55 + math.cos(a) * 0.21, -0.2 + math.sin(a) * 0.17, 0.025) for a in (2 * math.pi * i / 24 for i in range(24))]
    arm = tube([(0.04, 0.02, 0.025), (0.24, -0.04, 0.025), (0.38, -0.12, 0.025)], 0.05, RED, 9)
    return finish([up(p) for p in [steel, arm, tube(ring, 0.055, RED, 10, closed=True), ball(0.055, YELLOW, 12, 8, 0.6).at(z=0.05)]], reach=0.06)


def bit():
    """Un coriandolo della tinta scelta, un po' curvo."""
    skin = grid([[(-0.13 + 0.26 * u, 0.07 * math.sin(math.pi * v), -0.19 + 0.38 * v) for u in (0, 1)] for v in [i / 6 for i in range(7)]], TINT)
    return finish([thick(skin, 0.035)], reach=0.01)


export("plush", {"tower": tower(), "kitten": kitten()})
export("suitcase", {"suitcase": suitcase(), "falling": falling()})
export("roller", {"tile": tile(), "block": block()})
export("hedgehog", {"hedgehog": hedgehog(), "tuft": tuft()})
export("marbles", {"lane": lane(), "marble": marble()})
export("drum", {"drum": drum(), "stick": stick(), "note": note()})
export("bomb", {"bomb": bomb(), "spark": spark(), "blade": blade(), "bit": bit()})
