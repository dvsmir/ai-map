// Timeline page: filters, brushable monthly overview, time plot (a dot and short label per event), detail panel and event log.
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
  range: null, selected: null, zoom: 'normal', layout: 'single',
};

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };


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
  ALL.forEach(e => { e.label = shortLabel(e); e.search = [e.title, e.label, e.organization, e.product.join(' '), e.description, (e.tags || []).join(' '), CAT_NAME[e.category], e.tools.map(t => TOOL_NAME[t]).join(' ')].join(' ').toLowerCase(); });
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
  state.range = PRESETS[1].range.slice();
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
  if (document.fonts) document.fonts.ready.then(() => { textWidth.reset(); renderChart(); });
  initTip();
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
  $('layoutSeg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    state.layout = b.dataset.layout;
    $('layoutSeg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderChart();
  }));
  $('zoomSeg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    state.zoom = b.dataset.zoom;
    $('zoomSeg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderChart();
  }));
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

// ---------- plot: time on x, one band per lane, a dot and a short label per event ----------
// Events are packed into rows so that no two labels overlap. Rows start at the time axis at the bottom
// and build upward; landmarks get the rows closest to the axis.
const ZOOM = { fit: 0, normal: 150, wide: 320 }; // minimum pixels per month
const R = { 1: 4, 2: 6.5, 3: 10 }; // diameters 8, 13, 20 px: area roughly 1 : 2.6 : 6
const FONT = { 1: 12, 2: 12, 3: 13 };
const ROW = 24, PAD = 10, AXIS = 40, FOOT = 46, LEFT = 14, RIGHT = 150, LABEL_GAP = 6;
let lastPlotKey = '';
let tipFor = null, hideTimer = null;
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

function pack(evts, x) {
  const rows = [];
  evts.slice().sort((a, b) => b.significance - a.significance || a.d - b.d).forEach(e => {
    const cx = x(e.d), r = R[e.significance];
    const x0 = cx - r - 4, x1 = cx + r + LABEL_GAP + textWidth(e.label, e.significance) + 10;
    let j = 0;
    while (rows[j] && rows[j].some(([a, b]) => x0 < b && x1 > a)) j++;
    (rows[j] ||= []).push([x0, x1]);
    e._x = cx; e._row = j; e._x0 = x0 - cx; e._w = x1 - x0;
  });
  return Math.max(1, rows.length);
}

