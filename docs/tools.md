# Tools section

The tools page (`/tools/`) has eleven groups. Each profile is one file in `data/tools/` with a `group`.
The daily collection may add profiles (docs/collection.md, step 8); a person adds the screenshots and videos.

| Group | What it is | What the page shows |
|---|---|---|
| `model` | A model line (Claude Opus, GPT Sol, Gemini Carbon, Kimi, ...). One profile per line; the `model` block holds the **current** version. | Version, release date, open or closed weights, context, API price, parameters, and the vendor's benchmark results. |
| `decision` | A decision model that answers with typed choices and a probability for each instead of text (Jev, OpenAI Decisions API, Gemini Decision, Liquid d1, ...). | The `model` block, the answers, inputs and API it serves (`decision`), AA Decision Index scores. |
| `agent` | The harness that does the coding work: reads the repo, edits files, runs commands (Claude Code, Codex, Pi, OpenCode, Devin, ...). | Features, surfaces, licence, pricing, numbers from official materials (users, stars, releases). |
| `sdd` | A spec-driven development framework: the agent writes a spec, plan and tasks before code (OpenSpec, Spec Kit, BMad Method, ...). | Approach, workflow steps, the files it keeps, the agents it works with, licence, stars. |
| `ui` | An app or workspace for running, watching and reviewing agents (Orca, T3 Code, bb, Herdr, JetBrains Air, Kiro, the Claude and ChatGPT desktop apps, ...). | Screenshots of the UI, the agents it runs (`agents`), platforms, licence, features, pricing. |
| `builder` | A prompt-to-app builder: describe an app in chat and it writes the code, adds a database and sign-in, and hosts it (Lovable, v0, Replit, Bolt, Base44). | What it builds, the code and the backend (`builder`), screenshots, features, pricing, numbers from official materials. |
| `always_on` | A persistent agent with its own computer that keeps working in the background, watches your accounts and asks before acting (Muse, dots, Claude Duet, Gemini agent, Grok Bot, Microsoft Autopilot, Hermes Agent, ...). | The models it runs on (`models`) or the agents it runs (`agents`), where you reach it, features, pricing, numbers from official materials. |
| `framework` | An open-source framework or SDK for building agents in code (LangChain, OpenAI Agents SDK, Claude Agent SDK, ...). | Languages (`framework`), licence, GitHub stars, features. |
| `gateway` | An API gateway that puts many models behind one API and key, routes between providers and tracks cost (OpenRouter, Vercel AI Gateway, Cloudflare AI Gateway, LiteLLM). | Models, the gateway's own fee and how it is offered (`gateway`), features, pricing, numbers. |
| `eval` | An evaluation or observability tool for models and agents: a benchmark harness or a tracing and evals platform (Harbor, Langfuse, LangSmith, Braintrust). | What it does and how it is offered (`evaluation`), the agents a harness runs (`agents`), pricing, numbers. |
| `tracker` | An issue tracker or work platform that now assigns work to agents and reviews what comes back (Linear, Jira, Shortcut, ClickUp, Asana, Notion, monday.com). | The agents work can be assigned to (`agents`), features, pricing, numbers from official materials. |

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

## Decision models

- A decision model gets the same `model` block as a model (`api_price` is input / output; output is
  free for all of them so far), plus `decision`: `answers` (the answer kinds, with the vendor's own
  name in brackets when it has one: *yes/no (noul)*), `inputs`, `api` (the System One API, OpenAI's
  Decisions API or another).
- Benchmarks follow the model rules. The comparison column is `AA Decision Index`; keep the version in
  the name when the vendor gives it (`AA Decision Index v2.1`) and say in `note` when it does not.
  Hugging Face's index is `Decision Index 0.4.1 (Hugging Face)`.
