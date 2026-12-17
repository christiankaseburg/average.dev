import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

function main() {
  const cwd = process.cwd();
  const outDir = path.resolve(cwd, '../../dist/apps/pip-desktop');
  mkdirSync(outDir, { recursive: true });

  const env = { ...process.env };
  const args = ['build'];

  if (process.platform === 'win32') {
    args.push('-ldflags=-H windowsgui', '-o', path.join(outDir, 'pip-desktop.exe'), '.');
  } else {
    if (process.platform === 'darwin') {
      env.CGO_ENABLED = '1';
      env.MACOSX_DEPLOYMENT_TARGET = env.MACOSX_DEPLOYMENT_TARGET || '14.0';
    }
    args.push('-o', path.join(outDir, 'pip-desktop'), '.');
  }

  const res = spawnSync('go', args, {
    cwd,
    env,
    stdio: 'inherit',
  });

  if (res.error) {
    console.error('Failed to invoke go build:', res.error);
    process.exit(1);
  }
  process.exit(res.status ?? 1);
}

main();
