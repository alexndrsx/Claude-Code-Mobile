#!/usr/bin/env python3
"""Cut the flat grey studio background out of the car sprite.

    python3 scripts/cutout_car.py

Reads  assets/car.png  ->  writes  assets/car-cutout.png  (RGBA, source canvas)
                        ->  writes  assets/car-sprite.png  (RGBA, trimmed to the car)

The source is a lossily-compressed render of pixel art, so the "flat" grey is
actually noisy (+/- a few levels) and every outline pixel carries a lighter
fringe from the compression. Three passes deal with that:

  1. flood fill inwards from the image border, so grey *inside* the sprite
     (rims, glass, body panels) is never touched;
  2. peel any pixel left on the silhouette that still reads as near-grey at
     roughly background brightness -- that is the halo;
  3. drop stray specks and fill pinholes so the alpha channel stays hard-edged
     (every pixel is either 0 or 255, no partial alpha, no anti-aliasing).
"""

from collections import deque, Counter
import os
import sys

from PIL import Image

SRC = "assets/car.png"
DST = "assets/car-cutout.png"     # same canvas as the source, backdrop removed
TRIM = "assets/car-sprite.png"    # DST cropped to the opaque bounds - what the page loads

# --- tunables -----------------------------------------------------------
FLOOD_TOL = 30      # max channel distance from bg colour to flood through
HALO_PASSES = 4     # how many pixel rings to test for halo
HALO_SAT = 26       # a halo pixel is this desaturated (max-min channel) ...
HALO_LUMA = 34      # ... and within this much of the bg brightness
SPECK_MIN = 24      # kept sprite blobs smaller than this are noise
PINHOLE_MAX = 64    # transparent holes smaller than this get filled back in
# ------------------------------------------------------------------------


def background_colour(px, w, h):
    """Modal colour of the image border - the studio grey."""
    edge = Counter()
    for x in range(w):
        for y in (0, 1, h - 2, h - 1):
            edge[px[x, y]] += 1
    for y in range(h):
        for x in (0, 1, w - 2, w - 1):
            edge[px[x, y]] += 1
    hits = edge.most_common(64)
    n = sum(c for _, c in hits)
    return tuple(round(sum(col[i] * c for col, c in hits) / n) for i in range(3))


def flood_background(px, w, h, bg):
    """True where the pixel belongs to the backdrop, reached from the border."""
    br, bg_, bb = bg
    is_bg = bytearray(w * h)
    q = deque()

    def seed(x, y):
        r, g, b = px[x, y]
        if max(abs(r - br), abs(g - bg_), abs(b - bb)) <= FLOOD_TOL:
            i = y * w + x
            if not is_bg[i]:
                is_bg[i] = 1
                q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not is_bg[ny * w + nx]:
                r, g, b = px[nx, ny]
                if max(abs(r - br), abs(g - bg_), abs(b - bb)) <= FLOOD_TOL:
                    is_bg[ny * w + nx] = 1
                    q.append((nx, ny))
    return is_bg


def peel_halo(px, w, h, is_bg, bg):
    """Erode the compression fringe: grey-ish pixels sitting on the outline."""
    bg_luma = sum(bg) / 3
    removed = 0
    for _ in range(HALO_PASSES):
        doomed = []
        for y in range(h):
            row = y * w
            for x in range(w):
                if is_bg[row + x]:
                    continue
                touching = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if nx < 0 or ny < 0 or nx >= w or ny >= h or is_bg[ny * w + nx]:
                        touching = True
                        break
                if not touching:
                    continue
                r, g, b = px[x, y]
                if max(r, g, b) - min(r, g, b) <= HALO_SAT and \
                        abs((r + g + b) / 3 - bg_luma) <= HALO_LUMA:
                    doomed.append(row + x)
        if not doomed:
            break
        for i in doomed:
            is_bg[i] = 1
        removed += len(doomed)
    return removed


