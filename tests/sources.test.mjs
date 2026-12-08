import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import YAML from 'yaml';
import { loadVendors, isVendorUrl, matchesDomain } from '../scripts/lib/sources.mjs';

const V = loadVendors();
const events = fs.readdirSync('data/events').filter(f => f.endsWith('.yaml'))
  .map(f => ({ id: f.slice(0, -5), ...YAML.parse(fs.readFileSync('data/events/' + f, 'utf8')) }));

describe('sources', () => {
  it('matches hosts, subdomains and path prefixes', () => {
    expect(matchesDomain('https://help.openai.com/x', 'openai.com')).toBe(true);
    expect(matchesDomain('https://notopenai.com/x', 'openai.com')).toBe(false);
    expect(matchesDomain('https://x.com/OpenAI/status/1', 'x.com/OpenAI')).toBe(true);
    expect(matchesDomain('https://x.com/OpenAIfan/status/1', 'x.com/OpenAI')).toBe(false);
  });

  it('source_type primary means the source is the vendor\'s own site, and the reverse', () => {
    const bad = events.filter(e => (e.source_type === 'primary') !== isVendorUrl(e.source_url, e, V))
      .map(e => `${e.id}: ${e.source_type} ${e.source_url}`);
    expect(bad).toEqual([]);
  });

  it('secondary sources are distinct from the main source', () => {
    const bad = events.filter(e => (e.secondary_sources || []).some(u => u === e.source_url) ||
      new Set(e.secondary_sources || []).size !== (e.secondary_sources || []).length).map(e => e.id);
    expect(bad).toEqual([]);
  });

  it('every vendor entry is a bare host or host/path', () => {
    const bad = Object.entries(V).flatMap(([k, list]) => list.filter(d => /^https?:|\s/.test(d)).map(d => `${k}: ${d}`));
    expect(bad).toEqual([]);
  });
});
