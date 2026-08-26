/**
 * Animated pixel-art background: a sunset skid pan with a Falcon ute sliding
 * a circle on it, over a canvas of chunky square-pixel effects.
 *
 *   import { mountPixelBackground } from './src/pixel-background.js';
 *   mountPixelBackground();            // appends to <body>
 *   mountPixelBackground(el, {...});   // or into your own element, with overrides
 *
 * The ute drives on a real ground plane rather than sitting at a fixed spot:
 * its position, size, shadow and spray all come from projecting metres onto
 * the artwork's own perspective, which was measured off the traffic cones.
 * Everything worth tweaking lives in CONFIG.
 */

/* ------------------------------------------------------------------ config */

/** Car views live in assets/angles/, resolved against this module. */
const sprite = (name) => new URL(`../assets/angles/${name}`, import.meta.url).href;

export const CONFIG = {
  art: {
    /* resolved against this module, so the layer works from any page URL */
    scene: new URL('../assets/background.png', import.meta.url).href,
    sceneSize: { w: 1672, h: 941 }, // natural size of background.png
    /* One "art pixel" of the background is ~6.5 source px. Effects are drawn
       on this grid so their blocks match the artwork's chunk size. */
    block: 6.5,
    /* Horizontal anchor when the viewport is much narrower than the artwork.
       0.5 is dead centre; lower keeps the sun side of the pan in frame. */
    focusX: 0.27,
  },

  /* One entry per available view of the car, `heading` in degrees:
       0 = tail-on (driving directly away from camera)
      90 = side-on, nose to the left of screen
     180 = nose-on (driving straight at the camera)
     Headings past 180 are generated automatically by mirroring, so a sheet
     only ever needs 0..180. Spacing does not have to be even - the renderer
     picks the nearest available heading, so measured angles are fine. */
  frames: [
    { src: sprite('00.png'), heading: 0 },
    { src: sprite('01.png'), heading: 22.5 },
    { src: sprite('02.png'), heading: 45 },
    { src: sprite('03.png'), heading: 67.5 },
    { src: sprite('04.png'), heading: 90 },
    { src: sprite('05.png'), heading: 112.5 },
    { src: sprite('06.png'), heading: 135 },
    { src: sprite('07.png'), heading: 157.5 },
    { src: sprite('08.png'), heading: 180 },
  ],
  frameDefaults: { mirror: true },

  /* Measured off the artwork: a 0.75 m cone is 49 px tall based at y 483 and
     97 px tall based at y 575, which puts the ground plane's vanishing line
     here. Everything else in the projection follows from it. */
  scene: { horizon: 0.4134 },

  /* Metres - measured off the sprite sheet, not off a real Falcon. The render
     is stubbier than the real thing (4.05 m long for a 1.45 m roof, against
     5.16 x 1.44), and matching the art is what keeps the shadow under the
     car. scripts/slice_angles.py prints these. */
  vehicle: { length: 4.05, width: 2.01, height: 1.45, wheelbase: 2.44 },

  /* How far the sprite sheet was shot from, in metres. An end-on car renders
     bigger than a side-on one at the same centre distance, because its near
     end sits half a car-length closer to the camera:

       boost = depth / (depth - (length / 2) * |cos heading|)

     The sheet has that baked into its cells; this replays it continuously off
     the car's real heading rather than off the chosen sprite, so the car does
     not pop each time the view changes. slice_angles.py fits the depth. */
  turntable: { depth: 8.5 },

  /* Camera on the ground plane. height falls out of the calibration: the car's
     roofline lands on the horizon, and on a flat plane the horizon sits at eye
     height - so the camera is at roof height, 1.44 m. focal is in units of the
     scene's drawn height. */
  camera: { height: 1.438, focal: 1.3821, centreX: 0.5 },

  /* The circle the ute is sliding, in metres on that ground plane.
     x is lateral (0 = straight ahead of the camera), d is depth. */
  drive: {
    enabled: true,
    centre: { x: -0.5, d: 16 },
    radius: 5,
    periodMs: 13000,
    direction: -1,     // -1 sweeps left-to-right across the near side
    slip: 24,          // degrees the nose points inside the direction of travel
    phase: 0.62,       // where in the lap it starts (and freezes, if disabled)
    /* The circle is fixed in world metres, so on a narrow viewport it would
       swing off both edges. Shrink it until the lap fits this share of the
       viewport, then slide it sideways to sit centred in what's visible. */
    fit: { span: 1.0, maxDepth: 26, minRadius: 2.5 },
  },

  /* Contact shadow + wet-pan reflection. Without these the ute hovers. */
  shadow: { alpha: 0.5, wheelAlpha: 0.8, grow: 1.12, drop: 0.1 },
  reflection: { alpha: 0.8, squash: 0.55, bands: 7, wobble: 0.7, speed: 0.55 },

  /* Idle bob: whole sprite-pixels, so the car's own pixel grid stays aligned. */
  bob: { pixels: 1, periodMs: 2400 },

  /* Water off the rear axle, thrown back along the car's own travel direction. */
  spray: {
    perFrame: 8,
    speed: [0.5, 2.7],       // art-pixels per frame, biased low by `bias`
    bias: 0.72,              // <1 throws more drops far, >1 keeps them near the tyre
    lift: [0.35, 1.5],       // upward kick, art-pixels per frame
    gravity: 0.2,
    drag: 0.99,
    spread: 0.55,            // lateral scatter, as a share of track width
    back: 0.35,              // spawn this far behind the axle, in car lengths
    warmShare: 0.5,          // fraction tinted like they caught the sunset
    bigShare: 0.16,          // fraction drawn 2 art-pixels wide
    settleFrames: [8, 22],
    warm: ['#f5a552', '#e08839', '#c9702c'],
    cool: ['#d6cde2', '#afa4c1', '#8b8399'],
  },

  /* Wobbling streak on the wet pan directly under the sun. */
  shimmer: {
    x: 0.166,                // sun's column in the artwork
    top: 0.443,
    bottom: 0.742,
    halfWidth: 0.013,
    alpha: 0.3,
    density: 0.5,            // share of rows carrying a dash at any moment
    dash: [1, 3],            // dash length, in art-pixels
    speed: 1.15,
    wobble: 1.6,             // art-pixels of horizontal sway
    colours: ['#ffd489', '#ffb457', '#ff9c48'],
  },

  /* Warm specks blinking at fixed spots on the pan. */
  glints: {
    count: 34,
    seed: 20240824,
    top: 0.452,
    bottom: 0.735,
    left: 0.02,
    right: 0.985,
    period: [900, 3400],
    duty: 0.14,
    alpha: 0.85,
    colours: ['#ffca7a', '#ffe6b3', '#ff9d4d'],
  },

  /* Blocky dark flicker over the driven wheels. */
  wheel: { alpha: 0.36, colour: '#100b16', rate: 14 },

  fps: 30,
};

