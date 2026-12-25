"""La canoa e la pagaia per l'anteprima di Giù per il fiume (il gioco è disegnato).

Misure in metri. L'acqua sta a z = 0, la canoa va verso +x.

    blender --background --factory-startup --python tools/models/river.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit import TINT, ball, box, export, finish, flow, grid, loft, thick, tube  # noqa: E402
from palette import CREAM, WHITE, WOOD, WOOD_DARK, WOOD_LIGHT  # noqa: E402


def canoe():
    """Lo scafo chiaro con la fascia della tinta scelta; dentro è di legno."""
    n, m = 32, 16

    def half(u):
        return max(0.012, 0.43 * (1 - abs(u) ** 2.3) ** 0.8)

    def rim(u):
        return 0.36 + 0.2 * abs(u) ** 3

    def keel(u):
        return -0.06 + 0.3 * abs(u) ** 5

    stations = [math.sin(math.pi / 2 * (2 * i / n - 1)) for i in range(n + 1)]
    rows = []
    for u in stations:
        rows.append([(u * 1.24, -math.cos(math.pi * j / m) * half(u), rim(u) - (rim(u) - keel(u)) * math.sin(math.pi * j / m) ** 0.7) for j in range(m + 1)])
    shell = grid(rows, CREAM, smooth=70)
    shell.paint(TINT, lambda c, n_: (rim(c.x / 1.24) - c.z) < 0.5 * (rim(c.x / 1.24) - keel(c.x / 1.24)))
    skin = thick(shell, 0.045)
    skin.paint(WOOD, lambda c, n_: math.hypot(c.y, 0) < half(c.x / 1.24) - 0.012 and n_.z > 0.02)
    parts = [skin]
    for s in (-1, 1):
        parts.append(tube([(u * 1.24, s * half(u), rim(u)) for u in stations], 0.042, CREAM, 8))
    for x in (0.55, -0.72):
        w = half(x / 1.24) * 2 - 0.04
        parts.append(box(0.17, w, 0.045, WOOD_LIGHT, r=0.015).at(x=x, z=0.27))
    return finish(parts, reach=0.25)


def paddle():
    """La pagaia, impugnata nell'origine: la pala sta verso +x."""
    shaft = tube([(-0.3, 0, 0), (0.75, 0, 0)], 0.034, WOOD_LIGHT, 10)
    grip = tube([(-0.31, -0.08, 0), (-0.31, 0.08, 0)], 0.036, WOOD_DARK, 10)
    blade = loft(flow([(0.66, 0.03, -0.03, 0.03), (0.76, 0.1, -0.028, 0.028), (0.92, 0.135, -0.022, 0.022), (1.08, 0.12, -0.02, 0.02), (1.16, 0.05, -0.015, 0.015)], 3), "#ff8270", 16)
    blade.paint(WHITE, lambda c, n: 0.98 < c.x < 1.06)
    return finish([shaft, grip, blade, ball(0.1, TINT, 14, 9)], reach=0.08)


export("canoe", {"canoe": canoe(), "paddle": paddle()})
