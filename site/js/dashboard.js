// Home dashboard: Bitcoin right now, from the public mempool.space API.
// Financial-chart look: right-hand value axis, last-value tags, crosshair tooltips,
// gradient area fills, hairline grids. Every tile and panel links to its lesson.
// The last good snapshot is kept in localStorage for instant repeat and offline visits.
import { h, s, css, store } from './ui/dom.js';
import { HALVING, supplyAt, rewardAt } from './lib/supply.js';

const API = 'https://mempool.space/api';
const EVERY = 30_000;
const SLOW = 10 * 60_000;
const KEY = 'dash3';

css('dashboard', `
.dash { padding: 28px 0 0; }
.dash-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-bottom: 16px; }
.dash-head h1 { font: 700 clamp(1.8rem, 3.6vw, 2.4rem)/1.1 var(--sans); letter-spacing: -0.02em; margin: 0; }
.dash-state { font-size: 14px; color: var(--muted); }
.dash-state.bad { color: var(--bad); }
.dash-cta { margin-left: auto; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.dash-prog { font-size: 14px; color: var(--text-2); }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.kpi { display: grid; gap: 2px; align-content: start; min-width: 0; padding: 14px 18px; border-radius: var(--r-lg); background: color-mix(in srgb, var(--k) 9%, var(--surface)); border: 1px solid color-mix(in srgb, var(--k) 30%, var(--border)); color: var(--text); text-decoration: none; }
.kpi:hover { background: color-mix(in srgb, var(--k) 15%, var(--surface)); }
.kpi-k { display: flex; align-items: center; gap: 7px; font: 700 14px var(--sans); color: var(--text-2); }
.kpi-k i { width: 10px; height: 10px; border-radius: 50%; background: var(--k); flex: none; }
.kpi-v { font: 700 clamp(1.35rem, 2.4vw, 2rem)/1.15 var(--sans); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.kpi-v small, .pn-v small { font-size: max(0.5em, 14px); font-weight: 700; color: var(--text-2); margin-left: 4px; }
.kpi-s { font-size: 14px; color: var(--text-2); min-height: 1.4em; }
.up { color: var(--good); } .down { color: var(--bad); }
.panels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.pn { display: flex; flex-direction: column; min-width: 0; padding: 16px 18px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); }
.pn.w2 { grid-column: span 2; } .pn.w3 { grid-column: 1 / -1; }
.pn-h { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; }
.pn-t { font: 700 1.05rem var(--sans); margin: 0; }
.pn-v { font: 700 1.5rem/1.1 var(--sans); }
.pn .legend { margin-top: 6px; }
.ch { position: relative; margin-top: 10px; touch-action: pan-y; }
.ch svg { display: block; overflow: visible; }
.ch text { font: 14px var(--sans); fill: var(--muted); font-variant-numeric: tabular-nums; }
.ch .gl { stroke: var(--border); stroke-width: 1; shape-rendering: crispEdges; }
.ch .base { stroke: var(--border-2); stroke-width: 1; shape-rendering: crispEdges; }
.ch .ref { stroke: var(--text-2); stroke-width: 1.5; stroke-dasharray: 6 4; }
.ch .ref-t { fill: var(--text-2); font-weight: 700; }
.ch .tag-t { fill: #fff; font-weight: 700; }
:root[data-theme='dark'] .ch .tag-t { fill: #0d1a12; }
.ch .xh { stroke: var(--text-2); stroke-width: 1; stroke-dasharray: 3 3; }
.ch .hit { fill: transparent; cursor: crosshair; }
.ch .bar { transition: opacity .12s; }
.ch svg.hov .bar:not(.on) { opacity: .35; }
.pn-l { margin-top: auto; padding-top: 10px; font-size: 14px; font-weight: 700; text-decoration: none; color: var(--accent); align-self: flex-start; }
.pn-l:hover { text-decoration: underline; text-underline-offset: 3px; }
.bars { display: grid; gap: 10px; margin-top: 14px; }
.bar-r { display: grid; grid-template-columns: minmax(84px, 8.5em) minmax(0, 1fr) 3em; align-items: center; gap: 10px; font-size: 14px; color: var(--text); }
.bar-r span:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bar-r b { text-align: right; font-variant-numeric: tabular-nums; }
.bar-t { height: 18px; }
.bar-t i { display: block; height: 100%; min-width: 3px; border-radius: 0 4px 4px 0; }
.meter { margin-top: 12px; }
.meter-h { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--text-2); }
.meter-h b { color: var(--text); }
.meter-t { height: 8px; margin-top: 6px; border-radius: 4px; background: color-mix(in srgb, var(--m) 20%, var(--surface)); overflow: hidden; }
.meter-t i { display: block; height: 100%; border-radius: 4px; background: var(--m); }
.dtip { position: fixed; z-index: 90; padding: 8px 10px; border-radius: var(--r-lg); background: var(--surface); border: 1px solid var(--border-2); box-shadow: var(--shadow-lg); font: 14px/1.45 var(--sans); color: var(--text-2); pointer-events: none; white-space: nowrap; }
.dtip b { color: var(--text); }
.chain-h { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 14px; margin: 22px 0 10px; }
.chain-h h2 { font: 700 var(--fs-lg) var(--sans); margin: 0; }
.chain-h a { font-size: 14px; font-weight: 700; }
.chain { overflow-x: auto; overscroll-behavior-x: contain; padding: 2px 2px 6px; }
.chain-row { display: grid; grid-template-columns: repeat(8, minmax(124px, 1fr)); gap: 10px; min-width: 1060px; }
.blk { display: grid; gap: 2px; align-content: start; padding: 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); font-size: 14px; color: var(--text-2); text-decoration: none; }
a.blk:hover { border-color: var(--c1); background: color-mix(in srgb, var(--c1) 7%, var(--surface)); }
.blk b { font: 700 1.05rem var(--sans); color: var(--text); }
.blk .pool { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.blk .full { height: 6px; margin: 6px 0 2px; border-radius: 3px; background: color-mix(in srgb, var(--c1) 20%, var(--surface)); overflow: hidden; }
.blk .full i { display: block; height: 100%; background: var(--c1); border-radius: 3px; }
.blk.next { border-style: dashed; border-color: var(--c3); background: color-mix(in srgb, var(--c3) 9%, var(--surface)); }
.blk.fresh { animation: rise .35s var(--ease) both; }
@media (max-width: 1180px) { .panels { grid-template-columns: repeat(2, minmax(0, 1fr)); } .panels { grid-auto-flow: row dense; } .pn.w2 { grid-column: 1 / -1; } }
@media (max-width: 760px) {
  .panels { grid-template-columns: minmax(0, 1fr); }
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .kpi { padding: 12px; } .pn { padding: 14px 12px 10px; }
  .dash-cta { margin-left: 0; width: 100%; }
}
`);

