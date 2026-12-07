// Timeline page: filters, brushable monthly overview, month-by-lane grid, detail panel and event log.
// Ported from the original single-file page; lanes and labels now come from data/taxonomy.yaml via events.json.
import * as d3 from 'd3';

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
  state.lanes = new Set(LANES.map(l => l.id));
}

const parse = d3.timeParse('%Y-%m-%d');
const fmtDay = d3.timeFormat('%b %-d, %Y'), fmtMon = d3.timeFormat('%b %Y'), fmtYear = d3.timeFormat('%Y');
const fmtShort = d3.timeFormat('%b %Y');
const CHATGPT = parse('2022-11-30');
let FULL, DEFAULT_RANGE, PRESETS;

let ALL = [], META = {};
const state = {
  lanes: new Set(), minSig: 1, dev: false, verOnly: false, q: '',
  range: null, selected: null, hover: null,
};

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };


function fmtDate(e) {
  return e.date_precision === 'day' ? fmtDay(e.d) : e.date_precision === 'month' ? fmtMon(e.d) : fmtYear(e.d);
}
function shortLabel(e) {
  const p = (e.product[0] || '').trim();
  if (p && p.length <= 28) return p;
  const t = e.title || '';
  return t.length > 30 ? t.slice(0, 29).trimEnd() + '…' : t;
}

// ---------- load ----------
function load() {
  fetch(DATA_URL)
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(showFallback);
}
function showFallback(err) {
  $('status').textContent = 'The event data did not load.';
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
  ALL.forEach(e => { e.label = shortLabel(e); e.search = [e.title, e.organization, e.product.join(' '), e.description, (e.tags || []).join(' '), CAT_NAME[e.category], e.tools.map(t => TOOL_NAME[t]).join(' ')].join(' ').toLowerCase(); });
  ALL.sort((a, b) => a.d - b.d || b.significance - a.significance);

  const first = d3.timeMonth.floor(ALL[0].d), last = d3.timeMonth.offset(d3.timeMonth.floor(ALL[ALL.length - 1].d), 1);
  FULL = [first, last];
  DEFAULT_RANGE = [parse('2022-11-01'), FULL[1]];
  const years = d3.range(CHATGPT.getFullYear() + 1, ALL[ALL.length - 1].d.getFullYear() + 1);
  const lastMonths = n => [d3.max([FULL[0], d3.timeMonth.offset(FULL[1], -n)]), FULL[1]];
  PRESETS = [
    { label: 'Last 6 months', range: lastMonths(6) },
    { label: 'Last 12 months', range: lastMonths(12) },
    { label: 'Since ChatGPT', range: DEFAULT_RANGE },
    { label: 'All', range: FULL },
    ...years.map(y => ({ label: String(y), range: [new Date(y, 0, 1), d3.min([new Date(y + 1, 0, 1), FULL[1]])] })),
  ];
  state.range = PRESETS[0].range.slice();
  // A deep link (#event-id) opens that event; otherwise the most significant, most recent event in view.
  const linked = ALL.find(e => e.id === decodeURIComponent(location.hash.slice(1)));
  const inView = ALL.filter(inRange);
  state.selected = linked || (inView.length
    ? inView.reduce((a, b) => (b.significance > a.significance || (b.significance === a.significance && b.d > a.d) ? b : a))
    : ALL[ALL.length - 1]);
  if (linked && !inRange(linked)) state.range = centredRange(linked, d3.timeMonth.count(state.range[0], state.range[1]));

  const lastDate = ALL[ALL.length - 1].d;
  $('eyebrow').textContent = `${ALL.length} events · ${fmtShort(ALL[0].d)} → ${fmtDay(lastDate)}`;

  buildControls();
  buildFooter();
  renderAll();
  new ResizeObserver(() => { renderOverview(); renderChart(); }).observe($('chartScroll'));
  if (document.fonts) document.fonts.ready.then(() => renderChart());
  if (linked) requestAnimationFrame(() => select(linked, true));
  addEventListener('hashchange', () => {
    const e = ALL.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
    if (e && e !== state.selected) select(e, true);
  });
}

