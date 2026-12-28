"""I modelli di Equilibrio precario: le torri, l'asta, quello che ci si posa sopra e il luna park visto dall'alto; e l'anteprima.

Un'unità è un metro. La corda va lungo x e passa per l'origine delle torri: il loro piano è a z = 0, la colonna scende.
L'asta sta lungo y. Il luna park si vede da lontano, quindi è fatto di pochi triangoli.

    blender --background --factory-startup --python tools/models/tightrope.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from friends import body, face_on  # noqa: E402
from kit import TINT, ball, box, export, finish, lathe, loft, plate, slab, star_outline, tube  # noqa: E402
from palette import CORAL, CREAM, INK, MINT, ORANGE, PINK, RED, SKY, STEEL, VIOLET, WHITE, YELLOW  # noqa: E402

HIGH = 13  # quanto è alta la corda da terra


def circle(r, n=20, z=0.0):
    return [(r * math.cos(a), r * math.sin(a), z) for a in (2 * math.pi * i / n for i in range(n))]


def striped(part, first, second, step):
    part.paint(second, lambda c, n: math.floor(c.z / step) % 2 == 0)
    return part


def tower():
    """Una torre: il piano a stelle, lungo cinque metri, su due colonne a fasce legate da tiranti."""
    deck = slab(5.0, 2.3, 0.3, RED, corner=0.4, r=0.08).at(z=-0.3)
    deck.paint(CREAM, lambda c, n: n.z > 0.8)
    parts = [deck, plate(star_outline(5, 0.75, 0.38, 0.2), 0.03, YELLOW, r=0.006, segments=1)]
    for x in (-1.7, 1.7):
        column = lathe([(0.3, -HIGH + i * 1.27) for i in range(11)], CREAM, 12)
        column.paint(CORAL, lambda c, n: math.floor((c.z + HIGH) / 1.27) % 2 == 0)
        parts += [column.at(x=x), lathe([(0.8, -HIGH), (0.75, -HIGH + 0.3), (0.3, -HIGH + 0.5)], VIOLET, 12).at(x=x)]
    for i in range(3):
        low, high = -HIGH + 1.2 + i * 3.8, -HIGH + 4.6 + i * 3.8
        parts += [tube([(-1.7, 0, low), (1.7, 0, high)], 0.07, VIOLET, 5), tube([(1.7, 0, low), (-1.7, 0, high)], 0.07, VIOLET, 5)]
    # Le bandierine agli angoli, dalla parte lontana.
    for x, color in ((-2.1, YELLOW), (2.1, MINT)):
        parts.append(tube([(x, 0.85, 0), (x, 0.85, 1.9)], 0.05, WHITE, 6))
        parts.append(plate([(0, 0), (0.8, 0.24), (0, 0.48)], 0.05, color, r=0.01, segments=1).at(tilt=90).at(x=x, y=0.85, z=1.38))
    return finish(parts, reach=0.6)


def pole():
    """L'asta: a fasce, un po' curva verso il basso, con i pomelli in fondo."""
    path = [(0, -2.1 + 4.2 * t, -0.34 * (2 * t - 1) ** 2) for t in (i / 20 for i in range(21))]
    stick = tube(path, 0.065, CREAM, 8)
    stick.paint(RED, lambda c, n: math.floor((c.y + 2.1) / 0.42) % 2 == 0)
    return finish([stick] + [ball(0.14, YELLOW, 12, 8).at(y=s * 2.12, z=-0.35) for s in (-1, 1)], reach=0.2)


def bird():
    """Un uccellino cicciottello, seduto, che guarda verso +x."""
    skin = ball(0.36, SKY, 16, 11).at(size=(1.08, 0.95, 0.98)).at(z=0.35)
    skin.paint(CREAM, lambda c, n: c.x > 0.12 and c.z < 0.4)
    parts = [skin, lathe([(0.1, 0), (0.05, 0.09), (0, 0.17)], ORANGE, 8).at(tilt=90).at(turn=90).at(x=0.36, z=0.42)]
    for s in (-1, 1):
        parts.append(ball(0.05, INK, 8, 6).at(x=0.29, y=s * 0.15, z=0.51))
        parts.append(ball(0.2, "#4aa9e8", 10, 7).at(size=(1.25, 0.35, 0.8)).at(x=-0.05, y=s * 0.33, z=0.35))
    parts.append(ball(0.16, "#4aa9e8", 8, 6).at(size=(1.5, 0.8, 0.35)).at(x=-0.42, z=0.45))
    for i in range(3):
        parts.append(tube([(0, 0, 0.66), (-0.05 + i * 0.05, 0, 0.82)], 0.025, "#4aa9e8", 5))
    return finish(parts, reach=0.2)


def cat():
    """Un gattino arancione accucciato, che guarda verso +x."""
    skin = ball(0.36, ORANGE, 16, 10).at(size=(1.15, 0.95, 0.8)).at(x=-0.12, z=0.3)
    head = ball(0.31, ORANGE, 16, 11).at(size=(0.95, 1.1, 0.95)).at(x=0.2, z=0.56)
    head.paint(CREAM, lambda c, n: c.x > 0.4 and c.z < 0.54)
    parts = [skin, head, ball(0.035, "#ff6f91", 6, 4).at(x=0.5, z=0.54)]
    for s in (-1, 1):
        parts.append(loft([(0, 0.11, -0.07, 0.07), (0.2, 0, 0, 0)], ORANGE, 6).at(lean=0).at(tilt=-s * 14).at(x=0.17, y=s * 0.19, z=0.77))
        parts.append(ball(0.045, INK, 8, 6).at(x=0.455, y=s * 0.13, z=0.62))
        parts.append(ball(0.09, CREAM, 8, 6).at(x=0.17, y=s * 0.14, z=0.07))
    parts.append(tube([(-0.45, 0, 0.2), (-0.68, 0.05, 0.3), (-0.72, 0.1, 0.55), (-0.62, 0.12, 0.74)], 0.06, "#ef7f28", 7))
    return finish(parts, reach=0.2)


def balloons():
    """Tre palloncini legati insieme: tirano su."""
    skin = [(0.03, 0), (0.12, 0.06), (0.3, 0.3), (0.38, 0.58), (0.35, 0.82), (0.2, 1.0), (0, 1.05)]
    parts = [tube([(0, 0, -0.1), (0, 0, 0.12)], 0.03, INK, 5)]
    for color, x, y, z, lean in ((PINK, -0.02, -0.4, 0.8, 0), (YELLOW, 0.05, 0.4, 0.85, 0), (MINT, 0.0, 0.0, 1.35, 0)):
        parts.append(lathe(skin, color, 14, smooth=80).at(x=x, y=y, z=z))
        parts.append(tube([(0, 0, 0.05), (x, y, z + 0.03)], 0.018, INK, 4))
    return finish(parts, reach=0.2)


def net():
    """La rete dei pompieri: tonda, con il bordo a spicchi e la stella in mezzo."""
    rim = lathe([(1.75, -0.12), (2.0, -0.12), (2.06, 0), (2.0, 0.12), (1.75, 0.12), (1.75, -0.12)], RED, 28, smooth=50)
    rim.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 7)) % 2 == 0)
    cloth = lathe([(0, -0.3), (0.9, -0.22), (1.78, 0), (1.78, 0.06), (0.9, -0.15), (0, -0.22)], "#74a0ff", 28, smooth=60)
    star = plate(star_outline(5, 0.95, 0.48, 0.2), 0.05, YELLOW, r=0.008, segments=1).at(z=-0.12)
    return finish([rim, cloth, star], reach=0.15)


def leaf():
    return finish([plate([(-0.2, 0), (0, 0.09), (0.22, 0), (0, -0.09)], 0.03, LEAFY, r=0.006, segments=1)], reach=0.05)


LEAFY = "#ffe08a"


# --- Il luna park, da lontano. Tutto poggia a z = 0. ---
def big_top():
    """Il tendone grande, della tinta scelta."""
    sides = 16
    wall = lathe([(4.2, 0), (4.2, 3.2)], TINT, sides, smooth=30, caps=False)
    roof = lathe([(4.8, 3.0), (4.7, 3.4), (2.4, 5.6), (0.7, 7.8), (0, 8.1)], TINT, sides, smooth=30, caps=False)
    for part in (wall, roof):
        part.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi / sides)) % 2)
    door = lathe([(1, 0), (0, 0.001)], INK, 14).at(size=(1.2, 1.9, 1)).at(tilt=90).at(y=-4.24, z=1.0)
    flag = plate([(0, 0), (1.9, 0.5), (0, 1.05)], 0.1, YELLOW, 0.02, 1).at(tilt=90).at(z=8.8)
    return finish([wall, roof, door, tube([(0, 0, 7.8), (0, 0, 9.95)], 0.09, WHITE, 5), flag], reach=1.2, floor=0)


WHEEL_UP, WHEEL_R = 8.2, 6.6


def wheel_stand():
    """Il sostegno della ruota panoramica."""
    parts = [slab(8, 4.4, 0.5, VIOLET, corner=0.6, r=0.1)]
    for y in (-1.3, 1.3):
        for x in (-3, 3):
            parts.append(tube([(x, y, 0.4), (0, y, WHEEL_UP)], 0.24, WHITE, 6))
    parts.append(tube([(0, -1.6, WHEEL_UP), (0, 1.6, WHEEL_UP)], 0.45, YELLOW, 10))
    return finish(parts, reach=0.8, floor=0)


def wheel():
    """La ruota, con il centro nell'origine e l'asse lungo y. Le cabine sono a parte: restano dritte."""
    ring = [(WHEEL_R * math.cos(a), WHEEL_R * math.sin(a)) for a in (2 * math.pi * i / 24 for i in range(24))]
    parts = []
    for y in (-0.7, 0.7):
        rim = tube([(x, y, z) for x, z in ring], 0.17, CORAL, 4, closed=True)
        parts.append(rim)
        for i in range(8):
            a = math.pi * i / 4
            parts.append(tube([(0, y, 0), (WHEEL_R * math.cos(a), y, WHEEL_R * math.sin(a))], 0.1, CREAM, 4))
    return finish(parts, reach=0.3)


def cabin():
    """Una cabina della ruota: è appesa all'origine."""
    tub = lathe([(0, -1.9), (0.7, -1.8), (0.85, -1.0), (0.75, -1.0), (0, -1.1)], TINT, 10, smooth=40)
    roof = lathe([(1.0, -0.2), (0.6, 0.15), (0, 0.3)], CREAM, 10, smooth=40)
    return finish([tub, roof, tube([(0, 0, -1.2), (0, 0, 0)], 0.09, WHITE, 5)], reach=0.3)


