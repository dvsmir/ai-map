// Data integrity: runs without a build. Astro's schema (src/content.config.ts) checks field types at
// build time; these tests check the cross-file rules it cannot.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const readYaml = p => YAML.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const taxonomy = readYaml('data/taxonomy.yaml');
const eventFiles = fs.readdirSync(path.join(root, 'data/events')).filter(f => f.endsWith('.yaml'));
const events = eventFiles.map(f => ({ id: f.replace(/\.yaml$/, ''), ...readYaml(`data/events/${f}`) }));
const toolIds = fs.readdirSync(path.join(root, 'data/tools')).filter(f => f.endsWith('.yaml')).map(f => f.replace(/\.yaml$/, ''));
const tools = toolIds.map(id => ({ id, ...readYaml(`data/tools/${id}.yaml`) }));
const shots = JSON.parse(fs.readFileSync(path.join(root, 'data/screenshots.json'), 'utf8'));

describe('events', () => {
  it('has the migrated events', () => expect(events.length).toBeGreaterThanOrEqual(460));

  it('ids are date-prefixed slugs that match the event date', () => {
    for (const e of events) {
      expect(e.id, e.id).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/);
      // ids are permanent: a corrected date keeps the old id, so only the year has to agree.
      expect(e.id.slice(0, 4), e.id).toBe(String(e.date).slice(0, 4));
    }
  });

  it('uses only taxonomy categories, event types and verification levels', () => {
    for (const e of events) {
      expect(Object.keys(taxonomy.categories), e.id).toContain(e.category);
      expect(taxonomy.event_types, e.id).toContain(e.event_type);
      expect(Object.keys(taxonomy.verification), e.id).toContain(e.verification);
    }
  });

  it('links only to existing tools', () => {
    for (const e of events) for (const t of e.tools || []) expect(toolIds, e.id).toContain(t);
  });

  // The daily collection picks categories from the table in docs/collection.md, so a new category
  // must get a row there too.
  it('lists every taxonomy category in the collection guide', () => {
    const guide = fs.readFileSync(path.join(root, 'docs/collection.md'), 'utf8');
    const start = guide.indexOf('## Which category');
    expect(start, 'docs/collection.md has a "Which category" section').toBeGreaterThan(-1);
    const table = guide.slice(start);
    for (const c of Object.keys(taxonomy.categories)) expect(table, c).toContain(`\`${c}\``);
  });

  it('has a source for every verified event', () => {
    for (const e of events.filter(x => x.verification === 'verified')) expect(e.source_url, e.id).toBeTruthy();
  });

  it('has no likely duplicates (same product, same day)', () => {
    const seen = new Map();
    const dupes = [];
    for (const e of events) for (const p of e.product || []) {
      const k = `${e.date}|${p.toLowerCase()}`;
      if (seen.has(k) && seen.get(k) !== e.id) dupes.push(`${seen.get(k)} ~ ${e.id}`);
      seen.set(k, e.id);
    }
    expect(dupes).toEqual([]);
  });
});

describe('taxonomy', () => {
  it('puts every category in a lane', () => {
    const lanes = taxonomy.lanes.map(l => l.id);
    for (const [id, c] of Object.entries(taxonomy.categories)) expect(lanes, id).toContain(c.lane);
  });
});

describe('tools', () => {
  it('have features, a category and sourced numbers', () => {
    for (const t of tools) {
      expect(t.features?.length, t.id).toBeGreaterThan(0);
      expect(Object.keys(taxonomy.categories), t.id).toContain(t.category);
      for (const n of t.numbers || []) {
        expect(n.source, `${t.id}: ${n.label}`).toMatch(/^https?:\/\//);
        expect(String(n.as_of), `${t.id}: ${n.label}`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('are linked from at least one timeline event', () => {
    for (const t of tools) expect(events.some(e => (e.tools || []).includes(t.id)), t.id).toBe(true);
  });

  it('screenshot manifest points at files that exist', () => {
    for (const [id, list] of Object.entries(shots)) {
      expect(toolIds, id).toContain(id);
      for (const s of list) expect(fs.existsSync(path.join(root, 'public', s.file)), s.file).toBe(true);
    }
  });
});

describe('reports', () => {
  const files = fs.readdirSync(path.join(root, 'data/reports')).filter(f => f.endsWith('.yaml'));
  const reports = files.map(f => ({ id: f.replace(/\.yaml$/, ''), ...readYaml(`data/reports/${f}`) }));

  it('ids are date-prefixed slugs that match the report date', () => {
    for (const r of reports) {
      expect(r.id, r.id).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/);
      expect(r.id.slice(0, 4), r.id).toBe(String(r.date).slice(0, 4));
    }
  });

  it('list each report once', () => {
    const urls = reports.map(r => r.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('give a finding its own source only when it is not the report page', () => {
    for (const r of reports) for (const f of r.findings) if (f.source) expect(f.source, r.id).not.toBe(r.url);
  });
});
