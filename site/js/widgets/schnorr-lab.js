// Taproot lesson: BIP 340 Schnorr signatures, naive key aggregation, and a
// Taproot script tree (MAST) showing what a key-path vs script-path spend reveals.
import { h, s, frame, css, seg, btn, out, status, short, debounce, reducedMotion } from '../ui/dom.js';
import { bytesToHex, bigToBytes, bigToHex, bytesToBig, randomBytes, concat, varint } from '../lib/bytes.js';
import { sha256, taggedHash } from '../lib/hash.js';
import { N, mul, add, mod, liftX, pubFromPriv, validPriv, schnorrSign, schnorrVerify, ecdsaSign, derEncode } from '../lib/secp256k1.js';
import { asmToScript } from '../lib/script.js';
import { segwitEncode } from '../lib/encoding.js';

css('schnorr-lab', `
.sl-keys { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .sl-keys { grid-template-columns: 1fr; } }
.sl-x { font: 12.5px/1.55 var(--mono); word-break: break-all; padding: 8px 11px; border-radius: 9px; background: var(--bg-2); border: 1px solid var(--border); color: var(--text); }
.sl-x .pre { color: var(--bad); text-decoration: line-through; opacity: .7; }
.sl-steps { display: grid; gap: 10px; margin-top: 14px; }
.sl-step { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 12px; animation: rise .45s var(--ease) both; }
.sl-step .n { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font: 700 12px var(--mono); background: color-mix(in srgb, var(--chapter) 16%, transparent); color: var(--chapter); }
.sl-step .d { font-size: 14px; color: var(--text-2); }
.sl-step .d code { font-size: 12.5px; }
.sl-step .d .out { margin-top: 5px; }
.sl-sig { font: 12.5px/1.6 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); }
.sl-sig .r { color: var(--f-input); } .sl-sig .s { color: var(--f-output); }
.sl-size { display: grid; gap: 8px; margin-top: 14px; }
.sl-size .bar { display: grid; grid-template-columns: 120px minmax(0,1fr) 70px; gap: 10px; align-items: center; font-size: 13px; color: var(--text-2); }
.sl-size .bar div { height: 16px; border-radius: 6px; background: var(--bg-2); border: 1px solid var(--border); overflow: hidden; }
.sl-size .bar i { display: block; height: 100%; width: 0; transition: width .9s var(--ease); }
.sl-size .bar b { font-family: var(--mono); text-align: right; color: var(--text); }
.sl-agg { display: grid; grid-template-columns: 1fr 60px 1fr; gap: 10px; align-items: stretch; }
@media (max-width: 640px) { .sl-agg { grid-template-columns: 1fr; } .sl-agg .plus { transform: rotate(90deg); } }
.sl-party { padding: 12px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); display: grid; gap: 6px; font-size: 13px; color: var(--muted); animation: rise .5s var(--ease) both; }
.sl-party b { color: var(--text); font-size: 14px; }
.sl-party .v { font: 12px var(--mono); color: var(--text-2); word-break: break-all; }
.sl-agg .plus { display: grid; place-items: center; font: 800 28px var(--font); color: var(--chapter); }
.sl-merge { margin: 14px auto 0; padding: 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--chapter) 40%, var(--border)); background: color-mix(in srgb, var(--chapter) 8%, var(--surface)); display: grid; gap: 8px; animation: pop .6s var(--spring) .5s both; }
.sl-merge .t { font-weight: 700; color: var(--text); }
.mt-svg { width: 100%; height: auto; }
.mt-edge { stroke: var(--border-2); stroke-width: 2; fill: none; transition: stroke .4s; }
.mt-edge.on { stroke: var(--chapter); stroke-dasharray: 6 6; animation: mtdash 1s linear infinite; }
@keyframes mtdash { to { stroke-dashoffset: -24; } }
.mt-node rect { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.5; transition: all .45s var(--ease); }
.mt-node text { font-family: var(--font); text-anchor: middle; transition: opacity .4s, filter .4s; }
.mt-node .t1 { font-size: 13px; font-weight: 700; fill: var(--text); }
.mt-node .t2 { font-size: 11px; fill: var(--muted); font-family: var(--mono); }
.mt-node.hidden rect { stroke-dasharray: 5 4; fill: var(--bg-2); }
.mt-node.hidden text { filter: blur(4px); opacity: .45; }
.mt-node.hash rect { stroke-dasharray: 3 3; stroke: var(--muted); }
.mt-node.hash .t1 { fill: var(--muted); }
.mt-node.shown rect { stroke: var(--chapter); }
.mt-node.used rect { stroke: var(--accent); stroke-width: 2.5; fill: color-mix(in srgb, var(--accent) 16%, var(--surface-2)); filter: drop-shadow(0 0 8px color-mix(in srgb, var(--accent) 50%, transparent)); }
.mt-info { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
@media (max-width: 640px) { .mt-info { grid-template-columns: 1fr; } }
.mt-info > div { padding: 12px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); font-size: 13.5px; color: var(--text-2); animation: rise .4s var(--ease) both; }
.mt-info h5 { margin: 0 0 8px; font-size: 11.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
.mt-info ul { margin: 0; padding-left: 1.1em; }
.mt-info li { margin: 3px 0; }
.mt-info code { font-size: 12px; word-break: break-all; }
`);

