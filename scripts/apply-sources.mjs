// Sets vendor (primary) sources on events from a JSON map, after checking each page.
// The map: { "<event id>": "<url>" | { "url": "<url>", "also": ["<url>", ...], "checked": "YYYY-MM-DD" } }
// "checked" is the page's publish date as read earlier by hand or in a dry run; it is used only when the site
// refuses automated requests now (rate limits, bot checks), which this script never tries to get around.
// For each entry it fetches the page, reads its title and publish date, and compares the date with the event.
// With --write it updates the event file:
//   - source_url becomes the vendor URL, source_type primary; the old source moves to secondary_sources
//   - extra vendor links in "also" are added to secondary_sources
//   - an event dated to the month or year gets the page's exact day when the page falls in that period
//   - an unchecked event whose date matches the page becomes verification: verified
// Usage: node scripts/apply-sources.mjs <map.json> [--write]
import fs from 'node:fs';
import YAML from 'yaml';

const [mapFile, ...flags] = process.argv.slice(2);
const write = flags.includes('--write');
const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
const UNCHECKED = new Set(['candidate', 'knowledge', 'secondary', 'partially_verified']);

async function page(url) {
  let r;
  // some sites answer 202/429 while rate-limiting; wait and retry
  for (let i = 0; i < 4; i++) {
    r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (ai-map source check)' } });
    if (r.status !== 202 && r.status !== 429) break;
    await new Promise(res => setTimeout(res, 4000 * (i + 1)));
  }
  const html = r.ok ? await r.text() : '';
  const pick = re => (html.match(re) || [])[1];
  const date = pick(/"datePublished"\s*:\s*"([^"]+)"/) || textDate(pick(/publicationDateText\\?"\s*:\s*\\?"([^"\\]+)/)) || pick(/property="article:published_time"\s+content="([^"]+)"/)
    || pick(/content="([^"]+)"\s+property="article:published_time"/) || pick(/<time[^>]+datetime="([^"]+)"/i) || textDate(pick(/>\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}, 20\d\d)\s*</)) || '';
  const title = (pick(/<title[^>]*>([^<]+)/) || '').replace(/\s+/g, ' ').trim();
  return { status: r.status, finalUrl: r.url, date: date.slice(0, 10), title };
}

// "Jul 7, 2026" -> "2026-07-07" (pages that print the date only as text)
function textDate(t) {
  if (!t) return '';
  const d = new Date(t + ' UTC');
  return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}

const sameDay = (a, b) => a && b && Math.abs(new Date(a) - new Date(b)) <= 864e5; // a day either way for time zones

for (const [id, v] of Object.entries(map)) {
  const { url, also = [], checked } = typeof v === 'string' ? { url: v } : v;
  const file = `data/events/${id}.yaml`;
  if (!fs.existsSync(file)) { console.log(`MISSING EVENT ${id}`); continue; }
  const doc = YAML.parseDocument(fs.readFileSync(file, 'utf8'));
  const e = doc.toJS();
  let p = await page(url);
  if (p.status !== 200 && checked) p = { status: 200, date: checked, title: `(site refused this request; publish date checked earlier: ${checked})` };
  const ed = typeof e.date === 'string' ? e.date : new Date(e.date).toISOString().slice(0, 10);
  let flag = 'ok';
  if (p.status !== 200) flag = `HTTP ${p.status}`;
  else if (!p.date) flag = 'no date on page';
  else if (e.date_precision === 'day' && !sameDay(p.date, ed)) flag = `date differs (event ${ed})`;
  else if (e.date_precision === 'month' && p.date.slice(0, 7) !== ed.slice(0, 7)) flag = `month differs (event ${ed})`;
  else if (e.date_precision === 'year' && p.date.slice(0, 4) !== ed.slice(0, 4)) flag = `year differs (event ${ed})`;
  console.log(`${flag === 'ok' ? 'ok  ' : '!!  '}${id}\n      ${p.date || '?'}  ${p.title}\n      ${url}${flag === 'ok' ? '' : `\n      -> ${flag}`}`);
  if (!write || p.status !== 200) continue;

  const old = e.source_url && e.source_url !== url ? [e.source_url] : [];
  const secondary = [...new Set([...also, ...old, ...(e.secondary_sources || [])])].filter(u => u !== url);
  doc.set('source_url', url);
  doc.set('source_type', 'primary');
  if (secondary.length) {
    if (doc.has('secondary_sources')) doc.set('secondary_sources', secondary);
    else {
      // keep secondary_sources right after source_type
      const items = doc.contents.items;
      const at = items.findIndex(i => i.key.value === 'source_type') + 1;
      const pair = doc.createPair('secondary_sources', secondary);
      items.splice(at, 0, pair);
    }
  }
  if (flag === 'ok' && e.date_precision !== 'day' && p.date) {
    doc.set('date', p.date);
    doc.set('date_precision', 'day');
  }
  if (flag === 'ok' && UNCHECKED.has(e.verification)) doc.set('verification', 'verified');
  reorder(doc);
  fs.writeFileSync(file, doc.toString({ lineWidth: 0 }));
}

// Keep the usual field order, so diffs stay readable.
function reorder(doc) {
  const ORDER = ['date', 'date_precision', 'title', 'label', 'organization', 'product', 'category', 'event_type', 'significance',
    'is_developer_tooling', 'open_weights', 'description', 'tags', 'source_url', 'source_type', 'secondary_sources', 'verification', 'tools', 'notes'];
  const rank = k => { const i = ORDER.indexOf(k); return i < 0 ? ORDER.length : i; };
  doc.contents.items.sort((a, b) => rank(a.key.value) - rank(b.key.value));
}
