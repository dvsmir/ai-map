// Checks every site must pass, on its built output. The same file in each site repo (dsmirnov.dev, ai-map,
// smirnova.nl); what differs between the sites is in tests/site.ts. See tests/README.md.
import { describe, expect, it } from 'vitest';
import { fontFaces, fontStacks, inlineCss, pages, redirectSources, references, resolveReference, stylesheets } from './lib/dist';
import { site } from './site';

const all = pages();
const sheets = stylesheets();

describe(`${site.name}: every page`, () => {
  it('the build has pages', () => expect(all.length).toBeGreaterThan(0));

  it.each(all.map(p => [p.file, p.html]))('%s declares its language and has a title', (file, html) => {
    expect(html, `${file}: <html lang>`).toMatch(/<html[^>]*\slang="[a-z]{2}(?:-[A-Za-z]+)?"/);
    expect(html, `${file}: <title>`).toMatch(/<title>[^<\s][^<]*<\/title>/);
  });

  it('links only to things the site serves', () => {
    const redirects = redirectSources();
    const broken: string[] = [];
    for (const { file, html } of all)
      for (const ref of new Set(references(html)))
        if (resolveReference(ref, file, site, redirects) === false) broken.push(`${file} → ${ref}`);
    expect(broken, 'references to files that are not in the build').toEqual([]);
  });

  it('loads nothing from a font service or a CDN', () => {
    const third = /\b(?:fonts\.googleapis\.com|fonts\.gstatic\.com|fonts\.bunny\.net|cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net)\b/i;
    for (const { file, html } of all) expect(html, file).not.toMatch(third);
    for (const { file, css } of sheets) expect(css, file).not.toMatch(third);
  });
});

// Text must be final the moment it is painted. Fonts declared with `font-display: swap`, or under a family name a
// browser extension can also supply ('JetBrains Mono'), paint a fallback and then repaint, so the page jumps. The
// rules: the site ships its own fonts under names only it uses, declares them in the page with `font-display: block`
// and preloads each file; every other family named is a system font, and every stack ends in a generic family.
describe.runIf(site.fontFamilies !== null)(`${site.name}: fonts cannot shift after first paint`, () => {
  const bundled = new Set((site.fontFamilies ?? []).map(f => f.toLowerCase()));
  const system = new Set([
    'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
    'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded',
    '-apple-system', 'blinkmacsystemfont', 'sfmono-regular', 'sf mono',
    'menlo', 'monaco', 'helvetica', 'helvetica neue',
    'segoe ui', 'consolas', 'arial', 'tahoma', 'verdana', 'georgia',
    'cambria', 'times new roman', 'times', 'courier new', 'courier',
    'liberation mono', 'dejavu sans', 'noto sans', 'roboto',
  ]);
  const generics = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy'];
  // Pages with no styles at all (a redirect stub) paint no styled text.
  const styled = all.filter(p => /<style|rel="stylesheet"/.test(p.html));

  it('declares fonts only in the page, never in a stylesheet file', () => {
    for (const { file, css } of sheets) expect(fontFaces(css), file).toEqual([]);
  });

  it.each(styled.map(p => [p.file, p.html]))('%s declares only its bundled families, each blocking, served here and preloaded', (file, html) => {
    const faces = fontFaces(inlineCss(html));
    expect(faces.length, `${file}: no @font-face`).toBeGreaterThan(0);
    for (const face of faces) {
      const family = face.match(/font-family\s*:\s*['"]?([^;'"]+)/i)?.[1].trim().toLowerCase() ?? '';
      expect(bundled.has(family), `${file}: @font-face for unexpected family "${family}"`).toBe(true);
      expect(face, `${file}: ${family} must use font-display: block`).toMatch(/font-display\s*:\s*block/i);
      const src = face.match(/url\(\s*['"]?([^'")]+)/i)?.[1] ?? '';
      expect(src, `${file}: font file must be served from this site`).toMatch(new RegExp(`^${site.base}_astro/[\\w.-]+\\.woff2$`));
      expect(html, `${file}: ${src} is not preloaded`)
        .toMatch(new RegExp(`<link[^>]*rel="preload"[^>]*href="${src.replace(/[.]/g, '\\.')}"[^>]*as="font"`));
    }
  });

  it('names only fonts it ships or the machine already has, each stack ending in a generic', () => {
    const sources = [...sheets.map(s => [s.file, s.css]), ...styled.map(p => [p.file, inlineCss(p.html)])];
    for (const [file, css] of sources) {
      for (const { property, value } of fontStacks(css)) {
        const families = value.split(',').map(raw => raw.trim().replace(/^["']|["']$/g, '').toLowerCase()).filter(Boolean);
        for (const family of families)
          expect(system.has(family) || bundled.has(family), `${file}: "${family}" in ${property} is neither bundled nor a system font`).toBe(true);
        expect(generics, `${file}: ${property} has no generic fallback`).toContain(families.at(-1));
      }
    }
  });
});
