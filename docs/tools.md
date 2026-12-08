# Tools section

The tools page (`/tools/`) has three groups. Each profile is one file in `data/tools/` with a `group`.

| Group | What it is | What the page shows |
|---|---|---|
| `model` | A model line (Claude Opus, GPT Sol, Gemini Carbon, Kimi, ...). One profile per line; the `model` block holds the **current** version. | Version, release date, open or closed weights, context, API price, parameters, and the vendor's benchmark results. |
| `agent` | The harness that does the coding work: reads the repo, edits files, runs commands (Claude Code, Codex, Pi, OpenCode, Devin, ...). | Features, surfaces, licence, pricing, numbers from official materials (users, stars, releases). |
| `ui` | An app or workspace for running, watching and reviewing agents (Orca, T3 Code, bb, Herdr, JetBrains Air, Kiro, the Claude and ChatGPT desktop apps, ...). | Screenshots of the UI, the agents it runs (`agents`), platforms, licence, features, pricing. |

A product that is both (Antigravity is an agent and an app) goes in the group the user named or the
one its vendor leads with; the other side shows up in `surfaces`.

## Models

- `model`: `name` (full name of the current version, e.g. *Gemini 4 Carbon*), `version`, `released`,
  `announcement`, `open_weights`, `context`, `api_price` (USD per million input / output tokens),
  `params`.
- `benchmarks`: `name`, `value`, optional `note` (effort level, harness, subset), `source`, `as_of`.
  Only results **the vendor published for its own model**, from its announcement, model card or docs.
  A competitor's table is not a source for another vendor's model. When a vendor publishes the same
  model's score on another page (Anthropic's Fable 5.2 post lists Opus 5.5), that page can be used
  and the note says so.
- Benchmark names are kept identical across profiles so the comparison table can line them up:
  `Terminal-Bench 4.0`, `Terminal-Bench 4.1`, `Terminal-Bench-Science 0.1`, `FrontierCode 2.0`,
  `DeepSWE v1.1`, `AutomationBench`, `Agents' Last Exam v1.1`, `OSWorld 2.1 (offline subset)`,
  `HLE (with tools)`, `HLE (no tools)`, `Chartography (no tools)`, `Chartography (with tools)`,
  `AA Intelligence Index v5`. A variant that is not comparable gets its own name
  (`AutomationBench (AA)`, `FrontierCode-AA 2.0`, `FrontierCode 2.0 (Cognition)`).
- When a chart gives several effort levels, record the best one and put the level in `note`.
- The comparison table shows benchmarks reported for at least two models (up to seven columns).
  Scores are the vendors' own, with their settings; the page says so.

## Agents and UIs

- `numbers` need `source` and `as_of`, like every number. GitHub stars, forks and latest release come
  from the repository; user counts only from the vendor ("22M+ developers" is marked as a vendor claim).
- `agents` (UIs only): the agents the UI runs, as the vendor lists them.
- Screenshots: for UIs, a product image beats a homepage. A screenshot entry can have a `selector`;
  the capture script then photographs only that element (for example the hero image in a GitHub
  README: `article img[alt^="Orca desktop app"]`). Pages that block headless browsers (openai.com)
  are skipped, so the ChatGPT desktop app has no screenshot.

## Every tool needs an event

A test checks that each profile is linked from at least one timeline event (`tools: [id]`). A new
tool needs its launch or latest release as an event, with a vendor source.
