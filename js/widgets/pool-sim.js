// One year of mining income with the same hashrate, alone and in a pool.
// Same average, very different luck. 144 blocks a day, 3.125 BTC each, fees left out.
import { h, s, frame, btn, css, seg, legend, fmt } from '../ui/dom.js?v=55669ac1';

css('pool-sim', `
.ps { display: grid; gap: 14px; }
.ps-top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 14px; color: var(--text-2); }
.ps-svg { display: block; width: 100%; height: auto; touch-action: pan-y; }
.ps-svg text { font: 14px var(--sans); fill: var(--muted); }
.ps-svg .grid { stroke: var(--border); stroke-width: 1; }
.ps-svg .solo, .ps-svg .pool { fill: none; stroke-width: 2; stroke-linejoin: round; }
.ps-svg .solo { stroke: var(--c2); } .ps-svg .pool { stroke: var(--c1); }
.ps-svg .cross { stroke: var(--text-2); stroke-width: 1; }
.ps-read { min-height: 1.5em; font-size: 14px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.ps-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 520px) { .ps-cards { grid-template-columns: 1fr; } }
.ps-card { padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--bg-2); font-size: 14px; color: var(--text-2); }
.ps-card h4 { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; font-size: 14px; color: var(--text); }
.ps-card h4 i { width: 14px; height: 3px; border-radius: 2px; }
.ps-card b { display: block; font: 700 1.25rem var(--mono); color: var(--text); }
.ps-card div + div { margin-top: 4px; }
`);

const DAYS = 365, PER_DAY = 144, REWARD = 3.125, POOL = 0.2, FEE = 0.02;
const SHARES = [['0.000000205', 'One machine'], ['0.0001', '0.01%'], ['0.001', '0.1%'], ['0.01', '1%']];
const H = 200, L = 58, R = 10, T = 10, B = 26;
const btc = (x) => (x === 0 ? '0' : x < 1 ? x.toFixed(4) : x < 100 ? x.toFixed(2) : fmt(Math.round(x)));

export default function poolSim(el) {
  const { body, setFoot } = frame(el, { title: 'Alone or in a pool', sub: 'One year of mining with the same machines.' });
  let share = 0.0001, solo, pool, stats, W = 480;

  const svg = s('svg', { class: 'ps-svg', role: 'img' });
  const read = h('div.ps-read'), cards = h('div.ps-cards');
  const pick = seg(SHARES, '0.0001', (v) => { share = Number(v); roll(); });
  body.append(h('div.ps',
    h('div.ps-top', 'Your share of all hashrate', pick, btn('Run another year', () => roll(), { cls: 'btn-primary' })),
    h('div', svg, legend([['line', 'var(--c2)', 'Alone'], ['line', 'var(--c1)', 'In a pool']])),
    read, cards));
  setFoot(h('span', `The pool has ${POOL * 100}% of all hashrate, keeps a ${FEE * 100}% fee and pays out when it finds a block. Transaction fees are left out. “One machine” is 200 TH/s out of about 975 EH/s (late 2026).`));

  function roll() {
    solo = [0]; pool = [0];
    let a = 0, p = 0, found = 0, gap = 0, longest = 0, dry = 0;
    for (let d = 0; d < DAYS; d++) {
      let mine = 0, theirs = 0;
      for (let b = 0; b < PER_DAY; b++) {
        const r = Math.random();
        if (r < share) mine++;
        if (r < POOL) theirs++; // your machines are part of the pool's 20%
      }
      if (mine) { found += mine; gap = 0; } else { gap++; longest = Math.max(longest, gap); }
      if (!theirs) dry++;
      a += mine * REWARD;
      p += theirs * REWARD * (share / POOL) * (1 - FEE);
      solo.push(a); pool.push(p);
    }
    stats = { found, longest, dry };
    draw();
  }

  function draw() {
    // one unit = one pixel, so labels stay 14px on a phone
    W = Math.max(280, Math.min(680, Math.round(svg.parentElement.clientWidth) || 480));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const expected = share * DAYS * PER_DAY * REWARD;
    const max = Math.max(solo[DAYS], pool[DAYS], expected) * 1.1;
    const x = (d) => L + (d / DAYS) * (W - L - R), y = (v) => H - B - (v / max) * (H - T - B);
    const step = solo.map((v, d) => (d ? `H${x(d).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(0)} ${y(0)}`)).join('');
    const line = pool.map((v, d) => `${d ? 'L' : 'M'}${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    const cross = s('line', { class: 'cross', y1: T, y2: H - B, visibility: 'hidden' });
    svg.setAttribute('aria-label', `Income over one year. Alone: ${btc(solo[DAYS])} BTC from ${stats.found} blocks. In a pool: ${btc(pool[DAYS])} BTC.`);
    svg.replaceChildren(
      ...[0, 0.5, 1].map((f) => s('g', {},
        s('line', { class: 'grid', x1: L, x2: W - R, y1: y(max * f / 1.1), y2: y(max * f / 1.1) }),
        s('text', { x: L - 6, y: y(max * f / 1.1) + 5, 'text-anchor': 'end', text: btc(max * f / 1.1) }))),
      ...[[0, 'Day 0', 'start'], [182, '182', 'middle'], [365, '365', 'end']].map(([d, t, a]) => s('text', { x: x(d), y: H - 6, 'text-anchor': a, text: t })),
      s('path', { class: 'pool', d: line }), s('path', { class: 'solo', d: step }), cross);
    const show = (d) => { read.textContent = `Day ${d}: alone ${btc(solo[d])} BTC · in a pool ${btc(pool[d])} BTC`; };
    svg.onpointermove = svg.onpointerdown = (e) => {
      const r = svg.getBoundingClientRect();
      const d = Math.round(Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width * W - L) / (W - L - R))) * DAYS);
      cross.setAttribute('x1', x(d)); cross.setAttribute('x2', x(d)); cross.setAttribute('visibility', 'visible');
      show(d);
    };
    svg.onpointerleave = () => { cross.setAttribute('visibility', 'hidden'); show(DAYS); };
    show(DAYS);
    const wait = 1 / share / PER_DAY;
    cards.replaceChildren(
      h('div.ps-card', h('h4', h('i', { style: { background: 'var(--c2)' } }), 'Alone'),
        h('b', `${btc(solo[DAYS])} BTC`),
        h('div', `${fmt(stats.found)} block${stats.found === 1 ? '' : 's'} found. Longest stretch with no income: ${fmt(stats.longest)} days.`),
        h('div', `Average wait for a block: ${wait >= 730 ? `${fmt(Math.round(wait / 365))} years` : wait < 2 ? `${Math.round(wait * 24)} hours` : `${fmt(Math.round(wait))} days`}.`)),
      h('div.ps-card', h('h4', h('i', { style: { background: 'var(--c1)' } }), 'In a pool'),
        h('b', `${btc(pool[DAYS])} BTC`),
        h('div', `Paid on ${fmt(DAYS - stats.dry)} of ${DAYS} days.`),
        h('div', `Average for this hashrate: ${btc(expected)} BTC a year before the fee.`)));
  }

  roll();
}
