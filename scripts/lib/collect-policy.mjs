// What the daily collection may change. Used by .claude/hooks/guard.mjs twice:
//   - checkChange: on every file write and shell command while the agent works;
//   - checkRawDiff: on `git push`, over everything the push would add to origin/main.
// See docs/collection.md.

// New files only: existing events and reports are never edited by the collection (event ids are permanent,
// and checked facts should not be overwritten without a person looking).
const NEW_ONLY = [
  /^data\/events\/\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.yaml$/,
  /^data\/reports\/\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.yaml$/,
];
// New or existing: tool profiles. A run updates tracked tools (numbers, pricing, current model) and may add a
// few new ones; screenshots stay with a person (they need a local Chrome and screenshots.json).
const TOOL = /^data\/tools\/[a-z0-9]+(-[a-z0-9]+)*\.yaml$/;
// Existing files only: the vendor-domain map.
const EDIT_ONLY = [
  /^data\/vendors\.yaml$/,
];

export const MAX_FILES = 40;
export const MAX_NEW_TOOLS = 3;

/**
 * @param {string} rel   repo-relative path with forward slashes
 * @param {'A'|'M'|'D'|string} status  A = the file is not on main, M = it is, D = deleted
 * @returns {string|null} why the change is not allowed, or null
 */
export function checkChange(rel, status) {
  if (status === 'A') {
    if (NEW_ONLY.some(re => re.test(rel)) || TOOL.test(rel)) return null;
    if (EDIT_ONLY.some(re => re.test(rel))) return `${rel}: only the existing file may be changed`;
    return `${rel}: the collection may only add data/events/<date>-<slug>.yaml, data/reports/<date>-<slug>.yaml and data/tools/<id>.yaml`;
  }
  if (status === 'M') {
    if (TOOL.test(rel) || EDIT_ONLY.some(re => re.test(rel))) return null;
    if (NEW_ONLY.some(re => re.test(rel))) return `${rel}: existing events and reports are not edited by the collection`;
    return `${rel}: outside the files the collection may change (data/events, data/reports, data/tools, data/vendors.yaml)`;
  }
  if (status === 'D') return `${rel}: the collection never deletes files`;
  return `${rel}: change type ${status} is not allowed`;
}

/** A path the collection may create; one it created in this run (not on main) it may also delete again. */
export const isNewDataPath = rel => NEW_ONLY.some(re => re.test(rel)) || TOOL.test(rel);

/**
 * Checks `git diff --raw --no-renames origin/main...HEAD`: everything a push would add.
 * @returns {string[]} problems; empty when the push may go ahead
 */
export function checkRawDiff(raw) {
  const lines = raw.split('\n').filter(Boolean);
  const problems = [];
  if (lines.length === 0) problems.push('no changes');
  if (lines.length > MAX_FILES) problems.push(`${lines.length} files changed; at most ${MAX_FILES} per run`);
  let newTools = 0;
  for (const line of lines) {
    const m = line.match(/^:(\d{6}) (\d{6}) \S+ \S+ ([A-Z])\d*\t(.+)$/);
    if (!m) { problems.push(`unreadable diff line: ${line}`); continue; }
    const [, , newMode, status, rel] = m;
    if (status === 'A' && TOOL.test(rel)) newTools++;
    if (status !== 'D' && newMode !== '100644') { problems.push(`${rel}: file mode ${newMode}; only plain files are allowed`); continue; }
    const why = checkChange(rel, status);
    if (why) problems.push(why);
  }
  if (newTools > MAX_NEW_TOOLS) problems.push(`${newTools} new tools; at most ${MAX_NEW_TOOLS} per run, propose the rest in the summary`);
  return problems;
}