/* ------------------------------------------------------------------ helpers */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;

/** Deterministic PRNG so the glints land in the same spots every load. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (arr, rng) => arr[(rng() * arr.length) | 0];
const range = ([lo, hi], rng) => lerp(lo, hi, rng());

/** Quantised alpha - keeps translucency from looking like a soft gradient. */
const stepAlpha = (a, steps = 4) => Math.round(clamp(a, 0, 1) * steps) / steps;

/** Stable pseudo-random in [0,1) from two integers - for per-cell flicker. */
function hash2(a, b) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Shortest signed distance between two headings, in degrees. */
function angleDelta(a, b) {
  return ((((a - b) % 360) + 540) % 360) - 180;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`pixel-background: cannot load ${src}`));
    img.src = src;
  });
}

/* -------------------------------------------------------------- the layer */

class PixelBackground {
  constructor(host, config) {
    this.cfg = config;
    this.rng = mulberry32(config.glints.seed);
    this.particles = [];
    this.frame = 0;
    this.clock = 0;
    this.lastTs = 0;
    this.raf = 0;
    this.running = false;

    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    this.root = document.createElement('div');
    this.root.className = 'pxbg';
    this.root.setAttribute('aria-hidden', 'true');

    this.scene = document.createElement('img');
    this.scene.className = 'pxbg__scene';
    this.scene.alt = '';

    /* One canvas for everything that moves. Draw order puts the shadow and
       reflection on the pan, the car over them, the spray over the car. */
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pxbg__fx';
    this.ctx = this.canvas.getContext('2d');

    this.root.append(this.scene, this.canvas);
    host.appendChild(this.root);
  }

