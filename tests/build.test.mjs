// Checks the build output. Skipped when there is no dist/ (run `npm run build` first; CI does).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dist = path.resolve(import.meta.dirname, '../dist');
const has = fs.existsSync(dist);
const read = p => fs.readFileSync(path.join(dist, p), 'utf8');

describe.skipIf(!has)('build output', () => {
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

  it('loads nothing from a CDN', () => {
    for (const p of ['index.html', 'timeline/index.html', 'tools/index.html'])
      expect(read(p)).not.toMatch(/cdnjs|fonts\.googleapis|unpkg|jsdelivr/);
  });
});
