#!/usr/bin/env node
/**
 * Generates the PWA icons (a stylised wheel on a dark background) as PNGs
 * with zero dependencies — raw RGBA pixels encoded with node's zlib.
 *
 * Run: node scripts/generate-icons.mjs
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// --- minimal PNG encoder ---------------------------------------------------

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- icon drawing ----------------------------------------------------------

const BG = [11, 11, 14];
const ORANGE = [255, 90, 31];
const DARK_HUB = [26, 26, 32];
const WHITE = [245, 245, 247];

/**
 * Draws a wheel: orange tyre ring, dark hub, five white spoke dots, orange
 * centre cap. `pad` controls maskable safe-zone padding.
 */
function drawIcon(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.62 : 0.82;
  const rOuter = (size / 2) * scale;
  const rInner = rOuter * 0.62;
  const rCap = rOuter * 0.22;
  const rSpokeOrbit = (rInner + rCap) / 2;
  const rSpoke = rOuter * 0.1;
  const spokes = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    spokes.push([cx + Math.cos(a) * rSpokeOrbit, cy + Math.sin(a) * rSpokeOrbit]);
  }

  const aa = 1.5; // edge softness in pixels
  const mix = (a, b, t) => Math.round(a + (b - a) * t);
  const smooth = (edge, d) =>
    Math.min(1, Math.max(0, (edge - d) / aa + 0.5));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      let colour = BG;

      // Rounded-square app background
      let alpha = 255;
      if (!maskable) {
        const r = size * 0.22;
        const qx = Math.abs(dx) - (size / 2 - r);
        const qy = Math.abs(dy) - (size / 2 - r);
        const outside =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
          Math.min(Math.max(qx, qy), 0) -
          r;
        alpha = Math.round(255 * smooth(0, outside));
      }

      // tyre ring
      const ringT = smooth(rOuter, d) * (1 - smooth(rInner, d));
      // hub disc
      const hubT = smooth(rInner, d);
      // centre cap
      const capT = smooth(rCap, d);
      // spokes
      let spokeT = 0;
      for (const [sx, sy] of spokes) {
        spokeT = Math.max(
          spokeT,
          smooth(rSpoke, Math.hypot(x + 0.5 - sx, y + 0.5 - sy)),
        );
      }

      if (hubT > 0) {
        colour = [
          mix(colour[0], DARK_HUB[0], hubT),
          mix(colour[1], DARK_HUB[1], hubT),
          mix(colour[2], DARK_HUB[2], hubT),
        ];
      }
      if (spokeT > 0) {
        colour = [
          mix(colour[0], WHITE[0], spokeT * 0.9),
          mix(colour[1], WHITE[1], spokeT * 0.9),
          mix(colour[2], WHITE[2], spokeT * 0.9),
        ];
      }
      if (capT > 0) {
        colour = [
          mix(colour[0], ORANGE[0], capT),
          mix(colour[1], ORANGE[1], capT),
          mix(colour[2], ORANGE[2], capT),
        ];
      }
      if (ringT > 0) {
        colour = [
          mix(colour[0], ORANGE[0], ringT),
          mix(colour[1], ORANGE[1], ringT),
          mix(colour[2], ORANGE[2], ringT),
        ];
      }

      const i = (y * size + x) * 4;
      rgba[i] = colour[0];
      rgba[i + 1] = colour[1];
      rgba[i + 2] = colour[2];
      rgba[i + 3] = maskable ? 255 : alpha;
    }
  }
  return encodePng(size, size, rgba);
}

const outDir = join(root, "public", "icons");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "icon-192.png"), drawIcon(192));
writeFileSync(join(outDir, "icon-512.png"), drawIcon(512));
writeFileSync(
  join(outDir, "icon-maskable-512.png"),
  drawIcon(512, { maskable: true }),
);
// Apple touch icons must be opaque; the maskable variant is full-bleed.
writeFileSync(
  join(outDir, "apple-touch-icon.png"),
  drawIcon(180, { maskable: true }),
);
console.log("Icons written to public/icons/");
