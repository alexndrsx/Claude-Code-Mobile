# Claude-Code-Mobile

An animated pixel-art background layer for a landing page: a 16-bit sunset skid
pan with a Falcon ute sliding a circle on it, throwing water off the rear
wheels. The ute drives on a real ground plane - its position, size, shadow and
spray all come from projecting metres through the artwork's own perspective.

`index.html` is deliberately empty apart from the layer - page copy comes
later. Anything dropped into `.page` paints above the background with no extra
work, since the layer sits at `z-index: -1`.

```
index.html                 bare page - the layer and an empty content slot
src/pixel-background.js    the background layer (ES module, no dependencies)
src/pixel-background.css   its three stacked layers
scripts/key_layers.py      keys the scene layers off flat magenta
scripts/car3d.py           the ute and the cone as geometry, and the renderer
scripts/render_car.py      renders the turntable sheet and the cone sprite
scripts/cutout_car.py      removes the studio grey behind the original render
assets/sky|clouds|pan|trees|gravel|grass.png
                           the scene as delivered, six layers on flat magenta
assets/layers/*.webp       generated: the same layers keyed to transparency
assets/car-turntable.webp  generated: 32 headings x 4 wheel phases
assets/cone.webp           generated: one witch's hat
assets/car.png             the original car render, on flat grey
assets/car-sprite.png      generated: that render cut out, kept as a reference
assets/background.png      the original single-image scene, superseded
```

## Run it

ES modules need a server - `file://` will not work.

```sh
python3 -m http.server 8000     # then open http://localhost:8000
```

## The scene is six layers, not one painting

Pulling the clouds and the grass back out of a flat painting means guessing
which pixels belong to them, and the guesses leak: a blur-based sky/cloud split
took the tops of the pine trees with it, so the treeline scrolled with the
weather. Six separate images remove the guessing entirely.

They arrive on flat `#FF00FF`, the one colour a sunset does not contain.
`scripts/key_layers.py` keys them to transparency once, offline:

```sh
pip install pillow numpy
python3 scripts/key_layers.py
```

Tolerance is a sum of channel distance from pure magenta. The key comes back
from the art tool slightly off - (243,6,247), (233,9,244), (241,4,246) - so 70
leaves a pink fringe all round the trees and 170 removes it while touching
nothing real. The composite comes out with **zero** pixels within 170 of the key.

Two details are worth keeping:

- **The colour under transparent pixels is cleared to black.** PNG and WebP can
  run-length a field of zeroes but not a field of magenta; this halves the files.
- **The treeline is drawn *after* the pan.** The barriers then cover the pan's
  top row, which closes the seam between them. It is a draw-order fix, not an
  edit to anyone's artwork.

Output is lossless WebP: identical pixels, about a quarter smaller than PNG,
and read by every browser that can run this page. The six layers total ~3.1 MB,
of which the sky and the pan are 2.4 MB - they are dense, finely dithered
full-frame images, and that is the floor without touching the art itself.

## The car is geometry, not a drawing

Nine rounds of generated turntable sheets could not keep the tray's
foreshortening consistent: an image model has no model of the vehicle, so each
cell is drawn from scratch and nothing forces cell 3 to agree with cell 4. A
mesh cannot disagree with itself.

```sh
python3 scripts/render_car.py            # the 32 x 4 sheet
python3 scripts/render_car.py --cone     # the traffic cone
python3 scripts/render_car.py --one 90   # a single heading, to look at
```

`scripts/car3d.py` holds the ute as a run of cross-sections lofted into a
shell, a cab, four wheels and some trim, all in metres, plus a small
z-buffered rasteriser. Three things make the output pixel art rather than a
downsampled 3D render:

- **No anti-aliasing anywhere.** Edges land on whole pixels, hard.
- **Every face snaps to its material's ramp.** Ten anchor colours per material,
  sampled off the original `car.png` - a charcoal ute against a low sun, so
  most of the palette is near-black and the top of every ramp is warm rim light.
