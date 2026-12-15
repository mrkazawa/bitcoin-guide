// Merkle tree builder: edit transactions, watch the tree rebuild, click a leaf
// to see (and verify) its Merkle proof.
import { h, s, frame, css, btn, sleep, reducedMotion, short, legend } from '../ui/dom.js?v=55669ac1';
import { utf8, bytesToHex, hexToBytes, reverse, concat } from '../lib/bytes.js?v=55669ac1';
import { sha256, hash256 } from '../lib/hash.js?v=55669ac1';

css('merkle-tree', `
.mk-wrap { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 18px; }
@media (max-width: 760px) { .mk-wrap { grid-template-columns: minmax(0, 1fr); } }
.mk-list { display: grid; gap: 6px; align-content: start; }
.mk-tx { display: flex; gap: 6px; align-items: center; animation: rise .2s var(--ease) both; }
.mk-tx .input { padding: 6px 9px; }
.mk-tx .n { font: 500 14px var(--mono); color: var(--muted); width: 20px; }
.mk-svgwrap { overflow-x: auto; }
.mk-svg { width: 100%; min-width: 420px; height: auto; }
.mk-node rect { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.5; transition: fill .2s var(--ease), stroke .2s var(--ease); }
.mk-node text { font: 600 14.5px var(--mono); fill: var(--text-2); text-anchor: middle; dominant-baseline: middle; pointer-events: none; }
.mk-node text.lbl { font: 500 14.5px var(--sans); fill: var(--muted); }
.mk-node { cursor: default; opacity: 0; transform-box: fill-box; transform-origin: center; transition: opacity .2s var(--ease); }
.mk-node.in { opacity: 1; }
.mk-node.leaf { cursor: pointer; }
.mk-node.leaf:hover rect { stroke: var(--text-2); }
.mk-node.dup rect { stroke-dasharray: 4 3; fill: transparent; }
.mk-node.root rect { stroke: var(--text-2); stroke-width: 2; fill: var(--surface-3); }
.mk-node.path rect { stroke: var(--good); fill: var(--good-soft); }
.mk-node.sib rect { stroke: var(--accent); fill: var(--accent-soft); }
.mk-node.now rect { stroke-width: 2.5; }
.mk-edge { stroke: var(--border-2); stroke-width: 1.5; fill: none; opacity: 0; transition: opacity .2s var(--ease), stroke .2s var(--ease); }
.mk-edge.in { opacity: 1; }
.mk-edge.path { stroke: var(--good); stroke-width: 2.5; }
.mk-proof { margin-top: 14px; display: grid; gap: 6px; }
.mk-step { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; font: 14px/1.5 var(--mono); padding: 8px 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); color: var(--text-2); opacity: .45; transition: opacity .2s var(--ease), border-color .2s var(--ease); word-break: break-all; }
.mk-step.on { opacity: 1; border-color: color-mix(in srgb, var(--good) 45%, var(--border)); }
.mk-step b { color: var(--muted); font-weight: 600; }
.mk-step .sib { color: var(--accent); } .mk-step .res { color: var(--good); }
.mk-hint { font-size: 14px; color: var(--muted); }
`);

const START = ['Alice → Bob 1.0', 'Bob → Carol 0.4', 'Carol → Dan 2.5', 'Dan → Eve 0.1', 'Eve → Alice 0.7'];
const txidOf = (label) => bytesToHex(reverse(sha256(sha256(utf8(label))))); // display order
const join = (a, b) => bytesToHex(reverse(hash256(concat(reverse(hexToBytes(a)), reverse(hexToBytes(b))))));

// levels[0] = leaves; every level padded to even length with dup flags
export function buildTree(txids) {
  const levels = [];
  let cur = txids.map((hx) => ({ hx, dup: false }));
  for (;;) {
    if (cur.length > 1 && cur.length % 2) cur = cur.concat([{ hx: cur[cur.length - 1].hx, dup: true }]);
    levels.push(cur);
    if (cur.length === 1) break;
    const next = [];
    for (let i = 0; i < cur.length; i += 2) next.push({ hx: join(cur[i].hx, cur[i + 1].hx), dup: false });
    cur = next;
  }
  return levels;
}

