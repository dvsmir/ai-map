# AI map

A working map of the AI landscape, live at **[dsmirnov.dev/ai-map](https://dsmirnov.dev/ai-map/)**:

- **Timeline**: 600+ dated events since the ChatGPT launch (models, coding tools, platforms, funding,
  policy, people), plotted as dots on a time axis in lanes, with filters, search, a popup per event and
  an event log with the full record.
- **Tracked tools**: 50+ AI coding tools, agents and model lines, each with a page of key features,
  pricing, sourced numbers, screenshots and its events from the timeline.
- **State of**: recent "State of" reports on AI adoption (developer surveys, usage data, industry
  reviews) with a few sourced headline findings each.
- **Data**: JSON and CSV downloads of everything, generated on every build.

It is updated daily by a scheduled agent (see [Daily collection](#daily-collection)).

## Data quality

Every event links to its source, preferably the vendor's own announcement, and carries a verification
level that the site shows next to it: `verified` (checked against the source), `candidate` (added by the
daily collection), and the older `partially_verified`, `secondary` and `knowledge` levels from the first,
hand-compiled version. About 100 of those older events still have no source; check the verification of an
entry before citing it. Rules: [docs/sources.md](docs/sources.md).

Found a mistake or a missing event? Open an issue with a link to the source.

## Run it locally

Needs Node 24 (the version CI uses).

```
npm ci
npm run dev        # http://localhost:4321/ai-map/
```

If you use Claude Code in this repo: a hook (below) limits every session to the data files unless
`AI_MAP_DEV=1` is set. Put `{ "env": { "AI_MAP_DEV": "1" } }` in `.claude/settings.local.json`.

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Build to `dist/`; also validates every data file against the schema |
| `npm test` | Builds the site, then runs every test: cross-file data checks, build-output and hook tests |
| `npm run audit:sources` | Count events without a vendor source, per vendor |
| `npm run screenshots [-- --tool <id>]` | Re-capture tool screenshots (needs Google Chrome) |
| `npm run deploy:dry-run` | Build and check the Cloudflare deploy without uploading |

## How it works

Everything is plain files in git; the site is static ([Astro](https://astro.build), d3 for the
timeline) and served by an assets-only Cloudflare Worker.

```
data/
  events/<id>.yaml       one file per event; id = date + slug, never changes once published
  tools/<id>.yaml        one file per tracked tool: profile, pricing, numbers with sources, what to monitor
  reports/<id>.yaml      one file per "State of" report: publisher, link, basis, headline findings
  taxonomy.yaml          categories, lanes, event types, verification levels
  vendors.yaml           which sites count as each organization's own (official sources)
  screenshots.json       written by `npm run screenshots`
public/screenshots/      captured images, one folder per tool
src/                     Astro pages, layout, styles and the timeline script
scripts/
  capture-screenshots.mjs  captures each tool's `screenshots:` pages with the local Chrome
  apply-sources.mjs        checks vendor pages (publish date, title) and sets them as event sources
  audit-sources.mjs        reports events without a vendor source
  lib/                     shared helpers, the collection policy and the hook rules
tests/                   data, sources, build-output and hook tests (vitest); tests/README.md, same setup as dsmirnov.dev and smirnova.nl
.claude/                 the hook that guards unattended Claude Code runs
docs/                    specs, decisions and the collection instructions
```

The build validates every file against the schema in `src/content.config.ts` (enums come from
`taxonomy.yaml`, tool links must exist, verified events need a source). `npm test` adds cross-file
checks: likely duplicates, official-source flags, screenshot files, every tool linked from the timeline.

## Adding things

- **An event**: add `data/events/YYYY-MM-DD-short-slug.yaml` (copy a neighbour). Set `tools: [<id>]`
  if it is about a tracked tool. Use `verification: candidate` until it is checked. The plot labels each
  dot with its product names when they are short; otherwise add `label:` (2-4 words, max 30 characters),
  e.g. `label: "Cursor $900M"` for a funding round.
- **A tool**: add `data/tools/<id>.yaml` (copy `claude-code.yaml`), list 1-3 public pages under
  `screenshots:`, run `npm run screenshots -- --tool <id>`, and tag its events with `tools: [<id>]`.
  Every number needs `source` and `as_of`.
- **A report**: add `data/reports/YYYY-MM-DD-publisher-slug.yaml` (copy a neighbour) with the
  publication date (when only the month is known, use the 1st with `date_precision: month`), the
  report's own page as `url`, `kind` (survey, usage or analysis), `basis` (sample or data) and 2-4
  findings. Findings come from the report; give a finding its own `source` when it was taken from press
  coverage or the publisher's announcement instead. Note when the publisher invests in the companies it
  covers.

Then run `npm run build && npm test`.

## Daily collection

A scheduled Claude Code task runs every morning: it looks for news since the latest event, adds new
events and tool updates with their sources, commits to `main` and pushes, which deploys. Nobody approves
a run, so a hook in `.claude/` boxes it in: it may only add events and reports and edit existing tool
files, it may only run an allowlist of commands, and a push goes through only when the commits touch
nothing else and the build and tests pass. Setup, rules and the task's instructions:
[docs/collection.md](docs/collection.md).

## Hosting

Cloudflare Workers Builds deploys every push to `main` (build `npm run build && npm test`, deploy
`npx wrangler deploy --env path`). `wrangler.jsonc` has two environments:

- `path` (default): route `dsmirnov.dev/ai-map*` with `assets.base_path: /ai-map`. Routes run before
  the main site's custom domain, so the dsmirnov.dev Worker is not touched.
- `subdomain`: custom domain `ai.dsmirnov.dev`, built with `MOUNT=subdomain`.

Routes live in code; a deploy overwrites routes set in the dashboard. GitHub Actions runs CI only
(`ci.yml`).

## Docs

[docs/](docs/README.md) has the specs (timeline, tools, sources, style), the decision log with the
reasons behind storage, hosting and the collection, and the original plan.

## License

- **Code** (everything outside `data/` and `public/screenshots/`): [MIT](LICENSE).
- **Data** (`data/`: events, tool profiles, reports, and the JSON/CSV downloads built from them):
  [CC BY 4.0](data/LICENSE). Credit it as "AI map by Dmitrii Smirnov, dsmirnov.dev/ai-map".
  Event descriptions are paraphrased; the facts come from the linked sources.
- **Not covered:** the product screenshots in `public/screenshots/` show other companies' products
  and belong to their owners; product names and logos are their owners' trademarks.