const randKey = () => { let d; do { d = bytesToBig(randomBytes(32)); } while (!validPriv(d)); return d; };
const evenY = (p) => (p.y & 1n) === 0n;

export default function schnorrLab(el, opts) {
  const { body } = frame(el, { title: 'Schnorr & Taproot lab', sub: 'BIP 340 signatures and script trees, computed live', icon: 'key' });
  const pane = h('div');
  const tabs = seg([['sign', 'Sign & verify'], ['agg', 'Key aggregation'], ['tree', 'Script tree']], opts.tab || 'sign', (v) => show(v));
  body.append(h('div', { style: { marginBottom: '16px', overflowX: 'auto' } }, tabs), pane);
  const show = (v) => pane.replaceChildren(v === 'agg' ? aggTab() : v === 'tree' ? treeTab() : signTab());
  show(opts.tab || 'sign');
}

/* ---------------- 1. sign & verify ---------------- */
function signTab() {
  let d = randKey(), sig = null, signedMsg = null;
  const keyBox = h('div.sl-keys');
  const msgIn = h('input.input', { value: 'Pay Bob 0.01 BTC', 'aria-label': 'Message' });
  const steps = h('div.sl-steps');
  const verifyBox = h('div');
  const sizeBox = h('div.sl-size');

  const drawKeys = () => {
    const comp = bytesToHex(pubFromPriv(d));
    keyBox.replaceChildren(
      h('div.field', h('label', 'Compressed key · 33 bytes (ECDSA)'), h('div.sl-x', h('span', { style: { color: 'var(--accent)' } }, comp.slice(0, 2)), comp.slice(2))),
      h('div.field', h('label', 'x-only key · 32 bytes (Schnorr)'), h('div.sl-x', h('span.pre', comp.slice(0, 2)), comp.slice(2))));
  };
  const msgHash = () => sha256(msgIn.value);
  const doSign = () => {
    const m = msgHash();
    const r = schnorrSign(d, m, randomBytes(32));
    sig = r.sig; signedMsg = msgIn.value;
    const P = mul(d);
    const rx = bytesToHex(sig.subarray(0, 32)), sx = bytesToHex(sig.subarray(32));
    steps.replaceChildren(
      step(1, 'Message: m = SHA-256(text)', bytesToHex(m)),
      step(2, h('span', 'Secret nonce from a tagged hash: k = H', h('sub', 'BIP0340/nonce'), '(aux, P, m). Then R = k·G'), `R.x = ${bigToHex(r.R.x)}`),
      step(3, h('span', 'Challenge: e = H', h('sub', 'BIP0340/challenge'), '(R.x ‖ P.x ‖ m)'), bigToHex(r.e)),
      step(4, 'Response: s = k + e·d  (mod n). That’s the whole algorithm.', bigToHex(r.s)),
      step(5, h('span', 'Signature = ', h('b', { style: { color: 'var(--f-input)' } }, 'R.x'), ' ‖ ', h('b', { style: { color: 'var(--f-output)' } }, 's'), ' = 64 bytes'), null,
        h('div.sl-sig', h('span.r', rx), h('span.s', sx))),
    );
    [...steps.children].forEach((c, i) => { c.style.animationDelay = `${i * 0.12}s`; });
    void P;
    // size comparison against ECDSA for the same message
    const der = derEncode(ecdsaSign(d, m));
    sizeBox.replaceChildren(h('div.label', 'Signature size'), sizeBar('Schnorr', 64, 'var(--good)'), sizeBar('ECDSA (DER)', der.length, 'var(--accent)'));
    requestAnimationFrame(() => requestAnimationFrame(() => sizeBox.querySelectorAll('i').forEach((i) => { i.style.width = i.dataset.w; })));
    verify();
  };
  const verify = () => {
    if (!sig) { verifyBox.replaceChildren(); return; }
    const ok = schnorrVerify(bigToBytes(mul(d).x), msgHash(), sig);
    verifyBox.replaceChildren(status(ok, ok ? 'Verify: s·G = R + e·P holds. Signature VALID.' : `INVALID: the message is no longer “${signedMsg}”, so e changes and s·G ≠ R + e·P.`));
  };
  msgIn.addEventListener('input', debounce(verify, 120));
  drawKeys();
  doSign();
  return h('div.stack',
    keyBox,
    h('div.field', h('label', 'Message (edit it after signing)'), msgIn),
    h('div.row', btn('Sign', doSign, { cls: 'btn-primary', icon: 'pen' }), btn('New key', () => { d = randKey(); drawKeys(); doSign(); }, { icon: 'shuffle' })),
    verifyBox, steps, sizeBox);
}
const step = (n, text, val, extra) => h('div.sl-step', h('div.n', n), h('div.d', text, val && out(val), extra));
const sizeBar = (label, n, color) => h('div.bar', h('span', label), h('div', h('i', { 'data-w': `${(n / 73) * 100}%`, style: { background: color } })), h('b', `${n} B`));

