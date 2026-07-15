/**
 * Generates extension icons (pure-Node PNG encoder, no native deps) and
 * copies the OpenDyslexic web fonts into public/fonts so they ship as
 * web-accessible resources.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- Minimal PNG encoder ----------
const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(size, pixels /* RGBA Uint8Array */) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // no filter
    pixels
      .subarray(y * size * 4, (y + 1) * size * 4)
      .forEach((v, i) => (raw[y * (size * 4 + 1) + 1 + i] = v));
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Icon drawing: rounded gradient tile + two focus rings ----------
function drawIcon(size) {
  const px = new Uint8Array(size * size * 4);
  const radius = size * 0.22;
  const set = (x, y, r, g, b, a) => {
    const i = (y * size + x) * 4;
    // simple source-over composite
    const sa = a / 255;
    const da = px[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa === 0) return;
    px[i] = Math.round((r * sa + px[i] * da * (1 - sa)) / oa);
    px[i + 1] = Math.round((g * sa + px[i + 1] * da * (1 - sa)) / oa);
    px[i + 2] = Math.round((b * sa + px[i + 2] * da * (1 - sa)) / oa);
    px[i + 3] = Math.round(oa * 255);
  };
  const inRounded = (x, y) => {
    const r = radius;
    const cx = Math.min(Math.max(x, r), size - r);
    const cy = Math.min(Math.max(y, r), size - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  // Background: vertical indigo→blue gradient
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!inRounded(x + 0.5, y + 0.5)) continue;
      const t = y / size;
      set(x, y, Math.round(79 + (37 - 79) * t), Math.round(70 + (99 - 70) * t), Math.round(229 + (235 - 229) * t), 255);
    }
  }
  // Two overlapping rings ("TwoFocus")
  const ring = (cx, cy, rr, w) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2);
        const edge = Math.abs(d - rr);
        if (edge < w) {
          const a = Math.max(0, Math.min(1, (w - edge) / Math.max(1, w * 0.4)));
          set(x, y, 255, 255, 255, Math.round(235 * a));
        }
      }
    }
  };
  const rr = size * 0.2;
  const w = Math.max(1, size * 0.055);
  ring(size * 0.4, size * 0.5, rr, w);
  ring(size * 0.62, size * 0.5, rr, w);
  return encodePNG(size, px);
}

const iconsDir = resolve(root, 'public/icons');
mkdirSync(iconsDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(iconsDir, `icon-${size}.png`), drawIcon(size));
}
console.log('Icons generated.');

// ---------- Fonts ----------
const fontSrc = resolve(root, 'node_modules/@fontsource/opendyslexic/files');
const fontDst = resolve(root, 'public/fonts');
mkdirSync(fontDst, { recursive: true });
const fonts = [
  'opendyslexic-latin-400-normal.woff2',
  'opendyslexic-latin-700-normal.woff2',
  'opendyslexic-latin-400-italic.woff2',
];
for (const f of fonts) {
  const src = resolve(fontSrc, f);
  if (existsSync(src)) copyFileSync(src, resolve(fontDst, f));
}
console.log('Fonts copied.');
