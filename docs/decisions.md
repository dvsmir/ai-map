# Decisions

Why the project is built the way it is. Newest last. Each entry says what was decided, why, and what
would make us revisit it.

## 2026-12-07: Plain files in git, not SQLite

**Decision.** Store events and tools as YAML files in the repo. The JSON and CSV downloads are
generated at build time.

**Why.**
- The collection pipeline is semi-automated: a bot proposes, a person reviews. A new event file in a
  pull request is easy to read; a changed `.db` file cannot be diffed.
- Git history is the audit trail of who changed what, when and why.
- Astro checks every file against the schema at build time.
- At about 460 rows growing by a few hundred a year, a query engine adds nothing.

**Revisit when** metrics snapshots arrive (phase 7). Even then, SQLite should be a throwaway copy built
in CI from the committed snapshot files, not the source of truth.

## 2026-12-07: One file per event, not one big JSON

**Decision.** `data/events/<id>.yaml`, one event per file. The file name is the id.

**Why.** A single JSON works if only one person edits it and pull requests merge one at a time. Here it
causes trouble:
1. **Parallel pull requests conflict.** Source backfill and weekly collection pull requests are open at
   the same time; new events sort by date, so they all land at the end of the array.
2. **Commas spread every change.** Adding an item to a JSON array also changes the line before it.
3. **Stored counts change on every edit.** The old `meta.counts` block was a guaranteed conflict
   hotspot. Counts are now computed at build time.
4. **Rewriting the file can make huge diffs.** A script that loads and dumps the file can reorder keys.
5. **Hand editing is awkward.** JSON has no comments, quotes need escaping, and the file was 11k lines.

This was proven on 2026-12-07: merging two branches that both added events to the single JSON
conflicted and needed a script (3 duplicates were folded by hand).

**Middle option, if ever needed.** JSONL sorted by id with `merge=union` in `.gitattributes`.

## 2026-12-07: Event ids are permanent

**Decision.** An id is `YYYY-MM-DD-slug` and never changes, even if the date is corrected later.

**Why.** Ids are used in deep links (`/timeline/#<id>`) and in tool pages.

## 2026-12-07: Dedicated repo, mounted under dsmirnov.dev

**Decision.** The project lives in `dvsmir/ai-map`, not in the personal site repo. It deploys its own
assets-only Cloudflare Worker, mounted at `dsmirnov.dev/ai-map` by a Worker route.

**Why.**
- It will hold several products (timeline, tools, later metrics and the map), its own pipeline and
  frequent bot pull requests. None of that belongs in the personal site repo.
- It deploys independently of the main site.

**Cloudflare facts this relies on** (checked against the Cloudflare docs on 2026-12-07):
- A route on the same hostname takes precedence over a custom domain. So `dsmirnov.dev/ai-map*` reaches
  this Worker, and the main site's custom-domain Worker serves everything else unchanged.
- `assets.base_path` (Wrangler 4.148+) serves static files under a URL prefix. The files stay at the root
  of `dist/`; Astro's `base` must match.
- `wrangler deploy` overwrites routes edited in the dashboard when the config has routes. So routes
  live in `wrangler.jsonc`, not in the dashboard.
- The route pattern `/ai-map*` also matches `/ai-mapping`. Avoid main-site paths that start with the
  same name.
- `wrangler deploy --dry-run` warns that routes "will match assets: dist/ai-map*". That warning ignores
  `base_path` and can be disregarded. Wrangler would separately warn if the base path were unreachable.

**Switching to a subdomain.** `wrangler.jsonc` has a `subdomain` environment (`ai.dsmirnov.dev`). Set
the build variable `MOUNT=subdomain` and the deploy command `npx wrangler deploy --env subdomain` in the
Worker's build settings in the Cloudflare dashboard; the build switches Astro's base to `/`.

## 2026-12-07: Tools are files that double as the watchlist

