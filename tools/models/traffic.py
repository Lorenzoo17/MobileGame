"""I modelli dell'Ingorgo alla fiera: le strade, le tende, la giostra, i veicoli e il semaforo della miniatura.

I veicoli guardano verso +x, con il centro nell'origine e le ruote a terra; le misure sono quelle di SIZES in shared/traffic.ts.
Le strade seguono LANES: il viale lungo y, la via a 4,025, il binario a -4, le strisce a 0.

    blender --background --factory-startup --python tools/models/traffic.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, bezier, box, drape, export, finish, flow, grid, group, lathe, loft, plate, slab, star_outline, thick, tube  # noqa: E402
from palette import CORAL, CREAM, INDIGO, INK, MINT, PAVING, PINK, RED, SKY, STEEL, VIOLET, WHITE, WOOD, WOOD_DARK, WOOD_LIGHT, YELLOW  # noqa: E402

DOWN = (0, 0, -1)
LAMP = "#fff4b0"


def wheel(x, y, r=0.2, wide=0.16, cap=YELLOW):
    """Una ruota in piedi: la gomma tonda e il coprimozzo."""
    h = wide / 2
    tire = lathe([(r * 0.5, -h), (r * 0.86, -h), (r, -h * 0.55), (r, h * 0.55), (r * 0.86, h), (r * 0.6, h), (r * 0.54, h * 0.8), (r * 0.3, h * 0.95), (0, h * 1.1)], VIOLET, 20, smooth=45)
    tire.paint(cap, lambda c, n: c.z > 0 and math.hypot(c.x, c.y) < r * 0.55)
    return tire.at(tilt=90 if y < 0 else -90).at(x=x, y=y, z=r)


def lamp(x, y, z, r, color=LAMP):
    return lathe([(r, -r * 0.4), (r, r * 0.1), (r * 0.75, r * 0.45), (0, r * 0.6)], color, 14, smooth=80).at(lean=90).at(x=x, y=y, z=z)


# --- I veicoli ---


def car():
    body = loft(
        flow([(-0.79, 0.2, 0.2, 0.42), (-0.755, 0.33, 0.15, 0.52), (-0.6, 0.4, 0.13, 0.575), (-0.3, 0.425, 0.13, 0.56), (0.1, 0.43, 0.13, 0.52), (0.42, 0.42, 0.13, 0.485), (0.66, 0.375, 0.14, 0.44), (0.765, 0.29, 0.17, 0.375), (0.795, 0.18, 0.21, 0.32)], 3),
        TINT, 28, 0.62, 60,
    )
    # La riga chiara lungo il cofano.
    body.paint(WHITE, lambda c, n: abs(c.y) < 0.085 and n.z > 0.35 and (c.x > 0.3 or c.x < -0.56))
    parts = [body]
    ring = [(-0.14 + 0.36 * math.cos(a), 0.31 * math.sin(a), 0) for a in (2 * math.pi * i / 32 for i in range(32))]
    parts.append(tube([(x, y, 0.565 - 0.05 * max(0, x)) for x, y, _ in ring], 0.05, CREAM, 8, closed=True))
    seat = lathe([(1, 0), (0.6, 0.004), (0, 0.004)], INK, 28).at(size=(0.36, 0.31, 1)).at(x=-0.14, z=0.578)
    parts.append(seat)
    glass = grid([[(0.23 - 0.17 * (1 - math.cos((t - 0.5) * 2.4)) - 0.09 * h, 0.72 * (t - 0.5) * (1 - 0.12 * h), 0.53 + 0.25 * h) for t in [i / 10 for i in range(11)]] for h in (0, 0.5, 1)], "#bfe9ff")
    parts.append(thick(glass, 0.03))
    edge = [(0.23 - 0.17 * (1 - math.cos((t - 0.5) * 2.4)) - 0.095, 0.72 * (t - 0.5) * 0.88, 0.785) for t in [i / 10 for i in range(11)]]
    parts.append(tube(edge, 0.024, WHITE, 7))
    for y in (-0.25, 0.25):
        parts += [lamp(0.765, y, 0.35, 0.078), lamp(0.765, y, 0.35, 0.05, WHITE).at(x=0.018)]
        parts.append(ball(0.05, RED, 10, 6).at(x=-0.765, y=y, z=0.4))
    parts.append(tube(bezier([(0.7, -0.38, 0.2), (0.79, -0.22, 0.2), (0.82, 0, 0.2), (0.79, 0.22, 0.2), (0.7, 0.38, 0.2)], 4), 0.045, CREAM, 8))
    parts.append(tube(bezier([(-0.68, -0.4, 0.2), (-0.78, -0.24, 0.2), (-0.8, 0, 0.2), (-0.78, 0.24, 0.2), (-0.68, 0.4, 0.2)], 4), 0.045, CREAM, 8))
    parts += [wheel(x, y) for x in (-0.47, 0.47) for y in (-0.4, 0.4)]
    return finish(parts, reach=0.35, floor=0)


def kart():
    def oval(a, k=1.0):
        c, s = math.cos(a), math.sin(a)
        return math.copysign(abs(c) ** 0.8, c) * 0.6 * k, math.copysign(abs(s) ** 0.8, s) * 0.4 * k

    n = 40
    rubber = tube([(*oval(2 * math.pi * i / n, 0.89), 0.18) for i in range(n)], 0.095, VIOLET, 10, closed=True)
    rows = [(0.86, 0.12), (0.88, 0.25), (0.86, 0.36), (0.78, 0.43), (0.64, 0.46)]
    shell = grid([[(*oval(2 * math.pi * i / n, k), z + 0.07 * max(0, oval(2 * math.pi * i / n, k)[0]) ** 2) for i in range(n)] for k, z in rows], TINT, closed=True, smooth=70)
    shell.paint(WHITE, lambda c, n_: abs(c.y) < 0.07 and c.x > 0.3)
    rim = tube([(*oval(2 * math.pi * i / n, 0.63), 0.465 + 0.07 * max(0, oval(2 * math.pi * i / n, 0.63)[0]) ** 2) for i in range(n)], 0.04, CREAM, 8, closed=True)
    floor = lathe([(0.7, 0), (0, 0.001)], INK, 28).at(size=(0.56, 0.37, 1), z=0.44)
    parts = [rubber, shell, rim, floor]
    for y in (-0.17, 0.17):
        parts.append(lamp(0.49, y, 0.32, 0.07))
    parts.append(tube([(-0.45, 0, 0.4), (-0.46, 0, 1.2)], 0.024, CREAM, 8))
    parts.append(plate(star_outline(4, 0.18, 0.07), 0.07, YELLOW, 0.015).at(tilt=90, y=0.035).at(turn=90).at(x=-0.46, z=1.27))
    return finish(parts, reach=0.3, floor=0)


def bike():
    parts = []
    for x in (-0.38, 0.38):
        parts.append(tube([(x + 0.2 * math.cos(a), 0, 0.24 + 0.2 * math.sin(a)) for a in (2 * math.pi * i / 24 for i in range(24))], 0.042, VIOLET, 8, closed=True))
        parts.append(tube([(x, -0.045, 0.24), (x, 0.045, 0.24)], 0.035, YELLOW, 10))
        for k in range(3):
            a = math.pi * k / 3 + 0.3
            parts.append(tube([(x + 0.18 * math.cos(a), 0, 0.24 + 0.18 * math.sin(a)), (x - 0.18 * math.cos(a), 0, 0.24 - 0.18 * math.sin(a))], 0.01, STEEL, 5))
    frame = [[(-0.38, 0, 0.24), (-0.06, 0, 0.26)], [(-0.38, 0, 0.24), (-0.16, 0, 0.5)], [(-0.06, 0, 0.26), (-0.18, 0, 0.56)], [(-0.06, 0, 0.26), (0.27, 0, 0.55)], [(-0.16, 0, 0.5), (0.27, 0, 0.55)], [(0.38, 0, 0.24), (0.27, 0, 0.55), (0.24, 0, 0.66)]]
    parts += [tube(path, 0.034, TINT, 8) for path in frame]
    parts.append(tube(bezier([(0.13, -0.22, 0.68), (0.23, -0.14, 0.7), (0.26, 0, 0.68), (0.23, 0.14, 0.7), (0.13, 0.22, 0.68)], 4), 0.026, VIOLET, 7))
    # Il cestino davanti, con due fiori.
    parts.append(lathe([(0.08, 0), (0.1, 0.02), (0.125, 0.14), (0.13, 0.17), (0.11, 0.17), (0.1, 0.12), (0, 0.11)], WOOD_LIGHT, 14).at(x=0.44, z=0.5))
    parts += [ball(0.05, color, 10, 6).at(x=0.44 + dx, y=dy, z=0.67) for dx, dy, color in ((0.03, -0.05, PINK), (-0.02, 0.05, YELLOW))]
    # Il busto di chi pedala: la testa ce la mette l'app.
    parts.append(lathe([(0.1, 0), (0.15, 0.03), (0.16, 0.12), (0.13, 0.25), (0.08, 0.31), (0, 0.33)], TINT, 18, smooth=70).at(lean=14).at(x=-0.19, z=0.52))
    for y in (-1, 1):
        parts.append(tube(bezier([(-0.1, y * 0.12, 0.74), (0.02, y * 0.2, 0.68), (0.14, y * 0.2, 0.69)], 4), 0.04, TINT, 8))
        parts.append(tube(bezier([(-0.15, y * 0.09, 0.56), (0.02, y * 0.1, 0.46), (-0.04, y * 0.09, 0.28 if y < 0 else 0.33)], 4), 0.045, INK, 8))
    return finish(parts, reach=0.25, floor=0)


def scoop(r, color, sides=24):
    """Una pallina di gelato con la gonnellina in basso."""
    out = [(0, -r * 0.3), (r * 0.9, -r * 0.3), (r * 1.12, -r * 0.2), (r * 1.1, 0), (r * 0.97, r * 0.12)]
    out += [(r * math.cos(a), r * 0.05 + r * math.sin(a)) for a in (math.pi / 2 * i / 7 for i in range(1, 7))] + [(0, r * 1.05)]
    return lathe(out, color, sides, lambda a, i: 1 + (0.06 * math.cos(8 * a) if i in (1, 2, 3) else 0), smooth=80)


def van():
    body = loft([(-1.03, 0.4, 0.2, 0.94), (-1.0, 0.46, 0.16, 1.0), (-0.9, 0.49, 0.15, 1.03), (0.4, 0.49, 0.15, 1.03), (0.52, 0.475, 0.15, 1.01), (0.58, 0.44, 0.15, 0.95)], CREAM, 32, 0.4, 50).cut(0.35)
    body.paint(PINK, lambda c, n: c.z < 0.46)
    nose = loft([(0.45, 0.46, 0.15, 0.62), (0.75, 0.46, 0.15, 0.6), (0.92, 0.43, 0.16, 0.53), (1.01, 0.36, 0.19, 0.44), (1.035, 0.26, 0.22, 0.36)], PINK, 28, 0.5, 60)
    glass = loft([(0.5, 0.425, 0.5, 0.955), (0.62, 0.42, 0.5, 0.9), (0.72, 0.41, 0.5, 0.72), (0.78, 0.4, 0.5, 0.6)], SKY, 28, 0.45, 60)
    parts = [body, nose, glass]
    # Le strisce del tetto, adagiate.
    for x in (-0.82, -0.5, 0.14, 0.4):
        strip = grid([[(x + dx, -0.42 + 0.84 * i / 8, 0) for i in range(9)] for dx in (-0.075, 0.075)], "#ff8fb8")
        parts.append(drape(thick(strip, 0.03).at(z=0.02), body, DOWN))
    for y in (-1, 1):
        # La finestra da cui si vende, con la tendina.
        window = slab(0.74, 0.34, 0.03, INK, corner=0.06, r=0.01).at(tilt=90)
        parts.append(window.at(x=-0.24, y=0.01, z=0.71).at(y=-0.485) if y < 0 else window.at(x=-0.24, y=0.01, z=0.71).at(y=-0.485).at(turn=180).at(x=-0.48))
        for i in range(5):
            flap = plate([(-0.082, 0), (0.082, 0), (0.082, 0.1), (0.05, 0.145), (0, 0.16), (-0.05, 0.145), (-0.082, 0.1)], 0.025, RED if i % 2 == 0 else CREAM, 0.008, 1)
            flap.at(tilt=-28, x=-0.24 + (i - 2) * 0.164, y=0.0, z=0.0)
            flap.warp(lambda p: (p.x, -p.y * 0.42 - 0.475, 0.93 - p.y * 0.55 + p.z * 0.6))
            parts.append(flap if y < 0 else flap.at(size=(1, -1, 1)))
        parts.append(lamp(1.0, y * 0.27, 0.36, 0.08))
    parts.append(tube(bezier([(0.86, -0.44, 0.2), (1.0, -0.3, 0.2), (1.04, 0, 0.2), (1.0, 0.3, 0.2), (0.86, 0.44, 0.2)], 4), 0.045, CREAM, 8))
    # Il cono gigante sul tetto.
    cone = lathe([(0.1, 0), (0.12, 0.02), (0.19, 0.24), (0.205, 0.26), (0.205, 0.29), (0.17, 0.3)], "#f0b05f", 24, smooth=35)
    parts += [cone.at(x=-0.19, z=1.0), scoop(0.19, "#ff9cc6").at(x=-0.19, z=1.33), ball(0.055, RED, 12, 8).at(x=-0.19, z=1.565)]
    parts += [wheel(x, y, 0.22) for x in (-0.62, 0.62) for y in (-0.45, 0.45)]
    return finish(parts, reach=0.4, floor=0)


def train():
    parts = []
    # La locomotiva.
    boiler = lathe([(0.2, 0), (0.29, 0.015), (0.31, 0.05), (0.31, 0.3), (0.32, 0.31), (0.32, 0.37), (0.31, 0.38), (0.31, 0.8), (0.325, 0.81), (0.325, 0.9), (0.29, 0.95), (0.16, 0.975), (0, 0.98)], RED, 28, smooth=45)
    boiler.paint(YELLOW, lambda c, n: 0.305 < c.z < 0.375 or 0.8 < c.z < 0.92)
    loco = [boiler.at(lean=90).at(x=-0.3, z=0.52)]
    loco.append(slab(1.42, 0.74, 0.16, INDIGO, corner=0.08, r=0.035).at(x=-0.02, z=0.16))
    cab = box(0.54, 0.8, 0.8, "#3f6fe0", r=0.06).at(x=-0.42, z=0.26)
    loco.append(cab)
    for y in (-0.402, 0.402):
        loco.append(slab(0.28, 0.26, 0.025, CREAM, corner=0.06, r=0.008).at(tilt=90).at(x=-0.42, y=y + 0.012, z=0.8))
        loco.append(slab(0.22, 0.2, 0.035, INK, corner=0.045, r=0.006, segments=1).at(tilt=90).at(x=-0.42, y=y + 0.018, z=0.8))
    loco.append(slab(0.74, 0.92, 0.1, YELLOW, corner=0.14, r=0.045, segments=3).at(x=-0.42, z=1.05))
    loco.append(lathe([(0.1, 0), (0.09, 0.16), (0.1, 0.22), (0.165, 0.32), (0.17, 0.37), (0.13, 0.375), (0.09, 0.3), (0, 0.3)], VIOLET, 20).at(x=0.42, z=0.78))
    loco.append(lathe([(0.13, 0), (0.13, 0.08), (0.1, 0.14), (0, 0.17)], YELLOW, 18, smooth=80).at(x=0.08, z=0.79))
    loco += [lamp(0.7, 0, 0.56, 0.12), wheel(-0.42, -0.36, 0.2, 0.14), wheel(-0.42, 0.36, 0.2, 0.14)]
    loco += [wheel(x, y, 0.16, 0.14) for x in (0.08, 0.47) for y in (-0.34, 0.34)]
    plow = plate([(0.52, -0.33), (0.72, 0), (0.52, 0.33), (0.44, 0.33), (0.44, -0.33)], 0.14, YELLOW, 0.03).at(z=0.05)
    parts += [p.at(x=1.42) for p in [*loco, plow]]
    for i, (color, trim) in enumerate(((YELLOW, "#f2a20c"), (MINT, "#24b487"))):
        tubby = []
        outer = slab(1.16, 0.86, 0.46, color, corner=0.16, r=0.05).at(z=0.2)
        tubby.append(outer)
        tubby.append(slab(0.94, 0.64, 0.02, INK, corner=0.12, r=0).at(z=0.652))
        n = 32
        rim = []
        for k in range(n):
            a = 2 * math.pi * k / n
            c, s = math.cos(a), math.sin(a)
            rim.append((math.copysign(abs(c) ** 0.45, c) * 0.52, math.copysign(abs(s) ** 0.45, s) * 0.37, 0.67))
        tubby.append(tube(rim, 0.05, CREAM, 8, closed=True))
        tubby.append(slab(1.18, 0.88, 0.09, trim, corner=0.17, r=0.02).at(z=0.32))
        tubby += [wheel(x, y, 0.16, 0.14) for x in (-0.33, 0.33) for y in (-0.36, 0.36)]
        tubby.append(tube([(0.54, 0, 0.26), (0.86, 0, 0.26)], 0.045, VIOLET, 8))
        parts += [p.at(x=-0.12 - i * 1.4) for p in tubby]
    return finish(parts, reach=0.4, floor=0)


def halt():
    """Il segnale di stop: un ottagono dagli angoli tondi, che guarda verso -y."""
    eight = [(math.cos(math.pi * (2 * i + 1) / 8), math.sin(math.pi * (2 * i + 1) / 8)) for i in range(8)]

    def sign(r, h, color, bevel):
        soft = []
        for i, (x, y) in enumerate(eight):
            for near, k in ((eight[i - 1], 0.16), ((x, y), 0), (eight[(i + 1) % 8], 0.16)):
                soft.append(((x + (near[0] - x) * k) * r * (1 if k else 0.985), (y + (near[1] - y) * k) * r * (1 if k else 0.985)))
        return plate(soft, h, color, bevel)

    parts = [sign(0.54, 0.09, WHITE, 0.03), sign(0.45, 0.11, "#e5344d", 0.02), slab(0.54, 0.17, 0.14, WHITE, corner=0.06, r=0.02)]
    return finish([p.at(tilt=90) for p in parts], reach=0.1)


def bang():
    parts = [plate(star_outline(12, 1.5, 1.02, 0.05), 0.12, "#ff5a3c", 0.045), plate(star_outline(12, 1.05, 0.68, 0.05, 97), 0.2, YELLOW, 0.045), plate(star_outline(8, 0.58, 0.36, 0.06), 0.27, WHITE, 0.04)]
    return finish([p.at(tilt=90) for p in parts], reach=0.12)


# --- L'incrocio ---

ROAD, ROAD_EDGE, CURB = "#6a6394", "#5d5686", "#fff4e0"
W, L = 6.2, 9.7
STREET = (2.575, 5.475)
RAIL = -4.0


def rounded(corners, radii, steps=6):
    """Un contorno con gli angoli smussati di raggi diversi (0 = vivo)."""
    out, n = [], len(corners)
    for i, (x, y) in enumerate(corners):
        r = radii[i]
        if not r:
            out.append((x, y))
            continue
        ends = []
        for near in (corners[i - 1], corners[(i + 1) % n]):
            dx, dy = near[0] - x, near[1] - y
            far = math.hypot(dx, dy)
            ends.append((x + dx / far * r, y + dy / far * r))
        (ax, ay), (bx, by) = ends
        for k in range(steps + 1):
            t = k / steps
            out.append(((1 - t) ** 2 * ax + 2 * t * (1 - t) * x + t * t * bx, (1 - t) ** 2 * ay + 2 * t * (1 - t) * y + t * t * by))
    return out


def cross(half, bands, soft):
    """Il viale largo 2 × half con le vie che lo attraversano: un contorno solo, tondo dove si incontrano."""
    right, turns = [(half, -L)], [0]
    for low, high in bands:
        right += [(half, low), (W, low), (W, high), (half, high)]
        turns += [soft, 0, 0, soft]
    right.append((half, L))
    turns.append(0)
    corners = right + [(-x, y) for x, y in reversed(right)]
    return rounded(corners, turns + turns[::-1])


def streets():
    # Le superfici grandi non prendono le ombre degli angoli: hanno pochi vertici e diventerebbero a chiazze.
    plain = [plate(cross(1.86, [(-0.95, 0.95), (STREET[0] - 0.36, STREET[1] + 0.36)], 0.45), 0.06, PAVING, 0.02).at(z=-0.09)]
    road = plate(cross(1.5, [STREET], 0.55), 0.06, ROAD, 0.0).at(z=-0.06)
    plain.append(road)
    parts = []
    # Il cordolo chiaro segue la strada; si apre alle strisce e al binario.
    for side in (-1, 1):
        for low, high in ((-L, RAIL - 0.75), (RAIL + 0.75, -0.75)):
            parts.append(tube([(side * 1.54, low, 0), (side * 1.54, high, 0)], 0.05, CURB, 8))
        for ends in ([(1.54, 0.75), (1.54, STREET[0] - 0.04), (W, STREET[0] - 0.04)], [(1.54, L), (1.54, STREET[1] + 0.04), (W, STREET[1] + 0.04)]):
            path = rounded(ends, [0, 0.55, 0])
            parts.append(tube([(side * x, y, 0) for x, y in path], 0.05, CURB, 8))
    # La mezzeria.
    for k in range(-9, 10):
        if abs(k - 4.025) > 1.9 and abs(k) > 1.2 and abs(k - RAIL) > 1.05:
            parts.append(slab(0.1, 0.5, 0.012, CREAM, corner=0.05, r=0, turns=4).at(y=k))
    for k in range(-6, 7):
        if abs(k) > 1.95:
            parts.append(slab(0.5, 0.1, 0.012, CREAM, corner=0.05, r=0, turns=4).at(x=k, y=4.025))
    for x in (-1.2, -0.72, -0.24, 0.24, 0.72, 1.2):
        parts.append(slab(0.3, 1.3, 0.014, WHITE, corner=0.06, r=0, turns=4).at(x=x))
    # Il binario: la ghiaia, le traversine, le rotaie; sulla strada due assi di legno.
    for side in (-1, 1):
        parts.append(plate([(side * 1.6, RAIL - 0.66), (side * W, RAIL - 0.66), (side * W, RAIL + 0.66), (side * 1.6, RAIL + 0.66)], 0.04, "#d9c6a0", 0.015).at(z=-0.075))
    for i in range(21):
        x = (i - 10) * 0.6
        if abs(x) > 1.6:
            parts.append(box(0.22, 1.12, 0.05, WOOD_DARK, r=0.015, segments=1).at(x=x, y=RAIL, z=-0.035))
    for y, d in ((-0.54, 0.24), (0, 0.5), (0.54, 0.24)):
        for x in (-0.76, 0.76):
            parts.append(box(1.48, d, 0.03, WOOD, r=0.012, segments=1).at(x=x, y=RAIL + y, z=-0.005))
    for y in (-0.34, 0.34):
        parts.append(box(2 * W, 0.085, 0.07, STEEL, r=0.02).at(y=RAIL + y, z=0.0))
    return finish(plain, reach=0.001) + finish(parts, reach=0.12)


def gate(long, high, stripes, deep=0.98):
    """La tenda sopra l'inizio di una strada: i veicoli ci spariscono sotto. È larga lungo x."""
    parts = []
    size = long / stripes
    rows = []
    for k in range(9):
        t = k / 8 * 2 - 1
        rows.append([(-long / 2 + size * i / 2, t * deep / 2, high + 0.17 * (1 - t * t) ** 0.8) for i in range(stripes * 2 + 1)])
    roof = grid(rows, RED, smooth=60)
    roof.paint(CREAM, lambda c, n: math.floor((c.x + long / 2) / size) % 2 == 1)
    parts.append(thick(roof, 0.05))
    for side in (-1, 1):
        for i in range(stripes):
            flap = plate([(-size / 2, 0.02), (-size / 2, -0.06), (-size * 0.36, -0.14), (-size * 0.15, -0.185), (size * 0.15, -0.185), (size * 0.36, -0.14), (size / 2, -0.06), (size / 2, 0.02)], 0.035, CREAM if i % 2 else RED, 0.01, 1)
            parts.append(flap.at(tilt=90).at(x=(i + 0.5) * size - long / 2, y=0.017).at(y=side * deep / 2, z=high))
        for y in (-1, 1):
            parts += [tube([(side * (long / 2 - 0.05), y * (deep / 2 - 0.07), 0), (side * (long / 2 - 0.05), y * (deep / 2 - 0.07), high)], 0.05, YELLOW, 10), lathe([(0.09, 0), (0.09, 0.05), (0.05, 0.08)], INDIGO, 12).at(x=side * (long / 2 - 0.05), y=y * (deep / 2 - 0.07))]
    return finish(parts, reach=0.35, floor=0)


