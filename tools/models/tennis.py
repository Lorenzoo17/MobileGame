"""La racchetta e la pallina per l'anteprima di Tennis in fiera (il gioco è disegnato).

    blender --background --factory-startup --python tools/models/tennis.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, export, finish, tube  # noqa: E402
from palette import CORAL, VIOLET, WHITE, YELLOW  # noqa: E402

BALL = 0.46


def racket():
    """La racchetta in piedi, impugnata nell'origine."""
    egg = [(0.36 * math.cos(a), 0, 0.95 + 0.44 * math.sin(a) - 0.05 * math.cos(a) ** 2) for a in (2 * math.pi * i / 36 for i in range(36))]
    parts = [tube(egg, 0.055, CORAL, 10, closed=True)]
    for i in range(-3, 4):
        x = i * 0.09
        h = 0.42 * math.sqrt(1 - (x / 0.36) ** 2)
        parts.append(tube([(x, 0, 0.94 - h), (x, 0, 0.94 + h)], 0.011, WHITE, 5))
    for i in range(-4, 5):
        z = i * 0.09
        w = 0.34 * math.sqrt(1 - (z / 0.42) ** 2)
        parts.append(tube([(-w, 0, 0.94 + z), (w, 0, 0.94 + z)], 0.011, WHITE, 5))
    for s in (-1, 1):
        parts.append(tube([(s * 0.17, 0, 0.56), (s * 0.08, 0, 0.42), (0, 0, 0.3)], 0.04, CORAL, 8))
    parts.append(tube([(0, 0, 0.32), (0, 0, -0.16)], 0.062, VIOLET, 12))
    parts.append(ball(0.072, YELLOW, 12, 8, 0.6).at(z=-0.17))
    # La mano, del colore di chi gioca.
    parts.append(ball(0.15, TINT, 16, 10))
    return finish(parts, reach=0.12)


def tennis_ball():
    parts = [ball(BALL, "#d9f04b", 30, 18)]
    a, b = 0.75 * BALL, 0.25 * BALL
    seam = [(a * math.cos(t) + b * math.cos(3 * t), a * math.sin(t) - b * math.sin(3 * t), 2 * math.sqrt(a * b) * math.sin(2 * t)) for t in (2 * math.pi * i / 72 for i in range(72))]
    parts.append(tube(seam, 0.034, WHITE, 7, closed=True))
    return finish(parts, reach=0.01)


export("racket", {"racket": racket(), "ball": tennis_ball()})
