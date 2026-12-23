/**
 * staging -> production -> public pipeline for Christmas Party assets.
 *
 *   yarn nx optimize-assets christmas-party-web
 *
 * Reads the .glb files exported from Blender into assets/christmas_party_assets/staging, optimizes
 * them (dedup, prune, resample, meshopt), validates budgets and required animation clips, writes
 * the result (models + thumbnails + manifest.json only, no .blend files) to the production tier, and
 * mirrors production into apps/christmas-party-web/public/assets/models for Vite to serve.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, reorder, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const CONFIG_PATH = path.resolve(__dirname, '../assets-src/pipeline.config.json');

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;

async function ensureDir(file) {
  await fs.mkdir(path.dirname(file), { recursive: true });
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function optimizeModel(io, entry, config, stagingRoot, productionRoot) {
  const input = path.join(stagingRoot, entry.file);
  const output = path.join(productionRoot, entry.out);
  const document = await io.read(input);
  const root = document.getRoot();

  if (entry.requireClips) {
    const names = new Set(root.listAnimations().map((a) => a.getName()));
    // Per-model override (e.g. reindeer: Idle, Gallop, Dizzy, Cheer); characters use the global list.
    const required = entry.requiredClips ?? config.requiredClips;
    const missing = required.filter((clip) => !names.has(clip));
    if (missing.length > 0) {
      throw new Error(`${entry.key}: missing animation clips: ${missing.join(', ')}`);
    }
    if (root.listSkins().length !== 1) {
      throw new Error(`${entry.key}: expected exactly one skin, found ${root.listSkins().length}`);
    }
  }

  if (entry.requiredNodes) {
    const nodes = new Set(root.listNodes().map((n) => n.getName()));
    const missing = entry.requiredNodes.filter((name) => !nodes.has(name));
    if (missing.length > 0) {
      throw new Error(`${entry.key}: missing nodes: ${missing.join(', ')}`);
    }
  }

  await document.transform(
    dedup(),
    // keepLeaves: empty marker nodes such as the sleigh's Seat / Harness must survive pruning.
    prune({ keepLeaves: true }),
    resample({ tolerance: 1e-3 }),
    reorder({ encoder: MeshoptEncoder })
  );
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
  return { bytes, clips: root.listAnimations().length };
}

async function optimizeThumbnail(entry, stagingRoot, productionRoot) {
  const input = path.join(stagingRoot, entry.file);
  const output = path.join(productionRoot, entry.out);
  await ensureDir(output);
  await sharp(input)
    .resize(entry.size, entry.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ palette: true, quality: 90, compressionLevel: 9 })
    .toFile(output);
  return { bytes: (await fs.stat(output)).size };
}

async function copyDir(from, to) {
  await fs.rm(to, { recursive: true, force: true });
  await fs.mkdir(to, { recursive: true });
  await fs.cp(from, to, { recursive: true });
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const stagingRoot = path.resolve(REPO_ROOT, config.stagingRoot);
  const productionRoot = path.resolve(REPO_ROOT, config.productionRoot);
  const publicRoot = path.resolve(REPO_ROOT, config.publicRoot);

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

  await fs.rm(productionRoot, { recursive: true, force: true });
  const manifest = { version: 1, assets: {} };
  const failures = [];
  let totalBytes = 0;

  for (const entry of config.models) {
    const input = path.join(stagingRoot, entry.file);
    if (!(await exists(input))) {
      failures.push(`${entry.key}: staging file not found (${entry.file})`);
      continue;
    }
    try {
      const { bytes, clips } = await optimizeModel(io, entry, config, stagingRoot, productionRoot);
      manifest.assets[entry.key] = { file: entry.out, type: 'model', bytes };
      totalBytes += bytes;
      console.log(`✔ ${entry.key.padEnd(24)} ${kb(bytes).padStart(10)}${clips ? `  (${clips} clips)` : ''}`);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }

  for (const entry of config.thumbnails) {
    const input = path.join(stagingRoot, entry.file);
    if (!(await exists(input))) {
      failures.push(`${entry.key}: staging file not found (${entry.file})`);
      continue;
    }
    const { bytes } = await optimizeThumbnail(entry, stagingRoot, productionRoot);
    manifest.assets[entry.key] = { file: entry.out, type: 'thumbnail', bytes };
    totalBytes += bytes;
    console.log(`✔ ${entry.key.padEnd(24)} ${kb(bytes).padStart(10)}`);
  }

  if (failures.length > 0) {
    console.error('\nAsset pipeline failed:');
    for (const failure of failures) console.error(`  ✘ ${failure}`);
    process.exit(1);
  }

  await ensureDir(path.join(productionRoot, 'manifest.json'));
  await fs.writeFile(path.join(productionRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await copyDir(productionRoot, publicRoot);
  console.log(`\nWrote ${Object.keys(manifest.assets).length} assets (${kb(totalBytes)}) to production and public.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
