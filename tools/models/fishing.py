"""I modelli della Pesca magnetica: la vasca, il ponte, il magnete e i premi. I premi guardano verso +x e l'acqua è a z = 0.

    blender --background --factory-startup --python tools/models/fishing.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import ball, box, disc, drape, export, finish, flow, grid, lathe, loft, plate, slab, tube  # noqa: E402
from palette import BLUSH, CREAM, INDIGO, INK, ORANGE, PAVING, PAVING_DARK, RED, STEEL, STEEL_DARK, VIOLET, WHITE, YELLOW  # noqa: E402

AHEAD, DOWN = (-1, 0, 0), (0, 0, -1)


def face_ahead(parts, onto):
    """Pezzi di viso fatti in piano (verso -y), girati verso +x e adagiati sul corpo."""
    return [drape(p.at(turn=90), onto, AHEAD) for p in parts]


def eye(x, z, r, shine=True, tall=1.25):
    parts = [disc(r, r * tall, INK, r * 0.45, 14).at(x=x, z=z)]
    if shine:
        parts.append(disc(r * 0.36, r * 0.4, WHITE, r * 0.62, 8).at(x=x - r * 0.3, z=z + r * 0.42))
    return parts


def smile(x, z, w, h, r, color=INK, steps=9):
    path = [(x + w * (2 * i / (steps - 1) - 1), 0, z + h * ((2 * i / (steps - 1) - 1) ** 2 - 1)) for i in range(steps)]
    return tube(path, lambda t: r * (0.55 + 0.45 * math.sin(math.pi * t)), color, 6)


# --- I premi ---


def duck():
    yellow, wing = "#ffd93a", "#ffc21a"
    body = loft(flow(
        [(-0.415, 0, 0.35, 0.35), (-0.4, 0.05, 0.29, 0.38), (-0.34, 0.12, 0.17, 0.365), (-0.25, 0.195, 0.05, 0.325), (-0.13, 0.25, -0.04, 0.305), (0, 0.268, -0.07, 0.315)]
        + [(0.11, 0.25, -0.06, 0.34), (0.2, 0.2, -0.02, 0.33), (0.265, 0.12, 0.05, 0.27), (0.285, 0, 0.16, 0.16)]),
        yellow, 22,
    )
    head = ball(0.178, yellow, 20, 12, 0.96).at(x=0.12, z=0.42)
    parts = [body, head]
    for side in (-1, 1):
        flap = loft(flow([(-0.3, 0, 0.27, 0.27), (-0.25, 0.022, 0.2, 0.29), (-0.14, 0.04, 0.09, 0.285), (-0.02, 0.045, 0.06, 0.27), (0.07, 0.034, 0.1, 0.245), (0.11, 0, 0.17, 0.17)]), wing, 12)
        parts.append(flap.warp(lambda p: (p.x, p.y + 0.235 - 0.55 * max(0, -p.x - 0.05) ** 1.5, p.z)).at(size=(1, side, 1)))
    beak = loft([(0.24, 0.07, 0.36, 0.44), (0.3, 0.085, 0.365, 0.425), (0.36, 0.075, 0.375, 0.41), (0.395, 0.045, 0.385, 0.402), (0.408, 0, 0.392, 0.392)], ORANGE, 14)
    under = loft([(0.24, 0.05, 0.335, 0.385), (0.31, 0.055, 0.345, 0.378), (0.35, 0.03, 0.36, 0.376), (0.362, 0, 0.368, 0.368)], "#f0702a", 12)
    parts += [beak, under]
    parts += face_ahead([*eye(-0.088, 0.475, 0.032), *eye(0.088, 0.475, 0.032), disc(0.028, 0.02, BLUSH, 0.006).at(x=-0.125, z=0.4), disc(0.028, 0.02, BLUSH, 0.006).at(x=0.125, z=0.4)], head)
    # Il ciuffetto in testa.
    parts += [tube([(0.1, 0, 0.58), (0.075 - 0.02 * k, 0.012 * k, 0.62), (0.03 - 0.03 * k, 0.03 * k, 0.635)], lambda u: 0.02 * (1 - 0.7 * u), yellow, 7) for k in (-1, 1)]
    return finish(parts, reach=0.22)


def fish():
    orange, fin = "#ff8a3d", "#ffd43b"
    body = loft(
        [(-0.27, 0.03, 0.09, 0.19), (-0.22, 0.06, 0.05, 0.23), (-0.175, 0.09, 0.013, 0.263), (-0.12, 0.119, -0.025, 0.295), (-0.06, 0.143, -0.049, 0.319), (0, 0.16, -0.063, 0.333), (0.045, 0.167, -0.066, 0.336), (0.115, 0.168, -0.063, 0.333)]
        + [(0.17, 0.16, -0.05, 0.32), (0.22, 0.146, -0.03, 0.3), (0.265, 0.125, -0.004, 0.274), (0.3, 0.1, 0.026, 0.244), (0.325, 0.074, 0.056, 0.214), (0.343, 0.043, 0.088, 0.182), (0.352, 0, 0.135, 0.135)],
        orange, 24,
    )
    body.paint(WHITE, lambda c, n: 0.045 < c.x < 0.115 or -0.175 < c.x < -0.12).paint("#ffb27a", lambda c, n: n.z < -0.55)
    parts = [body]
    tail = [(-0.23, 0.15), *[(-0.385 + 0.045 * math.cos(3 * a), 0.15 + 0.175 * math.sin(a)) for a in (math.pi / 2 * (1 - i / 5) for i in range(11))]]
    parts.append(plate(tail[::-1], 0.05, fin, 0.018).at(tilt=90).at(y=0.025))
    back = [(-0.12, 0.26), (0.1, 0.3), (0.08, 0.37), (0.02, 0.405), (-0.06, 0.4), (-0.13, 0.36), (-0.16, 0.3)]
    parts.append(plate(back, 0.045, fin, 0.016).at(tilt=90).at(y=0.022))
    for side in (-1, 1):
        flap = plate([(0.02, 0), (0.05, 0.05), (0.0, 0.14), (-0.08, 0.16), (-0.1, 0.1), (-0.05, 0.02)], 0.03, fin, 0.011).at(tilt=-28, z=0.09, y=0.14)
        parts.append(flap.at(size=(1, side, 1)))
        look = [disc(0.052, 0.056, WHITE, 0.018).at(x=side * 0.085, z=0.185), disc(0.028, 0.034, INK, 0.026).at(x=side * 0.08, z=0.185), disc(0.01, 0.011, WHITE, 0.032, 8).at(x=side * 0.08 - 0.01, z=0.2)]
        parts += face_ahead(look, body)
    parts += face_ahead([smile(0, 0.1, 0.045, 0.022, 0.011)], body)
    return finish(parts, reach=0.2)


def starfish():
    pink = "#ff7eb8"

    def arms(a, _):
        return 0.655 + 0.345 * (0.5 + 0.5 * math.cos(5 * a)) ** 0.8

    r = 0.305
    body = lathe([(0.25 * r, 0.0), (0.9 * r, 0.02), (r, 0.075), (0.95 * r, 0.12), (0.8 * r, 0.158), (0.55 * r, 0.187), (0.28 * r, 0.2), (0, 0.204)], pink, 50, arms, smooth=70)
    parts = [body.cut(0.06)]
    for i in range(5):
        a = 2 * math.pi * i / 5
        for far, size in ((0.17, 0.019), (0.222, 0.015)):
            parts.append(drape(ball(size, "#ffd0e6", 10, 6, 0.6).at(x=math.cos(a) * far, y=math.sin(a) * far), body, DOWN))
    # Il faccino sta sopra: la testa è la punta che va avanti.
    face = [*eye(-0.055, 0.045, 0.024), *eye(0.055, 0.045, 0.024), smile(0, -0.012, 0.038, 0.02, 0.0085), disc(0.02, 0.014, "#ff5a9c", 0.005).at(x=-0.092, z=0.008), disc(0.02, 0.014, "#ff5a9c", 0.005).at(x=0.092, z=0.008)]
    parts += [drape(p.at(tilt=-90).at(turn=-90), body, DOWN) for p in face]
    return finish(parts, reach=0.15)


def crown():
    gold, deep = "#ffc21a", "#f2a20c"
    n, peaks = 60, 5
    r = 0.205

    def rim(i):
        t = (i * peaks / n) % 1
        return 0.135 + 0.125 * (1 - abs(2 * t - 1)) ** 1.15

    def ring(k, low):
        out = []
        for i in range(n):
            a = -math.pi / 2 - math.pi / peaks + 2 * math.pi * i / n
            z = low if low is not None else rim(i)
            flare = 1 + 0.16 * z / 0.26
            out.append((math.cos(a) * r * k * flare, math.sin(a) * r * k * flare, z))
        return out

    wall = grid([ring(0.88, 0.0), ring(1, 0.0), ring(1, 0.05), ring(1, 0.1), ring(1, None), ring(0.88, None), ring(0.88, 0.06)], gold, closed=True, smooth=50)
    wall.paint(deep, lambda c, n_: math.hypot(c.x, c.y) < r * 0.93)
    parts = [wall, ball(0.172, "#e0407f", 20, 8, 0.55).at(z=0.045)]
    parts.append(tube([(math.cos(a) * r * 1.01, math.sin(a) * r * 1.01, 0.022) for a in (2 * math.pi * i / 36 for i in range(36))], 0.022, "#ffe07a", 8, closed=True))
    for i in range(peaks):
        a = -math.pi / 2 + 2 * math.pi * i / peaks
        parts.append(ball(0.033, WHITE, 12, 8).at(x=math.cos(a) * r * 1.1, y=math.sin(a) * r * 1.1, z=0.272))
        gem = lathe([(0.03, 0), (0.024, 0.014), (0, 0.022)], "#ff2f7e" if i % 2 == 0 else "#35b9ff", 12, smooth=70)
        parts.append(gem.at(tilt=90).at(y=-r * 1.055, z=0.095).at(turn=math.degrees(a) + 90))
    # Sta sdraiata un po' all'indietro, con il davanti verso chi guarda.
    return finish([p.at(tilt=-43).at(y=-0.055, z=0.075) for p in parts], reach=0.16)


def boot():
    leather, light, dark = "#8a6698", "#b797c4", "#75528a"
    shaft = loft([(-0.33, 0.15, 0.0, 0.27), (-0.2, 0.142, 0.005, 0.265), (-0.05, 0.14, 0.005, 0.265), (0.08, 0.15, 0.0, 0.27), (0.2, 0.152, 0.0, 0.27), (0.27, 0.14, 0.01, 0.26)], leather, 20, 0.85)
    foot = loft(flow([(-0.165, 0.0, 0.135, 0.135), (-0.15, 0.08, 0.05, 0.22), (-0.1, 0.115, 0.01, 0.26), (0.02, 0.128, 0.0, 0.27), (0.17, 0.13, -0.005, 0.275), (0.29, 0.122, 0.0, 0.27), (0.36, 0.09, 0.03, 0.24), (0.39, 0, 0.135, 0.135)], 2), leather, 20, 0.85)
    # Il piede scende verso chi guarda: la punta è più bassa della caviglia.
    foot.warp(lambda p: (0.155 + p.y + 0.035 * max(0, p.x) / 0.3, -p.x, p.z))
    foot.paint(dark, lambda c, n: c.y < -0.22)
    parts = [shaft, foot]
    parts.append(loft([(-0.385, 0.16, -0.005, 0.28), (-0.365, 0.178, -0.022, 0.297), (-0.31, 0.178, -0.022, 0.297), (-0.29, 0.16, -0.005, 0.28)], light, 20, 0.85))
    parts.append(loft([(-0.39, 0.125, 0.025, 0.25), (-0.386, 0.125, 0.025, 0.25)], INK, 20, 0.85))
    sole = [(-0.17, 0.02), (-0.13, -0.005), (0.32, -0.005), (0.38, 0.035), (0.405, 0.135), (0.38, 0.235), (0.32, 0.275), (-0.13, 0.275), (-0.17, 0.25)]
    parts.append(plate(sole, 0.055, VIOLET, 0.018).at(tilt=90).at(turn=-90).at(x=0.29))
    for x in (-0.1, 0.0, 0.1):
        parts.append(drape(tube([(x - 0.012, -0.1 + 0.2 * i / 6, 0) for i in range(7)], 0.013, CREAM, 6), [shaft, foot], DOWN))
    return finish([p.at(z=0.01) for p in parts], reach=0.2)


def tin():
    can = lathe([(0.2, -0.05), (0.222, -0.04), (0.222, -0.01), (0.21, 0.0), (0.21, 0.27), (0.224, 0.28), (0.226, 0.3), (0.212, 0.312), (0.2, 0.3), (0.2, 0.225), (0, 0.22)], STEEL, 28, smooth=45)
    can.paint(VIOLET, lambda c, n: c.z > 0.2 and math.hypot(c.x, c.y) < 0.202)
    label = lathe([(0.209, 0.03), (0.217, 0.034), (0.217, 0.236), (0.209, 0.24)], "#5fb878", 28, caps=False)
    parts = [can, label]
    band = [disc(0.066, 0.062, CREAM, 0.006).at(z=0.135), smile(0, 0.13, 0.03, -0.016, 0.009, "#5fb878")]
    parts += [drape(p, label) for p in band]
    # Il coperchio, alzato dietro, con il bordo a dentini.
    lid = lathe([(0.17, 0), (0.188, 0.008), (0.188, 0.018), (0.165, 0.024), (0.12, 0.016), (0.115, 0.024), (0, 0.024)], STEEL, 40, lambda a, i: 1 + (0.035 * math.cos(20 * a) if i in (1, 2) else 0), smooth=40)
    parts.append(lid.at(x=0.185).at(lean=-72).at(x=-0.205, z=0.3))
    return finish(parts, reach=0.2)


def magnet():
    """Il ferro di cavallo: un solo pezzo piegato, con le punte bianche in basso all'altezza zero."""
    path = [(-0.24, 0, 0), (-0.24, 0, 0.09), (-0.24, 0, 0.172), (-0.24, 0, 0.178), (-0.24, 0, 0.3)]
    path += [(-0.24 * math.cos(math.pi * i / 16), 0, 0.42 + 0.24 * math.sin(math.pi * i / 16)) for i in range(17)]
    path += [(-x, y, z) for x, y, z in reversed(path[:5])]
    body = tube(path, 0.105, "#e5344d", 14, smooth=50)
    body.paint("#f4f6fb", lambda c, n: c.z < 0.175).bevel(0.02, 2, 70)
    parts = [body]
    parts.append(tube([(math.cos(a) * 0.06, 0, 0.8 + math.sin(a) * 0.06) for a in (2 * math.pi * i / 16 for i in range(16))], 0.02, STEEL_DARK, 7, closed=True))
    parts.append(lathe([(0.07, 0.735), (0.07, 0.765), (0.05, 0.78), (0, 0.78)], YELLOW, 14))
    return finish(parts, reach=0.25)


