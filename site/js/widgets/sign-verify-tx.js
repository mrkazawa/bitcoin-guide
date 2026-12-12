// Signing lesson: step through the verification of Satoshi's real 2009 signature
// (block 170), then sign your own transaction and try to tamper with it.
import { h, frame, btn, seg, css, out, status, scramble, confetti, icon, short } from '../ui/dom.js';
import { hexView, legend } from '../ui/hexview.js';
import { hexToBytes, bytesToHex, bigToHex, randomBytes, bytesToBig, concat } from '../lib/bytes.js';
import { hash160 } from '../lib/hash.js';
import { parseTx, legacySighash, serializeTx } from '../lib/tx.js';
import { N, pointFromBytes, ecdsaVerify, ecdsaSign, derEncode, derDecode, pubFromPriv, validPriv } from '../lib/secp256k1.js';
import { parseScript, pushData, templates, run, ecdsaChecker } from '../lib/script.js';
import { p2pkhAddress } from '../lib/encoding.js';
import { DATA } from '../lib/data.js';

css('sign-verify-tx', `
.svt-steps { display: flex; gap: 6px; margin-bottom: 16px; overflow-x: auto; padding-bottom: 4px; }
.svt-steps button { flex: 1 0 auto; min-width: 34px; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-2); color: var(--muted); font-size: 12.5px; font-weight: 600; cursor: pointer; transition: all .25s var(--ease); white-space: nowrap; }
.svt-steps button .n { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-3); font: 700 11px/1 var(--mono); transition: all .25s; }
.svt-steps button.done .n { background: var(--good); color: var(--bg); }
.svt-steps button.on { border-color: var(--chapter); color: var(--text); background: color-mix(in srgb, var(--chapter) 10%, var(--bg-2)); }
.svt-steps button.on .n { background: var(--chapter); color: var(--bg); }
.svt-steps button .t { display: none; }
.svt-steps button.on .t { display: inline; }
.svt-stage { min-height: 300px; }
.svt-stage > * { animation: rise .45s var(--ease) both; }
.svt-stage > *:nth-child(2) { animation-delay: .06s; } .svt-stage > *:nth-child(3) { animation-delay: .12s; } .svt-stage > *:nth-child(4) { animation-delay: .18s; } .svt-stage > *:nth-child(5) { animation-delay: .24s; }
.svt-h { font-weight: 700; color: var(--text); font-size: 1.05rem; margin: 0 0 6px; }
.svt-p { color: var(--text-2); font-size: 14.5px; margin: 0 0 14px; }
.svt-cut { text-decoration: line-through; text-decoration-color: var(--bad); text-decoration-thickness: 2px; animation: svtcut 1.6s var(--ease) .4s both; }
@keyframes svtcut { to { opacity: .25; filter: grayscale(1); } }
.svt-new { box-shadow: 0 0 0 2px var(--fc); background: color-mix(in srgb, var(--fc) 22%, transparent) !important; animation: pop .5s var(--spring) .2s both; }
.svt-box { padding: 12px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); max-height: 240px; overflow-y: auto; }
.svt-arrow { display: flex; align-items: center; justify-content: center; gap: 10px; color: var(--muted); font: 600 13px var(--mono); margin: 10px 0; }
.svt-arrow svg { width: 18px; height: 18px; transform: rotate(90deg); color: var(--chapter); }
.svt-der { display: flex; flex-wrap: wrap; gap: 6px; }
.svt-der .svt-sg { display: grid; gap: 3px; text-align: center; padding: 0; border: 0; background: none; }
.svt-der .svt-sg .b { font: 13px/1.5 var(--mono); padding: 4px 6px; border-radius: 6px; color: var(--fc); background: color-mix(in srgb, var(--fc) 12%, transparent); border: 1px solid color-mix(in srgb, var(--fc) 35%, transparent); word-break: break-all; max-width: 100%; }
.svt-der .svt-sg small { font-size: 10.5px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.svt-der .wide { flex: 1 1 220px; }
.svt-eq { display: grid; gap: 8px; }
.svt-eq .row { display: grid; grid-template-columns: 70px minmax(0,1fr); gap: 10px; align-items: center; animation: rise .4s var(--ease) both; }
.svt-eq .row b { font: 700 14px var(--mono); color: var(--chapter); }
.svt-match { font: 13px/1.6 var(--mono); word-break: break-all; padding: 8px 11px; border-radius: 9px; background: var(--bg-2); border: 1px solid var(--border); }
.svt-match i { font-style: normal; transition: color .2s, background .2s; border-radius: 2px; }
.svt-match i.ok { color: var(--good); background: var(--good-soft); }
.svt-bytes { font: 12.5px/1.9 var(--mono); word-break: break-all; padding: 10px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); max-height: 220px; overflow-y: auto; user-select: none; }
.svt-bytes span { padding: 2px 1px; border-radius: 3px; cursor: pointer; color: var(--fc); transition: background .15s, color .15s; }
.svt-bytes span:hover { background: var(--fc); color: var(--bg); }
.svt-bytes span.flip { background: var(--bad); color: var(--bg); animation: shake .4s; }
.svt-lab { display: grid; gap: 14px; }
`);

