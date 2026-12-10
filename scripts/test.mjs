// `npm test`: builds the site, then runs every test. The same file in each site repo (dsmirnov.dev, ai-map,
// smirnova.nl); see tests/README.md. `npm test -- --no-build` skips the build for a quick rerun; other arguments
// go to vitest (`npm test -- tests/common.test.ts`).
//
// Both steps run from the project's canonical path. On Windows a path can spell the drive letter either way
// (d:\Projects or D:\Projects). Started through a lowercase one, vitest's runner loads from file:///d:/... while a
// test file's `import 'vitest'` resolves to the real path, file:///D:/..., so Node loads vitest twice and every file
// fails to collect ("Cannot read properties of undefined (reading 'config')"). fs.realpathSync.native gives the
// spelling the file system uses, so the runner and the tests agree.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = fs.realpathSync.native(path.resolve(import.meta.dirname, '..'));
const args = process.argv.slice(2);
const build = !args.includes('--no-build');
const run = (title, cmd, cmdArgs, shell = false) => {
  console.log(`\n── ${title} ──`);
  const r = spawnSync(cmd, cmdArgs, { cwd: root, stdio: 'inherit', shell });
  if (r.status !== 0) {
    console.error(`\n✗ ${title} failed (exit ${r.status ?? r.signal}).`);
    process.exit(r.status || 1);
  }
};

if (build) run('build: npm run build', 'npm', ['run', 'build'], true);
run('tests: vitest run', process.execPath,
  [path.join(root, 'node_modules', 'vitest', 'vitest.mjs'), 'run', ...args.filter(a => a !== '--no-build')]);
