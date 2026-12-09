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
// Existing files only: tool profiles (numbers, pricing, current model) and the vendor-domain map.
// New tools are proposed in the run summary, not added (they need screenshots, which need a local Chrome).
const EDIT_ONLY = [
  /^data\/tools\/[a-z0-9]+(-[a-z0-9]+)*\.yaml$/,
  /^data\/vendors\.yaml$/,
];

export const MAX_FILES = 40;

/**
 * @param {string} rel   repo-relative path with forward slashes
 * @param {'A'|'M'|'D'|string} status  A = the file is not on main, M = it is, D = deleted
 * @returns {string|null} why the change is not allowed, or null
 */
export function checkChange(rel, status) {
  if (status === 'A') {
    if (NEW_ONLY.some(re => re.test(rel))) return null;
    if (EDIT_ONLY.some(re => re.test(rel))) return `${rel}: only existing tool files may be changed; propose new tools in the run summary instead`;
    return `${rel}: the collection may only add data/events/<date>-<slug>.yaml and data/reports/<date>-<slug>.yaml`;
  }
  if (status === 'M') {
    if (EDIT_ONLY.some(re => re.test(rel))) return null;
    if (NEW_ONLY.some(re => re.test(rel))) return `${rel}: existing events and reports are not edited by the collection`;
    return `${rel}: outside the files the collection may change (data/events, data/reports, data/tools, data/vendors.yaml)`;
  }
  if (status === 'D') return `${rel}: the collection never deletes files`;
  return `${rel}: change type ${status} is not allowed`;
}

/** A new file the collection created in this run (it may delete or rewrite it again). */
export const isNewDataPath = rel => NEW_ONLY.some(re => re.test(rel));

/**
 * Checks `git diff --raw --no-renames origin/main...HEAD`: everything a push would add.
 * @returns {string[]} problems; empty when the push may go ahead
 */
export function checkRawDiff(raw) {
  const lines = raw.split('\n').filter(Boolean);
  const problems = [];
  if (lines.length === 0) problems.push('no changes');
  if (lines.length > MAX_FILES) problems.push(`${lines.length} files changed; at most ${MAX_FILES} per run`);
  for (const line of lines) {
    const m = line.match(/^:(\d{6}) (\d{6}) \S+ \S+ ([A-Z])\d*\t(.+)$/);
    if (!m) { problems.push(`unreadable diff line: ${line}`); continue; }
    const [, , newMode, status, rel] = m;
    if (status !== 'D' && newMode !== '100644') { problems.push(`${rel}: file mode ${newMode}; only plain files are allowed`); continue; }
    const why = checkChange(rel, status);
    if (why) problems.push(why);
  }
  return problems;
}
