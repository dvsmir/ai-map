# AI world map: plan for a dedicated repo, published under dsmirnov.dev

> **Status (2026-12-07).** Done: repo and hosting config (phase 0, not deployed yet), data model and
> migration (1), timeline, hub and data pages (3), tools overview with 8 tools (4), CI and a deploy
> workflow that is off until enabled (5). Open: proving the mount on Cloudflare (rest of 0), source
> backfill (2), weekly collection (6), metrics and the map view (7). Open questions at the end still apply,
> except 2 (repo name: `ai-map`; mount: `/ai-map`) and 6 (the first 8 tools were picked from the timeline).

## Where things stand

- `data/ai_landscape_timeline.json` (and the same data as `.csv`): 460 hand-compiled events from
  2021-06 to 2026-12, with an embedded schema covering 21 categories, 15 event types and 4
  verification levels.
- `index.html`: a single-file d3 page showing a swimlane timeline, filters and an event log. It loads
  d3 from cdnjs.
- Data quality: 145 events have no `source_url`, and 146 are `verification: knowledge` (written from
  memory, unchecked).
- dsmirnov.dev: a static Astro 5 site deployed as an assets-only Cloudflare Worker by running
  `npm run deploy` by hand. The repo is `dvsmir/dsmirnov.dev`. `wrangler.jsonc` attaches
  `dsmirnov.dev` and `www.dsmirnov.dev` as custom domains.
- `suggestion.md` describes a tools-and-metrics view. This plan now covers both the timeline and a
  tools overview, with metrics later (phase 7).

## Decisions

| Question | Decision | Why |
|---|---|---|
| Repo | **Dedicated repo** (working name `dvsmir/ai-map`) | It will hold several products (timeline, tools overview, later the map and metrics), its own pipeline and frequent bot pull requests. None of that belongs in the personal site repo. |
| Hosting | **Its own assets-only Cloudflare Worker**, mounted at `dsmirnov.dev/ai-map` by a Worker route | It deploys independently of the main site. Cloudflare runs a route before a custom domain on the same hostname, so the main site needs no change apart from a link. |
| Where it's mounted | **Configurable**: path (`dsmirnov.dev/ai-map`) or subdomain (`ai.dsmirnov.dev`), chosen in the Worker's build settings | See "Repo and hosting". You can switch without touching code. |
| Storage | **Text files in git, no SQLite** | Changes can be reviewed in pull requests, git history is the audit trail, and the schema is checked at build time. |
| File layout | One YAML file per event, **one YAML file per tool** | Bot pull requests add files and rarely conflict. Tools now need a full profile for the overview, so a single file per tool is easier to edit than one long list. |
| Watchlist | A `monitor` field in each tool file, not a separate list | The tools overview and the monitoring list are the same set of things. One file per tool keeps them in step. |
| CSV and JSON | Generated at build time, not edited | One source of truth. Both stay available as downloads. |
| When SQLite comes in | Phase 7 (metrics time series), as a working copy built from the files | Monthly numeric snapshots are the first data that needs real queries. |

## Repo and hosting

### Repo layout

```
ai-map/
  data/
    events/<id>.yaml           # timeline
    tools/<id>.yaml            # tools overview + what to monitor
    taxonomy.yaml              # categories, event types, lanes, labels, colors
    snapshots/YYYY-MM.json     # phase 7
  pipeline/
    sources.yaml               # discovery feeds (beyond tool-specific sources)
    state.json                 # last-seen items, page hashes
    collect/ extract/ dedupe/  # scripts run by the weekly Action
  site/                        # Astro project (or repo root, if simpler)
    src/pages/                 # /, /timeline, /tools, /tools/[id], /data, later /map
  .github/workflows/
    ci.yml  collect.yml  snapshot.yml   # deploys: Cloudflare Workers Builds, not an Action
  wrangler.jsonc
```

The site reads `data/` through Astro content collections with a schema, so a bad file fails the
build.

### Sections of the site

| Path (under the mount) | What | Phase |
|---|---|---|
| `/` | Hub: what's new this week, links to sections | 3 |
| `/timeline` | The current swimlane timeline, ported | 3 |
| `/tools` | Tools overview: filterable list by category, with status and links | 4 |
| `/tools/<id>` | One tool: profile, its timeline events, later its metrics | 4 |
| `/data` | Downloads (events.json/.csv, tools.json), license, how to cite | 3 |
| `/map` | Bubble map over time | 7 |

Open question 1 asks which other parts you have in mind, so the layout leaves room for more
sections.

### Cloudflare setup

- **Path mode (default):** a route on `dsmirnov.dev/ai-map*` (and `www.dsmirnov.dev/ai-map*`, unless www
  redirects to the apex), with `assets.base_path: "/ai-map"` and Astro `base: "/ai-map"`. Files stay at
  the root of `dist/`.
- **Subdomain mode:** a custom domain `ai.dsmirnov.dev`, with no `base_path` and Astro `base: "/"`.