# --- La vasca e il ponte ---

TUB = 3.4


def tub():
    plaza = lathe([(5.45, 0), (5.4, 0.05), (5.3, 0.065), (5.0, 0.065), (4.7, 0.065), (4.4, 0.065), (4.1, 0.065), (3.85, 0.065), (3.6, 0.065), (3.3, 0.065)], PAVING, 72).at(z=-1.0)
    plaza.paint(PAVING_DARK, lambda c, n: 4.95 < math.hypot(c.x, c.y) < 5.32 and math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 36)) % 2 == 0)
    stripes = 24
    wall = lathe([(TUB + 0.04, -0.95), (TUB + 0.07, -0.6), (TUB + 0.13, -0.25), (TUB + 0.18, 0.08)], CREAM, stripes * 4, caps=False)
    wall.paint(RED, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi / stripes)) % 2 == 0)
    rim = lathe([(TUB + 0.17, 0.02), (TUB + 0.25, 0.03), (TUB + 0.3, 0.1), (TUB + 0.29, 0.2), (TUB + 0.2, 0.27), (TUB + 0.09, 0.27), (TUB + 0.02, 0.2), (TUB, 0.05), (TUB + 0.02, -0.12)], YELLOW, 96, smooth=60, caps=False)
    foot = lathe([(TUB + 0.1, -0.96), (TUB + 0.17, -0.93), (TUB + 0.17, -0.8), (TUB + 0.1, -0.76), (TUB + 0.06, -0.78)], YELLOW, 96, smooth=60, caps=False)
    return finish([plaza, wall, rim, foot], reach=0.9, sun=0.4)