  /** Load the art, lay out the layers, start the loop. */
  async start() {
    const { art, frames, frameDefaults } = this.cfg;
    try {
      const [sceneImg, ...carImgs] = await Promise.all([
        loadImage(art.scene),
        ...frames.map((f) => loadImage(f.src)),
      ]);
      this.sceneImg = sceneImg;
      this.frames = this.buildFrames(frames, carImgs, frameDefaults);
    } catch (err) {
      console.warn(err);
      return this;
    }
    this.scene.src = this.sceneImg.src;

    this.onResize = this.debounce(() => this.layout(), 120);
    this.onVisibility = () => (document.hidden ? this.pause() : this.resume());
    this.onMotionChange = () => this.resume();

    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    if (this.reduced.addEventListener) {
      this.reduced.addEventListener('change', this.onMotionChange);
    } else {
      this.reduced.addListener(this.onMotionChange); // Safari < 14
    }

    this.layout();
    this.root.classList.add('is-ready');
    this.resume();
    return this;
  }

  /** Expand the supplied views into a full 360 set by mirroring. */
  buildFrames(specs, imgs, defaults) {
    const out = [];
    specs.forEach((spec, i) => {
      const f = { ...defaults, ...spec, img: imgs[i], flip: false };
      f.heading = ((f.heading % 360) + 360) % 360;
      out.push(f);
      /* the far half of the circle is the near half seen in a mirror */
      const mirrored = (360 - f.heading) % 360;
      if (f.mirror && mirrored !== f.heading) {
        out.push({ ...f, heading: mirrored, flip: true });
      }
    });
    return out.sort((a, b) => a.heading - b.heading);
  }

