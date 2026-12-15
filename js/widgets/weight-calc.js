// SegWit lesson.
//  default view: compare the size/fee of the same payment for 4 script types.
//  data-view="tx": a real signed P2WPKH transaction, colour-coded, txid vs wtxid,
//                  plus a malleability demo (flip s → still valid, wtxid changes, txid doesn't).
import { h, frame, css, seg, out, setOut, status, btn, fmt, countTo } from '../ui/dom.js?v=55669ac1';
import { hexView, legend } from '../ui/hexview.js?v=55669ac1';
import { bytesToHex, concat } from '../lib/bytes.js?v=55669ac1';
import { sha256, hash160 } from '../lib/hash.js?v=55669ac1';
import { serializeTx, parseTx, txid, wtxid, weight, bip143Sighash } from '../lib/tx.js?v=55669ac1';
import { N, ecdsaSign, ecdsaVerify, derEncode, derDecode, pubFromPriv } from '../lib/secp256k1.js?v=55669ac1';
import { templates } from '../lib/script.js?v=55669ac1';
import { bytesToBig } from '../lib/bytes.js?v=55669ac1';

css('weight-calc', `
.wc-ctrl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 18px; }
@media (max-width: 640px) { .wc-ctrl { grid-template-columns: 1fr; } }
.wc-ctrl .field label { display: flex; justify-content: space-between; }
.wc-ctrl .field label b { color: var(--text); font-family: var(--mono); }
.wc-rows { display: grid; gap: 12px; }
.wc-row { display: grid; grid-template-columns: 150px minmax(0, 1fr) 150px; gap: 14px; align-items: center; }
@media (max-width: 640px) { .wc-row { grid-template-columns: 1fr; gap: 6px; } }
.wc-name b { display: block; color: var(--text); font-size: 14.5px; }
.wc-name span { font: 14px var(--mono); color: var(--muted); }
.wc-bar { height: 26px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); overflow: hidden; display: flex; }
.wc-bar i { display: block; height: 100%; transition: width .25s var(--ease); }
.wc-bar i.base { background: var(--accent-fill); }
.wc-bar i.wit { background: var(--f-witness); }
.wc-num { text-align: right; font: 14px/1.35 var(--mono); color: var(--text-2); }
.wc-num b { color: var(--text); font-size: 15px; }
.wc-num .save { color: var(--good); font-size: 14px; }
@media (max-width: 640px) { .wc-num { text-align: left; } }
.wc-key { display: flex; gap: 16px; font-size: 14px; color: var(--muted); margin-top: 14px; flex-wrap: wrap; }
.wc-key span::before { content: ''; display: inline-block; width: 12px; height: 12px; border-radius: var(--r); margin-right: 6px; vertical-align: -2px; }
.wc-key .k1::before { background: var(--accent-fill); } .wc-key .k2::before { background: var(--f-witness); }
.wc-tx .hex .f.dim { opacity: .18; text-decoration: line-through; }
.wc-tx .fields { max-height: 260px; overflow-y: auto; padding-right: 4px; }
.wc-ids { display: grid; gap: 10px; margin-top: 16px; }
.wc-ids .out.changed { border-color: var(--bad); color: var(--bad); }
.wc-ids .out.same { border-color: color-mix(in srgb, var(--good) 50%, var(--border)); }
.wc-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 14px; }
@media (max-width: 560px) { .wc-stats { grid-template-columns: 1fr 1fr; } }
.wc-stats div { padding: 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); text-align: center; }
.wc-stats b { display: block; font: 600 1.25rem var(--mono); color: var(--text); }
.wc-stats span { font-size: 14px; color: var(--muted); }
`);

