// Primary-source rules shared by tests and scripts/audit-sources.mjs.
// A source is primary when its URL belongs to one of the event's organizations (data/vendors.yaml).
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

export function loadVendors(root = '.') {
  return YAML.parse(fs.readFileSync(path.join(root, 'data/vendors.yaml'), 'utf8'));
}

export const orgsOf = e => (e.organization || '').split(/ \/ |, | & /).map(s => s.trim()).filter(Boolean);

export function matchesDomain(url, entry) {
  let u;
  try { u = new URL(url); } catch { return false; }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const [h, ...rest] = entry.toLowerCase().split('/');
  const hostOk = host === h || host.endsWith('.' + h);
  if (!hostOk) return false;
  if (!rest.length) return true;
  const prefix = '/' + rest.join('/');
  const p = u.pathname.toLowerCase();
  return p === prefix || p.startsWith(prefix + '/');
}

/** The vendor names whose sites the event's organizations map to; empty if none is known. */
export function vendorsFor(e, vendors) {
  return orgsOf(e).filter(o => vendors[o]);
}

// Press-release wires carry the vendor's own announcement text, so they count as primary.
export const WIRES = ['businesswire.com', 'prnewswire.com', 'globenewswire.com', 'webwire.com', 'accessnewswire.com'];

/** True when `url` is a site of one of the event's organizations, or a press-release wire. */
export function isVendorUrl(url, e, vendors) {
  if (!url) return false;
  if (WIRES.some(d => matchesDomain(url, d))) return true;
  return vendorsFor(e, vendors).some(o => vendors[o].some(d => matchesDomain(url, d)));
}
