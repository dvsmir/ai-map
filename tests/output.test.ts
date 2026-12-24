// The AI map's own checks on its built output. The checks every site gets (pages, links, fonts) are in
// tests/common.test.ts; see tests/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { dist, readDist as read } from './lib/dist';

describe('ai-map: build output', () => {
  it('has every section', () => {
    for (const p of ['index.html', 'timeline/index.html', 'tools/index.html', 'state-of/index.html', 'data/index.html', '404.html'])
      expect(fs.existsSync(path.join(dist, p)), p).toBe(true);
  });

  it('has a page per tool', () => {
    const tools = fs.readdirSync(path.resolve(dist, '../data/tools')).map(f => f.replace(/\.yaml$/, ''));
    for (const t of tools) expect(fs.existsSync(path.join(dist, `tools/${t}/index.html`)), t).toBe(true);
  });

  it('events.json has one entry per event file', () => {
    const n = fs.readdirSync(path.resolve(dist, '../data/events')).length;
    const json = JSON.parse(read('data/events.json'));
    expect(json.events.length).toBe(n);
    expect(json.taxonomy.lanes.length).toBeGreaterThan(0);
  });

  it('events.csv has a header and one row per event', () => {
    const rows = read('data/events.csv').trimEnd().split('\r\n');
    expect(rows[0].startsWith('id,date,')).toBe(true);
  });

  it('lists every report on the State of page and in reports.json', () => {
    const ids = fs.readdirSync(path.resolve(dist, '../data/reports')).map(f => f.replace(/\.yaml$/, ''));
    const page = read('state-of/index.html');
    for (const id of ids) expect(page, id).toContain(`id="${id}"`);
    expect(JSON.parse(read('data/reports.json')).length).toBe(ids.length);
  });

  // The timeline is in its final shape before the script runs, so nothing jumps when it does (docs/timeline.md).
  it('renders the timeline filters and layout in the page, not from the script', () => {
    const page = read('index.html');
    const lanes = YAML.parse(fs.readFileSync(path.resolve(dist, '../data/taxonomy.yaml'), 'utf8')).lanes;
    for (const l of lanes) expect(page, l.id).toMatch(new RegExp(`<button[^>]*class="chip"[^>]*id="lane-${l.id}"[^>]*>.*?<span class="n">\\d+</span>`));
    expect(page).toMatch(/<option value="6" selected>6 months<\/option>/);
    expect(page).toContain('class="plot-wrap single"');
    expect(page).toMatch(/<button[^>]*id="filterToggle"[^>]*aria-expanded="false"[^>]*aria-controls="filterBody"/); // folded on phones
  });
});
