/**
 * Prepares optimized seasonal mascot images and per-season favicon sets from /goofygooferimgs.
 *
 *   yarn nx prepare-seasonal-assets goofy-goofer-web
 *
 * Outputs (committed, served from /):
 *   - public/assets/seasons/{regular,winter,spring,summer,fall}.webp
 *   - public/favicons/{regular,winter,spring,summer,fall}/* (icons + customized site.webmanifest)
 *   - public/{favicon.ico,favicon-16x16.png,favicon-32x32.png,apple-touch-icon.png,android-chrome-*.png,site.webmanifest}
 *     (default root fallback copied from the winter set; runtime swaps based on active season)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const SOURCE_ROOT = path.join(REPO_ROOT, 'goofygooferimgs');
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const SEASONS_OUT_DIR = path.join(PUBLIC_DIR, 'assets/seasons');
const FAVICONS_OUT_DIR = path.join(PUBLIC_DIR, 'favicons');

const VARIANTS = ['regular', 'winter', 'spring', 'summer', 'fall'];

const VARIANT_META = {
  regular: { themeColor: '#E63956', backgroundColor: '#FFF7E8' },
  winter: { themeColor: '#2587BF', backgroundColor: '#EAF6FF' },
  spring: { themeColor: '#3BA55D', backgroundColor: '#F1FBF4' },
  summer: { themeColor: '#F59E0B', backgroundColor: '#FFF9E6' },
  fall: { themeColor: '#D96B27', backgroundColor: '#FFF4EA' },
};

const ICON_FILES = [
  'android-chrome-192x192.png',
  'android-chrome-512x512.png',
  'apple-touch-icon.png',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'favicon.ico',
];

function buildManifest(variant, prefix) {
  const meta = VARIANT_META[variant];
  return {
    name: 'Goofy Goofer',
    short_name: 'Goofy Goofer',
    description: 'The Official Home of Silliness! A cozy 3D party game for up to 4 friends.',
    start_url: '/',
    display: 'standalone',
    orientation: 'landscape',
    theme_color: meta.themeColor,
    background_color: meta.backgroundColor,
    icons: [
      { src: `${prefix}android-chrome-192x192.png`, sizes: '192x192', type: 'image/png' },
      {
        src: `${prefix}android-chrome-512x512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  };
}

async function optimizeMascotImages() {
  await fs.mkdir(SEASONS_OUT_DIR, { recursive: true });
  for (const variant of VARIANTS) {
    const src = path.join(SOURCE_ROOT, `${variant}.png`);
    const dest = path.join(SEASONS_OUT_DIR, `${variant}.webp`);
    await sharp(src)
      .resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, alphaQuality: 90, effort: 5 })
      .toFile(dest);
    const stat = await fs.stat(dest);
    console.log(`✔ seasons/${variant}.webp`.padEnd(32) + `${(stat.size / 1000).toFixed(1)} KB`);
  }
}

async function copyFaviconSets() {
  await fs.rm(FAVICONS_OUT_DIR, { recursive: true, force: true });
  for (const variant of VARIANTS) {
    const srcDir = path.join(SOURCE_ROOT, `favicon_${variant}`);
    const destDir = path.join(FAVICONS_OUT_DIR, variant);
    await fs.mkdir(destDir, { recursive: true });
    for (const file of ICON_FILES) {
      await fs.copyFile(path.join(srcDir, file), path.join(destDir, file));
    }
    const manifest = buildManifest(variant, `/favicons/${variant}/`);
    await fs.writeFile(path.join(destDir, 'site.webmanifest'), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`✔ favicons/${variant}/ (6 icons + manifest)`);
  }

  // Root fallback uses regular branding for crawlers / default loads before JS swaps seasons.
  const defaultSrcDir = path.join(SOURCE_ROOT, 'favicon_winter');
  for (const file of ICON_FILES) {
    await fs.copyFile(path.join(defaultSrcDir, file), path.join(PUBLIC_DIR, file));
  }
  await fs.writeFile(
    path.join(PUBLIC_DIR, 'site.webmanifest'),
    `${JSON.stringify(buildManifest('winter', '/'), null, 2)}\n`
  );
  console.log('✔ root default favicons + site.webmanifest (winter)');
}

async function removeOldGeneratedIcons() {
  const stale = ['favicon.svg', 'favicon-32.png', 'icon-192.png', 'icon-512.png'];
  for (const name of stale) {
    await fs.rm(path.join(PUBLIC_DIR, name), { force: true });
  }
}

async function main() {
  await optimizeMascotImages();
  await copyFaviconSets();
  await removeOldGeneratedIcons();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