/* ---------------- 2. key aggregation ---------------- */
function aggTab() {
  const wrap = h('div.stack');
  const run = () => {
    let a = randKey(), b = randKey();
    let A = mul(a), B = mul(b);
    let P = add(A, B);
    if (!evenY(P)) { a = N - a; b = N - b; A = mul(a); B = mul(b); P = add(A, B); }
    let ka = randKey(), kb = randKey();
    let R = add(mul(ka), mul(kb));
    if (!evenY(R)) { ka = N - ka; kb = N - kb; R = add(mul(ka), mul(kb)); }
    const m = sha256('Alice and Bob pay Carol 1 BTC');
    const Px = bigToBytes(P.x), Rx = bigToBytes(R.x);
    const e = mod(bytesToBig(taggedHash('BIP0340/challenge', Rx, Px, m)), N);
    const sa = mod(ka + e * a, N), sb = mod(kb + e * b, N);
    const sAll = mod(sa + sb, N);
    const sigBytes = concat(Rx, bigToBytes(sAll));
    const ok = schnorrVerify(Px, m, sigBytes);
    const party = (name, pk, R1, part, delay) => h('div.sl-party', { style: { animationDelay: delay } },
      h('b', name), 'Public key', h('div.v', short(bigToHex(pk.x), 10)), 'Nonce point', h('div.v', short(bigToHex(R1.x), 10)), 'Partial signature sᵢ = kᵢ + e·dᵢ', h('div.v', short(bigToHex(part), 10)));
    wrap.replaceChildren(
      h('p', { style: { margin: 0, fontSize: '14.5px' } }, 'Alice and Bob each keep their own private key. They add their public keys, add their nonces, and add their partial signatures.'),
      h('div.sl-agg', party('Alice', A, mul(ka), sa, '0s'), h('div.plus', '+'), party('Bob', B, mul(kb), sb, '.15s')),
      h('div.sl-merge',
        h('div.t', 'What the blockchain sees'),
        h('div', { style: { fontSize: '13px', color: 'var(--muted)' } }, 'One public key P = A + B'), h('div.sl-x', bigToHex(P.x)),
        h('div', { style: { fontSize: '13px', color: 'var(--muted)' } }, 'One 64-byte signature (R, sₐ + s_b)'), h('div.sl-sig', h('span.r', bytesToHex(Rx)), h('span.s', bigToHex(sAll))),
        status(ok, ok ? 'Valid ordinary Schnorr signature. Nobody can tell two people signed.' : 'Invalid')),
      h('div.warn', { style: { margin: '6px 0 0' } }, h('p', { html: 'This simple sum is <b>insecure</b>: a cheater can pick a key that cancels yours (a rogue-key attack). Real wallets use <b>MuSig2</b> (BIP 327), which weights every key with a hash. The idea is the same.' })),
      h('div.row', btn('Run again with new keys', run, { icon: 'shuffle' })));
  };
  run();
  return wrap;
}