// Typical sizes in bytes (72-byte DER signature incl. sighash byte, 33-byte compressed key).
// base = non-witness bytes (count ×4), wit = witness bytes (count ×1)
export const TYPES = [
  { id: 'p2pkh', name: 'P2PKH', prefix: '1…', inBase: 148, inWit: 0, out: 34 },        // 36 outpoint + 1 + 107 scriptSig + 4 seq
  { id: 'p2sh-p2wpkh', name: 'P2SH-P2WPKH', prefix: '3…', inBase: 64, inWit: 108, out: 32 }, // scriptSig = 23-byte redeem push; witness 1+73+34
  { id: 'p2wpkh', name: 'P2WPKH', prefix: 'bc1q…', inBase: 41, inWit: 108, out: 31 },  // empty scriptSig; witness: count, sig, key
  { id: 'p2tr', name: 'P2TR (key path)', prefix: 'bc1p…', inBase: 41, inWit: 66, out: 43 }, // witness: count + 1 + 64-byte Schnorr sig
];
export function sizeOf(t, nIn, nOut) {
  const seg = t.inWit > 0;
  const base = 10 + nIn * t.inBase + nOut * t.out; // 4 version + 1 + 1 counts + 4 locktime
  const wit = seg ? 2 + nIn * t.inWit : 0;          // marker + flag + witness
  const w = base * 4 + wit;
  return { base, wit, weight: w, vsize: Math.ceil(w / 4) };
}

export default function weightCalc(el, opts) {
  if (opts.view === 'tx') return segwitTx(el);
  const { body, setFoot } = frame(el, { title: 'Weight & fee calculator', sub: 'Move the sliders to compare four address types.' });
  const st = { nIn: 1, nOut: 2, rate: 10 };
  const slider = (key, label, min, max, unit, stops) => {
    const val = h('b');
    const r = stops ? h('input.range', { type: 'range', min: 0, max: stops.length - 1, value: stops.indexOf(st[key]) }) : h('input.range', { type: 'range', min, max, value: st[key] });
    const upd = () => { st[key] = stops ? stops[+r.value] : +r.value; val.textContent = `${st[key]}${unit}`; paint(); };
    r.addEventListener('input', upd);
    val.textContent = `${st[key]}${unit}`;
    return h('div.field', h('label', label, val), r);
  };
  const rows = TYPES.map((t) => {
    const base = h('i.base'), wit = h('i.wit');
    const vb = h('b'), fee = h('div'), save = h('div.save');
    const row = h('div.wc-row', h('div.wc-name', h('b', t.name), h('span', t.prefix)), h('div.wc-bar', base, wit), h('div.wc-num', vb, fee, save));
    return { t, row, base, wit, vb, fee, save };
  });
  body.append(
    h('div.wc-ctrl', slider('nIn', 'Inputs', 1, 10, ''), slider('nOut', 'Outputs', 1, 5, ''), slider('rate', 'Fee rate', 0, 0, ' sat/vB', [0.1, 0.2, 0.3, 0.5, 0.7, ...Array.from({ length: 100 }, (_, i) => i + 1)])),
    h('div.wc-rows', rows.map((r) => r.row)),
    h('div.wc-key', h('span.k1', 'Base bytes (weight ×4)'), h('span.k2', 'Witness bytes (weight ×1)'), h('span', 'Bar length = weight')));
  setFoot(h('span', 'Sizes use a 72-byte ECDSA signature (the worst case), a 33-byte key and a 64-byte Schnorr signature. Most wallets now make 71-byte signatures: 1 vbyte less per legacy input, ¼ vbyte per SegWit input.'));

  const paint = () => {
    const sizes = rows.map((r) => sizeOf(r.t, st.nIn, st.nOut));
    const max = Math.max(...sizes.map((s) => s.weight));
    const legacy = sizes[0];
    rows.forEach((r, k) => {
      const s = sizes[k];
      r.base.style.width = `${(s.base * 4 / max) * 100}%`;
      r.wit.style.width = `${(s.wit / max) * 100}%`;
      r.row.title = `base ${s.base} B · witness ${s.wit} B · weight ${s.weight} WU`;
      countTo(r.vb, s.vsize, { dur: 500, format: (n) => `${fmt(n)} vB` });
      r.fee.textContent = `${fmt(Math.ceil(s.vsize * st.rate))} sats fee`;
      r.save.style.color = k === 0 ? 'var(--muted)' : '';
      r.save.textContent = k === 0 ? `${fmt(s.weight)} WU` : `${Math.round((1 - s.vsize / legacy.vsize) * 100)}% cheaper`;
    });
  };
  paint();
}