// Same number of months as now, centred on the event's month, clamped to the data.
function centredRange(e, n) {
  let r0 = d3.timeMonth.offset(d3.timeMonth.floor(e.d), -Math.floor((n - 1) / 2));
  if (r0 < FULL[0]) r0 = FULL[0];
  let r1 = d3.timeMonth.offset(r0, n);
  if (r1 > FULL[1]) { r1 = FULL[1]; r0 = d3.max([FULL[0], d3.timeMonth.offset(r1, -n)]); }
  return [r0, r1];
}

// ---------- filtering ----------
function passes(e) {
  if (!state.lanes.has(e.lane.id)) return false;
  if (e.significance < state.minSig) return false;
  if (state.dev && !e.is_developer_tooling) return false;
  if (state.verOnly && !(e.verification === 'verified' || e.verification === 'partially_verified')) return false;
  if (state.q) { for (const w of state.q.split(/\s+/)) if (w && !e.search.includes(w)) return false; }
  return true;
}
const filtered = () => ALL.filter(passes);
// ranges run from the first day of a month up to (not including) the first day of a later month
const inRange = e => e.d >= state.range[0] && e.d < state.range[1];

// ---------- controls ----------
function buildControls() {
  const chips = $('laneChips');
  LANES.forEach(l => {
    const b = el('button', 'chip'); b.type = 'button'; b.id = 'lane-' + l.id;
    b.style.setProperty('--c', l.color); b.setAttribute('aria-pressed', 'true');
    const n = ALL.filter(e => e.lane === l).length;
    b.append(el('span', 'sw'), el('span', null, l.name), el('span', 'n', n));
    b.addEventListener('click', () => {
      state.lanes.has(l.id) ? state.lanes.delete(l.id) : state.lanes.add(l.id);
      b.setAttribute('aria-pressed', state.lanes.has(l.id));
      renderAll();
    });
    chips.append(b);
  });
  $('sigSeg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    state.minSig = +b.dataset.sig;
    $('sigSeg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderAll();
  }));
  $('devOnly').addEventListener('change', e => { state.dev = e.target.checked; renderAll(); });
  $('verOnly').addEventListener('change', e => { state.verOnly = e.target.checked; renderAll(); });
  let t; $('search').addEventListener('input', e => {
    clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); renderAll(); }, 120);
  });
  const pr = $('presets');
  PRESETS.forEach(p => {
    const b = el('button', null, p.label); b.type = 'button';
    b.addEventListener('click', () => setRange(p.range.slice(), true));
    pr.append(b);
  });
}
function updatePresets() {
  const btns = $('presets').querySelectorAll('button');
  PRESETS.forEach((p, i) => {
    const on = Math.abs(p.range[0] - state.range[0]) < 864e5 * 3 && Math.abs(p.range[1] - state.range[1]) < 864e5 * 3;
    btns[i].setAttribute('aria-pressed', on);
  });
}

function renderAll() { renderOverview(); renderChart(); renderDetail(); renderList(); }

function setRange(r, moveBrush) {
  state.range = r;
  if (moveBrush && ov.g) ov.g.call(ov.brush.move, r.map(ov.x));
  renderChart(); renderList(); updatePresets();
}

