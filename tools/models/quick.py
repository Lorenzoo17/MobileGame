"""Le anteprime dei giochi veloci: un file piccolo per ognuno.

    blender --background --factory-startup --python tools/models/quick.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from friends import body, face_on  # noqa: E402
from kit import ball, bezier, box, export, finish, lathe, plate, slab, star_outline, tube  # noqa: E402
from palette import CORAL, CREAM, INK, MINT, ORANGE, PINK, SKY, STEEL, WHITE, WOOD, WOOD_DARK, WOOD_LIGHT, YELLOW  # noqa: E402

PURPLE, GREEN = "#7a2fb5", "#3ddc84"


def round_(r, h, color, sides=28, edge=0.04):
    """Un disco in piedi che guarda verso -y, dagli spigoli morbidi: la faccia davanti sta a y = -h."""
    return lathe([(0, 0), (r - edge, 0), (r, edge), (r, h - edge), (r - edge, h), (0, h)], color, sides, smooth=35).at(tilt=90)


def character(shape, color, size, z):
    skin = body(shape)
    skin.paint(color, lambda c, n: True)
    return [p.at(size=size).at(z=z) for p in [skin, *face_on(skin, shape, 1)]]


def upright(outline, depth, color, r=0.03):
    """Una sagoma in piedi, con lo spessore in profondità."""
    return plate(outline, depth, color, r=r).at(tilt=90)


# ---------------------------------------------------------------- Dita veloci: il pallone e la pompa


def balloon():
    skin = lathe([(0, -0.02), (0.07, 0.02), (0.05, 0.1), (0.3, 0.26), (0.62, 0.6), (0.76, 1.0), (0.7, 1.36), (0.44, 1.66), (0, 1.78)], CORAL, 28, smooth=80)
    face = face_on(skin, "tondo", 0.62, z=1.02)
    shine = ball(0.1, "#ffd9d2", 12, 6).at(size=(0.8, 0.3, 1.5), lean=28).at(x=-0.42, y=-0.5, z=1.4)
    return finish([skin, *face, shine], reach=0.4)


def pump():
    parts = [slab(0.66, 0.4, 0.09, CORAL, corner=0.12, r=0.03)]
    parts.append(lathe([(0.17, 0.08), (0.17, 0.7), (0.13, 0.76), (0, 0.76)], PURPLE, 18, smooth=40))
    parts.append(lathe([(0.185, 0.16), (0.185, 0.24)], YELLOW, 18, smooth=40))
    hose = bezier([(-0.15, 0, 0.14), (-0.5, -0.05, 0.05), (-0.95, 0, 0.12), (-1.05, 0, 0.42)], 6)
    parts.append(tube(hose, 0.05, INK, 8))
    return finish(parts, reach=0.3)


def handle():
    parts = [lathe([(0.04, 0), (0.04, 0.62)], STEEL, 10), tube([(-0.24, 0, 0.62), (0, 0, 0.64), (0.24, 0, 0.62)], 0.07, YELLOW, 10)]
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- Riflessi pronti: il lampione, acceso e spento


def lamp(on):
    parts = [lathe([(0.34, 0), (0.34, 0.07), (0.16, 0.16), (0.09, 0.3), (0.08, 0.95), (0.13, 1.0)], PURPLE, 20, smooth=40)]
    parts.append(lathe([(0.16, 0.98), (0.34, 1.12), (0.32, 1.18), (0, 1.18)], YELLOW, 22, smooth=35))
    globe = ball(0.58, GREEN if on else "#6a5a9c", 28, 16)
    marks = []
    if on:
        marks = face_on(globe, "fantasma", 0.62)
    else:
        for s in (-1, 1):
            marks.append(tube([(s * 0.32, -0.49, 0.04), (s * 0.23, -0.55, -0.03), (s * 0.12, -0.58, 0.04)], 0.032, INK, 7))
        marks.append(tube([(-0.08, -0.56, -0.2), (0.08, -0.56, -0.2)], 0.032, INK, 7))
    parts += [p.at(z=1.7) for p in [globe, *marks]]
    parts.append(lathe([(0.3, 2.19), (0.33, 2.24), (0.1, 2.42), (0.06, 2.52), (0, 2.54)], YELLOW, 22, smooth=35))
    return finish(parts, reach=0.4)


# ---------------------------------------------------------------- Conti al volo: la lavagna e i segni


def board():
    parts = [box(2.1, 0.14, 1.42, WOOD_DARK, r=0.06).at(z=0.42), box(1.84, 0.1, 1.16, "#1f5a4c", r=0.03).at(y=-0.05, z=0.55)]
    parts.append(box(1.5, 0.2, 0.07, WOOD_LIGHT, r=0.03).at(y=-0.13, z=0.38))
    parts.append(tube([(0.3, -0.18, 0.49), (0.52, -0.18, 0.49)], 0.04, WHITE, 8))
    parts.append(tube([(-0.5, -0.18, 0.49), (-0.3, -0.18, 0.49)], 0.04, PINK, 8))
    for s in (-1, 1):
        parts.append(tube([(s * 0.75, 0.05, 1.7), (s * 0.95, 0.05, 0)], 0.06, WOOD, 8))
    # Il conto: 2 + 3 =
    y = -0.115
    two = [(-0.7, y, 1.38), (-0.58, y, 1.47), (-0.45, y, 1.36), (-0.5, y, 1.2), (-0.7, y, 0.95), (-0.42, y, 0.95)]
    three = [(0.1, y, 1.42), (0.24, y, 1.47), (0.34, y, 1.34), (0.2, y, 1.22), (0.36, y, 1.08), (0.24, y, 0.94), (0.08, y, 1.0)]
    parts += [tube(bezier(two, 4), 0.034, WHITE, 7), tube(bezier(three, 4), 0.034, WHITE, 7)]
    parts += [tube([(-0.28, y, 1.2), (-0.02, y, 1.2)], 0.034, YELLOW, 7), tube([(-0.15, y, 1.07), (-0.15, y, 1.33)], 0.034, YELLOW, 7)]
    parts += [tube([(0.5, y, z), (0.74, y, z)], 0.034, WHITE, 7) for z in (1.13, 1.26)]
    return finish(parts, reach=0.4)


def sign(kind):
    parts = []
    arms = [0, 90] if kind != "meno" else [0]
    for a in arms:
        turned = a + (45 if kind == "per" else 0)
        parts.append(box(0.62, 0.2, 0.2, {"piu": YELLOW, "per": CORAL, "meno": SKY}[kind], r=0.07, segments=3).at(z=-0.1).at(lean=turned))
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- La mano che regge il vassoio


def glove():
    palm = ball(0.36, CORAL, 22, 12).at(size=(1.05, 0.85, 0.5)).at(z=-0.18)
    parts = [palm]
    for x, y in ((-0.3, -0.1), (-0.12, -0.27), (0.1, -0.27), (0.29, -0.12)):
        parts.append(tube([(x * 0.8, y * 0.7, -0.17), (x * 1.15, y * 1.1, -0.08), (x * 1.22, y * 1.15, 0.08)], 0.088, CORAL, 10))
        parts.append(ball(0.088, CORAL, 10, 6).at(x=x * 1.22, y=y * 1.15, z=0.08))
    parts.append(lathe([(0.2, -0.46), (0.25, -0.42), (0.25, -0.34), (0.2, -0.3)], YELLOW, 20, smooth=40))
    parts.append(lathe([(0, -0.95), (0.24, -0.95), (0.19, -0.42)], CREAM, 18, smooth=40))
    return finish(parts, reach=0.35)


# ---------------------------------------------------------------- Dritto al centro


def paper():
    """La figura: una stella su un foglio dagli angoli tondi."""
    parts = [slab(1.95, 1.95, 0.12, CREAM, corner=0.3, r=0.04).at(tilt=90).at(y=0.06)]
    parts.append(upright(star_outline(5, 0.8, 0.42, 0.16), 0.12, SKY, r=0.03).at(y=-0.03))
    parts.append(round_(0.07, 0.16, MINT, 16, 0.02).at(y=-0.02))
    return finish(parts, reach=0.3)


def aim():
    ring = [(0.34 * math.cos(2 * math.pi * i / 28), 0, 0.34 * math.sin(2 * math.pi * i / 28)) for i in range(28)]
    parts = [tube(ring, 0.045, CORAL, 8, closed=True)]
    for a in range(4):
        c, s = math.cos(math.pi / 2 * a), math.sin(math.pi / 2 * a)
        parts.append(tube([(c * 0.17, 0, s * 0.17), (c * 0.54, 0, s * 0.54)], 0.045, CORAL, 8))
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- Blocco su blocco

LAYERS = [CORAL, ORANGE, YELLOW, "#c6ee52", MINT, SKY]


def tower():
    parts = []
    x = y = 0.0
    side = 1.36
    for i, color in enumerate(LAYERS):
        x, y = x + [0, 0.05, -0.03, 0.05, 0, -0.04][i], y + [0, -0.03, 0.05, 0.02, -0.05, 0][i]
        parts.append(box(side, side, 0.29, color, r=0.035).at(x=x, y=y, z=i * 0.29))
        side -= [0, 0.05, 0.04, 0.05, 0.03, 0][i]
    return finish(parts, reach=0.35)


def block():
    return finish([box(1.18, 1.18, 0.29, PINK, r=0.035)], reach=0.3)


# ---------------------------------------------------------------- Lancio dei coltelli


def knife(color, **where):
    """La punta sta in (0, 0) e guarda in alto."""
    blade = upright([(-0.1, -0.46), (0.1, -0.46), (0.1, -0.2), (0, 0), (-0.1, -0.2)], 0.05, STEEL, r=0.015).at(y=0.025)
    guard = box(0.28, 0.12, 0.08, YELLOW, r=0.03).at(z=-0.53)
    grip = lathe([(0, -0.96), (0.06, -0.94), (0.08, -0.85), (0.06, -0.53)], color, 12)
    return [p.at(**where) for p in (blade, guard, grip)]


def wheel():
    parts = [round_(0.78, 0.26, WOOD_DARK, 36).at(y=0.13), round_(0.68, 0.3, WOOD_LIGHT, 36).at(y=0.13)]
    for r in (0.5, 0.3):
        ring = [(r * math.cos(2 * math.pi * i / 30), -0.17, r * math.sin(2 * math.pi * i / 30)) for i in range(30)]
        parts.append(tube(ring, 0.016, WOOD, 5, closed=True))
    parts.append(round_(0.14, 0.34, CORAL, 20).at(y=0.13))
    for a, color in ((20, CORAL), (105, MINT), (160, CORAL), (250, MINT)):
        for p in knife(color, z=-0.62):
            parts.append(p.at(lean=a))
    return finish(parts, reach=0.35)


def flying():
    return finish(knife(CORAL), reach=0.2)


# ---------------------------------------------------------------- Segui la freccia


def arrow(color):
    outline = [(0, 0.62), (0.6, 0.02), (0.27, 0.02), (0.27, -0.6), (-0.27, -0.6), (-0.27, 0.02), (-0.6, 0.02)]
    part = upright(outline, 0.34, color, r=0.07).at(y=0.17)
    return finish([part], reach=0.3)


# ---------------------------------------------------------------- Il serpentone


def snake():
    path = bezier([(1.0, 0.3, 0.2), (0.55, -0.32, 0.2), (0.05, 0.28, 0.2), (-0.42, -0.24, 0.2), (-0.86, 0.12, 0.26), (-0.92, 0.0, 0.8), (-0.78, -0.1, 1.05)], 7)
    parts = [tube(path, lambda u: 0.2 * min(1, 0.25 + u * 4), MINT, 14, smooth=80)]
    for i in range(6, len(path) - 6, 5):
        p = path[i]
        parts.append(ball(0.1, YELLOW, 10, 6).at(size=(1, 1, 0.45)).at(x=p.x, y=p.y, z=p.z + 0.17))
    head = ball(0.36, MINT, 22, 14).at(size=(1, 1.1, 0.86))
    marks = []
    for s in (-1, 1):
        marks.append(ball(0.12, WHITE, 14, 8).at(x=s * 0.16, y=-0.24, z=0.18))
        marks.append(ball(0.066, INK, 12, 8).at(x=s * 0.165, y=-0.335, z=0.2))
    marks.append(tube(bezier([(-0.17, -0.345, -0.06), (0, -0.4, -0.12), (0.17, -0.345, -0.06)], 4), 0.026, INK, 6))
    marks.append(tube([(0.02, -0.38, -0.12), (0.03, -0.56, -0.17)], 0.03, "#ff5a5f", 6))
    parts += [p.at(turn=28).at(x=-0.7, y=-0.14, z=1.2) for p in [head, *marks]]
    return finish(parts, reach=0.4)


def sweet():
    parts = [ball(0.24, "#ff5a5f", 18, 10)]
    for s in (-1, 1):
        fan = [(0, -0.05), (0.27, -0.2), (0.22, -0.08), (0.29, 0), (0.22, 0.08), (0.27, 0.2), (0, 0.05)]
        parts.append(upright([(s * (0.18 + x), z) for x, z in fan], 0.07, CREAM, r=0.015).at(y=0.035))
    parts.append(tube([(-0.12, -0.17, 0.14), (0, -0.2, 0.17), (0.1, -0.18, 0.14)], 0.025, WHITE, 6))
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- Salta la corda


def jumper():
    parts = character("goccia", SKY, 0.52, 0.72)
    for s in (-1, 1):
        parts.append(tube([(s * 0.18, 0, 0.3), (s * 0.24, -0.05, 0.1), (s * 0.2, 0.04, -0.02)], 0.06, INK, 8))
        parts.append(tube([(s * 0.42, 0, 0.66), (s * 0.66, -0.06, 0.62), (s * 0.86, 0, 0.72)], 0.06, INK, 8))
        parts.append(ball(0.09, CREAM, 12, 8).at(x=s * 0.88, z=0.72))
    return finish(parts, reach=0.3)


def rope():
    """L'arco della corda, con le mani sull'asse di giro (z = 0)."""
    points = [(-0.88 + 1.76 * i / 24, 0, -1.02 * math.sin(math.pi * i / 24) ** 0.62) for i in range(25)]
    parts = [tube(points, 0.05, YELLOW, 8)]
    for s in (-1, 1):
        parts.append(tube([(s * 0.8, 0, 0.0), (s * 1.02, 0, 0.0)], 0.07, CORAL, 10))
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- Tempo scaduto


def watch():
    parts = [round_(0.95, 0.34, CORAL, 40, 0.06).at(y=0.17), round_(0.78, 0.38, CREAM, 40, 0.03).at(y=0.17)]
    for i in range(12):
        a = 2 * math.pi * i / 12
        s, c = math.sin(a), math.cos(a)
        low = 0.58 if i % 3 == 0 else 0.64
        parts.append(tube([(s * low, -0.215, c * low), (s * 0.7, -0.215, c * 0.7)], 0.03 if i % 3 == 0 else 0.02, INK, 6))
    parts.append(lathe([(0.13, 0.92), (0.13, 1.08)], YELLOW, 14, smooth=40))
    parts.append(lathe([(0.2, 1.07), (0.25, 1.12), (0.25, 1.24), (0.2, 1.29), (0, 1.29)], CORAL, 20, smooth=40))
    parts += [box(0.2, 0.2, 0.26, YELLOW, r=0.05).at(x=-0.1, z=0.94).at(lean=a) for a in (38,)]
    return finish(parts, reach=0.3)


def watch_hand():
    parts = [tube([(0, 0, -0.14), (0, 0, 0.56)], 0.042, INK, 8), round_(0.1, 0.09, INK, 16, 0.02).at(y=0.045)]
    return finish(parts, reach=0.1)


# ---------------------------------------------------------------- Uno dopo l'altro

DIGITS = {
    1: [(-0.13, 0.15), (0.02, 0.27), (0.02, -0.25)],
    2: [(-0.16, 0.13), (-0.08, 0.26), (0.1, 0.25), (0.15, 0.1), (0.0, -0.08), (-0.17, -0.25), (0.18, -0.25)],
    3: [(-0.15, 0.2), (0.0, 0.28), (0.15, 0.17), (0.02, 0.02), (0.17, -0.12), (0.02, -0.27), (-0.17, -0.18)],
}


def numbered(n, color):
    """Un palloncino con il numero davanti; il filo scende da (0, 0)."""
    skin = lathe([(0, 0.0), (0.07, 0.03), (0.05, 0.09), (0.26, 0.24), (0.47, 0.55), (0.52, 0.84), (0.42, 1.12), (0.2, 1.28), (0, 1.32)], color, 24, smooth=80)
    points = [(x * 0.86, 0, z * 0.95) for x, z in DIGITS[n]]
    line = points if n == 1 else bezier(points, 4)
    # Il numero segue la curva del palloncino.
    marks = [tube([(x, -0.03 - math.sqrt(max(0.02, 0.27 - x * x - (z * 0.9) ** 2)), z + 0.78) for x, _, z in line], 0.045, INK, 8)]
    thread = tube(bezier([(0, 0, 0.02), (0.06, 0, -0.3), (-0.04, 0, -0.62), (0.03, 0, -0.95)], 4), 0.018, INK, 6)
    return finish([skin, thread, *marks], reach=0.3)


# ---------------------------------------------------------------- Il colore bugiardo: la tavolozza e il pennello


def palette_board():
    outline = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        r = 1.0 + 0.07 * math.cos(2 * a) - 0.24 * math.exp(-(((a - 5.2) / 0.32) ** 2))
        outline.append((1.12 * r * math.cos(a), 0.86 * r * math.sin(a)))
    parts = [upright(outline, 0.16, WOOD_LIGHT, r=0.05).at(y=0.08)]
    for x, z, color in ((-0.62, 0.18, "#f0323c"), (-0.14, 0.5, "#ffc800"), (0.42, 0.42, "#17b26a"), (0.72, -0.06, "#2f7bff")):
        parts.append(ball(0.25, color, 18, 10).at(size=(1, 0.42, 0.92)).at(x=x, y=-0.1, z=z))
    return finish(parts, reach=0.3)


def brush():
    """La punta sta in (0, 0) e il manico va in alto."""
    parts = [lathe([(0, 0), (0.07, 0.1), (0.13, 0.26), (0.11, 0.42)], "#17b26a", 16, smooth=60)]
    parts.append(lathe([(0.115, 0.4), (0.12, 0.62), (0.08, 0.66)], STEEL, 16, smooth=40))
    parts.append(lathe([(0.075, 0.64), (0.1, 0.9), (0.05, 1.7), (0, 1.75)], CORAL, 16, smooth=60))
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- Salto al millimetro


def lily():
    outline = [(0, 0)] + [(0.95 * math.cos(math.radians(a)), 0.95 * math.sin(math.radians(a))) for a in range(-70, 251, 10)]
    parts = [plate(outline, 0.12, "#5ecb6b", r=0.04)]
    parts.append(lathe([(0, 0.1), (0.5, 0.1), (0.5, 0.135), (0, 0.135)], "#8be08a", 28, smooth=35))
    parts.append(lathe([(0, 0.12), (0.22, 0.12), (0.22, 0.16), (0, 0.16)], YELLOW, 22, smooth=35))
    return finish(parts, reach=0.3)


def frog():
    """Seduta, che guarda verso -y; i piedi stanno a z = 0."""
    parts = [ball(0.42, GREEN, 24, 14).at(size=(1.08, 1.0, 0.84)).at(z=0.4)]
    parts.append(ball(0.3, "#c9f7b0", 20, 12).at(size=(1.0, 0.7, 0.9)).at(y=-0.2, z=0.3))
    for s in (-1, 1):
        parts.append(ball(0.17, GREEN, 16, 10).at(x=s * 0.24, y=-0.08, z=0.74))
        parts.append(ball(0.12, WHITE, 14, 8).at(x=s * 0.25, y=-0.19, z=0.77))
        parts.append(ball(0.065, INK, 12, 8).at(x=s * 0.25, y=-0.285, z=0.78))
        parts.append(ball(0.22, GREEN, 16, 10).at(size=(0.75, 1.2, 0.95)).at(x=s * 0.42, y=0.1, z=0.22))
        parts.append(tube([(s * 0.42, 0.06, 0.06), (s * 0.5, -0.2, 0.05), (s * 0.58, -0.32, 0.04)], 0.06, GREEN, 8))
        parts.append(tube([(s * 0.24, -0.26, 0.3), (s * 0.27, -0.38, 0.12), (s * 0.25, -0.46, 0.04)], 0.055, GREEN, 8))
    parts.append(tube(bezier([(-0.22, -0.4, 0.5), (0, -0.455, 0.43), (0.22, -0.4, 0.5)], 5), 0.024, INK, 6))
    return finish(parts, reach=0.35)


# ---------------------------------------------------------------- Trova l'intruso


def crowd_face(odd):
    skin = body("tondo")
    skin.paint(PINK, lambda c, n: True)
    # L'intruso ha un occhio chiuso: è la faccia di un altro personaggio.
    return finish([skin, *face_on(skin, "trifoglio" if odd else "tondo", 1)], reach=0.35)


def lens():
    ring = [(0.5 * math.cos(2 * math.pi * i / 30), 0, 0.5 * math.sin(2 * math.pi * i / 30)) for i in range(30)]
    parts = [tube(ring, 0.075, YELLOW, 10, closed=True)]
    parts.append(tube([(0.38, 0, -0.38), (0.52, 0, -0.52)], 0.07, STEEL, 10))
    parts.append(tube([(0.5, 0, -0.5), (0.95, 0, -0.95)], 0.1, PURPLE, 12))
    return finish(parts, reach=0.2)


# ---------------------------------------------------------------- Quanto è lungo?


def ruler():
    parts = [box(2.3, 0.14, 0.52, YELLOW, r=0.05).at(z=-0.26)]
    for i in range(21):
        x = -1.0 + i * 0.1
        tall = 0.26 if i % 5 == 0 else 0.15
        parts.append(tube([(x, -0.075, 0.22), (x, -0.075, 0.22 - tall)], 0.014, INK, 5))
    return finish(parts, reach=0.2)


def stroke():
    """La riga da misurare, con le due stanghette in fondo; lunga 1, si allarga da sinistra."""
    parts = [tube([(0, 0, 0), (1, 0, 0)], 0.075, CORAL, 12)]
    return finish(parts, reach=0.2)


def stop_mark():
    return finish([tube([(0, 0, -0.2), (0, 0, 0.2)], 0.06, INK, 10)], reach=0.2)


# ---------------------------------------------------------------- Non farlo cadere


def tray():
    parts = [slab(2.2, 1.0, 0.1, STEEL, corner=0.3, r=0.04)]
    parts.append(slab(0.62, 0.8, 0.02, YELLOW, corner=0.1, r=0.005).at(z=0.095))
    rim = []
    for cx, cy, a0 in ((0.76, 0.16, 0), (-0.76, 0.16, 90), (-0.76, -0.16, 180), (0.76, -0.16, 270)):
        rim += [(cx + 0.31 * math.cos(math.radians(a0 + a)), cy + 0.31 * math.sin(math.radians(a0 + a)), 0.12) for a in (0, 30, 60, 90)]
    parts.append(tube(rim, 0.035, "#ffffff", 8, closed=True))
    return finish(parts, reach=0.3)


def cube():
    parts = [box(0.62, 0.62, 0.6, "#bfeeff", r=0.11, segments=4)]
    for s in (-1, 1):
        parts.append(ball(0.055, INK, 12, 8).at(size=(1, 0.5, 1.35)).at(x=s * 0.12, y=-0.312, z=0.34))
    parts.append(tube(bezier([(-0.09, -0.318, 0.21), (0, -0.322, 0.16), (0.09, -0.318, 0.21)], 4), 0.02, INK, 6))
    parts.append(tube([(-0.2, -0.312, 0.5), (-0.08, -0.314, 0.51)], 0.024, WHITE, 6))
    return finish(parts, reach=0.3)


# ---------------------------------------------------------------- Acchiappa la mosca


def fly():
    violet = "#6f5bb5"
    parts = [ball(0.4, violet, 22, 14).at(size=(0.92, 1.2, 0.88)).at(y=0.24), ball(0.33, violet, 22, 14).at(y=-0.36, z=0.06)]
    for s in (-1, 1):
        parts.append(ball(0.21, "#ff5a5f", 18, 12).at(x=s * 0.21, y=-0.54, z=0.16))
        parts.append(ball(0.06, WHITE, 10, 6).at(x=s * 0.23, y=-0.72, z=0.25))
        for i, y in enumerate((-0.1, 0.18, 0.44)):
            parts.append(tube([(s * 0.26, y, -0.18), (s * 0.5, y + 0.02 * i, -0.24), (s * 0.58, y - 0.06, -0.5)], 0.035, INK, 6))
        parts.append(tube([(s * 0.08, -0.62, 0.3), (s * 0.16, -0.78, 0.48)], 0.024, INK, 6))
    parts.append(tube(bezier([(-0.1, -0.67, -0.08), (0, -0.69, -0.13), (0.1, -0.67, -0.08)], 4), 0.022, INK, 6))
    return finish(parts, reach=0.3)


def wing():
    """L'ala destra, con l'attacco in (0, 0)."""
    outline = [(0, -0.05), (0.3, -0.12), (0.7, 0.02), (0.92, 0.3), (0.82, 0.52), (0.5, 0.5), (0.16, 0.24), (0, 0.06)]
    return finish([plate(outline, 0.035, "#e6f6ff", r=0.012)], reach=0.2)


# ---------------------------------------------------------------- Quanti erano?


def question():
    hook = bezier([(-0.4, 0, 0.62), (-0.3, 0, 1.0), (0.08, 0, 1.12), (0.42, 0, 0.88), (0.34, 0, 0.5), (0.02, 0, 0.26), (0.0, 0, -0.02)], 6)
    parts = [tube(hook, 0.15, YELLOW, 14, smooth=80), ball(0.19, YELLOW, 18, 12).at(z=-0.42)]
    return finish(parts, reach=0.3)


# ---------------------------------------------------------------- Gonfia e scoppia


def tight():
    skin = lathe([(0, -0.02), (0.07, 0.02), (0.05, 0.08), (0.34, 0.22), (0.68, 0.56), (0.82, 0.96), (0.72, 1.36), (0.42, 1.64), (0, 1.74)], PINK, 28, smooth=80)
    face = face_on(skin, "fantasma", 0.7, z=0.98)
    shine = ball(0.1, WHITE, 12, 6).at(size=(0.8, 0.3, 1.5), lean=28).at(x=-0.46, y=-0.53, z=1.36)
    return finish([skin, *face, shine], reach=0.4)


def plunger(color):
    parts = [lathe([(0.42, 0), (0.42, 0.1), (0.36, 0.16), (0, 0.16)], CREAM, 26, smooth=35)]
    base = finish(parts, reach=0.2)
    cap = finish([lathe([(0.3, 0), (0.3, 0.16), (0.24, 0.24), (0, 0.26)], color, 26, smooth=40)], reach=0.2)
    return base, cap


export("tapspreview", {"balloon": balloon(), "pump": pump(), "handle": handle()})
export("reactpreview", {"on": lamp(True), "off": lamp(False)})
export("mathspreview", {"board": board(), "piu": sign("piu"), "per": sign("per"), "meno": sign("meno")})
export("centerpreview", {"paper": paper(), "aim": aim()})
export("stackpreview", {"tower": tower(), "block": block()})
export("knivespreview", {"wheel": wheel(), "knife": flying()})
export("arrowspreview", {"su": arrow(YELLOW), "destra": arrow(MINT), "sinistra": arrow(CORAL)})
export("snakepreview", {"snake": snake(), "sweet": sweet()})
export("ropepreview", {"jumper": jumper(), "rope": rope()})
export("stopwatchpreview", {"watch": watch(), "hand": watch_hand()})
export("orderpreview", {"uno": numbered(1, YELLOW), "due": numbered(2, CORAL), "tre": numbered(3, MINT)})
export("inkpreview", {"board": palette_board(), "brush": brush()})
export("frogpreview", {"lily": lily(), "frog": frog()})
export("oddpreview", {"same": crowd_face(False), "odd": crowd_face(True), "lens": lens()})
export("measurepreview", {"ruler": ruler(), "line": stroke(), "end": stop_mark()})
export("icepreview", {"tray": tray(), "cube": cube(), "glove": glove()})
export("flypreview", {"fly": fly(), "wing": wing()})
export("howmanypreview", {"question": question(), "sweet": sweet()})
base, left = plunger(CORAL)
export("inflatepreview", {"balloon": tight(), "base": base, "left": left, "right": plunger(SKY)[1]})
