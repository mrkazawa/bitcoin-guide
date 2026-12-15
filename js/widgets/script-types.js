// Locking script types side by side: bytes colour-coded, ASM, address, what unlocks it.
import { h, frame, css, seg, out, fmt } from '../ui/dom.js?v=55669ac1';
import { bytesToHex, utf8 } from '../lib/bytes.js?v=55669ac1';
import { hash160, sha256 } from '../lib/hash.js?v=55669ac1';
import { pubFromPriv, xonly } from '../lib/secp256k1.js?v=55669ac1';
import { templates, parseScript, scriptToAsm, classify } from '../lib/script.js?v=55669ac1';
import { hexView } from '../ui/hexview.js?v=55669ac1';
import { addressOf } from './tx-decoder.js?v=55669ac1';

css('script-types', `
.st-tabs { overflow-x: auto; padding-bottom: 4px; margin-bottom: 14px; }
.st-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
@media (max-width: 640px) { .st-grid { grid-template-columns: 1fr; } }
.st-cell { padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); font-size: 14px; color: var(--text-2); }
.st-cell small { display: block; font-size: 14px; font-weight: 500; color: var(--muted); margin-bottom: 3px; }
.st-cell b { color: var(--text); }
.st-hex .hex { font-size: 14px; }
.st-blurb { font-size: 14px; color: var(--text-2); margin: 0 0 12px; animation: rise .2s var(--ease) both; }
.st-asm { margin-top: 10px; }
`);

const pub = pubFromPriv(0xa11cen), pub2 = pubFromPriv(0xb0bn), pub3 = pubFromPriv(0xca201n);
const ms = templates.multisig(2, [pub, pub2, pub3]);
const TYPES = {
  P2PK: { spk: templates.p2pk(pub), unlock: '<signature>', year: 2009, blurb: 'The full public key sits in the output. Simple, but long, and the key is public before you spend.' },
  P2PKH: { spk: templates.p2pkh(hash160(pub)), unlock: '<signature> <public key>', year: 2009, blurb: 'Locks to a 20-byte hash of the key. Shorter, and the key stays hidden until you spend.' },
  P2MS: { spk: ms, unlock: 'OP_0 <sig 1> <sig 2>', year: 2012, blurb: 'Bare multisig: every public key is written in the output. Rarely used now: P2SH and P2WSH hide them.' },
  P2SH: { spk: templates.p2sh(hash160(ms)), unlock: '<sigs…> <redeem script>', year: 2012, blurb: 'Locks to the hash of any script. The sender doesn’t need to know the details; the spender reveals them.' },
  P2WPKH: { spk: templates.p2wpkh(hash160(pub)), unlock: 'witness: <signature> <public key>', year: 2017, blurb: 'SegWit version 0 + a 20-byte key hash. The signature moves to the witness, which costs less.' },
  P2WSH: { spk: templates.p2wsh(sha256(ms)), unlock: 'witness: <sigs…> <witness script>', year: 2017, blurb: 'SegWit version of P2SH, with a 32-byte SHA-256 for extra security.' },
  P2TR: { spk: templates.p2tr(xonly(0xa11cen)), unlock: 'witness: <schnorr signature>  (or a script path)', year: 2021, blurb: 'Taproot: version 1 + a 32-byte tweaked key. A single key and a complex script tree look the same on chain.' },
  P2A: { spk: templates.p2a(), unlock: 'nothing: an empty witness, so anyone can spend it', year: 2024, blurb: 'Pay-to-anchor: version 1 + a 2-byte program (4e73), no key. Anyone can spend it, so either side of a deal can attach a child transaction that pays the fee (CPFP). Standard since Bitcoin Core 28 (2024).' },
  OP_RETURN: { spk: templates.opReturn(utf8('hello, bitcoin')), unlock: 'nothing: it can never be spent', year: 2014, blurb: 'Provably unspendable. Used to put data in the chain: up to 80 bytes by default until Bitcoin Core 30 (2025) raised the limit.' },
};

function fieldsFor(spk) {
  return parseScript(spk).flatMap((o, i) => {
    if (!o.data) return [{ key: `o${i}`, label: o.name, start: o.start, end: o.end, value: o.name, group: o.name === 'OP_0' || o.name.startsWith('OP_1') ? 'segwit' : 'version' }];
    const push = o.end - o.data.length;
    return [
      { key: `p${i}`, label: `push ${o.data.length}`, start: o.start, end: push, value: o.data.length, group: 'count' },
      { key: `d${i}`, label: 'data', start: push, end: o.end, value: bytesToHex(o.data), group: 'output' },
    ];
  });
}

export default function scriptTypes(el, opts = {}) {
  const { body } = frame(el, { title: 'Locking script types', sub: 'Pick a type to compare its bytes.' });
  let cur = TYPES[opts.type] ? opts.type : 'P2PKH';
  const view = h('div');
  body.append(h('div.st-tabs', seg(Object.keys(TYPES).map((k) => [k, k]), cur, (v) => { cur = v; draw(); })), view);
  const draw = () => {
    const t = TYPES[cur];
    const a = addressOf(t.spk);
    view.replaceChildren(
      h('p.st-blurb', t.blurb),
      h('div.st-hex', hexView(t.spk, fieldsFor(t.spk), { showTable: false })),
      h('div.st-asm', out(scriptToAsm(t.spk))),
      h('div.st-grid',
        h('div.st-cell', h('small', 'Size'), h('b', `${fmt(t.spk.length)} bytes`), ` · ${classify(t.spk)}`),
        h('div.st-cell', h('small', 'Unlock with'), h('span.mono', { style: { fontSize: '14px' } }, t.unlock)),
        h('div.st-cell', h('small', `Address · since ${t.year}`), h('span.mono', { style: { fontSize: '14px', wordBreak: 'break-all' } }, a || 'none'))));
  };
  draw();
}
