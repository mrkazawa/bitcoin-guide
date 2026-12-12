// Basics: every node keeps the same ledger. Payments gossip from peer to peer;
// a cheating message is rejected by the first honest node that checks it.
import { h, s, frame, btn, css, sleep, reducedMotion } from '../ui/dom.js';

css('ledger-network', `
.ln-wrap { display: grid; grid-template-columns: minmax(0, 1fr) 250px; gap: 18px; align-items: start; }
@media (max-width: 720px) { .ln-wrap { grid-template-columns: 1fr; } }
.ln-svg { width: 100%; height: auto; }
.ln-node circle.body { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 2; transition: fill .3s, stroke .3s; }
.ln-node.hit circle.body { stroke: var(--accent); fill: color-mix(in srgb, var(--accent) 22%, var(--surface-2)); }
.ln-node.bad circle.body { stroke: var(--bad); fill: color-mix(in srgb, var(--bad) 22%, var(--surface-2)); }
.ln-node.sel circle.ring { opacity: 1; }
.ln-node circle.ring { fill: none; stroke: var(--accent); stroke-width: 2; stroke-dasharray: 4 4; opacity: 0; transition: opacity .2s; }
.ln-node { cursor: pointer; }
.ln-node text { font: 600 12px var(--font); fill: var(--text); text-anchor: middle; pointer-events: none; }
.ln-node text.cnt { font: 600 10px var(--mono); fill: var(--muted); }
.ln-edge { stroke: var(--border-2); stroke-width: 1.5; }
.ln-pkt { fill: var(--accent); filter: drop-shadow(0 0 6px var(--accent)); }
.ln-pkt.bad { fill: var(--bad); filter: drop-shadow(0 0 6px var(--bad)); }
.ln-x { font: 800 20px var(--font); fill: var(--bad); text-anchor: middle; }
.ln-ledger { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-2); overflow: hidden; }
.ln-ledger h4 { margin: 0; padding: 9px 12px; font-size: 12px; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; }
.ln-ledger ol { list-style: none; margin: 0; padding: 6px; max-height: 230px; overflow-y: auto; font: 12.5px/1.4 var(--mono); }
.ln-ledger li { padding: 6px 8px; border-radius: 7px; color: var(--text-2); display: flex; justify-content: space-between; gap: 8px; animation: rise .4s var(--ease) both; }
.ln-ledger li:nth-child(odd) { background: var(--surface); }
.ln-ledger li b { color: var(--accent); font-weight: 600; }
.ln-log { font-size: 13px; color: var(--muted); min-height: 1.4em; }
`);

const NAMES = ['Alice', 'Bob', 'Carol', 'Dan', 'Eve', 'Frank', 'Gus', 'Hana'];
const BAL_START = 10;

