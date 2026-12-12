// Script debugger: run unlocking + locking script one opcode at a time with an animated stack.
// opts: {"preset":"p2pkh"} | {"unlock":"…","lock":"…"} | {"presets":"math,hash,p2pkh"} to limit the buttons
import { h, frame, css, btn, icon, seg, status, short, reducedMotion } from '../ui/dom.js';
import { bytesToHex, hexToBytes, concat, utf8 } from '../lib/bytes.js';
import { hash160, sha256 } from '../lib/hash.js';
import { pubFromPriv, ecdsaSign, derEncode, derDecode, ecdsaVerify, pointFromBytes } from '../lib/secp256k1.js';
import { legacySighash } from '../lib/tx.js';
import { run, asmToScript, parseScript, classify, decodeNum, OP_INFO, templates } from '../lib/script.js';

css('script-debugger', `
.sd-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
.sd-presets button.on { border-color: var(--chapter); color: var(--text); background: color-mix(in srgb, var(--chapter) 14%, transparent); }
.sd-ed { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 680px) { .sd-ed { grid-template-columns: 1fr; } }
.sd-ed .textarea { min-height: 64px; font-size: 12.5px; }
.sd-ed .lab-u { color: var(--f-input); } .sd-ed .lab-l { color: var(--f-output); }
.sd-desc { font-size: 13.5px; color: var(--muted); margin: 8px 0 0; }
.sd-ops { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); margin: 14px 0; }
.sd-op { font: 600 12px/1 var(--mono); padding: 7px 9px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--oc) 40%, transparent); color: var(--oc); background: color-mix(in srgb, var(--oc) 8%, transparent); transition: all .25s var(--ease); cursor: default; }
.sd-op.unlock { --oc: var(--f-input); } .sd-op.lock { --oc: var(--f-output); } .sd-op.redeem { --oc: var(--f-script); }
.sd-op.done { opacity: .38; }
.sd-op.cur { background: var(--oc); color: var(--bg); transform: translateY(-3px) scale(1.06); box-shadow: 0 8px 20px -8px var(--oc); opacity: 1; }
.sd-op.skip { text-decoration: line-through; }
.sd-op.err { --oc: var(--bad); background: var(--bad); color: var(--bg); animation: shake .45s; }
.sd-phase { width: 100%; font: 650 10.5px/1 var(--font); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin-top: 4px; }
.sd-main { display: grid; grid-template-columns: 1fr 260px; gap: 14px; align-items: stretch; }
@media (max-width: 720px) { .sd-main { grid-template-columns: 1fr; } }
.sd-explain { padding: 14px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; min-height: 180px; }
.sd-explain .opn { font: 700 15px var(--mono); color: var(--text); }
.sd-explain .opi { color: var(--text-2); font-size: 14px; }
.sd-explain .note { font-size: 14px; color: var(--chapter); font-weight: 600; margin: 0; padding: 0; border: 0; background: none; }
.sd-explain .note::before { content: none; }
.sd-explain .counter { margin-top: auto; font: 12px var(--mono); color: var(--muted); }
.sd-stackbox h4 { margin: 0 0 6px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); display: flex; justify-content: space-between; }
.sd-stack { min-height: 180px; }
.sd-stack .stack-item { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
.sd-stack .stack-item .tag { font: 650 10px var(--font); text-transform: uppercase; letter-spacing: .06em; color: var(--muted); flex: none; }
.sd-stack .stack-item.top { border-color: var(--chapter); }
.sd-stack .stack-item.out { animation: sdOut .28s var(--ease) forwards; }
.sd-stack .empty { margin: auto; color: var(--muted); font-size: 13px; }
@keyframes sdOut { to { opacity: 0; transform: translateX(30px) scale(.9); } }
.sd-ctrl { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 14px; }
.sd-result { margin-top: 14px; }
`);