function renderChart() {
  if (!state.range) return;
  const scroll = $('chartScroll');
  const avail = scroll.clientWidth || 1000;
  const months = monthsIn(state.range);
  const fit = (avail - LEFT - RIGHT) / months.length;
  const pxm = Math.max(fit, ZOOM[state.zoom]);
  const plotW = Math.round(pxm * months.length);
  const W = LEFT + plotW + RIGHT;
  const x = d3.scaleTime().domain(state.range).range([LEFT, LEFT + plotW]);
  const evts = filtered().filter(inRange);
  const lanes = LANES.filter(l => state.lanes.has(l.id));

  const s = $('status'); s.replaceChildren();
  s.append(el('strong', null, evts.length),
    ` of ${ALL.length} events · ${fmtShort(months[0])} – ${fmtShort(months[months.length - 1])} · ${months.length} month${months.length === 1 ? '' : 's'}`);

  const key = `${+state.range[0]}|${+state.range[1]}|${state.zoom}`;
  const first = lastPlotKey === '';
  const keepScroll = key === lastPlotKey ? scroll.scrollLeft : null;
  lastPlotKey = key;

  hideTip(true);
  const svg = d3.select('#plot'), side = $('plotLanes');
  svg.selectAll('*').remove(); side.replaceChildren();
  if (!lanes.length) {
    svg.attr('width', 0).attr('height', 0);
    side.append(el('div', 'empty', 'All lanes are hidden. Turn one on in the filters above.'));
    return;
  }

  // geometry: one shared area (single), or one band per lane
  const single = state.layout === 'single';
  $('plotWrap').classList.toggle('single', single);
  renderLaneKey(single ? lanes : []);
  const byLane = d3.group(evts, e => e.lane.id);
  let y = AXIS;
  const geo = single ? [{ l: null, i: 1, list: evts, y0: y, h: PAD * 2 + pack(evts, x) * ROW }] : lanes.map((l, i) => {
    const list = byLane.get(l.id) || [];
    const rows = pack(list, x);
    const g = { l, i, list, y0: y, h: PAD * 2 + rows * ROW };
    y += g.h;
    return g;
  });
  if (single) y += geo[0].h;
  const H = y + FOOT;
  svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`);
  side.style.height = H + 'px';

  // bands
  const bands = svg.append('g').attr('class', 'bands');
  geo.forEach(g => {
    if (g.i % 2 === 0) bands.append('rect').attr('x', 0).attr('width', W).attr('y', g.y0).attr('height', g.h).attr('class', 'band');
    bands.append('line').attr('x1', 0).attr('x2', W).attr('y1', g.y0 + .5).attr('y2', g.y0 + .5).attr('class', 'lane-rule');
  });
  bands.append('line').attr('x1', 0).attr('x2', W).attr('y1', y + .5).attr('y2', y + .5).attr('class', 'baseline');

  // month and year grid + axes (top and bottom)
  const grid = svg.append('g').attr('class', 'grid');
  const ticks = [...months, state.range[1]];
  const monthFmt = pxm >= 44 ? d3.timeFormat('%b') : pxm >= 16 ? (d => d3.timeFormat('%b')(d)[0]) : null;
  ticks.forEach((m, i) => {
    const xx = Math.round(x(m)) + .5, jan = m.getMonth() === 0;
    grid.append('line').attr('x1', xx).attr('x2', xx).attr('y1', AXIS - 6).attr('y2', jan ? y + 24 : y)
      .attr('class', jan ? 'yr' : 'mo');
    if (i === months.length) return;
    const mid = (x(m) + x(d3.timeMonth.offset(m, 1))) / 2;
    const quarterly = !monthFmt && m.getMonth() % 3 === 0;
    if (monthFmt || quarterly) {
      const t = quarterly ? d3.timeFormat('%b')(m) : monthFmt(m);
      grid.append('text').attr('x', quarterly ? x(m) + 3 : mid).attr('y', AXIS - 10).attr('class', 'ax-m' + (quarterly ? ' start' : '')).text(t);
      grid.append('text').attr('x', quarterly ? x(m) + 3 : mid).attr('y', y + 16).attr('class', 'ax-m' + (quarterly ? ' start' : '')).text(t);
    }
    // the first month gets a year label only if the next January is not right next to it
    const nextJan = d3.timeYear.ceil(d3.timeDay.offset(m, 1));
    if (jan || (i === 0 && (nextJan >= state.range[1] || x(nextJan) - x(m) > 44))) grid.append('text').attr('x', x(m) + 4).attr('y', y + 36).attr('class', 'ax-y').text(fmtYear(m));
  });
  if (CHATGPT >= state.range[0] && CHATGPT < state.range[1]) {
    const cx = Math.round(x(CHATGPT)) + .5;
    grid.append('line').attr('x1', cx).attr('x2', cx).attr('y1', AXIS - 26).attr('y2', y).attr('class', 'marker');
    grid.append('text').attr('x', cx + 4).attr('y', 12).attr('class', 'ax-note').text('ChatGPT launch');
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
  geo.forEach(g => g.list.forEach(e => {
    // rows build upward from the bottom of the area, so busy periods rise like columns
    const cy = g.y0 + g.h - PAD - e._row * ROW - ROW / 2;
    const r = R[e.significance];
    const ow = e.category === 'open_weights_model' || e.open_weights === true;
    const p = pts.append('g').attr('class', `pt s${e.significance}`).attr('id', 'p-' + e.id)
      .attr('transform', `translate(${e._x},${cy})`).attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', `${e.title}, ${fmtDate(e)}`).style('--c', e.lane.color);
    if (state.selected === e) p.attr('aria-current', 'true');
    p.append('rect').attr('class', 'hit').attr('x', e._x0).attr('y', -ROW / 2).attr('width', e._w).attr('height', ROW).attr('rx', 4);
    p.append('circle').attr('class', 'ring').attr('r', r + 3);
    p.append('circle').attr('class', 'mk' + (ow ? ' ow' : '')).attr('r', ow ? r - 1 : r);
    p.append('text').attr('x', r + LABEL_GAP).attr('dy', '.35em').text(e.label);
    const node = p.node();
    node.addEventListener('pointerenter', () => showTip(e, node));
    node.addEventListener('pointerleave', () => hideTip());
    node.addEventListener('focus', () => showTip(e, node));
    node.addEventListener('blur', () => hideTip());
    node.addEventListener('click', () => { select(e, false); showTip(e, node); });
    node.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); node.click(); } });
  }));

  if (keepScroll != null) scroll.scrollLeft = keepScroll;
  else if (first || +state.range[1] === +FULL[1]) scroll.scrollLeft = scroll.scrollWidth;
  else scroll.scrollLeft = 0;
}

// Colour legend for the single plot: the lanes currently shown.
function renderLaneKey(lanes) {
  const k = $('laneKey'); k.replaceChildren(); k.hidden = !lanes.length;
  lanes.forEach(l => { const s = el('span', 'lk'); s.style.setProperty('--c', l.color); s.append(el('i'), l.name); k.append(s); });
}

// ---------- hover card ----------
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
  more.addEventListener('click', () => { select(e, false); hideTip(true); $('detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
  const link = el('a', null, 'Link to this event'); link.href = '#' + encodeURIComponent(e.id);
  foot.append(more, link);
  tip.append(foot);
}

function showTip(e, node) {
  clearTimeout(hideTimer);
  const tip = $('tip');
  if (tipFor !== e) { tipFor = e; buildCard(e); }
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
function hideTip(now) {
  clearTimeout(hideTimer);
  const go = () => {
    $('tip').hidden = true; tipFor = null;
    document.querySelectorAll('.pt.on').forEach(n => n.classList.remove('on'));
    const p = $('plot'); if (p) p.classList.remove('hovering');
  };
  now ? go() : (hideTimer = setTimeout(go, 220));
}
function initTip() {
  const tip = $('tip');
  tip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  tip.addEventListener('pointerleave', () => hideTip());
  addEventListener('keydown', ev => { if (ev.key === 'Escape') hideTip(true); });
  addEventListener('pointerdown', ev => { if (!tip.hidden && !tip.contains(ev.target) && !ev.target.closest('.pt')) hideTip(true); });
  addEventListener('scroll', () => hideTip(true), { passive: true });
  $('chartScroll').addEventListener('scroll', () => hideTip(true), { passive: true });
}

function markSelected() {
  document.querySelectorAll('[aria-current="true"]').forEach(r => r.removeAttribute('aria-current'));
  const e = state.selected; if (!e) return;
  ['ev-', 'p-'].forEach(p => { const n = document.getElementById(p + e.id); if (n) n.setAttribute('aria-current', 'true'); });
}

function select(e, fromList) {
  state.selected = e;
  history.replaceState(null, '', '#' + encodeURIComponent(e.id));
  renderDetail(); markSelected();
  if (!fromList) return;
  hideTip(true);
  if (!inRange(e)) {
    setRange(centredRange(e, d3.timeMonth.count(state.range[0], state.range[1])), true);
    markSelected();
  }
  const it = document.getElementById('p-' + e.id), sc = $('chartScroll');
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
