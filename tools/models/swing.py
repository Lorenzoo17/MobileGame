"""I modelli di Il grande volo: gli appigli, i cerchi di fuoco, i trampolini e tutto quello che c'è nel tendone; e l'anteprima.

Un'unità è un metro. Si guarda di fianco: gli appigli hanno nell'origine il punto dove si lega la corda, quello che sta a
terra poggia a z = 0.

    blender --background --factory-startup --python tools/models/swing.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from friends import body, face_on  # noqa: E402
from kit import TINT, ball, bezier, box, export, finish, lathe, plate, slab, star_outline, tube  # noqa: E402
from palette import CORAL, CREAM, INK, MINT, ORANGE, PINK, RED, SKY, STEEL, VIOLET, WHITE, YELLOW  # noqa: E402

GOLD = "#ffb727"


def circle(r, y=0.0, n=20, z=0.0):
    return [(r * math.cos(a), y, z + r * math.sin(a)) for a in (2 * math.pi * i / n for i in range(n))]


def grip(color):
    """L'anello a cui ci si aggancia, uguale per tutti gli appigli: solo il colore cambia."""
    return tube(circle(0.36), 0.1, color, 8, closed=True)


def star_hook():
    """L'appiglio fisso: l'anello d'oro sotto a una stella."""
    parts = [grip(YELLOW), lathe([(0.12, 0), (0.15, 0.1), (0.1, 0.2), (0, 0.22)], CREAM, 12).at(z=0.38)]
    parts.append(plate(star_outline(5, 0.52, 0.27, 0.25), 0.2, RED, r=0.05, segments=2).at(tilt=90).at(y=0.1, z=0.95))
    parts.append(plate(star_outline(5, 0.3, 0.15, 0.2), 0.05, YELLOW, r=0.012, segments=1).at(tilt=90).at(y=-0.09, z=0.95))
    return finish(parts, reach=0.3)


def pulley():
    """L'appiglio mobile: una carrucola azzurra con la forcella."""
    wheel = lathe([(0, -0.1), (0.42, -0.12), (0.48, -0.1), (0.4, 0), (0.48, 0.1), (0.42, 0.12), (0, 0.1)], SKY, 22, smooth=35).at(tilt=90).at(z=0.95)
    parts = [grip(SKY), wheel]
    for s in (-1, 1):
        parts.append(slab(0.16, 0.95, 0.06, WHITE, corner=0.07, r=0.02, segments=1, turns=3).at(tilt=90).at(y=s * 0.18 + 0.03, z=0.82))
    parts.append(ball(0.11, YELLOW, 10, 6).at(y=-0.2, z=0.95))
    return finish(parts, reach=0.3)


def balloon():
    """L'appiglio che dura poco: un palloncino, con l'anello legato sotto."""
    skin = lathe([(0.05, 0), (0.16, 0.08), (0.42, 0.4), (0.62, 0.85), (0.64, 1.15), (0.5, 1.52), (0.26, 1.72), (0, 1.78)], PINK, 20, smooth=80).at(z=0.62)
    shine = ball(0.12, WHITE, 10, 6).at(size=(0.7, 0.3, 1.5)).at(lean=22).at(x=-0.3, y=-0.47, z=1.95)
    knot = lathe([(0.11, 0), (0.04, 0.08), (0.03, 0.1)], PINK, 10).at(z=0.55)
    return finish([grip(PINK), skin, shine, knot, tube([(0, 0, 0.36), (0, 0, 0.6)], 0.03, INK, 5)], reach=0.3)


def spring():
    """L'appiglio elastico: una molla verde."""
    coil = [(0.24 * math.cos(a), 0.24 * math.sin(a), 0.42 + a * 0.027) for a in (i * math.pi / 5 for i in range(41))]
    cap = lathe([(0, 0), (0.34, 0.01), (0.34, 0.13), (0, 0.14)], CREAM, 14, smooth=30).at(z=1.1)
    return finish([grip(MINT), tube(coil, 0.055, MINT, 6), cap], reach=0.3)


def hoop():
    """Il cerchio di fuoco, in piedi verso chi guarda: lo gira l'app. Le fiamme sono a parte."""
    ring = tube(circle(1.62, n=36), 0.13, RED, 8, closed=True)
    ring.paint(CREAM, lambda c, n: math.floor((math.atan2(c.z, c.x) + math.pi) / (math.pi / 9)) % 2 == 0)
    return finish([ring], reach=0.2)


