// Home dashboard: Bitcoin right now, from the public mempool.space API.
// Short labels, real charts, hover for detail; every panel links to its lesson.
// The last good snapshot is kept in localStorage for instant repeat and offline visits.
import { h, s, css, store } from './ui/dom.js';
import { HALVING, supplyAt, rewardAt } from './lib/supply.js';

const API = 'https://mempool.space/api';
const EVERY = 30_000;
const SLOW = 10 * 60_000;            // hashrate, pools, difficulty history, 24 h price

css('dashboard', `
.dash { padding: 36px 0 8px; }
.dash-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin-bottom: 16px; }
.dash-head h1 { font: 700 clamp(1.9rem, 4.6vw, 2.5rem)/1.1 var(--sans); letter-spacing: -0.02em; margin: 0; }
.dash-state { font-size: 14px; color: var(--muted); }
.dash-state.bad { color: var(--bad); }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.kpi { display: grid; gap: 2px; align-content: start; min-width: 0; padding: 14px 16px; border-radius: var(--r-lg); background: color-mix(in srgb, var(--k) 9%, var(--surface)); border: 1px solid color-mix(in srgb, var(--k) 30%, var(--border)); color: var(--text); text-decoration: none; }
.kpi:hover { background: color-mix(in srgb, var(--k) 15%, var(--surface)); }
.kpi-k { display: flex; align-items: center; gap: 7px; font: 700 14px var(--sans); color: var(--text-2); }
.kpi-k i { width: 10px; height: 10px; border-radius: 50%; background: var(--k); flex: none; }
.kpi-v { font: 700 1.75rem/1.15 var(--sans); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.kpi-v small, .pn-v small { font-size: max(0.55em, 14px); color: var(--text-2); margin-left: 3px; }
.kpi-s { font-size: 14px; color: var(--text-2); }
.up { color: var(--good); } .down { color: var(--bad); }
.panels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.pn { display: flex; flex-direction: column; min-width: 0; padding: 14px 16px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); }
.pn-h { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pn-t { font: 700 1rem var(--sans); margin: 0; }
.pn-v { font: 700 1.35rem var(--sans); }
.ch { position: relative; margin-top: 8px; min-height: 150px; touch-action: pan-y; }
.ch svg { display: block; overflow: visible; }
.ch text { font: 14px var(--sans); fill: var(--muted); }
.ch .gl { stroke: var(--border); stroke-width: 1; }
.ch .ref { stroke: var(--text-2); stroke-width: 1.5; stroke-dasharray: 6 4; }
.ch .ref-t { fill: var(--text-2); }
.ch .hit { fill: transparent; cursor: crosshair; }
.ch .xh { stroke: var(--border-2); stroke-width: 1; }
.pn-l { margin-top: auto; padding-top: 10px; font-size: 14px; font-weight: 700; text-decoration: none; color: var(--accent); }
.pn-l:hover { text-decoration: underline; text-underline-offset: 3px; }
.bars { display: grid; gap: 8px; margin-top: 10px; }
.bar-r { display: grid; grid-template-columns: minmax(84px, 9.5em) minmax(0, 1fr) 3.2em; align-items: center; gap: 10px; font-size: 14px; color: var(--text); }
.bar-r span:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bar-r b { font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.bar-t { height: 14px; }
.bar-t i { display: block; height: 100%; min-width: 3px; border-radius: 0 4px 4px 0; background: var(--c1); }
.meter { margin-top: 12px; }
.meter-h { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--text-2); }
.meter-h b { color: var(--text); }
.meter-t { height: 8px; margin-top: 6px; border-radius: 4px; background: color-mix(in srgb, var(--m) 20%, var(--surface)); overflow: hidden; }
.meter-t i { display: block; height: 100%; border-radius: 4px; background: var(--m); }
.dtip { position: fixed; z-index: 90; padding: 8px 10px; border-radius: var(--r-lg); background: var(--surface); border: 1px solid var(--border-2); box-shadow: var(--shadow-lg); font: 14px/1.45 var(--sans); color: var(--text-2); pointer-events: none; white-space: nowrap; }
.dtip b { color: var(--text); }
.chain-h { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 14px; margin: 24px 0 10px; }
.chain-h h2 { font: 700 var(--fs-lg) var(--sans); margin: 0; }
.chain-h a { font-size: 14px; font-weight: 700; }
.chain { overflow-x: auto; overscroll-behavior-x: contain; padding: 2px 2px 6px; }
.chain-row { display: grid; grid-template-columns: repeat(7, minmax(124px, 1fr)); gap: 10px; min-width: 920px; }
.blk { display: grid; gap: 2px; align-content: start; padding: 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); font-size: 14px; color: var(--text-2); text-decoration: none; }
a.blk:hover { border-color: var(--c1); background: color-mix(in srgb, var(--c1) 7%, var(--surface)); }
.blk b { font: 700 1.05rem var(--sans); color: var(--text); }
.blk .pool { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.blk .full { height: 6px; margin: 6px 0 2px; border-radius: 3px; background: color-mix(in srgb, var(--c1) 20%, var(--surface)); overflow: hidden; }
.blk .full i { display: block; height: 100%; background: var(--c1); border-radius: 3px; }
.blk.next { border-style: dashed; border-color: var(--c3); background: color-mix(in srgb, var(--c3) 9%, var(--surface)); }
.blk.next b { color: var(--text); }
.blk.fresh { animation: rise .35s var(--ease) both; }
@media (max-width: 900px) { .panels { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 720px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } .kpi { padding: 12px; } .kpi-v { font-size: 1.35rem; } .pn { padding: 12px; } }
`);

