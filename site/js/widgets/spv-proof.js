// SPV: a light client that only stores headers checks one payment with a Merkle proof.
import { h, s, frame, css, btn, seg, sleep, reducedMotion, short } from '../ui/dom.js';
import { utf8, bytesToHex, reverse, hexToBytes, concat } from '../lib/bytes.js';
import { sha256, hash256 } from '../lib/hash.js';
import { buildTree } from './merkle-tree.js';

css('spv-proof', `
.sp-top { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.sp-top > * { min-width: 0; }
@media (max-width: 680px) { .sp-top { grid-template-columns: 1fr; } }
.sp-box { border: 1px solid var(--border); border-radius: 12px; padding: 12px; background: var(--bg-2); }
.sp-box h4 { margin: 0 0 8px; font-size: 11.5px; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); display: flex; align-items: center; gap: 8px; }
.sp-hdrs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
.sp-hdr { flex: none; width: 92px; padding: 7px 8px; border-radius: 9px; border: 1px solid var(--border-2); background: var(--surface); font: 10.5px/1.45 var(--mono); color: var(--muted); transition: border-color .3s, box-shadow .3s; }
.sp-hdr b { display: block; color: var(--text); font: 650 11.5px var(--font); }
.sp-hdr.sel { border-color: var(--chapter); box-shadow: 0 0 0 3px color-mix(in srgb, var(--chapter) 20%, transparent); }
.sp-hdr.sel .mr { color: var(--chapter); }
.sp-txs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.sp-tx { padding: 7px 6px; border-radius: 9px; border: 1px solid var(--border-2); background: var(--surface); font-size: 11.5px; text-align: center; cursor: pointer; color: var(--text-2); transition: all .2s; }
.sp-tx:hover { border-color: var(--chapter); }
.sp-tx.on { border-color: var(--good); background: var(--good-soft); color: var(--text); font-weight: 650; }
.sp-svg { width: 100%; height: auto; margin-top: 12px; }
.sp-svg .nd rect { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.4; transition: fill .3s, stroke .3s, opacity .3s; }
.sp-svg .nd text { font: 600 9.5px var(--mono); fill: var(--text-2); text-anchor: middle; dominant-baseline: middle; }
.sp-svg .nd.unknown { opacity: .25; }
.sp-svg .nd.sib rect { stroke: var(--accent); fill: var(--accent-soft); }
.sp-svg .nd.path rect { stroke: var(--good); fill: var(--good-soft); }
.sp-svg .nd.bad rect { stroke: var(--bad); fill: var(--bad-soft); }
.sp-svg .ed { stroke: var(--border-2); stroke-width: 1.3; }
.sp-svg .ed.path { stroke: var(--good); stroke-width: 2.4; }
.sp-svg .pkt { fill: var(--accent); filter: drop-shadow(0 0 5px var(--accent)); }
.sp-res { margin-top: 12px; }
.sp-bars { display: grid; gap: 7px; margin-top: 14px; }
.sp-bar { display: grid; grid-template-columns: 150px minmax(0, 1fr) 90px; gap: 10px; align-items: center; font-size: 13px; color: var(--text-2); }
.sp-bar .t { height: 12px; border-radius: 6px; background: var(--surface-3); overflow: hidden; }
.sp-bar .t i { display: block; height: 100%; border-radius: 6px; background: linear-gradient(90deg, var(--chapter), var(--accent-2)); width: 0; transition: width 1s var(--ease); }
.sp-bar .n { font: 600 12.5px var(--mono); text-align: right; color: var(--text); }
@media (max-width: 560px) { .sp-bar { grid-template-columns: 100px minmax(0, 1fr) 70px; } }
`);

const TXS = ['Coffee', 'Rent', 'Salary', 'Gift', 'Laptop', 'Refund', 'Tickets', 'Books'];
const txid = (label) => bytesToHex(reverse(hash256(utf8(label))));
const join = (a, b) => bytesToHex(reverse(hash256(concat(reverse(hexToBytes(a)), reverse(hexToBytes(b))))));