def flame():
    """Una fiammella: arancione fuori, gialla dentro."""
    drop = [(0.02, 0), (0.17, 0.06), (0.22, 0.2), (0.17, 0.4), (0.07, 0.62), (0, 0.78)]
    outer = lathe(drop, ORANGE, 10, smooth=70)
    inner = lathe([(r * 0.68, z * 0.7) for r, z in drop], YELLOW, 8, smooth=70).at(size=(1, 1.8, 1)).at(z=0.02)
    return finish([outer, inner], reach=0.02)


def trampoline():
    """Il trampolino: tondo, basso, con il telo blu e il bordo a spicchi."""
    rim = lathe([(1.62, 0.66), (1.95, 0.64), (2.02, 0.74), (1.95, 0.86), (1.62, 0.86), (1.62, 0.66)], RED, 28, smooth=50)
    rim.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 7)) % 2 == 0)
    cloth = lathe([(0, 0.7), (1.66, 0.7), (1.66, 0.8), (0.8, 0.77), (0, 0.76)], "#4a7df0", 28, smooth=40)
    star = plate(star_outline(5, 0.85, 0.44, 0.2), 0.03, YELLOW, r=0.006, segments=1).at(z=0.765)
    parts = [rim, cloth, star]
    for a in range(0, 360, 60):
        parts.append(tube([(1.7, 0, 0.7), (1.86, 0, 0)], 0.075, STEEL, 6).at(turn=a + 30))
    return finish(parts, reach=0.5, floor=0)


def tower():
    """La pedana di partenza: il piano è all'altezza zero, la colonna scende."""
    deck = slab(2.3, 1.9, 0.26, RED, corner=0.35, r=0.07).at(z=-0.26)
    deck.paint(CREAM, lambda c, n: n.z > 0.8)
    parts = [deck]
    column = lathe([(0.42, -5.64 + i * 0.538) for i in range(11)], CREAM, 16)
    column.paint(CORAL, lambda c, n: math.floor((c.z + 5.64) / 0.538) % 2 == 0)
    parts += [column, lathe([(1.0, 0), (0.95, 0.24), (0.5, 0.36)], VIOLET, 18).at(z=-5.9)]
    return finish(parts, reach=0.6)


def crowd():
    """Una fila di spettatori sulle gradinate: teste tonde a metà nell'ombra, larga sette metri."""
    colors = ["#8f7fd6", "#d97fae", "#7fa9e0", "#e0a27a", "#6fc0ae", "#c9b66d"]
    parts = [box(7.0, 1.0, 1.0, "#4b3a95", r=0.06, segments=1), box(7.0, 1.0, 2.0, "#43338a", r=0.06, segments=1).at(y=1.0)]
    for row, (z, y) in enumerate(((1.42, 0.0), (2.42, 1.0))):
        for i in range(6):
            x = -2.95 + i * 1.17 + row * 0.35
            parts.append(ball(0.47, colors[(i * 5 + row * 3) % 6], 12, 8).at(x=x, y=y, z=z + 0.09 * math.sin(i * 2.3 + row)))
            for s in (-1, 1):
                parts.append(ball(0.055, INK, 6, 4).at(x=x + s * 0.15, y=y - 0.45, z=z + 0.1 + 0.09 * math.sin(i * 2.3 + row)))
    return finish(parts, reach=0.8, floor=0)


def curb():
    """Il bordo della pista del circo, un pezzo di quattro metri."""
    parts = []
    for i in range(4):
        parts.append(box(0.98, 0.7, 0.62, RED if i % 2 else CREAM, r=0.09).at(x=i - 1.5))
    return finish(parts, reach=0.4, floor=0)


def drape():
    """Un festone di stoffa sotto al tetto, largo sei metri: pende dall'altezza zero. Il colore lo sceglie l'app."""
    outline = [(-3, 0), (3, 0)] + [(3 - 6 * t, -0.5 - 1.5 * math.sin(math.pi * t)) for t in (i / 14 for i in range(15))]
    cloth = plate(outline, 0.14, TINT, r=0.03, segments=1).at(tilt=90)
    fringe = tube([(3 - 6 * t, -0.05, -0.5 - 1.5 * math.sin(math.pi * t)) for t in (i / 14 for i in range(15))], 0.1, YELLOW, 6)
    knot = ball(0.32, YELLOW, 12, 8).at(x=-3, y=-0.1, z=-0.3)
    return finish([cloth, fringe, knot], reach=0.4)


