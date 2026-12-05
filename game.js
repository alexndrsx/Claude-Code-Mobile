'use strict';
// Tandem Hop — a 2-player co-op side-scrolling platformer for the browser.
// Built for a TV + PS5 controllers via the Gamepad API, with keyboard / TV-remote fallback.
(function () {
  // ---------------------------------------------------------------- constants
  const VW = 480, VH = 270, T = 16, ROWS = 17, TAU = Math.PI * 2;
  const GRAV = 0.35, MAXFALL = 6.2, ACC = 0.34, AIR_ACC = 0.26, FRICTION = 0.3, MAXRUN = 2.3;
  const JUMP_V = -6.3, BOOST_V = -7.7, SPRING_V = -9.2, STOMP_V = -4.6, STOMP_HELD_V = -7;
  const COYOTE = 6, JBUF = 7, GATE_TIME = 160, GHOST_TIME = 80, WIPE_TIME = 75, CLEAR_TIME = 110;
  const PC = [
    { main: '#4aa3ff', dark: '#1d5aa6', light: '#bfe2ff', name: 'P1' },
    { main: '#ff7a45', dark: '#a8401a', light: '#ffd0b8', name: 'P2' },
  ];
  const PLATE_COLORS = ['#ffd23f', '#3fd6ff', '#ff5fa2', '#8aff5f'];
  const LEVELS = window.LEVELS;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // ---------------------------------------------------------------- canvas
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const buf = document.createElement('canvas');
  buf.width = VW; buf.height = VH;
  const b = buf.getContext('2d');
  let SW = 0, SH = 0, scale = 1, offX = 0, offY = 0, k = 1;
  function resize() {
    SW = canvas.width = Math.max(1, Math.floor(window.innerWidth));
    SH = canvas.height = Math.max(1, Math.floor(window.innerHeight));
    let s = Math.min(SW / VW, SH / VH);
    if (s >= 2 && Math.floor(s) / s > 0.9) s = Math.floor(s);
    scale = s;
    offX = Math.floor((SW - VW * s) / 2);
    offY = Math.floor((SH - VH * s) / 2);
    k = scale / 4; // UI is laid out on a 1920x1080 grid inside the game area
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- sound
  const Sound = (() => {
    let ac = null, master = null;
    function unlock() {
      try {
        if (!ac) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ac = new AC();
          master = ac.createGain();
          master.gain.value = 0.6;
          master.connect(ac.destination);
        }
        if (ac.state === 'suspended') ac.resume().catch(() => {});
      } catch (e) { /* audio is optional */ }
    }
    function tone(f0, f1, dur, type = 'square', vol = 0.06, delay = 0) {
      if (!ac || ac.state !== 'running') return;
      const t0 = ac.currentTime + delay;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    const arp = (notes, step, type, vol) => notes.forEach((n, i) => tone(n, n, step * 1.6, type, vol, i * step));
    return {
      unlock,
      get on() { return !!ac && ac.state === 'running'; },
      jump: () => tone(330, 640, 0.12, 'square', 0.045),
      boost: () => { tone(300, 900, 0.22, 'square', 0.05); tone(600, 1200, 0.15, 'triangle', 0.04, 0.05); },
      coin: () => { tone(988, 988, 0.06, 'square', 0.035); tone(1319, 1319, 0.12, 'square', 0.035, 0.06); },
      stomp: () => tone(260, 70, 0.14, 'triangle', 0.09),
      hurt: () => tone(500, 90, 0.35, 'sawtooth', 0.05),
      spring: () => tone(180, 900, 0.28, 'triangle', 0.08),
      check: () => arp([523, 659, 784], 0.08, 'square', 0.04),
      goal: () => arp([523, 659, 784, 1047, 784, 1047], 0.1, 'square', 0.045),
      click: () => tone(900, 700, 0.05, 'square', 0.04),
      join: () => arp([440, 660], 0.07, 'square', 0.04),
      select: () => tone(600, 600, 0.05, 'square', 0.03),
      respawn: () => arp([392, 523], 0.07, 'triangle', 0.05),
    };
  })();
  window.addEventListener('pointerdown', () => Sound.unlock());

  // ---------------------------------------------------------------- input
  // Every input source is a "device": pad0..pad3 (gamepads), kbA (arrows/Space/Enter, also the TV remote)
  // and kbB (WASD). Each poll returns held state plus a P-suffixed "just pressed" edge per field.
  const FIELDS = ['left', 'right', 'up', 'down', 'jump', 'confirm', 'start', 'pause', 'back'];
  const NOINPUT = {};
  FIELDS.forEach(f => { NOINPUT[f] = false; NOINPUT[f + 'P'] = false; });

  const Input = (() => {
    const held = new Set(), pressed = new Set();
    const norm = e => (e.keyCode === 461 ? 'Back' : e.code || e.key);
    const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'Back', 'Backspace']);
    window.addEventListener('keydown', e => {
      const c = norm(e);
      if (!held.has(c)) pressed.add(c);
      held.add(c);
      Sound.unlock();
      if (PREVENT.has(c)) e.preventDefault();
    });
    window.addEventListener('keyup', e => held.delete(norm(e)));
    window.addEventListener('blur', () => held.clear());

    function readPad(gp) {
      const B = i => { const x = gp.buttons[i]; return !!x && (x.pressed || x.value > 0.5); };
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const std = gp.mapping === 'standard';
      let l = ax < -0.35, r = ax > 0.35, u = ay < -0.5, d = ay > 0.5;
      if (std) {
        l = l || B(14); r = r || B(15); u = u || B(12); d = d || B(13);
      } else {
        // Non-standard DualSense mappings often report the d-pad as a "hat" axis.
        const h = gp.axes[9];
        if (typeof h === 'number' && h >= -1.05 && h <= 1.05) {
          const n = Math.round((h + 1) * 3.5);
          u = u || n === 7 || n <= 1; r = r || (n >= 1 && n <= 3);
          d = d || (n >= 3 && n <= 5); l = l || (n >= 5 && n <= 7);
        }
      }
      const face = B(0) || B(1) || B(2) || B(3);
      const start = B(9) || B(8);
      return {
        left: l, right: r, up: u, down: d,
        jump: face, // any face button jumps: robust if the TV maps buttons oddly
        confirm: std ? B(0) : face,
        start, pause: start,
        back: std ? B(1) : false,
        pad: true, id: gp.id, mapping: gp.mapping,
      };
    }

    const prev = {};
    function poll() {
      const raw = {};
      let pads = [];
      try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (gp && gp.connected !== false) raw['pad' + gp.index] = readPad(gp);
      }
      const K = c => held.has(c) || pressed.has(c);
      raw.kbA = {
        left: K('ArrowLeft'), right: K('ArrowRight'), up: K('ArrowUp'), down: K('ArrowDown'),
        jump: K('Space') || K('ArrowUp') || K('Enter') || K('NumpadEnter'),
        confirm: K('Enter') || K('NumpadEnter') || K('Space'),
        start: K('Enter') || K('NumpadEnter'),
        pause: K('Escape') || K('KeyP') || K('Back'),
        back: K('Escape') || K('Backspace') || K('Back'),
        kb: true,
      };
      raw.kbB = {
        left: K('KeyA'), right: K('KeyD'), up: K('KeyW'), down: K('KeyS'),
        jump: K('KeyW') || K('KeyF'), confirm: K('KeyF') || K('KeyE'),
        start: false, pause: false, back: false, kb: true,
      };
      const out = {};
      for (const id in raw) {
        const s = raw[id], p = prev[id] || NOINPUT;
        for (const f of FIELDS) s[f + 'P'] = !!s[f] && !p[f];
        out[id] = s;
      }
      for (const id in prev) if (!raw[id]) delete prev[id];
      for (const id in raw) prev[id] = raw[id];
      pressed.clear();
      return out;
    }
    function padsList() {
      let pads = [];
      try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
      const list = [];
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp) continue;
        const btns = [];
        gp.buttons.forEach((x, j) => { if (x && (x.pressed || x.value > 0.5)) btns.push(j); });
        list.push({ index: gp.index, id: gp.id, mapping: gp.mapping || 'non-standard', btns });
      }
      return list;
    }
    return { poll, padsList };
  })();

  function devLabel(dev) {
    if (dev === 'kbA') return 'Keyboard / remote';
    if (dev === 'kbB') return 'Keyboard (WASD)';
    const pad = Input.padsList().find(p => 'pad' + p.index === dev);
    if (!pad) return 'Controller';
    if (/dualsense|0ce6|0df2/i.test(pad.id)) return 'DualSense';
    if (/dualshock|wireless controller|054c/i.test(pad.id)) return 'PlayStation pad';
    if (/xbox|xinput|045e/i.test(pad.id)) return 'Xbox pad';
    return 'Controller';
  }

  // ---------------------------------------------------------------- themes & backdrops
  const THEMES = {
    meadow: {
      kind: 'meadow', skyTop: '#6ec6ff', skyBot: '#d4f0ff', far: '#a3d3c3', far2: '#c3e4d9', near: '#74bf72', nearDark: '#4f9a55',
      dirt: '#9a6440', dirtDark: '#774a2e', top: '#62cc4f', topDark: '#3f9e3a',
      brick: '#d39a62', brickDark: '#8d5a35', brickLight: '#ecbd8c', plank: '#c48a52', plankDark: '#7e5532',
    },
    cave: {
      kind: 'cave', skyTop: '#120f22', skyBot: '#2a2145', far: '#2b2448', far2: '#3a3060', near: '#1d1834', nearDark: '#15112a',
      dirt: '#5a4f86', dirtDark: '#433a69', top: '#9d8ff0', topDark: '#6a5cba',
      brick: '#6a5f9a', brickDark: '#40386a', brickLight: '#8f85c2', plank: '#8c6a4a', plankDark: '#5a4230', dark: true,
    },
    sky: {
      kind: 'sky', skyTop: '#ff7e67', skyBot: '#ffdca3', far: '#ffb08a', far2: '#ffc9a0', near: '#fff1e2', nearDark: '#f4d2c6',
      dirt: '#9b6b8f', dirtDark: '#7a4f70', top: '#8fdc6a', topDark: '#5fae4a',
      brick: '#e0a96d', brickDark: '#a3703f', brickLight: '#f6cd9c', plank: '#c48a52', plankDark: '#7e5532',
    },
  };

  function buildBackdrops(th, seed) {
    const r = rng(seed);
    const W = 960;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = VH; return c; };
    const far = mk(), near = mk();
    const f = far.getContext('2d'), n = near.getContext('2d');
    const waves = parts => x => parts.reduce((s, [kk, a, ph]) => s + Math.sin((TAU * kk * x) / W + ph) * a, 0);
    const fillWave = (g, base, fn, color, fromTop) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, fromTop ? 0 : VH);
      for (let x = 0; x <= W; x += 4) g.lineTo(x, base + fn(x));
      g.lineTo(W, fromTop ? 0 : VH);
      g.closePath();
      g.fill();
    };
    const wrapped = (x, draw) => { draw(x); draw(x - W); draw(x + W); };
    const cloud = (g, x, y, s) => {
      g.beginPath();
      g.arc(x, y, s, 0, TAU); g.arc(x + s * 1.1, y + s * 0.2, s * 0.8, 0, TAU); g.arc(x - s * 1.1, y + s * 0.25, s * 0.7, 0, TAU);
      g.fill();
      g.fillRect(x - s * 1.8, y + s * 0.2, s * 3.6, s * 0.75);
    };
    const P = () => r() * TAU;
    if (th.kind === 'meadow') {
      f.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 7; i++) { const cx = r() * W, cy = 18 + r() * 60, s = 7 + r() * 9; wrapped(cx, x => cloud(f, x, cy, s)); }
      fillWave(f, 150, waves([[2, 24, P()], [5, 10, P()], [11, 4, P()]]), th.far2);
      fillWave(f, 172, waves([[3, 18, P()], [7, 8, P()]]), th.far);
      const hill = waves([[3, 12, P()], [6, 6, P()]]);
      fillWave(n, 210, hill, th.near);
      for (let i = 0; i < 14; i++) {
        const tx = r() * W, sz = 6 + r() * 6;
        wrapped(tx, x => {
          const y = 210 + hill(((x % W) + W) % W);
          n.fillStyle = th.nearDark; n.fillRect(x - 1, y - sz, 3, sz + 2);
          n.beginPath(); n.arc(x, y - sz - sz * 0.5, sz * 0.9, 0, TAU); n.fill();
        });
      }
    } else if (th.kind === 'cave') {
      f.fillStyle = th.far;
      for (let i = 0; i < 26; i++) {
        const x = r() * W, w = 10 + r() * 26, h = 30 + r() * 90, top = r() < 0.5;
        wrapped(x, xx => {
          f.beginPath();
          if (top) { f.moveTo(xx - w / 2, 0); f.lineTo(xx + w / 2, 0); f.lineTo(xx, h); }
          else { f.moveTo(xx - w / 2, VH); f.lineTo(xx + w / 2, VH); f.lineTo(xx, VH - h); }
          f.fill();
        });
      }
      for (let i = 0; i < 40; i++) {
        const x = r() * W, y = 30 + r() * 200, s = 1 + (r() * 2) | 0;
        f.fillStyle = r() < 0.5 ? 'rgba(160,140,255,0.55)' : 'rgba(120,230,255,0.45)';
        f.fillRect(x, y, s, s);
      }
      fillWave(n, 40, waves([[4, 14, P()], [9, 8, P()]]), th.near, true);
      fillWave(n, 236, waves([[3, 12, P()], [8, 6, P()]]), th.near, false);
    } else {
      f.fillStyle = 'rgba(255,240,220,0.5)';
      for (let i = 0; i < 9; i++) { const cx = r() * W, cy = 30 + r() * 90, s = 6 + r() * 8; wrapped(cx, x => cloud(f, x, cy, s)); }
      fillWave(f, 196, waves([[3, 10, P()], [7, 6, P()], [13, 3, P()]]), th.far);
      fillWave(f, 214, waves([[4, 8, P()], [9, 5, P()]]), th.far2);
      n.fillStyle = th.near;
      for (let i = 0; i < 18; i++) { const cx = r() * W, cy = 236 + r() * 30, s = 9 + r() * 10; wrapped(cx, x => cloud(n, x, cy, s)); }
      n.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 5; i++) { const cx = r() * W, cy = 120 + r() * 70, s = 4 + r() * 5; wrapped(cx, x => cloud(n, x, cy, s)); }
    }
    const grad = b.createLinearGradient(0, 0, 0, VH);
    grad.addColorStop(0, th.skyTop);
    grad.addColorStop(1, th.skyBot);
    return { far, near, grad };
  }
  const BACKDROPS = {};
  Object.keys(THEMES).forEach((key, i) => { BACKDROPS[key] = buildBackdrops(THEMES[key], 1234 + i * 77); });

  // ---------------------------------------------------------------- level
  let lv = null;
  const isSolidChar = c => c === '#' || c === '=';

  function loadLevel(idx) {
    const def = LEVELS[idx];
    const th = THEMES[def.theme];
    const cols = def.rows[0].length;
    const grid = def.rows.map(r => r.split(''));
    lv = {
      idx, def, th, bd: BACKDROPS[def.theme], cols, grid,
      coins: [], enemies: [], plates: [], gates: [], gateAt: new Map(), cps: [], springs: [], goal: null,
      spawns: [], cp: null, time: 0, cam: { x: 0, y: 2 }, wipe: 0, clear: 0, particles: [], stat: null,
    };
    const gcells = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < cols; x++) {
        const c = grid[y][x];
        const px = x * T, py = y * T;
        let clear = true;
        switch (c) {
          case 'o': lv.coins.push({ x: px + 8, y: py + 8, taken: false, ph: (x * 7 + y * 13) % 90 }); break;
          case 'E': lv.enemies.push({ type: 'walker', x: px + 1, y: py + 4, w: 14, h: 12, vx: 0, vy: 0, dir: -1, alive: true, active: false, onGround: false, t: 0, dieT: 0 }); break;
          case 'F': lv.enemies.push({ type: 'flyer', bx: px + 1, by: py + 3, x: px + 1, y: py + 3, w: 14, h: 10, dir: -1, alive: true, active: false, t: (x * 37) % 200, dieT: 0 }); break;
          case 'P': lv.plates.push({ x: px, y: py, timer: 0, pressed: false, id: lv.plates.length }); break;
          case 'D': gcells.push({ cx: x, cy: y }); break;
          case 'C': lv.cps.push({ x: px + 8, y: py + T, active: false }); break;
          case 'G': lv.goal = { x: px, y: py + T }; break;
          case 'B': lv.springs.push({ x: px, y: py, anim: 0 }); break;
          case '1': lv.spawns[0] = { x: px + 3, y: py + 2 }; break;
          case '2': lv.spawns[1] = { x: px + 3, y: py + 2 }; break;
          default: clear = false;
        }
        if (clear) grid[y][x] = '.';
      }
    }
    gcells.sort((a, c) => a.cx - c.cx || a.cy - c.cy);
    for (const c of gcells) {
      const col = lv.gates.find(g => g.cx === c.cx && g.bot === c.cy - 1);
      if (col) col.bot = c.cy;
      else lv.gates.push({ cx: c.cx, top: c.cy, bot: c.cy, open: 0, plate: null, color: '#fff' });
    }
    for (const g of lv.gates) {
      let best = null, bd = 1e9;
      for (const p of lv.plates) { const d = Math.abs(p.x / T - g.cx); if (d < bd) { bd = d; best = p; } }
      g.plate = best;
      g.color = best ? PLATE_COLORS[best.id % PLATE_COLORS.length] : '#fff';
      for (let cy = g.top; cy <= g.bot; cy++) lv.gateAt.set(cy * cols + g.cx, g);
    }
    if (!lv.spawns[0]) lv.spawns[0] = { x: 40, y: 190 };
    if (!lv.spawns[1]) lv.spawns[1] = { x: lv.spawns[0].x + 24, y: lv.spawns[0].y };
    renderStatic();
  }

  function tileAt(cx, cy) {
    if (cy < 0 || cy >= ROWS) return '.';
    if (cx < 0 || cx >= lv.cols) return '#';
    return lv.grid[cy][cx];
  }
  function solidAt(cx, cy) {
    const c = tileAt(cx, cy);
    if (c === '#' || c === '=') return true;
    if (cx >= 0 && cx < lv.cols && cy >= 0 && cy < ROWS) {
      const g = lv.gateAt.get(cy * lv.cols + cx);
      if (g && g.open < 0.6) return true;
    }
    return false;
  }

  function collideX(e) {
    e.x += e.vx;
    let hit = false;
    const y0 = Math.floor(e.y / T), y1 = Math.floor((e.y + e.h - 0.01) / T);
    if (e.vx > 0) {
      const cx = Math.floor((e.x + e.w - 0.01) / T);
      for (let cy = y0; cy <= y1; cy++) if (solidAt(cx, cy)) { e.x = cx * T - e.w; hit = true; break; }
    } else if (e.vx < 0) {
      const cx = Math.floor(e.x / T);
      for (let cy = y0; cy <= y1; cy++) if (solidAt(cx, cy)) { e.x = (cx + 1) * T; hit = true; break; }
    }
    if (hit) e.vx = 0;
    return hit;
  }
  function collideY(e, oneWay) {
    const prevBottom = e.y + e.h;
    e.y += e.vy;
    e.onGround = false;
    let landed = null;
    const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - 0.01) / T);
    if (e.vy > 0) {
      const cy = Math.floor((e.y + e.h - 0.01) / T);
      for (let cx = x0; cx <= x1; cx++) {
        const c = tileAt(cx, cy);
        if (solidAt(cx, cy) || (oneWay && c === '-' && prevBottom <= cy * T + 0.01)) {
          e.y = cy * T - e.h; e.vy = 0; e.onGround = true; landed = c; break;
        }
      }
    } else if (e.vy < 0) {
      const cy = Math.floor(e.y / T);
      for (let cx = x0; cx <= x1; cx++) if (solidAt(cx, cy)) { e.y = (cy + 1) * T; e.vy = 0; landed = 'ceil'; break; }
    }
    return landed;
  }
  function touchesSpikes(e) {
    const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - 0.01) / T);
    const y0 = Math.floor(e.y / T), y1 = Math.floor((e.y + e.h - 0.01) / T);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (tileAt(x, y) === '^') {
        const sx = x * T, sy = y * T;
        if (e.x + e.w > sx + 3 && e.x < sx + 13 && e.y + e.h > sy + 8 && e.y < sy + T) return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- static level art
  function renderStatic() {
    const c = document.createElement('canvas');
    c.width = lv.cols * T; c.height = ROWS * T;
    const g = c.getContext('2d');
    const th = lv.th, grid = lv.grid, r = rng(lv.idx * 991 + 7);
    const solid = (x, y) => (y < 0 || y >= ROWS ? false : x < 0 || x >= lv.cols ? true : isSolidChar(grid[y][x]));
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < lv.cols; x++) {
        const t = grid[y][x], px = x * T, py = y * T;
        if (t === '#') {
          const topOpen = y > 0 && !solid(x, y - 1) && grid[y - 1][x] !== '^';
          const spikeAbove = y > 0 && grid[y - 1][x] === '^';
          const botOpen = y < ROWS - 1 && !solid(x, y + 1);
          g.fillStyle = th.dirt; g.fillRect(px, py, T, T);
          g.fillStyle = th.dirtDark;
          for (let i = 0; i < 3; i++) g.fillRect(px + ((r() * 14) | 0), py + ((r() * 14) | 0), 2, 2);
          if (!solid(x - 1, y)) g.fillRect(px, py, 1, T);
          if (!solid(x + 1, y)) g.fillRect(px + T - 1, py, 1, T);
          if (topOpen || spikeAbove) {
            g.fillStyle = th.top; g.fillRect(px, py, T, 4);
            g.fillStyle = th.topDark; g.fillRect(px, py + 4, T, 2);
            if (topOpen) {
              g.fillStyle = th.top;
              for (let i = 0; i < 3; i++) g.fillRect(px + ((r() * 15) | 0), py - 2, 1, 2);
              const roll = r();
              if (th.kind === 'meadow' && roll < 0.12) {
                const fx = px + 3 + ((r() * 9) | 0);
                g.fillStyle = '#3f9e3a'; g.fillRect(fx, py - 5, 1, 5);
                g.fillStyle = r() < 0.5 ? '#ff6b8a' : '#fff07a'; g.fillRect(fx - 1, py - 7, 3, 3);
              } else if (th.kind === 'cave' && roll < 0.1) {
                const fx = px + 3 + ((r() * 8) | 0);
                g.fillStyle = r() < 0.5 ? '#7fe3ff' : '#c39bff';
                g.beginPath(); g.moveTo(fx, py); g.lineTo(fx + 2, py - 8); g.lineTo(fx + 4, py); g.fill();
              } else if (th.kind === 'sky' && roll < 0.08) {
                const fx = px + 3 + ((r() * 9) | 0);
                g.fillStyle = '#5fae4a'; g.fillRect(fx, py - 4, 1, 4); g.fillRect(fx + 2, py - 3, 1, 3);
              }
            }
          }
          if (botOpen) {
            g.fillStyle = th.dirtDark; g.fillRect(px, py + T - 3, T, 3);
            if (y + 1 < ROWS && r() < 0.35) {
              const sx = px + 3 + ((r() * 9) | 0), len = 4 + ((r() * 8) | 0);
              g.beginPath(); g.moveTo(sx, py + T); g.lineTo(sx + 4, py + T); g.lineTo(sx + 2, py + T + len); g.fill();
            }
          }
        } else if (t === '=') {
          g.fillStyle = th.brickDark; g.fillRect(px, py, T, T);
          g.fillStyle = th.brick; g.fillRect(px + 1, py + 1, T - 2, T - 2);
          g.fillStyle = th.brickLight; g.fillRect(px + 1, py + 1, T - 2, 2);
          g.fillStyle = th.brickDark; g.fillRect(px + 1, py + 8, T - 2, 1); g.fillRect(px + 8, py + 1, 1, 7); g.fillRect(px + 4, py + 9, 1, 6);
        } else if (t === '-') {
          g.fillStyle = th.plankDark; g.fillRect(px, py, T, 6);
          g.fillStyle = th.plank; g.fillRect(px, py, T, 4);
          g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(px, py, T, 1);
          g.fillStyle = th.plankDark; g.fillRect(px + 3, py + 6, 2, 3); g.fillRect(px + 11, py + 6, 2, 3);
        } else if (t === '^') {
          for (let i = 0; i < 2; i++) {
            const sx = px + i * 8;
            g.fillStyle = '#8a93a6';
            g.beginPath(); g.moveTo(sx, py + T); g.lineTo(sx + 4, py + 7); g.lineTo(sx + 8, py + T); g.fill();
            g.fillStyle = '#e4e8f0';
            g.beginPath(); g.moveTo(sx + 1, py + T); g.lineTo(sx + 4, py + 7); g.lineTo(sx + 4, py + T); g.fill();
          }
        }
      }
    }
    lv.stat = c;
  }

  // ---------------------------------------------------------------- particles
  function burst(x, y, color, n, speed = 1.6, grav = 0.12, life = 30) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * (0.4 + Math.random() * 0.8);
      lv.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, grav, life, max: life, color, size: Math.random() < 0.5 ? 2 : 1 });
    }
  }
  function dust(x, y) {
    for (let i = 0; i < 5; i++) lv.particles.push({ x: x + (Math.random() - 0.5) * 8, y: y - 1, vx: (Math.random() - 0.5) * 1.2, vy: -Math.random() * 0.6, grav: 0.02, life: 18, max: 18, color: 'rgba(255,255,255,0.8)', size: 2 });
  }
  function updateParticles() {
    const ps = lv.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.life--;
      if (p.life <= 0) ps.splice(i, 1);
    }
    if (ps.length > 400) ps.splice(0, ps.length - 400);
  }

  // ---------------------------------------------------------------- players
  let players = [];
  const slots = [null, null];
  function makePlayer(i, dev) {
    return {
      i, dev, x: 0, y: 0, w: 10, h: 14, vx: 0, vy: 0, prevX: 0, prevY: 0, dx: 0, dy: 0,
      onGround: false, onOneWay: false, coyote: 0, jumpBuf: 0, canCut: false, jumpHeld: false, face: i === 0 ? 1 : -1,
      standingOn: null, ghost: 0, dead: 0, inv: 0, dropT: 0, sq: 0, run: 0,
      coins: 0, stomps: 0, deaths: 0, tot: { coins: 0, stomps: 0, deaths: 0, time: 0 },
      lastSafe: { x: 0, y: 0 },
    };
  }
  const alive = p => !!p && p.ghost === 0 && p.dead === 0;
  const partnerOf = p => players.find(o => o !== p) || null;

  function placePlayer(p, x, y) {
    Object.assign(p, { x, y, vx: 0, vy: 0, prevX: x, prevY: y, dx: 0, dy: 0, ghost: 0, dead: 0, standingOn: null, onGround: false, dropT: 0 });
    p.lastSafe = { x, y };
  }
  function respawnPoints() {
    if (lv.cp) return [{ x: lv.cp.x - 16, y: lv.cp.y - 16 }, { x: lv.cp.x + 4, y: lv.cp.y - 16 }];
    return lv.spawns;
  }
  function respawnAll() {
    const pts = respawnPoints();
    players.forEach((p, i) => { placePlayer(p, pts[i].x, pts[i].y); p.inv = 60; });
    updateCamera(true);
    Sound.respawn();
  }

  function down(p, why) {
    if (!alive(p)) return;
    if (p.inv > 0 && why !== 'pit') return;
    p.deaths++;
    Sound.hurt();
    burst(p.x + p.w / 2, p.y + p.h / 2, PC[p.i].main, 16, 2);
    shake = 6;
    p.vx = 0; p.vy = 0; p.standingOn = null;
    const o = partnerOf(p);
    if (o && alive(o)) {
      p.ghost = GHOST_TIME;
      if (why === 'pit') { p.x = o.x; p.y = o.y - 50; }
    } else {
      p.dead = 1;
      if (o) { o.dead = 1; o.ghost = 0; }
      lv.wipe = WIPE_TIME;
    }
  }

  function updatePlayer(p, inp) {
    p.prevX = p.x; p.prevY = p.y;
    if (p.dead) return;
    if (p.ghost > 0) {
      const o = partnerOf(p);
      p.ghost--;
      if (o && alive(o)) {
        p.x += (o.x - p.x) * 0.08;
        p.y += (o.y - 20 - p.y) * 0.08;
        if (p.ghost === 0) {
          const spot = o.onGround && !o.standingOn ? { x: o.x, y: o.y } : o.lastSafe;
          placePlayer(p, spot.x, spot.y);
          p.inv = 90;
          Sound.respawn();
          burst(p.x + 5, p.y + 7, PC[p.i].light, 12, 1.4);
        }
      }
      p.dx = p.x - p.prevX; p.dy = p.y - p.prevY;
      return;
    }
    if (p.inv > 0) p.inv--;
    p.jumpHeld = inp.jump;

    // ride the partner you are standing on
    const base = p.standingOn;
    if (base && alive(base)) { p.x += base.dx; p.y += base.dy; }

    // horizontal
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir) {
      p.vx += dir * (p.onGround ? ACC : AIR_ACC);
      if (p.onGround && Math.sign(p.vx) !== dir) p.vx += dir * FRICTION * 0.5;
      p.face = dir;
    } else if (p.onGround) {
      p.vx = Math.abs(p.vx) <= FRICTION ? 0 : p.vx - Math.sign(p.vx) * FRICTION;
    } else {
      p.vx *= 0.96;
    }
    p.vx = clamp(p.vx, -MAXRUN, MAXRUN);

    // jumping (with coyote time and a jump buffer so it feels forgiving)
    if (inp.jumpP) p.jumpBuf = JBUF; else if (p.jumpBuf > 0) p.jumpBuf--;
    if (p.onGround) p.coyote = COYOTE; else if (p.coyote > 0) p.coyote--;
    if (p.jumpBuf > 0 && p.coyote > 0) {
      if (inp.down && p.onOneWay && !p.standingOn) {
        p.dropT = 10; p.y += 2;
      } else {
        const boost = !!(p.standingOn && alive(p.standingOn));
        p.vy = boost ? BOOST_V : JUMP_V;
        p.canCut = true;
        if (boost) {
          p.standingOn.sq = 6;
          Sound.boost();
          burst(p.x + p.w / 2, p.y + p.h, '#fff6a0', 10, 1.5);
        } else Sound.jump();
        p.sq = -6;
      }
      p.jumpBuf = 0; p.coyote = 0; p.onGround = false; p.standingOn = null;
    }
    if (p.canCut && !inp.jump && p.vy < 0) { p.vy *= 0.45; p.canCut = false; }
    if (p.vy >= 0) p.canCut = false;
    p.vy = Math.min(p.vy + GRAV, MAXFALL);

    // move & collide
    const wasGround = p.onGround, fallV = p.vy;
    collideX(p);
    clampToCamera(p);
    const prevBottom = p.y + p.h;
    const landed = collideY(p, p.dropT <= 0);
    if (p.dropT > 0) p.dropT--;
    p.onOneWay = landed === '-';
    p.standingOn = null;
    const o = partnerOf(p);
    if (!p.onGround && p.vy >= 0 && o && alive(o) &&
        prevBottom <= o.y + 1 && p.y + p.h >= o.y && p.x + p.w > o.x + 1 && p.x < o.x + o.w - 1) {
      p.y = o.y - p.h; p.vy = 0; p.onGround = true; p.standingOn = o;
    }
    if (p.onGround && !wasGround && fallV > 2.5) { p.sq = 5; dust(p.x + p.w / 2, p.y + p.h); }

    // hazards
    if (p.y > ROWS * T + 24) { down(p, 'pit'); return; }
    if (touchesSpikes(p)) { down(p, 'spikes'); if (!alive(p)) return; }
    if (p.onGround && !p.standingOn) { p.lastSafe.x = p.x; p.lastSafe.y = p.y; }

    // springs
    for (const s of lv.springs) {
      if (p.vy >= 0 && p.x + p.w > s.x + 2 && p.x < s.x + 14 && p.y + p.h > s.y + 9 && p.y + p.h <= s.y + T + 1) {
        p.vy = SPRING_V; p.canCut = false; p.onGround = false; p.standingOn = null;
        s.anim = 14; p.sq = -7;
        Sound.spring();
      }
    }

    p.dx = p.x - p.prevX; p.dy = p.y - p.prevY;
    if (p.onGround && Math.abs(p.vx) > 0.2) p.run += Math.abs(p.vx) * 0.28;
    if (p.sq > 0) p.sq--; else if (p.sq < 0) p.sq++;
  }

  function clampToCamera(p) {
    const o = partnerOf(p);
    if (!o || !alive(o)) return;
    const L = lv.cam.x + 2, R = lv.cam.x + VW - 2 - p.w;
    if (p.x < L) { p.x = L; if (p.vx < 0) p.vx = 0; }
    if (p.x > R) { p.x = R; if (p.vx > 0) p.vx = 0; }
  }

  function updateCamera(snap) {
    const act = players.filter(alive);
    if (!act.length) return;
    const cx = act.reduce((s, p) => s + p.x + p.w / 2, 0) / act.length;
    const tx = clamp(cx - VW / 2, 0, lv.cols * T - VW);
    lv.cam.x = snap ? tx : lv.cam.x + (tx - lv.cam.x) * 0.1;
  }

  // ---------------------------------------------------------------- world objects
  function updatePlates() {
    for (const pl of lv.plates) {
      const was = pl.pressed;
      pl.pressed = players.some(p => alive(p) && p.onGround && Math.abs(p.y + p.h - (pl.y + T)) < 1.5 && p.x + p.w > pl.x + 1 && p.x < pl.x + T - 1);
      if (pl.pressed) {
        if (!was && pl.timer === 0) Sound.click();
        pl.timer = GATE_TIME;
      } else if (pl.timer > 0) {
        // never close a gate on top of someone
        const blocking = pl.timer === 1 && lv.gates.some(g => g.plate === pl && players.some(p => alive(p) &&
          overlap(p, { x: g.cx * T, y: g.top * T, w: T, h: (g.bot - g.top + 1) * T })));
        if (!blocking) pl.timer--;
      }
    }
    for (const g of lv.gates) {
      const target = g.plate && g.plate.timer > 0 ? 1 : 0;
      g.open += clamp(target - g.open, -0.07, 0.07);
    }
  }

  function updateEnemies() {
    for (const e of lv.enemies) {
      if (!e.alive) { if (e.dieT > 0) e.dieT--; continue; }
      if (!e.active) {
        if (e.x < lv.cam.x + VW + 24 && e.x > lv.cam.x - 48) e.active = true;
        else continue;
      }
      e.t++;
      if (e.type === 'walker') {
        e.vx = e.dir * 0.55;
        e.vy = Math.min(e.vy + GRAV, MAXFALL);
        if (collideX(e)) e.dir *= -1;
        collideY(e, true);
        if (e.onGround) {
          const fx = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
          const cx = Math.floor(fx / T), cy = Math.floor((e.y + e.h + 2) / T);
          if (!solidAt(cx, cy) && tileAt(cx, cy) !== '-') e.dir *= -1;
        }
        if (e.y > ROWS * T + 32) e.alive = false;
      } else {
        const nx = e.bx + Math.sin(e.t * 0.025) * 28;
        e.dir = nx > e.x ? 1 : -1;
        e.x = nx;
        e.y = e.by + Math.sin(e.t * 0.09) * 6;
      }
    }
  }

  function interactions() {
    for (const p of players) {
      if (!alive(p)) continue;
      // coins
      for (const c of lv.coins) {
        if (c.taken) continue;
        if (c.x + 5 > p.x && c.x - 5 < p.x + p.w && c.y + 6 > p.y && c.y - 6 < p.y + p.h) {
          c.taken = true; p.coins++;
          Sound.coin();
          burst(c.x, c.y, '#ffe46b', 6, 1.2, 0.05, 20);
        }
      }
      // enemies
      for (const e of lv.enemies) {
        if (!e.alive || !e.active) continue;
        if (!overlap(p, { x: e.x + 1, y: e.y + 1, w: e.w - 2, h: e.h - 1 })) continue;
        if (p.vy > 0 && p.prevY + p.h <= e.y + 7) {
          e.alive = false; e.dieT = 24;
          p.vy = p.jumpHeld ? STOMP_HELD_V : STOMP_V;
          p.canCut = false; p.stomps++; p.sq = -5;
          Sound.stomp();
          burst(e.x + e.w / 2, e.y + e.h / 2, e.type === 'walker' ? '#b48cff' : '#ff7b8c', 10, 1.6);
        } else {
          down(p, 'enemy');
          if (!alive(p)) break;
        }
      }
      if (!alive(p)) continue;
      // checkpoints
      for (const cp of lv.cps) {
        if (cp.active) continue;
        if (Math.abs(p.x + p.w / 2 - cp.x) < 10 && p.y + p.h > cp.y - 40) {
          lv.cps.forEach(c => { c.active = false; });
          cp.active = true; lv.cp = cp;
          Sound.check();
          burst(cp.x + 4, cp.y - 26, '#6dffa0', 14, 1.6);
        }
      }
      // goal
      const gl = lv.goal;
      if (gl && lv.clear === 0 && p.x + p.w > gl.x + 3 && p.x < gl.x + 13 && p.y + p.h > gl.y - 64) {
        lv.clear = CLEAR_TIME;
        Sound.goal();
      }
    }
  }

  // ---------------------------------------------------------------- game flow
  let state = 'title', stateT = 0, levelIdx = 0, fade = 1, shake = 0, pauseSel = 0;

  function setState(s) { state = s; stateT = 0; }

  function startGame() {
    const devs = slots.filter(Boolean).map(s => s.dev);
    players = devs.map((d, i) => makePlayer(i, d));
    levelIdx = 0;
    startLevel(0);
  }
  function startLevel(i) {
    levelIdx = i;
    loadLevel(i);
    players.forEach((p, j) => {
      p.coins = 0; p.stomps = 0; p.deaths = 0; p.inv = 0;
      placePlayer(p, lv.spawns[j].x, lv.spawns[j].y);
    });
    updateCamera(true);
    fade = 1;
    setState('play');
  }
  function finishLevel() {
    players.forEach(p => {
      p.tot.coins += p.coins; p.tot.stomps += p.stomps; p.tot.deaths += p.deaths; p.tot.time += lv.time;
    });
    setState('clear');
  }
  function goTitle() {
    loadLevel(0);
    fade = 1;
    setState('title');
  }

  function menuInput(inputs, onlyDevs) {
    const m = { upP: false, downP: false, confirmP: false, backP: false, pauseP: false, startP: false };
    for (const id in inputs) {
      if (onlyDevs && !onlyDevs.includes(id) && id !== 'kbA') continue;
      const s = inputs[id];
      for (const key in m) if (s[key]) m[key] = true;
    }
    return m;
  }

  function stepTitle(inputs) {
    lv.time++;
    lv.cam.x = (lv.time * 0.35) % (lv.cols * T - VW);
    updateParticles();
    for (const id in inputs) {
      const s = inputs[id];
      const si = slots.findIndex(sl => sl && sl.dev === id);
      if (si < 0) {
        if (s.jumpP || s.confirmP) {
          const free = slots.findIndex(sl => !sl);
          if (free >= 0) { slots[free] = { dev: id }; Sound.join(); }
        }
      } else if (s.startP && stateT > 10) {
        startGame();
        return;
      } else if (s.backP) {
        slots[si] = null;
        Sound.select();
      }
    }
    // keep slots compact so P1 is always filled first
    if (!slots[0] && slots[1]) { slots[0] = slots[1]; slots[1] = null; }
  }

  function stepPlay(inputs) {
    const devs = players.map(p => p.dev);
    const m = menuInput(inputs, devs);
    if (m.pauseP && lv.clear === 0) { pauseSel = 0; setState('pause'); Sound.select(); return; }
    if (lv.clear > 0) {
      lv.clear--;
      if (lv.clear % 12 === 0 && lv.goal) {
        burst(lv.goal.x + 8 + (Math.random() - 0.5) * 120, lv.goal.y - 60 - Math.random() * 60,
          PLATE_COLORS[(Math.random() * 4) | 0], 22, 2.4, 0.05, 45);
      }
      updateParticles();
      if (lv.clear === 0) finishLevel();
      return;
    }
    lv.time++;
    if (lv.wipe > 0) {
      lv.wipe--;
      updateParticles();
      if (lv.wipe === 0) respawnAll();
      return;
    }
    updatePlates();
    for (const p of players) updatePlayer(p, inputs[p.dev] || NOINPUT);
    updateEnemies();
    interactions();
    for (const s of lv.springs) if (s.anim > 0) s.anim--;
    updateCamera(false);
    updateParticles();
  }

  function stepPause(inputs) {
    const m = menuInput(inputs, players.map(p => p.dev));
    if (m.pauseP || m.backP) { setState('play'); return; }
    if (m.upP) { pauseSel = (pauseSel + 2) % 3; Sound.select(); }
    if (m.downP) { pauseSel = (pauseSel + 1) % 3; Sound.select(); }
    if (m.confirmP && stateT > 5) {
      Sound.click();
      if (pauseSel === 0) setState('play');
      else if (pauseSel === 1) startLevel(levelIdx);
      else goTitle();
    }
  }

  function stepClear(inputs) {
    const m = menuInput(inputs, players.map(p => p.dev));
    if (stateT > 45 && (m.confirmP || m.startP)) {
      Sound.click();
      if (levelIdx + 1 < LEVELS.length) startLevel(levelIdx + 1);
      else { fade = 1; setState('win'); }
    }
  }

  function stepWin(inputs) {
    lv.time++;
    if (lv.time % 20 === 0) {
      burst(lv.cam.x + 40 + Math.random() * (VW - 80), 40 + Math.random() * 120, PLATE_COLORS[(Math.random() * 4) | 0], 24, 2.4, 0.04, 50);
    }
    updateParticles();
    const m = menuInput(inputs, players.map(p => p.dev));
    if (stateT > 60 && (m.confirmP || m.startP)) { Sound.click(); goTitle(); }
  }

  function step() {
    const inputs = Input.poll();
    for (const id in inputs) if (inputs[id].pad && (inputs[id].jumpP || inputs[id].startP)) Sound.unlock();
    stateT++;
    if (fade > 0) fade = Math.max(0, fade - 0.04);
    if (shake > 0) shake *= 0.85;
    if (shake < 0.3) shake = 0;
    if (state === 'title') stepTitle(inputs);
    else if (state === 'play') stepPlay(inputs);
    else if (state === 'pause') stepPause(inputs);
    else if (state === 'clear') stepClear(inputs);
    else if (state === 'win') stepWin(inputs);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play' && lv.clear === 0) { pauseSel = 0; setState('pause'); }
  });

  // ---------------------------------------------------------------- drawing: world
  function drawHero(g, cx, by, col, face, sq, run, moving) {
    const sx = 1 + sq * 0.05, sy = 1 - sq * 0.05;
    const w = 12 * sx, h = 12 * sy;
    const x0 = cx - w / 2, y0 = by - 2 - h;
    const f = moving ? Math.sin(run) * 1.5 : 0;
    g.fillStyle = col.dark;
    g.fillRect(cx - 5 + f, by - 2, 4, 2);
    g.fillRect(cx + 1 - f, by - 2, 4, 2);
    // antenna
    const ax = cx - face * 2;
    g.fillRect(ax, y0 - 4, 1, 4);
    g.fillStyle = col.light;
    g.fillRect(ax - 1, y0 - 6, 3, 3);
    // body
    g.fillStyle = col.dark; rr(g, x0 - 1, y0 - 1, w + 2, h + 2, 4); g.fill();
    g.fillStyle = col.main; rr(g, x0, y0, w, h, 3.5); g.fill();
    g.fillStyle = col.light; g.fillRect(x0 + 2, y0 + 2, 2, 2);
    // eyes
    const ex = cx + face * 2, pd = face > 0 ? 1 : 0;
    g.fillStyle = '#fff';
    g.fillRect(ex - 4, y0 + 3, 3, 4); g.fillRect(ex + 1, y0 + 3, 3, 4);
    g.fillStyle = '#16162a';
    g.fillRect(ex - 4 + pd, y0 + 4, 2, 3); g.fillRect(ex + 1 + pd, y0 + 4, 2, 3);
  }

  function drawPlayer(p) {
    if (p.dead) return;
    if (p.inv > 0 && !p.ghost && (p.inv >> 2) % 2 === 0) return;
    const cx = Math.round(p.x + p.w / 2), by = Math.round(p.y + p.h);
    if (p.ghost) {
      b.save();
      b.globalAlpha = 0.55;
      drawHero(b, cx, by, PC[p.i], p.face, 0, 0, false);
      b.globalAlpha = 0.8;
      b.strokeStyle = '#ffffff';
      b.lineWidth = 1;
      b.beginPath(); b.arc(cx, by - 8, 12 + Math.sin(lv.time * 0.2), 0, TAU); b.stroke();
      b.restore();
      return;
    }
    drawHero(b, cx, by, PC[p.i], p.face, p.sq, p.run, p.onGround && Math.abs(p.vx) > 0.2);
  }

  function drawWalker(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    if (!e.alive) {
      if (e.dieT <= 0) return;
      b.fillStyle = '#5a3592'; b.fillRect(x, y + e.h - 4, e.w, 4);
      b.fillStyle = '#8e5bd6'; b.fillRect(x + 1, y + e.h - 4, e.w - 2, 2);
      return;
    }
    const st = Math.sin(e.t * 0.25) * 1.5;
    b.fillStyle = '#4a2a7a';
    b.fillRect(x + 2 + st, y + 10, 4, 2); b.fillRect(x + 8 - st, y + 10, 4, 2);
    b.fillStyle = '#4a2a7a'; rr(b, x - 1, y - 1, 16, 12, 5); b.fill();
    b.fillStyle = '#8e5bd6'; rr(b, x, y, 14, 10, 4.5); b.fill();
    b.fillStyle = '#b68cf0'; b.fillRect(x + 3, y + 2, 2, 1);
    const ex = x + 7 + e.dir * 2;
    b.fillStyle = '#fff'; b.fillRect(ex - 4, y + 3, 3, 3); b.fillRect(ex + 1, y + 3, 3, 3);
    b.fillStyle = '#1a1030';
    const pd = e.dir > 0 ? 1 : 0;
    b.fillRect(ex - 4 + pd, y + 4, 2, 2); b.fillRect(ex + 1 + pd, y + 4, 2, 2);
    b.fillRect(ex - 4, y + 2, 3, 1); b.fillRect(ex + 1, y + 2, 3, 1);
  }

  function drawFlyer(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    if (!e.alive) {
      if (e.dieT <= 0) return;
      b.globalAlpha = e.dieT / 24;
      b.fillStyle = '#e8475b'; b.beginPath(); b.arc(x + 7, y + 5 + (24 - e.dieT), 4, 0, TAU); b.fill();
      b.globalAlpha = 1;
      return;
    }
    const flap = Math.sin(e.t * 0.45) > 0;
    b.fillStyle = '#9e2638';
    if (flap) {
      b.beginPath(); b.moveTo(x + 3, y + 5); b.lineTo(x - 4, y - 2); b.lineTo(x + 1, y + 7); b.fill();
      b.beginPath(); b.moveTo(x + 11, y + 5); b.lineTo(x + 18, y - 2); b.lineTo(x + 13, y + 7); b.fill();
    } else {
      b.beginPath(); b.moveTo(x + 3, y + 5); b.lineTo(x - 4, y + 10); b.lineTo(x + 2, y + 8); b.fill();
      b.beginPath(); b.moveTo(x + 11, y + 5); b.lineTo(x + 18, y + 10); b.lineTo(x + 12, y + 8); b.fill();
    }
    b.fillStyle = '#9e2638'; b.beginPath(); b.arc(x + 7, y + 5, 6, 0, TAU); b.fill();
    b.fillStyle = '#e8475b'; b.beginPath(); b.arc(x + 7, y + 5, 5, 0, TAU); b.fill();
    const ex = x + 7 + e.dir * 1.5;
    b.fillStyle = '#fff'; b.fillRect(ex - 3, y + 3, 2, 3); b.fillRect(ex + 1, y + 3, 2, 3);
    b.fillStyle = '#2a0a12'; b.fillRect(ex - 3 + (e.dir > 0 ? 1 : 0), y + 4, 1, 2); b.fillRect(ex + 1 + (e.dir > 0 ? 1 : 0), y + 4, 1, 2);
  }

  function drawObjects() {
    const t = lv.time;
    const camL = lv.cam.x - 32, camR = lv.cam.x + VW + 32;
    // gates
    for (const g of lv.gates) {
      const x = g.cx * T;
      if (x < camL || x > camR) continue;
      const top = g.top * T, H = (g.bot - g.top + 1) * T;
      const vis = Math.round(H * (1 - g.open));
      const blink = g.plate && g.plate.timer > 0 && g.plate.timer < 50 && !g.plate.pressed && (t >> 3) % 2 === 0;
      b.fillStyle = 'rgba(0,0,0,0.25)'; b.fillRect(x, top, T, H);
      if (vis > 0) {
        b.fillStyle = '#3b3f4f'; b.fillRect(x + 1, top, T - 2, vis);
        b.fillStyle = blink ? '#ffffff' : g.color;
        for (let i = 0; i < 3; i++) b.fillRect(x + 3 + i * 4, top, 2, vis);
        b.fillRect(x + 1, top + vis - 3, T - 2, 3);
      }
    }
    // plates
    for (const pl of lv.plates) {
      if (pl.x < camL || pl.x > camR) continue;
      const col = PLATE_COLORS[pl.id % PLATE_COLORS.length];
      b.fillStyle = '#3b3f4f'; b.fillRect(pl.x + 1, pl.y + T - 3, T - 2, 3);
      b.fillStyle = col;
      const hgt = pl.pressed ? 1 : 3;
      b.fillRect(pl.x + 3, pl.y + T - 3 - hgt, T - 6, hgt);
      if (pl.timer > 0 && !pl.pressed) {
        const w = Math.round((T - 4) * (pl.timer / GATE_TIME));
        b.fillStyle = '#ffffff'; b.fillRect(pl.x + 2, pl.y + T - 10, w, 1);
      }
    }
    // springs
    for (const s of lv.springs) {
      if (s.x < camL || s.x > camR) continue;
      const comp = s.anim > 8 ? 0 : s.anim > 0 ? 4 : 2;
      const by = s.y + T;
      b.fillStyle = '#555b6e'; b.fillRect(s.x + 2, by - 2, 12, 2);
      b.fillStyle = '#c9ced9';
      const ch = 4 + comp;
      for (let i = 0; i < ch; i += 2) b.fillRect(s.x + 4 + (i % 4 === 0 ? 0 : 2), by - 2 - i - 1, 6, 1);
      b.fillStyle = '#ff4d6d'; b.fillRect(s.x + 1, by - 4 - ch, 14, 3);
      b.fillStyle = '#ffffff'; b.fillRect(s.x + 3, by - 4 - ch, 3, 1); b.fillRect(s.x + 10, by - 4 - ch, 3, 1);
    }
    // checkpoints
    for (const cp of lv.cps) {
      if (cp.x < camL || cp.x > camR) continue;
      b.fillStyle = '#d7dbe6'; b.fillRect(cp.x - 1, cp.y - 30, 2, 30);
      b.fillStyle = '#8a93a6'; b.fillRect(cp.x - 3, cp.y - 2, 6, 2);
      const wv = cp.active ? Math.round(Math.sin(t * 0.15) * 1.5) : 0;
      b.fillStyle = cp.active ? '#4ade80' : '#9aa3b5';
      b.beginPath(); b.moveTo(cp.x + 1, cp.y - 30); b.lineTo(cp.x + 13, cp.y - 26 + wv); b.lineTo(cp.x + 1, cp.y - 21); b.fill();
    }
    // goal
    if (lv.goal && lv.goal.x > camL - 32 && lv.goal.x < camR) {
      const gx = lv.goal.x + 7, gy = lv.goal.y;
      b.fillStyle = '#f2f2f2'; b.fillRect(gx, gy - 60, 2, 60);
      b.fillStyle = '#8a93a6'; b.fillRect(gx - 4, gy - 3, 10, 3);
      b.fillStyle = '#ffd23f'; b.beginPath(); b.arc(gx + 1, gy - 62, 3, 0, TAU); b.fill();
      for (let row = 0; row < 3; row++) for (let colI = 0; colI < 5; colI++) {
        const wv = Math.round(Math.sin(t * 0.12 + colI * 0.7) * 1.5);
        b.fillStyle = (row + colI) % 2 ? '#1b1b2a' : '#ffffff';
        b.fillRect(gx + 2 + colI * 4, gy - 58 + row * 4 + wv, 4, 4);
      }
    }
    // coins
    for (const c of lv.coins) {
      if (c.taken || c.x < camL || c.x > camR) continue;
      const tt = t + c.ph;
      const w = Math.max(1, Math.abs(Math.cos(tt * 0.07)) * 5);
      const cy = c.y + Math.sin(tt * 0.06) * 1.5;
      b.fillStyle = '#b07a12'; b.beginPath(); b.ellipse(c.x, cy, w + 1, 6, 0, 0, TAU); b.fill();
      b.fillStyle = '#ffd23f'; b.beginPath(); b.ellipse(c.x, cy, w, 5, 0, 0, TAU); b.fill();
      if (w > 2.5) { b.fillStyle = '#fff3a8'; b.fillRect(Math.round(c.x - 1), Math.round(cy - 3), 1, 4); }
    }
    // enemies
    for (const e of lv.enemies) {
      if (e.x < camL || e.x > camR) continue;
      if (e.type === 'walker') drawWalker(e); else drawFlyer(e);
    }
  }

  const light = document.createElement('canvas');
  light.width = VW; light.height = VH;
  const lg = light.getContext('2d');
  function drawDarkness() {
    const cx = Math.round(lv.cam.x), cy = lv.cam.y;
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, VW, VH);
    lg.fillStyle = 'rgba(6,3,18,0.42)';
    lg.fillRect(0, 0, VW, VH);
    lg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const gr = lg.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(0,0,0,${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr;
      lg.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const p of players) if (!p.dead) hole(p.x + 5 - cx, p.y + 7 - cy, 100, 1);
    for (const c of lv.coins) if (!c.taken && c.x > cx - 20 && c.x < cx + VW + 20) hole(c.x - cx, c.y - cy, 16, 0.6);
    for (const cp of lv.cps) if (cp.active) hole(cp.x - cx, cp.y - 24 - cy, 40, 0.7);
    if (lv.goal) hole(lv.goal.x + 8 - cx, lv.goal.y - 40 - cy, 60, 0.8);
    b.drawImage(light, 0, 0);
  }

  function renderWorld() {
    const bd = lv.bd, th = lv.th;
    b.fillStyle = bd.grad;
    b.fillRect(0, 0, VW, VH);
    if (th.kind === 'sky') {
      b.fillStyle = 'rgba(255,240,200,0.35)'; b.beginPath(); b.arc(360, 92, 46, 0, TAU); b.fill();
      b.fillStyle = '#fff3c4'; b.beginPath(); b.arc(360, 92, 28, 0, TAU); b.fill();
    }
    const par = (img, f) => {
      const w = img.width;
      const x = -(((lv.cam.x * f) % w) + w) % w;
      b.drawImage(img, Math.round(x), 0);
      b.drawImage(img, Math.round(x + w), 0);
    };
    par(bd.far, 0.2);
    par(bd.near, 0.45);
    const sx = shake ? Math.round((Math.random() - 0.5) * shake) : 0;
    const sy = shake ? Math.round((Math.random() - 0.5) * shake) : 0;
    const camX = Math.round(lv.cam.x);
    b.save();
    b.translate(-camX + sx, -lv.cam.y + sy);
    const srcX = clamp(camX - 8, 0, lv.stat.width - 1);
    const srcW = Math.min(VW + 16, lv.stat.width - srcX);
    b.drawImage(lv.stat, srcX, 0, srcW, ROWS * T, srcX, 0, srcW, ROWS * T);
    drawObjects();
    if (state !== 'title') for (const p of players) drawPlayer(p);
    for (const p of lv.particles) {
      b.globalAlpha = Math.max(0, p.life / p.max);
      b.fillStyle = p.color;
      b.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    b.globalAlpha = 1;
    b.restore();
    if (th.dark) drawDarkness();
  }

  // ---------------------------------------------------------------- drawing: UI (1920x1080 virtual grid)
  const UX = x => offX + x * k, UY = y => offY + y * k;
  const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  function setFont(size, weight = 800) { ctx.font = `${weight} ${Math.max(8, Math.round(size * k))}px ${FONT}`; }
  function txt(s, x, y, size, color = '#fff', align = 'center', weight = 800) {
    setFont(size, weight);
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(s, UX(x) + Math.max(1, 3 * k), UY(y) + Math.max(1, 3 * k));
    ctx.fillStyle = color;
    ctx.fillText(s, UX(x), UY(y));
  }
  function panel(x, y, w, h, fill = 'rgba(14,16,32,0.82)', stroke = 'rgba(255,255,255,0.18)', r = 28) {
    rr(ctx, UX(x), UY(y), w * k, h * k, r * k);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = Math.max(1, 4 * k); ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  // Controller glyphs are drawn rather than typed, so they show up whatever fonts the TV has.
  function icon(kind, x, y, size) {
    const r = (size / 2) * k, cx = UX(x), cy = UY(y);
    ctx.save();
    ctx.lineWidth = Math.max(1, size * 0.09 * k);
    if (kind === 'cross' || kind === 'circleBtn') {
      ctx.fillStyle = '#20232f'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e8ecf5'; ctx.stroke();
      if (kind === 'cross') {
        ctx.strokeStyle = '#8fb6ff';
        const a = r * 0.45;
        ctx.beginPath(); ctx.moveTo(cx - a, cy - a); ctx.lineTo(cx + a, cy + a); ctx.moveTo(cx + a, cy - a); ctx.lineTo(cx - a, cy + a); ctx.stroke();
      } else {
        ctx.strokeStyle = '#ff7b8c';
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.45, 0, TAU); ctx.stroke();
      }
    } else if (kind === 'options') {
      rr(ctx, cx - r * 1.1, cy - r * 0.75, r * 2.2, r * 1.5, r * 0.7);
      ctx.fillStyle = '#20232f'; ctx.fill(); ctx.strokeStyle = '#e8ecf5'; ctx.stroke();
      ctx.fillStyle = '#e8ecf5';
      for (let i = -1; i <= 1; i++) ctx.fillRect(cx - r * 0.5, cy + i * r * 0.32 - r * 0.06, r, Math.max(1, r * 0.12));
    } else if (kind === 'stick') {
      ctx.fillStyle = '#20232f'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e8ecf5'; ctx.stroke();
      ctx.fillStyle = '#5b6176'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, TAU); ctx.fill();
    } else if (kind === 'coin') {
      ctx.fillStyle = '#b07a12'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff3a8'; ctx.fillRect(cx - r * 0.12, cy - r * 0.5, r * 0.24, r);
    }
    ctx.restore();
  }
  // Rich line: array of strings and {icon:'cross'} parts, centred on x.
  function rich(parts, x, y, size, color = '#fff', align = 'center', weight = 700) {
    setFont(size, weight);
    const iconW = size * 1.25;
    const widths = parts.map(p => (typeof p === 'string' ? ctx.measureText(p).width / k : iconW));
    const total = widths.reduce((a, c) => a + c, 0);
    let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    parts.forEach((p, i) => {
      if (typeof p === 'string') txt(p, cx, y, size, color, 'left', weight);
      else icon(p.icon, cx + iconW / 2, y, size * 0.95);
      cx += widths[i];
    });
  }
  function heroUI(x, y, sizePx, col, face = 1) {
    ctx.save();
    ctx.translate(UX(x), UY(y));
    const s = (sizePx / 16) * k;
    ctx.scale(s, s);
    drawHero(ctx, 0, 8, col, face, 0, 0, false);
    ctx.restore();
  }
  const fmtTime = frames => {
    const s = Math.floor(frames / 60);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  function drawTitle() {
    const grd = ctx.createLinearGradient(0, offY, 0, offY + VH * scale);
    grd.addColorStop(0, 'rgba(10,12,30,0.55)');
    grd.addColorStop(0.5, 'rgba(10,12,30,0.25)');
    grd.addColorStop(1, 'rgba(10,12,30,0.7)');
    ctx.fillStyle = grd; ctx.fillRect(offX, offY, VW * scale, VH * scale);

    // logo
    setFont(150, 900);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 22 * k; ctx.strokeStyle = '#151830';
    ctx.strokeText('TANDEM HOP', UX(960), UY(190));
    ctx.fillStyle = PC[0].main; ctx.fillText('TANDEM HOP', UX(960) - 6 * k, UY(190) + 6 * k);
    ctx.fillStyle = PC[1].main; ctx.fillText('TANDEM HOP', UX(960) + 6 * k, UY(190) + 6 * k);
    ctx.fillStyle = '#ffffff'; ctx.fillText('TANDEM HOP', UX(960), UY(190));
    txt('A two-player co-op platformer', 960, 300, 44, '#e9ecff', 'center', 700);

    // join cards
    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? 330 : 1030, y = 380, w = 560, h = 300;
      const sl = slots[i];
      panel(x, y, w, h, sl ? 'rgba(14,16,32,0.85)' : 'rgba(14,16,32,0.6)', sl ? PC[i].main : 'rgba(255,255,255,0.25)');
      txt(PC[i].name, x + 50, y + 50, 44, PC[i].main, 'left', 900);
      if (sl) {
        const bob = Math.sin(stateT * 0.12 + i) * 6;
        heroUI(x + w / 2, y + 140 + bob, 130, PC[i], i === 0 ? 1 : -1);
        txt(devLabel(sl.dev), x + w / 2, y + 250, 36, '#ffffff', 'center', 700);
      } else {
        const a = 0.55 + 0.45 * Math.sin(stateT * 0.08);
        ctx.globalAlpha = a;
        rich(['Press ', { icon: 'cross' }, ' to join'], x + w / 2, y + 140, 48);
        ctx.globalAlpha = 1;
        txt(i === 0 ? 'Keyboard: Space or Enter' : 'Keyboard: W', x + w / 2, y + 215, 28, '#b9bfd8', 'center', 600);
      }
    }

    const joined = slots.filter(Boolean).length;
    if (joined) {
      rich(['Press ', { icon: 'options' }, joined === 1 ? ' to start solo, or join with a 2nd controller' : ' to start'], 960, 760, 46);
      txt('(Enter on a keyboard or OK on the TV remote)', 960, 818, 28, '#b9bfd8', 'center', 600);
    } else {
      txt('Pair your PS5 controller with the TV, then press a button', 960, 760, 42, '#ffffff', 'center', 700);
    }
    rich([{ icon: 'stick' }, ' Move    ', { icon: 'cross' }, ' Jump (hold for higher)    Jump off your partner\'s head for a big boost'], 960, 900, 30, '#e9ecff');

    // controller diagnostics: tells you straight away whether the TV browser can see the pad
    const pads = Input.padsList();
    let diag;
    if (!pads.length) diag = 'Controllers seen: none yet. Press any button on your controller.';
    else diag = 'Controllers seen: ' + pads.map(p => `#${p.index} ${p.id.split(' (')[0].slice(0, 40)} (${p.mapping})${p.btns.length ? ' btn ' + p.btns.join(',') : ''}`).join('  |  ');
    txt(diag, 40, 1035, 24, pads.length ? '#9dffb8' : '#ffd38a', 'left', 600);
    if (!Sound.on) txt('No sound? Press OK on the TV remote once.', 1880, 1035, 24, '#b9bfd8', 'right', 600);
  }

  function drawHUD() {
    // player badges
    players.forEach((p, i) => {
      const w = 300, h = 92, x = i === 0 ? 30 : 1920 - 30 - w, y = 26;
      panel(x, y, w, h, 'rgba(14,16,32,0.7)', PC[i].main, 22);
      heroUI(x + 52, y + 44, 56, PC[i], i === 0 ? 1 : -1);
      icon('coin', x + 130, y + h / 2, 38);
      txt(String(p.coins), x + 160, y + h / 2 + 2, 44, '#ffffff', 'left', 900);
      if (!(state === 'pause') && !p.dev.startsWith('kb')) {
        const connected = Input.padsList().some(pp => 'pad' + pp.index === p.dev);
        if (!connected) txt(`${PC[i].name} controller disconnected`, i === 0 ? 40 : 1880, 150, 28, '#ffb3b3', i === 0 ? 'left' : 'right', 700);
      }
    });
    // level + timer
    const total = lv.coins.length, got = lv.coins.filter(c => c.taken).length;
    txt(`LEVEL ${levelIdx + 1}/${LEVELS.length}  ·  ${lv.def.name.toUpperCase()}`, 960, 52, 34, '#ffffff', 'center', 900);
    rich([fmtTime(lv.time) + '    ', { icon: 'coin' }, ` ${got}/${total}`], 960, 98, 30, '#e9ecff');

    // name tags over heads
    if (players.length > 1) {
      for (const p of players) {
        if (p.dead) continue;
        const sx = (p.x + p.w / 2 - Math.round(lv.cam.x)) * scale + offX;
        const sy = (p.y - lv.cam.y - 10) * scale + offY;
        setFont(26, 900);
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(PC[p.i].name, sx + 2 * k, sy + 2 * k);
        ctx.fillStyle = PC[p.i].main; ctx.fillText(PC[p.i].name, sx, sy);
      }
    }
    // level intro
    if (lv.time < 150 && state === 'play') {
      ctx.globalAlpha = clamp((150 - lv.time) / 40, 0, 1);
      txt(`LEVEL ${levelIdx + 1}`, 960, 420, 50, '#ffffff', 'center', 800);
      txt(lv.def.name, 960, 500, 96, '#ffffff', 'center', 900);
      ctx.globalAlpha = 1;
    }
    if (lv.wipe > 0) txt('REGROUP!', 960, 500, 110, '#ffffff', 'center', 900);
    if (lv.clear > 0) {
      const s = 1 + Math.sin(lv.clear * 0.2) * 0.03;
      txt('LEVEL CLEAR!', 960, 480, 120 * s, '#ffe46b', 'center', 900);
    }
    if (players.length > 1 && lv.idx === 0 && lv.time > 160 && lv.time < 520 && state === 'play') {
      txt('Tip: stand on your partner and jump for a boost', 960, 1030, 30, '#ffffff', 'center', 700);
    }
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(5,6,15,0.55)'; ctx.fillRect(0, 0, SW, SH);
    panel(610, 250, 700, 520);
    txt('PAUSED', 960, 340, 80, '#ffffff', 'center', 900);
    ['Resume', 'Restart level', 'Back to title'].forEach((label, i) => {
      const y = 470 + i * 90, sel = i === pauseSel;
      if (sel) panel(700, y - 38, 520, 76, 'rgba(74,163,255,0.25)', PC[0].main, 20);
      txt(label, 960, y, 48, sel ? '#ffffff' : '#9aa3c0', 'center', sel ? 900 : 700);
    });
    rich([{ icon: 'cross' }, ' Select    ', { icon: 'options' }, ' Resume'], 960, 720, 30, '#c9cee6');
  }

  function scoreOf(p) { return p.coins + p.stomps * 3 - p.deaths * 2; }

  function drawStatsTable(rows, y0, crownIdx) {
    const colsX = players.length === 1 ? [960] : [700, 1220];
    players.forEach((p, i) => {
      const x = colsX[i];
      heroUI(x, y0, 110, PC[i], i === 0 ? 1 : -1);
      if (i === crownIdx) {
        const cx = UX(x), cy = UY(y0 - 120), s = 30 * k;
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(cx - s, cy + s * 0.6); ctx.lineTo(cx - s, cy - s * 0.3); ctx.lineTo(cx - s * 0.5, cy + s * 0.1);
        ctx.lineTo(cx, cy - s * 0.6); ctx.lineTo(cx + s * 0.5, cy + s * 0.1); ctx.lineTo(cx + s, cy - s * 0.3); ctx.lineTo(cx + s, cy + s * 0.6);
        ctx.closePath(); ctx.fill();
      }
      txt(PC[i].name, x, y0 + 100, 44, PC[i].main, 'center', 900);
      rows.forEach((r, j) => txt(`${r.label}: ${r.get(p)}`, x, y0 + 170 + j * 58, 38, '#ffffff', 'center', 700));
    });
  }

  function drawClear() {
    ctx.fillStyle = 'rgba(5,6,15,0.5)'; ctx.fillRect(0, 0, SW, SH);
    panel(380, 120, 1160, 840);
    txt('LEVEL CLEAR!', 960, 210, 90, '#ffe46b', 'center', 900);
    txt(`${lv.def.name}  ·  ${fmtTime(lv.time)}`, 960, 290, 38, '#c9cee6', 'center', 700);
    let crown = -1;
    if (players.length > 1) {
      const a = scoreOf(players[0]), c = scoreOf(players[1]);
      if (a !== c) crown = a > c ? 0 : 1;
    }
    drawStatsTable([
      { label: 'Coins', get: p => p.coins },
      { label: 'Stomps', get: p => p.stomps },
      { label: 'Falls', get: p => p.deaths },
    ], 450, crown);
    if (stateT > 45) {
      const last = levelIdx + 1 >= LEVELS.length;
      rich(['Press ', { icon: 'cross' }, last ? ' to finish' : ' for the next level'], 960, 900, 40);
    }
  }

  function drawWin() {
    ctx.fillStyle = 'rgba(5,6,15,0.45)'; ctx.fillRect(0, 0, SW, SH);
    panel(380, 100, 1160, 880);
    txt('YOU BEAT TANDEM HOP!', 960, 190, 80, '#ffe46b', 'center', 900);
    const time = players.length ? players[0].tot.time : 0;
    txt(`Total time ${fmtTime(time)}`, 960, 270, 38, '#c9cee6', 'center', 700);
    let crown = -1;
    if (players.length > 1) {
      const s = p => p.tot.coins + p.tot.stomps * 3 - p.tot.deaths * 2;
      if (s(players[0]) !== s(players[1])) crown = s(players[0]) > s(players[1]) ? 0 : 1;
    }
    drawStatsTable([
      { label: 'Coins', get: p => p.tot.coins },
      { label: 'Stomps', get: p => p.tot.stomps },
      { label: 'Falls', get: p => p.tot.deaths },
    ], 430, crown);
    if (crown >= 0) txt(`${PC[crown].name} takes the crown`, 960, 840, 40, PC[crown].main, 'center', 900);
    if (stateT > 60) rich(['Press ', { icon: 'cross' }, ' to play again'], 960, 920, 40);
  }

  function render() {
    renderWorld();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SW, SH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, VW, VH, offX, offY, VW * scale, VH * scale);
    if (state === 'title') drawTitle();
    else if (state === 'play' || state === 'pause') { drawHUD(); if (state === 'pause') drawPause(); }
    else if (state === 'clear') drawClear();
    else if (state === 'win') drawWin();
    if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, SW, SH); }
  }

  // ---------------------------------------------------------------- main loop (fixed 60 Hz simulation)
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    let steps = 0;
    while (acc >= 1 / 60 && steps < 5) { step(); acc -= 1 / 60; steps++; }
    if (steps === 5) acc = 0;
    render();
    requestAnimationFrame(frame);
  }

  loadLevel(0);
  window.addEventListener('gamepadconnected', () => Sound.unlock());
  requestAnimationFrame(frame);

  // small hook for automated testing / debugging from the console
  window.TandemHop = {
    get state() { return state; },
    get level() { return lv; },
    get players() { return players; },
    get slots() { return slots; },
    startLevel,
  };
})();
