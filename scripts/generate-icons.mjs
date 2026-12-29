// Generates favicon.ico + PNG icons from public/favicon.svg at build time
// (runs as `prebuild`), so binary icon files never need to be pushed.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const BG = '#121213';
const out = (name) => new URL(`../public/${name}`, import.meta.url);
const svg = readFileSync(out('favicon.svg'), 'utf8');

// favicon.svg is a rounded #121213 tile (transparent corners). Tab icons and
// Android icons keep those rounded corners; apple-touch-icon is flattened onto
// #121213 because iOS fills transparency with black and applies its own mask.
const rounded = Buffer.from(svg);
const flat = Buffer.from(svg.replace(/(<svg[^>]*>)/, `$1<rect width="64" height="64" fill="${BG}"/>`));

// Maskable: full-bleed background, tile motif scaled into the 80% safe-zone
// circle. The 2x2 grid spans 52 units; its diagonal must fit within a circle
// of diameter 0.8 * 64, so the grid side must be <= 51.2 / sqrt(2) ~ 36.2.
const motif = [...svg.matchAll(/<rect\b[^>]*\/>/g)].map((m) => m[0]).slice(1).join('');
const scale = (64 * 0.8) / Math.SQRT2 / 52 * 0.97; // small margin inside the safe zone
const maskable = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" fill="${BG}"/>` +
    `<g transform="translate(32 32) scale(${scale.toFixed(4)}) translate(-32 -32)">${motif}</g>` +
    `</svg>`,
);

const png = (src, size) =>
  sharp(src, { density: Math.max(72, Math.ceil((size / 64) * 72 * 2)) })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();

const pngs = [
  ['apple-touch-icon.png', flat, 180],
  ['icon-192.png', rounded, 192],
  ['icon-512.png', rounded, 512],
  ['icon-maskable-512.png', maskable, 512],
];
for (const [name, src, size] of pngs) writeFileSync(out(name), await png(src, size));

// ICO container with PNG-compressed entries (16/32/48).
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map((s) => png(rounded, s)));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + sizes.length * 16;
const entries = sizes.map((size, i) => {
  const e = Buffer.alloc(16);
  e[0] = size; e[1] = size; e[2] = 0; e[3] = 0; // w, h, palette, reserved
  e.writeUInt16LE(1, 4); // colour planes
  e.writeUInt16LE(32, 6); // bits per pixel
  e.writeUInt32LE(images[i].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return e;
});
writeFileSync(out('favicon.ico'), Buffer.concat([header, ...entries, ...images]));

console.log('icons generated: favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png');
