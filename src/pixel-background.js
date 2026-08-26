/**
 * Animated pixel-art background: a sunset skid pan with a Falcon ute sliding
 * a circle on it, over a canvas of chunky square-pixel effects.
 *
 *   import { mountPixelBackground } from './src/pixel-background.js';
 *   mountPixelBackground();            // appends to <body>
 *   mountPixelBackground(el, {...});   // or into your own element, with overrides
 *
 * The scene arrives as six separate images rather than one painting, so the
 * clouds and the grass can move without anything having to guess which pixels
 * belong to them. The ute and the cones are rendered from geometry by
 * scripts/render_car.py under this scene's own camera, which is why they scale
 * and foreshorten correctly at every point on the lap instead of being fitted
 * by hand. Everything worth tweaking lives in CONFIG.
 */

/* ------------------------------------------------------------------ config */

const asset = (name) => new URL(`../assets/${name}`, import.meta.url).href;

export const CONFIG = {
  art: {
    /* Bottom to top. `sky` is opaque; the rest arrive keyed to transparency by
       scripts/key_layers.py. The treeline is drawn after the pan on purpose:
       the barriers then cover the pan's top row and close the seam between
       them, which is a draw-order fix rather than an edit to the artwork. */
    layers: {
      sky: asset('layers/sky.webp'),
      clouds: asset('layers/clouds.webp'),
      pan: asset('layers/pan.webp'),
      trees: asset('layers/trees.webp'),
      gravel: asset('layers/gravel.webp'),
      grass: asset('layers/grass.webp'),
    },
    sceneSize: { w: 1672, h: 941 }, // natural size of every layer
    /* How coarse the effects are, in source pixels. The artwork itself is
       dithered a pixel at a time rather than drawn in blocks, so this is a
       deliberate chunk: big enough to read as pixel-art water, small enough
       not to look pasted on. */
    block: 4,
    /* Horizontal anchor when the viewport is much narrower than the artwork.
       0.5 is dead centre; lower keeps the sun side of the pan in frame. */
    focusX: 0.27,
  },

  /* Measured off the artwork: a 0.75 m cone is 49 px tall based at y 483 and
     97 px tall based at y 575, which puts the ground plane's vanishing line
     here. Everything else in the projection follows from it. */
  scene: { horizon: 0.4134 },

  /* Camera on the ground plane. height falls out of the calibration: the car's
     roofline lands on the horizon, and on a flat plane the horizon sits at eye
     height - so the camera is at roof height, 1.44 m. focal is in units of the
     scene's drawn height. The renderer uses exactly these numbers, which is
     what lets a sprite drop onto a point on the pan with no fudge factor. */
  camera: { height: 1.438, focal: 1.3821, centreX: 0.5 },

  /* The turntable, printed by scripts/render_car.py. 32 headings around the
     full circle - no mirroring, so the sun can stay put on one side of the
     car - each with 4 baked wheel phases. Cell 0 is tail-on and headings run
     anticlockwise; the anchor is the pixel the car's ground centre lands on.
     `depth` is how far away it was rendered, which sets the sprite's scale. */
  car: {
    sheet: asset('car-turntable.webp'),
    headings: 32,
    spins: 4,
    cell: { w: 806, h: 274 },
    anchor: { x: 402.511, y: 215.683 },
    depth: 9.0,
    spinHz: 9,          // how fast the baked wheel phases cycle
  },

  /* Metres, straight off the rendered mesh - so the shadow, the spray and the
     wheel positions land exactly where the bodywork is drawn. */
  vehicle: {
    length: 5.0, width: 1.86, height: 1.45,
    wheelbase: 3.1, track: 1.58, wheelRadius: 0.345,
  },

  /* Witch's hats ringing the lap, from the same renderer and camera. They are
     solids of revolution, so one sprite covers every position; only the size
     changes with depth. Each is depth-sorted against the car. */
  cones: {
    sprite: asset('cone.webp'),
    cell: { w: 87, h: 127 },
    anchor: { x: 43.4, y: 114.6 },
    depth: 9.0,
    count: 8,
    ring: 1.15,          // cone circle radius, as a multiple of the lap's
    turn: 0.06,          // rotate the ring so a cone never sits on the axis
  },

  /* The circle the ute is sliding, in metres on that ground plane.
     x is lateral (0 = straight ahead of the camera), d is depth. */
  drive: {
    enabled: true,
    centre: { x: -0.5, d: 12.6 },
    radius: 3.6,
    periodMs: 13000,
    direction: -1,     // -1 sweeps left-to-right across the near side
    slip: 22,          // degrees the nose points inside the direction of travel
    phase: 0.62,       // where in the lap it starts (and freezes, if disabled)
    /* The circle is fixed in world metres, so on a narrow viewport it would
       swing off both edges. Shrink it until the lap fits this share of the
       viewport, then slide it sideways to sit centred in what's visible. */
    fit: { span: 1.0, maxDepth: 24, minRadius: 2.0 },
  },

  /* Contact shadow + wet-pan reflection. Without these the ute hovers.
     The sun sits in front of the camera and only 6 degrees up, so the shadow
     falls back toward the viewer. Geometry would make it 13 m long, which
     would swallow the pan, so `cast` is the metres it actually reaches. */
  shadow: { alpha: 0.55, wheelAlpha: 0.9, grow: 1.06, cast: 2.6, sunAzimuth: -15.9 },
  reflection: { alpha: 1, squash: 0.62, bands: 7, wobble: 0.7, speed: 0.55 },

  /* Idle bob: whole sprite-pixels, so the car's own pixel grid stays aligned. */
  bob: { pixels: 1, periodMs: 2400 },

  /* Water off the rear axle, thrown back along the car's own travel direction. */
  spray: {
    perFrame: 7,
    speed: [0.5, 2.7],       // art-pixels per frame, biased low by `bias`
    bias: 0.72,              // <1 throws more drops far, >1 keeps them near the tyre
    lift: [0.35, 1.5],       // upward kick, art-pixels per frame
    gravity: 0.2,
    drag: 0.99,
    spread: 0.55,            // lateral scatter, as a share of track width
    back: 0.1,               // spawn this far behind the axle, in car lengths
    warmShare: 0.5,          // fraction tinted like they caught the sunset
    bigShare: 0.1,          // fraction drawn 2 art-pixels wide
    settleFrames: [8, 22],
    warm: ['#f5a552', '#e08839', '#c9702c'],
    cool: ['#d6cde2', '#afa4c1', '#8b8399'],
  },

  /* Wobbling streak on the wet pan directly under the sun. */
  shimmer: {
    x: 0.278,                // sun's column in the artwork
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

  /* Wind. Each layer moves on its own: the grass is drawn back over itself
     with a shear so the tips lean and the roots hold, and the clouds scroll
     across the sky under the treeline. Both are whole images now, so neither
     can drag the other along with it. */
  grass: {
    sway: 2.2,           // art-pixels at the blade tips
    speed: 0.55,
    ripple: 0.014,       // how fast the wave travels across the pan
  },
  clouds: {
    top: 76, bottom: 351,  // the band the cloud layer occupies, in art pixels
    drift: 4.4,            // artwork pixels per second
  },

  fps: 30,
};

/* ------------------------------------------------------------------ helpers */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;

/** Deterministic PRNG so the glints land in the same spots every load. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const range = ([lo, hi], rng) => lo + (hi - lo) * rng();
const pick = (list, rng) => list[Math.floor(rng() * list.length) % list.length];

/** Quantise alpha, so fades step like a palette instead of sliding smoothly. */
const stepAlpha = (a, steps = 4) => Math.round(a * steps) / steps;

/** Stable per-cell noise for the shimmer's flicker. */
function hash2(a, b) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Convex hull, anticlockwise in screen coordinates (Andrew's monotone chain).
    Eight points at most, so the sort costs nothing. */
function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (src) => {
    const out = [];
    for (const q of src) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

/** Shortest signed difference between two headings, in degrees. */
function angleDelta(a, b) {
  return ((((a - b) % 360) + 540) % 360) - 180;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`pixel-background: cannot load ${src}`));
    img.src = src;
  });
}

