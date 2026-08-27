# Falcon ute turntable — brief for the art tool

Everything below is written to be pasted into ChatGPT. Section 1 is the brief:
paste it once, at the top of a **new chat**, together with the attachments.
Section 2 is one short line per frame. Section 3 is what to check before you
move on to the next one.

---

## 1. The brief — paste this once

> **Attach with this message:** `car.png` (the existing sprite — this is the
> style and identity anchor) plus any real photos of the car you have.

```
I need a turntable sprite sheet of a Ford Falcon ute, drawn frame by frame, in
exactly the pixel-art style of the attached car.png. The frames will be played
back as an animation on a web page: the ute slides a circle on a wet skid pan
at sunset, and the page swaps between these frames as it turns. So every frame
has to be the SAME car seen from a different angle — not the same car drawn
again.

That last point is the whole job. Previous attempts failed because each frame
was drawn from scratch, so the tray came out a different length each time and
the car appeared to grow and shrink as it turned. Treat this as a single model
on a turntable: the camera never moves, the car never changes, only its
rotation changes.

── THE VEHICLE ──────────────────────────────────────────────────────────────
Australian BA/BF Ford Falcon ute. Single cab, long open tray. Charcoal, almost
black, with the warm rim light of a low sun along its top edges. Two crash
helmets in the cab — one yellow, one white — in the same seats as car.png.
Same wheels as car.png: five-spoke alloys, low-profile tyres, slammed so the
sills sit close to the tyres.

Match car.png exactly for paint, wheels, glass tint, helmets and trim. If a
detail is in car.png, keep it. Do not restyle the car.

── THE ART STYLE ────────────────────────────────────────────────────────────
16-bit console sprite art, the same as car.png:
- Hard 1-pixel outlines in near-black. No anti-aliasing anywhere, no soft
  edges, no blur, no glow.
- Gradients are DITHERED pixel by pixel — scattered single pixels of the next
  shade, not smooth blends and not wide flat bands.
- Rich but disciplined palette: charcoal body, near-black shadow, a warm cream
  highlight along the top of the bonnet, roof, shoulder line and tray rail.
- Crisp specular hits on the glass, the chrome and the alloys.
- Every edge lands on a whole pixel.

── THE CAMERA ───────────────────────────────────────────────────────────────
Fixed for every single frame:
- Eye height is exactly the height of the car's roof. Consequence you can
  check: THE ROOFLINE IS AT THE SAME HEIGHT IN EVERY FRAME. You are looking
  slightly down on the bonnet and the tray, and dead level at the roof.
- Long lens, almost orthographic — like a photo taken from 50 metres away with
  a telephoto. The far end of the car is only very slightly smaller than the
  near end. Do NOT use a wide angle; a wide angle turns the car into a wedge.
- The camera never moves, tilts or zooms between frames.

── THE FRAME ────────────────────────────────────────────────────────────────
- 1536 x 1024, landscape, every frame.
- Background: flat solid magenta #FF00FF, edge to edge. Nothing else — no
  ground, no shadow, no reflection, no scenery, no cones, no gradient, no
  border, no text, no watermark. The magenta gets keyed out in code, so it must
  be one flat colour with no dithering or fringing against the car.
- Car centred left-to-right.
- SCALE IS FIXED ACROSS ALL FRAMES. Anchor it with these two numbers:
    - the roofline sits 417 px down from the top of the frame, every frame;
    - a wheel is 169 px in diameter, every frame.
  The tyres touch the ground at roughly 780 px down.
- Nothing is cropped. The whole car, with clear magenta margin all round.

── THE WHEELS (this is an animation, so they matter) ────────────────────────
- FRONT wheels: turned to about 20 degrees of OPPOSITE LOCK — the car is
  sliding, so the front wheels point out of the turn, not into it. Same
  direction and same angle in every frame. You should be able to see the tread
  band on the outside edge of the near front tyre.
- REAR wheels: spinning fast. Draw them with motion blur in the sprite's own
  language — the five spokes smeared into concentric arcs, the tread ring
  broken into a dashed pattern, a couple of radial streaks. A rear wheel must
  never look like it is standing still.
- Do not change the wheels, their size or their angle between frames.

── WHAT WILL BREAK IT ───────────────────────────────────────────────────────
- Redrawing the car instead of rotating it.
- The tray changing length between frames for any reason except the rotation.
- The ride height, wheel size or roofline changing between frames.
- Adding a shadow, ground, reflection or background.
- Cropping the car, or filling the frame with it at the expense of scale.
- Anti-aliasing the outline against the magenta.
- More than one car in the frame.

── HOW WE WILL WORK ─────────────────────────────────────────────────────────
One frame per image, 13 frames. I will tell you the angle each time. Every
time, I will attach car.png, the 135-degree master frame, and the frame
immediately before this one. Use them: the new frame is the SAME CAR as those,
rotated.

Reply "ready" and I will send the first angle.
```

