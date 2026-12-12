// Fork & reorg: two blocks at the same height split the network; the next block
// decides. The losing block goes stale and its transactions return to the mempool.
import { h, s, frame, css, btn, seg, sleep, reducedMotion } from '../ui/dom.js';

css('fork-sim', `
.fk-svg { width: 100%; height: auto; }
.fk-svg text { font: 600 11.5px var(--font); fill: var(--text); text-anchor: middle; dominant-baseline: middle; pointer-events: none; }
.fk-svg text.sm { font: 500 10px var(--font); fill: var(--muted); }
.fk-blk rect { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.5; transition: fill .4s, stroke .4s, opacity .5s; }
.fk-blk { transition: opacity .5s, transform .6s var(--spring); transform-box: fill-box; transform-origin: center; }
.fk-blk.hidden { opacity: 0; transform: scale(.6); }
.fk-blk.a rect { stroke: var(--accent); fill: var(--accent-soft); }
.fk-blk.b rect { stroke: var(--info); fill: var(--info-soft); }
.fk-blk.stale { opacity: .45; }
.fk-blk.stale rect { stroke: var(--bad); stroke-dasharray: 5 4; fill: transparent; }
.fk-blk.win rect { stroke-width: 3; }
.fk-link { stroke: var(--border-2); stroke-width: 2; fill: none; transition: opacity .5s, stroke .4s; }
.fk-link.hidden { opacity: 0; }
.fk-edge { stroke: var(--border); stroke-width: 1.2; }
.fk-node circle { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 2; transition: fill .35s, stroke .35s; }
.fk-node.a circle { fill: color-mix(in srgb, var(--accent) 35%, var(--surface-2)); stroke: var(--accent); }
.fk-node.b circle { fill: color-mix(in srgb, var(--info) 35%, var(--surface-2)); stroke: var(--info); }
.fk-node.flip circle { animation: fk-flip .6s var(--spring); }
@keyframes fk-flip { 50% { r: 15; } }
.fk-miner { font-size: 16px; }
.fk-msg { min-height: 48px; padding: 10px 14px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); font-size: 14px; color: var(--text-2); }
.fk-msg b { color: var(--text); }
.fk-pool { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; min-height: 32px; }
.fk-pool .chip { animation: pop .45s var(--spring) both; }
.fk-steps { display: flex; gap: 5px; }
.fk-steps i { width: 22px; height: 5px; border-radius: 4px; background: var(--surface-3); transition: background .3s; }
.fk-steps i.on { background: var(--chapter); }
`);

const W = 620, H = 360;
const TXS_A = ['tx1', 'tx2', 'tx3'], TXS_B = ['tx1', 'tx2', 'tx4'];

