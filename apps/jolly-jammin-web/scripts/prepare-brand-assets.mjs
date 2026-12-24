/**
 * Prepares optimized Jolly Jammin brand images and the single static favicon suite
 * from apps/jolly-jammin-web/assets-src/brand/.
 *
 * Usage:
 *   yarn nx prepare-brand-assets jolly-jammin-web
 *
 * Outputs (under apps/jolly-jammin-web/public/):
 *   - public/assets/brand/{logo,thumbs_up,wave,how_to_play,favicon}.webp
 *   - public/{android-chrome-192x192,android-chrome-512x512,apple-touch-icon,favicon-16x16,favicon-32x32}.png
 *   - public/favicon.ico
 *   - public/site.webmanifest
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const SOURCE_ROOT = path.join(APP_ROOT, 'assets-src/brand');
const FAVICON_SOURCE_DIR = path.join(SOURCE_ROOT, 'favicon_jollyjam');
const PUBLIC_DIR = path.join(APP_ROOT, 'public');
const BRAND_OUT_DIR = path.join(PUBLIC_DIR, 'assets/brand');

const FAVICON_FILES = [
  'android-chrome-192x192.png',
  'android-chrome-512x512.png',
  'apple-touch-icon.png',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'favicon.ico',
];

const BRAND_IMAGES = [
  { name: 'logo', width: 840, height: 180, quality: 90 },
  { name: 'thumbs_up', width: 512, height: 512, quality: 88 },
  { name: 'wave', width: 512, height: 512, quality: 88 },
  { name: 'how_to_play', width: 512, height: 512, quality: 88 },
  { name: 'favicon', width: 512, height: 512, quality: 88 },
];

function buildManifest() {
  return {
    name: 'Jolly Jammin',
    short_name: 'JollyJammin',
    description: 'The Official Home of Silliness! A cozy 3D party game for up to 4 friends.',
    theme_color: '#f4fafd',
    background_color: '#f4fafd',
    display: 'standalone',
    icons: [
      {
        src: '/android-chrome-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/android-chrome-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}

async function optimizeBrandImages() {
  await fs.rm(BRAND_OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(BRAND_OUT_DIR, { recursive: true });

  for (const spec of BRAND_IMAGES) {
    const inputPath = path.join(SOURCE_ROOT, `${spec.name}.png`);
    const outputPath = path.join(BRAND_OUT_DIR, `${spec.name}.webp`);

    const info = await sharp(inputPath)
      .ensureAlpha()
      .trim()
      .resize(spec.width, spec.height, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: spec.quality, alphaQuality: 100, effort: 5 })
      .toFile(outputPath);

    const kb = (info.size / 1024).toFixed(1);
    console.log(`✔ assets/brand/${spec.name}.webp (${info.width}×${info.height}, ${kb} KB)`);
  }
}

async function copyStaticFavicons() {
  await fs.mkdir(PUBLIC_DIR, { recursive: true });

  for (const fileName of FAVICON_FILES) {
    const src = path.join(FAVICON_SOURCE_DIR, fileName);
    const dst = path.join(PUBLIC_DIR, fileName);
    await fs.copyFile(src, dst);
  }

  await fs.writeFile(
    path.join(PUBLIC_DIR, 'site.webmanifest'),
    `${JSON.stringify(buildManifest(), null, 2)}\n`,
    'utf8',
  );
  console.log('✔ static Jolly Jammin favicons + site.webmanifest copied to public/');
}

async function main() {
  await optimizeBrandImages();
  await copyStaticFavicons();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
