// Timeline page: filters, view-width menu, scrollable time plot (a dot and short label per event), detail panel and event log.
// Ported from the original single-file page; lanes and labels now come from data/taxonomy.yaml via events.json.
import * as d3 from 'd3';
import { WIDTHS, DEFAULT_MONTHS } from './timeline-widths.js';

const root = document.getElementById('timeline');
const DATA_URL = root.dataset.src;
const TOOL_URL = root.dataset.tools; // base URL of tool pages, ends with '/'

let LANES = [];
let CAT_NAME = {};
let SIG_NAME = { 1: 'Notable', 2: 'Major', 3: 'Landmark' };
let VER_NAME = {};
let TOOL_NAME = {};
const CAT_LANE = {};

function applyTaxonomy(data) {
  const tx = data.taxonomy;
  LANES = tx.lanes.map(l => ({
    id: l.id, name: l.name, color: `var(--${l.color})`,
    cats: Object.entries(tx.categories).filter(([, c]) => c.lane === l.id).map(([id]) => id),
  }));
  CAT_NAME = Object.fromEntries(Object.entries(tx.categories).map(([id, c]) => [id, c.name]));
  SIG_NAME = tx.significance;
  VER_NAME = tx.verification;
  TOOL_NAME = data.tools || {};
  LANES.forEach(l => l.cats.forEach(c => CAT_LANE[c] = l));
  // state.lanes holds the lanes the URL asked for (readUrl); ids the taxonomy does not have are dropped,
  // and if none is left, every lane is shown.
  const ids = LANES.map(l => l.id), asked = [...state.lanes].filter(id => ids.includes(id));
  state.lanes = new Set(asked.length ? asked : ids);
  // A category from the URL wins over the lanes: it shows that category in its own lane.
  if (state.cat && !tx.categories[state.cat]) state.cat = '';
  if (state.cat) state.lanes = new Set([CAT_LANE[state.cat].id]);
}

const parse = d3.timeParse('%Y-%m-%d');
const fmtDay = d3.timeFormat('%b %-d, %Y'), fmtMon = d3.timeFormat('%b %Y'), fmtYear = d3.timeFormat('%Y');
const fmtShort = d3.timeFormat('%b %Y');
const CHATGPT = parse('2022-11-30');
let FULL;
// How many months the plot's visible width shows; the plot always covers the whole timeline and scrolls.

let ALL = [], META = {};
const state = {
  lanes: new Set(), cat: '', minSig: 1, q: '',
  range: null, win: DEFAULT_MONTHS, selected: null, layout: 'single',
};

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// ---------- URL: the filters and view settings that differ from the defaults ----------
// They are kept in the query string, so a copied link opens the same view, e.g.
//   ?lanes=devtools,models&sig=major&q=claude+code&show=3m&layout=lanes#<event id>
// or, for one category, ?cat=model_gateway (it selects that category's lane).
// The hash stays the selected event. A value the page does not know is ignored, and that setting keeps its
// default. Other parameters (utm_… and the like) are left as they are.
const URL_KEYS = ['lanes', 'cat', 'sig', 'q', 'show', 'layout'];
const SIG_KEY = { 2: 'major', 3: 'landmark' };

function readUrl() {
  const p = new URLSearchParams(location.search);
  const sig = Object.keys(SIG_KEY).find(k => SIG_KEY[k] === p.get('sig'));
  if (sig) state.minSig = +sig;
  const w = WIDTHS.find(x => x.id === p.get('show'));
  if (w) state.win = w.months;
  if (p.get('layout') === 'lanes') state.layout = 'lanes';
  const q = (p.get('q') || '').trim();
  $('search').value = q; state.q = q.toLowerCase();
  state.lanes = new Set((p.get('lanes') || '').split(',').filter(Boolean)); // checked in applyTaxonomy
  state.cat = p.get('cat') || ''; // checked in applyTaxonomy
}

function writeUrl() {
  const w = WIDTHS.find(x => x.months === state.win);
  const ours = {
    lanes: !state.cat && state.lanes.size < LANES.length ? LANES.filter(l => state.lanes.has(l.id)).map(l => l.id).join(',') : '',
    cat: state.cat,
    sig: SIG_KEY[state.minSig] || '',
    q: state.q ? $('search').value.trim() : '',
    show: w && state.win !== DEFAULT_MONTHS ? w.id : '',
    layout: state.layout === 'single' ? '' : state.layout,
  };
  const other = location.search.slice(1).split('&').filter(s => s && !URL_KEYS.includes(s.split('=')[0]));
  // commas and spaces stay readable: lanes=devtools,models&q=claude+code
  const enc = v => encodeURIComponent(v).replace(/%2C/gi, ',').replace(/%20/g, '+');
  const qs = [...URL_KEYS.filter(k => ours[k]).map(k => `${k}=${enc(ours[k])}`), ...other].join('&');
  const next = location.pathname + (qs ? '?' + qs : '') + location.hash;
  if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next);
}

