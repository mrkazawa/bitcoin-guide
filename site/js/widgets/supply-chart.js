// Supply curve: subsidy halves every 210,000 blocks; total approaches 21M.
// Integer sats, exactly like Bitcoin Core: subsidy = (50 BTC) >> halvings.
import { h, s, frame, css, btn, onVisible, reducedMotion } from '../ui/dom.js';

css('supply-chart', `
.sc-svg { width: 100%; height: auto; touch-action: none; cursor: crosshair; }
.sc-svg .grid { stroke: var(--border); }
.sc-svg text { font: 11px var(--font); fill: var(--muted); }
.sc-svg .area { fill: url(#sc-grad); }
.sc-svg .curve { fill: none; stroke: var(--chapter); stroke-width: 2.5; }
.sc-svg .sub { fill: color-mix(in srgb, var(--violet) 30%, transparent); }
.sc-svg .cap { stroke: var(--bad); stroke-dasharray: 5 4; stroke-width: 1.3; }
.sc-svg .now line { stroke: var(--info); stroke-dasharray: 3 3; }
.sc-svg .now text { fill: var(--info); font-weight: 650; }
.sc-svg .mk line { stroke: var(--text); stroke-width: 1.5; }
.sc-svg .mk circle { fill: var(--chapter); stroke: var(--surface); stroke-width: 3; }
.sc-read { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 12px; }
@media (max-width: 680px) { .sc-read { grid-template-columns: 1fr 1fr; } }
.sc-read div { padding: 10px 12px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); }
.sc-read .k { font-size: 11px; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); }
.sc-read .v { font: 750 1.15rem/1.35 var(--font); color: var(--text); font-variant-numeric: tabular-nums; }
.sc-read .s { font-size: 12px; color: var(--muted); }
`);

const HALVING = 210000;
const COIN = 100000000n;
export const subsidy = (height) => { const hv = Math.floor(height / HALVING); return hv >= 64 ? 0n : (50n * COIN) >> BigInt(hv); };
// total sats issued in blocks 0..height inclusive
export function supplyAt(height) {
  let total = 0n, hv = 0;
  for (; (hv + 1) * HALVING <= height + 1 && hv < 64; hv++) total += BigInt(HALVING) * subsidy(hv * HALVING);
  const rem = height + 1 - hv * HALVING;
  if (rem > 0) total += BigInt(rem) * subsidy(hv * HALVING);
  return total;
}
const LAST = 33 * HALVING; // subsidy is 0 from here on
export const MAX_SUPPLY = supplyAt(LAST); // 2,099,999,997,690,000 sats

// height ↔ date, using real halving dates, then 10 minutes per block
const ANCHORS = [[0, Date.UTC(2009, 0, 3)], [210000, Date.UTC(2012, 10, 28)], [420000, Date.UTC(2016, 6, 9)], [630000, Date.UTC(2020, 4, 11)], [840000, Date.UTC(2024, 3, 20)]];
function dateOf(height) {
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [h0, t0] = ANCHORS[i], [h1, t1] = ANCHORS[i + 1];
    if (height <= h1) return new Date(t0 + ((height - h0) / (h1 - h0)) * (t1 - t0));
  }
  const [h0, t0] = ANCHORS[ANCHORS.length - 1];
  return new Date(t0 + (height - h0) * 600000);
}
const heightNow = () => { const [h0, t0] = ANCHORS[ANCHORS.length - 1]; return Math.round(h0 + (Date.now() - t0) / 600000); };
const btc = (sats, d = 8) => (Number(sats) / 1e8).toLocaleString('en-US', { maximumFractionDigits: d });

