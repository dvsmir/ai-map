// Reading the built site in dist/. The same file in each site repo (dsmirnov.dev, ai-map, smirnova.nl); see
// tests/README.md. `npm test` builds the site first (scripts/test.mjs), so dist/ is never missing or stale.
import fs from 'node:fs';
import path from 'node:path';

/** What the shared checks in tests/common.test.ts need to know about a site: the one per-site file is tests/site.ts. */
export interface SiteTestConfig {
  /** Shown in test names, so a failure says which site it is from. */
  name: string;
  /** The path the site is served under, with slashes at both ends: '/' or '/ai-map/'. */
  base: string;
  /** Paths this site links to that another app serves on the same host (prefixes, e.g. '/ai-map/'). */
  servedElsewhere: string[];
  /**
   * The bundled font families when the site follows the font rules (preloaded, `font-display: block`, names no
   * extension can supply); null when it does not yet, which skips those checks. See tests/common.test.ts.
   */
  fontFamilies: string[] | null;
}

export const root = path.resolve(import.meta.dirname, '..', '..');
export const dist = path.join(root, 'dist');

/** Every file under dir, as paths relative to dist/ with forward slashes. */
export function distFiles(dir = dist): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? distFiles(p) : [path.relative(dist, p).split(path.sep).join('/')];
  });
}

export const readDist = (rel: string) => fs.readFileSync(path.join(dist, rel), 'utf8');
export const existsInDist = (rel: string) => fs.existsSync(path.join(dist, rel)) && fs.statSync(path.join(dist, rel)).isFile();

export interface Page { file: string; html: string }

/** Every HTML page in dist/. */
export const pages = (): Page[] => distFiles().filter(f => f.endsWith('.html')).map(file => ({ file, html: readDist(file) }));

/** Every stylesheet file in dist/, as { file, css }. */
export const stylesheets = () => distFiles().filter(f => f.endsWith('.css')).map(file => ({ file, css: readDist(file) }));

/** The contents of a page's <style> elements. */
export const inlineCss = (html: string) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n');

/** The bodies of the @font-face rules in some CSS. */
export const fontFaces = (css: string) => [...css.matchAll(/@font-face\s*\{([^}]*)\}/gi)].map(m => m[1]);

/** Every declaration whose value ends in a generic family: `font-family:` and custom properties such as `--mono:`. */
export const fontStacks = (css: string) =>
  [...css.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;}]*?(?:monospace|sans-serif|serif|cursive|fantasy))\s*(?=[;}])/g)]
    .map(m => ({ property: m[1], value: m[2] }));

/** Every URL a page refers to in href, src or srcset. */
export function references(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/\s(?:href|src)\s*=\s*"([^"]*)"/gi)) out.push(m[1]);
  for (const m of html.matchAll(/\ssrcset\s*=\s*"([^"]*)"/gi))
    for (const part of m[1].split(',')) { const u = part.trim().split(/\s+/)[0]; if (u) out.push(u); }
  return out.map(u => u.replace(/&amp;/g, '&'));
}

/** The sources of the rules in dist/_redirects, if the site has one. */
export function redirectSources(): Set<string> {
  if (!existsInDist('_redirects')) return new Set();
  return new Set(readDist('_redirects').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/)[0]));
}

/**
 * Whether a reference on the page `file` points at something the site serves: a file in dist/ (also as `p.html` or
 * `p/index.html`, the two ways Astro writes pages), a _redirects rule, or a path another app serves. Links to other
 * hosts and non-HTTP schemes are not checked; null means "not this site's to check".
 */
export function resolveReference(ref: string, file: string, site: SiteTestConfig, redirects: Set<string>): boolean | null {
  if (!ref || ref.startsWith('#') || /^[a-z][a-z\d+.-]*:/i.test(ref) || ref.startsWith('//')) return null;
  const pageUrl = new URL(site.base + file, 'https://site.test');
  const url = new URL(ref, pageUrl);
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith('/cdn-cgi/')) return true; // Cloudflare's own paths (email protection, analytics)
  if (site.servedElsewhere.some(prefix => p === prefix.replace(/\/$/, '') || p.startsWith(prefix))) return true;
  if (redirects.has(p)) return true;
  if (!p.startsWith(site.base)) return false;
  const rel = p.slice(site.base.length);
  const candidates = rel === '' || rel.endsWith('/') ? [rel + 'index.html'] : [rel, rel + '.html', rel + '/index.html'];
  return candidates.some(existsInDist);
}