  destroy() {
    this.pause();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.reduced.removeEventListener) {
      this.reduced.removeEventListener('change', this.onMotionChange);
    } else {
      this.reduced.removeListener(this.onMotionChange);
    }
    this.root.remove();
  }

  debounce(fn, ms) {
    let t = 0;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  }

  /* --------------------------------------------------- geometry / layout */

  /** Reproduce `object-fit: cover` by hand, so the canvas maps 1:1 to the art. */
  layout() {
    const { art } = this.cfg;
    const vw = this.root.clientWidth || window.innerWidth;
    const vh = this.root.clientHeight || window.innerHeight;
    const s = Math.max(vw / art.sceneSize.w, vh / art.sceneSize.h);

    const g = (this.geo = {
      vw,
      vh,
      scale: s,
      dw: Math.ceil(art.sceneSize.w * s),
      dh: Math.ceil(art.sceneSize.h * s),
    });
    /* Centre the artwork normally; slide toward `focusX` only once the
       viewport crops it hard (portrait phones), so the pan stays in frame. */
    const cropped = 1 - vw / g.dw;
    const focus = lerp(0.5, art.focusX, clamp((cropped - 0.15) / 0.5, 0, 1));
    g.ox = Math.round(clamp(vw / 2 - focus * g.dw, vw - g.dw, 0));
    g.oy = Math.round((vh - g.dh) / 2);
    /* one art pixel on screen - the grid every effect snaps to */
    g.unit = Math.max(2, Math.round(art.block * s));
    /* the projection, in screen pixels */
    g.horizon = g.oy + this.cfg.scene.horizon * g.dh;
    g.focal = this.cfg.camera.focal * g.dh;
    g.axis = g.ox + this.cfg.camera.centreX * g.dw;

    Object.assign(this.scene.style, {
      left: `${g.ox}px`,
      top: `${g.oy}px`,
      width: `${g.dw}px`,
      height: `${g.dh}px`,
    });

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(vw * dpr);
    this.canvas.height = Math.round(vh * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    this.fitLap();
    this.buildReflections();
    this.buildGlints();
    this.particles.length = 0;
  }

  /** How wide the lap reads on screen, for a given circuit. */
  lapSpan(radius, depth, centreX) {
    const g = this.geo;
    const half = this.cfg.vehicle.length * 0.5;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      const ppm = g.focal / Math.max(depth + radius * Math.sin(t), 1);
      const x = g.axis + ppm * (centreX + radius * Math.cos(t));
      min = Math.min(min, x - half * ppm);
      max = Math.max(max, x + half * ppm);
    }
    return { min, max, width: max - min };
  }

  /** Fit the whole circuit on screen, then centre it in what's visible. */
  fitLap() {
    const g = this.geo;
    const dr = this.cfg.drive;
    const budget = dr.fit.span * g.vw;
    const tooWide = (r, d) => this.lapSpan(r, d, dr.centre.x).width > budget;

    /* Prefer moving the lap further up the pan: it shrinks on screen but stays
       a real circuit, the same trick the perspective plays on the cones. Only
       tighten the circle itself once the pan runs out of room. */
    let depth = dr.centre.d;
    let radius = dr.radius;
    while (depth < dr.fit.maxDepth && tooWide(radius, depth)) depth *= 1.06;
    while (radius > dr.fit.minRadius && tooWide(radius, depth)) radius *= 0.94;

    /* a world shift moves the near and far sides by different amounts, so
       settle the centring iteratively */
    let centreX = dr.centre.x;
    for (let i = 0; i < 12; i++) {
      const span = this.lapSpan(radius, depth, centreX);
      const drift = (span.min + span.max) / 2 - g.vw / 2;
      if (Math.abs(drift) < 1) break;
      centreX -= drift / (g.focal / depth);
    }
    this.lap = { radius, depth, centreX };
  }

  /** Ground plane (metres) -> screen (pixels). */
  project(xg, d) {
    const g = this.geo;
    const depth = Math.max(d, 0.5); // never cross the camera plane
    const ppm = g.focal / depth;
    return {
      x: g.axis + ppm * xg,
      y: g.horizon + ppm * this.cfg.camera.height,
      ppm,
    };
  }

  snapX(x) {
    const { ox, unit } = this.geo;
    return ox + Math.round((x - ox) / unit) * unit;
  }

  snapY(y) {
    const { oy, unit } = this.geo;
    return oy + Math.round((y - oy) / unit) * unit;
  }

  /* ------------------------------------------------------ the car's state */

  /** Where the ute is, which way it points, and which sprite that needs. */
  carAt(time) {
    const { drive, vehicle } = this.cfg;
    const lap = drive.enabled
      ? (time * 1000) / drive.periodMs + drive.phase
      : drive.phase;
    const t = lap * Math.PI * 2 * drive.direction;

    const xg = this.lap.centreX + this.lap.radius * Math.cos(t);
    const d = this.lap.depth + this.lap.radius * Math.sin(t);

    /* direction of travel is the tangent; the nose points inside it by `slip` */
    const tvx = -Math.sin(t) * drive.direction;
    const tvd = Math.cos(t) * drive.direction;
    const travel = Math.atan2(-tvx, tvd) / RAD;
    const heading = ((travel + drive.slip * drive.direction) % 360 + 360) % 360;

    /* nearest available view - spacing between frames need not be even */
    let frame = this.frames[0];
    let best = Infinity;
    for (const f of this.frames) {
      const dist = Math.abs(angleDelta(f.heading, heading));
      if (dist < best) {
        best = dist;
        frame = f;
      }
    }

    const centre = this.project(xg, d);
    const nose = Math.cos(heading * RAD);      // component along +d
    const side = -Math.sin(heading * RAD);     // component along +x
    /* smooth in `heading`, so it never steps when the sprite does */
    const td = this.cfg.turntable.depth;
    const boost = td / (td - (vehicle.length / 2) * Math.abs(nose));
    const metresTall = vehicle.height * boost;

    /* Ground points around the car, projected and then expanded by the frame's
       boost so they keep pace with a sprite drawn larger than its centre depth
       alone would give. */
    const at = (along, across) => {
      const p = this.project(
        xg + side * along + nose * across,
        d + nose * along - side * across
      );
      return {
        x: centre.x + (p.x - centre.x) * boost,
        y: centre.y + (p.y - centre.y) * boost,
        ppm: p.ppm * boost,
      };
    };

    const hl = vehicle.length / 2;
    const hw = vehicle.width / 2;
    const hb = vehicle.wheelbase / 2;
    const corners = [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]]
      .map(([a, c]) => at(a, c));
    /* front pair first, then the driven rear pair */
    const wheels = [[hb, hw], [hb, -hw], [-hb, hw], [-hb, -hw]]
      .map(([a, c]) => at(a, c));
    const axle = at(-hb, 0);

    const h = Math.round(metresTall * centre.ppm);
    const w = Math.round((frame.img.naturalWidth / frame.img.naturalHeight) * h);
    /* stand the sprite on the nearest corner of its own footprint */
    const groundY = Math.round(Math.max(...corners.map((c) => c.y)));

    return {
      xg, d, heading, travel, frame, corners, wheels, axle, boost,
      ppm: centre.ppm,
      x: Math.round(centre.x - w / 2),
      w, h, groundY,
      top: groundY - h,
    };
  }

  /* --------------------------------------------- pre-rendered ground work */

  /** Bake each sprite's wet reflection once; it gets scaled at draw time. */
  buildReflections() {
    const refl = this.cfg.reflection;
    for (const f of this.frames) {
      const sw = f.img.naturalWidth;
      const sh = Math.max(1, Math.round(f.img.naturalHeight * refl.squash));
      const rc = document.createElement('canvas');
      rc.width = sw;
      rc.height = sh;
      const rx = rc.getContext('2d');
      rx.imageSmoothingEnabled = false;
      rx.save();
      rx.translate(f.flip ? sw : 0, sh);
      rx.scale(f.flip ? -1 : 1, -1);
      rx.drawImage(f.img, 0, 0, sw, sh);
      rx.restore();

      const img = rx.getImageData(0, 0, sw, sh);
      const d = img.data;
      const bandH = Math.max(1, Math.round(sh / refl.bands));
      for (let y = 0; y < sh; y++) {
        const t = y / sh;
        /* every few bands the water breaks the image up */
        const band = Math.floor(y / bandH) % 3 === 2 ? 0.48 : 1;
        const rowA = refl.alpha * Math.pow(1 - t, 1.1) * band;
        for (let x = 0; x < sw; x++) {
          const i = (y * sw + x) * 4;
          if (d[i + 3] < 128) {
            d[i + 3] = 0;
            continue;
          }
          d[i] = (d[i] * 0.5 + 8) | 0;
          d[i + 1] = (d[i + 1] * 0.42 + 4) | 0;
          d[i + 2] = (d[i + 2] * 0.5 + 10) | 0;
          d[i + 3] = Math.round(255 * stepAlpha(rowA));
        }
      }
      rx.putImageData(img, 0, 0);
      f.reflection = rc;
    }
  }

  /** Fixed twinkle spots, seeded so they never move between loads. */
  buildGlints() {
    const g = this.cfg.glints;
    const rng = mulberry32(g.seed);
    this.glints = [];
    for (let i = 0; i < g.count; i++) {
      this.glints.push({
        u: lerp(g.left, g.right, rng()),
        v: lerp(g.top, g.bottom, Math.pow(rng(), 0.75)),
        period: range(g.period, rng),
        phase: rng(),
        colour: pick(g.colours, rng),
        wide: rng() < 0.25,
      });
    }
  }

  /* ----------------------------------------------------------- run loop */

  resume() {
    this.pause();
    if (this.reduced.matches) {
      /* one settled frame, then nothing: no rAF, no timers */
      this.particles.length = 0;
      this.rng = mulberry32(this.cfg.glints.seed);
      this.warmUp(90);
      this.draw(this.clock);
      return;
    }
    this.running = true;
    this.lastTs = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  pause() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  tick = (ts) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const step = 1000 / this.cfg.fps;
    if (this.lastTs && ts - this.lastTs < step - 1) return; // 30fps cap
    this.lastTs = ts;
    this.frame++;
    this.clock += step / 1000;
    this.update(this.clock);
    this.draw(this.clock);
  };

  /** Advance the sim without painting - gives the static frame a settled look. */
  warmUp(frames) {
    for (let i = 0; i < frames; i++) {
      this.frame++;
      this.clock += 1 / this.cfg.fps;
      this.update(this.clock);
    }
  }

  /* ------------------------------------------------------------ simulate */

  update(time) {
    const cfg = this.cfg.spray;
    const unit = this.geo.unit;
    const rng = this.rng;
    const car = this.carAt(time);
    const v = this.cfg.vehicle;

    /* Throw the water back along the car's own travel direction, worked out
       in metres and then projected, so it stays right at any heading. */
    const nose = Math.cos(car.travel * RAD);
    const side = -Math.sin(car.travel * RAD);
    const behind = this.project(
      car.xg - side * v.length * cfg.back,
      car.d - nose * v.length * cfg.back
    );
    const back = Math.atan2(behind.y - car.axle.y, behind.x - car.axle.x);
    const across = back + Math.PI / 2;
    const track = v.width * car.ppm;

    let due = cfg.perFrame;
    while (due > 0) {
      if (due < 1 && rng() > due) break;
      due -= 1;
      const speed = lerp(cfg.speed[0], cfg.speed[1], Math.pow(rng(), cfg.bias)) * unit;
      const scatter = (rng() - 0.5) * track * cfg.spread;
      const warm = rng() < cfg.warmShare;
      this.particles.push({
        x: car.axle.x + Math.cos(across) * scatter,
        y: car.axle.y + Math.sin(across) * scatter * 0.35,
        vx: Math.cos(back) * speed,
        vy: Math.sin(back) * speed - range(cfg.lift, rng) * unit,
        ground: car.axle.y + Math.sin(across) * scatter * 0.35,
        colour: pick(warm ? cfg.warm : cfg.cool, rng),
        big: rng() < cfg.bigShare,
        state: 'air',
        settle: 0,
        settleMax: range(cfg.settleFrames, rng),
      });
    }

    const g = cfg.gravity * unit;
    for (const p of this.particles) {
      if (p.state === 'air') {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= cfg.drag;
        p.vy = p.vy * cfg.drag + g;
        if (p.vy > 0 && p.y >= p.ground) {
          p.state = 'settled';
          p.y = p.ground;
        }
      } else {
        p.settle++;
      }
    }
    this.particles = this.particles.filter(
      (p) => p.state === 'air' || p.settle < p.settleMax
    );
  }

  /* ---------------------------------------------------------------- draw */

  draw(time) {
    const g = this.geo;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, g.vw, g.vh);

    const car = this.carAt(time);
    const bob = this.reduced.matches ? 0 : this.bobOffset(time, car);

    this.drawShadow(car, bob);
    this.drawReflection(car, bob, time);
    this.drawShimmer(time);
    this.drawGlints(time, car);
    /* The spray leaves the rear axle, so when the car is driving toward the
       camera the water is further away than the bodywork and belongs behind
       it; when it is driving away, the water is nearer and belongs in front. */
    const sprayBehind = Math.cos(car.heading * RAD) < 0;
    if (sprayBehind) this.drawSpray(bob);
    this.drawCar(car, bob);
    this.drawWheels(car, bob, time);
    if (!sprayBehind) this.drawSpray(bob);
    if (this.debug) this.drawDebug(car, bob);
  }

  bobOffset(time, car) {
    const { pixels, periodMs } = this.cfg.bob;
    const wave = Math.sin(((time * 1000) / periodMs) * Math.PI * 2);
    /* one whole sprite-pixel, so the car's own grid stays aligned */
    const spritePx = Math.max(1, Math.round((this.cfg.art.block * car.h) / car.frame.img.naturalHeight));
    return Math.round(wave * pixels) * spritePx;
  }

  /** The footprint quad, rasterised onto the pixel grid - hard edges, no blur. */
  drawShadow(car, bob) {
    const cfg = this.cfg.shadow;
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const pts = car.corners.map((c) => ({ x: c.x, y: c.y + bob }));

    /* grow it a little and drop it slightly: wet pan spreads the shade */
    const cx = pts.reduce((s, p) => s + p.x, 0) / 4;
    const cy = pts.reduce((s, p) => s + p.y, 0) / 4;
    const quad = pts.map((p) => ({
      x: cx + (p.x - cx) * cfg.grow,
      y: cy + (p.y - cy) * cfg.grow + car.h * cfg.drop,
    }));

    const inside = (x, y) => {
      let sign = 0;
      for (let i = 0; i < 4; i++) {
        const a = quad[i];
        const b = quad[(i + 1) % 4];
        const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        if (cross === 0) continue;
        const s = cross > 0 ? 1 : -1;
        if (sign === 0) sign = s;
        else if (s !== sign) return false;
      }
      return true;
    };

    const x0 = this.snapX(Math.min(...quad.map((p) => p.x)) - unit);
    const x1 = Math.max(...quad.map((p) => p.x)) + unit;
    const y0 = this.snapY(Math.min(...quad.map((p) => p.y)) - unit);
    const y1 = Math.max(...quad.map((p) => p.y)) + unit;

    ctx.fillStyle = '#160d1c';
    ctx.globalAlpha = stepAlpha(cfg.alpha, 8);
    for (let y = y0; y < y1; y += unit) {
      for (let x = x0; x < x1; x += unit) {
        if (inside(x + unit / 2, y + unit / 2)) ctx.fillRect(x, y, unit, unit);
      }
    }

    /* a harder, darker patch under each wheel - what actually plants the car */
    ctx.globalAlpha = stepAlpha(cfg.wheelAlpha, 8);
    for (const p of car.wheels) {
      const r = Math.max(unit, Math.round(0.35 * p.ppm));
      ctx.fillRect(this.snapX(p.x - r), this.snapY(p.y + bob) - unit, r * 2, unit * 2);
    }
    ctx.globalAlpha = 1;
  }

  drawReflection(car, bob, time) {
    const refl = this.cfg.reflection;
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const rc = car.frame.reflection;
    const h = Math.round(car.h * refl.squash);
    const bandH = Math.max(unit, Math.round(h / refl.bands));
    const srcBand = rc.height / Math.max(1, Math.ceil(h / bandH));
    const amp = refl.wobble * unit;

    let sy = 0;
    for (let y = 0; y < h; y += bandH) {
      const dh = Math.min(bandH, h - y);
      const sh = Math.min(srcBand, rc.height - sy);
      if (sh <= 0) break;
      const k = y / bandH;
      const sway =
        Math.sin(time * refl.speed + k * 0.9) * amp +
        Math.sin(time * refl.speed * 0.43 + k * 2.1) * amp * 0.55;
      ctx.drawImage(
        rc,
        0, sy, rc.width, sh,
        car.x + Math.round(sway / unit) * unit, car.groundY + bob + y, car.w, dh
      );
      sy += sh;
    }
  }

  drawCar(car, bob) {
    const ctx = this.ctx;
    const f = car.frame;
    if (f.flip) {
      ctx.save();
      ctx.translate(car.x + car.w, car.top + bob);
      ctx.scale(-1, 1);
      ctx.drawImage(f.img, 0, 0, car.w, car.h);
      ctx.restore();
    } else {
      ctx.drawImage(f.img, car.x, car.top + bob, car.w, car.h);
    }
  }

  /** A blocky dark flicker at each driven wheel - reads as spin, stays hard. */
  drawWheels(car, bob, time) {
    const cfg = this.cfg.wheel;
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const beat = (time * cfg.rate) | 0;

    ctx.fillStyle = cfg.colour;
    for (const p of car.wheels.slice(2)) {   // the driven pair
      const r = Math.max(unit, Math.round(0.33 * p.ppm));
      for (let y = -r * 2; y < 0; y += unit) {
        for (let x = -r; x < r; x += unit) {
          if (hash2((x / unit) | 0, beat + ((y / unit) | 0) * 7) > 0.45) continue;
          ctx.globalAlpha = stepAlpha(cfg.alpha, 4);
          ctx.fillRect(this.snapX(p.x + x), this.snapY(p.y + bob + y), unit, unit);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /** A wobbling vertical streak of warm pixels over the baked sun reflection.
      Drawn as short broken dashes so it reads as moving water, not a lit bar. */
  drawShimmer(time) {
    const s = this.cfg.shimmer;
    const g = this.geo;
    const ctx = this.ctx;
    const unit = g.unit;
    const top = this.snapY(g.oy + s.top * g.dh);
    const bottom = g.oy + s.bottom * g.dh;
    const cx = g.ox + s.x * g.dw;
    const halfW = s.halfWidth * g.dw;
    const rows = Math.max(1, Math.round((bottom - top) / unit));
    const beat = (time * 5) | 0; // the dash pattern reshuffles a few times a second

    for (let r = 0; r < rows; r++) {
      const t = r / rows;
      const y = top + r * unit;
      const sway =
        Math.sin(t * 7.5 + time * s.speed) * s.wobble +
        Math.sin(t * 2.1 - time * s.speed * 0.6) * s.wobble * 0.7;
      const spread = halfW * lerp(0.4, 1.3, t);
      const centre = cx + sway * unit;

      if (hash2(r * 31, beat) > s.density) continue;
      const dashes = 1 + ((hash2(r, beat + 7) * 2) | 0);
      for (let d = 0; d < dashes; d++) {
        const jitter = (hash2(r * 17 + d, beat) - 0.5) * 2 * spread;
        const len = Math.round(lerp(s.dash[0], s.dash[1], hash2(r + d * 5, beat + 3)));
        const a = stepAlpha(
          s.alpha * (1 - t * 0.4) * (0.45 + 0.55 * hash2(r * 3 + d, beat + 11)), 8
        );
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = s.colours[(r + d) % s.colours.length];
        ctx.fillRect(this.snapX(centre + jitter), y, len * unit, unit);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawGlints(time, car) {
    const cfg = this.cfg.glints;
    const g = this.geo;
    const ctx = this.ctx;
    const unit = g.unit;
    const ms = time * 1000;
    for (const s of this.glints) {
      const phase = ((ms / s.period + s.phase) % 1 + 1) % 1;
      if (phase > cfg.duty) continue;
      /* two hard steps in and out - no fade curve */
      const edge = phase < cfg.duty * 0.25 || phase > cfg.duty * 0.75;
      ctx.globalAlpha = stepAlpha(cfg.alpha * (edge ? 0.5 : 1));
      ctx.fillStyle = s.colour;
      const x = this.snapX(g.ox + s.u * g.dw);
      const y = this.snapY(g.oy + s.v * g.dh);
      /* the pan only - never twinkle on the bodywork */
      if (x > car.x - unit && x < car.x + car.w && y > car.top && y < car.groundY) continue;
      ctx.fillRect(x, y, s.wide ? unit * 2 : unit, unit);
    }
    ctx.globalAlpha = 1;
  }

  drawSpray(bob) {
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const size = Math.max(2, Math.round(unit * 0.6));
    for (const p of this.particles) {
      const a = stepAlpha(
        p.state === 'air' ? 0.95 : 0.55 * (1 - p.settle / p.settleMax)
      );
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.colour;
      const w = (p.big ? 2 : 1) * size;
      ctx.fillRect(
        Math.round(p.x / size) * size,
        Math.round((p.y + bob) / size) * size,
        p.state === 'settled' ? w + size : w,
        p.state === 'settled' ? size : w
      );
    }
    ctx.globalAlpha = 1;
  }

  /** Geometry overlay - set layer.debug = true to check the car's footing. */
  drawDebug(car, bob) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#00ffcc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    car.corners.forEach((c, i) =>
      i ? ctx.lineTo(c.x, c.y + bob) : ctx.moveTo(c.x, c.y + bob));
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(car.axle.x - 3, car.axle.y + bob - 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px monospace';
    ctx.fillText(
      `d ${car.d.toFixed(1)}m  heading ${car.heading.toFixed(0)}deg`
      + `  frame ${car.frame.heading}${car.frame.flip ? 'M' : ''}  ${car.w}x${car.h}`,
      car.x, car.top - 8
    );
    ctx.strokeStyle = 'rgba(0,255,204,.45)';
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      const p = this.project(
        this.lap.centreX + this.lap.radius * Math.cos(t),
        this.lap.depth + this.lap.radius * Math.sin(t)
      );
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------ mount */

function deepMerge(base, extra) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    out[k] =
      v && typeof v === 'object' && !Array.isArray(v)
        ? deepMerge(base[k] || {}, v)
        : v;
  }
  return out;
}

export function mountPixelBackground(host = document.body, overrides = {}) {
  const layer = new PixelBackground(host, deepMerge(CONFIG, overrides));
  /* await layer.ready if you need the measured geometry (layer.geo) */
  layer.ready = layer.start();
  return layer;
}
