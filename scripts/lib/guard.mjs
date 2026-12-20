// Decides whether an unattended agent (the daily collection) may run a tool call.
// Used by the PreToolUse hook in .claude/hooks/guard.mjs; tested in tests/guard.test.ts.
//
// - Writes (Write, Edit, MultiEdit, shell redirects) go only to the data files in collect-policy.mjs, or to /tmp.
// - Bash runs only an allowlist of commands; anything it cannot parse is refused.
// - git works on main only: commit, pull --rebase, and push to origin main (never force). A push first passes
//   ctx.pushGate (in the hook): clean tree, only allowed data files changed, build and tests pass.
// - Other tools: read-only and web tools are allowed; everything else (MCP connectors, notebooks, ...) is refused.
import path from 'node:path';
import { checkChange, isNewDataPath } from './collect-policy.mjs';

const ALLOWED_TOOLS = new Set([
  'Read', 'Glob', 'Grep', 'LS', 'WebFetch', 'WebSearch', 'ToolSearch',
  'TodoWrite', 'TodoRead', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskUpdate', 'TaskOutput', 'Task', 'Agent',
]);
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit']);

/**
 * @param {{tool_name: string, tool_input: any, cwd?: string}} input  the hook's JSON input
 * @param {{root: string, tmp: string[], inMain: (rel: string) => boolean, pushGate: () => string|null}} ctx
 * @returns {string|null} the reason to refuse, or null to allow
 */
export function decide(input, ctx) {
  const tool = input.tool_name;
  if (ALLOWED_TOOLS.has(tool)) return null;
  if (WRITE_TOOLS.has(tool)) return checkWrite(input.tool_input?.file_path, input.cwd || ctx.root, ctx);
  if (tool === 'Bash') return checkBash(String(input.tool_input?.command ?? ''), input.cwd || ctx.root, ctx);
  return `${tool} is not available in the collection run (see docs/collection.md)`;
}

// ---------- paths ----------

function inside(dir, p) {
  const r = path.relative(dir, p);
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
}

const relOf = (abs, ctx) => path.relative(ctx.root, abs).split(path.sep).join('/');

export function checkWrite(file, cwd, ctx) {
  if (!file) return 'no file path';
  if (/[*?$~`]/.test(file)) return `${file}: wildcards, variables and ~ are not allowed in write paths`;
  const abs = path.resolve(cwd, file);
  if (ctx.tmp.some(t => inside(t, abs))) return null;
  if (!inside(ctx.root, abs)) return `${file}: outside the repo; only the data files and /tmp may be written`;
  const rel = relOf(abs, ctx);
  const why = checkChange(rel, ctx.inMain(rel) ? 'M' : 'A');
  return why && `${why} (docs/collection.md)`;
}

function checkRemove(file, cwd, ctx) {
  if (/[*?$~`]/.test(file)) return `rm ${file}: wildcards, variables and ~ are not allowed`;
  const abs = path.resolve(cwd, file);
  if (ctx.tmp.some(t => inside(t, abs) && t !== abs)) return null;
  if (!inside(ctx.root, abs)) return `rm ${file}: only files in /tmp or new data files from this run`;
  const rel = relOf(abs, ctx);
  if (isNewDataPath(rel) && !ctx.inMain(rel)) return null;
  return `rm ${file}: only new event, report or tool files from this run may be removed`;
}

// ---------- shell parsing ----------

