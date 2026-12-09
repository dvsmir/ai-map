// PreToolUse hook: keeps unattended runs (the daily collection) to the data files.
// Rules: scripts/lib/guard.mjs and scripts/lib/collect-policy.mjs; why and how: docs/collection.md.
//
// On by default, so a run that is missing its settings is still guarded. To work on the site itself,
// set AI_MAP_DEV=1 in .claude/settings.local.json ("env") or in the environment of that session.
// Exit code 2 blocks the call and shows the reason to Claude. Any error in here also blocks (fails closed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.env.AI_MAP_DEV === '1') process.exit(0);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try {
  const { decide } = await import('../../scripts/lib/guard.mjs');
  const policy = await import('../../scripts/lib/collect-policy.mjs');
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const tmp = [...new Set([path.resolve('/tmp'), path.resolve(os.tmpdir())])];
  // A file "is on main" if origin/main (or main, before the first fetch) has it.
  const inMain = rel => ['origin/main', 'main'].some(ref => {
    try { execFileSync('git', ['-C', root, 'cat-file', '-e', `${ref}:${rel}`], { stdio: 'ignore' }); return true; } catch { return false; }
  });
  // Runs on `git push origin main`, which deploys: the push goes ahead only if this returns null.
  const pushGate = () => {
    const { checkRawDiff } = policy;
    const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
    // The checks below look at HEAD; `git push origin main` sends the branch main. They are the same commit only
    // when HEAD is on main (not detached, e.g. by a rebase that stopped on a conflict).
    let head = '';
    try { head = run('git', ['symbolic-ref', '-q', 'HEAD']).trim(); } catch { /* detached */ }
    if (head !== 'refs/heads/main') return 'HEAD is not on the branch main (detached, or a rebase is in progress); report it in the summary';
    if (run('git', ['status', '--porcelain']).trim()) return 'git status is not clean: commit or remove every change before pushing';
    run('git', ['fetch', 'origin', 'main']);
    const problems = checkRawDiff(run('git', ['diff', '--raw', '--no-renames', 'origin/main...HEAD']));
    if (problems.length) return `the commits to push break the collection rules:\n- ${problems.join('\n- ')}`;
    for (const args of [['run', 'build'], ['test']]) {
      try { run('npm', args); } catch (e) {
        const out = `${e.stdout || ''}${e.stderr || ''}`.trim().split('\n').slice(-25).join('\n');
        return `npm ${args.join(' ')} fails; fix it before pushing:\n${out}`;
      }
    }
    return null;
  };
  const why = decide(input, { root, tmp, inMain, pushGate });
  if (why) {
    process.stderr.write(`Blocked by the collection guard: ${why}\n`);
    process.exit(2);
  }
  process.exit(0);
} catch (e) {
  process.stderr.write(`Collection guard failed, so the call is blocked: ${e?.message || e}\n`);
  process.exit(2);
}