export default function forkSim(el) {
  const { body, setFoot } = frame(el, { title: 'A chain split and a reorg', sub: 'Step through what every node sees', icon: 'chain', tag: 'Simulation' });
  let alive = true, step = 0, busy = false, winnerMode = 'random', winner = 'b';
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fk-svg' });
  const msg = h('div.fk-msg');
  const pool = h('div.fk-pool');
  const stepsBar = h('div.fk-steps', [0, 1, 2, 3].map(() => h('i')));
  body.append(svg, h('div.stack', { style: { marginTop: '12px' } }, msg,
    h('div.row', h('span.label', 'Mempool (unconfirmed)'), pool)));

  // ---- chain area ----
  const blk = (x, y, label, sub, cls = '') => {
    const g = s('g', { class: `fk-blk ${cls}` }, s('rect', { x: x - 38, y: y - 20, width: 76, height: 40, rx: 9 }), s('text', { x, y: y - 5 }, label), s('text', { class: 'sm', x, y: y + 10 }, sub));
    g.cx = x; g.cy = y;
    return g;
  };
  const link = (a, b) => s('path', { class: 'fk-link', d: `M${a.cx + 38},${a.cy} C${a.cx + 60},${a.cy} ${b.cx - 60},${b.cy} ${b.cx - 38},${b.cy}` });
  const b99 = blk(70, 75, '#99', 'shared'), b100 = blk(180, 75, '#100', 'shared');
  const a101 = blk(310, 35, '#101 A', TXS_A.join(' '), 'a hidden'), bb101 = blk(310, 115, '#101 B', TXS_B.join(' '), 'b hidden');
  const n102a = blk(440, 35, '#102', 'on A', 'a hidden'), n102b = blk(440, 115, '#102', 'on B', 'b hidden');
  const lA = link(b100, a101), lB = link(b100, bb101), l2a = link(a101, n102a), l2b = link(bb101, n102b);
  [lA, lB, l2a, l2b].forEach((l) => l.classList.add('hidden'));
  const tip = s('text', { class: 'sm', x: 560, y: 75 }, '');
  svg.append(s('text', { class: 'sm', x: 20, y: 10, 'text-anchor': 'start', style: 'text-anchor:start' }, 'CHAIN (as seen by most nodes)'),
    link(b99, b100), lA, lB, l2a, l2b, b99, b100, a101, bb101, n102a, n102b, tip);

  // ---- network area ----
  const N = 12, cx = W / 2, cy = 265, rx = 250, ry = 72;
  const nodes = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    return { i, x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), peers: [] };
  });
  const edges = [];
  nodes.forEach((n, i) => edges.push([i, (i + 1) % N]));
  [[0, 6], [2, 8], [3, 9], [1, 4], [7, 10]].forEach((e) => edges.push(e));
  for (const [a, b] of edges) { nodes[a].peers.push(b); nodes[b].peers.push(a); }
  const gNet = s('g');
  for (const [a, b] of edges) gNet.append(s('line', { class: 'fk-edge', x1: nodes[a].x, y1: nodes[a].y, x2: nodes[b].x, y2: nodes[b].y }));
  for (const n of nodes) { n.g = s('g', { class: 'fk-node' }, s('circle', { cx: n.x, cy: n.y, r: 11 })); gNet.append(n.g); }
  const MA = 6, MB = 0; // miner A on the left (index 6), miner B on the right (index 0)
  gNet.append(s('text', { class: 'fk-miner', x: nodes[MA].x - 30, y: nodes[MA].y }, '⛏'), s('text', { class: 'sm', x: nodes[MA].x - 30, y: nodes[MA].y + 16 }, 'Miner A'),
    s('text', { class: 'fk-miner', x: nodes[MB].x + 30, y: nodes[MB].y }, '⛏'), s('text', { class: 'sm', x: nodes[MB].x + 30, y: nodes[MB].y + 16 }, 'Miner B'));
  svg.append(s('text', { class: 'sm', x: 20, y: 172, style: 'text-anchor:start' }, 'NETWORK (colour = which block #101 a node follows)'), gNet);

  const dist = (src) => {
    const d = Array(N).fill(Infinity); d[src] = 0;
    const q = [src];
    while (q.length) { const u = q.shift(); for (const v of nodes[u].peers) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }
    return d;
  };
  const dA = dist(MA), dB = dist(MB);
  const setNode = (n, c, flip) => { n.g.classList.remove('a', 'b'); if (c) n.g.classList.add(c); if (flip) { n.g.classList.remove('flip'); void n.g.offsetWidth; n.g.classList.add('flip'); } };
  const wait = (ms) => (reducedMotion() ? Promise.resolve() : sleep(ms));
  const show = (...gs) => gs.forEach((g) => g.classList.remove('hidden'));

  const paintPool = (txs) => pool.replaceChildren(...(txs.length ? txs.map((t) => h('span.chip', t)) : [h('span', { style: { color: 'var(--muted)', fontSize: '13px' } }, 'empty')]));

  const reset = () => {
    step = 0;
    [a101, bb101, n102a, n102b, lA, lB, l2a, l2b].forEach((g) => { g.classList.add('hidden'); g.classList.remove('stale', 'win'); });
    nodes.forEach((n) => setNode(n, null));
    tip.textContent = '';
    paintPool(['tx1', 'tx2', 'tx3', 'tx4']);
    msg.innerHTML = 'All nodes agree on block <b>#100</b>. Four transactions wait in the mempool. Press <b>Next step</b>.';
    paintSteps();
  };
  const paintSteps = () => [...stepsBar.children].forEach((d, i) => d.classList.toggle('on', i < step));

  const steps = [
    async () => {
      msg.innerHTML = '<b>Miner A</b> and <b>Miner B</b> each find a valid block #101 within seconds of each other. Both broadcast.';
      show(a101, bb101, lA, lB);
      const maxD = Math.max(...dA, ...dB);
      for (let d = 0; d <= maxD; d++) {
        if (!alive) return;
        nodes.forEach((n) => {
          if (Math.min(dA[n.i], dB[n.i]) === d) setNode(n, dA[n.i] < dB[n.i] ? 'a' : dB[n.i] < dA[n.i] ? 'b' : (n.i % 2 ? 'a' : 'b'), true);
        });
        await wait(330);
      }
      paintPool(['A side waits for: tx4', 'B side waits for: tx3']);
      msg.innerHTML = 'The network is <b>split</b>. Each node keeps the first block it heard about. Both chains have the same amount of work, so both sides are valid for now.';
    },
    async () => {
      winner = winnerMode === 'random' ? (Math.random() < 0.5 ? 'a' : 'b') : winnerMode;
      const side = winner === 'a' ? 'A' : 'B';
      const nb = winner === 'a' ? n102a : n102b, ln = winner === 'a' ? l2a : l2b;
      show(nb, ln);
      msg.innerHTML = `A miner following <b>side ${side}</b> finds block <b>#102</b> on top of #101 ${side}. That chain now has more work.`;
      const src = winner === 'a' ? MA : MB;
      const d = dist(src);
      for (let k = 0; k <= Math.max(...d); k++) {
        if (!alive) return;
        nodes.forEach((n) => { if (d[n.i] === k) { const was = n.g.classList.contains(winner); setNode(n, winner, !was); } });
        await wait(330);
      }
    },
    async () => {
      const loser = winner === 'a' ? bb101 : a101;
      const win = winner === 'a' ? a101 : bb101;
      loser.classList.add('stale'); win.classList.add('win'); (winner === 'a' ? n102a : n102b).classList.add('win');
      const lostTx = winner === 'a' ? 'tx4' : 'tx3';
      tip.textContent = '';
      msg.innerHTML = `<b>Reorg.</b> Nodes on the losing side undo block #101 ${winner === 'a' ? 'B' : 'A'}: it becomes a <b>stale block</b>. Its miner gets no reward. <b>${lostTx}</b> was only in the stale block, so it returns to the mempool.`;
      await wait(250);
      paintPool([lostTx]);
    },
    async () => {
      msg.innerHTML = 'Everyone again agrees on one chain. <b>Lesson:</b> a block with 1 confirmation can still disappear. Each extra block on top makes a reorg much less likely.';
    },
  ];

  const nextB = btn('Next step', async () => {
    if (busy) return;
    if (step >= steps.length) { reset(); return; }
    busy = true; nextB.disabled = true;
    await steps[step]();
    step++; paintSteps(); busy = false; nextB.disabled = false;
    nextB.replaceChildren(...btn(step >= steps.length ? 'Start again' : 'Next step', null, { icon: step >= steps.length ? 'reset' : 'step' }).childNodes);
  }, { cls: 'btn-primary', icon: 'step' });
  const winSeg = seg([['random', 'Random'], ['a', 'A wins'], ['b', 'B wins']], 'random', (v) => { winnerMode = v; });
  setFoot(nextB, stepsBar, h('span.grow'), h('span.label', '#102 found by'), winSeg);
  reset();
  return () => { alive = false; };
}
