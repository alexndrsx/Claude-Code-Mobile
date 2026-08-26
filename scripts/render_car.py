"""Render the low-poly ute as a turntable sprite sheet.

Every cell is the same mesh under the same camera, so the tray foreshortens
correctly by construction rather than by luck.  Cells share one size and one
anchor: the car's ground origin always lands on the same pixel, which is what
the page needs to drop a sprite onto a point on the pan.
"""

import argparse
import math
import pathlib
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import car3d as C

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets"

SHEET = {
    "headings": 32,        # full circle, so no mirroring and the sun stays put
    "spins": 4,            # wheel phases; a 5-spoke rim repeats every 72 degrees
    "steer": -18.0,        # opposite lock, degrees — the car is sliding
    "frontSpin": 0.55,     # front wheels turn slower than the spinning rears
    "pad": 6,
}


def build(steer_deg, spin, front_spin):
    """Assemble the car: shell, trim and four wheels at this steer and spin."""
    shell, trim = C.build_shell(), C.build_trim()
    wheel = C.build_wheel()
    b = C.CFG["body"]
    r = C.CFG["wheel"]["radius"]
    ax = b["wheelbase"] / 2
    parts = [C.Part(shell.verts, shell.faces), C.Part(trim.verts, trim.faces)]
    # the front track is pulled in so a steered tyre still sits under its guard
    for sign_x, half, steer, ph in ((1, b["track"] / 2 - 0.05, steer_deg * C.RAD, spin * front_spin),
                                    (-1, b["track"] / 2, 0.0, spin)):
        for sign_y in (1, -1):
            parts.append(C.Part(wheel.verts, wheel.faces,
                                offset=(sign_x * ax, sign_y * half, r),
                                steer=steer, spin=ph))
    return parts


def extents(parts, headings):
    """Projected bounds of the car across every heading, around the anchor."""
    f = C.focal_px()
    d = C.CFG["camera"]["refDepth"]
    cy = -f * C.CFG["camera"]["height"] / d
    lo = np.array([1e9, 1e9])
    hi = np.array([-1e9, -1e9])
    for h in headings:
        for p in parts:
            w = C.to_world(p.placed(), h, d)
            s = C.project(w, 0.0, cy)
            lo = np.minimum(lo, s[:, :2].min(axis=0))
            hi = np.maximum(hi, s[:, :2].max(axis=0))
    return lo, hi


def render_cone(out=None):
    """One sprite, anchored on its own base, sharing the car's camera."""
    mesh = C.build_cone()
    part = C.Part(mesh.verts, mesh.faces)
    lo, hi = extents([part], [0.0])
    pad = SHEET["pad"]
    W = int(math.ceil(hi[0] - lo[0])) + pad * 2
    H = int(math.ceil(hi[1] - lo[1])) + pad * 2
    anchor = (-lo[0] + pad, -lo[1] + pad)
    img = C.render([part], 0.0, (W, H), anchor)
    path = out or (OUT / "cone.webp")
    Image.fromarray(img).save(path, lossless=True, quality=100, method=6)
    print(f"wrote {path}  cell {W}x{H}  anchor ({anchor[0]:.1f}, {anchor[1]:.1f})  "
          f"depth {C.CFG['camera']['refDepth']} m")
    return W, H, anchor


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--one", type=float, help="render a single heading (degrees) and stop")
    ap.add_argument("--spin", type=float, default=0.0, help="wheel phase for --one, degrees")
    ap.add_argument("--cone", action="store_true", help="render the traffic cone instead")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    if args.cone:
        return render_cone(args.out)

    n = SHEET["headings"]
    headings = [args.one * C.RAD] if args.one is not None else \
        [2 * math.pi * i / n for i in range(n)]
    spins = [args.spin * C.RAD] if args.one is not None else \
        [2 * math.pi * j / (C.CFG["wheel"]["spokes"] * 2 * SHEET["spins"])
         for j in range(SHEET["spins"])]

    probe = build(SHEET["steer"], 0.0, SHEET["frontSpin"])
    lo, hi = extents(probe, [2 * math.pi * i / 32 for i in range(32)])
    pad = SHEET["pad"]
    W = int(math.ceil(hi[0] - lo[0])) + pad * 2
    H = int(math.ceil(hi[1] - lo[1])) + pad * 2
    anchor = (-lo[0] + pad, -lo[1] + pad)
    print(f"cell {W}x{H}  anchor ({anchor[0]:.1f}, {anchor[1]:.1f})  "
          f"depth {C.CFG['camera']['refDepth']} m  focal {C.focal_px():.1f} px")

    cells = []
    for h in headings:
        for sp in spins:
            parts = build(SHEET["steer"], sp, SHEET["frontSpin"])
            cells.append(C.render(parts, h, (W, H), anchor))
        print(f"  heading {math.degrees(h):6.1f}", flush=True)

    if args.one is not None:
        out = args.out or (OUT.parent / "scratch-frame.png")
        Image.fromarray(cells[0]).save(out)
        print("wrote", out)
        return

    cols = SHEET["spins"]
    rows = n
    sheet = np.zeros((rows * H, cols * W, 4), dtype=np.uint8)
    for i, cell in enumerate(cells):
        r, c = divmod(i, cols)
        sheet[r * H:(r + 1) * H, c * W:(c + 1) * W] = cell
    path = args.out or (OUT / "car-turntable.webp")
    Image.fromarray(sheet).save(path, lossless=True, quality=100, method=6)
    print(f"wrote {path}  {sheet.shape[1]}x{sheet.shape[0]}  "
          f"{pathlib.Path(path).stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
