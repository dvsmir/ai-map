// One-off migration: the single-file timeline JSON (Ideas/experiments/ai-world-map) into
// data/events/<id>.yaml + data/taxonomy.yaml. Kept for reference and for re-running on a fresh export.
// Usage: node scripts/migrate-from-json.mjs <path/to/ai_landscape_timeline.json>
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { loadTools, matchTools } from './lib/match-tools.mjs';

const src = process.argv[2];
if (!src) { console.error('usage: migrate-from-json.mjs <timeline.json>'); process.exit(1); }
const root = path.resolve(import.meta.dirname, '..');
const data = JSON.parse(fs.readFileSync(src, 'utf8'));
const tools = loadTools(path.join(root, 'data/tools'));

// Lanes and display names used by the original page (index.html), now data.
const LANES = [
  { id: 'models', name: 'Models', color: 's1', categories: ['frontier_model', 'open_weights_model', 'decision_model'] },
  { id: 'devtools', name: 'Coding tools', color: 's2', categories: ['ai_ide', 'ide_assistant', 'cli_agent', 'cloud_coding_agent', 'agent_dev_env', 'code_review', 'app_builder'] },
  { id: 'platform', name: 'Platforms & protocols', color: 's3', categories: ['agent_platform', 'protocol_standard', 'infrastructure'] },
  { id: 'consumer', name: 'Assistants & agents', color: 's4', categories: ['consumer_ai', 'always_on_agent'] },
  { id: 'money', name: 'Funding & deals', color: 's5', categories: ['funding', 'm_and_a'] },
  { id: 'society', name: 'Industry, policy, research', color: 's6', categories: ['industry', 'policy', 'safety_security', 'research_benchmark'] },
];
const CAT_NAME = {
  frontier_model: 'Frontier model', open_weights_model: 'Open-weights model', ai_ide: 'AI IDE',
  ide_assistant: 'IDE assistant', cli_agent: 'CLI agent', cloud_coding_agent: 'Cloud coding agent',
  agent_dev_env: 'Agent dev environment', code_review: 'Code review', app_builder: 'App builder',
  agent_platform: 'Agent platform / API', consumer_ai: 'Consumer AI', protocol_standard: 'Protocol / standard',
  funding: 'Funding', m_and_a: 'M&A', policy: 'Policy', safety_security: 'Safety & security',
  research_benchmark: 'Research / benchmark', industry: 'Industry', infrastructure: 'Infrastructure',
  decision_model: 'Decision model', always_on_agent: 'Always-on agent',
};
const laneOf = Object.fromEntries(LANES.flatMap(l => l.categories.map(c => [c, l.id])));
const s = data.schema;
const taxonomy = {
  lanes: LANES.map(({ id, name, color }) => ({ id, name, color })),
  categories: Object.fromEntries(Object.entries(s.categories).map(([id, description]) => [id, { name: CAT_NAME[id] || id, lane: laneOf[id], description }])),
  event_types: s.event_types,
  significance: { 1: 'Notable', 2: 'Major', 3: 'Landmark' },
  verification: {
    candidate: { name: 'candidate', description: 'Proposed by the collection pipeline, not reviewed yet' },
    verified: { name: 'verified', description: s.verification_levels.verified },
    partially_verified: { name: 'partly verified', description: s.verification_levels.partially_verified },
    secondary: { name: 'secondary source', description: s.verification_levels.secondary },
    knowledge: { name: 'unchecked', description: s.verification_levels.knowledge },
  },
  source_types: ['primary', 'press', 'reference', 'secondary', 'none'],
  caveats: data.meta.caveats,
};
for (const c of Object.keys(taxonomy.categories)) if (!taxonomy.categories[c].lane) throw new Error('no lane for ' + c);

const outDir = path.join(root, 'data/events');
fs.mkdirSync(outDir, { recursive: true });
const split = v => (Array.isArray(v) ? v : String(v || '').split(';')).map(x => x.trim()).filter(Boolean);
const counts = {};
for (const e of data.events) {
  // year, quarter and in_window are derived from the date at build time, so they are not stored.
  const out = {
    date: e.date,
    date_precision: e.date_precision,
    title: e.title,
    organization: e.organization || undefined,
    product: split(e.product),
    category: e.category,
    event_type: e.event_type,
    significance: +e.significance,
    is_developer_tooling: !!e.is_developer_tooling,
    open_weights: e.open_weights === true ? true : undefined,
    description: e.description || undefined,
    tags: split(e.tags),
    source_url: e.source_url || undefined,
    source_type: e.source_type || 'none',
    verification: e.verification,
    notes: e.notes || undefined,
  };
  const t = matchTools(out, tools);
  if (t.length) { out.tools = t; t.forEach(x => counts[x] = (counts[x] || 0) + 1); }
  for (const k of Object.keys(out)) if (out[k] === undefined || (Array.isArray(out[k]) && !out[k].length)) delete out[k];
  fs.writeFileSync(path.join(outDir, `${e.id}.yaml`), YAML.stringify(out, { lineWidth: 0 }));
}
fs.writeFileSync(path.join(root, 'data/taxonomy.yaml'),
  '# Categories, lanes and labels for events. Lane colors refer to the --s1..--s6 CSS variables.\n' + YAML.stringify(taxonomy, { lineWidth: 100 }));
console.log(`wrote ${data.events.length} events; tool links:`, counts);