/* ---------- formatting ---------- */
const n0 = (x) => Math.round(x).toLocaleString('en-US');
const fee = (v) => (v == null ? '…' : v < 1 ? v.toFixed(2) : v < 10 ? String(+v.toFixed(1)) : n0(v));
const ago = (sec) => { const m = Math.max(0, Date.now() / 1000 - sec) / 60; return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : `${Math.floor(m / 60)} h ago`; };
const day = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(t).toLocaleDateString('en-GB', o);
const usdK = (v) => (v >= 1000 ? `$${+(v / 1000).toFixed(v >= 1e5 ? 0 : 1)}K` : `$${n0(v)}`);
const pct = (x, d = 1) => `${x > 0 ? '+' : ''}${x.toFixed(d)}%`;
const step = (x) => { const p = 10 ** Math.floor(Math.log10(x || 1)); const m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
function ticks(lo, hi, n = 4) {
  const st = step((hi - lo) / n || 1), a = Math.floor(lo / st) * st, out = [];
  for (let v = a; v <= hi + st * 0.999; v += st) out.push(+v.toFixed(10));
  return out;
}

/* ---------- tooltip ---------- */
let tipEl;
function tip(e, html) {
  tipEl ||= document.body.appendChild(h('div.dtip', { role: 'status' }));
  if (!html) { tipEl.hidden = true; return; }
  tipEl.hidden = false; tipEl.innerHTML = html;
  const r = tipEl.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY - r.height - 12;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y < 8) y = e.clientY + 18;
  tipEl.style.left = `${Math.max(8, x)}px`; tipEl.style.top = `${y}px`;
}
const hideTip = () => tip(null, '');

