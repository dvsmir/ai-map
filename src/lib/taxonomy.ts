// Build-time access to data/taxonomy.yaml and the list of tracked tools.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import YAML from 'yaml';

// Resolved from the project root: this module is bundled during the build, so import.meta.url moves.
const root = pathToFileURL(process.cwd() + '/');
const read = (p: string) => fs.readFileSync(new URL(p, root), 'utf8');

export interface Lane { id: string; name: string; color: string }
export interface Taxonomy {
  lanes: Lane[];
  categories: Record<string, { name: string; lane: string; description: string }>;
  event_types: string[];
  significance: Record<string, string>;
  verification: Record<string, { name: string; description: string }>;
  source_types: string[];
  caveats: string[];
}

export const taxonomy: Taxonomy = YAML.parse(read('data/taxonomy.yaml'));
export const toolIds: string[] = fs.readdirSync(new URL('data/tools/', root))
  .filter(f => f.endsWith('.yaml')).map(f => f.replace(/\.yaml$/, '')).sort();

export const catName = (c: string) => taxonomy.categories[c]?.name ?? c;
export const laneOf = (c: string) => taxonomy.lanes.find(l => l.id === taxonomy.categories[c]?.lane) ?? taxonomy.lanes.at(-1)!;
export const verName = (v: string) => taxonomy.verification[v]?.name ?? v;
