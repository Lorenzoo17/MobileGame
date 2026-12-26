"""I modelli di Conquista la pista: i tre nemici, i gettoni, le stelle che moltiplicano; e l'anteprima.

Un'unità è un metro. Tutto poggia a terra con il centro nell'origine; chi si muove guarda verso +x, il resto verso -y.

    blender --background --factory-startup --python tools/models/conquest.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from friends import body, face_on  # noqa: E402
from kit import ball, bezier, box, export, finish, flow, lathe, loft, plate, slab, star_outline, tube  # noqa: E402
from palette import CORAL, CREAM, INK, ORANGE, RED, SKY, STEEL, VIOLET, WHITE, YELLOW  # noqa: E402

GOLD = "#ffb727"


def eyes(x, y, z, r, brow=True):
    """Due occhi svegli che guardano verso +x, con le sopracciglia arrabbiate: si vedono anche dall'alto."""
    parts = []
    for s in (-1, 1):
        parts.append(ball(r, WHITE, 12, 8).at(size=(0.6, 1, 1.15)).at(x=x, y=s * y, z=z))
        parts.append(ball(r * 0.55, INK, 10, 6).at(size=(0.6, 1, 1.2)).at(x=x + r * 0.42, y=s * y * 0.9, z=z + r * 0.1))
        if brow:
            parts.append(tube([(x + r * 0.45, s * y * 0.25, z + r * 0.75), (x + r * 0.2, s * (y + r), z + r * 1.6)], r * 0.3, INK, 6))
    return parts


def bouncer():
    """La pallina di gomma: rossa, con la fascia chiara e la faccia di chi non si ferma mai."""
    skin = ball(0.45, RED, 22, 14)
    band = tube([(-0.09, 0.425 * math.cos(a), 0.425 * math.sin(a)) for a in (2 * math.pi * i / 24 for i in range(24))], 0.06, CREAM, 6, closed=True)
    return finish([p.at(z=0.45) for p in [skin, band, *eyes(0.33, 0.15, 0.2, 0.13)]], reach=0.3, floor=0)


def bee():
    """L'ape: a strisce, con le ali corte e il pungiglione."""
    belly = loft(flow([(-0.42, 0.0, 0.3, 0.3), (-0.34, 0.16, 0.16, 0.46), (-0.1, 0.27, 0.05, 0.6), (0.14, 0.27, 0.05, 0.6), (0.34, 0.17, 0.14, 0.5), (0.4, 0.0, 0.32, 0.32)], 3), YELLOW, 18, 1.0, 70)
    belly.paint(INK, lambda c, n: -0.3 < c.x < -0.17 or -0.06 < c.x < 0.08)
    parts = [belly, *eyes(0.3, 0.12, 0.42, 0.095)]
    parts.append(lathe([(0.05, 0), (0.0, 0.17)], INK, 8).at(lean=-90).at(x=-0.38, z=0.3))
    for s in (-1, 1):
        wing = ball(0.2, SKY, 14, 8).at(size=(0.8, 1.35, 0.16))
        parts.append(wing.at(tilt=-s * 18).at(turn=s * 24).at(x=-0.06, y=s * 0.29, z=0.66))
        parts.append(tube([(0.3, s * 0.06, 0.54), (0.4, s * 0.1, 0.72)], 0.018, INK, 5))
        parts.append(ball(0.042, INK, 8, 6).at(x=0.41, y=s * 0.1, z=0.74))
    return finish([p.at(z=0.12) for p in parts], reach=0.3)


def dodgem():
    """L'autoscontro: gomma scura tutt'intorno, i fari che sembrano occhi e l'asta con la lucina."""
    rubber = lathe([(0.8, 0.08), (0.96, 0.1), (1.0, 0.19), (0.96, 0.28), (0.8, 0.3)], INK, 26, smooth=60).at(size=(0.52, 0.42, 1))
    shell = loft(flow([(-0.42, 0.12, 0.2, 0.32), (-0.34, 0.28, 0.18, 0.5), (-0.08, 0.34, 0.18, 0.5), (0.2, 0.33, 0.18, 0.42), (0.38, 0.22, 0.2, 0.36), (0.45, 0.08, 0.24, 0.3)], 2), VIOLET, 20, 0.7, 60)
    shell.paint("#ff5fa8", lambda c, n: abs(c.y) < 0.09 and n.z > 0.3)
    seat = lathe([(1, 0), (0.5, 0.004), (0, 0.004)], INK, 18).at(size=(0.17, 0.2, 1)).at(x=-0.12, z=0.505)
    ring = tube([(-0.12 + 0.18 * math.cos(a), 0.21 * math.sin(a), 0.5) for a in (2 * math.pi * i / 18 for i in range(18))], 0.035, CREAM, 6, closed=True)
    parts = [rubber, shell, seat, ring, *eyes(0.36, 0.16, 0.36, 0.1)]
    parts.append(tube([(-0.36, 0, 0.44), (-0.38, 0, 0.78), (-0.4, 0, 1.1)], 0.022, STEEL, 6))
    parts.append(ball(0.07, YELLOW, 10, 8).at(x=-0.4, z=1.13))
    return finish(parts, reach=0.3, floor=0)