// The page renders the controls in their default state; this puts them in step with `state`.
// Before the data has loaded, no known lane in state.lanes means all lanes (see applyTaxonomy).
function syncControls() {
  const chips = [...$('laneChips').querySelectorAll('.chip')], lane = b => b.id.replace(/^lane-/, '');
  const any = chips.some(b => state.lanes.has(lane(b)));
  chips.forEach(b => b.setAttribute('aria-pressed', !any || state.lanes.has(lane(b))));
  $('catSel').value = state.cat;
  $('sigSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.sig === state.minSig));
  $('layoutSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.layout === state.layout));
  const rs = $('rangeSel');
  if (rs.options.length) rs.value = String(state.win);
  syncSummary();
}

// Narrow screens: the folded filters name what is active, so a filtered list does not look like the full one.
// Read from the controls, which are in the page before the data is.
function syncSummary() {
  const chips = [...$('laneChips').querySelectorAll('.chip')], on = chips.filter(b => b.getAttribute('aria-pressed') === 'true');
  const cat = $('catSel').value && $('catSel').selectedOptions[0].text.replace(/ \(\d+\)$/, '');
  const q = $('search').value.trim();
  $('filterOn').textContent = [
    cat || (on.length < chips.length ? on.map(b => b.children[1].textContent).join(', ') : ''),
    state.minSig > 1 ? $('sigSeg').querySelector('[aria-pressed="true"]').textContent : '',
    q && `“${q}”`,
  ].filter(Boolean).join(' · ');
}


function fmtDate(e) {
  return e.date_precision === 'day' ? fmtDay(e.d) : e.date_precision === 'month' ? fmtMon(e.d) : fmtYear(e.d);
}
function shortLabel(e) {
  if (e.label) return e.label;
  const all = e.product.join(', ');
  if (all && all.length <= 24) return all;
  const p = (e.product[0] || '').trim();
  if (p && p.length <= 24) return p;
  const t = e.title || '';
  return t.length > 26 ? t.slice(0, 25).trimEnd() + '…' : t;
}

// ---------- load ----------
function load() {
  fetch(DATA_URL)
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(showFallback);
}
function showFallback(err) {
  $('status').textContent = 'The event data did not load.'; $('plotWrap').classList.add('drawn');
  const box = el('div', 'fallback', `Could not load ${DATA_URL}${err && err.message ? ` (${err.message})` : ''}. Reload the page to try again.`);
  $('chartPanel').append(box);
}

function init(data) {
  META = data.meta || {};
  applyTaxonomy(data);
  // Categories added to the dataset later still show up: named from their id, placed in the last lane.
  (data.events || []).forEach(e => { if (!CAT_NAME[e.category]) CAT_NAME[e.category] = e.category.replace(/_/g, ' ').replace(/^./, s => s.toUpperCase()); });
  ALL = (data.events || []).map(e => ({
    ...e, product: e.product || [], tools: e.tools || [], d: parse(e.date), significance: +e.significance,
    lane: CAT_LANE[e.category] || LANES[LANES.length - 1],
  })).filter(e => e.d);
  ALL.forEach(e => { e.label = shortLabel(e); e.search = [e.title, e.label, e.organization, e.product.join(' '), e.description, (e.tags || []).join(' '), CAT_NAME[e.category], e.tools.map(t => TOOL_NAME[t]).join(' ')].join(' ').toLowerCase(); });
  ALL.sort((a, b) => a.d - b.d || b.significance - a.significance);
  ALL.forEach(e => e.rank = LANES.indexOf(e.lane)); // lane order from the taxonomy: Coding tools first

  const first = d3.timeMonth.floor(ALL[0].d), last = d3.timeMonth.offset(d3.timeMonth.floor(ALL[ALL.length - 1].d), 1);
  FULL = [first, last];
  state.range = FULL; // the plot always spans all events
  // A deep link (#event-id) selects that event in the log; otherwise nothing is selected and the card is hidden.
  const linked = ALL.find(e => e.id === decodeURIComponent(location.hash.slice(1)));
  state.selected = linked || null;

  buildControls();
  buildFooter();
  renderAll();
  new ResizeObserver(() => renderChart()).observe($('chartScroll'));
  // The plot is as high as the window allows. clientHeight, not innerHeight: a phone's address bar must not redraw it.
  let high = document.documentElement.clientHeight;
  addEventListener('resize', () => { const h = document.documentElement.clientHeight; if (h !== high) { high = h; if (!NARROW.matches) renderChart(); } });
  let raf = 0; $('chartScroll').addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(updateStatus); });
  if (document.fonts) document.fonts.ready.then(() => { textWidth.reset(); renderChart(); });
  initTip();
  initLine();
  BESIDE.addEventListener('change', placeDetail);
  // renderAll has dropped the linked event if the link's own filters hide it (?sig=landmark#<a notable event>)
  if (state.selected) requestAnimationFrame(() => select(state.selected, { centerPlot: true, reveal: true }));
  addEventListener('hashchange', () => {
    const e = ALL.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
    if (!e || e === state.selected) return;
    if (passes(e)) select(e, { centerPlot: true, reveal: true });
    else setHash(state.selected); // the filters hide it: keep the selection, and the hash that names it
  });
}

// ---------- filtering ----------
function passes(e) {
  if (!state.lanes.has(e.lane.id)) return false;
  if (state.cat && e.category !== state.cat) return false;
  if (e.significance < state.minSig) return false;
  if (state.q) { for (const w of state.q.split(/\s+/)) if (w && !e.search.includes(w)) return false; }
  return true;
}
const filtered = () => ALL.filter(passes);

