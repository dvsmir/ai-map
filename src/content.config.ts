import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { taxonomy, toolIds } from './lib/taxonomy';

// YAML timestamps may arrive as Date objects; keep plain YYYY-MM-DD strings.
const day = z.preprocess(
  v => (v instanceof Date ? v.toISOString().slice(0, 10) : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
);
const keys = (o: object) => Object.keys(o) as [string, ...string[]];
const fileId = ({ entry }: { entry: string }) => entry.replace(/\.ya?ml$/, '');

const events = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './data/events', generateId: fileId }),
  schema: z.object({
    date: day,
    date_precision: z.enum(['day', 'month', 'year']),
    title: z.string().min(3),
    label: z.string().max(30).optional(),
    organization: z.string().optional(),
    product: z.array(z.string()).default([]),
    category: z.enum(keys(taxonomy.categories)),
    event_type: z.enum(taxonomy.event_types as [string, ...string[]]),
    significance: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    is_developer_tooling: z.boolean().default(false),
    open_weights: z.boolean().optional(),
    description: z.string().optional(),
    tags: z.array(z.string()).default([]),
    source_url: z.string().url().optional(),
    secondary_sources: z.array(z.string().url()).default([]),
    source_type: z.enum(taxonomy.source_types as [string, ...string[]]).default('none'),
    verification: z.enum(keys(taxonomy.verification)),
    notes: z.string().optional(),
    tools: z.array(z.enum(toolIds as [string, ...string[]])).default([]),
  }).refine(e => e.verification !== 'verified' || !!e.source_url, {
    message: 'verified events need a source_url',
  }),
});

const source = z.object({
  type: z.enum(['github_releases', 'rss', 'changelog_page']),
  url: z.string().url().optional(),
  repo: z.string().optional(),
});