def carousel():
    """Il fondo e il tetto della giostra, con i cavalli in giro: gira tutta insieme."""
    sides = 12
    floor = lathe([(4.0, 0), (4.0, 0.5), (0, 0.5)], VIOLET, 20, smooth=30)
    roof = lathe([(4.4, 3.7), (4.4, 4.2), (2.0, 5.3), (0, 6.3)], PINK, sides * 2, smooth=30)
    roof.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi / sides)) % 2)
    core = lathe([(1.1, 0.4), (1.1, 3.9)], YELLOW, 12)
    parts = [floor, roof, core, ball(0.4, YELLOW, 10, 7).at(z=6.5)]
    for i in range(8):
        a = 2 * math.pi * i / 8
        x, y, up = 3.0 * math.cos(a), 3.0 * math.sin(a), 0.35 if i % 2 else 0
        parts.append(tube([(x, y, 0.4), (x, y, 3.9)], 0.07, YELLOW, 5))
        horse = [ball(0.5, WHITE if i % 2 else SKY, 7, 5).at(size=(1.3, 0.6, 0.75)), ball(0.28, WHITE if i % 2 else SKY, 6, 4).at(size=(1.2, 0.7, 1)).at(x=0.65, z=0.45)]
        parts += [p.at(turn=math.degrees(a) + 90).at(x=x, y=y, z=1.5 + up) for p in horse]
    return finish(parts, reach=0.9, floor=0)


