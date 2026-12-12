// Pure-logic checks for the ch4b widgets (signing, segwit, taproot).
import { sha256, hash160, taggedHash } from '../site/js/lib/hash.js';
import { bytesToBig, bigToBytes, concat } from '../site/js/lib/bytes.js';
import * as ec from '../site/js/lib/secp256k1.js';
import * as T from '../site/js/lib/tx.js';
import { templates } from '../site/js/lib/script.js';
let f = 0; const eq = (n, a, b) => { if (a !== b) { f++; console.log('FAIL', n, a, b); } else console.log('ok', n); };
// naive aggregation verifies as plain BIP340 (100 random runs)
let okAll = true;
for (let i = 0; i < 100; i++) {
  let a = bytesToBig(sha256('a' + i)) % ec.N, b = bytesToBig(sha256('b' + i)) % ec.N;
  let P = ec.add(ec.mul(a), ec.mul(b));
  if (P.y & 1n) { a = ec.N - a; b = ec.N - b; P = ec.add(ec.mul(a), ec.mul(b)); }
  let ka = bytesToBig(sha256('ka' + i)) % ec.N, kb = bytesToBig(sha256('kb' + i)) % ec.N;
  let R = ec.add(ec.mul(ka), ec.mul(kb));
  if (R.y & 1n) { ka = ec.N - ka; kb = ec.N - kb; R = ec.add(ec.mul(ka), ec.mul(kb)); }
  const m = sha256('m'), Px = bigToBytes(P.x), Rx = bigToBytes(R.x);
  const e = ec.mod(bytesToBig(taggedHash('BIP0340/challenge', Rx, Px, m)), ec.N);
  const s = ec.mod(ka + kb + e * (a + b), ec.N);
  if (!ec.schnorrVerify(Px, m, concat(Rx, bigToBytes(s)))) okAll = false;
}
eq('aggregation x100', okAll, true);
// high-S malleation: still valid, txid same, wtxid differs
const d = bytesToBig(sha256('uco segwit demo key')) % ec.N, pub = ec.pubFromPriv(d);
const tx = { version: 2, locktime: 0, inputs: [{ txid: 'ab'.repeat(32), vout: 1, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] }], outputs: [{ value: 60000, scriptPubKey: templates.p2wpkh(hash160(pub)) }] };
const sc = templates.p2pkh(hash160(pub));
const z = T.bip143Sighash(tx, 0, sc, 100000).hash, sg = ec.ecdsaSign(d, z);
tx.inputs[0].witness = [concat(ec.derEncode(sg), Uint8Array.of(1)), pub];
const t1 = T.txid(tx), w1 = T.wtxid(tx);
const hi = { r: sg.r, s: ec.N - sg.s };
tx.inputs[0].witness[0] = concat(ec.derEncode(hi), Uint8Array.of(1));
eq('high-S valid', ec.ecdsaVerify(hi, z, pub).ok, true);
eq('txid same', T.txid(tx), t1);
eq('wtxid differs', T.wtxid(tx) !== w1, true);
// typical P2WPKH 1-in-1-out: weight-calc says base 10+41+31=82, wit 2+108=110 (with 72-byte sig)
const wt = T.weight(T.parseTx(T.serializeTx(tx)));
console.log('real 1-in-1-out p2wpkh', wt, '(widget estimate base 82, witness 110)');
process.exit(f ? 1 : 0);