def pole():
    """Un palo del tendone, a fasce."""
    stick = lathe([(0.3, i * 1.5) for i in range(17)], CREAM, 10)
    stick.paint(CORAL, lambda c, n: math.floor(c.z / 1.5) % 2 == 0)
    return finish([stick, lathe([(0.75, 0), (0.7, 0.3), (0.3, 0.5)], VIOLET, 14)], reach=0.4, floor=0)


def lamps():
    """Un filo di lampadine colorate, largo sei metri: i capi sono all'altezza zero."""
    sag = lambda t: -1.1 * math.sin(math.pi * t)  # noqa: E731
    parts = [tube([(-3 + 6 * t, 0, sag(t)) for t in (i / 12 for i in range(13))], 0.045, INK, 5)]
    for i, color in enumerate((YELLOW, CORAL, SKY, YELLOW, PINK, MINT)):
        t = (i + 0.5) / 6
        bulb = lathe([(0, -0.5), (0.13, -0.45), (0.2, -0.3), (0.15, -0.14), (0.08, -0.06)], color, 10, smooth=80)
        parts += [bulb.at(x=-3 + 6 * t, z=sag(t)), lathe([(0.09, -0.08), (0.09, 0.05)], INK, 8).at(x=-3 + 6 * t, z=sag(t))]
    return finish(parts, reach=0.3)


def spotlight():
    """Un faro appeso, che guarda in basso a destra."""
    can = lathe([(0, 0), (0.3, 0.02), (0.34, 0.3), (0.46, 0.8), (0.5, 0.84), (0.44, 0.84)], VIOLET, 14, smooth=40)
    glass = lathe([(0.45, 0.78), (0.3, 0.86), (0, 0.9)], "#fff1a8", 14, smooth=80)
    return finish([p.at(tilt=150).at(turn=30) for p in (can, glass)] + [tube([(0, 0, 0), (0, 0, 1.2)], 0.05, INK, 5)], reach=0.3)


pack = {
    "fisso": star_hook, "mobile": pulley, "breve": balloon, "elastico": spring, "cerchio": hoop, "fiamma": flame,
    "trampolino": trampoline, "pedana": tower, "pubblico": crowd, "bordo": curb, "festone": drape, "palo": pole, "faro": spotlight, "lampadine": lamps,
}
export("swing", {name: make() for name, make in pack.items()})


# --- L'anteprima: chi dondola attaccato alla corda verso un cerchio di fuoco. ---
def flyer():
    """Chi dondola, con la sua corda: il perno è nell'origine, in alto."""
    head = body("tondo")
    head.paint(MINT, lambda c, n: True)
    parts = [p.at(size=0.5).at(turn=28).at(z=-2.35) for p in [head, *face_on(head, "tondo", 1)]]
    parts.append(tube([(0, 0, 0), (0, 0, -1.8)], 0.045, CREAM, 8))
    for s in (-1, 1):
        parts.append(tube(bezier([(s * 0.42, 0, -2.2), (s * 0.4, 0, -1.9), (s * 0.08, 0, -1.72)], 5), 0.085, MINT, 8))
    return finish(parts, reach=0.3)


def burning():
    """Il cerchio già acceso, un po' girato."""
    ring = tube(circle(0.72, n=36), 0.07, RED, 10, closed=True)
    ring.paint(CREAM, lambda c, n: math.floor((math.atan2(c.z, c.x) + math.pi) / (math.pi / 8)) % 2 == 0)
    parts = [ring]
    for i in range(12):
        a = 360 * i / 12
        big = 0.62 if i % 2 else 0.48
        drop = [(0.02, 0), (0.17, 0.06), (0.22, 0.2), (0.17, 0.4), (0.07, 0.62), (0, 0.78)]
        parts.append(lathe(drop, ORANGE if i % 2 else "#ff6a2b", 10, smooth=70).at(size=big).at(z=0.74).at(lean=a))
    return finish(parts, reach=0.2)


export("swingpreview", {"flyer": flyer(), "hoop": burning(), "hook": star_hook()})
