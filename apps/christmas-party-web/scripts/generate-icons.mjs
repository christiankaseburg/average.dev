/**
 * Generates the raster favicons from public/favicon.svg (the single source of truth).
 *
 *   yarn nx generate-icons christmas-party-web
 *
 * Outputs (committed, served from /): favicon.ico (16/32/48), favicon-32.png, apple-touch-icon.png (180),
 * icon-192.png and icon-512.png.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const svg = await fs.readFile(path.join(publicDir, 'favicon.svg'));

const png = (size) => sharp(svg, { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

/** Packs PNG images into an .ico container (PNG-compressed entries are valid since Windows Vista). */
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = Buffer.alloc(16 * images.length);
  let offset = header.length + entries.length;
  images.forEach(({ size, data }, i) => {
    const o = i * 16;
    entries.writeUInt8(size >= 256 ? 0 : size, o);
    entries.writeUInt8(size >= 256 ? 0 : size, o + 1);
    entries.writeUInt8(0, o + 2);
    entries.writeUInt8(0, o + 3);
    entries.writeUInt16LE(1, o + 4);
    entries.writeUInt16LE(32, o + 6);
    entries.writeUInt32LE(data.length, o + 8);
    entries.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, entries, ...images.map((i) => i.data)]);
}

const icoImages = await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(size) })));
const outputs = {
  'favicon.ico': buildIco(icoImages),
  'favicon-32.png': await png(32),
  'apple-touch-icon.png': await png(180),
  'icon-192.png': await png(192),
  'icon-512.png': await png(512),
};
for (const [name, data] of Object.entries(outputs)) {
  await fs.writeFile(path.join(publicDir, name), data);
  console.log(`✔ ${name.padEnd(22)} ${(data.length / 1000).toFixed(1)} KB`);
}
