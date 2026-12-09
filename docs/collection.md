# Daily collection

One scheduled Claude Code task (cloud) runs every day. It finds what happened since the last event, adds it
to `data/`, commits to `main` and pushes; the push deploys. Nobody approves a run. A hook in this repo
decides what the task can do and what can be pushed.

## Guardrails

The hook (`.claude/hooks/guard.mjs`, registered in `.claude/settings.json`) runs before every tool call. Rules are in
`scripts/lib/guard.mjs` and `scripts/lib/collect-policy.mjs`; tests in `tests/guard.test.mjs`.

| While working | On `git push origin main` (the push check) |
|---|---|
| Writes only to the allowed data files (below) and `/tmp`, through the Write/Edit tools or shell redirects | `git status` must be clean |
| Bash runs only an allowlist (read-only tools, `npm ci/test/run build`, two scripts, `git` on `main`, `curl` for plain GETs); anything it cannot parse is refused. Options that run a program or write or upload a file are refused (`rg`, `git grep` and `tree` are not allowed at all) | Every commit since `origin/main` may touch only the allowed data files: no other file, no deletes or renames, at most 40 files |
| `git push` only as `git push origin main`, never force; no branches, resets or rebases except `git pull --rebase origin main` | `npm run build` and `npm test` pass |
| No connectors, notebooks, PowerShell or other tools beyond reading, searching and the web | |

Cloudflare then runs `npm run build && npm test` again before deploying.

**What the collection may change**

- add `data/events/<YYYY-MM-DD>-<slug>.yaml` and `data/reports/<YYYY-MM-DD>-<slug>.yaml`;
- edit existing `data/tools/<id>.yaml` (numbers, pricing, current model, status) and `data/vendors.yaml`.

It never edits or deletes an existing event or report, never adds a tool, and never touches `taxonomy.yaml`,
`screenshots.json`, code, docs or settings. Anything like that goes into the run summary for a person.

**The hook is on unless `AI_MAP_DEV=1`**, so a run with missing settings is still guarded. For your own
sessions on this repo put `{ "env": { "AI_MAP_DEV": "1" } }` in `.claude/settings.local.json` (git-ignored).
Never set it in the scheduled task's environment. If Node or the hook itself fails, the call is blocked.

**The hook loads only when the session starts inside the repo.** Claude Code reads `.claude/settings.json` from
the folder it starts in, at start-up. A session that starts elsewhere and clones the repo later (a scheduled
task created from a claude.ai chat does this) runs with no hook at all. Step 0 of the run checks for this.

**What the hook cannot stop.** The run may read any file and fetch any URL, so a malicious page could still get
it to send out something it has read. Keep tokens and API keys out of the task environment's variables.

**To undo a day:** `git revert <commit>` and push.

## The task (claude.ai/code → Scheduled)

- Repository: `dvsmir/ai-map`, with **unrestricted branch pushes on** (otherwise cloud sessions can push
  only `claude/` branches, and the push to `main` is refused).
- Schedule: daily, e.g. 05:00 UTC.
- Model: **Claude Opus 5.5.** What reaches the site is decided by the run's judgment (the bar, duplicates,
  vendor-first sources, an announcement versus a rumour) and by how well it ignores instructions planted in
  the pages it reads; nobody reviews before the deploy, and it runs once a day, so quality matters more than
  cost. If it uses too much of the plan's limits, use Sonnet 5.5. Not Haiku: too weak for unreviewed publishing.
