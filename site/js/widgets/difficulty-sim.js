// Difficulty adjustment simulator: change the hashrate, watch block times drift,
// then the retarget every 2016 blocks pulls them back to 10 minutes.
import { h, s, frame, css, btn, seg, onVisible, reducedMotion } from '../ui/dom.js';

css('difficulty-sim', `
.ds-stats { display: grid; grid-template-columns: repeat(4, 1fr); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.ds-stat { padding: 8px 12px; border-left: 1px solid var(--border); min-width: 0; }
.ds-stat:first-child { border-left: 0; padding-left: 0; }
@media (max-width: 680px) { .ds-stats { grid-template-columns: 1fr 1fr; } .ds-stat:nth-child(odd) { border-left: 0; padding-left: 0; } .ds-stat:nth-child(n+3) { border-top: 1px solid var(--border); } }
.ds-stat .k { font-size: 12.5px; font-weight: 500; color: var(--muted); }
.ds-stat .v { font: 600 1.25rem/1.3 var(--sans); color: var(--text); font-variant-numeric: tabular-nums; transition: color .2s var(--ease); }
.ds-stat .v.hot { color: var(--bad); } .ds-stat .v.cold { color: var(--info); } .ds-stat .v.ok { color: var(--good); }
.ds-ctrl { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: center; margin: 16px 0 8px; }
.ds-ctrl .v { font: 600 14px var(--mono); min-width: 64px; text-align: right; }
.ds-epoch { margin: 6px 0 14px; }
.ds-epoch .bar { height: 10px; border-radius: 2px; background: var(--surface-3); overflow: hidden; position: relative; }
.ds-epoch .bar i { position: absolute; inset: 0 auto 0 0; background: var(--accent-fill); }
.ds-epoch .bar b { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--text); opacity: .7; }
.ds-epoch .cap { display: flex; justify-content: space-between; font-size: 12.5px; color: var(--muted); margin-top: 5px; font-variant-numeric: tabular-nums; }
.ds-svg { width: 100%; height: auto; }
.ds-svg .grid { stroke: var(--border); stroke-width: 1; }
.ds-svg .tline { stroke: var(--good); stroke-width: 1.5; stroke-dasharray: 5 4; }
.ds-svg .bt { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
.ds-svg .dot { fill: var(--accent-fill); }
.ds-svg .dbar { fill: color-mix(in srgb, var(--violet) 35%, transparent); transition: height .25s var(--ease), y .25s var(--ease); }
.ds-svg text { font: 11px var(--sans); fill: var(--muted); }
.ds-svg .lbl { font-weight: 600; }
.ds-flash { animation: flash .6s var(--ease); }
.ds-legend { display: flex; gap: 16px; font-size: 12.5px; color: var(--muted); margin-top: 4px; flex-wrap: wrap; }
.ds-legend i { display: inline-block; width: 12px; height: 4px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
`);

const EPOCH = 2016, TARGET_SEC = 600, EPOCH_SEC = EPOCH * TARGET_SEC, MAXE = 10;

