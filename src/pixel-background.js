/**
 * Animated pixel-art background: sunset skid pan, a Falcon ute mid-pan, and a
 * canvas of chunky square-pixel effects over the top.
 *
 *   import { mountPixelBackground } from './src/pixel-background.js';
 *   mountPixelBackground();            // appends to <body>
 *   mountPixelBackground(el, {...});   // or into your own element, with overrides
 *
 * Everything worth tweaking lives in CONFIG. Positions are fractions of the
 * background artwork, not of the viewport, so they stay glued to the scene at
 * any window size or aspect ratio.
 */

/* ------------------------------------------------------------------ config */

export const CONFIG = {
  art: {
    /* resolved against this module, so the layer works from any page URL */
    scene: new URL('../assets/background.png', import.meta.url).href,
    car: new URL('../assets/car-sprite.png', import.meta.url).href,
    sceneSize: { w: 1672, h: 941 }, // natural size of background.png
    carSize: { w: 1355, h: 442 },   // natural size of car-sprite.png
    /* One "art pixel" of the background is ~6.5 source px. Effects are drawn
       on this grid so their blocks match the artwork's chunk size. */
    block: 6.5,
    /* Horizontal anchor when the viewport is much narrower than the artwork.
       0.5 is dead centre; lower keeps the sun side of the pan in frame. */
    focusX: 0.27,
  },

  /* Where the ute sits. x/groundY/height are fractions of the scene artwork;
     the wheel anchors are fractions of the car sprite (printed by
     scripts/cutout_car.py). height 0.167 matches the scene's perspective at
     groundY 0.579 - the same size the cones imply for a 1.45 m car there. */
  car: {
    x: 0.335,
    groundY: 0.579,
    height: 0.167,
    /* Row where the pan's vanishing line sits, as a fraction of the artwork.
       Measured off the traffic cones: one 0.75 m cone is 49 px tall with its
       base at y 483 and 97 px tall with its base at y 575. Anything standing
       on the pan scales with (groundY - horizon), so when the car has to move
       to fit a narrow viewport it stays the right size for its new depth. */
    horizon: 0.4134,
    /* Cap the sprite at this share of the viewport width. On a phone the car
       is pushed further up the pan (smaller, further away) rather than
       cropped - which keeps the perspective honest. */
    maxWidth: 0.62,
    minGroundY: 0.487,       // don't push it back past this row
    edgeMargin: 0.03,        // keep this much viewport between car and edge
    rearWheel: { x: 0.814, y: 0.959, w: 0.11, h: 0.20 },
    /* the sprite's own ground line is tilted: the far (rear) wheel touches
       down this much higher than the near (front) one, as a fraction of
       sprite height. Keeps the contact shadow from floating at the back. */
    groundTilt: 0.041,
  },

  /* Contact shadow + wet-pan reflection. Without these the ute hovers. */
  shadow: {
    alpha: 0.82,
    height: 0.078,           // slab thickness, as a fraction of car height
    rise: 0.13,              // how far it reaches up under the body
    under: 0.95,             // darkness of the pan seen through the underbody
    spread: 1.18,
    minUnits: 1.5,
    floor: 0.55,             // darkness between the two contact patches
  },
  reflection: { alpha: 0.8, squash: 0.55, bands: 7, wobble: 0.7, speed: 0.55 },

  /* Idle bob: whole sprite-pixels, so the car's own pixel grid stays aligned. */
  bob: { pixels: 1, periodMs: 2400 },

  /* Water off the rear tyre. Speeds are art-pixels per frame at 30fps. */
  spray: {
    perFrame: 8,
    speed: [0.5, 2.7],      // art-pixels per frame, biased low by `bias`
    bias: 0.72,              // <1 throws more drops far, >1 keeps them near the tyre
    angle: [-74, -22],       // degrees off the +x axis: up and back behind the car
    gravity: 0.2,
    drag: 0.99,
    originX: 0.3,            // spawn this far behind the contact patch (of wheel width)
    spreadX: 0.5,
    spreadY: 0.4,
    sink: 0.1,               // ground drops off this fast as spray travels back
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
    density: 0.5,           // share of rows carrying a dash at any moment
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

  /* Blocky dark spokes cycling over the rear wheel. */
  wheel: { alpha: 0.34, spokes: 3, rpm: 6.5, colour: '#100b16' },

  fps: 30,
};

/* ------------------------------------------------------------------ helpers */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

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

    /* shadow + reflection live *under* the car so they can darken the pan
       showing through the underbody without painting over the sprite */
    this.ground = document.createElement('canvas');
    this.ground.className = 'pxbg__ground';
    this.gctx = this.ground.getContext('2d');

    this.carEl = document.createElement('img');
    this.carEl.className = 'pxbg__car';
    this.carEl.alt = '';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pxbg__fx';
    this.ctx = this.canvas.getContext('2d');

    this.root.append(this.scene, this.ground, this.carEl, this.canvas);
    host.appendChild(this.root);
  }

  /** Load the art, lay out the layers, start the loop. */
  async start() {
    const { art } = this.cfg;
    try {
      [this.sceneImg, this.carImg] = await Promise.all([
        loadImage(art.scene),
        loadImage(art.car),
      ]);
    } catch (err) {
      console.warn(err);
      return this;
    }
    this.scene.src = this.sceneImg.src;
    this.carEl.src = this.carImg.src;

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

  /* --------------------------------------------------- geometry / layout */

  /** Reproduce `object-fit: cover` by hand, so the canvas maps 1:1 to the art. */
  layout() {
    const { art, car } = this.cfg;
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

    Object.assign(this.scene.style, {
      left: `${g.ox}px`,
      top: `${g.oy}px`,
      width: `${g.dw}px`,
      height: `${g.dh}px`,
    });

    /* --- the ute, sized off the scene's perspective.
       height and groundY move together along the vanishing line, so a car
       that has to shrink to fit also moves further up the pan. */
    const aspect = art.carSize.w / art.carSize.h;
    let heightFrac = car.height;
    const widest = (car.maxWidth * vw) / (aspect * g.dh);
    if (heightFrac > widest) {
      heightFrac = Math.max(
        widest,
        (car.minGroundY - car.horizon) * (car.height / (car.groundY - car.horizon))
      );
    }
    const groundFrac =
      car.horizon +
      (heightFrac * (car.groundY - car.horizon)) / car.height;

    const carH = Math.round(heightFrac * g.dh);
    const carW = Math.round(aspect * carH);
    const groundY = Math.round(g.oy + groundFrac * g.dh);

    /* keep it on screen even when the crop would have pushed it off */
    const margin = Math.round(car.edgeMargin * vw);
    let carX = Math.round(g.ox + car.x * g.dw);
    if (carW + margin * 2 <= vw) {
      carX = Math.round(clamp(carX, margin, vw - carW - margin));
    } else {
      carX = Math.round((vw - carW) / 2);
    }

    this.car = {
      x: carX,
      w: carW,
      h: carH,
      groundY,
      top: groundY - carH,
      /* the sprite's own pixel size on screen; the bob moves whole ones */
      pixel: Math.max(1, Math.round((art.block * carH) / art.carSize.h)),
      tilt: Math.round(car.groundTilt * carH),
    };
    this.car.rear = {
      x: carX + car.rearWheel.x * carW,
      y: this.car.top + car.rearWheel.y * carH,
      w: car.rearWheel.w * carW,
      h: car.rearWheel.h * carH,
    };
    /* spray that climbs above the sill passes behind the bodywork */
    this.car.sill = this.car.top + carH * 0.78;

    Object.assign(this.carEl.style, {
      left: `${carX}px`,
      top: `${this.car.top}px`,
      width: `${carW}px`,
      height: `${carH}px`,
    });

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.canvas, this.ground]) {
      c.width = Math.round(vw * dpr);
      c.height = Math.round(vh * dpr);
      const cx = c.getContext('2d');
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.imageSmoothingEnabled = false;
    }

    this.buildGround();
    this.buildGlints();
    this.particles.length = 0;
  }

  /** Snap a screen coordinate to the artwork's pixel grid. */
  snapX(x) {
    const { ox, unit } = this.geo;
    return ox + Math.round((x - ox) / unit) * unit;
  }

  snapY(y) {
    const { oy, unit } = this.geo;
    return oy + Math.round((y - oy) / unit) * unit;
  }

  /* --------------------------------------------- pre-rendered ground work */

  /** Bake the contact shadow and the wet reflection once per layout. */
  buildGround() {
    const { shadow, reflection } = this.cfg;
    const car = this.car;
    const unit = this.geo.unit;

    /* --- contact shadow. The sprite is a 3/4 view, so its ground line is
       tilted: the far (rear) wheel touches down `tilt` px higher than the
       near (front) one. Row 0 of this canvas is the rear contact row and
       each column drops toward the front, so the slab lands on both tyres.
       Shape follows the artwork's own shadows: a hard dark bar, not a blur. */
    const shW = Math.round(car.w * shadow.spread);
    const core = Math.max(
      Math.round(unit * shadow.minUnits),
      Math.round(shadow.height * car.h)
    );
    /* reach up under the floorpan: the gap between bumper and front wheel
       would otherwise show bright pan straight through the car */
    const pad = Math.max(Math.round(unit * 0.5), Math.round(shadow.rise * car.h));
    const sc = document.createElement('canvas');
    sc.width = shW;
    sc.height = core + car.tilt + pad;
    const sx = sc.getContext('2d');
    const shImg = sx.createImageData(sc.width, sc.height);
    const sd = shImg.data;
    const inset = (shW - car.w) / 2;
    for (let px = 0; px < shW; px++) {
      const u = px / shW;
      const uCar = (px - inset) / car.w;          // 0 = nose, 1 = tail
      /* fade out sideways instead of stopping at a hard vertical edge */
      const skirt = clamp(Math.min(u, 1 - u) / 0.1, 0, 1);
      if (skirt <= 0) continue;
      /* darkest right under each contact patch */
      const dist = Math.min(Math.abs(uCar - 0.3), Math.abs(uCar - 0.814));
      const strength = clamp(1 - dist * 3.2, shadow.floor, 1) * (0.4 + 0.6 * skirt);
      const top = Math.round(car.tilt * clamp((0.86 - uCar) / 0.62, 0, 1));
      /* the underbody is only in shadow between the wheels */
      const under = clamp(Math.min(uCar - 0.04, 0.94 - uCar) / 0.1, 0, 1);
      for (let py = 0; py < core + pad; py++) {
        const t = clamp((py - pad) / core, 0, 1);
        let profile;
        if (py < pad) {
          /* under the floorpan: ramp up toward the contact line */
          profile = shadow.under * under * (0.35 + 0.65 * (py / pad));
        } else {
          /* on the pan: one near-solid row, then a quick step down */
          profile = t < 0.35 ? 1 : t < 0.7 ? 0.72 : 0.36;
        }
        const a = shadow.alpha * strength * profile;
        if (a <= 0.02) continue;
        const i = ((py + top) * shW + px) * 4;
        sd[i] = 22;
        sd[i + 1] = 13;
        sd[i + 2] = 28;
        sd[i + 3] = Math.round(255 * a);
      }
    }
    sx.putImageData(shImg, 0, 0);
    this.shadowCanvas = sc;
    this.shadowPad = pad;

    /* --- reflection: the sprite flipped, squashed, darkened, banded.
       Sheared column by column onto the same tilted ground line as the
       shadow, otherwise the far wheel's reflection floats free of the tyre. */
    const rh = Math.max(unit, Math.round(car.h * reflection.squash));
    const rc = document.createElement('canvas');
    rc.width = car.w;
    rc.height = rh + car.tilt;
    const rx = rc.getContext('2d');
    rx.imageSmoothingEnabled = false;
    rx.save();
    rx.translate(0, rc.height);
    rx.scale(1, -1);
    const strip = Math.max(2, Math.round(unit * 0.5));
    const srcPerPx = this.cfg.art.carSize.w / car.w;
    for (let x = 0; x < car.w; x += strip) {
      const w = Math.min(strip, car.w - x);
      const uCar = (x + w / 2) / car.w;
      const drop = car.tilt * clamp((0.86 - uCar) / 0.62, 0, 1);
      rx.drawImage(
        this.carImg,
        x * srcPerPx, 0, w * srcPerPx, this.cfg.art.carSize.h,
        x, car.tilt - drop, w, rh
      );
    }
    rx.restore();

    const img = rx.getImageData(0, 0, rc.width, rc.height);
    const d = img.data;
    const bandH = Math.max(unit, Math.round(rh / reflection.bands));
    for (let y = 0; y < rc.height; y++) {
      const t = y / rc.height;
      const fade = Math.pow(1 - t, 1.1);
      /* every few bands the water breaks the image up */
      const band = Math.floor(y / bandH) % 3 === 2 ? 0.48 : 1;
      const rowA = reflection.alpha * fade * band;
      for (let x = 0; x < rc.width; x++) {
        const i = (y * rc.width + x) * 4;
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
    this.reflCanvas = rc;
    this.reflBandH = bandH;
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
      this.draw(0);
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
    this.update();
    this.draw(this.clock);
  };

  /** Advance the sim without painting - gives the static frame a settled look. */
  warmUp(frames) {
    for (let i = 0; i < frames; i++) {
      this.frame++;
      this.clock += 1 / this.cfg.fps;
      this.update();
    }
  }

  /* ------------------------------------------------------------ simulate */

  update() {
    const cfg = this.cfg.spray;
    const unit = this.geo.unit;
    const rng = this.rng;
    const rear = this.car.rear;
    const originX = rear.x + rear.w * cfg.originX;
    const originY = rear.y;

    let due = cfg.perFrame;
    while (due > 0) {
      if (due < 1 && rng() > due) break;
      due -= 1;
      /* aim each drop up and back; a low bias keeps most near the tyre
         while still throwing a readable tail of fast ones */
      const speed = lerp(cfg.speed[0], cfg.speed[1], Math.pow(rng(), cfg.bias)) * unit;
      const ang = (range(cfg.angle, rng) * Math.PI) / 180;
      const warm = rng() < cfg.warmShare;
      this.particles.push({
        x: originX + (rng() - 0.5) * rear.w * cfg.spreadX,
        y: originY - rng() * unit * cfg.spreadY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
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
        /* the further back a drop flies the more it drifts toward the
           camera, so its landing row sits a little lower */
        const floor = originY + Math.max(0, p.x - originX) * cfg.sink;
        if (p.vy > 0 && p.y >= floor) {
          p.state = 'settled';
          p.y = floor;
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
    this.ctx.clearRect(0, 0, g.vw, g.vh);
    this.gctx.clearRect(0, 0, g.vw, g.vh);

    const bobPx = this.reduced.matches ? 0 : this.bobOffset(time);
    this.carEl.style.transform = `translateY(${bobPx}px)`;

    this.drawGround(time, bobPx);
    if (this.debug) this.drawDebug(bobPx);
    this.drawShimmer(time);
    this.drawGlints(time);
    this.drawWheel(time, bobPx);
    this.drawSpray(bobPx);
  }

  /** Geometry overlay - set layer.debug = true to check the car's footing. */
  drawDebug(bob) {
    const ctx = this.ctx;
    const c = this.car;
    const g = this.geo;
    const line = (y, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(c.x - 60, Math.round(y), c.w + 120, 1);
    };
    line(c.groundY + bob, '#ff00ff');           // near (front) contact row
    line(c.groundY - c.tilt + bob, '#00ffff');  // far (rear) contact row
    line(c.top + bob, '#ffff00');               // sprite top
    ctx.fillStyle = '#00ff44';
    ctx.fillRect(c.rear.x - 3, c.rear.y - 3 + bob, 7, 7);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px monospace';
    ctx.fillText(
      `unit ${g.unit} car ${c.w}x${c.h} ground ${c.groundY} tilt ${c.tilt} pixel ${c.pixel}`,
      c.x, c.top - 8
    );
  }

  bobOffset(time) {
    const { pixels, periodMs } = this.cfg.bob;
    const phase = (time * 1000) / periodMs;
    const wave = Math.sin(phase * Math.PI * 2);
    return Math.round(wave * pixels) * this.car.pixel;
  }

  /** Shadow + reflection, on the layer beneath the car sprite. */
  drawGround(time, bob) {
    const ctx = this.gctx;
    const car = this.car;
    const refl = this.cfg.reflection;
    const { unit } = this.geo;

    ctx.drawImage(
      this.shadowCanvas,
      Math.round(car.x - (this.shadowCanvas.width - car.w) / 2),
      Math.round(car.groundY - car.tilt - this.shadowPad + bob)
    );

    /* blit the reflection band by band with a slow sideways sway */
    const rc = this.reflCanvas;
    const bandH = this.reflBandH;
    const amp = refl.wobble * unit;
    const baseY = car.groundY - car.tilt + bob;
    for (let y = 0; y < rc.height; y += bandH) {
      const h = Math.min(bandH, rc.height - y);
      const k = y / bandH;
      const sway =
        Math.sin(time * refl.speed + k * 0.9) * amp +
        Math.sin(time * refl.speed * 0.43 + k * 2.1) * amp * 0.55;
      ctx.drawImage(
        rc,
        0, y, rc.width, h,
        car.x + Math.round(sway / unit) * unit, baseY + y, rc.width, h
      );
    }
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
      /* the streak widens as it comes toward the viewer, like the baked one */
      const spread = halfW * lerp(0.4, 1.3, t);
      const centre = cx + sway * unit;

      const roll = hash2(r * 31, beat);
      if (roll > s.density) continue;
      const dashes = 1 + ((hash2(r, beat + 7) * 2) | 0);
      for (let d = 0; d < dashes; d++) {
        const jitter = (hash2(r * 17 + d, beat) - 0.5) * 2 * spread;
        const len = Math.round(lerp(s.dash[0], s.dash[1], hash2(r + d * 5, beat + 3)));
        const a = stepAlpha(
          s.alpha * (1 - t * 0.4) * (0.45 + 0.55 * hash2(r * 3 + d, beat + 11)),
          8
        );
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = s.colours[(r + d) % s.colours.length];
        ctx.fillRect(this.snapX(centre + jitter), y, len * unit, unit);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawGlints(time) {
    const cfg = this.cfg.glints;
    const g = this.geo;
    const ctx = this.ctx;
    const unit = g.unit;
    const ms = time * 1000;
    const car = this.car;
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

  /** Blocky dark spokes sweeping the rear wheel - reads as spin, stays hard-edged. */
  drawWheel(time, bob) {
    const cfg = this.cfg.wheel;
    const ctx = this.ctx;
    const unit = this.geo.unit;
    const rear = this.car.rear;
    const cx = rear.x;
    const cy = rear.y - rear.h * 0.5 + bob;
    const rx = rear.w * 0.5;
    const ry = rear.h * 0.5;
    const turn = time * cfg.rpm;

    ctx.globalAlpha = cfg.alpha;
    ctx.fillStyle = cfg.colour;
    /* half the scene's block: the car is drawn at a finer pixel size than
       the artwork, so the spokes match the sprite rather than the pan */
    const step = Math.max(2, Math.round(unit * 0.5));
    for (let y = -ry; y < ry; y += step) {
      for (let x = -rx; x < rx; x += step) {
        const nx = x / rx;
        const ny = y / ry;
        if (nx * nx + ny * ny > 0.92) continue;
        const ang = Math.atan2(ny, nx) / (Math.PI * 2);
        const phase = (ang * cfg.spokes + turn) % 1;
        if (((phase % 1) + 1) % 1 > 0.42) continue;
        ctx.fillRect(Math.round(cx + x), Math.round(cy + y), step, step);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawSpray(bob) {
    const ctx = this.ctx;
    const car = this.car;
    const unit = this.geo.unit;
    const size = Math.max(2, Math.round(unit * 0.6));
    for (const p of this.particles) {
      const a = stepAlpha(
        p.state === 'air' ? 0.95 : 0.55 * (1 - p.settle / p.settleMax)
      );
      if (a <= 0) continue;
      /* a drop that climbs above the sill is behind the body - don't draw it */
      if (p.y < car.sill && p.x > car.x && p.x < car.x + car.w) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.colour;
      const w = (p.big ? 2 : 1) * size;
      const h = p.state === 'settled' ? size : (p.big ? 2 : 1) * size;
      ctx.fillRect(
        Math.round(p.x / size) * size,
        Math.round((p.y + bob) / size) * size,
        p.state === 'settled' ? w + size : w,
        h
      );
    }
    ctx.globalAlpha = 1;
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
  /* await layer.ready if you need the measured geometry (layer.car / layer.geo) */
  layer.ready = layer.start();
  return layer;
}

export default mountPixelBackground;