/* ---------- chart kit (1 SVG unit = 1 CSS px, text stays 14 px) ----------
   Plot spans the width; the value axis sits on the right (exchange style);
   x labels under a darker baseline. */
const PT = 12, PB = 28, AX = 58;
let gid = 0;
const frame = (w, hgt, kids, cls = '') => s('svg', { width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, role: 'img', class: cls }, kids);
function yAxis(w, y, tk, fmt) {
  return tk.flatMap((t) => [s('line', { class: 'gl', x1: 0, x2: w - AX + 6, y1: y(t), y2: y(t) }), s('text', { x: w - AX + 12, y: y(t) + 5 }, fmt(t))]);
}
const tag = (w, yv, text, color) => {
  const tw = Math.max(40, text.length * 8.4 + 12);
  return s('g', {}, s('rect', { x: w - AX + 4, y: yv - 12, width: tw, height: 24, rx: 4, fill: color }), s('text', { class: 'tag-t', x: w - AX + 4 + tw / 2, y: yv + 5, 'text-anchor': 'middle' }, text));
};

// Columns. vals: [{v, label?, tip}]
function columns(w, hgt, vals, { color, ref, refLabel, fmtY = n0, neg = false, every = 1 } = {}) {
  const lo = neg ? Math.min(0, ...vals.map((d) => d.v)) : 0, hi = Math.max(...vals.map((d) => d.v), ref || 0, 0) * 1.08;
  let tk = ticks(lo, hi || 1);
  if (neg) { const m = Math.max(Math.abs(tk[0]), Math.abs(tk.at(-1))); tk = ticks(-m, m); }
  const bot = tk[0], top = tk.at(-1), pw = w - AX;
  const y = (v) => PT + (hgt - PT - PB) * (1 - (v - bot) / (top - bot));
  const band = pw / vals.length, bw = Math.min(24, Math.max(4, band * 0.6));
  const g = yAxis(w, y, tk, fmtY);
  g.push(s('line', { class: 'base', x1: 0, x2: pw + 6, y1: y(0), y2: y(0) }));
  const bars = vals.map((d, i) => {
    const x = band * i + (band - bw) / 2, y0 = y(0), hh = Math.max(1, Math.abs(y(d.v) - y0)), r = Math.min(4, hh), up = d.v >= 0;
    const e = up ? y0 - hh : y0 + hh, dir = up ? 1 : -1;
    const path = `M${x},${y0}V${e + dir * r}Q${x},${e} ${x + r},${e}H${x + bw - r}Q${x + bw},${e} ${x + bw},${e + dir * r}V${y0}Z`;
    if (d.label != null && i % every === 0) g.push(s('text', { x: x + bw / 2, y: hgt - 6, 'text-anchor': 'middle' }, d.label));
    return s('path', { class: 'bar', d: path, fill: typeof color === 'function' ? color(d) : color });
  });
  g.push(...bars);
  if (ref != null) g.push(s('line', { class: 'ref', x1: 0, x2: pw + 6, y1: y(ref), y2: y(ref) }), s('text', { class: 'ref-t', x: pw, y: y(ref) - 7, 'text-anchor': 'end' }, refLabel));
  const svg = frame(w, hgt, g);
  vals.forEach((d, i) => {
    const on = (e) => { svg.classList.add('hov'); bars.forEach((b, k) => b.classList.toggle('on', k === i)); tip(e, d.tip); };
    svg.append(s('rect', { class: 'hit', x: band * i, y: 0, width: band, height: hgt, on: { pointermove: on, pointerdown: on, pointerleave: () => { svg.classList.remove('hov'); hideTip(); } } }));
  });
  return svg;
}

