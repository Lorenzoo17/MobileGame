"""I modelli del Ladro di caramelle: la fiera di notte, i dolci, il guardiano, il sacco e la miniatura.

Una casella è larga 1. Chi si muove guarda verso +x.

    blender --background --factory-startup --python tools/models/thief.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from fair import crate, puffs, scallops, tree  # noqa: E402
from friends import feet, masked  # noqa: E402
from kit import TINT, ball, bezier, box, disc, drape, export, finish, grid, lathe, plate, slab, star_outline, sticker, thick, tube  # noqa: E402
from palette import CREAM, INK, RED, WHITE, WOOD, WOOD_DARK, WOOD_LIGHT, YELLOW  # noqa: E402

AHEAD = (-1, 0, 0)


def bulb(z, r=0.085):
    """Una lucina della tinta scelta, sul suo attacco."""
    return [lathe([(r * 0.62, z - r * 1.5), (r * 0.62, z - r * 0.7)], INK, 10), ball(r, TINT, 14, 9).at(z=z)]


# --- La fiera ---


def tile():
    return finish([slab(0.97, 0.97, 0.12, TINT, corner=0.1, r=0.03).at(z=-0.12)], reach=0.05)


def hedge():
    bush = puffs(0.45, "#2f8f6b", "#3aa87d", count=12, squash=0.72, sides=24, rows=14).at(z=0.26)
    return finish([bush, *bulb(0.68)], reach=0.35, floor=0)


def stall():
    """La bancarella, lunga due caselle: il banco pieno di dolci sotto la tenda della tinta scelta."""
    parts = [box(1.74, 0.72, 0.08, WOOD_DARK, r=0.025), box(1.66, 0.64, 0.36, CREAM, r=0.03, cut=0.25).at(z=0.06)]
    for i in range(7):
        parts.append(box(0.2, 0.02, 0.24, WOOD_LIGHT if i % 2 else WOOD, r=0.008, segments=1).at(x=(i - 3) * 0.23, y=-0.325, z=0.12))
        parts.append(box(0.2, 0.02, 0.24, WOOD_LIGHT if i % 2 else WOOD, r=0.008, segments=1).at(x=(i - 3) * 0.23, y=0.325, z=0.12))
    parts.append(slab(1.78, 0.78, 0.07, WOOD, corner=0.06, r=0.025).at(z=0.4))
    for x in (-0.8, 0.8):
        for y in (-0.3, 0.3):
            parts.append(tube([(x, y, 0.45), (x, y, 0.8)], 0.035, YELLOW, 8))
    w, d, n = 1.84, 0.9, 8
    rows = []
    for k in range(9):
        t = k / 8 * 2 - 1
        rows.append([(-w / 2 + w / n * i / 2, t * d / 2, 0.74 + 0.2 * (1 - abs(t) ** 1.7)) for i in range(n * 2 + 1)])
    roof = grid(rows, TINT, smooth=60)
    roof.paint(CREAM, lambda c, m: math.floor((c.x + w / 2) / (w / n)) % 2 == 1)
    parts.append(thick(roof, 0.05))
    parts += scallops(w, d, 0.755, 0.11, n, 4, (TINT, CREAM))
    return finish(parts, reach=0.35, sun=0.3, floor=0)


def tent():
    sides = 48
    wall = lathe([(0.98, 0), (0.94, 0.35), (0.92, 0.85)], CREAM, sides, caps=False)
    wall.paint("#e8dcf5", lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 6)) % 2 == 1)
    roof = lathe([(1.0, 0.86), (1.14, 0.86), (1.15, 0.9), (0.9, 1.05), (0.6, 1.25), (0.33, 1.5), (0.13, 1.76), (0, 1.86)], TINT, sides, smooth=45)
    roof.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 6)) % 2 == 1)
    parts = [wall, roof, ball(0.1, YELLOW, 14, 8).at(z=1.92)]
    door = grid([[(x * (1 - 0.75 * h**1.6), -0.99 + 0.07 * h, 0.72 * h) for x in (-0.36, -0.18, 0, 0.18, 0.36)] for h in (0, 0.25, 0.5, 0.75, 1)], INK)
    parts.append(thick(door, 0.03))
    for i in range(24):
        a = 360 * (i + 0.5) / 24
        flap = plate([(-0.148, 0.03), (-0.148, -0.05), (-0.09, -0.11), (0, -0.135), (0.09, -0.11), (0.148, -0.05), (0.148, 0.03)], 0.03, CREAM if (i // 2) % 2 else TINT, 0.01, 1)
        parts.append(flap.at(tilt=90).at(y=-1.115, z=0.87).at(turn=a + 90))
    return finish(parts, reach=0.4, floor=0)


def exit_gate():
    """Il cancello: due pali con la lucina e l'arco della tinta scelta. Sta dietro alla casella."""
    parts = []
    for x in (-0.74, 0.74):
        parts += [lathe([(0.15, 0), (0.15, 0.08), (0.1, 0.12), (0.075, 0.16), (0.075, 0.95)], YELLOW, 16).at(x=x), lathe([(0.1, 0.94), (0.11, 0.98), (0.11, 1.12), (0.06, 1.18), (0.1, 1.27), (0.08, 1.36), (0, 1.39)], YELLOW, 16).at(x=x)]
    parts.append(slab(1.52, 0.4, 0.14, TINT, corner=0.12, r=0.04).at(tilt=90).at(y=0.07, z=1.05))
    return finish([p.at(y=0.72) for p in parts], reach=0.25, floor=0)