// ---------- overview (stacked monthly histogram + brush) ----------
const ov = {};
function renderOverview() {
  const svg = d3.select('#overview');
  const W = $('overview').clientWidth || 800, H = 84, AX = 18, plotH = H - AX;
  svg.attr('viewBox', `0 0 ${W} ${H}`).selectAll('*').remove();
  const x = d3.scaleTime().domain(FULL).range([0, W]);
  ov.x = x;
  const months = d3.timeMonth.range(FULL[0], FULL[1]);
  const ev = filtered();
  const byMonth = d3.rollup(ev, v => v.length, e => +d3.timeMonth.floor(e.d), e => e.lane.id);
  const totals = months.map(m => d3.sum(LANES, l => (byMonth.get(+m) || new Map()).get(l.id) || 0));
  const y = d3.scaleLinear().domain([0, Math.max(4, d3.max(totals))]).range([0, plotH - 4]);

  // faint grid at the max
  const yMax = y.domain()[1];
  svg.append('line').attr('x1', 0).attr('x2', W).attr('y1', plotH + 0.5).attr('y2', plotH + 0.5).style('stroke', 'var(--rule)');
  svg.append('text').attr('x', 2).attr('y', 10).text(`max ${d3.max(totals)} / month`)
    .style('font', '10.5px var(--font-mono)').style('fill', 'var(--ink-3)');

  const g = svg.append('g');
  months.forEach(m => {
    const x0 = x(m), w = Math.max(1, x(d3.timeMonth.offset(m, 1)) - x0 - 2);
    let yb = plotH;
    const mm = byMonth.get(+m); if (!mm) return;
    LANES.forEach(l => {
      const c = mm.get(l.id); if (!c) return;
      const h = y(c);
      g.append('rect').attr('x', x0 + 1).attr('width', w).attr('y', yb - h).attr('height', Math.max(0, h - 1))
        .style('fill', l.color);
      yb -= h;
    });
  });
  // year ticks
  const years = d3.timeYear.range(d3.timeYear.ceil(FULL[0]), FULL[1]);
  years.forEach(yr => {
    const xx = x(yr);
    svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', plotH).attr('y2', plotH + 4).style('stroke', 'var(--ink-3)');
    svg.append('text').attr('x', xx + 3).attr('y', H - 3).text(fmtYear(yr))
      .style('font', '11px var(--font-mono)').style('fill', 'var(--ink-2)');
  });
  // ChatGPT marker
  svg.append('line').attr('x1', x(CHATGPT)).attr('x2', x(CHATGPT)).attr('y1', 14).attr('y2', plotH)
    .style('stroke', 'var(--ink-2)').style('stroke-dasharray', '2 3');

  // the brush snaps to whole months
  const snap = sel => {
    let r0 = d3.timeMonth.floor(x.invert(sel[0])), r1 = d3.timeMonth.ceil(x.invert(sel[1]));
    if (+r1 <= +r0) r1 = d3.timeMonth.offset(r0, 1);
    return [d3.max([r0, FULL[0]]), d3.min([r1, FULL[1]])];
  };
  const same = (a, b) => +a[0] === +b[0] && +a[1] === +b[1];
  const brush = d3.brushX().extent([[0, 0], [W, plotH]])
    .on('brush', e => {
      if (!e.sourceEvent || !e.selection) return;
      const r = snap(e.selection);
      if (!same(r, state.range)) { state.range = r; renderChart(); updatePresets(); }
    })
    .on('end', e => {
      if (!e.sourceEvent) return;
      if (e.selection) state.range = snap(e.selection);
      ov.g.call(brush.move, state.range.map(x));
      renderChart(); renderList(); updatePresets();
    });
  ov.brush = brush;
  ov.g = svg.append('g').attr('class', 'brush').call(brush);
  ov.g.call(brush.move, state.range.map(x));
  updatePresets();
}

// ---------- month grid: one column per month, one row per lane ----------
const MIN_COL = 136;
const DOT = { 1: 6, 2: 8, 3: 10 };
let lastGridKey = '';
let tipFor = null;
const monthsIn = r => d3.timeMonth.range(r[0], r[1]);