- A vendor that offers only an endpoint on another model (OpenAI's Decisions API on GPT-6 Luna) gets one
  profile for the endpoint, named as the vendor names it.
- Events go in the `decision_model` category (Models lane).

## Spec-driven development

- `spec`: `approach`, `workflow` (the steps or commands, in order), `artifacts` (the files it keeps),
  optional `note`. `agents` lists the agents it works with.
- `approach` uses Birgitta Böckeler's levels from
  [Understanding Spec-Driven Development](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
  (martinfowler.com, Oct 2025): **spec-first** (a spec is written per task, then left behind),
  **spec-anchored** (specs are kept and updated as the feature changes), **spec-as-source** (people
  edit only the spec). The level given for each tool is AI map's reading of its docs; the page says so.
- A tool in another group with a spec workflow (Kiro is a UI) gets a `spec` block and is listed in
  this section too.
- Tessl, one of the three tools in Böckeler's article, now presents itself as a skills and context
  platform rather than a spec framework, so it is not listed.

## Agents and UIs

- `numbers` need `source` and `as_of`, like every number. GitHub stars, forks and latest release come
  from the repository; user counts only from the vendor ("22M+ developers" is marked as a vendor claim).
- `agents` (UIs only): the agents the UI runs, as the vendor lists them.
- Screenshots show the product itself, never the vendor's homepage: a product image or demo-video
  frame published by the vendor (product page, docs, changelog, README). A tool with no such image
  gets none, and its card shows its name. For UIs, a product image beats a homepage.
- Videos: up to two from the vendor's own YouTube channel (`official: true`, newest first) and up
  to two independent walkthroughs from the last 12 months, picked by views. Each entry carries the
  upload date from the video page. They are links only; nothing is embedded. A screenshot entry can have a `selector`;
  the capture script then photographs only that element (for example the hero image in a GitHub
  README: `article img[alt^="Orca desktop app"]`). Pages that block headless browsers (openai.com)
  are skipped, so the ChatGPT desktop app has no screenshot.

## App builders

- A builder is listed when one chat produces a running app the builder also hosts, with a backend
  (database, sign-in) it provides or sets up. Editors and agents that only write code into your repo are
  UIs or agents, even when they can deploy.
- `builder`: `builds` (web apps, iOS and Android apps, agents), `stack` (the code it writes, as the
  vendor's docs name it), `backend` (the built-in backend or the integrations it relies on).
- Pricing is credit- or token-based almost everywhere; keep the included credits in the plan `note` and
  the currency the pricing page shows (Lovable shows euros).
- Events go in the `app_builder` category (Coding tools lane). Funding and deals stay in their own
  categories and link the tool through `tools`.

## Always-on agents

- An always-on agent is listed when it keeps working without a prompt: it has its own computer or server,
  watches accounts or channels, follows up and asks before sensitive actions. A chat assistant with
  scheduled tasks is not one; neither is a coding agent that runs in the cloud only while on a task.
- `models`: the models it runs on, as the vendor names them. Open-source agents that run other agents
  (Mausbot, Synthetify OpenBot) list those in `agents` instead.
- `surfaces` is where you reach it (apps, messaging, devices).
- Events go in the `always_on_agent` category (Consumer lane).

## Agent frameworks

- A framework is listed when it is a library or SDK people use to build their own agents in code, with a public
  repository. Coding agents with an SDK on the side (Claude Code) stay agents; the SDK gets its own profile when
  the vendor ships it as a separate product (Claude Agent SDK).
- `framework`: `languages`. `license` and a `GitHub stars` number (from the repository, with `as_of`) are
  expected; the table shows them. A latest release goes in `features` only with its date.
- `monitor`: the GitHub releases of the main repositories.
- Events go in the `agent_platform` category (Platforms lane).

## API gateways

- A gateway is listed when it gives one API to models from several providers and does at least one of routing,
  fallback, cost tracking or budgets. A model provider's own API is not a gateway, nor is a cloud's model
  catalogue (Bedrock, Vertex AI).
- `gateway`: `models` (as the vendor counts them, providers too when it says), `fee` (what the gateway
  itself charges on top of the providers' prices, or "None"), `deploy` (hosted, self-hosted, open source).
- A model becoming available on a gateway is not an event. Launches, funding, deals and security incidents are;
  gateway launches and releases go in the `model_gateway` category (Platforms lane).

## Evaluation & observability

- Two kinds share the group: benchmark harnesses that run agents on tasks in sandboxes (Harbor) and platforms
  that trace calls, score them with evals and track cost in production (Langfuse, LangSmith, Braintrust).
- `evaluation`: `does` (tracing, evals, prompt management, datasets, benchmarks, RL rollouts...) and
  `deploy`. A harness lists the agents it runs out of the box in `agents`.
- A benchmark itself (Terminal-Bench 4.1) is not a tool; its releases are `research_benchmark` events, and
  model scores on it go into model profiles. Events about the tools go in `eval_observability` (Platforms lane).

## Trackers

- A tracker is listed when its vendor ships a way to assign work to an agent (an agent in the
  assignee field, an @mention, a workflow status that starts one) and to see or review what the
  agent did. An integration that only syncs issues does not count.
- `agents`: the agents work can be assigned to, as the vendor names them: its own agent first, then
  outside ones. Leave out agents that only read the tracker through MCP.
- Events go in the `agent_work_hub` category (Platforms lane). Funding and deals stay in their own
  categories and link the tool through `tools`.
- GitHub Issues is not a separate profile: assigning issues to Copilot and Agent HQ are covered by the
  GitHub Copilot events.

## Every tool needs an event

A test checks that each profile is linked from at least one timeline event (`tools: [id]`). A new
tool needs its launch or latest release as an event, with a vendor source.
