# Claude-Code-Mobile

An animated pixel-art background layer for a landing page: a 16-bit sunset skid
pan with a Falcon ute sliding across it, throwing water off the rear wheels.

`index.html` is deliberately empty apart from the layer - page copy comes
later. Anything dropped into `.page` paints above the background with no extra
work, since the layer sits at `z-index: -1`.

```
index.html                 bare page - the layer and an empty content slot
src/pixel-background.js    the background layer (ES module, no dependencies)
src/pixel-background.css   its four layers
scripts/cutout_car.py      removes the studio grey behind the car sprite
assets/background.png      the scene, 1672x941
assets/car.png             the car render as delivered, on flat grey
assets/car-cutout.png      generated: grey removed, source canvas kept
assets/car-sprite.png      generated: the same cutout trimmed to the car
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
| `.pxbg__ground` | canvas: contact shadow and wet reflection, *under* the car |
| `.pxbg__car` | the ute sprite, bobbing via `translateY` |
| `.pxbg__fx` | canvas: spray, shimmer, glints, wheel spin |

The shadow and reflection sit on their own canvas because they have to darken
the pan showing through the underbody without painting over the sprite.

## Tuning

Everything lives in the `CONFIG` object at the top of `src/pixel-background.js`.
Coordinates are fractions of the **artwork**, never of the viewport, so they
stay glued to the scene at any window size:

- `car.x` / `car.groundY` / `car.height` - where the ute sits and how big it is
- `car.horizon`, `car.maxWidth`, `car.minGroundY` - the responsive fit (below)
- `spray.*` - volume, arc, colours, how long splashes linger
- `shimmer.*` - the streak's column, width, density and sway
- `glints.*` - count, seed, blink period, duty cycle
- `bob.pixels` / `bob.periodMs` - the idle bounce
- `wheel.*` - spoke count, speed, darkness
- `fps` - the loop cap

### Effects

All of it is drawn as hard-edged squares snapped to the artwork's own pixel
grid (~6.5 source px per art pixel), with alpha quantised to a few steps. No
blur, no glow, no `filter`.

- **Water spray** - drops leave the rear contact patch up and back, arc under
  gravity and settle into fading splash marks. Roughly half are tinted warm, as
  though catching the sunset; the rest are pale like the pan. A drop that
  climbs above the sill while it is still over the car is dropped, so the spray
  reads as passing behind the bodywork.
- **Sun shimmer** - short broken dashes wobbling down the sun's column, over
  the reflection already baked into the artwork.
- **Puddle glints** - warm specks at fixed spots, hard on and off. The
  positions come from a seeded PRNG, so they never move between loads; glints
  that would land on the car are skipped.
- **Car bob** - one whole sprite-pixel up and down on a slow cycle, so the
  sprite's own pixel grid stays aligned.
- **Wheel spin** - blocky dark spokes sweeping the rear wheel.

### Perspective

The car is sized off the artwork's own vanishing line rather than a guess. A
0.75 m traffic cone in the scene is 49 px tall with its base at y 483 and 97 px
tall with its base at y 575, which puts the horizon at y ~389 (`car.horizon`,
0.4134 of the image). Anything standing on the pan scales with
`groundY - horizon`, so `car.height 0.167` at `car.groundY 0.579` is exactly the
size the cones imply for a 1.45 m car there.

That relationship is what makes the responsive fit honest: when the viewport is
too narrow for the sprite at full size, the car is moved *further up the pan* -
smaller and further away - instead of being cropped or squashed. On a portrait
phone the scene also slides toward `art.focusX` so the pan and the sun's
reflection stay in frame.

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

`layer.debug = true` overlays the contact rows and the rear-wheel anchor, which
is the quickest way to check the car's footing after moving it.
