// Chapter 3 widget logic (no DOM): Taproot tweak (BIP 86 vector), wrapped segwit.
globalThis.document = undefined;
const { hexToBytes, bytesToHex } = await import('../site/js/lib/bytes.js');
const enc = await import('../site/js/lib/encoding.js');
const { hash160 } = await import('../site/js/lib/hash.js');
const { concat } = await import('../site/js/lib/bytes.js');
const { taggedHash } = await import('../site/js/lib/hash.js');
const ec = await import('../site/js/lib/secp256k1.js');
let f = 0; const eq = (n, a, b) => { if (a !== b) { f++; console.log('FAIL', n, '\n ', a, '\n ', b); } else console.log('ok', n); };
// same math as taprootOutputKey in address-pipeline.js (that file imports ui/dom.js, needs a browser)
const tweak = (pub) => { const P = ec.liftX(ec.pointFromBytes(pub).x); const t = ec.mod(BigInt('0x' + bytesToHex(taggedHash('TapTweak', ec.bigToBytes ? ec.bigToBytes(P.x) : hexToBytes(P.x.toString(16).padStart(64,'0'))))), ec.N); return ec.add(P, ec.mul(t)).x.toString(16).padStart(64, '0'); };
const out = tweak(hexToBytes('02cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115'));
eq('bip86 output key', out, 'a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c');
eq('bip86 address', enc.segwitEncode(hexToBytes(out), 1), 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr');
const pub1 = ec.pubFromPriv(1n);
eq('p2sh-p2wpkh(1)', enc.p2shAddress(concat(Uint8Array.of(0, 20), hash160(pub1))), '3JvL6Ymt8MVWiCNHC7oWU6nLeHNJKLZGLN');
process.exit(f ? 1 : 0);