POST, BEAM = 4.0, 4.5


def bridge():
    parts = []
    for side in (-1, 1):
        x = side * POST
        parts += [slab(0.62, 0.62, 0.14, YELLOW, corner=0.1, r=0.04).at(x=x, z=-0.94), box(0.24, 0.24, BEAM + 1.0, INDIGO, r=0.05, cut=0.5).at(x=x, z=-0.82)]
        parts.append(lathe([(0.17, 0), (0.17, 0.05), (0.1, 0.08), (0.12, 0.11), (0.2, 0.2), (0.215, 0.29), (0.18, 0.4), (0.1, 0.46), (0, 0.48)], YELLOW, 20).at(x=x, z=BEAM + 0.16))
    count = 13
    long = (POST * 2 - 0.2) / count
    beam = box(POST * 2 - 0.2, 0.24, 0.24, INDIGO, r=0.05)
    beam = grid(
        [[(-(POST - 0.1) + long * i / 2, y, z) for y, z in ((-0.12, -0.07), (-0.12, 0.07), (-0.07, 0.12), (0.07, 0.12), (0.12, 0.07), (0.12, -0.07), (0.07, -0.12), (-0.07, -0.12))] for i in range(count * 2 + 1)],
        INDIGO, closed=True, smooth=50,
    )
    beam.paint(CREAM, lambda c, n: math.floor((c.x + POST - 0.1) / long) % 2 == 1)
    parts.append(beam.at(z=BEAM))
    return finish(parts, reach=0.4, floor=-1)


def trolley():
    parts = [slab(0.56, 0.46, 0.4, YELLOW, corner=0.12, r=0.06, segments=3).at(z=-0.2)]
    parts.append(lathe([(0.085, 0), (0.085, 0.05), (0.06, 0.07), (0, 0.075)], VIOLET, 14).at(z=0.19))
    for x in (-0.13, 0.13):
        parts.append(lathe([(0.075, 0), (0.075, 0.03), (0.05, 0.045), (0, 0.045)], INDIGO, 16).at(tilt=90).at(x=x, y=-0.225, z=0.0))
    parts.append(lathe([(0.05, -0.28), (0.07, -0.24), (0.07, -0.18)], VIOLET, 12))
    return finish(parts, reach=0.2)


export("duck", {"papera": duck(), "magnet": magnet()})
export("fishing", {"corona": crown(), "stella": starfish(), "pesce": fish(), "stivale": boot(), "lattina": tin(), "tub": tub(), "bridge": bridge(), "trolley": trolley()})