export default function signVerifyTx(el) {
  const { body } = frame(el, { title: 'Verify a real signature', sub: 'Satoshi → Hal Finney, block 170, 12 January 2009', icon: 'pen', tag: 'Real data' });
  const pane = h('div');
  const tabs = seg([['verify', 'Verify Satoshi’s signature'], ['sign', 'Sign your own']], 'verify', (v) => show(v));
  body.append(h('div', { style: { marginBottom: '16px' } }, tabs), pane);
  let cleanup = null;
  const show = (v) => { pane.replaceChildren(v === 'verify' ? verifyTab() : signTab()); };
  show('verify');
  return () => cleanup?.();
}

/* ======================= Verify Satoshi ======================= */
function verifyTab() {
  const tx = parseTx(DATA.tx170);
  const prevScript = hexToBytes(DATA.block9Script);
  const sigFull = parseScript(tx.inputs[0].scriptSig)[0].data;
  const pubBytes = parseScript(prevScript)[0].data;
  const { preimage, hash: z } = legacySighash(tx, 0, prevScript, 1);
  const copy = parseTx(preimage.subarray(0, -4));
  const der = derDecode(sigFull.subarray(0, -1));
  const Q = pointFromBytes(pubBytes);
  const v = ecdsaVerify(der, z, Q);

  const STEPS = [
    ['The transaction', s0], ['Remove scriptSig', s1], ['Insert old script', s2], ['Add sighash type', s3],
    ['Hash it → z', s4], ['Unpack r and s', s5], ['Compute R', s6], ['Compare', s7],
  ];
  let i = 0;
  const nav = h('div.svt-steps');
  const stage = h('div.svt-stage');
  const back = btn('Back', () => go(i - 1), { icon: 'left' });
  const next = btn('Next', () => go(i + 1), { cls: 'btn-primary', icon: 'right' });
  const counter = h('span.grow', { style: { color: 'var(--muted)', fontSize: '13px' } });
  STEPS.forEach(([t], j) => nav.append(h('button', { type: 'button', on: { click: () => go(j) } }, h('span.n', j), h('span.t', t))));

  function go(j) {
    i = Math.max(0, Math.min(STEPS.length - 1, j));
    [...nav.children].forEach((b, k) => { b.className = k === i ? 'on' : k < i ? 'done' : ''; });
    nav.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    stage.replaceChildren(...STEPS[i][1]());
    back.disabled = i === 0;
    next.disabled = i === STEPS.length - 1;
    counter.textContent = `Step ${i} of ${STEPS.length - 1}`;
  }

  const view = (t, fields, mark) => {
    const hv = hexView(t.bytes || t, fields, { showTable: false });
    for (const [key, cls] of mark) hv.spans.get(key)?.classList.add(cls);
    return h('div.svt-box', hv);
  };

  function s0() {
    return [
      h('p.svt-h', 'A real transaction from 2009'),
      h('p.svt-p', { html: 'Input 0 spends 50 BTC that Satoshi mined in block 9. Its <b>scriptSig</b> (amber, highlighted) holds Satoshi’s signature. We’ll check that signature exactly the way every node does.' }),
      legend(['version', 'count', 'input', 'script', 'output', 'locktime']),
      view(tx, tx.fields, [['in0.script', 'svt-new']]),
    ];
  }
  function s1() {
    return [
      h('p.svt-h', '1 · Remove the signature'),
      h('p.svt-p', 'A signature can’t sign itself. So the signed message is the transaction with every scriptSig emptied.'),
      view(tx, tx.fields, [['in0.script', 'svt-cut'], ['in0.slen', 'svt-cut']]),
    ];
  }
  function s2() {
    return [
      h('p.svt-h', '2 · Put the old locking script in its place'),
      h('p.svt-p', { html: 'In the empty slot of the input being signed, insert the <b>scriptPubKey of the coin being spent</b>: block 9’s output, <code>&lt;Satoshi’s public key&gt; OP_CHECKSIG</code>. The size byte changes from 0x48 to 0x43.' }),
      view(copy, copy.fields, [['in0.script', 'svt-new'], ['in0.slen', 'svt-new']]),
    ];
  }
  function s3() {
    const fields = [...copy.fields, { key: 'ht', label: 'Sighash type', start: preimage.length - 4, end: preimage.length, value: 1, group: 'witness' }];
    return [
      h('p.svt-h', '3 · Append the sighash type'),
      h('p.svt-p', { html: 'The last byte of the signature is <code>01</code> = <b>SIGHASH_ALL</b>: “I sign all inputs and all outputs”. It is appended as 4 bytes, little-endian: <code>01000000</code>.' }),
      view(preimage, fields, [['ht', 'svt-new']]),
    ];
  }
  function s4() {
    const zEl = h('div.out.big.accent', '…');
    setTimeout(() => scramble(zEl, bytesToHex(z), { dur: 900 }), 250);
    return [
      h('p.svt-h', '4 · Hash it twice'),
      h('p.svt-p', { html: 'HASH256 (SHA-256 twice) of those bytes gives the number <b>z</b>: the message that was actually signed.' }),
      h('div.out', short(bytesToHex(preimage), 40)),
      h('div.svt-arrow', icon('right'), 'SHA-256( SHA-256( … ) )'),
      h('div.field', h('label', 'z (the message hash)'), zEl),
    ];
  }
  function s5() {
    const sig = sigFull;
    const b = (hex, label, group, wide) => h(`div.svt-sg${wide ? '.wide' : ''}`, { class: `f-${group}` }, h('span.b', hex), h('small', label));
    const rStart = 4, sStart = 4 + der.rLen + 2;
    const hx = (a, e) => bytesToHex(sig.subarray(a, e));
    return [
      h('p.svt-h', '5 · Unpack the signature'),
      h('p.svt-p', { html: 'The signature is DER-encoded: two numbers, <b>r</b> and <b>s</b>, each with a type byte (02) and a length. The final byte is the sighash type.' }),
      h('div.svt-der',
        b(hx(0, 1), 'sequence', 'count'), b(hx(1, 2), `length ${sig[1]}`, 'count'),
        b(hx(2, 3), 'int', 'version'), b(hx(3, 4), `${der.rLen} B`, 'version'), b(hx(rStart, rStart + der.rLen), 'r', 'input', true),
        b(hx(sStart - 2, sStart - 1), 'int', 'version'), b(hx(sStart - 1, sStart), `${der.sLen} B`, 'version'), b(hx(sStart, sStart + der.sLen), 's', 'output', true),
        b(hx(sig.length - 1, sig.length), 'ALL', 'witness')),
      h('dl.kv', { style: { marginTop: '16px' } }, h('dt', 'r'), h('dd', out(bigToHex(der.r))), h('dt', 's'), h('dd', out(bigToHex(der.s)))),
    ];
  }
  function s6() {
    const rows = [
      ['Q', 'Satoshi’s public key (from block 9)', short(bytesToHex(pubBytes), 20)],
      ['w', 's⁻¹ mod n', bigToHex(v.w)],
      ['u1', 'z · w mod n', bigToHex(v.u1)],
      ['u2', 'r · w mod n', bigToHex(v.u2)],
      ['R', 'u1·G + u2·Q (a curve point)', `x = ${bigToHex(v.X.x)}`],
    ];
    return [
      h('p.svt-h', '6 · Do the ECDSA math'),
      h('p.svt-p', { html: 'With only public data (z, r, s and the public key Q), compute a point R on the curve. Only someone who knew the private key could have chosen an s that makes this work.' }),
      h('div.svt-eq', rows.map(([k, d, val], j) => h('div.row', { style: { animationDelay: `${0.15 + j * 0.18}s` } }, h('b', k), h('div', h('div', { style: { fontSize: '12.5px', color: 'var(--muted)', marginBottom: '3px' } }, d), out(val))))),
    ];
  }
  function s7() {
    const rx = bigToHex(v.X.x % N), r = bigToHex(der.r);
    const a = h('div.svt-match'), b = h('div.svt-match');
    const ca = [...rx].map((c) => h('i', c)), cb = [...r].map((c) => h('i', c));
    a.append(...ca); b.append(...cb);
    const st = h('div');
    let k = 0;
    const tick = () => {
      for (let n = 0; n < 2 && k < ca.length; n++, k++) { ca[k].classList.add('ok'); cb[k].classList.add('ok'); }
      if (k < ca.length) setTimeout(tick, 18);
      else {
        st.replaceChildren(status(v.ok, v.ok ? 'R.x equals r: the signature is VALID. Satoshi signed this in January 2009, and your browser just proved it.' : 'Mismatch: invalid signature'));
        if (v.ok) { const rr = st.getBoundingClientRect(); confetti(rr.left + rr.width / 2, rr.top); }
      }
    };
    setTimeout(tick, 400);
    return [
      h('p.svt-h', '7 · Compare'),
      h('p.svt-p', 'The signature is valid if the x-coordinate of R (mod n) equals r.'),
      h('div.field', h('label', 'R.x mod n'), a),
      h('div.field', { style: { marginTop: '10px' } }, h('label', 'r from the signature'), b),
      h('div', { style: { marginTop: '14px' } }, st),
    ];
  }

  const root = h('div', nav, stage, h('div.row', { style: { marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '14px' } }, back, counter, next));
  go(0);
  return root;
}