// ---------- controls ----------
function buildControls() {
  const chips = $('laneChips');
  $('filterToggle').addEventListener('click', ev => {
    const b = ev.currentTarget;
    b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true');
    markPlace(); // the log has moved
  });
  // The chips come with the page (index.astro), so the filters do not move when this runs. A lane the page
  // does not have yet (the dataset is newer than the build) gets its chip here; the counts are refreshed.
  LANES.forEach(l => {
    const n = ALL.filter(e => e.lane === l).length;
    let b = $('lane-' + l.id);
    if (!b) {
      b = el('button', 'chip'); b.type = 'button'; b.id = 'lane-' + l.id;
      b.style.setProperty('--c', l.color); b.setAttribute('aria-pressed', 'true');
      b.append(el('span', 'sw'), el('span', null, l.name), el('span', 'n', n));
      b.title = 'Click: show only this lane (click again for all). Ctrl/⌘+click: add or remove it.';
      chips.append(b);
    }
    b.querySelector('.n').textContent = n;
    b.addEventListener('click', ev => { pickLane(l.id, ev.ctrlKey || ev.metaKey); renderAll(); });
  });
  // Category menu: one category, shown in its lane; "All categories" goes back to every lane.
  $('catSel').addEventListener('change', ev => {
    state.cat = ev.target.value;
    state.lanes = new Set(state.cat ? [CAT_LANE[state.cat].id] : LANES.map(l => l.id));
    syncControls(); renderAll();
  });
  $('sigSeg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    state.minSig = +b.dataset.sig;
    syncControls(); renderAll();
  }));
  let t; $('search').addEventListener('input', e => {
    clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); renderAll(); }, 120);
  });
  $('layoutSeg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    state.layout = b.dataset.layout;
    syncControls(); renderChart(); writeUrl();
  }));
  // View width: how many months fit in the visible part of the plot
  const rs = $('rangeSel');
  if (!rs.options.length) WIDTHS.forEach(w => rs.append(new Option(w.label, w.months))); // the page renders them
  syncControls(); // the lanes are known now; this also sets the menu, which may have just been filled
  rs.addEventListener('change', () => { state.win = +rs.value; renderChart(); writeUrl(); });
  // Ctrl+wheel over the plot (a trackpad pinch arrives the same way) steps through the same widths,
  // keeping the date under the pointer where it is. Small deltas add up, and steps are spaced out a little.
  let acc = 0, quietUntil = 0;
  $('plotWrap').addEventListener('wheel', ev => {
    if (!ev.ctrlKey || !plot.x) return; // plot.x is null while the narrow-screen line is shown
    ev.preventDefault(); // stop the browser's own page zoom
    if (ev.timeStamp < quietUntil) return;
    acc += ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY;
    if (Math.abs(acc) < 50) return;
    const i = Math.max(0, WIDTHS.findIndex(w => w.months === state.win));
    const next = Math.max(0, Math.min(WIDTHS.length - 1, i + (acc < 0 ? 1 : -1))); // wheel up = zoom in
    acc = 0; quietUntil = ev.timeStamp + 120;
    if (next === i) return;
    const sc = $('chartScroll'), box = sc.getBoundingClientRect();
    const off = Math.max(0, Math.min(sc.clientWidth, ev.clientX - box.left));
    const at = plot.x.invert(sc.scrollLeft + off);
    state.win = WIDTHS[next].months; rs.value = String(state.win);
    renderChart();
    sc.scrollLeft = plot.x(at) - off;
    writeUrl();
  }, { passive: false });
}
// Lane chips: a click shows only that lane, and clicking the sole selected lane again shows all lanes.
// Ctrl/⌘+click adds the lane to the selection or removes it; removing the last one shows all lanes.
function pickLane(id, additive) {
  state.cat = ''; // a lane click leaves the category menu
  const all = LANES.map(l => l.id), s = state.lanes;
  const isAll = s.size === all.length;
  if (additive) {
    if (isAll) state.lanes = new Set([id]);
    else { s.has(id) ? s.delete(id) : s.add(id); if (!s.size) state.lanes = new Set(all); }
  } else {
    state.lanes = s.size === 1 && s.has(id) ? new Set(all) : new Set([id]);
  }
  syncControls();
}

function renderAll() {
  // The card belongs to a row in the log: when the filters hide that row, nothing is selected.
  if (state.selected && !passes(state.selected)) { state.selected = null; setHash(null); }
  renderChart(); renderDetail(); renderList(); placeDetail(); markPlace(); syncSummary();
  writeUrl();
}

// ---------- plot: time on x, a dot and a short label per event ----------
// The date axis is at the top and events hang from it in rows, the most significant nearest the axis. No two labels
// overlap. The plot is about one screen high: events that get no label within it are bare dots under the rows,
// and a "+N more" below them opens a closer view, where they have room.
const R = { 1: 3.5, 2: 5, 3: 8 }; // diameters 7, 10, 16 px: area roughly 1 : 2 : 5
const FONT = { 1: 12, 2: 12, 3: 13 };
const ROW = 20, PAD = 8, AXIS = 44, LEFT = 14, RIGHT = 24, LABEL_GAP = 5;
const MIN_ROWS = 20, LANE_ROWS = 6;      // rows of labels: at least, on a low window; at most, per lane in "By lane"
const DOT = 8, DOT_ROWS = 9, MORE = 24;  // bare dots: their pitch and most rows; height of the "+N more" line
const plot = { x: null, evts: [] };
let tipFor = null, tipNode = null;
const monthsIn = r => d3.timeMonth.range(r[0], r[1]);
const WEIGHT = { 1: 400, 2: 500, 3: 600 };

const textWidth = (() => {
  const ctx = document.createElement('canvas').getContext('2d');
  const cache = new Map();
  const fn = (text, sig) => {
    const k = sig + '|' + text;
    if (!cache.has(k)) {
      ctx.font = `${WEIGHT[sig]} ${FONT[sig]}px ${getComputedStyle(document.body).fontFamily}`;
      cache.set(k, ctx.measureText(text).width);
    }
    return cache.get(k);
  };
  fn.reset = () => cache.clear();
  return fn;
})();

// Places events in rows from the axis down: by significance, then in lane order (Coding tools first), then by date.
// A label goes to the right of its dot, or to the left where only that side is free. What does not fit in `max` rows
// is returned in `rest`, placed as bare dots; a dot without room even there has no _y and is only counted.
function pack(evts, x, W, max) {
  const rows = [], rest = [];
  evts.slice().sort((a, b) => b.significance - a.significance || a.rank - b.rank || a.d - b.d).forEach(e => {
    const cx = e._x = x(e.d), r = R[e.significance], w = LABEL_GAP + textWidth(e.label, e.significance) + 10;
    const right = [cx - r - 4, cx + r + w], left = [cx - r - w, cx + r + 4];
    const sides = right[1] > W ? [left] : left[0] < 0 ? [right] : [right, left];
    for (let j = 0; j < max; j++) {
      const row = rows[j] ||= [], box = sides.find(([a, b]) => !row.some(([c, d]) => a < d && b > c));
      if (box) { row.push(box); e._y = j; e._box = box; e._side = box === left ? -1 : 1; return; }
    }
    rest.push(e);
  });
  const ends = []; // of each row of bare dots
  rest.sort((a, b) => a.d - b.d || b.significance - a.significance).forEach(e => {
    let j = 0; while (j < DOT_ROWS && ends[j] > e._x - DOT) j++;
    e._side = 0; e._y = j < DOT_ROWS ? j : null;
    if (e._y != null) ends[j] = e._x;
  });
  return { rows: rows.length, rest, dots: ends.length, h: PAD * 2 + rows.length * ROW + (rest.length ? ends.length * DOT + MORE : 0) };
}

