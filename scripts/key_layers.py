"""Turn the flat-magenta scene layers into transparent PNGs.

The layers arrive from the art tool on #FF00FF because that is the one colour
a sunset does not contain.  Keying them here rather than in the browser keeps
the page off `getImageData` — no canvas tainting to worry about, no per-load
cost, and a sparse layer stored as alpha is a fraction of the size it is
stored as magenta.

Tolerance is a sum of channel distance from pure magenta.  The key comes back
from the tool slightly off (243,6,247), (233,9,244) and so on, so a tolerance
of 70 leaves a pink fringe all round the trees; 170 removes it and still
leaves every real colour in the artwork untouched.
"""

import pathlib

import numpy as np
from PIL import Image

SRC = pathlib.Path(__file__).resolve().parent.parent / "assets"
OUT = SRC / "layers"
KEY = np.array([255, 0, 255])
TOLERANCE = 170
LAYERS = ["sky", "clouds", "pan", "trees", "gravel", "grass"]   # in draw order


def key(name):
    img = Image.open(SRC / f"{name}.png").convert("RGB")
    a = np.asarray(img).astype(int)
    dist = np.abs(a - KEY).sum(axis=2)
    keep = dist > TOLERANCE
    out = np.zeros((*a.shape[:2], 4), dtype=np.uint8)
    # Clearing the colour under transparent pixels halves the file: PNG can
    # run-length a field of zeroes, but not a field of magenta.
    out[..., :3] = np.where(keep[..., None], a, 0)
    out[..., 3] = np.where(keep, 255, 0)
    return out, int((~keep).sum())


def main():
    OUT.mkdir(exist_ok=True)
    print(f"key #{KEY[0]:02X}{KEY[1]:02X}{KEY[2]:02X}, tolerance {TOLERANCE}")
    for name in LAYERS:
        px, cut = key(name)
        rows = np.where(px[..., 3].any(axis=1))[0]
        # Lossless WebP, not PNG: identical pixels, about a quarter smaller,
        # and every browser that can run this page has read it since 2020.
        path = OUT / f"{name}.webp"
        Image.fromarray(px).save(path, lossless=True, quality=100, method=6)
        size = path.stat().st_size / 1024
        print(f"  {name:<7} {px.shape[1]}x{px.shape[0]}  rows {rows.min():3d}-{rows.max():3d}"
              f"  keyed {cut:7d} px  -> {size:6.0f} KB")


if __name__ == "__main__":
    main()