export default function difficultySim(el) {
  const { body, setFoot } = frame(el, { title: 'Difficulty adjustment', sub: 'Change the hashrate and press Play', tag: 'Simulation' });
  let hashrate = 100, difficulty = 100, playing = false, alive = true, speed = 1;
  let mined = 0, elapsed = 0, epochNo = 1;
  const history = []; // { avg, diff }

  const stat = (k) => { const v = h('div.v'); return { v, node: h('div.ds-stat', h('div.k', k), v) }; };
  const sH = stat('Hashrate'), sD = stat('Difficulty'), sT = stat('Avg block time'), sE = stat('Epoch');
  const range = h('input.range', { type: 'range', min: 25, max: 400, step: 5, value: 100, 'aria-label': 'Hashrate' });
  const rv = h('span.v');
  range.addEventListener('input', () => { hashrate = Number(range.value); paintStats(); });
  const barFill = h('i'), barMark = h('b'), capL = h('span'), capR = h('span');
  const svg = s('svg', { viewBox: '0 0 600 220', class: 'ds-svg' });
  body.append(
    h('div.ds-stats', sH.node, sD.node, sT.node, sE.node),
    h('div.ds-ctrl', h('span.label', 'Hashrate'), range, rv),
    h('div.ds-epoch', h('div.bar', barFill, barMark), h('div.cap', capL, capR)),
    svg,
    h('div.ds-legend', h('span', h('i', { style: { background: 'var(--accent)' } }), 'average block time per epoch'),
      h('span', h('i', { style: { background: 'var(--good)' } }), '10-minute goal'),
      h('span', h('i', { style: { background: 'color-mix(in srgb, var(--violet) 55%, transparent)' } }), 'difficulty')));

  const expectedBlock = () => (TARGET_SEC * difficulty) / hashrate; // seconds
  const paintStats = () => {
    rv.textContent = `${hashrate}%`;
    sH.v.textContent = `${hashrate} EH/s`;
    sD.v.textContent = difficulty.toFixed(1);
    const avg = mined ? elapsed / mined / 60 : expectedBlock() / 60;
    sT.v.textContent = `${avg.toFixed(1)} min`;
    sT.v.className = 'v ' + (avg < 9 ? 'hot' : avg > 11 ? 'cold' : 'ok');
    sE.v.textContent = `#${epochNo}`;
    barFill.style.width = (mined / EPOCH) * 100 + '%';
    const daysNow = elapsed / 86400;
    barMark.style.left = Math.min(100, (elapsed / EPOCH_SEC) * 100) + '%';
    capL.textContent = `Block ${mined.toLocaleString('en-US')} / 2,016`;
    capR.textContent = `${daysNow.toFixed(1)} days elapsed (goal: 14)`;
  };

  const drawChart = () => {
    const W = 600, H = 220, L = 44, R = 14, T = 14, B = 30;
    const maxT = Math.max(20, ...history.map((x) => x.avg)) * 1.1;
    const maxD = Math.max(...history.map((x) => x.diff), difficulty) * 1.15;
    const x = (i) => L + ((i + 0.5) / MAXE) * (W - L - R);
    const y = (v) => T + (1 - v / maxT) * (H - T - B);
    const kids = [];
    for (let m = 0; m <= maxT; m += maxT > 40 ? 10 : 5) kids.push(s('line', { class: 'grid', x1: L, x2: W - R, y1: y(m), y2: y(m) }), s('text', { x: L - 8, y: y(m) + 4, 'text-anchor': 'end' }, `${m}m`));
    const bw = ((W - L - R) / MAXE) * 0.5;
    history.forEach((p, i) => {
      const hgt = (p.diff / maxD) * (H - T - B);
      kids.push(s('rect', { class: 'dbar', x: x(i) - bw / 2, y: H - B - hgt, width: bw, height: hgt, rx: 1 }));
      kids.push(s('text', { x: x(i), y: H - 10, 'text-anchor': 'middle' }, `#${p.epoch}`));
    });
    kids.push(s('line', { class: 'tline', x1: L, x2: W - R, y1: y(10), y2: y(10) }));
    if (history.length) {
      kids.push(s('polyline', { class: 'bt', points: history.map((p, i) => `${x(i)},${y(p.avg)}`).join(' ') }));
      history.forEach((p, i) => kids.push(s('circle', { class: 'dot', cx: x(i), cy: y(p.avg), r: 4 })));
    } else kids.push(s('text', { x: W / 2, y: T + 24, 'text-anchor': 'middle', class: 'lbl' }, 'Each finished epoch appears here'));
    svg.replaceChildren(...kids);
  };

  const retarget = () => {
    const avg = elapsed / mined / 60;
    let ratio = elapsed / EPOCH_SEC;
    const clamped = Math.min(4, Math.max(0.25, ratio));
    const old = difficulty;
    difficulty = difficulty / clamped;
    history.push({ epoch: epochNo, avg, diff: old });
    if (history.length > MAXE) history.shift();
    const pct = ((difficulty / old - 1) * 100);
    setFoot(h('span', { html: `Epoch #${epochNo} took <b>${(elapsed / 86400).toFixed(1)} days</b>. Retarget: difficulty ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%${clamped !== ratio ? ' (clamped to the 4× limit)' : ''} → <b>${difficulty.toFixed(1)}</b>` }));
    sD.v.classList.remove('ds-flash'); void sD.v.offsetWidth; sD.v.classList.add('ds-flash');
    epochNo++; mined = 0; elapsed = 0;
    drawChart();
  };

  let last = 0;
  const loop = (t) => {
    if (!alive) return;
    if (playing) {
      const dt = Math.min(50, t - (last || t));
      // a full epoch takes ~3.5 s at 1×
      let n = Math.max(1, Math.round((EPOCH / 3500) * dt * speed));
      if (reducedMotion()) n = EPOCH;
      for (let i = 0; i < n && mined < EPOCH; i++) {
        elapsed += -Math.log(1 - Math.random()) * expectedBlock(); // exponential block times
        mined++;
      }
      if (mined >= EPOCH) retarget();
      paintStats();
    }
    last = t;
    requestAnimationFrame(loop);
  };

  const playB = btn('Play', () => { playing = !playing; paintPlay(); }, { cls: 'btn-primary' });
  const paintPlay = () => playB.replaceChildren(...btn(playing ? 'Pause' : 'Play', null).childNodes);
  const joinB = btn('Big miner joins (×2)', () => { hashrate = Math.min(400, hashrate * 2); range.value = hashrate; paintStats(); }, { cls: 'btn-sm' });
  const leaveB = btn('Miners leave (÷2)', () => { hashrate = Math.max(25, Math.round(hashrate / 2)); range.value = hashrate; paintStats(); }, { cls: 'btn-sm' });
  const resetB = btn('Reset', () => { hashrate = 100; difficulty = 100; mined = 0; elapsed = 0; epochNo = 1; history.length = 0; range.value = 100; playing = false; paintPlay(); paintStats(); drawChart(); setFoot(h('span', 'Reset. Expected block time = 10 min × difficulty ÷ hashrate.')); }, { cls: 'btn-sm btn-ghost' });
  const speedSeg = seg([[1, '1×'], [4, '4×']], 1, (v) => { speed = Number(v); });
  body.append(h('div.row', { style: { marginTop: '14px' } }, playB, joinB, leaveB, h('span.grow'), speedSeg, resetB));
  setFoot(h('span', 'Expected block time = 10 min × difficulty ÷ hashrate. Difficulty updates only at the end of each epoch.'));
  paintStats(); drawChart();
  const stopVis = onVisible(el, (vis) => { if (!vis && playing) { playing = false; paintPlay(); } }, { once: false, threshold: 0 });
  requestAnimationFrame(loop);
  return () => { alive = false; stopVis(); };
}
