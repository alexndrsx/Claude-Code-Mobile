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
src/pixel-background.css   its four layers
scripts/cutout_car.py      removes the studio grey behind a single car sprite
scripts/slice_angles.py    cuts the turntable sheet into per-heading sprites
assets/background.png      the scene, 1672x941
assets/car.png             the first car render as delivered, on flat grey
assets/car-cutout.png      generated: grey removed, source canvas kept
assets/car-sprite.png      generated: the same cutout trimmed to the car
assets/car-angles.png      the turntable sheet: nine headings, tail-on to nose-on
assets/angles/00-08.png    generated: one cut, trimmed sprite per heading
```

## Run it

ES modules need a server - `file://` will not work.

```sh
python3 -m http.server 8000     # then open http://localhost:8000
```

## Cutting the car out

```sh
pip install pillow
python3 scripts/cutout_car.py
```

The source is a lossily-compressed render, so the "flat" grey is actually noisy
and every outline pixel carries a lighter fringe. Three passes deal with that:

1. **flood fill inwards from the border**, so grey *inside* the sprite - the
   alloy rims, the glass, the body panels - is never touched;
2. **peel the halo**: any pixel left on the silhouette that still reads as
   near-grey at roughly backdrop brightness, four rings deep;
3. **despeckle**: drop stray islands, fill pinholes.

Alpha stays binary - every pixel is 0 or 255, so the outline keeps hard edges at
any scale. The script also prints the wheel anchors as fractions of the trimmed
sprite; `CONFIG.car.rearWheel` in the JS uses those numbers, so re-run it if the
sprite ever changes.

## Slicing the turntable sheet

```sh
python3 scripts/slice_angles.py
```

Cells are found by what is on the canvas, not by dividing the image into
thirds, so ragged margins and uneven placement do not matter. Each cell gets
the same grey-removal treatment as the single sprite.

It also measures. End-on cells come out taller than the side-on one, and most
of that is real rather than drift: on a turntable a nose-on car's near end sits
half a car-length closer to the camera, so it genuinely renders larger, which
predicts

```
boost = depth / (depth - (length / 2) * |cos heading|)
```

The script least-squares fits `depth` across the nine cells and reports it,
along with the car's dimensions *as drawn* — the render is stubbier than a real
Falcon (4.05 m long for a 1.45 m roof, against 5.16 x 1.44) and matching the
art is what keeps the shadow under the car. It flags any cell more than 8% off
the fitted curve, and any cell clipped by the canvas edge.

Using the fitted curve rather than the raw per-cell numbers matters: a
generated sheet drifts a few per cent per cell, and feeding that drift straight
to the renderer makes the car pop every time the sprite changes.

## Using the layer

```js
import { mountPixelBackground } from './src/pixel-background.js';

const layer = mountPixelBackground();                 // appended to <body>
const layer = mountPixelBackground(el, { spray: { perFrame: 12 } });
await layer.ready;                                    // geometry is measured
layer.destroy();                                      // unbinds and removes
```

Four stacked layers inside one `position: fixed; z-index: -1; pointer-events: none`
root:

| layer | what it does |
| --- | --- |
| `.pxbg__scene` | `background.png`, sized to cover, `image-rendering: pixelated` |
| `.pxbg__fx` | canvas: shadow, reflection, shimmer, glints, the car, wheels, spray |

The car moved onto the canvas when it started driving: it changes size every
frame, and `drawImage` with smoothing off is both faster and more precise than
resizing an `<img>`. Draw order puts the shadow and reflection on the pan, the
car over them, and the spray over the car.

## Adding car angles

`CONFIG.frames` is the list of available views of the car:

```js
frames: [
  { src: sprite('00.png'), heading: 0   },   // driving away from camera
  { src: sprite('04.png'), heading: 90  },   // nose to the left of screen
  { src: sprite('08.png'), heading: 180 },   // driving at the camera
],
```

Two rules:

