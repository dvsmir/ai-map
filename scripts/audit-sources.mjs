// Lists events whose source is not the vendor's own, grouped by vendor.
// Usage: npm run audit:sources [-- --vendor GitHub] [-- --all]
import fs from 'node:fs';
import YAML from 'yaml';
import { loadVendors, vendorsFor, isVendorUrl } from './lib/sources.mjs';

const args = process.argv.slice(2);
const only = args.includes('--vendor') ? args[args.indexOf('--vendor') + 1] : null;
const all = args.includes('--all');
const V = loadVendors();
const events = fs.readdirSync('data/events').filter(f => f.endsWith('.yaml'))
  .map(f => ({ id: f.slice(0, -5), ...YAML.parse(fs.readFileSync('data/events/' + f, 'utf8')) }));

const groups = new Map();
let vendorSourced = 0;
for (const e of events) {
  const vs = vendorsFor(e, V);
  if (isVendorUrl(e.source_url, e, V)) { vendorSourced++; continue; }
  const key = vs[0] || '(no vendor sites known)';
  if (only && key !== only) continue;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(e);
}

console.log(`${vendorSourced} of ${events.length} events link to the vendor's own source.\n`);
for (const [k, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`${k}: ${list.length} without a vendor source`);
  if (only || all) list.forEach(e => console.log(`  ${e.id}  ${e.source_url || '(no source)'}`));
}