export default function supplyChart(el) {
  const { body, setFoot } = frame(el, { title: 'Bitcoin’s supply schedule', sub: 'Drag across the chart or use the slider', icon: 'coins', tag: 'Exact' });
  const W = 640, H = 270, L = 46, R = 16, T = 16, B = 30;
  const XMAX = 7000000; // ~year 2140
  const x = (hgt) => L + Math.sqrt(Math.max(0, hgt) / XMAX) * (W - L - R); // sqrt scale: early eras get more room
  const y = (sats) => T + (1 - Number(sats) / 2.1e15) * (H - T - B);
  const ySub = (sats) => T + (1 - Number(sats) / (50 * 1e8)) * (H - T - B);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sc-svg' });
  const defs = s('defs', {}, s('linearGradient', { id: 'sc-grad', x1: 0, x2: 0, y1: 0, y2: 1 },
    s('stop', { offset: '0%', 'stop-color': 'var(--chapter)', 'stop-opacity': 0.35 }), s('stop', { offset: '100%', 'stop-color': 'var(--chapter)', 'stop-opacity': 0 })));
  const kids = [defs];
  for (let m = 0; m <= 21; m += 7) kids.push(s('line', { class: 'grid', x1: L, x2: W - R, y1: y(m * 1e14), y2: y(m * 1e14) }), s('text', { x: L - 8, y: y(m * 1e14) + 4, 'text-anchor': 'end' }, `${m}M`));
  for (const yr of [2009, 2024, 2040, 2060, 2100, 2140]) {
    // find height for year (approx inverse)
    let lo = 0, hi = XMAX; while (hi - lo > 100) { const mid = (lo + hi) >> 1; if (dateOf(mid).getUTCFullYear() < yr) lo = mid; else hi = mid; }
    kids.push(s('text', { x: x(lo), y: H - 10, 'text-anchor': 'middle' }, yr));
  }
  // subsidy bars per era (right scale)
  for (let e = 0; e < 8; e++) kids.push(s('rect', { class: 'sub', x: x(e * HALVING), y: ySub(subsidy(e * HALVING)), width: Math.max(1, x((e + 1) * HALVING) - x(e * HALVING) - 1), height: H - B - ySub(subsidy(e * HALVING)) }));
  kids.push(s('line', { class: 'cap', x1: L, x2: W - R, y1: y(MAX_SUPPLY), y2: y(MAX_SUPPLY) }), s('text', { x: W - R, y: y(MAX_SUPPLY) - 6, 'text-anchor': 'end', style: 'fill:var(--bad)' }, '21M cap'));
  const pts = [];
  for (let hgt = 0; hgt <= XMAX; hgt += hgt < 1500000 ? 10000 : 50000) pts.push(`${x(hgt).toFixed(1)},${y(supplyAt(hgt)).toFixed(1)}`);
  kids.push(s('path', { class: 'area', d: `M${x(0)},${H - B} L${pts.join(' L')} L${x(XMAX)},${H - B} Z` }));
  const curve = s('polyline', { class: 'curve', points: pts.join(' ') });
  kids.push(curve);
  const hn = heightNow();
  kids.push(s('g', { class: 'now' }, s('line', { x1: x(hn), x2: x(hn), y1: T, y2: H - B }), s('text', { x: x(hn) + 5, y: T + 10 }, 'today')));
  const mkLine = s('line', { y1: T, y2: H - B }), mkDot = s('circle', { r: 6 });
  kids.push(s('g', { class: 'mk' }, mkLine, mkDot));
  svg.replaceChildren(...kids);

  const range = h('input.range', { type: 'range', min: 0, max: LAST, step: 1000, value: hn, 'aria-label': 'Block height' });
  const read = (k) => { const v = h('div.v'), sub = h('div.s'); return { v, sub, node: h('div', h('div.k', k), v, sub) }; };
  const rH = read('Block height'), rS = read('Subsidy per block'), rM = read('Mined so far'), rL = read('Left to mine');
  body.append(svg, h('div', { style: { fontSize: '12.5px', color: 'var(--muted)' } }, 'Orange: total supply. Purple bars: subsidy per block (halves each era). Time axis is stretched at the start.'),
    h('div', { style: { marginTop: '10px' } }, range), h('div.sc-read', rH.node, rS.node, rM.node, rL.node));

  let shown = hn;
  const paint = (hgt) => {
    hgt = Math.max(0, Math.min(LAST, Math.round(hgt)));
    shown = hgt;
    const sup = supplyAt(hgt);
    mkLine.setAttribute('x1', x(hgt)); mkLine.setAttribute('x2', x(hgt));
    mkDot.setAttribute('cx', x(hgt)); mkDot.setAttribute('cy', y(sup));
    const era = Math.floor(hgt / HALVING);
    rH.v.textContent = hgt.toLocaleString('en-US');
    rH.sub.textContent = `≈ ${dateOf(hgt).toLocaleDateString('en-US', { year: 'numeric', month: 'short' })}${hgt <= hn ? '' : ' (estimate)'}`;
    rS.v.textContent = `${btc(subsidy(hgt))} BTC`;
    rS.sub.textContent = `era ${era + 1} · ${subsidy(hgt).toLocaleString('en-US')} sats`;
    rM.v.textContent = `${btc(sup, 2)} BTC`;
    rM.sub.textContent = `${((Number(sup) / Number(MAX_SUPPLY)) * 100).toFixed(3)}% of the final supply`;
    rL.v.textContent = `${btc(MAX_SUPPLY - sup, 4)} BTC`;
    rL.sub.textContent = `next halving at ${((era + 1) * HALVING).toLocaleString('en-US')}`;
  };
  range.addEventListener('input', () => paint(Number(range.value)));
  const fromPointer = (e) => {
    const r = svg.getBoundingClientRect();
    const fr = Math.max(0, ((e.clientX - r.left) / r.width * W - L) / (W - L - R));
    const hx = fr * fr * XMAX;
    range.value = hx; paint(hx);
  };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); fromPointer(e); });
  svg.addEventListener('pointermove', (e) => { if (e.buttons) fromPointer(e); });

  // animate the curve drawing in, and the marker gliding to "today"
  let raf = 0;
  const glide = (to) => {
    cancelAnimationFrame(raf);
    const from = shown, t0 = performance.now(), dur = reducedMotion() ? 1 : 1400;
    const tick = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); const v = from + (to - from) * e; range.value = v; paint(v); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  };
  const len = curve.getTotalLength ? 2000 : 0;
  curve.style.strokeDasharray = len; curve.style.strokeDashoffset = len;
  paint(0);
  onVisible(el, () => {
    curve.style.transition = reducedMotion() ? 'none' : 'stroke-dashoffset 1.6s var(--ease)';
    curve.style.strokeDashoffset = 0;
    glide(hn);
  });
  setFoot(
    btn('Genesis', () => glide(0), { cls: 'btn-sm' }), btn('Today', () => glide(hn), { cls: 'btn-sm' }), btn('Last satoshi', () => glide(LAST - 1), { cls: 'btn-sm' }),
    h('span.grow'), h('span', `Exact final supply: ${btc(MAX_SUPPLY)} BTC`));
  return () => cancelAnimationFrame(raf);
}