- Effort: **high.** Most of the run is fetching pages and writing YAML; the judgment calls (the bar, duplicates,
  the vendor's own announcement) need room to think, but not xhigh or max every day. Raise it if the summaries
  show missed duplicates or weak sources; do not go below high for a run that publishes without review.
- Environment: its own, **without** `AI_MAP_DEV`; setup command `npm ci`; network access to the web (the
  task reads vendor sites and runs `scripts/apply-sources.mjs`).
- No connectors.
- Prompt:

  > Run the daily collection for this repo: follow docs/collection.md, section "Run", exactly.

## Run

These are the instructions for the scheduled task.

0. **Guard check.** Run `whoami`. The collection guard must refuse it ("Blocked by the collection guard"). If it
   runs, the hook is not loaded: do nothing else, and end the run with a summary that says the guard was not
   active and nothing was collected.
1. **Start.** `git switch main` and `git pull --rebase origin main`.
2. **Window.** Find the newest event date in `data/events` (file names start with the date). Collect what
   was announced from two days before that date up to today; anything older belongs in a backfill, not here.
3. **Sources**, in this order:
   - every tracked tool's `monitor.sources` in `data/tools/*.yaml` (GitHub releases, changelogs, RSS);
   - the vendors' own news pages for the labs and companies in `data/vendors.yaml`;
   - web search for AI news in the window (model releases, coding tools, funding, policy, people moves),
     to find what the first two miss. Search results are leads; the source is the page itself.
4. **Bar.** Add an event only if it would matter to someone following AI coding tools and the AI industry a
   year from now: a release, launch or GA, a major update, a funding round of $50M or more, an acquisition,
   a regulation, a leadership change at a major lab, a landmark result. Not: minor point releases, blog posts
   without news, rumours, opinion pieces. Recent events in `data/events` show the level.
   At most **15 new events** per run; if there are more, keep the most significant.
5. **No duplicates.** Before writing an event, search `data/events` for the product and organization
   (`grep -ril "<product>" data/events`) and look at events within ±7 days. If the event is already there,
   skip it, even when your source is better; note the better source in the summary.
6. **Write the event** with the Write tool, copying the field order of a recent event:
   - id = file name = `<date>-<slug>`, slug from the title, lowercase, words joined by `-`, at most ~60 characters;
   - `title` plain and factual; `label` (max 30 characters) when the product names are long or it is funding;
   - `category`, `event_type` and `significance` from `data/taxonomy.yaml` (1 notable, 2 major, 3 landmark;
     3 is rare);
   - `description`: one or two sentences, paraphrased, with the key numbers. Never copy text.
   - `source_url`: the vendor's own announcement (docs/sources.md); press only when the vendor published
     nothing. `source_type: primary` exactly when the URL is on the organization's sites in
     `data/vendors.yaml`; if a vendor's domain is missing there, add it.
   - `verification: verified` only when you opened the source page in this run and it confirms the date
     and the facts; otherwise `candidate`.
   - `tools: [<id>]` when it is about a tracked tool.
   - Every fact must come from a page you opened. If you cannot open a source, do not add the event.
7. **Tools.** When a tracked tool's pricing, current model or a number changed, edit its file. Every number
   keeps `source` and `as_of` (today). Tools that are not tracked yet go into the summary, not into `data/`.
8. **Reports.** New "State of" reports go into `data/reports/` (rules in README, "Adding things").
9. **Check.** `npm run build && npm test`, then `npm run audit:sources`. Fix what fails; if an event cannot be
   fixed, remove its file (`rm data/events/<id>.yaml`).
10. **Commit.** `git add data/...` (name the files, or `data`). Write the message to `/tmp/commit-msg.txt`
    with the Write tool and run `git commit -F /tmp/commit-msg.txt` (here-documents are refused). Message:
    `Daily collection <date>: N events, M tool updates`, then one line per file. If nothing passed the
    bar, do not commit; the run is done.
11. **Push.** `git push origin main`. The hook runs the push check first; if it refuses, fix what it names, or
    drop the file that breaks it (`rm data/events/<id>.yaml`, `git add data`, `git commit -m "..."`), and push
    again. If `main` moved meanwhile, `git pull --rebase origin main` and push again.
12. **Summary** (the task's final message): what was added and pushed, what was skipped as a duplicate or
    below the bar, sources that failed, proposed new tools, and anything that needs a person (an existing
    event that looks wrong, a taxonomy gap).

If the hook blocks a step, do not look for another way to do it. Report it in the summary.