function renderChart() {
  if (!state.range) return;
  const scroll = $('chartScroll');
  const avail = scroll.clientWidth || 1000;
  const months = monthsIn(state.range);
  const labelW = avail < 640 ? 104 : 168;
  const colW = Math.max(MIN_COL, Math.floor((avail - labelW) / Math.max(1, months.length)));
  const useTitle = colW >= 240;
  const evts = filtered().filter(inRange);
  const lanes = LANES.filter(l => state.lanes.has(l.id));

  const s = $('status'); s.replaceChildren();
  s.append(el('strong', null, evts.length),
    ` of ${ALL.length} events · ${fmtShort(months[0])} – ${fmtShort(months[months.length - 1])} · ${months.length} month${months.length === 1 ? '' : 's'}`);

  const key = `${+state.range[0]}|${+state.range[1]}`;
  const first = lastGridKey === '';
  const keepScroll = key === lastGridKey ? scroll.scrollLeft : null;
  lastGridKey = key;

  const grid = $('chart'); grid.replaceChildren();
  hideTip();
  if (!lanes.length) {
    grid.style.gridTemplateColumns = '1fr';
    grid.append(el('div', 'empty', 'All lanes are hidden. Turn one on in the filters above.'));
    return;
  }
  grid.style.gridTemplateColumns = `${labelW}px repeat(${months.length}, ${colW}px)`;

  const byCell = d3.group(evts, e => e.lane.id, e => +d3.timeMonth.floor(e.d));
  const perMonth = d3.rollup(evts, v => v.length, e => +d3.timeMonth.floor(e.d));
  const frag = document.createDocumentFragment();

  const corner = el('div', 'corner'); corner.append(el('span', 'label', 'Month')); frag.append(corner);
  months.forEach((m, i) => {
    const y0 = m.getMonth() === 0;
    const h = el('div', 'mh' + (y0 ? ' y0' : ''));
    const name = el('span');
    name.append(el('b', null, d3.timeFormat('%b')(m)));
    if (y0 || i === 0) name.append(' ' + fmtYear(m));
    const c = perMonth.get(+m) || 0;
    h.append(name, el('span', 'mc', c ? String(c) : ''));
    if (c) h.title = `${c} event${c === 1 ? '' : 's'} in ${fmtMon(m)}`;
    frag.append(h);
  });

  lanes.forEach((l, li) => {
    const alt = li % 2 === 0 ? ' alt' : '';
    const lm = byCell.get(l.id) || new Map();
    const n = d3.sum([...lm.values()], v => v.length);
    const ln = el('div', 'ln' + alt); ln.style.setProperty('--c', l.color);
    const nm = el('div', 'nm'); nm.append(el('i'), el('span', null, l.name));
    ln.append(nm, el('div', 'ct', `${n} event${n === 1 ? '' : 's'}`));
    frag.append(ln);
    months.forEach(m => {
      const cell = el('div', 'cell' + alt + (m.getMonth() === 0 ? ' y0' : ''));
      (lm.get(+m) || []).forEach(e => cell.append(eventItem(e, useTitle)));
      frag.append(cell);
    });
  });
  grid.append(frag);
  if (keepScroll != null) scroll.scrollLeft = keepScroll;
  else scroll.scrollLeft = first ? scroll.scrollWidth : 0;
}

function eventItem(e, useTitle) {
  const b = el('button', 'ev s' + e.significance); b.type = 'button'; b.id = 'm-' + e.id;
  b.style.setProperty('--c', e.lane.color); b.style.setProperty('--r', DOT[e.significance] + 'px');
  if (state.selected === e) b.setAttribute('aria-current', 'true');
  const ow = e.category === 'open_weights_model' || e.open_weights === true;
  b.append(
    el('span', 'dd', e.date_precision === 'day' ? String(e.d.getDate()) : '–'),
    el('span', 'mk' + (ow ? ' ow' : '')),
    el('span', 'lb', useTitle ? e.title : e.label),
  );
  b.setAttribute('aria-label', `${e.title}, ${fmtDate(e)}`);
  b.addEventListener('pointerenter', ev => showTip(e, ev));
  b.addEventListener('pointermove', ev => showTip(e, ev));
  b.addEventListener('pointerleave', hideTip);
  b.addEventListener('focus', () => { const r = b.getBoundingClientRect(); showTip(e, { clientX: r.right, clientY: r.top }); });
  b.addEventListener('blur', hideTip);
  b.addEventListener('click', () => select(e, false));
  return b;
}