# --- I dolci: dal meno al più prezioso; con i colori di SWEETS in thief/look.ts ---

STICK = "#fff4e0"


def twist(side, color):
    """La carta arricciata di una caramella."""
    fan = grid([[(side * (0.14 + 0.17 * u), math.sin(a) * (0.045 + 0.1 * u) * (1 + 0.16 * u * math.cos(7 * a)), math.cos(a) * (0.045 + 0.1 * u) * (1 + 0.16 * u * math.cos(7 * a))) for a in [2 * math.pi * i / 28 for i in range(28)]] for u in (0, 0.3, 0.7, 1)], color, closed=True)
    return thick(fan, 0.018)


def sweet(color, twirl=WHITE):
    core = ball(0.185, color, 30, 16)
    core.paint(twirl, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 5)) % 2 == 1)

    def swirl(p):
        a = 9 * (0.185 - abs(p.z)) * (1 if p.z > 0 else -1)
        return p.x * math.cos(a) - p.y * math.sin(a), p.x * math.sin(a) + p.y * math.cos(a), p.z

    core.warp(swirl).at(tilt=90)
    return [core.at(z=0.38), *[twist(side, color if twirl == WHITE else twirl).at(z=0.38) for side in (-1, 1)]]


def lolly():
    color = "#74ccff"
    round_ = lathe([(0, -0.07), (0.18, -0.07), (0.235, -0.045), (0.25, 0), (0.235, 0.045), (0.18, 0.07), (0, 0.07)], color, 32, smooth=60).at(tilt=90)
    parts = [round_.at(z=0.54), tube([(0, 0, 0.0), (0, 0, 0.32)], 0.032, STICK, 9)]
    for front in (-1, 1):
        coil = [(math.cos(a) * a * 0.0145, front * 0.07, math.sin(a) * a * 0.0145) for a in (0.6 + 0.42 * i for i in range(30))]
        parts.append(tube(coil, lambda u: 0.026, WHITE, 7).at(z=0.54))
    bow = [ball(0.06, RED, 12, 7, 0.75).at(size=(1.25, 0.7, 1)).at(x=x, y=-0.03, z=0.27, lean=k) for x, k in ((-0.07, 25), (0.07, -25))]
    return finish([*parts, *bow, ball(0.032, RED, 10, 6).at(y=-0.05, z=0.27)], reach=0.2)


def donut():
    dough = tube([(math.cos(a) * 0.19, 0, math.sin(a) * 0.19) for a in (2 * math.pi * i / 32 for i in range(32))], 0.108, "#f0b871", 14, closed=True, smooth=80)
    parts = [dough]
    for front in (-1, 1):
        # La glassa cola in tondo: segue la ciambella e ha il bordo a onde.
        rows = []
        for k in range(7):
            t = k / 6
            row = []
            for i in range(40):
                a = 2 * math.pi * i / 40
                edge = 1 + 0.1 * math.sin(5 * a + front) + 0.05 * math.sin(9 * a)
                b = math.pi * (0.5 + (t - 0.5) * 0.94 * edge)
                r = 0.19 + math.cos(b) * 0.119
                row.append((math.cos(a) * r, front * math.sin(b) * 0.119, math.sin(a) * r))
            rows.append(row)
        icing = grid(rows, "#ff9ad0", closed=True, smooth=80)
        if front > 0:
            icing.flip()
        parts.append(icing)
        for i, color in enumerate((WHITE, YELLOW, "#74ccff", WHITE, "#7a5cff", YELLOW, WHITE, "#74ccff", YELLOW)):
            a, r = i * 2.4 + 0.3, 0.19 + (0.035 if i % 2 else -0.03)
            parts.append(tube([(-0.022, 0, 0), (0.022, 0, 0)], 0.011, color, 6).at(lean=i * 67).at(x=math.cos(a) * r, y=front * 0.114, z=math.sin(a) * r))
    return finish([p.at(z=0.43) for p in parts], reach=0.15)