/* ---------------- real SegWit transaction ---------------- */
function segwitTx(el) {
  const { body } = frame(el, { title: 'A real SegWit transaction', sub: 'Switch views, then malleate the signature.' });
  const d = bytesToBig(sha256('uco segwit demo key')) % N;
  const pub = pubFromPriv(d);
  const spk = templates.p2wpkh(hash160(pub));
  const friend = pubFromPriv(bytesToBig(sha256('friend')) % N);
  const amount = 100000;
  const tx = {
    version: 2, locktime: 0,
    inputs: [{ txid: bytesToHex(sha256('previous transaction')), vout: 1, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] }],
    outputs: [{ value: 60000, scriptPubKey: templates.p2wpkh(hash160(friend)) }, { value: 39000, scriptPubKey: spk }],
  };
  // BIP143: for P2WPKH the scriptCode is the classic P2PKH script
  const scriptCode = templates.p2pkh(hash160(pub));
  const { hash: z } = bip143Sighash(tx, 0, scriptCode, amount);
  const sig = ecdsaSign(d, z);
  const original = { r: sig.r, s: sig.s };
  let malleated = false;

  const hexBox = h('div');
  const tidOut = out(''), wtidOut = out('');
  const stats = h('div.wc-stats');
  const msg = h('div');
  let mode = 'all';

  const build = () => {
    const sg = malleated ? { r: original.r, s: N - original.s } : original;
    tx.inputs[0].witness = [concat(derEncode(sg), Uint8Array.of(1)), pub];
    const bytes = serializeTx(tx);
    const p = parseTx(bytes);
    const hv = hexView(bytes, p.fields, { showTable: true });
    if (mode === 'txid') for (const f of p.fields) if (f.group === 'segwit' || f.group === 'witness') hv.spans.get(f.key)?.classList.add('dim');
    hexBox.replaceChildren(hv);
    const t = txid(p), w = wtxid(p);
    const prevT = tidOut.dataset.v, prevW = wtidOut.dataset.v;
    tidOut.className = `out ${prevT && malleated ? (prevT === t ? 'same' : 'changed') : ''}`;
    wtidOut.className = `out ${prevW && prevW !== w ? 'changed' : ''}`;
    setOut(tidOut, t, prevT && prevT !== t); setOut(wtidOut, w, prevW && prevW !== w);
    const wt = weight(p);
    stats.replaceChildren(...[['Base bytes', wt.base], ['Witness bytes', wt.witness], ['Weight (WU)', wt.weight], ['vbytes', wt.vsize]].map(([l, v]) => h('div', h('b', fmt(v)), h('span', l))));
    const valid = ecdsaVerify(sg, bip143Sighash(p, 0, scriptCode, amount).hash, pub).ok;
    msg.replaceChildren(malleated
      ? status(valid, `Signature still ${valid ? 'valid' : 'invalid'} (s → n − s is the same signature, mathematically). The wTXID changed but the TXID did not.`)
      : status(valid, 'Signature valid.'));
  };

  const view = seg([['all', 'All bytes'], ['txid', 'Bytes hashed for the TXID']], 'all', (v) => { mode = v; build(); });
  const mall = btn('Malleate the signature', () => { malleated = !malleated; mall.lastChild.textContent = malleated ? 'Undo' : 'Malleate the signature'; build(); });
  body.append(
    h('div.row', { style: { marginBottom: '12px' } }, view, h('span.grow'), mall),
    legend(['version', 'segwit', 'count', 'input', 'output', 'script', 'witness', 'locktime']),
    h('div.wc-tx', hexBox),
    h('div.wc-ids',
      h('div.field', h('label', 'TXID = HASH256(without marker, flag, witness)'), tidOut),
      h('div.field', h('label', 'wTXID = HASH256(everything)'), wtidOut)),
    stats, h('div', { style: { marginTop: '12px' } }, msg));
  build();
}
