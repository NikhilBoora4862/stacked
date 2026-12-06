// Builds app/favicon.ico (16, 32 and 48px PNGs) and the installed app's
// icons in public/icons/ (192 and 512px, and a 512px maskable one) from the
// same shapes as app/icon.svg: an amber bar over two white ones on #131315.
// No dependencies: the shapes are rasterised here with 4×4 supersampling,
// PNG-encoded with zlib (and packed into an ICO). Run after changing the
// icon:
//   node scripts/make-favicon.mjs

import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

export const ICON = {
  background: { x: 0, y: 0, w: 64, h: 64, r: 16, color: [0x13, 0x13, 0x15] },
  bars: [
    { x: 18, y: 16, w: 28, h: 8, r: 3, color: [0xf5, 0x9e, 0x0b] },
    { x: 14, y: 28, w: 36, h: 8, r: 3, color: [0xff, 0xff, 0xff] },
    { x: 14, y: 40, w: 36, h: 8, r: 3, color: [0xff, 0xff, 0xff] },
  ],
};

function inside(px, py, { x, y, w, h, r }) {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

/**
 * The icon at `size` px. `maskable`: the background fills the square (the
 * launcher cuts its own shape) and the bars shrink to 80% about the centre,
 * well inside the safe zone (a circle 40% of the size in radius).
 */
function render(size, { maskable = false } = {}) {
  const k = 64 / size;
  const background = maskable ? { ...ICON.background, r: 0 } : ICON.background;
  const s = maskable ? 0.8 : 1;
  const bars = ICON.bars.map((b) => ({
    ...b,
    x: 32 + (b.x - 32) * s,
    y: 32 + (b.y - 32) * s,
    w: b.w * s,
    h: b.h * s,
    r: b.r * s,
  }));
  const S = 4;
  const rgba = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let bg = 0;
      // Samples inside the background, summed per colour channel.
      const sum = [0, 0, 0];
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const px = (i + (sx + 0.5) / S) * k;
          const py = (j + (sy + 0.5) / S) * k;
          if (inside(px, py, background)) {
            bg++;
            const bar = bars.find((b) => inside(px, py, b));
            const color = bar ? bar.color : background.color;
            for (let c = 0; c < 3; c++) sum[c] += color[c];
          }
        }
      }
      const a = bg / (S * S);
      const o = (j * size + i) * 4;
      for (let c = 0; c < 3; c++) rgba[o + c] = bg ? Math.round(sum[c] / bg) : 0;
      rgba[o + 3] = Math.round(a * 255);
    }
  }
  return rgba;
}

function png(size, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const rows = [];
  for (let j = 0; j < size; j++) {
    rows.push(Buffer.from([0]), rgba.subarray(j * size * 4, (j + 1) * size * 4));
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const sizes = [16, 32, 48];
const images = sizes.map((s) => png(s, render(s)));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((s, n) => {
  const e = Buffer.alloc(16);
  e[0] = s;
  e[1] = s;
  e.writeUInt16LE(1, 4); // planes
  e.writeUInt16LE(32, 6); // bits per pixel
  e.writeUInt32LE(images[n].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += images[n].length;
  return e;
});
writeFileSync("app/favicon.ico", Buffer.concat([header, ...entries, ...images]));
console.log("wrote app/favicon.ico", sizes.join(", "));

// The manifest's icons (app/manifest.ts).
mkdirSync("public/icons", { recursive: true });
for (const [file, size, options] of [
  ["icon-192.png", 192, {}],
  ["icon-512.png", 512, {}],
  ["icon-maskable-512.png", 512, { maskable: true }],
]) {
  writeFileSync(`public/icons/${file}`, png(size, render(size, options)));
  console.log(`wrote public/icons/${file}`);
}