def board():
    """La targa con le lampadine di chi aspetta."""
    return finish([slab(1.36, 0.54, 0.1, YELLOW, corner=0.26, r=0.03, turns=7), slab(1.24, 0.42, 0.13, INK, corner=0.2, r=0.02, turns=7)], reach=0.1)


def carousel_base():
    parts = [lathe([(1.12, 0), (1.12, 0.06), (1.06, 0.09), (1.06, 0.17), (1.02, 0.2), (0.9, 0.205), (0.0, 0.205)], YELLOW, 40, smooth=40)]
    parts[0].paint(WOOD_LIGHT, lambda c, n: c.z > 0.19 and n.z > 0.9).paint(INDIGO, lambda c, n: c.z < 0.05)
    return finish(parts, reach=0.3, floor=0)


def pony(coat, saddle):
    body = loft(flow([(-0.17, 0, 0.16, 0.16), (-0.15, 0.06, 0.1, 0.23), (-0.05, 0.078, 0.07, 0.25), (0.07, 0.074, 0.08, 0.26), (0.13, 0.05, 0.12, 0.25), (0.155, 0, 0.19, 0.19)], 2), coat, 14)
    neck = tube(bezier([(0.09, 0, 0.19), (0.15, 0, 0.3), (0.17, 0, 0.37)], 3), lambda u: 0.06 - 0.014 * u, coat, 10)
    head = loft(flow([(0.11, 0, 0.38, 0.38), (0.13, 0.045, 0.33, 0.43), (0.2, 0.045, 0.32, 0.41), (0.27, 0.032, 0.32, 0.375), (0.285, 0, 0.345, 0.345)], 2), coat, 12)
    parts = [body, neck, head]
    parts += [tube([(x, y, 0.13), (x + k, y, -0.02)], lambda u: 0.026, coat, 7) for x, y, k in ((-0.1, -0.045, -0.06), (-0.1, 0.045, -0.02), (0.09, -0.045, 0.07), (0.09, 0.045, 0.03))]
    parts += [tube(bezier([(0.1, 0, 0.45), (0.06, 0, 0.36), (0.04, 0, 0.25)], 3), 0.028, saddle, 7), tube(bezier([(-0.15, 0, 0.2), (-0.22, 0, 0.18), (-0.23, 0, 0.07)], 3), lambda u: 0.03 * (1 - 0.6 * u), saddle, 7)]
    parts.append(loft([(-0.07, 0.03, 0.235, 0.27), (-0.055, 0.075, 0.13, 0.285), (0.04, 0.075, 0.13, 0.285), (0.055, 0.03, 0.235, 0.275)], saddle, 14))
    parts += [ball(0.013, INK, 8, 5).at(x=0.19, y=y, z=0.385) for y in (-0.043, 0.043)]
    return parts