export default function spvProof(el) {
  const { body, setFoot } = frame(el, { title: 'Verify a payment like a light wallet', sub: 'Pick your transaction, then ask a full node for a proof', icon: 'eye', tag: 'Simulation' });
  let pick = 2, mode = 'honest', alive = true, busy = false;
  const levels = buildTree(TXS.map(txid));
  const root = levels[levels.length - 1][0].hx;

  // header chain held by the light client (only block 3 holds our tree; others decorative)
  const hdrs = h('div.sp-hdrs', [0, 1, 2, 3, 4, 5].map((i) => {
    const mr = i === 3 ? root : bytesToHex(sha256(utf8('blk' + i)));
    return h(`div.sp-hdr${i === 3 ? '.sel' : ''}`, h('b', `#${(880000 + i).toLocaleString('en-US')}`), '80 bytes', h('div.mr', `root ${mr.slice(0, 6)}…`));
  }));
  const txBtns = TXS.map((t, i) => h(`button.sp-tx${i === pick ? '.on' : ''}`, { type: 'button', on: { click: () => { if (busy) return; pick = i; txBtns.forEach((b, j) => b.classList.toggle('on', j === pick)); drawTree(); res.replaceChildren(); } } }, t));

  const svg = s('svg', { viewBox: '0 0 560 200', class: 'sp-svg' });
  const res = h('div.sp-res');
  body.append(h('div.sp-top',
    h('div.sp-box', h('h4', '📱 Light client stores only headers'), hdrs, h('div', { style: { fontSize: '12.5px', color: 'var(--muted)', marginTop: '6px' } }, `Block #880,003 merkle root: ${short(root, 6)}`)),
    h('div.sp-box', h('h4', '🖥 Full node has block #880,003'), h('div', { style: { fontSize: '12.5px', color: 'var(--muted)', marginBottom: '8px' } }, 'Which payment do you want to check?'), h('div.sp-txs', txBtns))),
    svg, res);

  let nodeEls = [], edgeEls = [], pos = [];
  const drawTree = () => {
    const kids = [];
    nodeEls = []; edgeEls = []; pos = [];
    const L = levels.length;
    levels.forEach((lv, li) => {
      pos[li] = lv.map((_, i) => ({ x: ((i + 0.5) / lv.length) * 560, y: 180 - li * 52 }));
    });
    levels.forEach((lv, li) => {
      nodeEls[li] = []; edgeEls[li] = [];
      if (li > 0) lv.forEach((_, i) => [2 * i, 2 * i + 1].forEach((c) => {
        const a = pos[li - 1][c], b = pos[li][i];
        const e = s('line', { class: 'ed', x1: a.x, y1: a.y - 12, x2: b.x, y2: b.y + 12 });
        kids.push(e); edgeEls[li - 1][c] = e;
      }));
    });
    levels.forEach((lv, li) => lv.forEach((n, i) => {
      const p = pos[li][i];
      const g = s('g', { class: 'nd unknown' }, s('rect', { x: p.x - 30, y: p.y - 12, width: 60, height: 24, rx: 6 }),
        s('text', { x: p.x, y: p.y + 1 }, li === 0 ? TXS[i] : li === L - 1 ? 'root' : n.hx.slice(0, 5)));
      kids.push(g); nodeEls[li][i] = g;
    }));
    svg.replaceChildren(...kids);
    nodeEls[0][pick].classList.remove('unknown');
    nodeEls[0][pick].classList.add('path');
    nodeEls[L - 1][0].classList.remove('unknown');
  };

  const fly = (from, to) => new Promise((r) => {
    const p = s('circle', { class: 'pkt', r: 5, cx: from.x, cy: from.y });
    svg.append(p);
    const t0 = performance.now(), dur = reducedMotion() ? 1 : 450;
    const tick = (t) => { const k = Math.min(1, (t - t0) / dur); p.setAttribute('cx', from.x + (to.x - from.x) * k); p.setAttribute('cy', from.y + (to.y - from.y) * k); if (k < 1 && alive) requestAnimationFrame(tick); else { p.remove(); r(); } };
    requestAnimationFrame(tick);
  });
  const wait = (ms) => (reducedMotion() ? Promise.resolve() : sleep(ms));

  const verify = async () => {
    if (busy) return;
    busy = true; goB.disabled = true;
    drawTree(); res.replaceChildren();
    // the proof: siblings along the path
    let idx = pick, cur = levels[0][pick].hx;
    if (mode === 'liar') cur = txid(TXS[pick] + ' (fake)');
    const sibs = [];
    for (let li = 0; li < levels.length - 1; li++) { sibs.push({ li, idx: idx ^ 1, hx: levels[li][idx ^ 1].hx, left: idx % 2 === 1 }); idx >>= 1; }
    // send siblings from "server" (top-right corner) one by one
    for (const sb of sibs) {
      if (!alive) return;
      const n = nodeEls[sb.li][sb.idx];
      await fly({ x: 545, y: 10 }, pos[sb.li][sb.idx]);
      n.classList.remove('unknown'); n.classList.add('sib');
    }
    await wait(250);
    idx = pick;
    for (let li = 0; li < levels.length - 1; li++) {
      if (!alive) return;
      const sib = levels[li][idx ^ 1].hx;
      cur = idx % 2 ? join(sib, cur) : join(cur, sib);
      edgeEls[li][idx].classList.add('path');
      edgeEls[li][idx ^ 1].classList.add('path');
      idx >>= 1;
      const n = nodeEls[li + 1][idx];
      n.classList.remove('unknown');
      const last = li === levels.length - 2;
      n.classList.add(last && cur !== root ? 'bad' : 'path');
      await wait(380);
    }
    const ok = cur === root;
    const proofBytes = 250 + sibs.length * 32;
    res.replaceChildren(
      h(`div.status.${ok ? 'good' : 'bad'}`, h('span', ok
        ? `✓ Computed root ${short(cur, 6)} matches the header. The payment is in block #880,003.`
        : `✕ Computed root ${short(cur, 6)} ≠ header root ${short(root, 6)}. The node lied: this transaction is not in the block.`)),
      h('div.sp-bars',
        bar('This proof', proofBytes, `${proofBytes} B`),
        bar('One full block', 1.6e6, '≈ 1.6 MB'),
        bar('All headers', 880000 * 80, '≈ 70 MB'),
        bar('Whole blockchain', 7e11, '≈ 700 GB')),
      h('div', { style: { fontSize: '12.5px', color: 'var(--muted)', marginTop: '6px' } }, 'Bars use a log scale.'));
    requestAnimationFrame(() => requestAnimationFrame(() => res.querySelectorAll('.t i').forEach((i) => { i.style.width = i.dataset.w; })));
    busy = false; goB.disabled = false;
  };
  const bar = (label, bytes, txt) => h('div.sp-bar', h('span', label), h('div.t', h('i', { 'data-w': `${(Math.log10(bytes) / Math.log10(7e11)) * 100}%` })), h('span.n', txt));

  const goB = btn('Request proof & verify', verify, { cls: 'btn-primary', icon: 'play' });
  const modeSeg = seg([['honest', 'Honest node'], ['liar', 'Lying node']], mode, (v) => { mode = v; });
  setFoot(goB, h('span.grow'), modeSeg);
  drawTree();
  return () => { alive = false; };
}
