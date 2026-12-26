"""I pezzi per l'anteprima di Strada libera (il gioco è disegnato).

La macchina guarda verso +x, con il centro nell'origine e le ruote a terra.

    blender --background --factory-startup --python tools/models/road.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import ball, bezier, export, finish, flow, grid, lathe, loft, slab, thick, tube  # noqa: E402
from palette import CORAL, CREAM, INK, ORANGE, SKY, STEEL, VIOLET, WHITE, YELLOW  # noqa: E402
from friends import body, face_on  # noqa: E402


def wheel(x, y):
    """Una ruota cicciotta con il coprimozzo color panna."""
    r, h = 0.3, 0.14
    tire = lathe([(r * 0.55, -h), (r * 0.82, -h), (r, -h * 0.5), (r, h * 0.5), (r * 0.82, h), (r * 0.58, h), (r * 0.52, h * 0.75), (r * 0.25, h * 0.95), (0, h * 1.05)], VIOLET, 20, smooth=50)
    tire.paint(CREAM, lambda c, n: c.z > 0 and math.hypot(c.x, c.y) < r * 0.55)
    return tire.at(tilt=90 if y < 0 else -90).at(x=x, y=y, z=r)


def car():
    """La decappottabile, con un amico al volante."""
    shell = loft(
        flow([(-1.16, 0.3, 0.3, 0.6), (-1.1, 0.5, 0.24, 0.74), (-0.85, 0.6, 0.2, 0.82), (-0.3, 0.63, 0.2, 0.8), (0.25, 0.62, 0.2, 0.76), (0.7, 0.58, 0.2, 0.7), (1.0, 0.5, 0.24, 0.6), (1.14, 0.36, 0.3, 0.5)], 2),
        CORAL, 26, 0.62, 60,
    )
    # Due righe chiare sul cofano e sul baule.
    shell.paint(CREAM, lambda c, n: abs(c.y) < 0.13 and n.z > 0.35)
    parts = [shell]
    # L'abitacolo: il bordo imbottito e il fondo scuro.
    ring = [(-0.32 + 0.52 * math.cos(a), 0.46 * math.sin(a), 0.82) for a in (2 * math.pi * i / 30 for i in range(30))]
    parts.append(tube(ring, 0.07, CREAM, 8, closed=True))
    parts.append(lathe([(1, 0), (0.5, 0.004), (0, 0.004)], INK, 26).at(size=(0.51, 0.45, 1)).at(x=-0.32, z=0.835))
    # Il parabrezza, curvo, con la cornice.
    turns = [i / 8 - 0.5 for i in range(9)]
    pane = [[(0.27 - 0.24 * (1 - math.cos(t * 2.4)) - 0.16 * h, 1.02 * t * (1 - 0.14 * h), 0.78 + 0.34 * h) for t in turns] for h in (0, 0.5, 1)]
    parts.append(thick(grid(pane, SKY), 0.035))
    parts.append(tube([pane[0][0], *pane[2], pane[0][-1]], 0.034, WHITE, 8))
    # Chi guida: sta più in alto del parabrezza e guarda avanti.
    head = body("tondo")
    head.paint(YELLOW, lambda c, n: True)
    for piece in [head, *face_on(head, "tondo", 1)]:
        parts.append(piece.at(size=0.56).at(turn=90).at(x=-0.36, z=1.1))
    # Paraurti, fari e fanalini.
    for s in (-1, 1):
        parts.append(tube(bezier([(s * 0.98, -0.56, 0.3), (s * 1.16, -0.32, 0.3), (s * 1.2, 0, 0.3), (s * 1.16, 0.32, 0.3), (s * 0.98, 0.56, 0.3)], 4), 0.065, STEEL, 9))
        parts.append(ball(0.1, "#ff5a4e", 12, 8).at(x=-1.08, y=s * 0.36, z=0.57))
        eye = lathe([(0.13, -0.06), (0.135, 0.03), (0.1, 0.07), (0, 0.09)], "#fff4b0", 16, smooth=80)
        parts.append(eye.at(lean=90).at(x=1.02, y=s * 0.33, z=0.52))
    parts.append(slab(0.34, 0.16, 0.04, YELLOW, corner=0.04, r=0.012).at(tilt=90).at(turn=90).at(x=1.24, z=0.32))
    parts += [wheel(x, y) for x in (-0.7, 0.7) for y in (-0.56, 0.56)]
    return finish(parts, reach=0.4, floor=0)


def cone():
    """Un cono da strada."""
    foot = slab(0.62, 0.62, 0.09, ORANGE, corner=0.12, r=0.03)
    tall = lathe([(0.235, 0.08), (0.17, 0.3), (0.166, 0.3), (0.115, 0.48), (0.112, 0.48), (0.075, 0.62), (0.06, 0.66), (0, 0.67)], ORANGE, 20, smooth=50)
    tall.paint(CREAM, lambda c, n: 0.3 < c.z < 0.48)
    return finish([foot, tall], reach=0.25, floor=0)


export("road", {"car": car(), "cone": cone()})