export default function ledgerNetwork(el) {
  const { body, setFoot } = frame(el, { title: 'One ledger, many copies', sub: 'Click a node to see its copy of the ledger', icon: 'network', tag: 'Simulation' });
  const W = 440, H = 340, cx = W / 2, cy = H / 2, R = 125;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ln-svg' });
  const gEdges = s('g'), gPk = s('g'), gNodes = s('g');
  svg.append(gEdges, gPk, gNodes);

  const nodes = NAMES.map((name, i) => {
    const a = (i / NAMES.length) * Math.PI * 2 - Math.PI / 2;
    return { i, name, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), ledger: [], peers: [] };
  });
  // ring + a few cross links
  const links = [];
  nodes.forEach((n, i) => links.push([i, (i + 1) % nodes.length]));
  [[0, 3], [1, 5], [2, 6], [4, 7]].forEach((l) => links.push(l));
  for (const [a, b] of links) {
    nodes[a].peers.push(b); nodes[b].peers.push(a);
    gEdges.append(s('line', { class: 'ln-edge', x1: nodes[a].x, y1: nodes[a].y, x2: nodes[b].x, y2: nodes[b].y }));
  }
  let selected = 0;
  for (const n of nodes) {
    n.cnt = s('text', { class: 'cnt', x: n.x, y: n.y + 14 }, '0 tx');
    n.g = s('g', { class: 'ln-node', on: { click: () => { selected = n.i; paintSel(); drawLedger(); } } },
      s('circle', { class: 'ring', cx: n.x, cy: n.y, r: 31 }),
      s('circle', { class: 'body', cx: n.x, cy: n.y, r: 25 }),
      s('text', { x: n.x, y: n.y }, n.name), n.cnt);
    gNodes.append(n.g);
  }
  const paintSel = () => nodes.forEach((n) => n.g.classList.toggle('sel', n.i === selected));

  const ledgerTitle = h('span');
  const list = h('ol');
  const ledgerBox = h('div.ln-ledger', h('h4', ledgerTitle), list);
  const drawLedger = () => {
    const n = nodes[selected];
    ledgerTitle.textContent = `${n.name}’s copy`;
    list.replaceChildren(...(n.ledger.length ? n.ledger.map((t) => h('li', h('span', `${t.from} → ${t.to}`), h('b', `${t.amt} ₿`))) : [h('li', { style: { color: 'var(--muted)' } }, 'No payments yet')]));
    list.scrollTop = list.scrollHeight;
  };
  const log = h('div.ln-log', 'Press “Send a payment” and watch it spread.');
  body.append(h('div.ln-wrap', svg, h('div.stack', ledgerBox, log)));

  const balance = (n, who) => n.ledger.reduce((b, t) => b + (t.to === who ? t.amt : 0) - (t.from === who ? t.amt : 0), BAL_START);

  // animate a packet along an edge
  const fly = (a, b, bad) => new Promise((res) => {
    const p = s('circle', { class: `ln-pkt${bad ? ' bad' : ''}`, r: 6, cx: a.x, cy: a.y });
    gPk.append(p);
    const dur = reducedMotion() ? 1 : 520, t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      p.setAttribute('cx', a.x + (b.x - a.x) * e); p.setAttribute('cy', a.y + (b.y - a.y) * e);
      if (k < 1) requestAnimationFrame(tick); else { p.remove(); res(); }
    };
    requestAnimationFrame(tick);
  });
  const flashNode = (n, cls) => { n.g.classList.add(cls); setTimeout(() => n.g.classList.remove(cls), 700); };

  let busy = false;
  const broadcast = async (origin, tx, isValid) => {
    busy = true; sendB.disabled = cheatB.disabled = true;
    const seen = new Set([origin.i]);
    if (isValid) { origin.ledger.push(tx); origin.cnt.textContent = `${origin.ledger.length} tx`; }
    flashNode(origin, isValid ? 'hit' : 'bad');
    let frontier = [origin];
    let rejected = 0;
    while (frontier.length) {
      const next = [];
      await Promise.all(frontier.flatMap((n) => n.peers.filter((p) => !seen.has(p)).map(async (pi) => {
        seen.add(pi);
        const peer = nodes[pi];
        await fly(n, peer, !isValid);
        if (!isValid) {
          rejected++;
          flashNode(peer, 'bad');
          const x = s('text', { class: 'ln-x', x: peer.x, y: peer.y - 32 }, '✕');
          gPk.append(x); setTimeout(() => x.remove(), 1400);
          return; // honest node drops it: no forwarding
        }
        peer.ledger.push(tx);
        peer.cnt.textContent = `${peer.ledger.length} tx`;
        flashNode(peer, 'hit');
        next.push(peer);
      })));
      frontier = next;
      if (frontier.length) drawLedger();
    }
    drawLedger();
    log.innerHTML = isValid
      ? `<b style="color:var(--good)">✓ Every node</b> checked it and added “${tx.from} → ${tx.to} ${tx.amt} ₿”. All copies are identical.`
      : `<b style="color:var(--bad)">✕ Rejected</b> by ${rejected} neighbour${rejected > 1 ? 's' : ''}. ${tx.from} doesn’t have ${tx.amt} ₿, so nobody passed it on.`;
    busy = false; sendB.disabled = cheatB.disabled = false;
  };

  const sendB = btn('Send a payment', () => {
    if (busy) return;
    const from = nodes[selected];
    const bal = balance(from, from.name);
    if (bal <= 0) { log.textContent = `${from.name} has nothing left to send. Pick another node.`; return; }
    const others = nodes.filter((n) => n !== from);
    const to = others[(Math.random() * others.length) | 0];
    const amt = Math.max(1, Math.min(bal, 1 + ((Math.random() * 4) | 0)));
    log.textContent = `${from.name} broadcasts a payment to its peers…`;
    broadcast(from, { from: from.name, to: to.name, amt }, true);
  }, { cls: 'btn-primary', icon: 'play' });
  const cheatB = btn('Try to cheat', () => {
    if (busy) return;
    const from = nodes[selected];
    const bal = balance(from, from.name);
    log.textContent = `${from.name} tries to spend 1000 ₿ while owning only ${bal} ₿…`;
    broadcast(from, { from: from.name, to: 'Mallory', amt: 1000 }, false);
  }, { cls: 'btn-bad', icon: 'alert' });
  setFoot(sendB, cheatB, h('span.grow'), h('span', 'Sender = the selected node'));
  paintSel(); drawLedger();
}