- **Headings past 180 are free.** Each frame is mirrored automatically, so a
  sheet only ever needs 0-180. Nine cells become sixteen usable views. Set
  `mirror: false` on a frame to opt out.
- **Spacing does not have to be even.** The renderer picks whichever frame is
  nearest the car's current heading, so measured angles from a generated sheet
  work as well as exact ones.

Sizing is not per-frame. `turntable.depth` replays the sheet's own perspective
continuously off the car's *real* heading rather than off whichever sprite was
picked, so the car never pops when the view changes - measured at 1.1% maximum
frame-to-frame size change across a lap.

## Tuning

Everything lives in the `CONFIG` object at the top of `src/pixel-background.js`.
Coordinates are fractions of the **artwork**, never of the viewport, so they
stay glued to the scene at any window size:

- `drive.*` - the circuit: radius and depth in metres, lap time, direction,
  and `slip`, the angle the nose holds inside the direction of travel
- `scene.horizon` / `camera.*` / `vehicle.*` - the ground plane (below)
- `spray.*` - volume, arc, colours, how long splashes linger
- `shimmer.*` - the streak's column, width, density and sway
- `glints.*` - count, seed, blink period, duty cycle
- `bob.pixels` / `bob.periodMs` - the idle bounce
- `wheel.*` - spoke count, revolutions per second, darkness
- `grass.*` / `clouds.*` - wind speed and how much the blades lean
- `cones` - the boxes lifted out of the scene for depth sorting
- `fps` - the loop cap

### Effects

All of it is drawn as hard-edged squares snapped to the artwork's own pixel
grid (~6.5 source px per art pixel), with alpha quantised to a few steps. No
blur, no glow, no `filter`.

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
  car when the car is coming toward you and in front when it is going away.
  Cones painted into the scene are lifted back out and redrawn over the car
  whenever the car is genuinely further away than they are (`cones`), so it
  stops driving through them.
- **Wind** - the grass is redrawn over itself with a shear, tips leaning and
  roots holding; the clouds are split off the sky with a wide blur and scrolled
  across it. Both layers come out of the artwork at load, so there are no extra
  assets and the colours always match.
- **Wheel spin** - blocky spokes sweeping all four wheels off a phase that is
  continuous in time, so no frame ever repeats the one before it.
- **Car bob** - one whole sprite-pixel up and down on a slow cycle, so the
  sprite's own pixel grid stays aligned.
- **Contact shadow** - the car's 5.16 x 1.86 m footprint projected as a quad
  and rasterised onto the pixel grid, with a harder patch under each wheel.
  Being ground-space, it stays correct as the car turns.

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
its shadow quad, its wheel contacts and the spray origin are all just that
circle's geometry pushed through the same projection. Change `drive.radius`
and everything follows.

`fitLap()` keeps the circuit on screen. It prefers pushing the lap *further up
the pan* - smaller on screen but still a real circuit, the same trick the
perspective plays on the cones - and only tightens the circle once the pan runs
out of room (`drive.fit`). On a portrait phone the scene also slides toward
`art.focusX` so the pan and the sun's reflection stay in frame.

## Behaviour

- **`prefers-reduced-motion: reduce`** - the spray is simulated for 90 frames
  and then a single frame is painted. No `requestAnimationFrame`, no timers;
  pixels are byte-identical over time.
- **Hidden tab** - `visibilitychange` cancels the rAF and the loop stops
  advancing entirely; it resumes on return.
- **30 fps cap** - measured at exactly 30 frames/second under load.
- **Resize** - debounced relayout: the cover transform, the car, both canvases
  and the baked shadow and reflection are all rebuilt.
- **devicePixelRatio** - canvases render at up to 2x with smoothing off and
  coordinates snapped to whole CSS pixels, so blocks stay square on retina.

`layer.debug = true` overlays the projected lap, the car's footprint quad, its
rear axle and a heading readout - the quickest way to check the circuit after
changing `drive`.
