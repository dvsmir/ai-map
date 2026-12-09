// Captures screenshots of each tool's public pages (listed under `screenshots:` in data/tools/<id>.yaml)
// with the locally installed Chrome, and records them in data/screenshots.json.
//
//   npm run screenshots                 # all tools
//   npm run screenshots -- --tool amp   # one tool
//
// Images go to public/screenshots/<tool>/<n>.jpg: the top of the page (viewport 1440x900), or only the element
// matching the entry's `selector` (a product image on the vendor's page, the first image of a README).
// Cookie and consent banners are hidden with CSS, never accepted. A page that fails keeps its previous image.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { chromium } from 'playwright-core';

const root = path.resolve(import.meta.dirname, '..');
const toolsDir = path.join(root, 'data/tools');
const manifestPath = path.join(root, 'data/screenshots.json');
const outRoot = path.join(root, 'public/screenshots');

const argTool = process.argv.includes('--tool') ? process.argv[process.argv.indexOf('--tool') + 1] : null;
const VIEWPORT = { width: 1440, height: 900 };
const today = new Date().toISOString().slice(0, 10);

const HIDE_CSS = `
  #onetrust-consent-sdk, #onetrust-banner-sdk, #CybotCookiebotDialog, .osano-cm-window, #usercentrics-root,
  #truste-consent-track, .truste_box_overlay, #cookie-banner, #cookie-consent, .cookie-banner, .cookie-consent,
  [id^="cookie" i][role="dialog"], [class*="cookie-banner" i], [class*="CookieBanner"], [class*="consent-banner" i],
  [aria-label*="cookie" i][role="dialog"], [aria-label*="consent" i][role="dialog"], ketch-consent-banner, #ketch-banner
  { display: none !important; visibility: hidden !important; }
  html, body { overflow: auto !important; }
  *, *::before, *::after { animation-play-state: paused !important; caret-color: transparent !important; }
`;

const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const tools = fs.readdirSync(toolsDir).filter(f => f.endsWith('.yaml'))
  .map(f => ({ id: f.replace(/\.yaml$/, ''), data: YAML.parse(fs.readFileSync(path.join(toolsDir, f), 'utf8')) }))
  .filter(t => !argTool || t.id === argTool);
if (argTool && !tools.length) { console.error(`No tool "${argTool}" in data/tools.`); process.exit(1); }

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'en-US', colorScheme: 'light' });
const failures = [];

for (const tool of tools) {
  const pages = tool.data.screenshots || [];
  const previous = manifest[tool.id] || [];
  const result = [];
  fs.mkdirSync(path.join(outRoot, tool.id), { recursive: true });
  for (const [i, shot] of pages.entries()) {
    const rel = `screenshots/${tool.id}/${i + 1}.jpg`;
    const page = await context.newPage();
    try {
      const res = await page.goto(shot.url, { waitUntil: 'load', timeout: 45000 });
      if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()}`);
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      await page.addStyleTag({ content: HIDE_CSS });
      await page.waitForTimeout(1500);
      // Sites without a known banner id: hide fixed or sticky overlays that talk about cookies or consent.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
          const r = el.getBoundingClientRect();
          if (r.height > innerHeight * 0.7 || r.height === 0) continue;
          if (/cookie|consent|privacy choices/i.test(el.innerText || '')) el.style.setProperty('display', 'none', 'important');
        }
      });
      await page.waitForTimeout(300);
      let size = VIEWPORT;
      if (shot.selector) {
        // Only the given element, e.g. the product screenshot on a landing page or the first image of a README.
        const target = page.locator(shot.selector).first();
        await target.scrollIntoViewIfNeeded({ timeout: 15000 });
        await page.waitForTimeout(800);
        const box = await target.boundingBox();
        if (!box || box.width < 200 || box.height < 120) throw new Error(`element too small or hidden: ${shot.selector}`);
        await target.screenshot({ path: path.join(root, 'public', rel), type: 'jpeg', quality: 85, animations: 'disabled' });
        size = { width: Math.round(box.width), height: Math.round(box.height) };
      } else {
        await page.screenshot({ path: path.join(root, 'public', rel), type: 'jpeg', quality: 82 });
      }
      result.push({ file: rel, url: shot.url, caption: shot.caption, captured: today, ...size });
      console.log(`ok    ${tool.id} ${i + 1} ${shot.url}`);
    } catch (err) {
      failures.push(`${tool.id}: ${shot.url} (${err.message.split('\n')[0]})`);
      const old = previous.find(p => p.url === shot.url);
      if (old) result.push(old);
      console.log(`FAIL  ${tool.id} ${i + 1} ${shot.url}: ${err.message.split('\n')[0]}`);
    } finally {
      await page.close();
    }
  }
  manifest[tool.id] = result;
  // Drop images that no longer belong to any listed page.
  const keep = new Set(result.map(r => path.basename(r.file)));
  for (const f of fs.readdirSync(path.join(outRoot, tool.id))) if (!keep.has(f)) fs.rmSync(path.join(outRoot, tool.id, f));
}
await browser.close();

const sorted = Object.fromEntries(Object.keys(manifest).sort().map(k => [k, manifest[k]]));
fs.writeFileSync(manifestPath, JSON.stringify(sorted, null, 2) + '\n');
console.log(`\n${failures.length ? `${failures.length} failed:\n  ${failures.join('\n  ')}` : 'All pages captured.'}`);