// Lines. series: [{pts:[{t,v}], color, width, wash, opacity}]; the first drives the tooltip and the value tag.
function lines(w, hgt, series, { fmtY = n0, xTicks, fmtX, tipOf, yMin, yMax, yTicks, tagText, marks = [], ref, refLabel } = {}) {
  const all = series.flatMap((sr) => sr.pts), t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  const vmax = yMax ?? Math.max(...all.map((p) => p.v)), vmin = yMin ?? Math.min(...all.map((p) => p.v));
  const pad = yMax == null ? (vmax - vmin) * 0.08 : 0;
  const tk = yTicks || ticks(yMin ?? vmin - pad, vmax + pad);
  const bot = tk[0], top = tk.at(-1), pw = w - AX;
  const x = (t) => (pw - 4) * (t - t0) / (t1 - t0 || 1);
  const y = (v) => PT + (hgt - PT - PB) * (1 - (v - bot) / (top - bot));
  const g = yAxis(w, y, tk, fmtY);
  g.push(s('line', { class: 'base', x1: 0, x2: pw + 6, y1: hgt - PB, y2: hgt - PB }));
  let lastX = -1e9; // thin labels so they never touch
  for (const t of xTicks(t0, t1)) { const xx = x(t); if (xx > 20 && xx < pw - 20 && xx - lastX >= 52) { lastX = xx; g.push(s('text', { x: xx, y: hgt - 6, 'text-anchor': 'middle' }, fmtX(t))); } }
  const defs = s('defs');
  for (const sr of series) {
    const d = sr.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    if (sr.wash) {
      const id = `g${++gid}`;
      defs.append(s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: '0%', 'stop-color': sr.color, 'stop-opacity': 0.28 }), s('stop', { offset: '100%', 'stop-color': sr.color, 'stop-opacity': 0 })));
      g.push(s('path', { d: `${d}L${x(sr.pts.at(-1).t)},${y(bot)}L${x(sr.pts[0].t)},${y(bot)}Z`, fill: `url(#${id})` }));
    }
    g.push(s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': sr.width || 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: sr.opacity ?? 1 }));
  }
  if (ref != null) g.push(s('line', { class: 'ref', x1: 0, x2: pw + 6, y1: y(ref), y2: y(ref) }), s('text', { class: 'ref-t', x: 6, y: y(ref) - 7 }, refLabel));
  const main = series[0];
  for (const m of marks) g.push(s('circle', { cx: x(m.t), cy: y(m.v), r: m.r || 4, fill: m.color || main.color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  const last = main.pts.at(-1);
  if (tagText) g.push(s('line', { class: 'xh', x1: x(last.t), x2: pw + 4, y1: y(last.v), y2: y(last.v) }), tag(w, y(last.v), tagText(last), main.color));
  const xh = s('line', { class: 'xh', y1: PT, y2: hgt - PB, visibility: 'hidden' });
  const dot = s('circle', { r: 5, fill: main.color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' });
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), t = t0 + (t1 - t0) * (e.clientX - r.left) / (pw - 4);
    let best = main.pts[0];
    for (const p of main.pts) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    for (const el of [xh, dot]) el.setAttribute('visibility', 'visible');
    xh.setAttribute('x1', x(best.t)); xh.setAttribute('x2', x(best.t));
    dot.setAttribute('cx', x(best.t)); dot.setAttribute('cy', y(best.v));
    tip(e, tipOf(best));
  };
  const leave = () => { for (const el of [xh, dot]) el.setAttribute('visibility', 'hidden'); hideTip(); };
  g.unshift(defs);
  g.push(xh, dot, s('rect', { class: 'hit', x: 0, y: 0, width: pw, height: hgt, on: { pointermove: move, pointerdown: move, pointerleave: leave } }));
  return frame(w, hgt, g);
}

const meter = (label, value, frac, color) => h('div.meter', { style: { '--m': color } },
  h('div.meter-h', h('span', label), h('b', value)),
  h('div.meter-t', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(frac * 100), 'aria-label': label }, h('i', { style: { width: `${Math.min(100, Math.max(0, frac * 100))}%` } })));
const key = (items) => h('div.legend', items.map(([kind, c, label]) => h('span.lg', h(`i.lg-${kind}`, { style: { '--c': c }, 'aria-hidden': 'true' }), label)));
const monthTicks = (t0, t1) => { const out = [], d = new Date(t0); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); while (d.getTime() <= t1) { d.setUTCMonth(d.getUTCMonth() + 1); out.push(d.getTime()); } return out; };