def blobs(mask, w, h, want):
    """Yield connected runs of pixels whose mask value == want."""
    seen = bytearray(w * h)
    for start in range(w * h):
        if seen[start] or mask[start] != want:
            continue
        comp = []
        stack = [start]
        seen[start] = 1
        while stack:
            i = stack.pop()
            comp.append(i)
            x, y = i % w, i // w
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    j = ny * w + nx
                    if not seen[j] and mask[j] == want:
                        seen[j] = 1
                        stack.append(j)
        yield comp


def despeckle(is_bg, w, h):
    """Delete tiny leftover sprite islands, fill tiny holes inside the sprite."""
    specks = holes = 0
    keep = max(blobs(is_bg, w, h, 0), key=len)  # the car itself
    keep_set = set(keep)
    for comp in blobs(is_bg, w, h, 0):
        if comp[0] in keep_set or len(comp) >= SPECK_MIN:
            continue
        for i in comp:
            is_bg[i] = 1
        specks += len(comp)
    for comp in blobs(is_bg, w, h, 1):
        if len(comp) > PINHOLE_MAX:
            continue  # the real backdrop (or a genuine gap)
        if any(i % w in (0, w - 1) or i // w in (0, h - 1) for i in comp):
            continue
        for i in comp:
            is_bg[i] = 0
        holes += len(comp)
    return specks, holes


def report_anchors(sprite):
    """Print the wheel anchors, as fractions of the trimmed sprite.

    pixel-background.js keeps the same numbers in CONFIG.car; re-run this after
    touching the sprite so the spray keeps landing on the rear tyre.
    """
    w, h = sprite.size
    px = sprite.load()
    floor = []
    for x in range(w):
        col = [y for y in range(h - 1, -1, -1) if px[x, y][3] > 0]
        floor.append(col[0] if col else -1)
    deepest = max(floor)
    # the two contact patches: rows within a few px of the sprite's lowest point,
    # split into a front group and a rear group.
    touch = [x for x, y in enumerate(floor) if y >= deepest - round(h * 0.05)]
    split = (touch[0] + touch[-1]) / 2
    front = [x for x in touch if x < split]
    rear = [x for x in touch if x >= split]
    print("--- anchors (fractions of the trimmed sprite) ---")
    for label, grp in (("frontWheel", front), ("rearWheel", rear)):
        if not grp:
            continue
        cx = (grp[0] + grp[-1]) / 2
        cy = max(floor[x] for x in grp)
        print(f"  {label:<11} x {cx / w:.3f}  y {cy / h:.3f}"
              f"   (contact patch x {grp[0] / w:.3f}..{grp[-1] / w:.3f})")


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src, dst = os.path.join(root, SRC), os.path.join(root, DST)
    im = Image.open(src).convert("RGB")
    w, h = im.size
    px = im.load()

    bg = background_colour(px, w, h)
    is_bg = flood_background(px, w, h, bg)
    flooded = sum(is_bg)
    peeled = peel_halo(px, w, h, is_bg, bg)
    specks, holes = despeckle(is_bg, w, h)

    out = im.convert("RGBA")
    out.putalpha(Image.frombytes("L", (w, h),
                                 bytes(0 if v else 255 for v in is_bg)))
    bbox = out.getbbox()
    out.save(dst)
    sprite = out.crop(bbox)
    sprite.save(os.path.join(root, TRIM))

    kept = w * h - sum(is_bg)
    print(f"source      {w}x{h}  backdrop grey {bg}")
    print(f"flood fill  {flooded:>8} px removed")
    print(f"halo peel   {peeled:>8} px removed ({HALO_PASSES} passes)")
    print(f"despeckle   {specks:>8} px specks removed, {holes} px pinholes filled")
    print(f"opaque      {kept:>8} px ({kept / (w * h):.1%})")
    print(f"sprite bbox {bbox}  -> {bbox[2]-bbox[0]}x{bbox[3]-bbox[1]}")
    print(f"wrote       {DST}")
    print(f"wrote       {TRIM}")
    report_anchors(sprite)


if __name__ == "__main__":
    sys.exit(main())