def lamp():
    """Un lampione, che di sera si accende."""
    parts = [lathe([(0.3, 0), (0.26, 0.3), (0.1, 0.45), (0.09, 4.2)], VIOLET, 6), ball(0.5, "#ffe9a0", 8, 5).at(z=4.55)]
    return finish(parts, reach=0.05)


def tree():
    """Un albero da lontano: una chioma a sbuffi di pochi triangoli."""
    crown = ball(1.75, "#57bd6f", 11, 7).at(size=(1, 1, 0.92)).at(z=3.0)
    crown.warp(lambda v: (v.x * (1 + 0.1 * math.sin(v.z * 3 + 4 * math.atan2(v.y, v.x))), v.y * (1 + 0.1 * math.sin(v.z * 3 + 4 * math.atan2(v.y, v.x))), v.z))
    crown.paint("#74d07f", lambda c, n: n.z > 0.62)
    return finish([crown, lathe([(0.42, 0), (0.28, 0.5), (0.26, 1.6)], "#a5683a", 7, smooth=70)], reach=0.6, floor=0)


def stall():
    """Un chioschetto da lontano, con la tenda a strisce."""
    parts = [box(3.2, 2.6, 1.3, CREAM, r=0.06, segments=1), box(3.5, 2.9, 0.18, "#c98f5b", r=0.04, segments=1).at(z=1.3)]
    parts.append(box(3.0, 1.9, 1.3, INK, r=0.04, segments=1).at(y=0.3, z=1.45))
    for x in (-0.95, 0, 0.95):
        parts.append(box(0.6, 0.06, 0.65, "#e8b57c", r=0.02, segments=1).at(x=x, y=-1.31, z=0.35))
    for s in (-1, 1):
        parts.append(tube([(s * 1.5, -1.2, 1.4), (s * 1.5, -1.2, 2.8)], 0.09, WHITE, 5))
    roof = lathe([(2.85, 2.55), (2.8, 2.8), (1.5, 3.7), (0, 4.6)], CORAL, 16, smooth=30)
    roof.paint(CREAM, lambda c, n: math.floor((math.atan2(c.y, c.x) + math.pi) / (math.pi / 8)) % 2)
    return finish([*parts, roof, ball(0.24, YELLOW, 8, 6).at(z=4.7)], reach=0.6, floor=0)