def carousel():
    """La parte che gira: la colonna, i cavallucci sui loro pali e il tetto a spicchi."""
    parts = [lathe([(0.2, 0.2), (0.16, 0.26), (0.15, 0.6), (0.17, 1.12)], CORAL, 20)]
    parts[0].paint(CREAM, lambda c, n: 0.26 < c.z < 0.6 and math.floor(math.atan2(c.y, c.x) / (math.pi / 5)) % 2 == 0)
    for i, (coat, saddle) in enumerate(((WHITE, RED), ("#ffc3e2", INDIGO), ("#a9e0ff", YELLOW), ("#fff0c2", "#24b487"))):
        turn = i * 90
        z = 0.36 + (0.1 if i % 2 else 0)
        pole = tube([(0, 0, -0.14 - (0.09 if i % 2 else 0)), (0, 0, 0.8)], 0.016, YELLOW, 6)
        parts += [p.at(turn=turn) for p in group([*pony(coat, saddle), pole], y=-0.72, z=z, size=1.15)]
    roof = lathe([(1.02, 1.12), (1.13, 1.14), (1.13, 1.17), (0.86, 1.29), (0.56, 1.42), (0.28, 1.58), (0.08, 1.72), (0, 1.74)], RED, 48, smooth=45)
    roof.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 6)) % 2 == 1)
    parts += [roof, ball(0.1, YELLOW, 14, 8).at(z=1.8)]
    for i in range(24):
        a = 2 * math.pi * (i + 0.5) / 24
        color = CREAM if math.floor((a % (2 * math.pi)) / (math.pi / 6) + 6) % 2 == 1 else RED
        flap = plate([(-0.145, 0.03), (-0.145, -0.05), (-0.09, -0.12), (0, -0.15), (0.09, -0.12), (0.145, -0.05), (0.145, 0.03)], 0.03, color, 0.01, 1)
        parts.append(flap.at(tilt=90).at(y=-1.105, z=1.14).at(turn=math.degrees(a) + 90))
    return finish(parts, reach=0.35)