const tools = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './data/tools', generateId: fileId }),
  schema: z.object({
    name: z.string(),
    formerly: z.array(z.string()).default([]),
    org: z.string(),
    // model: a model line (current version below); agent: the thing that does the coding work;
    // ui: an app or workspace for running and reviewing agents;
    // tracker: an issue tracker or work platform that assigns work to agents and reviews the result;
    // builder: a prompt-to-app builder that writes, hosts and runs the whole app (Lovable, v0, Replit...);
    // always_on: a persistent agent with its own computer that keeps working in the background (Muse, dots...);
    // decision: a decision model that returns typed answers with probabilities instead of text (Jev...);
    // framework: an agent framework or SDK for building agents in code (LangChain, OpenAI Agents SDK...);
    // gateway: an API gateway that puts many models behind one API (OpenRouter, LiteLLM...);
    // eval: an evaluation or observability tool for models and agents (Harbor, Langfuse, LangSmith...)
    group: z.enum(['model', 'agent', 'ui', 'sdd', 'tracker', 'builder', 'always_on', 'decision', 'framework', 'gateway', 'eval']),
    category: z.enum(keys(taxonomy.categories)),
    status: z.enum(['active', 'sunsetting', 'sunset']),
    status_note: z.string().optional(),
    summary: z.string(),
    links: z.object({
      site: z.string().url(),
      docs: z.string().url().optional(),
      pricing: z.string().url().optional(),
      changelog: z.string().url().optional(),
      repo: z.string().optional(),
    }),
    surfaces: z.array(z.string()).default([]),
    features: z.array(z.string()).min(1),
    pricing: z.array(z.object({ plan: z.string(), price: z.string(), note: z.string().optional() })).default([]),
    pricing_source: z.string().url().optional(),
    pricing_note: z.string().optional(),
    numbers: z.array(z.object({
      label: z.string(), value: z.string(), source: z.string().url(), as_of: day,
    })).default([]),
    license: z.string().optional(),
    // models: the current version and its facts from the announcement
    model: z.object({
      name: z.string(), // full name of the current model, e.g. Gemini 4 Carbon
      version: z.string(),
      released: day,
      announcement: z.string().url(),
      open_weights: z.boolean().default(false),
      context: z.string().optional(),
      api_price: z.string().optional(), // USD per million input / output tokens
      params: z.string().optional(),
    }).optional(),
    // benchmark results as published by the vendor for the current version
    benchmarks: z.array(z.object({
      name: z.string(), value: z.string(), note: z.string().optional(), source: z.string().url(), as_of: day,
    })).default([]),
    // spec-driven development: how the tool keeps specs (levels from Böckeler, see docs/tools.md),
    // the steps it runs and the files it writes
    spec: z.object({
      approach: z.enum(['spec-first', 'spec-anchored', 'spec-as-source']),
      workflow: z.array(z.string()).min(1),
      artifacts: z.array(z.string()).default([]),
      note: z.string().optional(),
    }).optional(),
    // app builders: what they build, the code they write and the backend that comes with it
    builder: z.object({
      builds: z.array(z.string()).min(1), // e.g. Web apps, iOS and Android apps
      stack: z.string(),
      backend: z.string(),
    }).optional(),
    // decision models: the kinds of answer, the inputs they take and the API that serves them
    decision: z.object({
      answers: z.array(z.string()).default([]), // e.g. yes/no, choice, score
      inputs: z.array(z.string()).min(1),
      api: z.string(),
    }).optional(),
    // API gateways: how many models, what the gateway itself charges, and how it is offered
    gateway: z.object({
      models: z.string(), // e.g. 700+ models from 100+ providers
      fee: z.string(), // the gateway's own fee or markup, not the providers' prices
      deploy: z.string(), // hosted, self-hosted, open source
    }).optional(),
    // evaluation and observability tools: what they do and how they are offered
    evaluation: z.object({
      does: z.array(z.string()).min(1), // e.g. tracing, evals, prompt management, benchmarks
      deploy: z.string(),
    }).optional(),
    // agent frameworks: the languages they come in
    framework: z.object({
      languages: z.array(z.string()).min(1),
    }).optional(),
    // always-on agents: the models they run on, as the vendor names them
    models: z.array(z.string()).default([]),
    // UIs: the agents they run; spec-driven frameworks: the agents they work with;
    // trackers: the agents work can be assigned to, their own and outside ones
    agents: z.array(z.string()).default([]),
    aliases: z.array(z.string()).default([]),
    match: z.array(z.string()).default([]),
    monitor: z.object({ tier: z.enum(['core', 'watch', 'off']), sources: z.array(source).default([]) }),
    // selector: capture only that element (e.g. the product image), scrolled into view
    // videos about the tool on YouTube: the vendor's own (official) and a few independent walkthroughs
    videos: z.array(z.object({ url: z.string().url(), title: z.string(), channel: z.string(), published: day, length: z.string().optional(), official: z.boolean().default(false) })).default([]),
    screenshots: z.array(z.object({ url: z.string().url(), caption: z.string(), selector: z.string().optional() })).default([]),
    reviewed: day,
  }),
});

// "State of" reports: recurring surveys, usage-data reports and industry reviews on how AI is adopted.
// A finding comes from the report at `url` unless it names its own source (press coverage of a gated
// or slide-only report, or an earlier release of the same survey).
const reports = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './data/reports', generateId: fileId }),
  schema: z.object({
    date: day,
    date_precision: z.enum(['day', 'month']).default('day'), // month: the 1st of the month stands in for an unknown day
    date_note: z.string().optional(),
    title: z.string().min(3),
    publisher: z.string(),
    url: z.string().url(),
    kind: z.enum(['survey', 'usage', 'analysis']),
    basis: z.string().optional(), // sample or data behind the report
    findings: z.array(z.object({ text: z.string(), source: z.string().url().optional() })).min(1).max(5),
    secondary_sources: z.array(z.string().url()).default([]),
    notes: z.string().optional(),
  }),
});

export const collections = { events, tools, reports };