/* ======================= Sign your own ======================= */
function signTab() {
  const keyOut = h('div'), info = h('div'), result = h('div.svt-lab');
  let d, pub, spk, tx, signedBytes, flipped;
  const prevValue = 100000;

  const newKey = () => {
    do { d = bytesToBig(randomBytes(32)); } while (!validPriv(d));
    pub = pubFromPriv(d);
    spk = templates.p2pkh(hash160(pub));
    let friend; do { friend = bytesToBig(randomBytes(32)); } while (!validPriv(friend));
    const fpub = pubFromPriv(friend);
    tx = {
      version: 2, locktime: 0,
      inputs: [{ txid: bytesToHex(randomBytes(32)), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xffffffff, witness: [] }],
      outputs: [{ value: 99000, scriptPubKey: templates.p2pkh(hash160(fpub)) }],
    };
    keyOut.replaceChildren(h('dl.kv',
      h('dt', 'Private key'), h('dd', out(bigToHex(d))),
      h('dt', 'Your address'), h('dd', out(p2pkhAddress(pub))),
      h('dt', 'Payment'), h('dd', { style: { color: 'var(--text-2)', fontSize: '14px' } }, `Spend your 100,000-sat coin: send 99,000 sats to ${p2pkhAddress(fpub)} (1,000 sats fee).`)));
    result.replaceChildren(h('p.svt-p', { style: { margin: 0 } }, 'Not signed yet. Press “Sign”.'));
    signedBytes = null;
  };

  const sign = () => {
    const unsigned = { ...tx, inputs: tx.inputs.map((x) => ({ ...x, scriptSig: new Uint8Array(0) })) };
    const { hash: z } = legacySighash(unsigned, 0, spk, 1);
    const sg = ecdsaSign(d, z);
    const sigb = concat(derEncode(sg), Uint8Array.of(1));
    unsigned.inputs[0].scriptSig = concat(pushData(sigb), pushData(pub));
    signedBytes = serializeTx(unsigned);
    flipped = signedBytes.slice();
    const fields = parseTx(signedBytes).fields;
    const groupAt = new Array(signedBytes.length);
    const labelAt = new Array(signedBytes.length);
    for (const f of fields) for (let k = f.start; k < f.end; k++) { groupAt[k] = f.group; labelAt[k] = f.label; }
    const grid = h('div.svt-bytes');
    const st = h('div');
    const spans = [...signedBytes].map((byte, k) => h('span', {
      class: `f-${groupAt[k]}`, title: labelAt[k],
      on: { click: () => {
        flipped[k] ^= 0x01;
        spans[k].textContent = flipped[k].toString(16).padStart(2, '0');
        spans[k].classList.toggle('flip', flipped[k] !== signedBytes[k]);
        check(st, `You changed a byte in “${labelAt[k]}”.`);
      } },
    }, byte.toString(16).padStart(2, '0')));
    grid.append(...spans);
    result.replaceChildren(
      h('dl.kv', h('dt', 'z (sighash)'), h('dd', out(bytesToHex(z))), h('dt', 'Signature'), h('dd', out(bytesToHex(sigb)))),
      h('div', h('div.label', { style: { marginBottom: '6px' } }, 'Signed transaction: click any byte to flip one bit'), grid),
      st,
      h('div.row', btn('Undo all changes', () => sign(), { cls: 'btn-sm', icon: 'reset' })),
    );
    check(st, 'Untouched transaction.');
  };

  const check = (st, prefix) => {
    const r = verifyBytes(flipped, spk);
    const changed = flipped.some((x, k) => x !== signedBytes[k]);
    st.replaceChildren(status(r.ok, r.ok ? `${changed ? prefix + ' ' : ''}Signature VALID: nodes would accept this.` : `${prefix} ${r.msg}`));
    if (!r.ok) st.firstChild.classList.add('shake');
  };

  newKey();
  return h('div.stack',
    h('p.svt-p', { style: { margin: 0 } }, 'Make a key, sign a payment, then change any byte. Watch the signature break.'),
    keyOut,
    h('div.row', btn('Sign', sign, { cls: 'btn-primary', icon: 'pen' }), btn('New key', newKey, { icon: 'shuffle' })),
    result);
}

function verifyBytes(b, spk) {
  let tx;
  try { tx = parseTx(b); } catch (e) { return { ok: false, msg: `The bytes no longer form a valid transaction (${e.message}).` }; }
  try {
    const ops = parseScript(tx.inputs[0].scriptSig);
    if (ops.some((o) => !o.data)) return { ok: false, msg: 'The scriptSig is no longer push-only data.' };
    const checker = ecdsaChecker((ht) => legacySighash(tx, 0, spk, ht).hash);
    const r = run(spk, { stack: ops.map((o) => o.data), checker });
    if (r.ok) return { ok: true };
    if (/top item/.test(r.error)) return { ok: false, msg: 'OP_CHECKSIG says NO: the signature doesn’t match the changed transaction.' };
    return { ok: false, msg: `Script failed: ${r.error}.` };
  } catch (e) { return { ok: false, msg: e.message }; }
}