def coin_parts():
    """Il gettone."""
    rim = lathe([(0.24, -0.05), (0.3, -0.045), (0.32, -0.025), (0.32, 0.025), (0.3, 0.045), (0.24, 0.05), (0.23, 0.032), (0, 0.032)], YELLOW, 24, smooth=40)
    parts = [rim.at(tilt=90)]
    for s in (0, 180):
        parts.append(plate(star_outline(5, 0.15, 0.075, 0.2), 0.024, GOLD, r=0.006, segments=1).at(tilt=90).at(y=-0.03).at(turn=s))
    return parts


def coin():
    parts = coin_parts()
    # Quasi sdraiato: chi gioca guarda dall'alto e deve vederne la faccia.
    return finish([p.at(tilt=-52).at(z=0.32) for p in parts], reach=0.2)


# Le cifre, a tratti dritti: si leggono anche piccole.
DIGITS = {
    2: [[(-0.5, 0.62), (-0.28, 0.92), (0.2, 0.95), (0.48, 0.68), (0.4, 0.28), (-0.5, -0.9), (0.55, -0.9)]],
    3: [[(-0.5, 0.75), (-0.1, 0.96), (0.35, 0.86), (0.48, 0.5), (0.3, 0.12), (-0.08, 0.04), (0.36, -0.06), (0.52, -0.45), (0.32, -0.86), (-0.12, -0.96), (-0.54, -0.72)]],
}


def multiplier(times, color):
    """La stella che moltiplica: grossa, inclinata verso chi guarda, con ×2 o ×3 sopra."""
    parts = [plate(star_outline(5, 0.66, 0.42, 0.35), 0.16, color, r=0.05, segments=3)]
    parts.append(plate(star_outline(5, 0.54, 0.345, 0.35), 0.03, CREAM, r=0.01, segments=1).at(z=0.155))
    for stroke in DIGITS[times]:
        parts.append(tube([(0.13 + x * 0.17, y * 0.19 - 0.02, 0.2) for x, y in stroke], 0.045, INK, 6))
    for s in (-1, 1):
        parts.append(tube([(-0.2 - 0.075, -0.05 - s * 0.075, 0.2), (-0.2 + 0.075, -0.05 + s * 0.075, 0.2)], 0.036, INK, 6))
    return finish([p.at(tilt=38).at(z=0.5) for p in parts], reach=0.25)


# --- L'anteprima: dal suo territorio esce una striscia che gira attorno a un gettone e sta per tornare a casa. ---
def ribbon():
    """La striscia per terra: un giro quasi intero, larga e bassa."""
    turns = [math.radians(-62 + 262 * i / 44) for i in range(45)]
    inner, outer = 0.86, 1.3
    ring = [(outer * math.cos(a), outer * math.sin(a)) for a in turns]
    # In fondo è tonda.
    a, mid, half = turns[0], (inner + outer) / 2, (outer - inner) / 2
    cap = [(mid * math.cos(a) + half * math.cos(a - math.pi + b), mid * math.sin(a) + half * math.sin(a - math.pi + b)) for b in (math.pi * i / 10 for i in range(1, 10))]
    back = [(inner * math.cos(a), inner * math.sin(a)) for a in reversed(turns)]
    # Il territorio, davanti: una macchia tonda, più alta e più scura della striscia.
    blob = [(0.1 + 1.45 * (1 + 0.05 * math.sin(3 * t + 1)) * math.cos(t), -1.42 + 0.62 * (1 + 0.07 * math.sin(2 * t)) * math.sin(t)) for t in (2 * math.pi * i / 40 for i in range(40))]
    return finish([plate([*ring, *back, *cap], 0.12, "#ffab9d", r=0.04, segments=3), plate(blob, 0.3, CORAL, r=0.09, segments=3)], reach=0.3, floor=0)


def standing():
    """Il gettone dell'anteprima, in piedi: gira su sé stesso."""
    return finish([p.at(z=0.4) for p in coin_parts()], reach=0.2)


def friend():
    head = body("tondo")
    head.paint(CORAL, lambda c, n: True)
    return finish([p.at(size=0.46).at(z=0.46) for p in [head, *face_on(head, "tondo", 1)]], reach=0.4, floor=0)


enemies = {"pallina": bouncer, "ape": bee, "auto": dodgem}
export("conquest", {**{name: make() for name, make in enemies.items()}, "coin": coin(), "x2": multiplier(2, ORANGE), "x3": multiplier(3, "#ff5fa8")})
export("conquestpreview", {"ribbon": ribbon(), "friend": friend(), "ape": bee(), "coin": standing()})