**How the mode is configured:** `wrangler.jsonc` has two environments, `env.path` and
`env.subdomain`, each with its own routes and asset settings. The Worker's build settings in the
Cloudflare dashboard (Workers Builds) pick one: the build variable `MOUNT` (`path` or `subdomain`, with
`MOUNT_BASE` for the path name) and the deploy command `npx wrangler deploy --env <mode>`. Switching
means changing both and redeploying.

**Why the routes are kept in code:** if `wrangler.jsonc` contains routes, every deploy overwrites
routes edited in the Cloudflare dashboard. The other option is to leave routes out of the config and
manage them only in the dashboard. That works too, but the build's base path is set in the repo, so
the two can drift apart. **I recommend keeping routes in code.**

**Requirements:**
- Wrangler 4.148 or later, which is the first version with `assets.base_path`.
- A Cloudflare API token limited to "Workers Scripts: Edit" and "Workers Routes: Edit" on the
  dsmirnov.dev zone, stored as a repo secret.

**Side effects to know about:**
- The pattern `/ai-map*` also matches `/ai-mapping`. That's harmless, but avoid paths on the main
  site that start with the same name.
- The main site's 404 page doesn't apply under the mount. The AI map has its own 404 page.

**Changes to the dsmirnov.dev repo:** a nav or homepage link only, added once the AI map is public.

**Optional:** preview deployments per pull request (`wrangler versions upload`, built with base `/`)
to review the page before merging.

## Tools (overview + watchlist)

Each tool has one file, `data/tools/<id>.yaml`:

```yaml
id: claude-code                # stable id that events refer to
name: Claude Code
org: Anthropic
category: cli_agent            # from the taxonomy
summary: One or two sentences, your words.
links: { site: https://..., docs: https://..., repo: anthropics/claude-code }
pricing: paid                  # free | freemium | paid | open_source
open_source: false
first_seen: 2025-02-24         # filled in from its first timeline event if empty
status: active                 # active | sunset | acquired (history is kept)
aliases: [claude code cli]     # used when matching extracted events to this tool
monitor:
  tier: core                   # core = checked every run, silence gets flagged | watch = checked | off
  sources:
    - { type: github_releases, repo: anthropics/claude-code }
    - { type: changelog_page,  url: https://... }   # no feed: hash the page and compare
    - { type: rss,             url: https://... }
metrics:                       # phase 7
  github: anthropics/claude-code
  npm: "@anthropic-ai/claude-code"
```

Rules:
- **The watchlist is the minimum.** Every `core` and `watch` tool's sources are checked on every run.
  Discovery still looks more widely and proposes new tools, as draft tool files in the pull request.
- **Events link to tools.** Events get an optional `tools: [claude-code, ...]` field, and the schema
  rejects unknown tool ids. Funding, policy and similar events can leave it empty.
- **A coverage report goes in every collection pull request.** It shows failed sources, the last event
  per `core` tool, and a flag for tools silent more than 90 days (which may mean dead, renamed or
  acquired).
- **Significance bar.** Tools that ship several releases a week only produce events for new
  capabilities, pricing, GA or a big UI change. Minor releases are grouped into at most one "monthly
  update" event per tool, or dropped.
- **No X/Twitter API.** It's paid and unreliable. Use vendor blogs, changelogs, GitHub and HN, plus
  Bluesky RSS where a vendor posts there.

## Phase 0: Repo and hosting skeleton

Prove the mount works before moving any data.

1. Create `dvsmir/ai-map` with Astro, `wrangler.jsonc` (both environments), connected to Cloudflare Workers Builds.
2. Deploy a placeholder page to `dsmirnov.dev/ai-map`. Check that:
   - the main site is unaffected, including its `/`, its 404 page and www;
   - assets load under the base path;
   - `/ai-map` and `/ai-map/` both work.
3. Switch to `subdomain` mode once and back, to prove the switch works.

## Phase 1: Data model and migration

1. A one-off script splits the JSON into `data/events/<id>.yaml`. The old folder in `Ideas/` stays
   as an archive.
2. Make the `id` permanent: if a date is later corrected, the id stays the same, because it is used
   in deep links (`/timeline#<id>`).
3. Stop storing fields that can be computed: `year`, `quarter` and `in_window` are derived from
   `date` at build time.
4. Turn `tags` and `product` into YAML lists instead of `;`-joined strings.
5. Create `data/taxonomy.yaml` holding categories, event types, lanes, display names and colors.
   Today these are hardcoded in `index.html`.
6. Define schemas in the Astro content config:
   - enums come from the taxonomy;
   - `significance` is 1–3;
   - `source_url` is required when `verification` is `verified`;
   - add a new verification level, `candidate`.
7. Create `data/tools/*.yaml` from your watchlist (open question 6), plus the tools in existing events
   that you want to keep.
8. Fill in `tools` on existing events: a script matches `product` against names and aliases, and
   anything ambiguous gets reviewed in one pull request.
9. Check the migration: running the build twice gives an identical JSON, and the event count is
   still 460.

## Phase 2: Fill in sources before going public

1. Run a one-off agent pass over the 145 unsourced events and the 146 `knowledge` events. For each:
   - find a primary source;
   - confirm the date;
   - update `source_url`, `source_type` and `verification`;
   - write any conflicts in `notes`.