/* ---------- data ---------- */
const get = (path) => fetch(API + path, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

async function load() {
  const old = store.get()[KEY] || {};
  const d = { ...old };
  const [blocks, mempool, next, prices] = await Promise.allSettled([get('/v1/blocks'), get('/mempool'), get('/v1/fees/mempool-blocks'), get('/v1/prices')]);
  if (blocks.status === 'fulfilled') d.blocks = blocks.value.slice(0, 15).map(({ height, timestamp, tx_count, weight, extras }) => ({ height, timestamp, tx_count, weight, pool: extras?.pool?.name }));
  if (mempool.status === 'fulfilled') d.mempool = { count: mempool.value.count, vsize: mempool.value.vsize };
  if (next.status === 'fulfilled') d.next = next.value.slice(0, 8).map(({ nTx, medianFee }) => ({ nTx, medianFee }));
  if (prices.status === 'fulfilled') d.usd = prices.value.USD;
  if (d.blocks?.[0]?.height !== old.blocks?.[0]?.height || !d.diff) {
    const r = await get('/v1/difficulty-adjustment').catch(() => null);
    if (r) d.diff = { change: r.difficultyChange, progress: r.progressPercent, left: r.remainingBlocks, time: r.remainingTime };
  }
  if (!d.slowAt || !d.price || Date.now() - d.slowAt > SLOW) {
    const [hr, pools, adj, p24, fy] = await Promise.allSettled([get('/v1/mining/hashrate/1y'), get('/v1/mining/pools/1w'), get('/v1/mining/difficulty-adjustments/1y'), get(`/v1/historical-price?currency=USD&timestamp=${Math.floor(Date.now() / 1000) - 86400}`), get('/v1/mining/blocks/fees/1y')]);
    if (hr.status === 'fulfilled') { d.hash = hr.value.hashrates.map((p) => [p.timestamp, Math.round(p.avgHashrate / 1e16) / 100]); d.hashNow = hr.value.currentHashrate / 1e18; }
    if (pools.status === 'fulfilled') d.pools = { total: pools.value.blockCount, list: pools.value.pools.slice(0, 6).map((p) => [p.name, p.blockCount]) };
    if (adj.status === 'fulfilled') d.adj = adj.value.slice(0, 26).reverse().map(([t, ht, , r]) => [t, ht, Math.round((r - 1) * 10000) / 100]);
    if (p24.status === 'fulfilled') d.usd24 = p24.value.prices?.[0]?.USD;
    if (fy.status === 'fulfilled') { const byDay = new Map(); for (const p of fy.value) if (p.USD) byDay.set(Math.floor(p.timestamp / 86400), [p.timestamp, p.USD]); d.price = [...byDay.values()]; }
    if ([hr, pools, adj].every((r) => r.status === 'fulfilled')) d.slowAt = Date.now();
  }
  if (blocks.status === 'fulfilled') d.at = Date.now();
  store.set({ [KEY]: d, dash: undefined, dash2: undefined });
  return blocks.status === 'fulfilled';
}

/* ---------- view ---------- */
export function dashboard({ cta } = {}) {
  let failed = false, prevTip = store.get()[KEY]?.blocks?.[0]?.height, lastTry = 0, timer = 0;
  const stateEl = h('span.dash-state', { 'aria-live': 'polite' });
  const kpis = h('div.kpis'), panels = h('div.panels'), row = h('div.chain-row');
  const el = h('section.dash', { 'aria-label': 'Bitcoin right now' },
    h('div.dash-head', h('h1', 'Bitcoin right now'), stateEl, cta && h('div.dash-cta', cta)),
    kpis, panels,
    h('div.chain-h', h('h2', 'Latest blocks'), h('a', { href: '#/block' }, 'Open the block explorer →')),
    h('div.chain', row));

  const kpi = (k, color, v, sub, href) => h('a.kpi', { href, style: { '--k': color } }, h('span.kpi-k', h('i'), k), h('span.kpi-v', v), h('span.kpi-s', sub));
  // panel: title, one figure, chart (drawn at its real width), link to the lesson
  const panel = (cls, t, v, hgt, draw, lesson, label) => {
    const box = h('div.ch', { style: { minHeight: `${hgt}px` } });
    box.draw = (w) => draw(w, hgt);
    return h(`section.pn${cls}`, h('div.pn-h', h('h3.pn-t', t), h('span.pn-v', v)), box, h('a.pn-l', { href: `#/learn/${lesson}` }, `${label} →`));
  };

  function paint(fresh = false) {
    const d = store.get()[KEY] || {};
    const B = d.blocks || [], tipB = B[0], Ht = tipB?.height, nx = d.next || [], m = d.mempool, L = '…';
    const delta = d.usd && d.usd24 ? (d.usd / d.usd24 - 1) * 100 : null;
    kpis.replaceChildren(
      kpi('Price', 'var(--c2)', d.usd ? `$${n0(d.usd)}` : L, delta == null ? '' : h('span', { class: delta >= 0 ? 'up' : 'down' }, `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(2)}% in 24 h`), '#/learn/what-is-bitcoin'),
      kpi('Block height', 'var(--c1)', Ht ? n0(Ht) : L, tipB ? `mined ${ago(tipB.timestamp)}` : '', '#/learn/blockchain-basics'),
      kpi('Next-block fee', 'var(--c3)', nx[0] ? [fee(nx[0].medianFee), h('small', 'sat/vB')] : L, nx[0] ? `${n0(nx[0].nTx)} txs in line` : '', '#/learn/fees'),
      kpi('Mempool', 'var(--c3)', m ? [n0(m.count), h('small', 'txs')] : L, m ? `${(m.vsize / 1e6).toFixed(1)} MvB waiting` : '', '#/learn/fees'));

    const gaps = B.slice(0, -1).map((b, i) => ({ h: b.height, min: Math.max(0, (b.timestamp - B[i + 1].timestamp) / 60) })).reverse();
    const avgGap = gaps.length ? gaps.reduce((a, g) => a + g.min, 0) / gaps.length : null;
    const supply = Ht ? supplyAt(Ht) : 0;
    // 7-day moving average over the daily hashrate
    const hd = (d.hash || []).map(([t, v]) => ({ t: t * 1000, v }));
    const pr = (d.price || []).map(([t, v]) => ({ t: t * 1000, v }));
    if (pr.length && d.usd) pr.push({ t: Date.now(), v: d.usd });
    const py = pr.length > 1 ? (pr.at(-1).v / pr[0].v - 1) * 100 : null;
    const ma = hd.map((p, i) => ({ t: p.t, v: hd.slice(Math.max(0, i - 6), i + 1).reduce((a, q) => a + q.v, 0) / Math.min(7, i + 1) }));

    // most important first: reading order is top-left → bottom-right
    panels.replaceChildren(
      panel('.w2', 'Price, past year', d.usd ? [`$${n0(d.usd)}`, py != null && h('small', `${py >= 0 ? '▲' : '▼'} ${Math.abs(py).toFixed(1)}% in 1 y`)] : L, 260,
        (w, hgt) => pr.length > 1 && lines(w, hgt, [{ pts: pr, color: 'var(--c2)', width: 2.25, wash: true }],
          { fmtY: usdK, xTicks: monthTicks, fmtX: (t) => day(t, { month: 'short' }), tagText: (p) => usdK(p.v),
            tipOf: (p) => `<b>${day(p.t)}</b><br>$${n0(p.v)}` }),
        'what-is-bitcoin', 'What is Bitcoin?'),
      panel('', 'Fees, next 8 blocks', nx[0] ? [fee(nx[0].medianFee), h('small', 'sat/vB')] : L, 210,
        (w, hgt) => nx.length && columns(w, hgt, nx.map((b, i) => ({ v: b.medianFee, label: `+${i + 1}`, tip: `<b>Block +${i + 1}</b><br>median ${fee(b.medianFee)} sat/vB<br>${n0(b.nTx)} txs` })),
          { color: 'var(--c3)', fmtY: (t) => (t ? fee(t) : '0') }),
        'fees', 'Fees & the mempool'),
      panel('.w2', 'Hashrate, past year', d.hashNow ? [n0(d.hashNow), h('small', 'EH/s')] : L, 260,
        (w, hgt) => hd.length > 1 && [lines(w, hgt, [{ pts: ma, color: 'var(--c1)', width: 2.25, wash: true }, { pts: hd, color: 'var(--c1)', width: 1, opacity: 0.35 }],
          { fmtY: (t) => n0(t), xTicks: monthTicks, fmtX: (t) => day(t, { month: 'short' }), tagText: (p) => n0(p.v),
            tipOf: (p) => { const raw = hd.find((q) => q.t === p.t); return `<b>${day(p.t)}</b><br>7-day avg ${n0(p.v)} EH/s<br>Daily ${n0(raw?.v)} EH/s`; } }),
        key([['line', 'var(--c1)', '7-day average'], ['line', 'color-mix(in srgb, var(--c1) 40%, transparent)', 'Daily']])],
        'mining-basics', 'Mining'),
      panel('.wl', 'Coins issued', Ht ? [`${((supply / 21e14) * 100).toFixed(2)}%`, h('small', 'of 21M')] : L, 230,
        (w, hgt) => {
          if (!Ht) return null;
          // by height: past blocks over the real 2009→now span, future ones at 10 min each
          const T0 = Date.UTC(2009, 0, 3), now = Date.now();
          const at = (hh) => (hh <= Ht ? T0 + (now - T0) * hh / Ht : now + (hh - Ht) * 600_000);
          const pts = [];
          for (let hh = 0; hh <= 9 * HALVING; hh += HALVING / 16) pts.push({ t: at(hh), v: supplyAt(hh) / 1e14, hh });
          const nowPt = { t: now, v: supply / 1e14, hh: Ht };
          const past = [...pts.filter((p) => p.hh < Ht), nowPt], future = [nowPt, ...pts.filter((p) => p.hh > Ht)];
          const halvings = Array.from({ length: 8 }, (_, k) => (k + 1) * HALVING).map((hh) => ({ t: at(hh), v: supplyAt(hh) / 1e14, r: 4 }));
          const left = HALVING - (Ht % HALVING);
          return [lines(w, hgt, [{ pts: [...past, ...future.slice(1)], color: 'var(--c3)', opacity: 0 }, { pts: past, color: 'var(--c3)', width: 2.5, wash: true }, { pts: future, color: 'var(--c3)', width: 2, opacity: 0.45 }],
            { yMin: 0, yMax: 21, yTicks: [0, 5, 10, 15, 21], fmtY: (t) => `${t}M`, ref: 21, refLabel: '21M cap', marks: [...halvings, { ...nowPt, r: 6 }],
              xTicks: () => [2010, 2020, 2030, 2040].map((y) => Date.UTC(y, 0, 1)), fmtX: (t) => new Date(t).getUTCFullYear(),
              tipOf: (p) => `<b>${p.hh === Ht ? 'Now' : new Date(p.t).getUTCFullYear()}</b><br>${p.v.toFixed(3)}M BTC<br>reward ${rewardAt(p.hh)} BTC` }),
            key([['line', 'var(--c3)', 'Issued'], ['line', 'color-mix(in srgb, var(--c3) 45%, transparent)', 'Scheduled'], ['dot', 'var(--c3)', 'Halving']]),
            meter(`Next halving in ${n0(left)} blocks`, `${rewardAt(Ht)} → ${rewardAt(Ht + HALVING)} BTC`, (Ht % HALVING) / HALVING, 'var(--c3)')];
        }, 'supply', 'Block reward & 21 million'),
      panel('', 'Time between blocks', avgGap ? [avgGap.toFixed(1), h('small', 'min avg')] : L, 210,
        (w, hgt) => gaps.length && columns(w, hgt, gaps.map((g, i) => ({ v: g.min, label: i % 3 === 2 ? `…${String(g.h).slice(-3)}` : null, tip: `<b>Block ${n0(g.h)}</b><br>${g.min.toFixed(1)} min after the previous one` })),
          { color: 'var(--c1)', ref: 10, refLabel: '10 min target', fmtY: (t) => `${t} min` }),
        'difficulty-adjustment', 'Why 10 minutes'),
      panel('', 'Difficulty adjustments', d.diff ? [pct(d.diff.change), h('small', 'next')] : L, 210,
        (w, hgt) => d.adj?.length && [columns(w, hgt, d.adj.map(([t, ht, p], i) => ({ v: p, label: i % 6 === 0 ? day(t * 1000, { month: 'short' }) : null, tip: `<b>${pct(p, 2)}</b><br>block ${n0(ht)}<br>${day(t * 1000)}` })),
          { color: (x) => (x.v >= 0 ? 'var(--c2)' : 'var(--c3)'), neg: true, fmtY: (t) => `${t > 0 ? '+' : ''}${t}%` }),
        key([['box', 'var(--c2)', 'Harder'], ['box', 'var(--c3)', 'Easier']]),
        d.diff && meter(`Next in ${n0(d.diff.left)} blocks`, `~${day(Date.now() + d.diff.time, { day: 'numeric', month: 'short' })}`, d.diff.progress / 100, 'var(--c2)')],
        'difficulty-adjustment', 'Difficulty adjustment'),
      panel('', 'Who mined last week', d.pools ? [n0(d.pools.total), h('small', 'blocks')] : L, 0,
        () => {
          if (!d.pools) return null;
          const top = d.pools.list, rest = d.pools.total - top.reduce((a, [, c]) => a + c, 0);
          const rows = [...top, ['Others', rest]], mx = Math.max(...rows.map(([, c]) => c));
          return h('div.bars', rows.map(([n, c]) => h('div.bar-r', { title: `${n}: ${n0(c)} blocks` }, h('span', n),
            h('span.bar-t', h('i', { style: { width: `${(c / mx) * 100}%`, background: n === 'Others' ? 'var(--border-2)' : 'var(--c1)' } })), h('b', `${Math.round((c / d.pools.total) * 100)}%`))));
        }, 'double-spend', 'Why no pool should pass 50%'));
    drawCharts();

    row.replaceChildren(
      h('div.blk.next', h('b', 'Next block'), nx[0] ? [h('span', 'being mined'), h('span', `${n0(nx[0].nTx)} txs`), h('span', `${fee(nx[0].medianFee)} sat/vB`)] : h('span', L)),
      ...B.slice(0, 7).map((b, i) => h(`a.blk${fresh && i === 0 && b.height !== prevTip ? '.fresh' : ''}`, { href: `#/block/${b.height}`, title: `Open block ${n0(b.height)}` },
        h('b', `#${n0(b.height)}`), h('span', ago(b.timestamp)),
        h('span.full', { title: `${Math.round((b.weight / 4e6) * 100)}% full` }, h('i', { style: { width: `${Math.min(100, (b.weight / 4e6) * 100)}%` } })),
        h('span', `${n0(b.tx_count)} txs`), h('span.pool', b.pool || ' '))));
    if (fresh) prevTip = B[0]?.height;
    paintState();
  }

  function drawCharts() {
    for (const box of el.querySelectorAll('.ch')) {
      const w = Math.max(260, box.clientWidth || 600);
      box.replaceChildren(...[box.draw?.(w)].flat().filter(Boolean));
    }
  }
  let rw = 0;
  const ro = new ResizeObserver(() => { if (Math.abs(panels.clientWidth - rw) > 4) { rw = panels.clientWidth; drawCharts(); } });
  ro.observe(panels);

  function paintState() {
    const at = store.get()[KEY]?.at;
    stateEl.classList.toggle('bad', failed);
    stateEl.textContent = !at ? (failed ? 'Live data unavailable' : 'Loading…') : `${failed ? 'Offline · ' : ''}Updated ${ago(at / 1000)}`;
  }

  paint();
  const tick = async () => {
    if (!el.isConnected) { ro.disconnect(); hideTip(); return; }
    if (document.visibilityState === 'visible' && Date.now() - lastTry > EVERY - 1000) {
      lastTry = Date.now();
      failed = !(await load().catch(() => false));
      paint(true);
    } else paintState();
    timer = setTimeout(tick, document.visibilityState === 'visible' ? 10_000 : 30_000);
  };
  setTimeout(tick, 0);
  return el;
}