/* -------------------------------------------------------------------- layer */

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

    /* Three stacked layers, all at the artwork's own resolution except the
       last. Splitting the sky off means the clouds can scroll under the
       treeline without the trees ever being redrawn with them. */
    this.skyCanvas = this.makeCanvas('pxbg__sky');
    this.sceneCanvas = this.makeCanvas('pxbg__scene');

    /* One canvas for everything that moves with the car. Draw order puts the
       shadow and reflection on the pan, the car over them, the grass over
       everything - it is the nearest thing in the scene. */
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pxbg__fx';
    this.ctx = this.canvas.getContext('2d');

    this.root.append(this.skyCanvas, this.sceneCanvas, this.canvas);
    host.appendChild(this.root);
  }

  makeCanvas(cls) {
    const { w, h } = this.cfg.art.sceneSize;
    const c = document.createElement('canvas');
    c.className = cls;
    c.width = w;
    c.height = h;
    c.getContext('2d').imageSmoothingEnabled = false;
    return c;
  }

  /** Load the art, lay out the layers, start the loop. */
  async start() {
    const { art, car, cones } = this.cfg;
    const names = Object.keys(art.layers);
    try {
      const loaded = await Promise.all([
        ...names.map((n) => loadImage(art.layers[n])),
        loadImage(car.sheet),
        loadImage(cones.sprite),
      ]);
      this.layers = {};
      names.forEach((n, i) => (this.layers[n] = loaded[i]));
      this.carSheet = loaded[names.length];
      this.coneSprite = loaded[names.length + 1];
    } catch (err) {
      console.warn(err);
      return this;
    }
    this.reflections = new Array(car.headings);
    this.paintScene();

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

  /* ------------------------------------------------------------- the scene */

  /** Everything that never moves, painted once at the artwork's resolution. */
  paintScene() {
    const cx = this.sceneCanvas.getContext('2d');
    cx.clearRect(0, 0, this.sceneCanvas.width, this.sceneCanvas.height);
    cx.drawImage(this.layers.pan, 0, 0);
    cx.drawImage(this.layers.trees, 0, 0);   // barriers close the pan's top edge
    cx.drawImage(this.layers.gravel, 0, 0);
  }

  /** Sky plus the drifting clouds. Only the cloud band is repainted. */
  paintSky(time) {
    const { clouds, art } = this.cfg;
    const cx = this.skyCanvas.getContext('2d');
    const w = art.sceneSize.w;
    const y0 = clouds.top;
    const h = clouds.bottom - clouds.top;
    if (!this.skyPainted) {
      cx.drawImage(this.layers.sky, 0, 0);
      this.skyPainted = true;
    }
    cx.drawImage(this.layers.sky, 0, y0, w, h, 0, y0, w, h);
    const shift = (((time * clouds.drift) % w) + w) % w;
    /* The layer has ~190 clear pixels at each edge, so a second copy one width
       back hands over cleanly instead of cutting a cloud in half at the seam. */
    for (const off of [shift - w, shift]) {
      cx.drawImage(this.layers.clouds, 0, y0, w, h, Math.round(off), y0, w, h);
    }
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
    /* artwork pixels -> screen pixels, for anything drawn from a layer */
    g.art = g.dh / art.sceneSize.h;

    for (const c of [this.skyCanvas, this.sceneCanvas]) {
      Object.assign(c.style, {
        left: `${g.ox}px`,
        top: `${g.oy}px`,
        width: `${g.dw}px`,
        height: `${g.dh}px`,
      });
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(vw * dpr);
    this.canvas.height = Math.round(vh * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    this.fitLap();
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

    const cn = this.cfg.cones;
    this.conePlaces = [];
    for (let i = 0; i < cn.count; i++) {
      const t = ((i / cn.count) + cn.turn) * Math.PI * 2;
      this.conePlaces.push({
        xg: centreX + radius * cn.ring * Math.cos(t),
        d: depth + radius * cn.ring * Math.sin(t),
      });
    }
    this.conePlaces.sort((a, b) => b.d - a.d);   // far ones first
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

  /** Where the ute is, which way it points, and which cell of the sheet that
      needs. The sprite was rendered under this same camera, so its ground
      points can be recomputed in the cell's own frame and mapped straight
      across - no fitting the maths to a drawing. */
  carAt(time) {
    const { drive, vehicle, car, art } = this.cfg;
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

    /* nearest of the 32 rendered views */
    const step = 360 / car.headings;
    const row = ((Math.round(heading / step) % car.headings) + car.headings) % car.headings;
    const cellHeading = row * step;

    const centre = this.project(xg, d);
    /* the whole cell scales by how much nearer or further the car is than the
       depth it was rendered at */
    const k = (this.geo.dh / art.sceneSize.h) * (car.depth / Math.max(d, 0.5));

    /* Ground points, resolved inside the rendered cell and then mapped out.
       Projecting them straight onto the screen would be a percent or two off,
       because the cell bakes the perspective it was rendered with. */
    const f = this.cfg.camera.focal * art.sceneSize.h;
    const h = this.cfg.camera.height;
    const cellY0 = car.anchor.y - (f * h) / car.depth;
    const c = Math.cos(cellHeading * RAD);
    const s = Math.sin(cellHeading * RAD);
    const at = (along, across) => {
      const X = along * s - across * c;
      const Z = along * c + across * s + car.depth;
      return {
        x: centre.x + ((f * X) / Z) * k,
        y: centre.y + (cellY0 + (f * h) / Z - car.anchor.y) * k,
        ppm: (f / Z) * k,
      };
    };

    const hl = vehicle.length / 2;
    const hw = vehicle.width / 2;
    const hb = vehicle.wheelbase / 2;
    const ht = vehicle.track / 2;

    const foot = [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]];
    const corners = foot.map(([a, x]) => at(a, x));
    /* the same footprint slid along the ground away from the sun: the two
       together are what the car's shadow covers */
    const sh = this.cfg.shadow;
    const away = (sh.sunAzimuth + 180) * RAD;
    const gx = Math.sin(away) * sh.cast;
    const gd = Math.cos(away) * sh.cast;
    const cast = foot.map(([a, x]) => at(a + gx * s + gd * c, x - gx * c + gd * s));
    /* front pair first, then the driven rear pair */
    const wheels = [[hb, ht], [hb, -ht], [-hb, ht], [-hb, -ht]].map(([a, x]) => at(a, x));
    const axle = at(-hb, 0);

    const w = Math.round(car.cell.w * k);
    const hgt = Math.round(car.cell.h * k);
    const x = Math.round(centre.x - car.anchor.x * k);
    const top = Math.round(centre.y - car.anchor.y * k);
    const spin = this.reduced.matches
      ? 0
      : Math.floor(time * car.spinHz * car.spins) % car.spins;

    return {
      xg, d, heading, travel, row, spin, corners, cast, wheels, axle,
      ppm: centre.ppm,
      x, top, w, h: hgt,
      groundY: Math.round(centre.y),
      scale: k,
    };
  }

  /* --------------------------------------------- pre-rendered ground work */

  /** Bake a heading's wet reflection the first time it is needed. Wheel spin
      does not survive a squashed, broken-up mirror image, so one phase does
      for all four. */
  reflectionFor(row) {
    if (this.reflections[row]) return this.reflections[row];
    const { car, reflection } = this.cfg;
    const sw = car.cell.w;
    const sh = Math.max(1, Math.round(car.cell.h * reflection.squash));
    const rc = document.createElement('canvas');
    rc.width = sw;
    rc.height = sh;
    const rx = rc.getContext('2d', { willReadFrequently: true });
    rx.imageSmoothingEnabled = false;
    rx.save();
    rx.translate(0, sh);
    rx.scale(1, -1);
    rx.drawImage(this.carSheet, 0, row * car.cell.h, sw, car.cell.h, 0, 0, sw, sh);
    rx.restore();

    const img = rx.getImageData(0, 0, sw, sh);
    const d = img.data;
    const bandH = Math.max(1, Math.round(sh / reflection.bands));
    for (let y = 0; y < sh; y++) {
      const t = y / sh;
      /* every few bands the water breaks the image up */
      const band = Math.floor(y / bandH) % 3 === 2 ? 0.48 : 1;
      const rowA = reflection.alpha * Math.pow(1 - t, 1.1) * band;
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
    this.reflections[row] = rc;
    return rc;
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
    if (this.lastTs && ts - this.lastTs < step - 1) return;
    this.lastTs = ts;
    this.clock += step / 1000;
    this.update(this.clock);
    this.draw(this.clock);
  };

  /** Run the spray forward without drawing, so the static frame has settled
      water on the pan rather than an empty tyre. */
  warmUp(frames) {
    for (let i = 0; i < frames; i++) {
      this.clock += 1 / this.cfg.fps;
      this.update(this.clock);
    }
  }

  update(time) {
    const cfg = this.cfg.spray;
    const car = this.carAt(time);
    const unit = this.geo.unit;
    const rng = this.rng;
    this.frame++;

    /* water leaves the rear axle backwards along the car's own travel */
    const back = -car.travel * RAD;
    const dirX = Math.sin(back);
    const dirY = -Math.cos(back) * 0.22;   // flattened by the ground plane

    for (let i = 0; i < cfg.perFrame; i++) {
      const speed = range(cfg.speed, () => Math.pow(rng(), cfg.bias)) * unit;
      const lift = range(cfg.lift, rng) * unit;
      const spread = (rng() - 0.5) * cfg.spread * this.cfg.vehicle.track * car.ppm;
      const along = cfg.back * this.cfg.vehicle.length * car.ppm;
      this.particles.push({
        x: car.axle.x + dirX * along + spread * Math.cos(back),
        y: car.axle.y + dirY * along + spread * Math.sin(back) * 0.3,
        vx: dirX * speed + (rng() - 0.5) * unit * 0.3,
        vy: dirY * speed - lift,
        warm: rng() < cfg.warmShare,
        big: rng() < cfg.bigShare,
        state: 'air',
        floor: car.axle.y + dirY * along + spread * Math.sin(back) * 0.3,
        settle: 0,
        settleMax: Math.round(range(cfg.settleFrames, rng)),
        colour: null,
      });
    }

    for (const p of this.particles) {
      if (p.state === 'air') {
        p.vy += cfg.gravity * unit * 0.5;
        p.vx *= cfg.drag;
        p.x += p.vx;
        p.y += p.vy;
        if (p.vy > 0 && p.y >= p.floor + Math.abs(p.vx) * 2) {
          p.state = 'settle';
          p.y = p.floor + Math.abs(p.vx) * 2;
        }
      } else {
        p.settle++;
      }
      if (!p.colour) {
        p.colour = pick(p.warm ? cfg.warm : cfg.cool, rng);
      }
    }

    this.particles = this.particles.filter(
      (p) => p.state === 'air' || p.settle < p.settleMax
    );
  }

  /* -------------------------------------------------------------- drawing */

  draw(time) {
    const g = this.geo;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, g.vw, g.vh);

    this.paintSky(this.reduced.matches ? 0 : time);

    const car = this.carAt(time);
    const bob = this.reduced.matches ? 0 : this.bobOffset(time, car);

    this.drawShimmer(time);
    this.drawGlints(time, car);
    this.drawShadow(car, bob);
    this.drawReflection(car, bob, time);
    /* The spray leaves the rear axle, so when the car is driving toward the
       camera the water is further away than the bodywork and belongs behind
       it; when it is driving away, the water is nearer and belongs in front. */
    const sprayBehind = Math.cos(car.heading * RAD) < 0;
    this.drawCones(car.d, Infinity);        // cones the car is in front of
    if (sprayBehind) this.drawSpray(bob);
    this.drawCar(car, bob);
    if (!sprayBehind) this.drawSpray(bob);
    this.drawCones(-Infinity, car.d);       // and the ones it is behind
    this.drawGrass(time);
    if (this.debug) this.drawDebug(car, bob);
  }

  bobOffset(time, car) {
    const { pixels, periodMs } = this.cfg.bob;
    const wave = Math.sin(((time * 1000) / periodMs) * Math.PI * 2);
    /* one whole sprite-pixel, so the car's own grid stays aligned */
    const spritePx = Math.max(1, Math.round(this.cfg.art.block * car.scale));
    return Math.round(wave * pixels) * spritePx;
  }

  /** The shadow's outline, rasterised onto the pixel grid - hard edges, no
      blur. It is the hull of the car's footprint and that footprint slid away
      from the sun, which is the shape a low sun actually throws. */
  drawShadow(car, bob) {
    const cfg = this.cfg.shadow;
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const pts = [...car.corners, ...car.cast].map((c) => ({ x: c.x, y: c.y + bob }));

    /* grow it a little: wet pan spreads the shade past the bodywork */
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const quad = hull(pts.map((p) => ({
      x: cx + (p.x - cx) * cfg.grow,
      y: cy + (p.y - cy) * cfg.grow,
    })));

    const inside = (x, y) => {
      for (let i = 0; i < quad.length; i++) {
        const a = quad[i];
        const b = quad[(i + 1) % quad.length];
        if ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) < 0) return false;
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
      const r = Math.max(unit, Math.round(0.34 * p.ppm));
      ctx.fillRect(this.snapX(p.x - r), this.snapY(p.y + bob) - unit, r * 2, unit * 2);
    }
    ctx.globalAlpha = 1;
  }

  drawReflection(car, bob, time) {
    const refl = this.cfg.reflection;
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const rc = this.reflectionFor(car.row);
    const h = Math.round(car.h * refl.squash);
    const bandH = Math.max(unit, Math.round(h / refl.bands));
    const srcBand = rc.height / Math.max(1, Math.ceil(h / bandH));
    const amp = refl.wobble * unit;
    /* the mirror starts where the car's own footprint ends, not at the top of
       the cell, or it would float clear of the bodywork */
    const foot = car.top + car.h;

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
        car.x + Math.round(sway / unit) * unit, foot + bob + y, car.w, dh
      );
      sy += sh;
    }
  }

  /** One cell of the turntable: heading picks the row, the baked wheel phase
      picks the column. Nothing is mirrored, so the sun stays on one side. */
  drawCar(car, bob) {
    const { cell } = this.cfg.car;
    this.ctx.drawImage(
      this.carSheet,
      car.spin * cell.w, car.row * cell.h, cell.w, cell.h,
      car.x, car.top + bob, car.w, car.h
    );
  }

  /** Cones on the pan, drawn in a depth slice so the car can be laid into the
      middle of the ring: the ones further away go down first, the car next,
      then the ones between it and the camera. */
  drawCones(from, to) {
    const cn = this.cfg.cones;
    const scale = this.geo.art;
    for (const spot of this.conePlaces || []) {
      if (spot.d < from || spot.d >= to) continue;
      const p = this.project(spot.xg, spot.d);
      const k = scale * (cn.depth / Math.max(spot.d, 0.5));
      this.ctx.drawImage(
        this.coneSprite,
        Math.round(p.x - cn.anchor.x * k), Math.round(p.y - cn.anchor.y * k),
        Math.round(cn.cell.w * k), Math.round(cn.cell.h * k)
      );
    }
  }

  /** Redraw the grass over itself, sheared - the blade tips move, the roots
      do not, and the flat copy underneath fills any gap the shear opens. */
  drawGrass(time) {
    const cfg = this.cfg.grass;
    const g = this.geo;
    const img = this.layers.grass;
    const scale = g.art;
    const y0 = 769;                                  // first row with blades
    const src = this.cfg.art.sceneSize.h - y0;
    const top = g.oy + y0 * scale;
    this.ctx.drawImage(
      img, 0, y0, img.naturalWidth, src,
      g.ox, Math.round(top), g.dw, Math.ceil(src * scale)
    );
    if (this.reduced.matches) return;

    const height = src * scale;
    const band = Math.max(g.unit, Math.round(g.unit * 1.5));
    const rows = Math.ceil(height / band);

    for (let i = 0; i < rows; i++) {
      const y = i * band;
      /* tips sway, roots hold */
      const lean = Math.pow(1 - y / height, 1.6);
      const dx = Math.round(
        (Math.sin(time * cfg.speed + i * cfg.ripple * 40)
         + 0.4 * Math.sin(time * cfg.speed * 1.7 - i * cfg.ripple * 90))
        * cfg.sway * lean * g.unit / 2
      ) * 2;
      if (dx === 0) continue;
      const sy = y0 + y / scale;
      const sh = Math.min(band / scale, this.cfg.art.sceneSize.h - sy);
      if (sh <= 0) break;
      this.ctx.drawImage(
        img, 0, sy, img.naturalWidth, sh,
        g.ox + dx, Math.round(top + y), g.dw, Math.ceil(band)
      );
    }
  }

  /** A wobbling vertical streak of warm pixels over the baked sun reflection.
      Drawn as short broken dashes so it reads as moving water, not a lit bar. */
  drawShimmer(time) {
    const cfg = this.cfg.shimmer;
    const g = this.geo;
    const ctx = this.ctx;
    const unit = g.unit;
    const x0 = g.ox + cfg.x * g.dw;
    const top = g.oy + cfg.top * g.dh;
    const bottom = g.oy + cfg.bottom * g.dh;
    const half = cfg.halfWidth * g.dw;

    for (let y = this.snapY(top); y < bottom; y += unit) {
      const t = (y - top) / (bottom - top);
      const sway =
        Math.sin(time * cfg.speed + t * 5.5) * cfg.wobble * unit +
        Math.sin(time * cfg.speed * 0.61 + t * 11) * cfg.wobble * unit * 0.5;
      const centre = this.snapX(x0 + sway);
      const reach = Math.max(unit, half * (0.35 + t * 0.9));
      const row = Math.round(y / unit);

      for (let x = centre - reach; x <= centre + reach; x += unit) {
        const col = Math.round(x / unit);
        const n = hash2(col, row + Math.floor(time * cfg.speed * 9));
        if (n > cfg.density) continue;
        const off = Math.abs(x - centre) / reach;
        const a = cfg.alpha * (1 - off * off) * (0.55 + n * 0.9);
        if (a < 0.05) continue;
        ctx.globalAlpha = stepAlpha(a, 6);
        ctx.fillStyle = cfg.colours[Math.floor(n * cfg.colours.length * 3) % cfg.colours.length];
        const dash = Math.max(1, Math.round(lerp(cfg.dash[0], cfg.dash[1], n)));
        ctx.fillRect(this.snapX(x), y, unit * dash, unit);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Fixed spots on the pan blinking on and off. */
  drawGlints(time, car) {
    const cfg = this.cfg.glints;
    const g = this.geo;
    const ctx = this.ctx;
    const unit = g.unit;

    for (const spot of this.glints) {
      const phase = ((time * 1000) / spot.period + spot.phase) % 1;
      if (phase > cfg.duty) continue;
      const x = this.snapX(g.ox + spot.u * g.dw);
      const y = this.snapY(g.oy + spot.v * g.dh);
      /* a glint under the car would read as a hole in the bodywork */
      if (x > car.x && x < car.x + car.w && y > car.top && y < car.top + car.h) continue;
      const fade = Math.sin((phase / cfg.duty) * Math.PI);
      ctx.globalAlpha = stepAlpha(cfg.alpha * fade, 4);
      ctx.fillStyle = spot.colour;
      ctx.fillRect(x, y, unit * (spot.wide ? 2 : 1), unit);
    }
    ctx.globalAlpha = 1;
  }

  drawSpray(bob) {
    const ctx = this.ctx;
    const unit = this.geo.unit;
    for (const p of this.particles) {
      const size = unit * (p.big ? 2 : 1);
      let a = 1;
      if (p.state === 'settle') a = 1 - p.settle / p.settleMax;
      ctx.globalAlpha = stepAlpha(a, 4);
      ctx.fillStyle = p.colour;
      ctx.fillRect(this.snapX(p.x), this.snapY(p.y + bob), size, size);
    }
    ctx.globalAlpha = 1;
  }

  /** Ground truth for the projection - `window.__pxbg.layer.debug = true`. */
  drawDebug(car, bob) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#00ff9f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    car.corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + bob) : ctx.moveTo(p.x, p.y + bob)));
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#ff2fd0';
    for (const p of car.wheels) ctx.fillRect(p.x - 2, p.y + bob - 2, 4, 4);
    ctx.fillStyle = '#ffe14a';
    ctx.fillRect(car.axle.x - 2, car.axle.y + bob - 2, 4, 4);
    ctx.strokeStyle = '#4ad6ff';
    ctx.strokeRect(car.x, car.top + bob, car.w, car.h);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, this.geo.horizon);
    ctx.lineTo(this.geo.vw, this.geo.horizon);
    ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ mount */

function deepMerge(base, extra) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && typeof base[k] === 'object'
      ? deepMerge(base[k], v)
      : v;
  }
  return out;
}

/**
 * Mount the background layer.
 * @param {HTMLElement} [host=document.body] where to append it
 * @param {object} [overrides] deep-merged onto CONFIG
 * @returns {{layer: PixelBackground, ready: Promise, destroy: function}}
 */
export function mountPixelBackground(host = document.body, overrides = {}) {
  const layer = new PixelBackground(host, deepMerge(CONFIG, overrides));
  return { layer, ready: layer.start(), destroy: () => layer.destroy() };
}

export default mountPixelBackground;
