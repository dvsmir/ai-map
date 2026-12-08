# Spec: event sources

Status (2026-12-08): rules, schema, tooling and tests are in place. 201 of 478 events link to the vendor's own
post; GitHub, JetBrains and Microsoft are complete, Anthropic and OpenAI mostly. The rest is listed under
[Remaining work](#remaining-work).

## Rule

An event's main source (`source_url`) is the **original announcement by the organization the event is about**.
Everything else (press coverage, Wikipedia, aggregators, newsletters) is a **secondary source**.

Examples:

| Event about | Main source |
|---|---|
| GitHub Copilot | github.blog (blog or changelog) |
| Microsoft Copilot, Microsoft–OpenAI deals | blogs.microsoft.com, news.microsoft.com |
| JetBrains AI Assistant, Junie, Air, Mellum | blog.jetbrains.com |
| Claude, Claude Code, Anthropic company news | anthropic.com, claude.com |
| ChatGPT, GPT models, Codex, OpenAI company news | openai.com |
| Government policy | the government's own site (whitehouse.gov, europa.eu, gov.uk, ...) |

When the vendor never published anything (reported deals, people moves announced only by the press,
lawsuits), the press source stays as the main source and `source_type` says so. No vendor link is better
than a wrong one.

## Fields

In each `data/events/*.yaml`:

| Field | Meaning |
|---|---|
| `source_url` | The main source. A vendor URL whenever one exists. |
| `source_type` | `primary` when `source_url` is on one of the event's vendors' sites (or a press-release wire); otherwise `press`, `reference`, `secondary` or `none`. |
| `secondary_sources` | Optional list of other URLs: the previous main source, extra vendor posts (system cards, changelog entries, a recap), coverage. No duplicates, never equal to `source_url`. |
| `verification` | `verified` when the date and fact were checked against the linked source. |
| `notes` | Free text; used to explain date differences between the event and the source. |

Field order in the file: `... tags, source_url, source_type, secondary_sources, verification, tools, notes`.

`source_type: primary` is not a judgement call: it is computed from the vendor map below, and a test fails
if the two disagree.

## Vendor map: `data/vendors.yaml`

Maps each organization name, as written in events' `organization` field, to the sites that count as its own.

- `organization` is split on ` / `, `, ` and ` & `; a source is primary if it matches any of the parts.
- A bare host matches the host and its subdomains (`openai.com` covers `help.openai.com`).
- A host with a path matches that path prefix, case-insensitive (`x.com/sama`, `github.com/openai`,
  `huggingface.co/allenai`).
- Press-release wires count for any vendor (`WIRES` in `scripts/lib/sources.mjs`: businesswire, prnewswire,
  globenewswire, webwire, accessnewswire).
- Executives' own channels count for their company when they speak for it (`x.com/sama` for OpenAI,
  `darioamodei.com` for Anthropic, `x.com/satyanadella` for Microsoft).
- Hosts found while working: GitHub's sitemap uses `blog.github.com` (same posts as `github.blog`), so both
  are listed.

Add a domain here before marking a new vendor's link as primary.

## Display

- Hover card and detail panel: the main source link with an `official` pill when `source_type` is primary,
  then the verification pill, then an **Also** row with `secondary_sources` (shown by host name).
- CSV export (`/data/events.csv`) has a `secondary_sources` column.

## Finding vendor URLs

Only real URLs, found on the vendor's site. Never guessed from a slug pattern.

1. **Sitemaps first.** Most vendors publish one (`/sitemap.xml` or `/sitemap_index.xml`); it lists every
   post. Download it and search by product name and date.
   Sitemap `lastmod` is the last edit, not the publish date.
2. **Publish dates from the page itself**, in this order: JSON-LD `datePublished`, OpenAI's
   `publicationDateText`, `article:published_time`, `<time datetime>`, then a plain "Mon D, YYYY" text date.
   On openai.com the first text date on the page can belong to a related-posts list; use
   `publicationDateText`.
3. **Match** events to posts published within ±2 days (a month for month-precision events), ranked by
   words shared with the event's title and products. Review every match by hand; the score only orders
   candidates.