**Decision.** Each tracked tool is `data/tools/<id>.yaml`. It holds the profile (features, pricing,
numbers), what to monitor (`monitor.tier`, `monitor.sources`) and the pages to screenshot. There is no
separate watchlist file.

**Why.** The tools overview and the monitoring list are the same set of things. Events link to tools
by id (`tools: [...]`), matched from names, former names and aliases.

**Rules.**
- Every number has a `source` and an `as_of` date.
- Profiles are written from the vendors' current pages, not from memory. On 2026-12-07 several tools
  had changed since the model's training data: Cursor became Grok Build, Windsurf became Devin Desktop,
  and Jules was shutting down.

## 2026-12-07: Screenshots are captured, not drawn or downloaded

**Decision.** `npm run screenshots` captures each tool's listed public pages with the locally installed
Chrome (`playwright-core`, no browser download).

**Rules.**
- Cookie banners are hidden with CSS, never accepted.
- Sites that block headless browsers (openai.com, chatgpt.com) are skipped, not worked around.
- Each image records its source URL and capture date, shown under it on the tool page.

## 2026-12-08: Tools are grouped as models, agents, UIs and spec-driven frameworks

**Decision.** Every tool profile has a `group`: `model`, `agent`, `ui` or `sdd` (spec-driven development, added the same day). The tools page has one
section and one comparison table per group. Models are tracked per line (Claude Opus, GPT Sol), with
the current version in a `model` block, not one profile per release; releases stay on the timeline.

**Why.** The three kinds answer different questions: how good and how expensive (models), what does
the work and on what terms (agents), what it looks like to run and review agents (UIs). One flat list
mixed them, and a single table had no columns that fit all three.

**Rules.**
- Benchmarks only as the vendor published them for its own model, with `source` and `as_of`;
  names are kept identical across profiles (see `tools.md`).
- UI screenshots can capture one element (`selector`), so a product image can be used instead of
  the whole homepage.

## 2026-12-07: Semi-automated collection (planned; replaced on 2026-12-09 by the daily collection)

**Decision.** A weekly GitHub Action fetches tool sources (guaranteed) and broad discovery feeds,
extracts candidate events with Claude, removes duplicates and opens one pull request. A person
reviews and merges it, and the merge deploys. See `plan.md` (phase 6) and `pipeline-diagram.html`.

## 2026-12-08: "State of" reports are their own collection, not timeline events

**Decision.** Recurring reports on AI adoption (developer surveys, platform usage data, industry
reviews) live in `data/reports/<id>.yaml` and are listed on their own page, `/state-of/`, newest first.

**Why.**
- A report is a snapshot of how things stand, not something that happened. As events they would
  crowd the timeline with a dot per survey.
- Their value is in a few numbers, and each number needs a source. A report can carry findings
  with their own `source` when they come from press coverage of a gated or slide-only report.

**Rules.**
- `url` is the report's own page. Use the publication date; if only coverage dates it, say so in
  `date_note`.
- Note in `notes` when the publisher invests in the companies the report ranks.

**Revisit when** a report's release should also appear on the timeline (then add an event that
links to it rather than moving it).

## 2026-12-09: The timeline is the home page, in one dark "instrument" theme

**Decision.** `/` shows the timeline (filters, plot, event log), with a strip of key figures above
it. `/timeline/` is kept as a page that forwards to `/`, carrying the `#<event id>` with it. The
site has one dark theme: near-black ground, JetBrains Mono for navigation, labels, numbers and
headings, Inter for body text and event titles, one sky-blue accent. The lane colors are the
existing validated dark set. The full definition is in `docs/style.md`.

**Why.** The timeline is the part of AI map nobody else has; the old start page repeated its latest
events and the tools list. Of three directions mocked up (almanac, instrument, chart-first), the dense
dark one suits scanning hundreds of events. Forwarding keeps every deep link already shared working.

## 2026-12-09: Deploy with Cloudflare Workers Builds, not a GitHub Action

