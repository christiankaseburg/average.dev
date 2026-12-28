/**
 * staging -> production -> public optimization pipeline for Palisade 3D assets.
 *
 *   yarn assets:palisade
 *   yarn nx optimize-assets palisade-web
 *
 * Reads exported .glb files from apps/palisade-web/assets/staging, validates rigs,
 * required animation clips, required socket nodes, and size budgets, applies dedup/prune/
 * resample/WebP/Meshopt compression, writes production .glb + manifest.json, and mirrors
 * production into apps/palisade-web/public/assets/models for Vite to serve.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  reorder,
  resample,
  textureCompress,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const CONFIG_PATH = path.resolve(__dirname, '../assets-src/pipeline.config.json');

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;

async function ensureDir(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function copyDir(from, to) {
  await fs.rm(to, { recursive: true, force: true });
  await fs.mkdir(to, { recursive: true });
  await fs.cp(from, to, { recursive: true });
}

async function optimizeModel(io, entry, defaults, stagingRoot, productionRoot) {
  const input = path.join(stagingRoot, entry.file);
  const output = path.join(productionRoot, entry.out);
  const document = await io.read(input);
  const root = document.getRoot();

  const animations = root.listAnimations().map((anim) => anim.getName());
  const animationSet = new Set(animations);

  if (entry.skinned && root.listSkins().length < 1) {
    throw new Error(`${entry.key}: expected at least one skin, found 0`);
  }

  if (Array.isArray(entry.requiredClips) && entry.requiredClips.length > 0) {
    const missingClips = entry.requiredClips.filter((clip) => !animationSet.has(clip));
    if (missingClips.length > 0) {
      throw new Error(`${entry.key}: missing animation clips: ${missingClips.join(', ')}`);
    }
  }

  if (Array.isArray(entry.requiredNodes) && entry.requiredNodes.length > 0) {
    const nodeNames = new Set(root.listNodes().map((node) => node.getName()));
    const missingNodes = entry.requiredNodes.filter((name) => !nodeNames.has(name));
    if (missingNodes.length > 0) {
      throw new Error(`${entry.key}: missing required nodes: ${missingNodes.join(', ')}`);
    }
  }

  const transforms = [
    dedup(),
    // Preserve leaf nodes such as HandSocket.R attachment empties.
    prune({ keepLeaves: true }),
    resample({ tolerance: entry.resampleTolerance ?? defaults.resampleTolerance ?? 0.001 }),
  ];

  if (root.listTextures().length > 0) {
    const maxSize = entry.maxTextureSize ?? defaults.maxTextureSize ?? 1024;
    const quality = entry.webpQuality ?? defaults.webpQuality ?? 86;
    transforms.push(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [maxSize, maxSize],
        quality,
      })
    );
  }

  transforms.push(reorder({ encoder: MeshoptEncoder }));
  await document.transform(...transforms);

  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  await ensureDir(output);
  await io.write(output, document);

  const bytes = (await fs.stat(output)).size;
  if (entry.budgetKb && bytes > entry.budgetKb * 1000) {
    throw new Error(`${entry.key}: ${kb(bytes)} exceeds budget of ${entry.budgetKb} KB`);
  }

  return { bytes, animations };
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const defaults = config.defaults ?? {};
  const stagingRoot = path.resolve(REPO_ROOT, config.stagingDir);
  const productionRoot = path.resolve(REPO_ROOT, config.productionDir);
  const publicRoot = path.resolve(REPO_ROOT, config.publicDir);

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });

  await fs.rm(productionRoot, { recursive: true, force: true });
  const manifest = { version: 1, assets: {} };
  const failures = [];
  let totalBytes = 0;

  for (const entry of config.models ?? []) {
    const input = path.join(stagingRoot, entry.file);
    if (!(await exists(input))) {
      failures.push(`${entry.key}: staging file not found (${entry.file})`);
      continue;
    }

    try {
      const { bytes, animations } = await optimizeModel(
        io,
        entry,
        defaults,
        stagingRoot,
        productionRoot
      );
      manifest.assets[entry.key] = {
        key: entry.key,
        category: entry.category,
        file: entry.out,
        bytes,
        animations,
      };
      totalBytes += bytes;
      const clipLabel = animations.length > 0 ? `  (${animations.length} clips: ${animations.join(', ')})` : '';
      console.log(`✔ ${entry.key.padEnd(24)} ${kb(bytes).padStart(10)}${clipLabel}`);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }

  if (failures.length > 0) {
    console.error('\nPalisade asset pipeline failed:');
    for (const failure of failures) {
      console.error(`  ✘ ${failure}`);
    }
    process.exit(1);
  }

  const manifestPath = path.join(productionRoot, 'manifest.json');
  await ensureDir(manifestPath);
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  await copyDir(productionRoot, publicRoot);
  console.log(
    `\nWrote ${Object.keys(manifest.assets).length} asset(s) (${kb(totalBytes)}) to production and public.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