2. Deliver the results as pull requests batched by year.
3. Display rule (open question 3): either hide unchecked events, or show them with a visible badge.

## Phase 3: Timeline, hub and data pages

1. Port `index.html` to `/timeline`. Install d3 from npm and bundle it, so nothing loads from a CDN.
2. Add the hub page (`/`) and the data page (`/data`) with downloads, license and how to cite.
3. Show a "last updated" date and a per-event source link.
4. Tests:
   - the pages build;
   - the event count matches the number of files;
   - there are no unknown categories or tool ids.

## Phase 4: Tools overview

1. `/tools`: a filterable list by category, pricing, open source and status, with search.
2. `/tools/<id>`: the tool's profile and its timeline events (metrics from phase 7 later).
3. Write tool summaries yourself, or have an agent draft them in a pull request for you to edit.

## Phase 5: CI and CD

1. **On every pull request:** schema check (`astro build`), source links still resolve (as a warning,
   not a failure), duplicate detection (same organization and product within ±7 days), and tests.
   Optionally a preview deploy.
2. **On a push to main:** Cloudflare Workers Builds builds for the `MOUNT` target and runs
   `wrangler deploy --env <target>` (see decisions.md, 2026-12-09).

## Phase 6: Semi-automated collection

> **Replaced (2026-12-09)** by one daily scheduled Claude Code task that pushes to main, guarded by a hook:
> see [collection.md](collection.md) and decisions.md. The design below is kept for reference.

This is a weekly GitHub Action (cron, plus a manual trigger).

1. **Sources come in two parts:**
   - **A. Tool sources (guaranteed):** every `monitor.sources` entry of every `core` and `watch`
     tool.
   - **B. Discovery (broad):** `pipeline/sources.yaml` lists lab and vendor blogs, Hacker News
     front-page items above a points threshold, GitHub trending in AI topics, and a few newsletters'
     RSS.
2. **Fetch** items newer than the last run (`pipeline/state.json`). For changelog pages, only the
   part that changed is sent on.
3. **Extract:** the Claude API turns each item into zero or more candidate events in the schema,
   applying the significance bar.
4. **Remove duplicates** against existing events, first with exact rules (id, product + date
   window), then by asking the LLM to judge the remaining close matches.
5. **Propose:** one pull request per run. It contains new event files (`verification: candidate`)
   and draft tool files for tools that keep appearing (2 or more candidates in 30 days). The pull
   request description has three sections: a candidate table, the coverage report, and the new
   tools.
6. **Review (the manual step):** edit, delete or accept the files, set `verification`, and merge.
   The merge triggers a deploy.
7. **Guardrails:**
   - a maximum number of candidates per run (default 25);
   - descriptions are paraphrased, never copied;
   - the API key is stored only as a repo secret;
   - if the run fails, no pull request is opened and no partial state is committed.

## Phase 7 (later): Metrics and the map view

1. A monthly snapshot job collects GitHub stars, HN mentions and npm/PyPI downloads from each tool's
   `metrics` block into `data/snapshots/YYYY-MM.json`.
2. CI builds a throwaway SQLite copy from the snapshots for trend queries, and emits static JSON.
3. Show trend arrows on `/tools`, metrics on `/tools/<id>`, and add `/map` (a bubble map with a time
   slider) once there are 3 or more snapshots.
4. Share fetching and extraction with the news pipeline once it exists.

## Open questions

1. **Other parts:** besides the timeline and the tools overview, which sections do you want (for
   example labs/companies, benchmarks, a reading list, a weekly digest)?
2. **Name and mount:** repo name, and the path (`/ai-map`, `/ai`) or a subdomain to start with?
3. Do unchecked events appear publicly with a badge, or stay hidden until checked?
4. How many candidates per weekly pull request before reviewing becomes a chore (default cap: 25)?
5. License for the dataset (for example CC BY 4.0)?
6. **Your watchlist:** which tools are `core` and which are `watch`? For reference, these products
   have the most events in the existing data since 2025: Cursor, Claude Code, Windsurf, Codex, OpenAI
   Decisions API, JetBrains Air, Claude API, Conductor, Claude Cowork, Gemini, Junie, Amp, Copilot
   (coding agent, CLI, app), Jules, Vibe Kanban, OpenClaw, Grok Build, Kimi, DeepSeek, Manus, Devin.
7. Should the AI map share the main site's look (copy its fonts and colors) or have its own
   identity?

## Order and size

| Phase | Depends on | Rough effort |
|---|---|---|
| 0 Repo + hosting | none | 2–3 hours |
| 1 Data model | 0 | half a day |
| 2 Sources | 1 | 1 day agent run plus your review time |
| 3 Timeline, hub, data | 1 | 1 day |
| 4 Tools overview | 1 | 1 day plus writing summaries |
| 5 CI/CD | 0 | 2 hours (the deploy part is already in phase 0) |
| 6 Collection | 1, 5 | 1–2 days plus tuning over the first few weeks |
| 7 Metrics + map | 6 | later |

Phases 2, 3 and 4 can run in parallel. The site can go live unlisted before phase 2 finishes.