def floss():
    cloud = puffs(0.29, "#c6ee52", "#dcfa86", count=14, bump=0.4, sides=30, rows=20, squash=0.98)
    cone = lathe([(0.0, 0.0), (0.03, 0.03), (0.1, 0.34), (0.08, 0.36)], CREAM, 18)
    cone.paint("#ff8fb8", lambda c, n: math.floor(c.z / 0.055) % 2 == 0)
    return finish([cone, cloud.at(z=0.55)], reach=0.25)


def jar():
    glass = lathe([(0.17, 0.08), (0.215, 0.1), (0.24, 0.16), (0.245, 0.4), (0.22, 0.47), (0.18, 0.5), (0.18, 0.54)], "#ffd43b", 28, smooth=60)
    parts = [glass]
    lid = lathe([(0.205, 0.525), (0.22, 0.54), (0.22, 0.61), (0.2, 0.635), (0.08, 0.65), (0, 0.652)], RED, 28, smooth=50)
    parts += [lid, ball(0.05, RED, 12, 8).at(z=0.69)]
    for front in (0, 180):
        parts.append(drape(sticker(0.29, 0.21, WHITE), glass.copy().at(z=-0.3)).at(z=0.3).at(turn=front))
        heart = [(0.055 * (math.sin(t) ** 3) * 1.15, 0.0045 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in (2 * math.pi * i / 24 for i in range(24))]
        parts.append(drape(plate(heart, 0.02, RED, 0.005).at(tilt=90), glass.copy().at(z=-0.3)).at(z=0.3).at(turn=front))
    # Le caramelle che si vedono attraverso il vetro.
    for i in range(14):
        a = i * 2.4
        z = 0.15 + 0.024 * i
        if abs(math.sin(a)) < 0.75 or not 0.17 < z < 0.43:
            parts.append(disc(0.045, 0.045, ("#ff8270", "#74ccff", "#ffa6d5", "#ffffff")[i % 4], 0.012, 12).at(y=-0.238, z=z).at(turn=math.degrees(a) + 90))
    return finish(parts, reach=0.15)


# --- Chi si muove ---


def guard():
    """Il guardiano: divisa, cappello con la visiera e baffoni; la torcia in mano."""
    coat = lathe([(0.2, 0.06), (0.29, 0.08), (0.3, 0.14), (0.275, 0.3), (0.245, 0.45), (0.19, 0.56), (0.12, 0.6)], "#2f6fd6", 28, smooth=70)
    belt = lathe([(0.285, 0.235), (0.293, 0.245), (0.284, 0.31), (0.274, 0.32)], INK, 28, caps=False)
    head = ball(0.235, "#ffd9b0", 24, 14).at(z=0.75)
    parts = [coat, belt, head]
    parts += [ball(0.07, INK, 14, 7, 0.6).at(size=(1.5, 1, 1)).at(x=0.04, y=y, z=0.045) for y in (-0.12, 0.12)]
    parts.append(drape(slab(0.09, 0.08, 0.02, YELLOW, corner=0.02, r=0.006).at(tilt=90).at(z=0.278).at(turn=90), belt, AHEAD))
    parts += [drape(disc(0.022, 0.022, YELLOW, 0.014, 10).at(z=z).at(turn=90), coat, AHEAD) for z in (0.385, 0.455)]
    parts.append(drape(plate(star_outline(5, 0.055, 0.026), 0.016, YELLOW, 0.005).at(tilt=90).at(x=-0.13, z=0.42).at(turn=90), coat, AHEAD))
    face = [disc(0.034, 0.045, INK, 0.018, 14).at(x=x, z=0.775) for x in (-0.085, 0.085)] + [disc(0.032, 0.024, "#ffab8f", 0.006, 12).at(x=x, z=0.705) for x in (-0.135, 0.135)]
    parts += [drape(p.at(turn=90), head, AHEAD) for p in face]
    parts.append(ball(0.042, "#ffc08f", 12, 8).at(x=0.24, z=0.725))
    for side in (-1, 1):
        parts.append(tube(bezier([(0.225, side * 0.008, 0.68), (0.225, side * 0.07, 0.672), (0.19, side * 0.135, 0.695)], 4), lambda u: 0.034 * (1 - 0.72 * u), WOOD_DARK, 9))
    cap = lathe([(0.21, 0.845), (0.236, 0.85), (0.238, 0.91), (0.262, 0.95), (0.272, 0.99), (0.24, 1.03), (0.12, 1.055), (0, 1.058)], "#1f4fa8", 28, smooth=55)
    cap.paint(INK, lambda c, n: c.z < 0.91 and math.hypot(c.x, c.y) > 0.2)
    parts.append(cap)
    brim = grid([[(math.cos(a) * r, math.sin(a) * r, 0.862 - 0.3 * max(0, r - 0.22) * max(0.2, math.cos(a))) for a in [math.radians(-68 + 136 * i / 12) for i in range(13)]] for r in (0.215, 0.29, 0.36)], INK)
    parts.append(thick(brim, 0.022))
    parts.append(plate(star_outline(5, 0.045, 0.021), 0.02, YELLOW, 0.005).at(tilt=90).at(turn=90).at(x=0.262, z=0.95))
    # Le braccia: una lungo il fianco, l'altra tiene la torcia.
    parts.append(tube(bezier([(0.02, 0.2, 0.5), (0.0, 0.3, 0.38), (0.05, 0.31, 0.27)], 4), 0.058, "#2f6fd6", 10))
    parts.append(ball(0.062, "#ffd9b0", 12, 8).at(x=0.06, y=0.31, z=0.24))
    parts.append(tube(bezier([(0.04, -0.2, 0.5), (0.1, -0.29, 0.42), (0.24, -0.24, 0.42)], 4), 0.058, "#2f6fd6", 10))
    parts.append(ball(0.066, "#ffd9b0", 12, 8).at(x=0.28, y=-0.235, z=0.42))
    torch = lathe([(0.036, 0), (0.042, 0.02), (0.042, 0.17), (0.07, 0.23), (0.074, 0.27), (0.06, 0.272), (0, 0.262)], YELLOW, 16, smooth=45).at(lean=90)
    torch.paint(WHITE, lambda c, n: c.x > 0.258)
    parts.append(torch.at(x=0.2, y=-0.235, z=0.43))
    return finish(parts, reach=0.25, floor=0)


def sack():
    """Il sacco legato in cima, largo 2 come i personaggi: lo ingrandisce l'app quando si riempie."""
    skin = lathe([(0, -0.92), (0.5, -0.9), (0.86, -0.66), (1.0, -0.25), (0.94, 0.15), (0.7, 0.52), (0.4, 0.78), (0.26, 0.92), (0.24, 1.0), (0.36, 1.14), (0.46, 1.27), (0.36, 1.27), (0.16, 1.1), (0, 1.05)], WOOD, 32, lambda a, i: 1 + (0.055 * math.sin(7 * a + 0.6) if i > 4 else 0.02 * math.sin(4 * a)), smooth=70)
    parts = [skin, tube([(0.27 * math.cos(a), 0.27 * math.sin(a), 0.95) for a in (2 * math.pi * i / 20 for i in range(20))], 0.07, RED, 8, closed=True)]
    # Una toppa cucita.
    parts.append(drape(sticker(0.66, 0.6, WOOD_LIGHT, 0.05).at(z=-0.18), skin))
    return finish(parts, reach=0.5)


# --- La miniatura ---


def candy():
    return finish([p.at(z=-0.38).at(size=1.45) for p in sweet("#ff6fb1")], reach=0.3)


export("candythief", {"tondo": [(p, n, "#4be0b0" if c == TINT else c, k) for p, n, c, k in masked("tondo")], "sack": sack(), "candy": candy()})
export("thief", {
    "tile": tile(), "hedge": hedge(), "crate": crate(), "stall": stall(), "tent": tent(), "exit": exit_gate(), "guard": guard(), "sack": sack(), "tree": tree(), "feet": feet(),
    "sweet10": finish(sweet("#ff8270"), reach=0.2), "sweet20": lolly(), "sweet30": donut(), "sweet40": floss(), "sweet50": jar(),
})
