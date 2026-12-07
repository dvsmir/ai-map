# Original options (Nov 2026)

The hard part isn't drawing the map but the **signal**: deciding what counts as "important" and
measuring it consistently over time.

## Options

### Data / signal

1. **Curated list with automated signals.** You maintain `tools.json` (name, category, links, GitHub
   repo). A monthly script attaches metrics: GitHub stars and growth, Hacker News mentions (Algolia HN
   API, free), Reddit mentions, and package downloads (npm/PyPI) where relevant.
   - Pro: trustworthy, cheap, reproducible over time.
   - Con: misses new tools unless you add them.
2. **Fully automated from the news pipeline.** An LLM extracts tool and company names from the stored
   news items, and mention counts per month become the signal.
   - Pro: discovers new things by itself.
   - Con: noisy (entity resolution, hype skew), and depends on the news pipeline existing.
3. **Hybrid.** Use option 1 as the backbone, and let option 2 *propose* new candidates for you to accept into
   `tools.json`.

### View

4. **Ranked, filterable list with trend arrows** per category (a static page).
   - Pro: quick to build, and actually readable.
5. **Visual map.** Bubbles clustered by category, sized by signal, with a time slider across monthly snapshots.
   - Pro: the "wow" version.
   - Con: more work, and harder to read precisely.

## Recommended path

1. **Data: hybrid (3), starting with option 1 only.** Seed `tools.json` with about 60 tools across
   about 8 categories (frontier models, coding agents, agent frameworks, image/video, voice, infra
   and inference, vector/data, evals and observability). Write a monthly snapshot script (GitHub Actions
   cron) that saves `snapshots/YYYY-MM.json`. **Start snapshotting early**, because the time view only
   gets valuable with history.
2. **View: the list first (4)**, with categories, signal and month-over-month arrows. Add the bubble map
   (5) once there are 3+ snapshots worth animating.
3. **Later:** when the news pipeline stores raw items, add its mention counts as one more signal and
   use it to propose new tools (option 2 inside the hybrid).

This shares infrastructure with the news pipeline (cron, storage, static page), so build them
in the same style.