/** Splits a command line into simple commands ({words, redirs}), plus the $(...) inside it. Throws on what it refuses. */
export function parse(cmd) {
  const segs = [];
  const subs = [];
  let words = [];
  let redirs = [];
  let w = null;
  let i = 0;
  const add = s => { w = (w ?? '') + s; };
  const pushWord = () => { if (w !== null) { words.push(w); w = null; } };
  const endSeg = () => { pushWord(); if (words.length || redirs.length) segs.push({ words, redirs }); words = []; redirs = []; };

  const readSub = start => { // start: index after "$("
    let depth = 1; let j = start; let q = null;
    for (; j < cmd.length; j++) {
      const c = cmd[j];
      if (q) { if (c === q) q = null; else if (c === '\\' && q === '"') j++; continue; }
      if (c === "'" || c === '"') q = c;
      else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) break;
    }
    if (j >= cmd.length) throw new Error('unbalanced $(');
    subs.push(cmd.slice(start, j));
    return j + 1;
  };
  const dollar = j => {
    if (cmd[j + 1] === '(') {
      if (cmd[j + 2] === '(') throw new Error('arithmetic $(( )) is not allowed');
      add('$SUB'); return readSub(j + 2);
    }
    throw new Error('shell variables ($NAME) are not allowed; write values out');
  };
  // reads one word after a redirect operator
  const readTarget = j => {
    while (cmd[j] === ' ' || cmd[j] === '\t') j++;
    const saved = w; w = null;
    const stop = new Set([' ', '\t', '\n', ';', '&', '|', '<', '>', '(', ')']);
    while (j < cmd.length && !stop.has(cmd[j])) {
      const c = cmd[j];
      if (c === "'") { const k = cmd.indexOf("'", j + 1); if (k < 0) throw new Error('unbalanced quote'); add(cmd.slice(j + 1, k)); j = k + 1; }
      else if (c === '"') { const k = cmd.indexOf('"', j + 1); if (k < 0) throw new Error('unbalanced quote'); const s = cmd.slice(j + 1, k); if (/[$`]/.test(s)) throw new Error('variables are not allowed in redirect targets'); add(s); j = k + 1; }
      else if (c === '$' || c === '`') throw new Error('variables are not allowed in redirect targets');
      else { add(c); j++; }
    }
    if (w === null) throw new Error('redirect without a target');
    const t = w; w = saved; return [t, j];
  };

  while (i < cmd.length) {
    const c = cmd[i];
    if (c === "'") {
      const k = cmd.indexOf("'", i + 1);
      if (k < 0) throw new Error('unbalanced quote');
      add(cmd.slice(i + 1, k)); i = k + 1; continue;
    }
    if (c === '"') {
      let j = i + 1; let s = '';
      while (j < cmd.length && cmd[j] !== '"') {
        const d = cmd[j];
        if (d === '\\' && j + 1 < cmd.length) { s += cmd[j + 1]; j += 2; continue; }
        if (d === '`') throw new Error('backticks are not allowed; use $(...)');
        if (d === '$') { add(s); s = ''; j = dollar(j); continue; }
        s += d; j++;
      }
      if (j >= cmd.length) throw new Error('unbalanced quote');
      add(s); i = j + 1; continue;
    }
    if (c === '\\') {
      if (cmd[i + 1] === '\n') { i += 2; continue; }
      add(cmd[i + 1] ?? ''); i += 2; continue;
    }
    if (c === '`') throw new Error('backticks are not allowed; use $(...)');
    if (c === '$') { i = dollar(i); continue; }
    if (c === ' ' || c === '\t') { pushWord(); i++; continue; }
    if (c === '#' && w === null) { const k = cmd.indexOf('\n', i); i = k < 0 ? cmd.length : k; continue; }
    if (c === '\n' || c === ';') { endSeg(); i++; continue; }
    if (c === '&' && cmd[i + 1] === '&') { endSeg(); i += 2; continue; }
    if (c === '|') { endSeg(); i += cmd[i + 1] === '|' ? 2 : 1; continue; }
    if (c === '&' && cmd[i + 1] === '>') {
      pushWord(); let j = i + 2; if (cmd[j] === '>') j++;
      const [t, k] = readTarget(j); redirs.push(t); i = k; continue;
    }
    if (c === '&') throw new Error('background jobs (&) are not allowed');
    if (c === '>') {
      if (w !== null && /^\d+$/.test(w)) w = null; else pushWord(); // "2>" names a file descriptor
      let j = i + 1;
      if (cmd[j] === '>' || cmd[j] === '|') j++;
      if (cmd[j] === '&') { j++; while (/\d/.test(cmd[j] ?? '')) j++; if (cmd[j] === '-') j++; i = j; continue; } // 2>&1
      const [t, k] = readTarget(j); redirs.push(t); i = k; continue;
    }
    if (c === '<') {
      if (cmd[i + 1] === '<') throw new Error('here-documents are not allowed; write the text to a file in /tmp with the Write tool');
      if (cmd[i + 1] === '(') throw new Error('process substitution is not allowed');
      pushWord(); const [, k] = readTarget(i + 1); i = k; continue; // input redirect: reading is fine
    }
    if (c === '(' || c === ')') throw new Error('subshells are not allowed');
    if ((c === '{' || c === '}') && w === null && (cmd[i + 1] === ' ' || cmd[i + 1] === undefined || cmd[i + 1] === '\n' || cmd[i + 1] === ';')) throw new Error('command groups are not allowed');
    add(c); i++;
  }
  endSeg();
  return { segs, subs };
}

// ---------- commands ----------

// Commands that only read, whatever their options. Not here on purpose, because an option runs a program or
// writes a file: rg (--pre, --hostname-bin), tree (-o), git grep (-O). uniq, sort, file, date and curl are
// checked below.
const READERS = new Set([
  'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'egrep', 'fgrep', 'cut', 'tr', 'diff', 'cmp',
  'stat', 'basename', 'dirname', 'realpath', 'pwd', 'echo', 'printf', 'true', 'false', 'test', '[', 'which',
  'jq', 'comm', 'nl', 'column', 'du', 'sleep',
]);

function checkCommand({ words, redirs }, state, ctx) {
  for (const t of redirs) {
    if (t === '/dev/null') continue;
    const why = checkWrite(t, state.cwd, ctx);
    if (why) return `redirect to ${why}`;
  }
  if (!words.length) return null;
  const [cmd, ...args] = words;
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd)) return 'setting environment variables in a command is not allowed';
  if (cmd.includes('/')) return `${cmd}: run commands by name, not by path`;

  if (READERS.has(cmd)) return null;
  switch (cmd) {
    case 'cd': {
      const to = args[0];
      if (!to || /[$~`*]/.test(to)) return 'cd needs a plain directory';
      state.cwd = path.resolve(state.cwd, to); return null;
    }
    case 'sort':
      if (args.some(a => /^--co/.test(a))) return 'sort --compress-program runs a program; not allowed';
      return args.some(a => a === '-o' || a.startsWith('--output') || /^-[a-zA-Z]*o/.test(a)) ? 'sort -o writes a file; use the Write tool' : null;
    case 'uniq': {
      // uniq [OPTION]... [INPUT [OUTPUT]]: a second file name is written to
      let files = 0;
      for (let k = 0; k < args.length; k++) {
        if (/^-[fsw]$/.test(args[k])) { k++; continue; } // options that take a number
        if (args[k].startsWith('-') && args[k] !== '-') continue;
        files++;
      }
      return files > 1 ? 'uniq INPUT OUTPUT writes a file; give it at most one input' : null;
    }
    case 'file':
      return args.some(a => /^(-[a-zA-Z]*C|--compile)/.test(a)) ? 'file -C writes a file; not allowed' : null;
    case 'date':
      return args.some(a => /^(-[uR]*s|--s)/.test(a)) ? 'date: reading the date only, not setting it' : null;
    case 'sed':
      // printing a line range is fine; sed scripts can also write files and run commands
      if (args.length >= 2 && args[0] === '-n' && /^(\d+|\$)(,(\d+|\$))?p$/.test(args[1])) return null;
      return "sed is limited to `sed -n 'A,Bp' <file>`; use the Read, Grep and Edit tools";
    case 'find': {
      const bad = args.find(a => /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/.test(a));
      return bad ? `find ${bad} is not allowed` : null;
    }
    case 'curl': {
      // Plain GET requests to http(s) URLs, piped into grep or jq (sitemaps, feeds, release lists). Every other
      // option is refused: they can write files (-o), read files and send them (-d @f, -F, -T, -H @f, -K),
      // or change the method. Reading pages is WebFetch's job.
      if (args.some(a => a.includes('$SUB'))) return 'curl: no $(...) in its arguments';
      let urls = 0;
      for (let k = 0; k < args.length; k++) {
        const a = args[k];
        if (/^-[sSLfIiv]+$/.test(a) || /^--(silent|show-error|location|fail|fail-with-body|compressed|head|include|verbose)$/.test(a)) continue;
        if (/^--(max-time|connect-timeout|retry)=\d+$/.test(a)) continue;
        if (/^(-m|--max-time|--connect-timeout|--retry)$/.test(a)) {
          if (!/^\d+$/.test(args[k + 1] ?? '')) return `curl ${a} needs a number`;
          k++; continue;
        }
        if (a.startsWith('-')) return `curl ${a} is not allowed: plain GET requests only (-s, -S, -L, -f, -I, -i, --compressed, -m N)`;
        if (!/^https?:\/\/\S+$/.test(a)) return `curl ${a}: only http(s) URLs`;
        urls++;
      }
      return urls ? null : 'curl needs a URL';
    }
    case 'rm': {
      const files = args.filter(a => !a.startsWith('-'));
      if (args.some(a => a.startsWith('-') && a !== '-f')) return 'rm takes files only (no -r)';
      for (const f of files) { const why = checkRemove(f, state.cwd, ctx); if (why) return why; }
      return files.length ? null : 'rm without files';
    }
    case 'mkdir': {
      for (const d of args.filter(a => a !== '-p')) {
        if (d.startsWith('-') || /[$~`*]/.test(d)) return `mkdir ${d}: not allowed`;
        const abs = path.resolve(state.cwd, d);
        if (!ctx.tmp.some(t => inside(t, abs))) return `mkdir ${d}: only inside /tmp`;
      }
      return null;
    }
    case 'node': {
      const script = args[0] && path.resolve(state.cwd, args[0]);
      if (script === path.join(ctx.root, 'scripts', 'audit-sources.mjs')) return null;
      if (script === path.join(ctx.root, 'scripts', 'apply-sources.mjs')) {
        return args.includes('--write') ? 'apply-sources.mjs --write edits existing events; run the dry run and write the new event files yourself' : null;
      }
      return 'node runs only scripts/audit-sources.mjs and scripts/apply-sources.mjs (dry run)';
    }
    case 'npm': return checkNpm(args);
    case 'git': return checkGit(args, ctx);
    default:
      return `${cmd} is not on the collection's command list (docs/collection.md)`;
  }
}

