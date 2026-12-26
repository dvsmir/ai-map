# Daily collection

One scheduled Claude Code task (cloud) runs every day. It finds what happened since the last event, adds it
to `data/`, commits to `main` and pushes; the push deploys. Nobody approves a run. A hook in this repo
decides what the task can do and what can be pushed.

## Guardrails

The hook (`.claude/hooks/guard.mjs`, registered in `.claude/settings.json`) runs before every tool call. Rules are in
`scripts/lib/guard.mjs` and `scripts/lib/collect-policy.mjs`; tests in `tests/guard.test.ts`.

| While working | On `git push origin main` (the push check) |
|---|---|
| Writes only to the allowed data files (below) and `/tmp`, through the Write/Edit tools or shell redirects | `git status` must be clean |
| Bash runs only an allowlist (read-only tools, `npm ci/test/run build`, two scripts, `git` on `main`, `curl` for plain GETs); anything it cannot parse is refused. Options that run a program or write or upload a file are refused (`rg`, `git grep` and `tree` are not allowed at all) | Every commit since `origin/main` may touch only the allowed data files: no other file, no deletes or renames, at most 40 files and 3 new tools |
| `git push` only as `git push origin main`, never force; no branches, resets or rebases except `git pull --rebase origin main` | `npm run build` and `npm test` pass |
| No connectors, notebooks, PowerShell or other tools beyond reading, searching and the web | |

Cloudflare then runs `npm run build && npm test` again before deploying.

**What the collection may change**

- add `data/events/<YYYY-MM-DD>-<slug>.yaml` and `data/reports/<YYYY-MM-DD>-<slug>.yaml`;
- add `data/tools/<id>.yaml` for a new model line or tool, at most 3 per run (step 8);
- edit existing `data/tools/<id>.yaml` (numbers, pricing, the current model and its benchmarks, features, surfaces,
  the models an agent runs on, status) and `data/vendors.yaml`.

It never edits or deletes an existing event or report, never deletes a tool, never takes screenshots, and never
touches `taxonomy.yaml`, `screenshots.json`, `public/`, code, docs or settings. Anything like that goes into the
run summary for a person.

**After a run adds a tool**, a person finishes it locally: `npm run screenshots -- --tool <id>` (the run lists a
vendor page with a product image, if it found one), add `tools: [<id>]` to the older events the summary names,
add videos (docs/tools.md), commit and push. Until then the page shows the name instead of an image.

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
   Reports have a longer window (step 9).
3. **Sources**, in this order:
   - every tracked tool's `monitor.sources` in `data/tools/*.yaml` (GitHub releases, changelogs, RSS);
   - every page in "Company news pages" below: companies whose launches belong here but that no profile watches.
     Open all of them on every run and look at each post dated inside the window;
   - the vendors' own news pages for the labs and other companies in `data/vendors.yaml`;
   - web search for AI news in the window (model releases, decision models, coding tools, app builders,
     always-on agents, agent frameworks, model gateways, eval and observability tools, open specifications and
     standards, software factories and agent orchestration, funding, policy, people moves), to find what the
     others miss.
     Search results are leads; the source is the page itself.
   Developer infrastructure rarely shows up in model news, so search for it by name every run: gateways
   (OpenRouter, Vercel AI Gateway, Cloudflare AI Gateway, LiteLLM), agent frameworks (LangChain, OpenAI Agents SDK,
   Claude Agent SDK, Google ADK) and eval and observability tools (Harbor, Langfuse, LangSmith, Braintrust,
   Arize). Their changelogs are in the profiles' `monitor.sources`.
   **Stale pages.** WebFetch may return a stored copy; its note then gives `retrieved_at`. A copy older than
   today can miss the newest posts, and one older than the window proves nothing. Read such a page again with
   `curl -sL <url>` piped into `grep`; if that fails too, list it in the summary as not checked.