/* ---------------- 3. script tree ---------------- */
function treeTab() {
  const xk = (seed) => bytesToHex(bigToBytes(mul(bytesToBig(sha256(seed)) % N).x));
  const leaves = {
    A: { title: 'Leaf A', sub: 'Alice after 1 year', asm: `52560 OP_CHECKSEQUENCEVERIFY OP_DROP <${xk('alice')}> OP_CHECKSIG` },
    B: { title: 'Leaf B', sub: 'Bob + Carol', asm: `<${xk('bob')}> OP_CHECKSIGVERIFY <${xk('carol')}> OP_CHECKSIG` },
    C: { title: 'Leaf C', sub: 'Lawyer after 2 years', asm: `105120 OP_CHECKSEQUENCEVERIFY OP_DROP <${xk('lawyer')}> OP_CHECKSIG` },
  };
  const leafHash = (script) => taggedHash('TapLeaf', Uint8Array.of(0xc0), varint(script.length), script);
  const branch = (x, y) => (bytesToHex(x) < bytesToHex(y) ? taggedHash('TapBranch', x, y) : taggedHash('TapBranch', y, x));
  for (const l of Object.values(leaves)) { l.script = asmToScript(l.asm); l.hash = leafHash(l.script); }
  const AB = branch(leaves.A.hash, leaves.B.hash);
  const root = branch(AB, leaves.C.hash);
  const Pd = bytesToBig(sha256('internal key alice+bob')) % N;
  const Px = bigToBytes(mul(Pd).x);
  const t = mod(bytesToBig(taggedHash('TapTweak', Px, root)), N);
  const Q = add(liftX(bytesToBig(Px)), mul(t));
  const Qx = bigToBytes(Q.x);
  const addr = segwitEncode(Qx, 1);

  const pos = { Q: [340, 40], P: [165, 135], R: [505, 135], AB: [420, 228], C: [600, 228], A: [345, 320], B: [490, 320] };
  const info = {
    Q: ['Output key Q', short(bytesToHex(Qx), 6)], P: ['Internal key P', 'Alice + Bob'], R: ['Merkle root', short(bytesToHex(root), 6)],
    AB: ['Branch', short(bytesToHex(AB), 6)], C: [leaves.C.title, leaves.C.sub], A: [leaves.A.title, leaves.A.sub], B: [leaves.B.title, leaves.B.sub],
  };
  const hashOf = { A: leaves.A.hash, B: leaves.B.hash, C: leaves.C.hash, AB, R: root };
  const edges = [['Q', 'P'], ['Q', 'R'], ['R', 'AB'], ['R', 'C'], ['AB', 'A'], ['AB', 'B']];
  const svg = s('svg', { viewBox: '0 0 680 360', class: 'mt-svg', role: 'img', 'aria-label': 'Taproot script tree' });
  const eEls = {};
  for (const [a, b] of edges) {
    const [x1, y1] = pos[a], [x2, y2] = pos[b];
    const p = s('path', { class: 'mt-edge', d: `M${x1},${y1 + 23} C${x1},${(y1 + y2) / 2 + 10} ${x2},${(y1 + y2) / 2 - 10} ${x2},${y2 - 23}` });
    eEls[`${a}-${b}`] = p; svg.append(p);
  }
  svg.append(s('text', { x: 236, y: 74, 'font-size': 11, fill: 'var(--muted)', 'text-anchor': 'end' }, 'Q = P + t·G'), s('text', { x: 444, y: 74, 'font-size': 11, fill: 'var(--muted)', 'text-anchor': 'start' }, 't = H(P ‖ root)'));
  const nEls = {};
  for (const [k, [x, y]] of Object.entries(pos)) {
    const w = ['A', 'B', 'C'].includes(k) ? 138 : 150;
    const t1 = s('text', { class: 't1', x, y: y - 3 }, info[k][0]);
    const t2 = s('text', { class: 't2', x, y: y + 13 }, info[k][1]);
    const g = s('g', { class: 'mt-node hidden' }, s('rect', { x: x - w / 2, y: y - 23, width: w, height: 46, rx: 11 }), t1, t2);
    nEls[k] = { g, t2 };
    svg.append(g);
  }
  const panel = h('div.mt-info');
  const setState = (k, st) => {
    nEls[k].g.setAttribute('class', `mt-node ${st}`);
    if (st === 'hash') nEls[k].t2.textContent = short(bytesToHex(hashOf[k]), 6);
    else nEls[k].t2.textContent = info[k][1];
  };
  const PATHS = { A: { sib: ['B', 'C'], up: ['AB'], edges: ['AB-A', 'R-AB', 'Q-R'] }, B: { sib: ['A', 'C'], up: ['AB'], edges: ['AB-B', 'R-AB', 'Q-R'] }, C: { sib: ['AB'], up: [], edges: ['R-C', 'Q-R'] } };

  let token = 0;
  const spend = (mode) => spendInner(mode, ++token).catch(() => {});
  const spendInner = async (mode, my) => {
    Object.keys(pos).forEach((k) => setState(k, 'hidden'));
    Object.values(eEls).forEach((e) => e.classList.remove('on'));
    setState('Q', 'shown');
    const wait = (ms) => new Promise((r, j) => setTimeout(() => (my === token ? r() : j(new Error("stale"))), reducedMotion() ? 0 : ms));
    if (mode === 'none') {
      panel.replaceChildren(
        h('div', h('h5', 'On-chain now'), h('p', { style: { margin: 0 } }, 'Only the output: ', h('code', 'OP_1 <Q>'), ', address ', h('code', short(addr, 12)), '. The tree is invisible.')),
        h('div', h('h5', 'Choose a way to spend'), h('p', { style: { margin: 0 } }, 'Key path = everyone agrees. Script path = use one leaf.')));
      return;
    }
    if (mode === 'key') {
      await wait(200); setState('Q', 'used');
      panel.replaceChildren(
        h('div', h('h5', 'Witness (revealed)'), h('ul', h('li', '1 item: a 64-byte Schnorr signature for Q'))),
        h('div', h('h5', 'Still secret'), h('ul', h('li', 'That a script tree exists at all'), h('li', 'All three scripts'))));
      return;
    }
    const p = PATHS[mode];
    await wait(150); setState(mode, 'used');
    for (const sb of p.sib) { await wait(250); setState(sb, 'hash'); }
    for (const e of p.edges) { await wait(250); eEls[e].classList.add('on'); }
    for (const u of p.up) setState(u, 'shown');
    setState('R', 'shown'); await wait(200); setState('P', 'shown'); eEls['Q-P'].classList.add('on');
    const depth = p.sib.length;
    const others = Object.keys(leaves).filter((k) => k !== mode);
    panel.replaceChildren(
      h('div', h('h5', 'Witness (revealed)'), h('ul',
        h('li', 'Inputs the script needs (signatures)'),
        h('li', 'The script: ', h('code', leaves[mode].asm.replace(/<([0-9a-f]{8})[0-9a-f]+>/g, '<$1…>'))),
        h('li', `Control block: ${33 + 32 * depth} bytes = internal key P + ${depth} sibling hash${depth > 1 ? 'es' : ''}`))),
      h('div', h('h5', 'Still secret'), h('ul', ...others.map((o) => h('li', `${leaves[o].title} (${leaves[o].sub}): ${p.sib.includes(o) ? 'only its hash is revealed' : 'not even its hash, it is folded into a branch hash'}`)))));
  };
  const modes = seg([['none', 'Unspent'], ['key', 'Key path'], ['A', 'Leaf A'], ['B', 'Leaf B'], ['C', 'Leaf C']], 'none', spend);
  spend('none');
  return h('div',
    h('div', { style: { overflowX: 'auto', marginBottom: '10px' } }, modes),
    svg, panel,
    h('p', { style: { fontSize: '12.5px', color: 'var(--muted)', margin: '10px 0 0' } }, 'Hashes are real BIP 341 tagged hashes (TapLeaf, TapBranch, TapTweak) of these example scripts.'));
}