export default function merkleTree(el) {
  const { body, setFoot } = frame(el, { title: 'Merkle tree', sub: 'Edit a transaction, then click a leaf.' });
  let txs = START.slice();
  let selected = null, alive = true, playTok = 0;
  const list = h('div.mk-list');
  const svgWrap = h('div.mk-svgwrap');
  const proof = h('div.mk-proof');
  const rootOut = h('div.out');
  body.append(h('div.mk-wrap',
    h('div', h('div.label', { style: { marginBottom: '8px' } }, 'Transactions'), list),
    h('div', svgWrap, h('div.label', { style: { margin: '12px 0 6px' } }, 'Merkle root'), rootOut, proof)));

  const drawList = () => {
    list.replaceChildren(...txs.map((t, i) => {
      const inp = h('input.input', { value: t, 'aria-label': `Transaction ${i}` });
      inp.addEventListener('input', () => { txs[i] = inp.value; rebuild(false); });
      return h('div.mk-tx', h('span.n', i), inp, btn('', () => { if (txs.length > 1) { txs.splice(i, 1); if (selected >= txs.length) selected = null; drawList(); rebuild(true); } }, { cls: 'btn-sm btn-ghost', icon: 'x', title: 'Remove', disabled: txs.length <= 1 }));
    }), h('div.row.tight', { style: { marginTop: '4px' } },
      btn('Add transaction', () => { if (txs.length < 8) { txs.push(`Tx #${txs.length} · ${Math.random().toString(36).slice(2, 7)}`); drawList(); rebuild(true); } }, { cls: 'btn-sm', disabled: txs.length >= 8 })),
    legend([['outline', 'var(--border-2)', 'Copy of the last hash (odd count)'], ['box', 'var(--accent)', 'Proof hash (sibling)'], ['box', 'var(--good)', 'Path up to the root']]));
  };

  let nodesEls = [], edgeEls = [], levels = [];
  const rebuild = async (animate) => {
    const tok = ++playTok;
    levels = buildTree(txs.map(txidOf));
    const L = levels.length, leafN = levels[0].length;
    const W = Math.max(440, leafN * 92), H = L * 74 + 18;
    const bw = Math.min(80, W / leafN - 10), bh = 34;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mk-svg', style: `min-width: ${Math.max(420, Math.round(W * 0.9))}px` });
    const gE = s('g'), gN = s('g');
    svg.append(gE, gN);
    nodesEls = []; edgeEls = [];
    const pos = levels.map((lv, li) => lv.map((_, i) => ({ x: ((i + 0.5) / lv.length) * W, y: H - 38 - li * 74 })));
    levels.forEach((lv, li) => {
      nodesEls[li] = []; edgeEls[li] = [];
      lv.forEach((n, i) => {
        const p = pos[li][i];
        if (li > 0 && !n.dup) for (const c of [2 * i, 2 * i + 1]) {
          const q = pos[li - 1][c];
          const e = s('path', { class: 'mk-edge', d: `M${q.x},${q.y - bh / 2} C${q.x},${q.y - 40} ${p.x},${p.y + 40} ${p.x},${p.y + bh / 2}` });
          if (!animate) e.classList.add('in');
          gE.append(e); edgeEls[li - 1][c] = e;
        }
        const isLeaf = li === 0, isRoot = li === L - 1;
        const g = s('g', { class: `mk-node${isLeaf ? ' leaf' : ''}${n.dup ? ' dup' : ''}${isRoot ? ' root' : ''}` },
          s('rect', { x: p.x - bw / 2, y: p.y - bh / 2, width: bw, height: bh, rx: 3 }),
          s('text', { x: p.x, y: p.y + 1 }, n.hx.slice(0, 6) + '…'),
          isLeaf && s('text', { class: 'lbl', x: p.x, y: p.y + bh / 2 + 11 }, n.dup ? 'copy' : `tx ${i}`),
          isRoot && s('text', { class: 'lbl', x: p.x, y: p.y - bh / 2 - 9 }, 'root'));
        if (isLeaf && !n.dup) g.addEventListener('click', () => { selected = selected === i ? null : i; showProof(true); });
        g.append(s('title', {}, n.hx));
        if (!animate) { g.style.transition = 'none'; g.classList.add('in'); }
        gN.append(g); nodesEls[li][i] = g;
      });
    });
    svgWrap.replaceChildren(svg);
    rootOut.textContent = levels[L - 1][0].hx;
    const anim = animate && !reducedMotion();
    for (let li = 0; li < L; li++) {
      if (tok !== playTok || !alive) return;
      nodesEls[li].forEach((g) => g.classList.add('in'));
      if (li > 0) edgeEls[li - 1].forEach((e) => e?.classList.add('in'));
      if (anim) await sleep(220);
    }
    showProof(false);
  };

  const showProof = async (play) => {
    const tok = ++playTok;
    nodesEls.flat().forEach((g) => g.classList.remove('path', 'sib', 'now'));
    edgeEls.flat().forEach((e) => e?.classList.remove('path'));
    if (selected == null || selected >= txs.length) {
      proof.replaceChildren(h('div.mk-hint', 'Click a leaf (tx box) to see its Merkle proof.'));
      setFoot(h('span', `${txs.length} transactions → ${levels.length - 1} levels → 1 root`));
      return;
    }
    const steps = [];
    let idx = selected, cur = levels[0][idx].hx;
    for (let li = 0; li < levels.length - 1; li++) {
      const sibIdx = idx ^ 1, sib = levels[li][sibIdx];
      const left = idx % 2 === 0;
      const res = levels[li + 1][idx >> 1].hx;
      steps.push({ li, idx, sibIdx, sib: sib.hx, left, res, cur });
      cur = res; idx >>= 1;
    }
    const rows = steps.map((st, k) => h('div.mk-step',
      h('b', k + 1),
      h('div', { html: `HASH256(${st.left ? `${short(st.cur, 5)} + <span class="sib">${short(st.sib, 5)}</span>` : `<span class="sib">${short(st.sib, 5)}</span> + ${short(st.cur, 5)}`})<br>= <span class="res">${short(st.res, 8)}</span>${k === steps.length - 1 ? ' ✓ root' : ''}` })));
    proof.replaceChildren(h('div.label', `Proof for tx ${selected}: ${steps.length} sibling hash${steps.length === 1 ? '' : 'es'} (highlighted)`), ...rows);
    nodesEls[0][selected].classList.add('path');
    setFoot(h('span', `To prove tx ${selected} is in the block you need only ${steps.length} × 32 = ${steps.length * 32} bytes, not all ${txs.length} transactions.`));
    for (let k = 0; k < steps.length; k++) {
      if (tok !== playTok || !alive) return;
      const st = steps[k];
      nodesEls[st.li][st.sibIdx].classList.add('sib');
      if (play && !reducedMotion()) await sleep(380);
      if (tok !== playTok || !alive) return;
      edgeEls[st.li][st.idx]?.classList.add('path');
      nodesEls[st.li + 1][st.idx >> 1].classList.add('path');
      rows[k].classList.add('on');
      if (play && !reducedMotion()) await sleep(380);
    }
  };

  drawList();
  rebuild(true);
  return () => { alive = false; };
}
