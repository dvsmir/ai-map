# AI map

Static Astro site + plain-file dataset, published under dsmirnov.dev/ai-map. See README.md for layout and commands,
and docs/ for the plan and the reasons behind decisions (check docs/decisions.md before changing storage or hosting).

- Data lives in `data/` as YAML, one file per event and per tool. Never hand-edit `dist/` or generated
  JSON/CSV; they come from the build.
- Event ids (file names) are permanent: they are used in deep links (`/timeline/#<id>`). If a date is
  corrected, keep the file name.
- Every number on a tool page needs `source` and `as_of`. Do not add facts without a source; use
  `verification: candidate` for unchecked events.
- An event's main source is the vendor's own announcement; other links go to `secondary_sources`.
  Rules and tooling are in docs/sources.md; run `npm run audit:sources` after adding events.
- After changing data run `npm run build && npm test`; the build is the schema check.
- `npm run screenshots` uses the locally installed Chrome. It hides cookie banners with CSS and never
  accepts them; pages that block headless browsers (openai.com, chatgpt.com) are skipped, not worked around.
- A scheduled task collects news daily: docs/collection.md. A PreToolUse hook (`.claude/hooks/guard.mjs`)
  limits every session to the data files and checks every push unless `AI_MAP_DEV=1` (set it in `.claude/settings.local.json`).
  If you are the collection run, never try to get around the guard; report what it blocked.
- Every push to `main` deploys: Cloudflare Workers Builds builds and runs `wrangler deploy --env path`.
  Do not run `wrangler deploy` by hand without being asked. Cloudflare installs with npm 10, so after
  changing dependencies regenerate the lock with `npx npm@10 install --package-lock-only` (npm 11
  drops optional peer entries that npm 10's `npm ci` requires).