// Rows of labels that fit in the window below the filters; the 1-month view shows them all, however high it gets.
function maxRows() {
  if (state.win === 1) return Infinity;
  if (state.layout !== 'single') return LANE_ROWS;
  const top = $('plotWrap').getBoundingClientRect().top + scrollY;
  return Math.max(MIN_ROWS, Math.floor((document.documentElement.clientHeight - top - AXIS - PAD * 2 - 10) / ROW));
}

function renderChart() {
  if (!state.range) return;
  $('plotWrap').classList.add('drawn'); // drops the height held for the plot until its first draw (timeline.css)
  if (NARROW.matches) { renderLine(); return; }
  const scroll = $('chartScroll');
  const single = state.layout === 'single';
  $('plotWrap').classList.toggle('single', single); // before measuring: the lane column takes width
  const avail = scroll.clientWidth || 1000;
  const months = monthsIn(state.range);
  // the chosen number of months fills the visible width; the rest of the timeline is reached by scrolling
  const fitW = Math.max(200, avail - LEFT - RIGHT);
  const pxm = state.win && state.win < months.length ? fitW / state.win : fitW / months.length; // pixels per month
  const plotW = Math.round(pxm * months.length);
  // keep the date at the centre of the view where it was (after a filter, width or resize change)
  const centre = plot.x ? plot.x.invert(scroll.scrollLeft + scroll.clientWidth / 2) : null;
  const W = LEFT + plotW + RIGHT;
  const x = d3.scaleTime().domain(state.range).range([LEFT, LEFT + plotW]);
  const evts = filtered();
  plot.x = x; plot.evts = evts;
  const lanes = LANES.filter(l => state.lanes.has(l.id));

  hideTip();
  const svg = d3.select('#plot'), side = $('plotLanes');
  svg.selectAll('*').remove(); side.replaceChildren();

  // geometry: one shared area (single), or one band per lane
  const max = maxRows(), byLane = d3.group(evts, e => e.lane.id);
  let y = AXIS;
  const geo = (single ? [null] : lanes).map((l, i) => {
    const list = l ? byLane.get(l.id) || [] : evts;
    let p = pack(list, x, W, max);
    // the bare dots and "+N more" need height too: in one plot they take it from the rows of labels
    if (single && p.rest.length) p = pack(list, x, W, Math.max(MIN_ROWS, max - Math.ceil((DOT_ROWS * DOT + MORE) / ROW)));
    const g = { ...p, h: Math.max(p.h, single ? 40 : 66), l, i: single ? 1 : i, list, y0: y }; // 66: a lane name on two lines and its count
    y += g.h;
    return g;
  });
  const tall = y - AXIS > 640, H = y + (tall ? 24 : 1); // a high plot repeats the months at the bottom
  svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`);
  side.style.height = H + 'px';

  // bands
  const bands = svg.append('g').attr('class', 'bands');
  geo.forEach(g => {
    if (g.i % 2 === 0) bands.append('rect').attr('x', 0).attr('width', W).attr('y', g.y0).attr('height', g.h).attr('class', 'band');
    bands.append('line').attr('x1', 0).attr('x2', W).attr('y1', g.y0 + .5).attr('y2', g.y0 + .5).attr('class', g === geo[0] ? 'baseline' : 'lane-rule');
  });
  if (tall) bands.append('line').attr('x1', 0).attr('x2', W).attr('y1', y + .5).attr('y2', y + .5).attr('class', 'lane-rule');

  // month and year grid + axis: years on the first line, months on the second
  const grid = svg.append('g').attr('class', 'grid');
  // zoomed in far enough, days get faint lines and numbers: every day from ~28 px a day, else every Monday
  const pxd = pxm / 30.4, dayMode = pxd >= 8;
  if (dayMode) {
    const days = pxd >= 28 ? d3.timeDay.range(state.range[0], state.range[1]) : d3.timeMonday.range(state.range[0], state.range[1]);
    days.forEach(d => {
      if (d.getDate() === 1) return; // month lines and labels already mark the 1st
      const xx = Math.round(x(d)) + .5;
      grid.append('line').attr('x1', xx).attr('x2', xx).attr('y1', AXIS - 6).attr('y2', y).attr('class', 'dy');
      // the month name sits at the start of the month in this mode; keep day numbers clear of it
      if (x(d) - x(d3.timeMonth.floor(d)) < 34) return;
      grid.append('text').attr('x', xx + 3).attr('y', AXIS - 10).attr('class', 'ax-d').text(d.getDate());
    });
  }
  const ticks = [...months, state.range[1]];
  const monthFmt = pxm >= 44 ? d3.timeFormat('%b') : pxm >= 16 ? (d => d3.timeFormat('%b')(d)[0]) : null;
  ticks.forEach((m, i) => {
    const xx = Math.round(x(m)) + .5, jan = m.getMonth() === 0;
    grid.append('line').attr('x1', xx).attr('x2', xx).attr('y1', jan ? 4 : AXIS - 6).attr('y2', y).attr('class', jan ? 'yr' : 'mo');
    if (i === months.length) return;
    const mid = (x(m) + x(d3.timeMonth.offset(m, 1))) / 2;
    const quarterly = !monthFmt && m.getMonth() % 3 === 0, atStart = quarterly || dayMode;
    if (monthFmt || quarterly) {
      const t = quarterly ? d3.timeFormat('%b')(m) : monthFmt(m);
      [AXIS - 10, ...(tall ? [y + 16] : [])].forEach(ty =>
        grid.append('text').attr('x', atStart ? x(m) + 3 : mid).attr('y', ty).attr('class', 'ax-m' + (atStart ? ' start' : '')).text(t));
    }
    // the first month gets a year label only if the next January is not right next to it
    const nextJan = d3.timeYear.ceil(d3.timeDay.offset(m, 1));
    if (jan || (i === 0 && (nextJan >= state.range[1] || x(nextJan) - x(m) > 44))) grid.append('text').attr('x', x(m) + 4).attr('y', 15).attr('class', 'ax-y').text(fmtYear(m));
  });
  if (CHATGPT >= state.range[0] && CHATGPT < state.range[1]) {
    const cx = Math.round(x(CHATGPT)) + .5;
    grid.append('line').attr('x1', cx).attr('x2', cx).attr('y1', 4).attr('y2', y).attr('class', 'marker');
    // left of its line, clear of the year label on either side; left out when the year before is too narrow for it
    if (pxm * 11 > 140) grid.append('text').attr('x', cx - 4).attr('y', 14).attr('text-anchor', 'end').attr('class', 'ax-note').text('ChatGPT launch');
  }

  // lane names, in the sticky column on the left
  if (!single) {
    const corner = el('div', 'pl-corner label', 'Lane'); corner.style.height = AXIS + 'px'; side.append(corner);
    geo.forEach(g => {
      const n = el('div', 'pl-lane' + (g.i % 2 === 0 ? ' alt' : ''));
      n.style.top = g.y0 + 'px'; n.style.height = g.h + 'px'; n.style.setProperty('--c', g.l.color);
      const nm = el('div', 'nm'); nm.append(el('i'), el('span', null, g.l.name));
      n.append(nm, el('div', 'ct', `${g.list.length} event${g.list.length === 1 ? '' : 's'}`));
      side.append(n);
    });
  }

  // events
  const pts = svg.append('g').attr('class', 'pts');
  geo.forEach(g => {
    const dotsTop = g.y0 + PAD + g.rows * ROW;
    g.list.forEach(e => {
      if (e._y == null) return;
      const bare = !e._side, r = bare ? (e.significance > 1 ? 3.5 : 2.75) : R[e.significance];
      const cy = bare ? dotsTop + e._y * DOT + DOT / 2 : g.y0 + PAD + e._y * ROW + ROW / 2;
      const ow = e.category === 'open_weights_model' || e.open_weights === true;
      const p = pts.append('g').attr('class', `pt s${e.significance}${bare ? ' bare' : ''}`).attr('id', 'p-' + e.id)
        .attr('transform', `translate(${e._x},${cy})`).attr('tabindex', 0).attr('role', 'button')
        .attr('aria-label', `${e.title}, ${fmtDate(e)}`).style('--c', e.lane.color);
      if (state.selected === e) p.attr('aria-current', 'true');
      const [x0, x1] = bare ? [e._x - DOT / 2, e._x + DOT / 2] : e._box, h = bare ? DOT : ROW;
      p.append('rect').attr('class', 'hit').attr('x', x0 - e._x).attr('y', -h / 2).attr('width', x1 - x0).attr('height', h).attr('rx', bare ? 2 : 4);
      p.append('circle').attr('class', 'ring').attr('r', r + (bare ? 1.5 : 3));
      p.append('circle').attr('class', 'mk' + (ow ? ' ow' : '')).attr('r', ow ? r - 1 : r);
      if (bare) p.append('title').text(e.label);
      else p.append('text').attr('x', e._side * (r + LABEL_GAP)).attr('text-anchor', e._side < 0 ? 'end' : 'start').attr('dy', '.35em').text(e.label);
      const node = p.node();
      // A click opens the popup (a second click on the same dot closes it); it does not change the selection.
      node.addEventListener('click', () => (tipFor === e ? hideTip() : showTip(e, node)));
      onKey(node);
    });
    if (g.rest.length) drawMore(svg, g.rest, x, pxm, dotsTop + g.dots * DOT + 16);
  });

  // first render: show the most recent months
  scroll.scrollLeft = centre ? x(centre) - scroll.clientWidth / 2 : scroll.scrollWidth;
  if (!evts.length) svg.append('text').attr('class', 'ax-note').attr('x', scroll.scrollLeft + avail / 2).attr('y', AXIS + 24).attr('text-anchor', 'middle').text('No events match these filters.');
  updateStatus();
}
function onKey(node) {
  node.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); node.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
}

// "+N more": the events without a label, counted per month, or per quarter or year when months are too narrow for it.
// A click shows that period across the width of the plot, where more labels fit; one month always fits them all.
function drawMore(svg, rest, x, pxm, y) {
  const [unit, n] = pxm >= 40 ? [d3.timeMonth, 1] : pxm * 3 >= 40 ? [d3.timeMonth.every(3), 3] : [d3.timeYear, 12];
  d3.rollups(rest, v => v.length, e => +unit.floor(e.d)).forEach(([t, count]) => {
    const from = new Date(t), to = d3.timeMonth.offset(from, n);
    const g = svg.append('g').attr('class', 'more').attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', `${count} more in ${n === 12 ? fmtYear(from) : fmtMon(from)}: show this period closer`);
    g.append('text').attr('x', (x(from) + x(to)) / 2).attr('y', y).text(`+${count}${pxm * n >= 76 ? ' more' : ''}`);
    g.node().addEventListener('click', () => {
      state.win = n === 1 || state.win === 3 ? 1 : n;
      syncControls(); renderChart(); writeUrl();
      $('chartScroll').scrollLeft = plot.x(from) - LEFT;
      $('rangeSel').focus({ preventScroll: true }); // the button is gone; this menu is the way back out
    });
    onKey(g.node());
  });
}

// Status line: events matching the filters, and the months currently visible.
function updateStatus() {
  const s = $('status'); if (!plot.x) return;
  const sc = $('chartScroll');
  const last = d3.timeDay.offset(FULL[1], -1);
  const d0 = d3.max([FULL[0], plot.x.invert(sc.scrollLeft)]), d1 = d3.min([last, plot.x.invert(sc.scrollLeft + sc.clientWidth)]);
  const visible = plot.evts.filter(e => e.d >= d0 && e.d <= d1).length;
  s.replaceChildren(el('strong', null, plot.evts.length), ` of ${ALL.length} events · showing ${fmtShort(d0) === fmtShort(d1) ? '' : `${fmtShort(d0)} – `}${fmtShort(d1)} (${visible} in view)`);
}

// ---------- narrow screens: the plot collapses into one line ----------
// The whole timeline on a single line, a dot per event, pinned to the top of the screen while the event log scrolls
// under it. A marker shows the date the log is at; a tap or a sideways drag on the line moves the log to that date.
const NARROW = matchMedia('(max-width: 640px)'); // same width as in timeline.css
const LINE = { h: 60, y: 30, pad: 16, r: { 1: 1.25, 2: 2, 3: 3.5 } }; // h: also in timeline.css
let lineX = null, listed = []; // listed: the events in the log, in the order of its rows
let jumped = null; // the event last picked on the line, and the scroll position it gave

function renderLine() {
  hideTip();
  plot.x = null; // the full plot is gone; if the window gets wider it opens at the most recent months again
  const W = $('chartScroll').clientWidth, x = lineX = d3.scaleTime().domain(state.range).range([LINE.pad, W - LINE.pad]);
  $('plotLanes').replaceChildren();
  const svg = d3.select('#plot');
  svg.selectAll('*').remove();
  svg.attr('width', W).attr('height', LINE.h).attr('viewBox', `0 0 ${W} ${LINE.h}`);
  svg.append('line').attr('class', 'ln').attr('x1', LINE.pad).attr('x2', W - LINE.pad).attr('y1', LINE.y).attr('y2', LINE.y);
  // years; the first one, usually a part of a year, only if its label fits before the next
  [state.range[0], ...d3.timeYear.range(d3.timeDay.offset(state.range[0], 1), state.range[1])].forEach((d, i, all) => {
    if (i) svg.append('line').attr('class', 'ln').attr('x1', x(d)).attr('x2', x(d)).attr('y1', LINE.y).attr('y2', LINE.h - 6);
    if (i || !all[1] || x(all[1]) - x(d) > 32) svg.append('text').attr('class', 'ln-y').attr('x', x(d) + (i ? 4 : 0)).attr('y', LINE.h - 7).text(fmtYear(d));
  });
  // small dots first, so landmarks end up on top
  svg.append('g').selectAll('circle').data(d3.sort(filtered(), e => e.significance)).join('circle')
    .attr('class', e => 'ln-pt s' + e.significance).attr('cx', e => x(e.d)).attr('cy', LINE.y).attr('r', e => LINE.r[e.significance])
    .style('--c', e => e.lane.color);
  const here = svg.append('g').attr('class', 'ln-here').attr('id', 'lineHere');
  here.append('line').attr('y1', LINE.y - 11).attr('y2', LINE.y + 11);
  here.append('text').attr('y', LINE.y - 16);
  markPlace();
}

// Puts the marker at the date of the event being read: the first row below the line, or the event card under the line.
function markPlace() {
  const here = $('lineHere'); if (!here || !lineX) return;
  here.style.display = listed.length ? '' : 'none';
  if (!listed.length) return;
  let edge = $('chartPanel').getBoundingClientRect().bottom + 8;
  const card = $('detail').getBoundingClientRect(); // all zeros while it is hidden
  let e = card.top <= edge && card.bottom > edge ? state.selected : null;
  if (!e && jumped && jumped.y === scrollY) e = jumped.e; // until the next scroll the marker stays under the finger
  if (!e) {
    // The last rows cannot scroll up to the line, so over the last screen the reading edge moves down to the bottom.
    const left = document.documentElement.scrollHeight - innerHeight - scrollY;
    edge += Math.max(0, innerHeight - edge - left);
    const i = d3.bisector(v => document.getElementById('ev-' + v.id).getBoundingClientRect().bottom).right(listed, edge);
    e = listed[Math.min(i, listed.length - 1)];
  }
  const cx = lineX(e.d), [x0, x1] = lineX.range();
  d3.select(here).select('line').attr('x1', cx).attr('x2', cx);
  d3.select(here).select('text').attr('x', Math.max(x0 + 28, Math.min(x1 - 28, cx))).text(fmtShort(e.d));
}

function initLine() {
  const sc = $('chartScroll');
  const go = ev => {
    if (!listed.length) return;
    const at = lineX.invert(ev.clientX - sc.getBoundingClientRect().left);
    const e = d3.least(listed, v => Math.abs(v.d - at));
    document.getElementById('ev-' + e.id).scrollIntoView({ block: 'start' });
    jumped = { e, y: scrollY };
    markPlace();
  };
  // A press alone does nothing: it may be the start of a vertical scroll of the page.
  let from = 0;
  sc.addEventListener('pointerdown', ev => { if (NARROW.matches) { from = ev.clientX; sc.setPointerCapture(ev.pointerId); } });
  sc.addEventListener('pointermove', ev => { if (NARROW.matches && ev.buttons && Math.abs(ev.clientX - from) > 6) go(ev); });
  sc.addEventListener('click', ev => { if (NARROW.matches) go(ev); });
  let raf = 0;
  addEventListener('scroll', () => { if (NARROW.matches) { cancelAnimationFrame(raf); raf = requestAnimationFrame(markPlace); } }, { passive: true });
}

// ---------- popup (opened by clicking a dot) ----------
function fmtDateLong(e) {
  if (e.date_precision === 'day') return d3.timeFormat('%A, %B %-d, %Y')(e.d);
  if (e.date_precision === 'month') return `${d3.timeFormat('%B %Y')(e.d)} (day not known)`;
  return `${fmtYear(e.d)} (month not known)`;
}
function linkList(urls) {
  const s = el('span', 'links');
  urls.forEach((u, i) => {
    if (i) s.append(', ');
    const a = el('a', null, hostOf(u)); a.href = u; a.target = '_blank'; a.rel = 'noopener'; s.append(a);
  });
  return s;
}
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }

function buildCard(e) {
  const tip = $('tip');
  tip.replaceChildren();
  tip.style.setProperty('--c', e.lane.color);
  const head = el('div', 'tc-head');
  head.append(el('i'), el('span', null, CAT_NAME[e.category]), el('span', 'tc-sig', SIG_NAME[e.significance]));
  tip.append(head, el('div', 'tc-title', e.title), el('div', 'tc-date', fmtDateLong(e)));
  if (e.description) tip.append(el('p', 'tc-desc', e.description));

  const dl = el('dl', 'tc-facts');
  const row = (k, v) => { if (v == null || v === '') return; dl.append(el('dt', null, k)); const dd = el('dd'); typeof v === 'string' ? dd.textContent = v : dd.append(v); dl.append(dd); };
  row('Organization', e.organization);
  row('Product', e.product.join(', '));
  row('Type', e.event_type ? e.event_type.replace(/_/g, ' ') : '');
  if (e.tools.length) {
    const s = el('span');
    e.tools.forEach((t, i) => { if (i) s.append(', '); const a = el('a', null, TOOL_NAME[t] || t); a.href = TOOL_URL + t + '/'; s.append(a); });
    row('Tracked tool', s);
  }
  const src = el('span', 'tc-src');
  if (e.source_url) {
    const a = el('a', null, hostOf(e.source_url) + ' ↗'); a.href = e.source_url; a.target = '_blank'; a.rel = 'noopener';
    src.append(a, ' ');
  } else src.append(el('span', 'muted', 'none yet '));
  if (e.source_url && e.source_type === 'primary') src.append(el('span', 'official', 'official'), ' ');
  src.append(el('span', 'ver ' + e.verification, VER_NAME[e.verification] || e.verification));
  row('Source', src);
  if (e.secondary_sources && e.secondary_sources.length) row('Also', linkList(e.secondary_sources));
  tip.append(dl);
  if (e.tags && e.tags.length) { const t = el('div', 'tags'); e.tags.forEach(x => t.append(el('span', 'tag', x))); tip.append(t); }

  const foot = el('div', 'tc-foot');
  const more = el('button', null, 'Full record ↓'); more.type = 'button';
  more.addEventListener('click', () => select(e, { reveal: true }));
  foot.append(more);
  tip.append(foot);
}

function showTip(e, node) {
  const tip = $('tip');
  if (tipFor !== e) { tipFor = e; buildCard(e); }
  tipNode = node;
  tip.hidden = false;
  document.querySelectorAll('.pt.on').forEach(n => n.classList.remove('on'));
  node.classList.add('on');
  $('plot').classList.add('hovering');
  // place beside the dot, inside the viewport
  const dot = node.querySelector('.mk').getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight, vw = innerWidth, vh = innerHeight;
  let left = dot.right + 14;
  if (left + tw > vw - 8) left = dot.left - tw - 14;
  if (left < 8) left = Math.max(8, Math.min(vw - tw - 8, dot.left - tw / 2));
  let top = dot.top - 18;
  if (top + th > vh - 8) top = vh - th - 8;
  tip.style.left = left + 'px'; tip.style.top = Math.max(8, top) + 'px';
}
function hideTip() {
  $('tip').hidden = true; tipFor = null; tipNode = null;
  document.querySelectorAll('.pt.on').forEach(n => n.classList.remove('on'));
  const p = $('plot'); if (p) p.classList.remove('hovering');
}
function initTip() {
  const tip = $('tip');
  addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || tip.hidden) return;
    const back = tipNode; hideTip(); if (back) back.focus(); // keyboard users land back on the dot
  });
  addEventListener('pointerdown', ev => { if (!tip.hidden && !tip.contains(ev.target) && !ev.target.closest('.pt')) hideTip(); });
  addEventListener('scroll', () => hideTip(), { passive: true });
  $('chartScroll').addEventListener('scroll', () => hideTip(), { passive: true });
}

function markSelected() {
  document.querySelectorAll('[aria-current="true"]').forEach(r => r.removeAttribute('aria-current'));
  const e = state.selected; if (!e) return;
  ['ev-', 'p-'].forEach(p => { const n = document.getElementById(p + e.id); if (n) n.setAttribute('aria-current', 'true'); });
}

function setHash(e) {
  history.replaceState(null, '', e ? '#' + encodeURIComponent(e.id) : location.pathname + location.search);
}

// Selects an event in the log (or clears the selection with null); the card shows the selected event only.
//   centerPlot: scroll the plot sideways to the event's dot (a click in the log, a deep link);
//   reveal:     bring the selection into view (the popup's "Full record", a deep link).
function select(e, { centerPlot = false, reveal = false } = {}) {
  const row = e && document.getElementById('ev-' + e.id), was = row ? row.getBoundingClientRect().top : 0;
  state.selected = e;
  setHash(e);
  renderDetail(); placeDetail(); markSelected();
  if (!e) return;
  hideTip();
  if (centerPlot) {
    const sc = $('chartScroll');
    if (plot.x) sc.scrollLeft = plot.x(e.d) - sc.clientWidth / 2;
  }
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  if (!row) return;
  // Wide screens: the card is sticky beside the log, so the row is what needs to be in view.
  if (BESIDE.matches) { if (reveal) row.scrollIntoView({ behavior, block: 'center' }); return; }
  // Narrower ones: the card opens under its row. From elsewhere, go to the row at once: it can be hundreds of rows away.
  if (reveal) { row.scrollIntoView({ block: 'start' }); return; }
  // A tap: a card that was open above has closed, so first put the row back where it was tapped. Then, if the card
  // ends below the window, scroll just enough to show it, but keep its row in view.
  scrollBy(0, row.getBoundingClientRect().top - was);
  const below = $('detail').getBoundingClientRect().bottom + 8 - innerHeight;
  if (below > 0) scrollBy({ top: Math.min(below, row.getBoundingClientRect().top - parseFloat(getComputedStyle(row).scrollMarginTop)), behavior });
}

// The event card sits beside the log on wide screens. On narrower ones it opens inside the log, right under the row it
// belongs to, so opening an event does not lose your place.
const BESIDE = matchMedia('(min-width: 1100px)'); // same width as in timeline.css
function placeDetail() {
  const box = $('detail'), side = document.querySelector('.lower');
  const row = !BESIDE.matches && state.selected && document.getElementById('ev-' + state.selected.id);
  if (row) row.after(box); else if (box.parentElement !== side) side.prepend(box);
}

// ---------- detail ----------
function renderDetail() {
  const box = $('detail'); box.replaceChildren();
  const e = state.selected;
  box.hidden = !e;
  if (!e) return;
  const top = el('div', 'detail-top');
  top.append(el('h2', null, e.title), el('span', 'date', fmtDate(e)));
  box.append(top);
  if (e.description) box.append(el('p', null, e.description));

  const dl = el('dl', 'facts');
  const fact = (k, v) => { if (v == null || v === '') return; const d = el('div'); d.append(el('dt', null, k)); const dd = el('dd'); typeof v === 'string' ? dd.textContent = v : dd.append(v); d.append(dd); dl.append(d); };
  fact('Organization', e.organization);
  fact('Product', e.product.join(', '));
  if (e.tools.length) {
    const s = el('span');
    e.tools.forEach((t, i) => {
      if (i) s.append(', ');
      const a = el('a', null, TOOL_NAME[t] || t); a.href = TOOL_URL + t + '/'; s.append(a);
    });
    fact('Tracked tool', s);
  }
  const cat = el('span', 'cat'); cat.style.setProperty('--c', e.lane.color); cat.append(el('i'), CAT_NAME[e.category]);
  fact('Category', cat);
  fact('Event type', e.event_type ? e.event_type.replace(/_/g, ' ') : '');
  fact('Significance', SIG_NAME[e.significance]);
  const ver = el('span', 'ver ' + e.verification, VER_NAME[e.verification] || e.verification);
  ver.title = (META && null) || '';
  fact('Verification', ver);
  if (e.source_url) {
    const a = el('a'); a.href = e.source_url; a.target = '_blank'; a.rel = 'noopener';
    try { a.textContent = new URL(e.source_url).hostname.replace(/^www\./, ''); } catch { a.textContent = e.source_url; }
    fact('Source', a);
  }
  if (e.secondary_sources && e.secondary_sources.length) fact('Also', linkList(e.secondary_sources));
  fact('Developer tooling', e.is_developer_tooling ? 'Yes' : '');
  box.append(dl);
  if (e.tags && e.tags.length) {
    const t = el('div', 'tags'); e.tags.forEach(x => t.append(el('span', 'tag', x))); box.append(t);
  }
  if (e.notes) box.append(el('div', 'note', e.notes));
  if (e.date_precision !== 'day') box.append(el('div', 'note', `Date known to the ${e.date_precision} only; plotted at the start of the ${e.date_precision}.`));
}

// ---------- event log ----------
function renderList() {
  const box = $('log');
  if (box.contains($('detail'))) box.before($('detail')); // the card may be open inside the log: keep it (placeDetail)
  box.replaceChildren();
  const ev = filtered();
  listed = []; jumped = null;
  $('logCount').textContent = `${ev.length} event${ev.length === 1 ? '' : 's'}`;
  if (!ev.length) { box.append(el('div', 'empty', 'No events match these filters.')); return; }
  // Newest first: quarters and the events within them run from the latest down.
  const byQ = d3.groups([...ev].reverse(), e => e.quarter || `${e.d.getFullYear()}-Q${Math.floor(e.d.getMonth() / 3) + 1}`);
  const frag = document.createDocumentFragment();
  byQ.forEach(([q, list]) => {
    const h = el('div', 'q-head'); h.append(el('span', null, q.replace('-', ' ')), el('span', null, `${list.length}`));
    frag.append(h);
    list.forEach(e => {
      listed.push(e);
      const r = el('button', 'row s' + e.significance); r.type = 'button'; r.id = 'ev-' + e.id;
      r.style.setProperty('--c', e.lane.color);
      if (state.selected === e) r.setAttribute('aria-current', 'true');
      const dot = el('span', 'dot' + (e.category === 'open_weights_model' ? ' ow' : ''));
      const main = el('span', 'main');
      const tt = el('div', 'rt', e.title);
      const meta = el('div', 'rm', `${fmtDate(e)} · ${e.organization || '—'} · ${CAT_NAME[e.category]}${e.significance === 3 ? ' · Landmark' : ''}`);
      main.append(tt, meta);
      r.append(dot, main); // title and meta line only: the description and verification are in the event card
      // A click selects the row and shows its card; clicking the selected row again clears it.
      r.addEventListener('click', () => select(state.selected === e ? null : e, { centerPlot: true }));
      frag.append(r);
    });
  });
  box.append(frag);
}

function buildFooter() {
  const f = $('footer');
  f.append(el('div', null, `Last event ${META.compiled || '—'}. Lanes group the dataset's ${Object.keys(CAT_NAME).length} categories into ${LANES.length}.`));
  if (META.caveats && META.caveats.length) {
    const ul = el('ul'); META.caveats.forEach(c => ul.append(el('li', null, c))); f.append(ul);
  }
}

readUrl();
syncControls(); // a shared link shows its filters while the data loads
load();