- **Ordered noise dither between ramp steps.** The artwork dithers a pixel at a
  time rather than drawing flat blocks, so a face shaded to one solid colour
  reads as vector art beside it. A Bayer matrix would be the textbook choice,
  but the sprite is drawn at roughly half size for most of the lap and
  nearest-neighbour sampling turns a regular threshold grid into a moire
  checkerboard; noise has nothing to beat against.

The renderer uses **the scene's own camera** - `focal 1.3821` scene-heights,
eye height `1.438 m`, the numbers measured off the artwork's cones. That is
what lets a cell drop onto a point on the pan at the right size with no fudge
factor, and it is why the sprite's roofline sits on the horizon at every depth.

Because the geometry is real, several hacks the drawn sheets needed are simply
gone: no mirroring (so the sun stays on one side of the car), no per-cell size
fitting, no `turntable.boost` curve to stop the car popping between views. An
end-on car renders larger than a side-on one because its near end genuinely is
closer, not because a curve says so.

### Wheels

Front wheels carry 18 degrees of opposite lock, baked in - the lap direction is
fixed, so the steering angle is too. Wheel spin is baked as **four phases** of a
five-spoke rim with alternating tread blocks, cycled at `car.spinHz`; no frame
ever shows the same wheel as the one before it. The sheet is rendered at 9 m,
the lap's nearest point, so a sprite is never upscaled.

## Using the layer

```js
import { mountPixelBackground } from './src/pixel-background.js';

const layer = mountPixelBackground();                 // appended to <body>
const layer = mountPixelBackground(el, { spray: { perFrame: 12 } });
await layer.ready;                                    // geometry is measured
layer.destroy();                                      // unbinds and removes
```

Three stacked canvases inside one `position: fixed; z-index: -1;
pointer-events: none` root:

| layer | what it does |
| --- | --- |
| `.pxbg__sky` | sky plus the drifting clouds; only the cloud band is repainted |
| `.pxbg__scene` | pan, treeline and gravel, painted once |
| `.pxbg__fx` | shimmer, glints, shadow, reflection, cones, the car, spray, grass |

Splitting the sky off is what lets the clouds scroll *behind* the treeline
without the trees ever being redrawn with them. The car lives on the canvas
because it changes size every frame, and `drawImage` with smoothing off is both
faster and more precise than resizing an `<img>`.

## Tuning

Everything lives in the `CONFIG` object at the top of `src/pixel-background.js`.
Coordinates are fractions of the **artwork**, never of the viewport, so they
stay glued to the scene at any window size:

- `drive.*` - the circuit: radius and depth in metres, lap time, direction,
  and `slip`, the angle the nose holds inside the direction of travel
- `car.*` - the sheet's cell size, anchor and render depth, printed by
  `render_car.py`; change one, change the other
- `cones.*` - how many witch's hats, and how far outside the lap they ring it
- `scene.horizon` / `camera.*` / `vehicle.*` - the ground plane (below)
- `spray.*` - volume, arc, colours, how long splashes linger
- `shimmer.*` - the streak's column, width, density and sway
- `glints.*` - count, seed, blink period, duty cycle
- `bob.*` - the idle bounce
- `shadow.*` - how far the shadow reaches and which way it falls
- `grass.*` / `clouds.*` - wind speed and how much the blades lean
- `art.block` - how coarse the canvas effects are, in source pixels
- `fps` - the loop cap

### Effects

All of it is drawn as hard-edged squares snapped to the artwork's own pixel
grid, with alpha quantised to a few steps. No blur, no glow, no `filter`.

- **Water spray** - drops leave the rear axle thrown back along the car's own
  direction of travel, worked out in metres and projected, so it stays right at
  any heading. They arc under gravity and settle into fading splash marks.
  Roughly half are tinted warm, as though catching the sunset.
- **Sun shimmer** - short broken dashes wobbling down the sun's column, over
  the reflection already baked into the artwork.