4. **Bar.** Add an event only if it would matter to someone following AI coding tools and the AI industry a
   year from now: a release, launch or GA, a major update, a funding round of $50M or more, an acquisition,
   a regulation, a leadership change at a major lab, a landmark result, a security incident in a widely used
   AI tool or package, an open specification, protocol or standard for building with AI whose text or repository
   is public (Agent Plugins, Open Factory Spec), even when one company publishes it alone. Not: minor point
   releases, blog posts without news, rumours, opinion pieces, a model becoming available on a gateway or cloud
   (every new model reaches OpenRouter within days). Recent events in `data/events` show the level.
   At most **15 new events** per run; if there are more, keep the most significant.
5. **No duplicates.** Before writing an event, search `data/events` for the product and organization
   (`grep -ril "<product>" data/events`) and look at events within ±7 days. If the event is already there,
   skip it, even when your source is better; note the better source in the summary.
6. **Write the event** with the Write tool, copying the field order of a recent event:
   - id = file name = `<date>-<slug>`, slug from the title, lowercase, words joined by `-`, at most ~60 characters;
   - `title` plain and factual; `label` (2–3 words, max 30 characters) when the product names are long, there is
     no product, or it is funding: without it the plot cuts the title off;
   - `category` from "Which category" below; `event_type` and `significance` from `data/taxonomy.yaml`
     (1 notable, 2 major, 3 landmark; 3 is rare);
   - `description`: one or two sentences, paraphrased, with the key numbers. Never copy text.
   - `source_url`: the vendor's own announcement (docs/sources.md); press only when the vendor published
     nothing. `source_type: primary` exactly when the URL is on the organization's sites in
     `data/vendors.yaml`; if a vendor's domain is missing there, add it.
   - `verification: verified` only when you opened the source page in this run and it confirms the date
     and the facts; otherwise `candidate`.
   - `tools: [<id>]` when it is about a tracked tool, including one added in this run (step 8).
   - Every fact must come from a page you opened. If you cannot open a source, do not add the event.
7. **Tracked tools.** When something in this run changes a tracked tool, edit its file and set `reviewed` to
   today. Every number keeps `source` and `as_of` (today). Find the profile through its `aliases`.
   - **Models and decision models.** A new version of a tracked line (GPT-6.3 Astra for `gpt-astra`, Gemini
     Decision 3 for `gemini-decision`) updates the `model` block and replaces the benchmarks with the new
     version's; for a decision model also the `decision` block (new answer kinds or inputs) and the AA Decision
     Index score. It is not a new tool. A new size of a tracked line (a Flash or Nano next to it) goes into
     `features`.
   - **Always-on agents.** A new default model updates `models`; new apps or messaging channels update
     `surfaces`; new plans, countries or prices update `pricing` and `pricing_note`; leaving beta or a
     research preview updates `status_note`. A notable new capability (payments, phone calls, team agents) goes
     into `features`.
   - **Frameworks, gateways and eval tools.** GitHub stars, model counts and usage numbers get a new value with
     today's `as_of` when the run reads them; a changed gateway fee updates `gateway.fee` and `pricing`; an
     acquisition goes in `status_note` and `org` (Langfuse (ClickHouse)).
   - **Every group.** Pricing exactly as the pricing page shows it, with today's date in `pricing_note`. A rename
     changes `name` and adds the old name to `formerly` and `aliases`; the id stays. When a vendor announces a
     shutdown, set `status: sunsetting` and a `status_note`.
