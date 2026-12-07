// Links events to tracked tools by alias: a whole-word, case-insensitive match
// on the event's product names or title. A tool's optional `match` list adds regex alternatives. Used by the migration.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function loadTools(dir) {
  return fs.readdirSync(dir).filter(f => f.endsWith('.yaml')).map(f => {
    const data = YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const names = [...new Set([data.name, ...(data.formerly || []), ...(data.aliases || [])])];
    const alts = [...names.map(esc), ...(data.match || [])];
    return { id: f.replace(/\.yaml$/, ''), re: new RegExp(`(^|[^\\w-])(${alts.join('|')})(?![\\w-])`, 'i') };
  });
}

export function matchTools(event, tools) {
  const hay = [...(event.product || []), event.title].join(' | ');
  return tools.filter(t => t.re.test(hay)).map(t => t.id);
}
