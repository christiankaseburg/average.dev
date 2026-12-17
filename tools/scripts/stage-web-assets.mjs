import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

async function main() {
  const [, , rawSrc, rawDest] = process.argv;
  if (!rawSrc || !rawDest) {
    console.error('Usage: node stage-web-assets.mjs <srcDir> <destDir>');
    process.exit(1);
  }

  const srcDir = path.resolve(rawSrc);
  const destDir = path.resolve(rawDest);

  await mkdir(destDir, { recursive: true });

  const existingEntries = await readdir(destDir);
  await Promise.all(
    existingEntries
      .filter((entry) => entry !== '.keep')
      .map((entry) => rm(path.join(destDir, entry), { recursive: true, force: true })),
  );

  const srcEntries = await readdir(srcDir);
  await Promise.all(
    srcEntries.map((entry) =>
      cp(path.join(srcDir, entry), path.join(destDir, entry), { recursive: true, force: true }),
    ),
  );
}

main().catch((err) => {
  console.error('Failed to stage web assets:', err);
  process.exit(1);
});