/* ---------- formatting ---------- */
const n0 = (x) => Math.round(x).toLocaleString('en-US');
const fee = (v) => (v == null ? '…' : v < 1 ? v.toFixed(2) : v < 10 ? String(+v.toFixed(1)) : n0(v));
const ago = (sec) => { const m = Math.max(0, Date.now() / 1000 - sec) / 60; return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : `${Math.floor(m / 60)} h ago`; };
const day = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(t).toLocaleDateString('en-GB', o);
const pct = (x, d = 1) => `${x > 0 ? '+' : ''}${x.toFixed(d)}%`;
const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max || 1)); const m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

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

/* ---------- charts (1 SVG unit = 1 CSS px, so text stays 14 px) ---------- */
const H = 150, PL = 44, PB = 24, PT = 10;

// Columns from one baseline. vals: [{v, tip}], opts: {color, ref, refLabel, max, fmtY}
function columns(w, vals, { color, ref, refLabel, max, fmtY = n0, neg = false } = {}) {
  const lo = neg ? Math.min(0, ...vals.map((d) => d.v)) : 0;
  const hi = max || nice(Math.max(...vals.map((d) => d.v), ref || 0) * 1.05);
  const top = neg ? nice(Math.max(Math.abs(lo), hi)) : hi, bot = neg ? -top : 0;
  const y = (v) => PT + (H - PT - PB) * (1 - (v - bot) / (top - bot));
  const iw = w - PL - 8, band = iw / vals.length, bw = Math.min(24, band * 0.62);
  const g = [];
  for (const t of neg ? [bot, 0, top] : [0, top / 2, top]) g.push(s('line', { class: 'gl', x1: PL, x2: w - 8, y1: y(t), y2: y(t) }), s('text', { x: PL - 8, y: y(t) + 5, 'text-anchor': 'end' }, fmtY(t)));
  vals.forEach((d, i) => {
    const x = PL + band * i + (band - bw) / 2, y0 = y(0), y1 = y(d.v), up = d.v >= 0, hgt = Math.max(1, Math.abs(y0 - y1)), r = Math.min(4, hgt);
    const yTop = up ? y0 - hgt : y0;
    // rounded data end, square at the baseline
    const path = up
      ? `M${x},${y0}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + bw - r}Q${x + bw},${yTop} ${x + bw},${yTop + r}V${y0}Z`
      : `M${x},${y0}V${y0 + hgt - r}Q${x},${y0 + hgt} ${x + r},${y0 + hgt}H${x + bw - r}Q${x + bw},${y0 + hgt} ${x + bw},${y0 + hgt - r}V${y0}Z`;
    g.push(s('path', { d: path, fill: typeof color === 'function' ? color(d) : color }));
    g.push(s('rect', { class: 'hit', x: PL + band * i, y: PT, width: band, height: H - PT - PB, on: { pointermove: (e) => tip(e, d.tip), pointerleave: hideTip, pointerdown: (e) => tip(e, d.tip) } }));
  });
  if (ref != null) g.push(s('line', { class: 'ref', x1: PL, x2: w - 8, y1: y(ref), y2: y(ref) }), s('text', { class: 'ref-t', x: w - 8, y: y(ref) - 6, 'text-anchor': 'end' }, refLabel));
  return s('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, role: 'img' }, g);
}

// Line + 10% area wash. pts: [{t (ms), v}], marker: index of a highlighted point
function line(w, pts, { color, fmtY = n0, fmtX, tipOf, marker = pts.length - 1, yMin = 0, yMax } = {}) {
  const t0 = pts[0].t, t1 = pts.at(-1).t;
  const top = yMax || nice(Math.max(...pts.map((p) => p.v)) * 1.05);
  const x = (t) => PL + (w - PL - 12) * (t - t0) / (t1 - t0 || 1);
  const y = (v) => PT + (H - PT - PB) * (1 - (v - yMin) / (top - yMin));
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const g = [];
  for (const t of [yMin, (top + yMin) / 2, top]) g.push(s('line', { class: 'gl', x1: PL, x2: w - 12, y1: y(t), y2: y(t) }), s('text', { x: PL - 8, y: y(t) + 5, 'text-anchor': 'end' }, fmtY(t)));
  g.push(s('text', { x: PL, y: H - 4 }, fmtX(t0)), s('text', { x: w - 12, y: H - 4, 'text-anchor': 'end' }, fmtX(t1)));
  g.push(s('path', { d: `${d}L${x(t1)},${y(yMin)}L${x(t0)},${y(yMin)}Z`, fill: color, 'fill-opacity': 0.1 }));
  g.push(s('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const m = pts[marker];
  if (m) g.push(s('circle', { cx: x(m.t), cy: y(m.v), r: 5, fill: color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  const xh = s('line', { class: 'xh', y1: PT, y2: H - PB, visibility: 'hidden' });
  const dot = s('circle', { r: 4.5, fill: color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' });
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), t = t0 + (t1 - t0) * (e.clientX - r.left - PL) / (w - PL - 12);
    let best = pts[0];
    for (const p of pts) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    for (const el of [xh, dot]) el.setAttribute('visibility', 'visible');
    xh.setAttribute('x1', x(best.t)); xh.setAttribute('x2', x(best.t));
    dot.setAttribute('cx', x(best.t)); dot.setAttribute('cy', y(best.v));
    tip(e, tipOf(best));
  };
  const leave = () => { for (const el of [xh, dot]) el.setAttribute('visibility', 'hidden'); hideTip(); };
  g.push(xh, dot, s('rect', { class: 'hit', x: 0, y: 0, width: w, height: H, on: { pointermove: move, pointerdown: move, pointerleave: leave } }));
  return s('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, role: 'img' }, g);
}

const meter = (label, value, frac, color) => h('div.meter', { style: { '--m': color } },
  h('div.meter-h', h('span', label), h('b', value)),
  h('div.meter-t', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(frac * 100), 'aria-label': label }, h('i', { style: { width: `${Math.min(100, Math.max(0, frac * 100))}%` } })));

/* ---------- data ---------- */
const get = (path) => fetch(API + path, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

async function load() {
  const old = store.get().dash2 || {};
  const d = { ...old };
  const [blocks, mempool, next, prices] = await Promise.allSettled([get('/v1/blocks'), get('/mempool'), get('/v1/fees/mempool-blocks'), get('/v1/prices')]);
  if (blocks.status === 'fulfilled') d.blocks = blocks.value.slice(0, 15).map(({ id, height, timestamp, tx_count, size, weight, extras }) => ({ id, height, timestamp, tx_count, size, weight, pool: extras?.pool?.name }));
  if (mempool.status === 'fulfilled') d.mempool = { count: mempool.value.count, vsize: mempool.value.vsize };
  if (next.status === 'fulfilled') d.next = next.value.slice(0, 8).map(({ nTx, medianFee, blockVSize }) => ({ nTx, medianFee, vsize: blockVSize }));
  if (prices.status === 'fulfilled') d.usd = prices.value.USD;
  const tipMoved = d.blocks?.[0]?.height !== old.blocks?.[0]?.height;
  if (tipMoved || !d.diff) { const r = await get('/v1/difficulty-adjustment').catch(() => null); if (r) d.diff = { change: r.difficultyChange, progress: r.progressPercent, left: r.remainingBlocks, time: r.remainingTime, avg: r.timeAvg }; }
  if (!d.slowAt || Date.now() - d.slowAt > SLOW) {
    const [hr, pools, adj, p24] = await Promise.allSettled([get('/v1/mining/hashrate/1y'), get('/v1/mining/pools/1w'), get('/v1/mining/difficulty-adjustments/1y'), get(`/v1/historical-price?currency=USD&timestamp=${Math.floor(Date.now() / 1000) - 86400}`)]);
    if (hr.status === 'fulfilled') { const a = hr.value.hashrates; d.hash = a.filter((_, i) => i % 3 === 0 || i === a.length - 1).map((p) => [p.timestamp, p.avgHashrate / 1e18]); d.hashNow = hr.value.currentHashrate / 1e18; }
    if (pools.status === 'fulfilled') d.pools = { total: pools.value.blockCount, list: pools.value.pools.slice(0, 5).map((p) => [p.name, p.blockCount]) };
    if (adj.status === 'fulfilled') d.adj = adj.value.slice(0, 13).reverse().map(([t, ht, , r]) => [t, ht, (r - 1) * 100]);
    if (p24.status === 'fulfilled') d.usd24 = p24.value.prices?.[0]?.USD;
    if ([hr, pools, adj].every((r) => r.status === 'fulfilled')) d.slowAt = Date.now();
  }
  if (blocks.status === 'fulfilled') d.at = Date.now();
  store.set({ dash2: d, dash: undefined });
  return blocks.status === 'fulfilled';
}

/* ---------- view ---------- */
export function dashboard() {
  let failed = false, prevTip = store.get().dash2?.blocks?.[0]?.height, lastTry = 0, timer = 0;
  const stateEl = h('span.dash-state', { 'aria-live': 'polite' });
  const kpis = h('div.kpis'), panels = h('div.panels'), row = h('div.chain-row');
  const el = h('section.dash', { 'aria-label': 'Bitcoin right now' },
    h('div.dash-head', h('h1', 'Bitcoin right now'), stateEl),
    kpis, panels,
    h('div.chain-h', h('h2', 'Latest blocks'), h('a', { href: '#/block' }, 'Open the block explorer →')),
    h('div.chain', row));

  const kpi = (k, color, v, sub, href) => h('a.kpi', { href, style: { '--k': color } }, h('span.kpi-k', h('i'), k), h('span.kpi-v', v), h('span.kpi-s', sub));
  const panel = (t, v, chart, lesson, label) => h('section.pn', h('div.pn-h', h('h3.pn-t', t), h('span.pn-v', v)), chart, h('a.pn-l', { href: `#/learn/${lesson}` }, `${label} →`));
  const chartBox = (draw) => { const box = h('div.ch'); box.draw = draw; return box; };

  function paint(fresh = false) {
    const d = store.get().dash2 || {};
    const B = d.blocks || [], tipB = B[0], Ht = tipB?.height, nx = d.next || [], m = d.mempool;
    const L = '…';
    const delta = d.usd && d.usd24 ? (d.usd / d.usd24 - 1) * 100 : null;

    kpis.replaceChildren(
      kpi('Block height', 'var(--c1)', Ht ? n0(Ht) : L, tipB ? ago(tipB.timestamp) : '', '#/learn/blockchain-basics'),
      kpi('Price', 'var(--c2)', d.usd ? `$${n0(d.usd)}` : L,
        delta == null ? '' : h('span', { class: delta >= 0 ? 'up' : 'down' }, `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}% 24 h`), '#/learn/what-is-bitcoin'),
      kpi('Next-block fee', 'var(--c3)', nx[0] ? [fee(nx[0].medianFee), h('small', 'sat/vB')] : L, '', '#/learn/fees'),
      kpi('Mempool', 'var(--c3)', m ? [n0(m.count), h('small', 'txs')] : L, m ? `${(m.vsize / 1e6).toFixed(1)} MvB waiting` : '', '#/learn/fees'));

    const gaps = B.slice(0, -1).map((b, i) => ({ h: b.height, min: (b.timestamp - B[i + 1].timestamp) / 60 })).reverse();
    const avgGap = gaps.length ? gaps.reduce((a, g) => a + g.min, 0) / gaps.length : null;
    const supplyPct = Ht ? supplyAt(Ht) / 21e14 : 0;
    const charts = [];
    const add = (p, draw) => { const box = chartBox(draw); charts.push(box); p.querySelector('.pn-h').after(box); return p; };

    panels.replaceChildren(
      add(panel('Time between blocks', avgGap ? [avgGap.toFixed(1), h('small', 'min avg')] : L, null, 'difficulty-adjustment', 'Why 10 minutes'),
        (w) => gaps.length && columns(w, gaps.map((g) => ({ v: Math.max(0, g.min), tip: `<b>#${n0(g.h)}</b> · ${g.min.toFixed(1)} min after the previous block` })), { color: 'var(--c1)', ref: 10, refLabel: 'target 10 min', fmtY: (t) => `${t}m` })),
      add(panel('Fees for the next blocks', nx[0] ? [fee(nx[0].medianFee), h('small', 'sat/vB')] : L, null, 'fees', 'Fees & the mempool'),
        (w) => nx.length && columns(w, nx.map((b, i) => ({ v: b.medianFee, tip: `<b>Block +${i + 1}</b> · median ${fee(b.medianFee)} sat/vB · ${n0(b.nTx)} txs` })), { color: 'var(--c3)', fmtY: (t) => (t ? fee(t) : '0') })),
      add(panel('Hashrate, past year', d.hashNow ? [n0(d.hashNow), h('small', 'EH/s')] : L, null, 'mining-basics', 'Mining'),
        (w) => d.hash?.length > 1 && line(w, d.hash.map(([t, v]) => ({ t: t * 1000, v })), { color: 'var(--c2)', fmtX: (t) => day(t, { month: 'short', year: 'numeric' }), tipOf: (p) => `<b>${n0(p.v)} EH/s</b> · ${day(p.t)}` })),
      add(panel('Difficulty adjustments', d.diff ? [pct(d.diff.change), h('small', 'next')] : L, null, 'difficulty-adjustment', 'Difficulty adjustment'),
        (w) => {
          if (!d.adj?.length) return null;
          const c = columns(w, d.adj.map(([t, ht, p]) => ({ v: p, tip: `<b>${pct(p)}</b> · block ${n0(ht)} · ${day(t * 1000)}` })), { color: (x) => (x.v >= 0 ? 'var(--c2)' : 'var(--c3)'), neg: true, fmtY: (t) => `${t > 0 ? '+' : ''}${t}%` });
          return [c, d.diff && meter(`Next change in ${n0(d.diff.left)} blocks`, `~${day(Date.now() + d.diff.time, { day: 'numeric', month: 'short' })}`, d.diff.progress / 100, 'var(--c2)')];
        }),
      add(panel('Coins issued', Ht ? [`${(supplyPct * 100).toFixed(2)}%`, h('small', 'of 21M')] : L, null, 'supply', 'Block reward & 21 million'),
        (w) => {
          if (!Ht) return null;
          // by height; past blocks spread over the real 2009→now span, future ones at 10 min each
          const T0 = Date.UTC(2009, 0, 3), now = Date.now();
          const at = (hh) => (hh <= Ht ? T0 + (now - T0) * hh / Ht : now + (hh - Ht) * 600_000);
          const pts = [];
          for (let hh = 0; hh <= 33 * HALVING; hh += HALVING / 4) if (Math.abs(hh - Ht) > HALVING / 8) pts.push({ t: at(hh), v: supplyAt(hh) / 1e14, hh });
          let nowIdx = pts.findIndex((p) => p.hh > Ht);
          pts.splice(nowIdx, 0, { t: now, v: supplyAt(Ht) / 1e14, hh: Ht, now: true });
          const left = HALVING - (Ht % HALVING);
          return [line(w, pts, { color: 'var(--c3)', marker: nowIdx, yMax: 21, fmtY: (t) => `${+t.toFixed(1)}M`, fmtX: (t) => new Date(t).getUTCFullYear(),
            tipOf: (p) => p.now ? `<b>Now</b> · ${(p.v).toFixed(2)}M BTC · reward ${rewardAt(Ht)}` : `<b>${new Date(p.t).getUTCFullYear()}</b> · ${(p.v).toFixed(2)}M BTC · reward ${rewardAt(p.hh)}` }),
            meter(`Halving in ${n0(left)} blocks`, `${rewardAt(Ht)} → ${rewardAt(Ht + HALVING)} BTC`, (Ht % HALVING) / HALVING, 'var(--c3)')];
        }),
      add(panel('Who mined last week', d.pools ? [n0(d.pools.total), h('small', 'blocks')] : L, null, 'double-spend', 'Why no pool should pass 50%'),
        () => {
          if (!d.pools) return null;
          const top = d.pools.list, rest = d.pools.total - top.reduce((a, [, c]) => a + c, 0);
          const rows = [...top, ['Others', rest]], mx = Math.max(...rows.map(([, c]) => c));
          return h('div.bars', rows.map(([n, c]) => h('div.bar-r', { title: `${n}: ${n0(c)} blocks` }, h('span', n), h('span.bar-t', h('i', { style: { width: `${(c / mx) * 100}%`, background: n === 'Others' ? 'var(--border-2)' : 'var(--c1)' } })), h('b', `${Math.round((c / d.pools.total) * 100)}%`))));
        }));
    drawCharts(charts);

    row.replaceChildren(
      h('div.blk.next', h('b', 'Next block'), nx[0] ? [h('span', 'being mined'), h('span', `${n0(nx[0].nTx)} txs`), h('span', `${fee(nx[0].medianFee)} sat/vB`)] : h('span', L)),
      ...B.slice(0, 6).map((b, i) => h(`a.blk${fresh && i === 0 && b.height !== prevTip ? '.fresh' : ''}`, { href: `#/block/${b.height}`, title: `Open block ${n0(b.height)}` },
        h('b', `#${n0(b.height)}`), h('span', ago(b.timestamp)),
        h('span.full', { title: `${Math.round((b.weight / 4e6) * 100)}% full` }, h('i', { style: { width: `${Math.min(100, (b.weight / 4e6) * 100)}%` } })),
        h('span', `${n0(b.tx_count)} txs`), h('span.pool', b.pool || ' '))));
    if (fresh) prevTip = B[0]?.height;
    paintState();
  }

  function drawCharts(boxes = [...el.querySelectorAll('.ch')]) {
    for (const box of boxes) {
      const w = Math.max(240, box.clientWidth || panels.clientWidth / 2 - 34);
      const out = box.draw?.(w);
      box.replaceChildren(...[out].flat().filter(Boolean));
    }
  }
  let rw = 0;
  const ro = new ResizeObserver(() => { if (Math.abs(panels.clientWidth - rw) > 4) { rw = panels.clientWidth; drawCharts(); } });
  ro.observe(panels);

  function paintState() {
    const at = store.get().dash2?.at;
    stateEl.classList.toggle('bad', failed);
    stateEl.textContent = !at ? (failed ? 'Live data unavailable' : 'Loading…') : `${failed ? 'Offline · ' : ''}Updated ${ago(at / 1000)} · mempool.space`;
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
  el.stop = () => clearTimeout(timer);
  return el;
}
