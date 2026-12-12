// The network: transactions gossip into every node's mempool, miners publish
// blocks, and when two blocks appear at once nodes split until one side gets
// longer (more work). Then everyone switches: a reorg.
import { h, s, frame, btn, seg, css, onVisible, reducedMotion } from '../ui/dom.js';

css('network-sim', `
.ns-svg { width: 100%; height: auto; display: block; }
.ns-edge { stroke: var(--border-2); stroke-width: 1.5; }
.ns-node .body { fill: var(--surface-2); stroke-width: 3; transition: stroke .4s, fill .3s; }
.ns-node.flash .body { fill: color-mix(in srgb, var(--accent) 25%, var(--surface-2)); }
.ns-node.reorg .body { fill: color-mix(in srgb, var(--violet) 30%, var(--surface-2)); }
.ns-node text { font: 600 11.5px var(--font); fill: var(--text); text-anchor: middle; pointer-events: none; }
.ns-node text.tip { font: 600 10px var(--mono); fill: var(--muted); }
.ns-node .mp { fill: var(--info); }
.ns-node text.mpt { font: 700 9.5px var(--mono); fill: var(--bg); }
.ns-node text.pick { font-size: 13px; }
.ns-tx { fill: var(--info); opacity: .9; }
.ns-blk { stroke: var(--bg); stroke-width: 1.5; filter: drop-shadow(0 0 5px var(--accent)); }
.ns-tag { font: 700 10px var(--font); fill: var(--violet); text-anchor: middle; }
.ns-chain { margin-top: 10px; border-top: 1px solid var(--border); padding-top: 10px; }
.ns-chain .lbl { font-size: 11px; font-weight: 650; color: var(--muted); text-transform: uppercase; letter-spacing: .07em; }
.ns-cb rect { stroke-width: 2; transition: opacity .4s; }
.ns-cb text { font: 700 10.5px var(--mono); fill: var(--text); text-anchor: middle; }
.ns-cb.stale rect { opacity: .35; stroke-dasharray: 4 3; }
.ns-cb.stale text { fill: var(--muted); }
.ns-cl { stroke: var(--border-2); stroke-width: 2; fill: none; }
.ns-log { font-size: 13.5px; color: var(--text-2); min-height: 1.5em; margin-top: 6px; }
.ns-log b { color: var(--text); }
`);

const COLORS = ['var(--accent)', 'var(--info)', 'var(--good)', 'var(--violet)', 'var(--pink)', 'var(--teal)', 'var(--amber)'];
const POS = [[90, 62], [250, 40], [420, 62], [505, 160], [405, 252], [230, 252], [70, 200], [262, 148]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [7, 0], [7, 2], [7, 4], [7, 5], [7, 6]];
const MINERS = [0, 3, 6];
const NAMES = ['Miner A', 'Node', 'Node', 'Miner B', 'Node', 'Node', 'Miner C', 'Node'];