---

## 2. The frames

Angles are measured from dead astern. **0° = you are looking straight at the
tailgate** (the car is driving away). As the angle increases the car rotates so
its nose swings toward the **left** of frame; at **90°** you see the full
flank with the nose at the left; at **180°** you are looking straight at the
grille (the car is driving at you).

Run them in this order. The first one is a near-copy of `car.png`, which is why
it goes first — it locks the style before anything has to rotate.

| # | Angle | What you should see | Tray side panel | Overall width |
|---|-------|--------------------|-----------------|---------------|
| 1 | **135°** | three-quarter front — this is the angle `car.png` is drawn at | 71% | 96% |
| 2 | 120° | mostly flank, nose opening toward you | 87% | 105% |
| 3 | 105° | nearly side-on, a sliver of the grille | 97% | 106% |
| 4 | **90°** | pure side profile, nose at the left | **100%** | **100%** |
| 5 | 75° | nearly side-on, a sliver of the tailgate | 97% | 106% |
| 6 | 60° | mostly flank, tailgate opening | 87% | 105% |
| 7 | 45° | three-quarter rear, balanced | 71% | 96% |
| 8 | 30° | three-quarter rear, tailgate dominant | 50% | 81% |
| 9 | 15° | mostly the back, flank just starting to open | 26% | 61% |
| 10 | 0° | dead astern, tailgate square-on, both tail lights | 0% | 36% |
| 11 | 150° | three-quarter front, nose dominant | 50% | 81% |
| 12 | 165° | mostly the front, flank just closing | 26% | 61% |
| 13 | 180° | dead ahead, grille square-on, both headlights | 0% | 36% |

**Tray side panel** — the length of the tray's side, from the back of the cab
to the tailgate, measured across the frame, as a percentage of what it is in
the 90° frame. This is the number every previous attempt got wrong.

**Overall width** — bumper-tip to bumper-tip across the frame, as a percentage
of the 90° frame. Note it peaks slightly *above* 100% at 60–120°: a car seen
diagonally is wider on screen than one seen side-on, because you are seeing
its length and its width at once.

### The per-frame message

Send this each time, with `car.png` + the 135° frame + the previous frame
attached:

```
Next frame: NNN degrees. Same car, same camera, same scale, rotated.
Roofline still 417 px down. Wheel still 169 px across. Front wheels still on
the same opposite lock, rear wheels still blurred.
At this angle the tray's side panel reads about XX% as long as it does in the
90-degree frame, and the car is about YY% as wide overall.
Flat #FF00FF background, 1536 x 1024, nothing else in the frame.
```

### If you want it perfect all the way round (optional, later)

The 13 frames above cover half a turn. The other half is made by flipping them
in code, which is free — but flipping also flips the steering, so on the far
side of the lap the front wheels point the wrong way. It is subtle at the size
the car appears on the page. If you want it exact, run these eleven as well and
I will drop them straight in: **195°, 210°, 225°, 240°, 255°, 270°, 285°, 300°,
315°, 330°, 345°** — same rules, same table read backwards.

---

## 3. Check each frame before moving on

Open it and check, in this order. If any of these is wrong, ask for that frame
again rather than carrying the error into the next one — errors compound down
the chain.

1. **Roofline.** Is the top of the roof at the same height as in the previous
   frame? This is the fastest check and it catches scale drift immediately.
2. **Wheel diameter.** Same as the previous frame?
3. **Tray length.** Hold it against the 90° frame. Does it match the table?
   Frames 3 and 5 should read *longer* than frames 2 and 6, not shorter.
4. **Front wheels.** Still turned the same way, same angle?
5. **Rear wheels.** Still blurred, not standing still?
6. **Background.** Still one flat magenta with no pink fringe around the car,
   no shadow, nothing else in the frame?
7. **The car.** Same paint, same wheels, same helmets in the same seats?

## 4. Sending them back

Name them by angle and upload to the repo:

```
assets/turn/135.png  120.png  105.png  090.png  075.png  060.png  045.png
                     030.png  015.png  000.png  150.png  165.png  180.png
```

I will key the magenta, trim and anchor each frame, and wire them into the
layer — the scene, the lap, the spray, the shadow and the cones are already
built and waiting for them.