def visitor():
    """Uno che passeggia, visto da lontano: la maglia è della tinta scelta."""
    coat = lathe([(0.3, 0.3), (0.42, 0.45), (0.14, 1.2)], TINT, 7, smooth=80)
    head = ball(0.32, "#ffd2ad", 7, 5).at(z=1.46)
    head.paint("#6b4226", lambda c, n: c.z > 1.52 or c.y > 0.12)
    legs = [tube([(s * 0.14, 0, 0.45), (s * 0.14, 0, 0)], 0.1, INK, 4) for s in (-1, 1)]
    return finish([coat, head, *legs], reach=0.2, floor=0)


pack = {
    "torre": tower, "asta": pole, "uccellino": bird, "gattino": cat, "palloncini": balloons, "rete": net, "foglia": leaf, "tendone": big_top,
    "sostegno": wheel_stand, "ruota": wheel, "cabina": cabin, "giostra": carousel, "lampione": lamp, "persona": visitor, "albero": tree, "chiosco": stall,
}
export("tightrope", {name: make() for name, make in pack.items()})


# --- L'anteprima: chi sta sulla corda con l'asta, e un uccellino da una parte. ---
def walker():
    """L'equilibrista, visto di fronte: i piedi sono nell'origine."""
    head = body("tondo")
    head.paint(CORAL, lambda c, n: True)
    parts = [p.at(size=0.66).at(z=0.86) for p in [head, *face_on(head, "tondo", 1)]]
    for s in (-1, 1):
        parts.append(tube([(s * 0.16, 0, 0.3), (s * 0.05, -0.02 * s, 0.05)], 0.06, INK, 8))
        parts.append(ball(0.1, INK, 10, 6).at(size=(0.8, 1.5, 0.7)).at(x=s * 0.05, y=-0.05 + 0.08 * s, z=0.05))
    path = [(-1.12 + 2.24 * t, -0.7, 0.72 - 0.17 * (2 * t - 1) ** 2) for t in (i / 20 for i in range(21))]
    stick = tube(path, 0.065, CREAM, 10)
    stick.paint(RED, lambda c, n: math.floor((c.x + 1.12) / 0.28) % 2 == 0)
    parts.append(stick)
    for s in (-1, 1):
        parts.append(ball(0.13, YELLOW, 12, 8).at(x=s * 1.14, y=-0.7, z=0.55))
        parts.append(ball(0.14, CORAL, 12, 8).at(x=s * 0.5, y=-0.7, z=0.69))
    small = [p.at(turn=-90).at(size=1.0).at(x=1.02, y=-0.7, z=0.6) for p in _bird_parts()]
    return finish(parts + small, reach=0.25)


def _bird_parts():
    skin = ball(0.36, SKY, 18, 12).at(size=(1.08, 0.95, 0.98)).at(z=0.35)
    skin.paint(CREAM, lambda c, n: c.x > 0.12 and c.z < 0.4)
    parts = [skin, lathe([(0.1, 0), (0.05, 0.09), (0, 0.17)], ORANGE, 10).at(tilt=90).at(turn=90).at(x=0.36, z=0.42)]
    for s in (-1, 1):
        parts.append(ball(0.05, INK, 10, 8).at(x=0.29, y=s * 0.15, z=0.51))
        parts.append(ball(0.2, "#4aa9e8", 12, 8).at(size=(1.25, 0.35, 0.8)).at(x=-0.05, y=s * 0.33, z=0.35))
    return parts


def cord():
    """Un pezzo di corda ritorta, che va via verso il fondo."""
    parts = []
    for k in range(3):
        path = [(0.045 * math.cos(6.2 * t * 6 + k * 2.094), -1.3 + 2.9 * t, 0.045 * math.sin(6.2 * t * 6 + k * 2.094)) for t in (i / 60 for i in range(61))]
        parts.append(tube(path, 0.05, YELLOW if k else "#f0a92c", 6))
    return finish(parts, reach=0.1)


export("tightropepreview", {"walker": walker(), "cord": cord()})
