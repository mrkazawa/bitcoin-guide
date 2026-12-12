// BIP 44/49/84/86 vectors for "abandon x11 about", same address formulas as the widgets.
import { readFileSync } from 'node:fs';
import * as hd from '../site/js/lib/hd.js';
import * as enc from '../site/js/lib/encoding.js';
import * as ec from '../site/js/lib/secp256k1.js';
import { hash160, taggedHash } from '../site/js/lib/hash.js';
import { concat, bytesToHex, hexToBytes, bigToBytes, bytesToBig } from '../site/js/lib/bytes.js';
hd.setWordlist(readFileSync('site/data/bip39-english.txt', 'utf8').trim().split(/\s+/));
let f = 0; const eq = (n, a, b) => { if (a !== b) { f++; console.log('FAIL', n, '\n ', a, '\n ', b); } else console.log('ok', n); };
const r = hd.entropyToMnemonic(new Uint8Array(16));
eq('zeros → abandon…about', r.words.join(' '), 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
const m = hd.masterFromSeed(hd.mnemonicToSeed(r.words.join(' ')));
const pub = (p) => hd.derivePath(m, p).at(-1).publicKey;
const tr = (pk) => { const P = ec.liftX(ec.pointFromBytes(pk).x); const t = bytesToBig(taggedHash('TapTweak', bigToBytes(P.x))); return enc.segwitEncode(bigToBytes(ec.add(P, ec.mul(t)).x), 1); };
eq('bip44', enc.p2pkhAddress(pub("m/44'/0'/0'/0/0")), '1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA');
eq('bip49', enc.p2shAddress(concat(Uint8Array.of(0, 20), hash160(pub("m/49'/0'/0'/0/0")))), '37VucYSaXLCAsxYyAPfbSi9eh4iEcbShgf');
eq('bip84', enc.segwitEncode(hash160(pub("m/84'/0'/0'/0/0"))), 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
eq('bip86', tr(pub("m/86'/0'/0'/0/0")), 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr');
process.exit(f ? 1 : 0);
