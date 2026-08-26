#!/usr/bin/env python3
"""Cut a turntable sheet of car views into individual sprites.

    python3 scripts/slice_angles.py

Reads  assets/car-angles.png  ->  writes assets/angles/NN.png (RGBA)
                              ->  prints the CONFIG.frames block for the JS

The sheet is a grid of the same car at increasing headings, tail-on first and
nose-on last, on the same flat grey as the single sprite. Cells are found by
what is actually on the canvas rather than by dividing the image into thirds,
so uneven placement and margins do not matter.

Each sprite is also measured. Nothing is rescaled - instead every frame records
`metresTall`, what its full height represents in the world, which is what the
renderer needs to size it at any depth. That absorbs the scale drift a
generated sheet always has.
"""

import math
import os
import sys

from PIL import Image

from cutout_car import (
    HALO_PASSES, background_colour, blobs, flood_background, peel_halo,
)

SRC = "assets/car-angles.png"
OUT_DIR = "assets/angles"

# --- tunables -----------------------------------------------------------
MIN_AREA = 2000     # ignore blobs smaller than this: compression specks
SPECK_MIN = 12      # ignore islands this small inside a cell
ROW_TOL = 0.18      # cells within this share of the sheet height are one row
# Falcon BA ute, metres - what the measurements are solved against.
LENGTH, WIDTH, HEIGHT = 5.16, 1.86, 1.45
# ------------------------------------------------------------------------


def nearest_index(headings, target):
    return min(range(len(headings)), key=lambda i: abs(headings[i] - target))


def reading_order(cells, sheet_h):
    """Sort blobs top-to-bottom then left-to-right, tolerating ragged rows."""
    cells.sort(key=lambda c: c["cy"])
    rows, cur = [], [cells[0]]
    for c in cells[1:]:
        if c["cy"] - cur[-1]["cy"] > ROW_TOL * sheet_h:
            rows.append(cur)
            cur = [c]
        else:
            cur.append(c)
    rows.append(cur)
    for r in rows:
        r.sort(key=lambda c: c["cx"])
    return [c for r in rows for c in r]


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src = os.path.join(root, SRC)
    out_dir = os.path.join(root, OUT_DIR)
    os.makedirs(out_dir, exist_ok=True)

    im = Image.open(src).convert("RGB")
    w, h = im.size
    px = im.load()

    bg = background_colour(px, w, h)
    is_bg = flood_background(px, w, h, bg)
    peeled = peel_halo(px, w, h, is_bg, bg)
    print(f"sheet       {w}x{h}  backdrop grey {bg}")
    print(f"halo peel   {peeled} px removed ({HALO_PASSES} passes)")

    cells = []
    for comp in blobs(is_bg, w, h, 0):
        if len(comp) < MIN_AREA:
            continue
        xs = [i % w for i in comp]
        ys = [i // w for i in comp]
        cells.append({
            "px": set(comp),
            "x0": min(xs), "x1": max(xs), "y0": min(ys), "y1": max(ys),
            "cx": sum(xs) / len(xs), "cy": sum(ys) / len(ys),
        })
    cells = reading_order(cells, h)
    print(f"found       {len(cells)} cells\n")

    n = len(cells)
    step = 180 / (n - 1) if n > 1 else 0
    rows = []
    for i, c in enumerate(cells):
        cw = c["x1"] - c["x0"] + 1
        ch = c["y1"] - c["y0"] + 1
        sprite = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        sp = sprite.load()
        for idx in c["px"]:
            x, y = idx % w, idx // w
            sp[x - c["x0"], y - c["y0"]] = (*px[x, y], 255)
        name = f"{i:02d}.png"
        sprite.save(os.path.join(out_dir, name))
        rows.append({
            "name": name, "heading": i * step, "w": cw, "h": ch,
            "clipped": c["x0"] <= 0 or c["y0"] <= 0
                       or c["x1"] >= w - 1 or c["y1"] >= h - 1,
        })

    """Scale, measured against the side-on cell rather than real-world
    proportions - the art is stubbier than a real Falcon, and matching the art
    is what keeps the shadow under the sprite.

    End-on cells come out taller than the side-on one, and most of that is
    real: on a turntable a nose-on car's near end sits half a car-length closer
    than a side-on car's flank, so it genuinely renders larger. That predicts

        boost(t) = D / (D - (length/2) * |cos t|)

    for a sheet shot from D metres. Fitting D and using the *curve* rather than
    the raw per-cell numbers matters - a generated sheet also drifts a few per
    cent per cell, and feeding that drift to the renderer makes the car pop
    every time the sprite changes. The fit keeps the physics and drops the
    noise."""
    side = rows[nearest_index([r["heading"] for r in rows], 90)]
    for r in rows:
        r["measured"] = r["h"] / side["h"]

    k = HEIGHT * side["w"] / side["h"] / 2          # half the car's own length
    def curve(D, t):
        return D / (D - k * abs(math.cos(math.radians(t))))
    best_D, best_err = None, None
    D = 3.0
    while D < 60:                                    # least squares over D
        err = sum((curve(D, r["heading"]) - r["measured"]) ** 2 for r in rows)
        if best_err is None or err < best_err:
            best_D, best_err = D, err
        D += 0.05
    rms = math.sqrt(best_err / len(rows))
    print(f"turntable fit: sheet shot from ~{best_D:.1f} m, rms {rms:.3f}\n")

    for r in rows:
        r["boost"] = curve(best_D, r["heading"])
        r["tall"] = HEIGHT * r["boost"]

    art_length = HEIGHT * side["w"] / side["h"]
    ends = [r for r in rows if r["heading"] in (0, 180)]
    art_width = HEIGHT * sum(r["w"] / r["h"] for r in ends) / len(ends)

    print(f"{'cell':<8}{'heading':>9}{'size':>12}{'measured':>10}{'fitted':>8}"
          f"{'metresTall':>12}   note")
    for r in rows:
        drift = abs(r["measured"] - r["boost"]) / r["boost"]
        note = "CLIPPED by canvas edge" if r["clipped"] else (
            f"cell is {drift:.0%} off the curve" if drift > 0.08 else "")
        print(f"{r['name']:<8}{r['heading']:>8.1f}°{r['w']:>7}x{r['h']:<4}"
              f"{r['measured']:>10.2f}{r['boost']:>8.2f}{r['tall']:>12.2f}   {note}")

    steps = [abs(rows[i + 1]["boost"] / rows[i]["boost"] - 1) for i in range(len(rows) - 1)]
    print(f"\nlargest size step between neighbouring views: {max(steps):.0%}")

    print(f"\nthe artwork's car is {art_length:.2f} m long and {art_width:.2f} m wide"
          f" for a {HEIGHT} m roof")
    print(f"  (a real Falcon ute is {LENGTH} x {WIDTH} - the render is stubbier,"
          f" so use these)")

    print("\n--- paste into CONFIG ---")
    print(f"  vehicle: {{ length: {art_length:.2f}, width: {art_width:.2f},"
          f" height: {HEIGHT}, wheelbase: {art_length * 0.601:.2f} }},")
    print(f"  turntable: {{ depth: {best_D:.1f} }},")
    print("  frames: [")
    for r in rows:
        print(f"    {{ src: sprite('{r['name']}'), heading: {r['heading']:g} }},")
    print("  ],")


if __name__ == "__main__":
    sys.exit(main())