function checkNpm(args) {
  const s = args.join(' ');
  if (/^(ci|test|ls|run build|run test|run check)$/.test(s)) return null;
  if (/^run audit:sources( -- .*)?$/.test(s)) return null;
  return `npm ${s}: only npm ci, npm test and npm run build|test|check|audit:sources`;
}

const MAIN_REFS = new Set(['main', 'HEAD:main', 'main:main', 'refs/heads/main', 'HEAD:refs/heads/main']);
// Not here: grep (-O runs a program on the matching files) and fetch (checked below).
const READ_GIT = new Set(['status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'ls-tree', 'blame', 'shortlog', 'describe', 'cat-file', 'merge-base', 'rev-list']);

function checkGit(args, ctx) {
  const [sub, ...rest] = args;
  if (!sub) return null;
  if (sub.startsWith('-')) return 'git options before the subcommand (-c, -C, --git-dir, ...) are not allowed';
  if (READ_GIT.has(sub)) return rest.some(a => /^--(output|ext-diff|upload-pack|exec)(=|$)/.test(a)) ? `git ${sub}: option not allowed` : null;
  const paths = rest.filter(a => !a.startsWith('-'));
  switch (sub) {
    case 'grep':
      return 'git grep is not allowed (its -O option runs a program); use grep or the Grep tool';
    case 'fetch':
      // From origin only: no other URLs, and no refspecs or --update-head-ok that move local branches.
      if (rest.some(a => a.startsWith('-') && !/^(-q|--quiet|--prune|--unshallow|--depth=\d+|--deepen=\d+)$/.test(a))) {
        return 'git fetch: only git fetch origin [main], optionally with --depth=N or --unshallow';
      }
      return paths.length === 0 || (paths[0] === 'origin' && (paths.length === 1 || (paths.length === 2 && paths[1] === 'main')))
        ? null : 'git fetch: only from origin (git fetch origin main)';
    case 'remote':
      return rest.every(a => a === '-v') ? null : 'git remote: listing only';
    case 'branch':
      return rest.every(a => /^(-a|-r|-v|-vv|--list|--show-current)$/.test(a))
        ? null : 'git branch: listing only; the collection works on main';
    case 'add':
      if (rest.some(a => a.startsWith('-') && a !== '--')) return 'git add: name the files (git add data/...)';
      return paths.length && paths.every(p => p === 'data' || p.startsWith('data/')) ? null : 'git add: only paths under data/';
    case 'restore':
      return paths.length && paths.every(p => p.startsWith('data/')) && rest.every(a => !a.startsWith('-') || a === '--staged' || a === '--')
        ? null : 'git restore: only paths under data/';
    case 'commit': {
      const ok = /^(-m|-F|--message(=.*)?|--file(=.*)?|-a|--all|-q|--quiet|--amend|--no-edit)$/;
      const bad = rest.find((a, k) => a.startsWith('-') && !ok.test(a) && !/^-m./.test(a));
      return bad ? `git commit ${bad} is not allowed` : null;
    }
    case 'switch':
    case 'checkout':
      return rest.length === 1 && rest[0] === 'main' ? null : `git ${sub}: the collection works on main only`;
    case 'pull':
      return /^--(rebase|ff-only)( origin main)?$/.test(rest.join(' ')) ? null : 'git pull: only git pull --rebase origin main';
    case 'push': {
      if (rest.length !== 2 || rest[0] !== 'origin' || !MAIN_REFS.has(rest[1])) return 'push as: git push origin main (no flags, never force)';
      return ctx.pushGate ? ctx.pushGate() : 'push check is not available';
    }
    default:
      return `git ${sub} is not allowed in the collection run`;
  }
}

export function checkBash(command, cwd, ctx, depth = 0) {
  if (depth > 3) return 'too many nested $(...)';
  let parsed;
  try { parsed = parse(command); } catch (e) { return `Bash: ${e.message}`; }
  for (const sub of parsed.subs) {
    const why = checkBash(sub, cwd, ctx, depth + 1);
    if (why) return why;
  }
  const state = { cwd };
  for (const seg of parsed.segs) {
    const why = checkCommand(seg, state, ctx);
    if (why) return `Bash: ${why}`;
  }
  return null;
}