8. **New tools.** The tools page keeps up with the news: when something in this run passes the bar below, add a
   profile for it. At most **3 new tools per run** (the push check refuses a fourth); if there are more, add the
   most significant and propose the rest in the summary.
   - **Bar.** It fits one of the groups in docs/tools.md (model, decision, agent, ui, sdd, builder,
     always_on, tracker, framework, gateway, eval) and that group's rules, people can use it now (a public
     beta or research preview open to a paid plan counts; an announcement or a waitlist does not), and:
     - a model: a new model line, i.e. a new name the vendor offers next to its current models (Gemini Helium
       next to Gemini Hydrogen), with an event of significance 2 or more, or from a lab that already has a
       tracked model;
     - a decision model: a vendor's first decision model or decision API that people can call or download
       (Jev, Gemini Decision, Nemotron Decision), with an event about it; later versions and sizes update that
       profile (step 7);
     - an always-on agent: a vendor's own persistent agent product (docs/tools.md, "Always-on agents"), with an
       event of significance 2 or more, or from a lab that already has a tracked model; a feature added to a chat
       app (scheduled tasks, memory) is not one;
     - anything else: an event of significance 2 or more about it, or at least two events in `data/events`
       counting this run's.
     Not: a feature or plan of a tracked product (that goes into its `features`), a model that exists only
     inside one product, a product that fits no group (propose it; groups are code).
   - **Not tracked yet.** Search `data/tools` for the name, its old names and its vendor
     (`grep -ril "<name>" data/tools`): products get renamed (Cursor is now Grok Build, Microsoft Scout is now
     Autopilot).
   - **Write it** with the Write tool, copying the field order of a profile in the same group (models
     `gemini-helium.yaml`, decision models `jev.yaml`, agents `cline.yaml`, UIs `orca.yaml`, spec-driven
     `openspec.yaml`, app builders `lovable.yaml`, always-on agents `claude-duet.yaml`, trackers
     `linear.yaml`, frameworks `langchain.yaml`, gateways `openrouter.yaml`, eval tools `langfuse.yaml`), and
     follow docs/tools.md for that group:
     - id = file name = the page URL (`/tools/<id>/`), permanent: the product name in lowercase, words
       joined by `-` (`gemini-helium`, `v0`);
     - `group` and `category` from "Which category" below (docs/tools.md has each group's rules);
     - every fact from the vendor's own pages opened in this run: `summary`, `links`, `features`, `pricing`
       exactly as the pricing page shows it (with `pricing_source`, and `pricing_note` with today's date),
       `numbers` with `source` and `as_of`. Leave out what you could not source;
     - models: the `model` block from the announcement, and only benchmark results the vendor published for
       that model, named as in docs/tools.md ("Models") so the comparison table lines them up; a variant
       that is not comparable gets its own name;
     - decision models: the `model` block (`api_price` as input / output, "free" when output costs nothing),
       the `decision` block (`answers`, `inputs`, `api`), and the AA Decision Index score only when the
       vendor published it, with the index version in the name (docs/tools.md, "Decision models");
     - always-on agents: `models` it runs on as the vendor names them (or `agents`, for one that runs other
       agents), `surfaces` where you reach it, and who can get it (plans, countries) in `pricing` and
       `pricing_note`; an availability limit such as a beta goes in `status_note`;
     - other groups: their block from docs/tools.md (`agents` for UIs and trackers, `spec` for spec-driven
       frameworks, `builder` for app builders, `framework` for agent frameworks, `gateway` for gateways,
       `evaluation` for eval tools);
     - `aliases`: the names events use for it (their `product` field), so later runs find it;
     - `monitor`: `tier: watch`, with its changelog, RSS feed or GitHub releases; if it has none of these, the
       company's blog. Except for models, do not leave `sources` empty: nothing then checks the tool;
     - `reviewed`: today;
     - no `videos`; under `screenshots`, only an entry for a person to capture (a vendor page with a product
       image, a `caption`, and a `selector` when you can tell it). The run cannot take screenshots.
   - **Link it.** A test requires `tools: [<id>]` in at least one event: this run's event about it. The run
     does not edit older events about it; list their ids in the summary so a person links them.
9. **Reports.** Look for new "State of" reports on every run; the news search in step 3 does not find them reliably.
   - **Window:** published in the last **30 days**, not the window of step 2. Reports are listed by their own date,
     and coverage often follows days later.
   - **Known publishers:** go through "Recurring reports" below and check every row that is due.
   - **Search** the web for others, with the current month and year: "State of AI" report, AI adoption survey, AI
     developer survey, AI usage data report.
   - **Bar:** a survey, a platform's own usage or spending data, or a yearly review, about how AI or AI coding tools
     are built, used or paid for, with its sample or data stated. Not: vendor e-books, forecasts without data,
     opinion pieces, a blog post about someone else's report.
   - **No duplicates:** search `data/reports` for the publisher (`grep -ril "<publisher>" data/reports`)
     and compare title and edition. Each report has its own `url`.
   - **Write it** by the rules in README, "Adding things", from the report page opened in this run. When the page
     gives no exact day, take it from the publisher's own announcement (in `secondary_sources`) and say so in
     `date_note`; if there is none, use `date_precision: month`.
10. **Check.** `npm run build && npm test`, then `npm run audit:sources`. Fix what fails; if an event or a new
    tool cannot be fixed, remove its file (`rm data/events/<id>.yaml`, `rm data/tools/<id>.yaml`, then take
    `<id>` out of the run's events).
11. **Commit.** `git add data/...` (name the files, or `data`). Write the message to `/tmp/commit-msg.txt`
    with the Write tool and run `git commit -F /tmp/commit-msg.txt` (here-documents are refused). Message:
    `Daily collection <date>: N events, M tool updates`, plus `, K new tools` when there are any, then one
    line per file. If nothing passed the bar, do not commit; the run is done.
12. **Push.** `git push origin main`. The hook runs the push check first; if it refuses, fix what it names, or
    drop the file that breaks it (`rm data/events/<id>.yaml`, `git add data`, `git commit -m "..."`), and push
    again. If `main` moved meanwhile, `git pull --rebase origin main` and push again.
13. **Summary** (the task's final message): what was added and pushed; for each new tool, what a person still
    has to do (the screenshot page, the older events to link); tools that passed the bar but were not added
    (over the limit, no group), and why; what was skipped as a duplicate or below the bar; how many of the
    company news pages were read, which recurring reports were due and what was found for each, and every source
    that failed or was stale; companies to add to "Company news pages" (a developer-tool company with an event in
    this run, no profile and no row there); and anything that needs a person (an existing event that looks wrong,
    a taxonomy gap).

If the hook blocks a step, do not look for another way to do it. Report it in the summary.

## Company news pages

Step 3 opens every page here on every run. A row is for a company or standards body whose launches belong on the
timeline but that no profile's `monitor.sources` covers. Most posts on these pages are guides and opinion; the bar
in step 4 applies to each post. When a company gets a profile with its news page in `monitor.sources`, remove its
row. The run cannot edit this file: it proposes rows in the summary, and a person adds them.

| Company | News page |
|---|---|
| Agentic AI Foundation (MCP, AGENTS.md, Agent Skills) | https://aaif.io/news/ |
| Augment Code | https://www.augmentcode.com/blog |
| CodeRabbit | https://www.coderabbit.ai/blog |
| Factory | https://factory.com/news |
| Greptile | https://www.greptile.com/blog |
| Model Context Protocol | https://blog.modelcontextprotocol.io/ |
| Sourcegraph | https://sourcegraph.com/blog |
| Vercel | https://vercel.com/blog |
| Warp | https://www.warp.dev/blog |
| Zed Industries | https://zed.dev/blog |

## Recurring reports

Step 9 checks these on every run, but only the rows that are due. The newest file for that report in
`data/reports/` tells when the last edition came out. A row is due again after 9 months (yearly), 4 months (twice a
year), 2 months (quarterly) or 3 weeks (monthly), and stays due until the new edition is in. A row whose report has no
file yet is always due. Open the page; where there is none, search for the publisher and the report name. The cadence
is approximate. The run cannot edit this file: it proposes rows and corrections in the summary, and a person adds them.

| Publisher | Report | Cadence | Page |
|---|---|---|---|
| Air Street Capital | State of AI Report | yearly | https://www.stateof.ai/ |
| Amplify Partners | AI Engineering Report | yearly | search |
| Andreessen Horowitz | Top 100 Gen AI Consumer Apps | twice a year | search |
| Andreessen Horowitz | State of Markets | yearly | search |
| Anthropic | Economic Index report | quarterly | search |
| Atlassian | State of Developer Experience | yearly | search |
| Bain & Company | Technology Report | yearly | https://www.bain.com/insights/topics/technology-report/ |
| Cloudflare | Radar Year in Review | yearly | https://radar.cloudflare.com/year-in-review/2026 (the year is in the address) |
| Datadog | State of Java and its other "State of" reports | yearly | search |
| GitHub | Octoverse | yearly | https://github.blog/news-insights/octoverse/ |
| Hugging Face | State of Open Source | twice a year | search |
| ICONIQ | State of AI | yearly | search |
| JetBrains | State of Developer Ecosystem | yearly | https://devecosystem.jetbrains.com/ |
| McKinsey | The state of AI | yearly | https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai |
| Menlo Ventures | State of Enterprise AI, State of AI in Healthcare, State of Consumer AI | yearly | https://menlovc.com/perspective/ |
| Microsoft AI Economy Institute | Global AI Diffusion Report | quarterly | search |
| OpenRouter | State of AI | yearly | https://openrouter.ai/state-of-ai (always the newest edition; the entry links to `/state-of-ai/<year>`) |
| Postman | State of the API | yearly | search |
| Ramp Economics Lab | Ramp AI Index | monthly | https://ramp.com/data/ai-index |
| Sensor Tower | State of AI | yearly | search |
| Sonar | State of Code | yearly | https://www.sonarsource.com/the-state-of-code/developer-survey-report/ |
| Stack Overflow | Developer Survey | yearly | search |
| Temporal | State of Development | yearly | search |
| Vercel | The State of Production AI | yearly | search |

## Which category

The category describes the event, not the company: OpenRouter's Auto router is `model_gateway`, its Series B
`funding`, Stripe buying it `m_and_a`; a compromised LiteLLM release is `safety_security`. Pick the most
specific row. The last column is the tools-page group for a profile of that kind (step 8); a dash means no group.

| The news is about | Category | Tools group |
|---|---|---|
| A closed model | `frontier_model` | `model` |
| A model with downloadable weights | `open_weights_model` | `model` |
| A decision model or decision API (typed answers with probabilities) | `decision_model` | `decision` |
| A coding agent in the terminal | `cli_agent` | `agent` |
| A coding agent in an existing IDE | `ide_assistant` | `agent` or `ui` |
| A background coding agent that turns issues into pull requests | `cloud_coding_agent` | `agent` |
| An AI-native code editor | `ai_ide` | `ui` |
| A workspace for running and reviewing several coding agents | `agent_dev_env` | `ui` |
| A spec-driven development framework | `spec_framework` | `sdd` |
| AI code review, code security or quality tooling | `code_review` | — |
| A prompt-to-app builder | `app_builder` | `builder` |
| A persistent agent with its own computer that works in the background | `always_on_agent` | `always_on` |
| A chat assistant app or other product for end users | `consumer_ai` | — |
| A developer API, agent framework or SDK, or managed agent runtime | `agent_platform` | `framework` (frameworks and SDKs) |
| An API gateway or model router (OpenRouter, LiteLLM) | `model_gateway` | `gateway` |
| An eval harness, or a tracing, evals or observability platform | `eval_observability` | `eval` |
| An issue tracker or work platform that assigns work to agents | `agent_work_hub` | `tracker` |
| An open protocol, specification or convention (MCP, A2A, AGENTS.md, Open Factory Spec) | `protocol_standard` | — |
| A new benchmark or a new version of one, or a research result | `research_benchmark` | — (scores go into model profiles) |
| Compute, chips, data centers, local inference | `infrastructure` | — |
| A funding round or valuation | `funding` | — (link the tool through `tools`) |
| An acquisition, acqui-hire or licensing deal | `m_and_a` | — (link the tool through `tools`) |
| A security incident (compromised package, breach, misuse) or a safety measure | `safety_security` | — |
| Regulation, government action, governance statements | `policy` | — |
| Hires, departures, CEO and chief scientist changes | `people` | — |
| Other corporate events: IPOs, revenue, adoption metrics | `industry` | — |

If nothing fits, use the nearest row and propose a new category in the summary: categories live in
`data/taxonomy.yaml`, which only a person edits. A test checks that every event's category is in it.
