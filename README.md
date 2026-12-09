# AI map

A working map of the AI landscape, published at **dsmirnov.dev/ai-map**:

- **Timeline**: 460+ dated events since the ChatGPT launch (models, coding tools, platforms, funding,
  policy), plotted as dots on a time axis with short labels and a hover card for each event, plus a
  brushable overview, lanes, filters, search and an event log.
- **Tracked tools**: an overview of the AI coding tools I follow and a page per tool with screenshots,
  key features, pricing, sourced numbers and the tool's events from the timeline.
- **State of**: a list of recent "State of" reports on AI adoption (developer surveys, usage data,
  industry reviews) with a few sourced headline findings each.
- **Data**: JSON and CSV downloads generated from the source files.

## How it works

Everything is plain files in git; the site is static (Astro) and served by an assets-only Cloudflare Worker.

```
data/
  events/<id>.yaml       one file per event; id = date + slug, never changes once published
  tools/<id>.yaml        one file per tracked tool: profile, pricing, numbers (with sources), what to monitor
  reports/<id>.yaml      one file per "State of" report: publisher, link, basis, headline findings
  taxonomy.yaml          categories, lanes, event types, verification levels
  screenshots.json       written by `npm run screenshots`
public/screenshots/      captured images, one folder per tool
docs/                    plan, pipeline diagram, decisions
scripts/
  capture-screenshots.mjs  captures each tool's `screenshots:` pages with the local Chrome
  lib/collect-policy.mjs   which data files the daily collection may change
  lib/guard.mjs            the hook rules for unattended runs, used by .claude/hooks/guard.mjs
  migrate-from-json.mjs    one-off import from the original single-file JSON
src/                     Astro pages, layout, styles and the timeline script (d3)
```

The build validates every file against the schema in `src/content.config.ts` (enums come from
`taxonomy.yaml`, tool links must exist, verified events need a source). `npm test` adds cross-file
checks (duplicates, screenshot files, every tool linked from the timeline).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server at http://localhost:4321/ai-map/ |
| `npm run build` | Build to `dist/` (also validates the data) |
| `npm test` | Data and build-output tests |
| `npm run screenshots [-- --tool <id>]` | Re-capture tool screenshots (needs Google Chrome installed) |
| `npm run deploy:dry-run` | Build and check the Cloudflare deploy without uploading |

## Adding things

- **An event**: add `data/events/YYYY-MM-DD-short-slug.yaml` (copy a neighbour). Set `tools: [<id>]`
  if it is about a tracked tool. Use `verification: candidate` until it is checked. The plot labels each
  dot with its product names when they are short; otherwise add `label:` (2-4 words, max 30 characters),
  e.g. `label: "Cursor $900M"` for a funding round.
- **A tool**: add `data/tools/<id>.yaml` (copy `claude-code.yaml`), list 1-3 public pages under
  `screenshots:`, run `npm run screenshots -- --tool <id>`, and tag its events with `tools: [<id>]`.
  Every number needs `source` and `as_of`.
- **A report**: add `data/reports/YYYY-MM-DD-publisher-slug.yaml` (copy a neighbour) with the publication
  date (when only the month is known, use the 1st with `date_precision: month`), the report's own page as `url`, `kind` (survey, usage or analysis), `basis` (sample or data) and
  2-4 findings. Findings come from the report; give a finding its own `source` when it was taken from
  press coverage or the publisher's announcement instead. Note when the publisher invests in the
  companies it covers.

## Hosting

`wrangler.jsonc` has two environments:

- `path` (default): route `dsmirnov.dev/ai-map*` with `assets.base_path: /ai-map`. Routes run before
  the main site's custom domain, so the dsmirnov.dev Worker is not touched.
- `subdomain`: custom domain `ai.dsmirnov.dev`, built with `MOUNT=subdomain`.

Cloudflare Workers Builds deploys every push to `main`: the `ai-map` Worker is connected to this
repo in the Cloudflare dashboard, with build command `npm run build && npm test` and deploy command
`npx wrangler deploy --env path`. To switch to the subdomain, change the deploy command to
`--env subdomain` and set the build variable `MOUNT=subdomain` there. Routes live in code, so edit
them here rather than in the dashboard (a deploy overwrites dashboard routes). GitHub Actions only
runs CI (`ci.yml`).

## Daily collection

One scheduled Claude Code task adds the day's events, commits to `main` and pushes (which deploys). A hook
in `.claude/` keeps it to the data files and checks every push (only allowed files, build and tests pass).
Setup, rules and the task's instructions: [docs/collection.md](docs/collection.md).
Working on the site yourself: set `AI_MAP_DEV=1` in `.claude/settings.local.json`, or the hook blocks edits
outside `data/`.

## Status

Live at https://dsmirnov.dev/ai-map/ since 2026-12-09. Before announcing it: about 145 events have no source and 146 are unchecked
(`verification: knowledge`). Next: source backfill, metrics snapshots (the daily collection is set up, see above).
The plan, diagrams and decisions are in [docs/](docs/README.md).