**Decision.** The `ai-map` Worker is connected to `dvsmir/ai-map` in the Cloudflare dashboard
(Workers Builds), the same way dsmirnov.dev deploys. Every push to `main` runs `npm run build && npm test`
and then `npx wrangler deploy --env path`; non-production branch builds are off. The GitHub deploy
workflow (`deploy.yml`, never enabled) is removed; `ci.yml` still checks pull requests.

**Why.** One deploy mechanism for both sites, and no Cloudflare API token or account id stored as
GitHub secrets. Routes stay in `wrangler.jsonc`, so the deploy still sets them.

**Watch out.** Workers Builds installs with npm 10 (`npm ci`). A lock file written by npm 11 can leave
out optional peer packages that npm 10 requires (the first build failed on `@emnapi/core` and
`@emnapi/runtime`). Regenerate the lock with `npx npm@10 install --package-lock-only` after
dependency changes.

**Revisit when** the build needs secrets or steps that Workers Builds cannot run.

## 2026-12-09: Daily collection by one scheduled Claude Code task that pushes to main (replaces the weekly plan)

**Decision.** One scheduled Claude Code task (cloud) collects every day, commits to `main` and pushes, which
deploys. No branches, no merge job, no review step. The rules are in `docs/collection.md`.

**Why.** The data has to be current every day without anyone's involvement, and one task is the simplest
setup that does it. Instead of review, the task is boxed in by a hook in this repo. While it works, the hook
allows writes only to new events and reports and to existing tool files, and only an allowlist of commands.
On `git push` it checks everything the push would add (tree clean, only those files, build and tests
pass). Cloudflare runs the build and tests again before deploying. Unchecked events carry
`verification: candidate` so they can be reviewed later.

**Rules.**
- The hook is on by default and turned off per machine with `AI_MAP_DEV=1`, so a misconfigured run is
  still guarded; if the hook fails, the call is blocked.
- Existing events are never edited by the collection. Corrections go through a person.

**Watch out.** The checks live in the same repo the task pushes to; the hook stops the task from changing
them, and nothing else does. A bad day is undone with `git revert`.

**Revisit when** candidates pile up unreviewed, or a bad event reaches the site despite the checks.

## 2026-12-23: A short list of company news pages next to the tool watchlist

**Decision.** `docs/collection.md` has a table, "Company news pages", that the daily run opens in full every day.
It holds companies and standards bodies that belong on the timeline but have no tool profile. Tracked tools keep
their sources in `monitor.sources`; five that had none (Antigravity, Conductor, Devin, JetBrains Air, Kiro) got one.
This amends "Tools are files that double as the watchlist": a company without a profile had no place to be watched.

**Why.** The run missed Warp's Open Factory Spec (2026-12-10). Warp was only in `vendors.yaml`, which lists domains,
not pages to open; the search topics named no specifications; and the bar did not mention them. The same gap hid
Factory's acquisition of AutoComputer and the Antigravity mobile apps (both 2026-12-21).

**Rules.**
- Specifications and standards with a public text or repository pass the bar, even from a single company.
- The summary says how many of the pages were read, so a skipped or stale source is visible.

**Revisit when** the table passes about 25 rows. Then a script should fetch the pages and list new posts.

## 2026-12-26: The daily run looks for reports by name, with a 30-day window

**Decision.** Step 9 of `docs/collection.md` now searches for "State of" reports on every run and checks a table of
publishers that issue them regularly ("Recurring reports"), opening only the rows that are due. Reports published in the
last 30 days count; events keep their window of about two days.

**Why.** The run missed OpenRouter's State of AI 2026 (2026-12-08). The instructions said where a report goes but not to
look for one, OpenRouter had no profile until 2026-12-21, and its announcements blog, the page the profile watches, does
not list the report. Once the two-day window had passed, no later run could add it.

**Rules.**
- Whether a row is due comes from the newest file in `data/reports/`, so the table needs no dates.
- The summary names the reports that were due and what was found.

**Revisit when** the same report is missed twice, or the check takes a noticeable share of the run.
