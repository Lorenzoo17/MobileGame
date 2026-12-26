"""I pezzi per l'anteprima di Magneti impazziti (il gioco è disegnato).

Misure in metri. Il magnete ha il centro della curva nell'origine e le punte verso +x.

    blender --background --factory-startup --python tools/models/magnets.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import ball, export, finish, tube  # noqa: E402
from palette import RED, STEEL, WHITE, YELLOW  # noqa: E402
from friends import face_on  # noqa: E402


def magnet():
    """Un ferro di cavallo rosso, tondo e lucido, con le punte d'acciaio."""
    r, long = 0.42, 0.42
    bend = [(math.cos(a) * r, 0, math.sin(a) * r) for a in (math.pi / 2 + math.pi * i / 22 for i in range(23))]
    body = tube([(long, 0, r), (long * 0.5, 0, r), *bend, (long * 0.5, 0, -r), (long, 0, -r)], 0.19, RED, 22, smooth=80)
    parts = [body]
    for s in (-1, 1):
        parts.append(tube([(long - 0.02, 0, s * r), (long + 0.14, 0, s * r), (long + 0.27, 0, s * r)], 0.2, WHITE, 22, smooth=50))
    return finish(parts, reach=0.2)


def hoop():
    """L'anello, sdraiato."""
    ring = [(math.cos(a) * 0.72, math.sin(a) * 0.72, 0) for a in (2 * math.pi * i / 48 for i in range(48))]
    return finish([tube(ring, 0.095, YELLOW, 16, closed=True, smooth=80)], reach=0.1)


def marble():
    """La pallina di ferro, con la faccina verso -y."""
    skin = ball(0.36, STEEL, 40, 26)
    return finish([skin, *face_on(skin, "tondo", 0.36, z=0.0)], reach=0.05)


export("magnets", {"magnet": magnet(), "hoop": hoop(), "ball": marble()})