/* ---------- a fixed context transaction, so real signatures can be checked ---------- */
const CTX = {
  version: 1, locktime: 850000,
  inputs: [{ txid: bytesToHex(sha256('uco script debugger prev')), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xfffffffe, witness: [] }],
  outputs: [{ value: 49000, scriptPubKey: templates.p2pkh(hash160(pubFromPriv(0xb0bn))) }],
};
const sign = (d, scriptCode) => concat(derEncode(ecdsaSign(d, legacySighash(CTX, 0, scriptCode, 1).hash)), Uint8Array.of(1));
const checkerFor = (scriptCode) => ({
  locktime: CTX.locktime, sequence: CTX.inputs[0].sequence,
  checkSig(sig, pub) {
    try {
      const s = derDecode(sig.subarray(0, -1));
      return ecdsaVerify(s, legacySighash(CTX, 0, scriptCode, sig[sig.length - 1]).hash, pointFromBytes(pub)).ok;
    } catch { return false; }
  },
});

const KEYS = { alice: 0xa11cen, bob: 0xb0bn, carol: 0xca201n };
const PUB = Object.fromEntries(Object.entries(KEYS).map(([k, d]) => [k, bytesToHex(pubFromPriv(d))]));
const hx = (b) => `<${bytesToHex(b)}>`;

let PRESETS;
function presets() {
  if (PRESETS) return PRESETS;
  const lk = (asm) => asmToScript(asm);
  const P = {};
  P.math = { label: 'Math puzzle', unlock: '2 3', lock: 'OP_ADD 5 OP_EQUAL', desc: 'Anyone who knows two numbers that add up to 5 can spend this.' };
  P.hash = { label: 'Hash puzzle', unlock: "'satoshi'", lock: `OP_SHA256 ${hx(sha256('satoshi'))} OP_EQUAL`, desc: 'Locked to a hash. Reveal the secret word whose SHA-256 matches. (Insecure: once revealed, anyone can copy it.)' };
  {
    const lock = `${hx(hexToBytes(PUB.alice))} OP_CHECKSIG`;
    P.p2pk = { label: 'P2PK', unlock: hx(sign(KEYS.alice, lk(lock))), lock, desc: 'Pay to Public Key (2009). The lock holds Alice’s full public key; she unlocks with a signature.' };
  }
  {
    const lock = `OP_DUP OP_HASH160 ${hx(hash160(hexToBytes(PUB.alice)))} OP_EQUALVERIFY OP_CHECKSIG`;
    P.p2pkh = { label: 'P2PKH', unlock: `${hx(sign(KEYS.alice, lk(lock)))} ${hx(hexToBytes(PUB.alice))}`, lock, desc: 'Pay to Public Key Hash. A real signature over a real transaction. Change one character of the signature and watch OP_CHECKSIG fail.' };
  }
  {
    const lock = `2 ${hx(hexToBytes(PUB.alice))} ${hx(hexToBytes(PUB.bob))} ${hx(hexToBytes(PUB.carol))} 3 OP_CHECKMULTISIG`;
    const sc = lk(lock);
    P.multisig = { label: 'Multisig 2-of-3', unlock: `OP_0 ${hx(sign(KEYS.alice, sc))} ${hx(sign(KEYS.carol, sc))}`, lock, desc: 'Any 2 of Alice, Bob and Carol must sign. The leading OP_0 feeds a famous off-by-one bug in OP_CHECKMULTISIG.' };
  }
  {
    const redeem = asmToScript(`2 ${hx(hexToBytes(PUB.alice))} ${hx(hexToBytes(PUB.bob))} 2 OP_CHECKMULTISIG`);
    const lock = `OP_HASH160 ${hx(hash160(redeem))} OP_EQUAL`;
    P.p2sh = { label: 'P2SH', unlock: `OP_0 ${hx(sign(KEYS.alice, redeem))} ${hx(sign(KEYS.bob, redeem))} ${hx(redeem)}`, lock, desc: 'Pay to Script Hash. The lock is only a hash. The spender reveals the real script (a 2-of-2 multisig) and it runs as a second phase.' };
  }
  {
    const lock = `850000 OP_CHECKLOCKTIMEVERIFY OP_DROP ${hx(hexToBytes(PUB.bob))} OP_CHECKSIG`;
    P.timelock = { label: 'Timelock', unlock: hx(sign(KEYS.bob, lk(lock))), lock, desc: 'Bob can spend only from block 850,000. This transaction’s locktime is 850,000. Change the lock to 900000 and it fails.' };
  }
  {
    const lock = `OP_IF ${hx(hexToBytes(PUB.alice))} OP_ELSE ${hx(hexToBytes(PUB.bob))} OP_ENDIF OP_CHECKSIG`;
    P.ifelse = { label: 'IF / ELSE', unlock: `${hx(sign(KEYS.bob, lk(lock)))} 0`, lock, desc: 'Two spending paths. The final 0 in the unlock script picks the ELSE branch, so Bob’s key is checked.' };
  }
  PRESETS = P;
  return P;
}