function showTip(e, ev) {
  const tip = $('tip'), panel = $('chartPanel');
  if (tipFor !== e) {
    tipFor = e;
    tip.replaceChildren();
    tip.style.setProperty('--c', e.lane.color);
    const m = el('div', 'm'); m.append(el('i'), `${fmtDate(e)} · ${SIG_NAME[e.significance]}`);
    tip.append(m, el('div', 't', e.title));
    tip.append(el('div', 'm', `${e.organization || '—'} · ${CAT_NAME[e.category]}`));
    if (e.description) tip.append(el('div', 'd', e.description));
  }
  tip.hidden = false;
  const pr = panel.getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let left = ev.clientX - pr.left + 14, top = ev.clientY - pr.top + 14;
  if (left + tw > pr.width - 8) left = ev.clientX - pr.left - tw - 14;
  if (left < 8) left = 8;
  if (top + th > pr.height - 4) top = ev.clientY - pr.top - th - 14;
  tip.style.left = left + 'px'; tip.style.top = Math.max(4, top) + 'px';
}
function hideTip() { $('tip').hidden = true; tipFor = null; }

function markSelected() {
  document.querySelectorAll('[aria-current="true"]').forEach(r => r.removeAttribute('aria-current'));
  const e = state.selected; if (!e) return;
  ['ev-', 'm-'].forEach(p => { const n = document.getElementById(p + e.id); if (n) n.setAttribute('aria-current', 'true'); });
}

function select(e, fromList) {
  state.selected = e;
  history.replaceState(null, '', '#' + encodeURIComponent(e.id));
  hideTip(); renderDetail(); markSelected();
  if (!fromList) return;
  if (!inRange(e)) {
    setRange(centredRange(e, d3.timeMonth.count(state.range[0], state.range[1])), true);
    markSelected();
  }
  const it = document.getElementById('m-' + e.id), sc = $('chartScroll');
  if (it) sc.scrollLeft += it.getBoundingClientRect().left - sc.getBoundingClientRect().left - sc.clientWidth / 2;
  $('chartPanel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

// ---------- detail ----------
function renderDetail() {
  const box = $('detail'); box.replaceChildren();
  const e = state.selected;
  if (!e) { box.append(el('div', 'label', 'Click a dot or a row to see the full record.')); return; }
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
  const box = $('log'); box.replaceChildren();
  const ev = filtered().filter(inRange);
  $('logCount').textContent = `${ev.length} event${ev.length === 1 ? '' : 's'} in range`;
  if (!ev.length) { box.append(el('div', 'empty', 'No events match these filters in this range.')); return; }
  const byQ = d3.groups(ev, e => e.quarter || `${e.d.getFullYear()}-Q${Math.floor(e.d.getMonth() / 3) + 1}`);
  const frag = document.createDocumentFragment();
  byQ.forEach(([q, list]) => {
    const h = el('div', 'q-head'); h.append(el('span', null, q.replace('-', ' ')), el('span', null, `${list.length}`));
    frag.append(h);
    list.forEach(e => {
      const r = el('button', 'row s' + e.significance); r.type = 'button'; r.id = 'ev-' + e.id;
      r.style.setProperty('--c', e.lane.color);
      if (state.selected === e) r.setAttribute('aria-current', 'true');
      const dot = el('span', 'dot' + (e.category === 'open_weights_model' ? ' ow' : ''));
      const main = el('span', 'main');
      const tt = el('div', 'rt', e.title);
      const meta = el('div', 'rm', `${e.organization || '—'} · ${CAT_NAME[e.category]}${e.significance === 3 ? ' · Landmark' : ''}`);
      main.append(tt, meta);
      if (e.description) main.append(el('div', 'rx', e.description));
      r.append(el('span', 'rd', fmtDate(e)), dot, main, el('span', 'ver ' + e.verification, VER_NAME[e.verification] || e.verification));
      r.addEventListener('click', () => select(e, true));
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

load();