4. **Site-restricted search** (`allowed_domains` set to the vendor's sites) for what the sitemap misses, e.g.
   claude.com blog posts, which are not in its sitemap.
5. **Prefer the announcement** over a later recap or a product page. Several vendor posts for one event
   (model post + system card, changelog + blog): the announcement is `source_url`, the rest go to
   `secondary_sources`.
6. **Check redirects.** An old launch URL that now redirects to a product page is not a source (the Cowork
   launch post is an example).
7. Sites that rate-limit or block automated requests are not worked around. A date read earlier by hand can
   be passed as `checked` (see below).

## Applying: `scripts/apply-sources.mjs`

```
node scripts/apply-sources.mjs <map.json>          # dry run: fetch, read date and title, compare
node scripts/apply-sources.mjs <map.json> --write  # update the event files
```

Map format: `{ "<event id>": "<url>" | { "url": "<url>", "also": ["<url>"], "checked": "YYYY-MM-DD" } }`.

For each entry it fetches the page (retrying on 202/429), reads the publish date and title, and compares the
date with the event: same day ±1 for day precision, same month or year otherwise. With `--write`:

- `source_url` becomes the vendor URL, `source_type: primary`; the old `source_url` moves to
  `secondary_sources`, after any `also` links.
- A month- or year-precision event gets the post's exact day when the post falls inside that period.
- An unchecked event (`candidate`, `knowledge`, `secondary`, `partially_verified`) whose date matches becomes
  `verified`.
- A date mismatch is reported (`!!`) and the date is not changed. Decide by hand: either the post is still the
  right document (page shows an update date, or the vendor confirmed later) and a note explains it, or the
  post is a different announcement and the entry is dropped.
- Fields are kept in the usual order.

Event ids never change, even when the date is corrected (see decisions.md).

## Checking: audit and tests

- `npm run audit:sources`: how many events link to a vendor source, then the count without one per vendor.
  `--vendor <name>` lists those events with their current URL; `--all` lists everything.
- `tests/sources.test.mjs`:
  - `matchesDomain` cases (subdomains, path prefixes, no false matches like `notopenai.com`);
  - for every event, `source_type === 'primary'` exactly when `isVendorUrl()` says so;
  - `secondary_sources` has no duplicates and does not repeat `source_url`;
  - every vendor entry is a bare host or host/path.
- After data changes: `npm run build && npm test`.

## Decisions made while applying

| Event | Decision |
|---|---|
| JetBrains Air launch | Moved from 2026-03-11 to 2026-03-09 (Air public preview post); the Junie CLI beta on 03-11 is in the notes and in `secondary_sources`. |
| Altman returns as OpenAI CEO (2023-11-22) | Main source is OpenAI's own post, dated 2023-11-29; the note says the agreement came a week before. |
| Altman Senate testimony, GPT-4 API GA | Vendor pages show a later date (posting or update date); still the right documents, kept. |
| Microsoft Scout (Build 2026) | No blog post mentions it; Microsoft's Build 2026 live blog is the source. |
| Agent Skills open standard (2025-12-18) | claude.com "Skills for organizations, partners, the ecosystem", dated 2025-12-18; not the October 2025 launch or the 2026 AAIF donation. |
| Amodei "pacing the frontier" (2026-09-12) and pretraining delay (2026-11-30) | His essays on darioamodei.com, dated the same days. |
| Anthropic IPO (2026-11-19) | Pricing post (11-18) as source, closing post as secondary. |
| Codex CLI open-sourced | The o3/o4-mini post that announced it; the GitHub repo as secondary. |
| Cowork launch (2026-01-12) | Kept the press source: the launch URL now redirects to the product page. |

## Open questions

- **"Claude-assisted proof of the Riemann Hypothesis" (2026-11-20)**: Anthropic's own post
  (anthropic.com/research/riemann-zeta, 2026-08-10) reports a better lower bound on zeros on the critical
  line and says it does not expect the method to prove RH. The event rests on IEEE Spectrum alone; re-check
  before keeping it as a "proof".
- **Post-quantum weakness (2026-11-30)**: Anthropic posts found are July 2026 (HAWK attack) and the
  2026-12-05 joint statement with OpenAI; neither matches the event exactly.
- Unknown organizations not yet in `vendors.yaml`: smtg-ai, Bloop AI, Melty Labs, Superset, Manaflow,
  T3 Tools, Stably AI, herdr, Anomaly (OpenCode), TypeSafe AI, Paradev, Nuvacore, plus "Open-source
  community" and multi-org events, which have no single vendor.
- 13 events carry `Press:`/`Coverage:` URLs inside `notes`; they could move to `secondary_sources`.

## Remaining work

Events without a vendor source, by vendor (from `npm run audit:sources` on 2026-12-08):

| Vendor | Left | Notes |
|---|---|---|
| OpenAI | 25 | Mostly people moves, reported deals (Windsurf), X-only announcements (MCP adoption, IMO gold), and recent models not on openai.com yet (GPT-6.1 Terra, GPT-6.2, GPT-6 Rosalind). |
| Google DeepMind | 22 | blog.google, deepmind.google |
| Google | 18 | blog.google |
| no vendor known | 17 | needs vendors.yaml entries first |
| Meta | 15 | ai.meta.com, about.fb.com |
| Anysphere (Cursor) | 13 | cursor.com/blog, changelog |
| US Government | 13 | whitehouse.gov, federalregister.gov |
| xAI | 11 | x.ai/news |
| Cognition | 10 | cognition.ai/blog |
| Amazon, SpaceX, Mistral, Anthropic, Nvidia, ... | ≤ 9 each | |

Order of work: Google and DeepMind, Meta, Cursor, US Government, xAI, then the smaller vendors.