# --- La miniatura: il semaforo e la macchinina con il suo autista ---


def signal():
    parts = [slab(0.62, 0.52, 1.44, VIOLET, corner=0.16, r=0.05, segments=3).at(z=0.55), lathe([(0.1, -0.6), (0.075, -0.5), (0.07, 0.56)], VIOLET, 14)]
    parts.append(lathe([(0.34, -0.72), (0.34, -0.64), (0.27, -0.58), (0.1, -0.56)], YELLOW, 24))
    parts.append(slab(0.74, 0.64, 0.1, YELLOW, corner=0.2, r=0.04).at(z=1.96))
    for i, color in enumerate(("#ff4d5e", "#ffd43b", "#5fd07a")):
        z = 1.68 - i * 0.43
        parts.append(lathe([(0.175, 0), (0.16, 0.05), (0.1, 0.085), (0, 0.095)], color, 22, smooth=80).at(tilt=90).at(y=-0.25, z=z))
        hood = grid([[(math.cos(a) * 0.195, -0.24 - depth * (0.35 + 0.65 * math.sin(a)), z + math.sin(a) * 0.195) for a in [math.pi * (-0.06 + 1.12 * k / 14) for k in range(15)]] for depth in (0, 0.2)], "#241c45")
        parts.append(thick(hood, 0.03))
    return finish(parts, reach=0.35)


def racer():
    from friends import FACES, body

    skin = body("tondo")
    head = [p.at(turn=90) for p in [skin, *[drape(p, skin) for p in FACES["tondo"]()]]]
    for p in head:
        p.colors = [CREAM if c == TINT else c for c in p.colors]
    return car() + finish([p.at(lean=-22).at(size=0.27, x=-0.14, z=0.78) for p in head], reach=0.2)


export("jam", {"signal": signal(), "racer": racer()})
export("traffic", {
    "auto": car(), "kart": kart(), "bici": bike(), "furgone": van(), "trenino": train(), "halt": halt(), "bang": bang(),
    "streets": streets(), "gate-avenue": gate(3.4, 1.6, 7), "gate-street": gate(3.2, 1.6, 7), "gate-rail": gate(1.5, 1.6, 3), "gate-walk": gate(1.4, 1.08, 3),
    "board": board(), "carousel-base": carousel_base(), "carousel": carousel(),
})