export default function networkSim(el) {
  const { body, setFoot } = frame(el, { title: 'The network at work', sub: 'Blue dots = transactions · squares = blocks · ring colour = the node’s chain tip', icon: 'network', tag: 'Simulation' });
  const W = 580, H = 295;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ns-svg' });
  const gE = s('g'), gP = s('g'), gN = s('g');
  svg.append(gE, gN, gP);
  const chainSvg = s('svg', { viewBox: `0 0 ${W} 96`, class: 'ns-svg' });
  const log = h('div.ns-log', 'Press play. Transactions spread first, then a miner finds a block.');
  body.append(svg, h('div.ns-chain', h('div.lbl', 'Blocks seen by the network (bright = most-work chain)'), chainSvg), log);

  // ---- model ----
  let blocks, nodes, packets, now, nextTx, nextBlock, txId, blockId, playing = false, speed = 1, alive = true, raf = 0, last = 0;
  const peers = POS.map(() => []);
  for (const [a, b] of EDGES) { peers[a].push(b); peers[b].push(a); gE.append(s('line', { class: 'ns-edge', x1: POS[a][0], y1: POS[a][1], x2: POS[b][0], y2: POS[b][1] })); }

  const views = POS.map(([x, y], i) => {
    const miner = MINERS.includes(i);
    const ring = s('circle', { class: 'body', cx: x, cy: y, r: 22 });
    const tip = s('text', { class: 'tip', x, y: y + 37 }, '#0');
    const mpC = s('circle', { class: 'mp', cx: x + 17, cy: y - 16, r: 8 });
    const mpT = s('text', { class: 'mpt', x: x + 17, y: y - 12.5 }, '0');
    const g = s('g', { class: 'ns-node' }, ring,
      miner ? s('text', { class: 'pick', x, y: y + 1 }, '⛏') : s('text', { x, y: y + 4 }, '●'),
      s('text', { x, y: y - 28, style: 'font-size:10px;fill:var(--muted)' }, NAMES[i]), tip, mpC, mpT);
    if (!miner) g.querySelector('text:nth-of-type(1)').setAttribute('style', 'fill:var(--muted);font-size:10px');
    gN.append(g);
    return { g, ring, tip, mpT, mpC };
  });

  const reset = () => {
    gP.replaceChildren();
    blocks = new Map([[0, { id: 0, h: 0, parent: -1, color: COLORS[0], txs: [] }]]);
    nodes = POS.map(() => ({ tip: 0, mempool: new Set(), seenTx: new Set(), seenBlk: new Set([0]) }));
    packets = []; now = 0; nextTx = 600; nextBlock = 7000; txId = 0; blockId = 0;
    views.forEach((_, i) => paintNode(i));
    drawChain();
  };

  const paintNode = (i) => {
    const n = nodes[i], b = blocks.get(n.tip), v = views[i];
    v.ring.style.stroke = b.color;
    v.tip.textContent = `tip #${b.h}`;
    v.mpT.textContent = n.mempool.size;
    v.mpC.style.opacity = v.mpT.style.opacity = n.mempool.size ? 1 : 0.25;
  };
  const pulse = (i, cls) => { const g = views[i].g; g.classList.remove(cls); void g.getBoundingClientRect(); g.classList.add(cls); setTimeout(() => g.classList.remove(cls), 600); };
  const tag = (i, text) => {
    const [x, y] = POS[i];
    const t = s('text', { class: 'ns-tag', x, y: y - 42 }, text);
    gP.append(t);
    t.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 1600 });
    setTimeout(() => t.remove(), 1600);
  };

  const send = (from, kind, item, except = -1) => {
    for (const p of peers[from]) {
      if (p === except) continue;
      const elp = kind === 'tx'
        ? s('circle', { class: 'ns-tx', r: 3.5 })
        : s('rect', { class: 'ns-blk', width: 13, height: 13, rx: 3, fill: blocks.get(item).color });
      gP.append(elp);
      packets.push({ a: from, b: p, kind, item, t0: now, dur: kind === 'tx' ? 700 : 900, el: elp });
    }
  };

  const deliver = (pk) => {
    const n = nodes[pk.b];
    if (pk.kind === 'tx') {
      if (n.seenTx.has(pk.item)) return;
      n.seenTx.add(pk.item);
      if (!onChainOf(pk.b, pk.item)) n.mempool.add(pk.item);
      paintNode(pk.b);
      send(pk.b, 'tx', pk.item, pk.a);
    } else {
      if (n.seenBlk.has(pk.item)) return;
      n.seenBlk.add(pk.item);
      const blk = blocks.get(pk.item);
      blk.txs.forEach((t) => { n.mempool.delete(t); n.seenTx.add(t); });
      const cur = blocks.get(n.tip);
      if (blk.h > cur.h) {
        const reorg = blk.parent !== n.tip;
        n.tip = blk.id;
        pulse(pk.b, reorg ? 'reorg' : 'flash');
        if (reorg) { tag(pk.b, 'REORG'); say(`<b>${NAMES[pk.b]}</b> switched to the longer chain (reorg).`); }
      }
      paintNode(pk.b);
      send(pk.b, 'block', pk.item, pk.a);
      drawChain();
    }
  };
  const onChainOf = (i, tx) => {
    for (let b = blocks.get(nodes[i].tip); b && b.id !== 0; b = blocks.get(b.parent)) if (b.txs.includes(tx)) return true;
    return false;
  };

  const mine = (m) => {
    const n = nodes[m];
    const txs = [...n.mempool].slice(0, 8);
    const parent = blocks.get(n.tip);
    const id = ++blockId;
    const blk = { id, h: parent.h + 1, parent: parent.id, color: COLORS[id % COLORS.length], txs, miner: m };
    blocks.set(id, blk);
    n.seenBlk.add(id); n.tip = id;
    txs.forEach((t) => n.mempool.delete(t));
    pulse(m, 'flash'); tag(m, `BLOCK #${blk.h}`);
    paintNode(m);
    send(m, 'block', id);
    drawChain();
    return blk;
  };

  const say = (html) => { log.innerHTML = html; };

  // ---- chain view ----
  const drawChain = () => {
    const all = [...blocks.values()];
    // best = most work (height), first seen wins ties
    const best = all.reduce((a, b) => (b.h > a.h ? b : a));
    const main = new Set();
    for (let b = best; b; b = blocks.get(b.parent)) main.add(b.id);
    const maxH = best.h, minH = Math.max(0, maxH - 7);
    const x = (hh) => 34 + (hh - minH) * 70;
    chainSvg.replaceChildren();
    const pos = new Map();
    const lanes = new Map();
    for (const b of all.filter((b) => b.h >= minH).sort((a, b) => a.h - b.h || a.id - b.id)) {
      const lane = main.has(b.id) ? 0 : 1 + (lanes.get(b.h) || 0);
      if (!main.has(b.id)) lanes.set(b.h, (lanes.get(b.h) || 0) + 1);
      pos.set(b.id, [x(b.h), 26 + lane * 40]);
    }
    for (const b of all) {
      const p = pos.get(b.id), q = pos.get(b.parent);
      if (p && q) chainSvg.append(s('path', { class: 'ns-cl', d: `M${q[0] + 22} ${q[1]} C ${q[0] + 40} ${q[1]}, ${p[0] - 40} ${p[1]}, ${p[0] - 22} ${p[1]}` }));
    }
    for (const b of all) {
      const p = pos.get(b.id);
      if (!p) continue;
      const stale = !main.has(b.id) && b.h < maxH;
      const competing = !main.has(b.id) && b.h === maxH;
      const g = s('g', { class: `ns-cb${stale ? ' stale' : ''}` },
        s('rect', { x: p[0] - 22, y: p[1] - 14, width: 44, height: 28, rx: 7, fill: `color-mix(in srgb, ${b.color} 22%, var(--surface))`, stroke: b.color }),
        s('text', { x: p[0], y: p[1] + 4 }, `#${b.h}`));
      if (stale || competing) g.append(s('text', { x: p[0], y: p[1] + 27, style: 'font:600 9px var(--font);fill:var(--muted)' }, stale ? 'stale' : 'competing'));
      chainSvg.append(g);
    }
  };

  // ---- loop ----
  const step = (t) => {
    if (!alive) return;
    const dt = Math.min(50, t - (last || t)); last = t;
    if (playing) {
      now += dt * speed;
      if (now >= nextTx) {
        const i = (Math.random() * POS.length) | 0, id = ++txId;
        nodes[i].seenTx.add(id); nodes[i].mempool.add(id); paintNode(i);
        send(i, 'tx', id);
        nextTx = now + 900 + Math.random() * 900;
      }
      if (now >= nextBlock) {
        const m = MINERS[(Math.random() * MINERS.length) | 0];
        const b = mine(m);
        say(`<b>${NAMES[m]}</b> found block #${b.h} with ${b.txs.length} transaction${b.txs.length === 1 ? '' : 's'} from its mempool.`);
        nextBlock = now + 8000 + Math.random() * 5000;
      }
      for (const pk of packets) {
        const k = Math.min(1, (now - pk.t0) / (reducedMotion() ? 1 : pk.dur));
        const [ax, ay] = POS[pk.a], [bx, by] = POS[pk.b];
        const px = ax + (bx - ax) * k, py = ay + (by - ay) * k;
        if (pk.kind === 'tx') { pk.el.setAttribute('cx', px); pk.el.setAttribute('cy', py); }
        else { pk.el.setAttribute('x', px - 6.5); pk.el.setAttribute('y', py - 6.5); }
        if (k >= 1) pk.done = true;
      }
      const done = packets.filter((p) => p.done);
      packets = packets.filter((p) => !p.done);
      for (const pk of done) { pk.el.remove(); deliver(pk); }
    }
    raf = requestAnimationFrame(step);
  };

  const fork = () => {
    if (!playing) setPlay(true);
    const [a, b] = [3, 6];
    // both build on their own current tip at the same moment
    const b1 = mine(a), b2 = mine(b);
    say(`<b>Miner B</b> and <b>Miner C</b> both found block #${Math.max(b1.h, b2.h)} at the same time. The network splits: watch the ring colours.`);
    nextBlock = now + 4500 + Math.random() * 2000;
  };

  const playB = btn('Play', () => setPlay(!playing), { cls: 'btn-primary', icon: 'play' });
  const setPlay = (p) => { playing = p; playB.replaceChildren(...btn(p ? 'Pause' : 'Play', null, { icon: p ? 'pause' : 'play' }).childNodes); };
  setFoot(playB,
    btn('Two blocks at once', fork, { cls: 'btn-bad', icon: 'zap' }),
    seg([[1, '1×'], [2, '2×'], [4, '4×']], 1, (v) => { speed = Number(v); }),
    btn('Reset', () => { reset(); say('Reset. Press play.'); }, { cls: 'btn-ghost', icon: 'reset' }));
  reset();
  raf = requestAnimationFrame(step);
  onVisible(el, (vis) => { if (!vis && playing) setPlay(false); }, { once: false, threshold: 0 });
  return () => { alive = false; cancelAnimationFrame(raf); };
}