- **Puddle glints** - warm specks at fixed spots, hard on and off. The
  positions come from a seeded PRNG, so they never move between loads; glints
  that would land on the car are skipped.
- **Depth sorting** - the spray leaves the rear axle, so it is drawn behind the
  car when the car is coming toward you and in front when it is going away. The
  cones ringing the lap are drawn in two depth slices with the car laid into
  the middle, so it passes behind the ones it has not reached yet.
- **Wind** - the grass is redrawn over itself with a shear, tips leaning and
  roots holding; the cloud layer scrolls across the sky. It has ~190 clear
  pixels at each edge, so a second copy one width back hands over cleanly
  instead of cutting a cloud in half at the seam.
- **Wheel spin** - four baked phases of every wheel, cycled continuously. This
  replaces the flickering overlay the drawn sprites needed: rendering the spin
  reads better and cannot land on a static-looking frame.
- **Car bob** - one whole sprite-pixel up and down on a slow cycle, so the
  sprite's own pixel grid stays aligned.
- **Shadow** - the sun sits in front of the camera and only 6 degrees up, so
  the shadow falls back toward the viewer. It is the convex hull of the car's
  footprint and that footprint slid away from the sun, rasterised onto the
  pixel grid with a harder patch under each wheel. Geometry would make it 13 m
  long, which would swallow the pan, so `shadow.cast` is what it actually
  reaches.

### The ground plane

Everything about the car comes from one measurement. A 0.75 m traffic cone in
the artwork is 49 px tall with its base at y 483 and 97 px tall with its base
at y 575, which puts the ground plane's vanishing line at y ~389
(`scene.horizon`, 0.4134 of the image).

On a flat plane the horizon sits at the camera's eye height, and the car's
roofline lands within 1.3 px of it - so the camera is at **roof height, 1.44 m**
(`camera.height`). That gives a full projection: a point `d` metres away and
`x` metres to the side lands at

```
ppm = focal / d                        // pixels per metre at that depth
screenX = axis + ppm * x
screenY = horizon + ppm * cameraHeight
```

which is all `project()` does. The lap is a circle in metres; the car's size,
its shadow, its wheel contacts and the spray origin are all just that circle's
geometry pushed through the same projection. Change `drive.radius` and
everything follows.

Ground points on the car are resolved *inside the rendered cell* and then
mapped out to the screen, rather than projected straight onto it. The cell
bakes the perspective it was rendered with, and mapping through it rather than
around it keeps the wheel contacts and the spray origin exactly on the
bodywork instead of a percent or two off.

`fitLap()` keeps the circuit on screen. It prefers pushing the lap *further up
the pan* - smaller on screen but still a real circuit, the same trick the
perspective plays on the cones - and only tightens the circle once the pan runs
out of room (`drive.fit`). On a portrait phone the scene also slides toward
`art.focusX` so the pan and the sun's reflection stay in frame.

## Behaviour

Verified in Chromium at 1920x1080, 1440x900, 1280x800, 820x1180 and 390x844:

- **`prefers-reduced-motion: reduce`** - the spray is simulated for 90 frames
  and then a single frame is painted. No `requestAnimationFrame`, no timers;
  pixels are byte-identical over 1.4 s.
- **Hidden tab** - `visibilitychange` cancels the rAF and the loop stops
  advancing entirely (0 frames over 0.9 s); it resumes on return.
- **30 fps cap** - measured at 29-30 frames/second, 2.7 ms median per frame.
- **The treeline does not move.** The sky and the grass do, the barriers do not.
- **Resize** - debounced relayout: the cover transform, the lap, the cone ring
  and both scene canvases are rebuilt.
- **devicePixelRatio** - the effects canvas renders at up to 2x with smoothing
  off and coordinates snapped to whole CSS pixels, so blocks stay square on
  retina.

`layer.debug = true` overlays the car's footprint quad, its wheel contacts, its
rear axle and the horizon - the quickest way to check the circuit after
changing `drive`.