// label stack items for humans
function describe(b) {
  if (b.length === 0) return ['0', 'empty'];
  if (b.length <= 4) { const n = decodeNum(b); return [String(n), b.length === 1 && b[0] === 1 ? 'true' : 'number']; }
  if (b[0] === 0x30 && b.length >= 68 && b.length <= 73) return [short(bytesToHex(b), 6), 'signature'];
  if ((b.length === 33 && (b[0] === 2 || b[0] === 3)) || (b.length === 65 && b[0] === 4)) return [short(bytesToHex(b), 6), 'pubkey'];
  if (b.length === 20) return [short(bytesToHex(b), 6), 'hash160'];
  if (b.length === 32) return [short(bytesToHex(b), 6), '32 bytes'];
  if (b.every((x) => x >= 32 && x < 127)) return [`'${new TextDecoder().decode(b)}'`, 'text'];
  return [short(bytesToHex(b), 6), `${b.length} B`];
}

export default function scriptDebugger(el, opts = {}) {
  const P = presets();
  const allowed = opts.presets ? String(opts.presets).split(',').map((x) => x.trim()).filter((k) => P[k]) : Object.keys(P);
  let presetKey = opts.preset && P[opts.preset] ? opts.preset : (opts.lock ? null : allowed[0]);
  const { body, setFoot } = frame(el, { title: 'Script debugger', sub: 'Step through Bitcoin Script one opcode at a time', icon: 'code', tag: 'Runs real Script' });

  const presetBtns = h('div.sd-presets', allowed.map((k) => h('button.btn.btn-sm', { type: 'button', 'data-k': k, on: { click: () => setPreset(k) } }, P[k].label)));
  const taU = h('textarea.textarea.mono', { spellcheck: false, rows: 3 });
  const taL = h('textarea.textarea.mono', { spellcheck: false, rows: 3 });
  const desc = h('p.sd-desc');
  const err = h('div.w-error');
  const ops = h('div.sd-ops');
  const opName = h('div.opn'), opInfo = h('div.opi'), note = h('p.note'), counter = h('div.counter');
  const stackEl = h('div.stackcol.sd-stack');
  const altInfo = h('span');
  const result = h('div.sd-result');
  const backB = btn('', () => go(idx - 1), { cls: 'btn-sm', icon: 'back', title: 'Step back' });
  const playB = btn('Play', () => togglePlay(), { cls: 'btn-primary btn-sm', icon: 'play' });
  const stepB = btn('Step', () => go(idx + 1), { cls: 'btn-sm', icon: 'step' });
  const resetB = btn('', () => { stopPlay(); go(0); }, { cls: 'btn-sm', icon: 'reset', title: 'Reset' });
  let speed = 1;
  const speedSeg = seg([[0.5, '0.5×'], [1, '1×'], [2, '2×']], 1, (v) => { speed = Number(v); });

  body.append(
    allowed.length > 1 ? presetBtns : null,
    h('div.sd-ed',
      h('div.field', h('label.lab-u', 'Unlocking script (scriptSig / witness)'), taU),
      h('div.field', h('label.lab-l', 'Locking script (scriptPubKey)'), taL)),
    desc, err, ops,
    h('div.sd-main',
      h('div.sd-explain', opName, opInfo, note, counter),
      h('div.sd-stackbox', h('h4', h('span', 'Stack'), altInfo), stackEl)),
    h('div.sd-ctrl', resetB, backB, playB, stepB, h('span.grow'), speedSeg),
    result);
  setFoot(h('span', 'Write ASM: OP_ codes, numbers, ', h('code', '<hex>'), ' pushes, or ', h('code', "'text'"), '. Edit and the trace updates.'));

  let trace = null, tokens = [], idx = 0, timer = null, shown = [];

  const setPreset = (k) => {
    presetKey = k;
    for (const b of presetBtns.children) b.classList.toggle('on', b.dataset.k === k);
    taU.value = P[k].unlock; taL.value = P[k].lock;
    desc.textContent = P[k].desc;
    build();
  };

  // Build the full trace: phase 1 = unlock + lock; phase 2 = P2SH redeem script
  const build = () => {
    stopPlay();
    err.textContent = '';
    let u, l;
    try { u = asmToScript(taU.value); taU.classList.remove('bad'); } catch (e) { taU.classList.add('bad'); err.textContent = `Unlocking script: ${e.message}`; return; }
    try { l = asmToScript(taL.value); taL.classList.remove('bad'); } catch (e) { taL.classList.add('bad'); err.textContent = `Locking script: ${e.message}`; return; }
    const nU = parseScript(u).length;
    const both = concat(u, l);
    const r1 = run(both, { checker: checkerFor(l) });
    tokens = r1.ops.map((o, i) => ({ o, cls: i < nU ? 'unlock' : 'lock' }));
    let steps = r1.steps.map((s) => ({ ...s, phase: 1 }));
    // P2SH: if the lock is HASH160 <h> EQUAL and phase 1 passed, run the revealed redeem script
    if (classify(l) === 'P2SH' && r1.ok) {
      const ru = run(u, {});
      const st = ru.steps[ru.steps.length - 1].stack;
      const redeem = st[st.length - 1];
      const off = tokens.length;
      const r2 = run(redeem, { stack: st.slice(0, -1), checker: checkerFor(redeem) });
      r2.ops.forEach((o) => tokens.push({ o, cls: 'redeem' }));
      steps = steps.slice(0, -1).concat(r2.steps.map((s, i) => ({ ...s, pc: s.pc >= 0 ? s.pc + off : s.pc, phase: 2, note: i === 0 ? 'Phase 2: the hash matched, so run the revealed redeem script on the remaining stack' : s.note })));
      trace = { ok: r2.ok, error: r2.error, steps, phase2At: off };
    } else trace = { ok: r1.ok, error: r1.error, steps, phase2At: null };
    drawOps();
    shown = [];
    stackEl.replaceChildren();
    idx = 0;
    paint();
  };

  const drawOps = () => {
    ops.replaceChildren();
    tokens.forEach((t, i) => {
      if (i === 0) ops.append(h('div.sd-phase', 'unlock'));
      if (t.cls === 'lock' && tokens[i - 1]?.cls === 'unlock') ops.append(h('div.sd-phase', 'lock'));
      if (t.cls === 'lock' && i === 0) ops.firstChild.textContent = 'lock';
      if (t.cls === 'redeem' && tokens[i - 1]?.cls !== 'redeem') ops.append(h('div.sd-phase', 'redeem script (P2SH phase 2)'));
      const o = t.o;
      const label = o.data ? (o.data.length ? `<${short(bytesToHex(o.data), 4)}>` : 'OP_0') : o.name.replace(/^OP_/, '');
      t.el = h(`span.sd-op.${t.cls}`, { title: o.data ? `push ${o.data.length} bytes: ${bytesToHex(o.data)}` : o.name }, label);
      ops.append(t.el);
    });
    if (!tokens.length) ops.append(h('span', { style: { color: 'var(--muted)', fontSize: '13px' } }, 'Empty script'));
  };

  const paint = () => {
    const steps = trace.steps;
    idx = Math.max(0, Math.min(steps.length - 1, idx));
    const st = steps[idx];
    tokens.forEach((t, i) => {
      t.el.classList.toggle('cur', i === st.pc && !st.final);
      t.el.classList.toggle('done', i < st.pc || st.final);
      t.el.classList.toggle('err', !!st.error && i === st.pc);
      t.el.classList.toggle('skip', st.exec === false && i === st.pc);
    });
    // explanation
    const tok = tokens[st.pc];
    if (st.final) { opName.textContent = st.ok ? '✓ Finished' : '✕ Finished'; opInfo.textContent = 'The script ends. It is valid only if the top stack item is true (non-zero).'; }
    else if (st.pc < 0) { opName.textContent = 'Ready'; opInfo.textContent = 'Empty stack. Press Step (or →) to run the first item.'; }
    else if (tok) {
      const o = tok.o;
      opName.textContent = o.data ? `PUSH ${o.data.length} byte${o.data.length === 1 ? '' : 's'}` : o.name;
      opInfo.textContent = o.data ? 'Data goes straight onto the stack.' : (OP_INFO[o.name] || '');
    }
    note.textContent = st.pc < 0 && !st.final ? '' : st.note || '';
    note.style.color = st.error ? 'var(--bad)' : st.final ? (st.ok ? 'var(--good)' : 'var(--bad)') : '';
    counter.textContent = `step ${idx} / ${steps.length - 1}`;
    altInfo.textContent = st.alt?.length ? `alt stack: ${st.alt.length}` : '';
    drawStack(st.stack);
    backB.disabled = idx === 0;
    stepB.disabled = idx === steps.length - 1;
    const end = idx === steps.length - 1;
    result.replaceChildren(end ? status(trace.ok, trace.ok ? 'Valid: the coins can be spent.' : `Invalid: ${trace.error}`) : '');
    if (end) stopPlay();
  };

  const drawStack = (stack) => {
    const next = stack.map((b) => bytesToHex(b));
    let common = 0;
    while (common < shown.length && common < next.length && shown[common] === next[common]) common++;
    const items = [...stackEl.querySelectorAll('.stack-item:not(.out)')];
    stackEl.querySelector('.empty')?.remove();
    items.slice(common).forEach((it) => { it.classList.add('out'); setTimeout(() => it.remove(), reducedMotion() ? 0 : 280); });
    stack.slice(common).forEach((b) => {
      const [v, tag] = describe(b);
      stackEl.append(h('div.stack-item', { title: bytesToHex(b) || '(empty)' }, h('span', v), h('span.tag', tag)));
    });
    const live = [...stackEl.querySelectorAll('.stack-item:not(.out)')];
    live.forEach((it, i) => it.classList.toggle('top', i === live.length - 1));
    if (!stack.length) stackEl.append(h('div.empty', 'empty'));
    shown = next;
  };

  const go = (i) => { idx = i; paint(); };
  const stopPlay = () => { clearInterval(timer); timer = null; playB.replaceChildren(icon('play'), 'Play'); };
  const togglePlay = () => {
    if (timer) return stopPlay();
    if (idx >= trace.steps.length - 1) go(0);
    playB.replaceChildren(icon('pause'), 'Pause');
    const tick = () => {
      if (idx >= trace.steps.length - 1) return stopPlay();
      go(idx + 1);
      clearInterval(timer);
      timer = setInterval(tick, 900 / speed);
    };
    timer = setInterval(tick, 900 / speed);
  };

  let deb;
  const onEdit = () => { for (const b of presetBtns.children) b.classList.remove('on'); clearTimeout(deb); deb = setTimeout(build, 350); };
  taU.addEventListener('input', onEdit); taL.addEventListener('input', onEdit);
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('textarea')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); go(idx + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(idx - 1); }
  });
  el.tabIndex = -1;

  if (presetKey) setPreset(presetKey);
  else { taU.value = opts.unlock || ''; taL.value = opts.lock || ''; desc.textContent = opts.desc || ''; build(); }
  return () => { stopPlay(); clearTimeout(deb); };
}

export { presets as scriptPresets };
void utf8;
