// Base58Check, WIF, legacy addresses, Bech32/Bech32m (BIP 173 / 350).
import { concat, bytesToBig, bigToBytes, equal, hexToBytes } from './bytes.js?v=55669ac1';
import { hash256, hash160 } from './hash.js?v=55669ac1';

export const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(b) {
  let n = bytesToBig(b), s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const x of b) { if (x !== 0) break; s = '1' + s; }
  return s;
}
export function base58Decode(s) {
  let n = 0n;
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) throw new Error(`"${c}" is not a Base58 character`);
    n = n * 58n + BigInt(i);
  }
  let hex = n === 0n ? '' : n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  let lead = 0;
  for (const c of s) { if (c !== '1') break; lead++; }
  return concat(new Uint8Array(lead), hexToBytes(hex));
}
export const checksum = (b) => hash256(b).subarray(0, 4);
export const base58CheckEncode = (b) => base58Encode(concat(b, checksum(b)));
export function base58CheckDecode(s) {
  const raw = base58Decode(s);
  if (raw.length < 5) throw new Error('Too short');
  const payload = raw.subarray(0, -4), cs = raw.subarray(-4);
  const expect = checksum(payload);
  return { payload, checksum: cs, expected: expect, valid: equal(cs, expect) };
}

export const VERSION = { p2pkh: 0x00, p2sh: 0x05, wif: 0x80, testP2pkh: 0x6f, testP2sh: 0xc4, testWif: 0xef };

export const p2pkhAddress = (pub, ver = VERSION.p2pkh) => base58CheckEncode(concat(Uint8Array.of(ver), hash160(pub)));
export const p2shAddress = (script, ver = VERSION.p2sh) => base58CheckEncode(concat(Uint8Array.of(ver), hash160(script)));

export function wifEncode(d, compressed = true, ver = VERSION.wif) {
  const key = bigToBytes(d);
  return base58CheckEncode(compressed ? concat(Uint8Array.of(ver), key, Uint8Array.of(1)) : concat(Uint8Array.of(ver), key));
}
export function wifDecode(s) {
  const { payload, valid } = base58CheckDecode(s);
  if (!valid) throw new Error('Checksum mismatch');
  const compressed = payload.length === 34 && payload[33] === 1;
  return { version: payload[0], d: bytesToBig(payload.subarray(1, 33)), compressed };
}

/* ---------- Bech32 / Bech32m ---------- */
export const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
export const BECH32 = 1, BECH32M = 0x2bc830a3;

export function polymod(values) {
  let chk = 1;
  for (const v of values) {
    const b = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((b >>> i) & 1) chk ^= GEN[i];
  }
  return chk >>> 0;
}
export const hrpExpand = (hrp) => [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31));

export function bech32Checksum(hrp, data, spec) {
  const pm = polymod(hrpExpand(hrp).concat(data, [0, 0, 0, 0, 0, 0])) ^ spec;
  return Array.from({ length: 6 }, (_, i) => (pm >>> (5 * (5 - i))) & 31);
}
export function bech32Encode(hrp, data, spec) {
  return hrp + '1' + data.concat(bech32Checksum(hrp, data, spec)).map((d) => CHARSET[d]).join('');
}
export function bech32Decode(str) {
  if (str !== str.toLowerCase() && str !== str.toUpperCase()) throw new Error('Mixed case');
  str = str.toLowerCase();
  const pos = str.lastIndexOf('1');
  if (pos < 1 || pos + 7 > str.length) throw new Error('Missing separator "1" or too short');
  const hrp = str.slice(0, pos);
  const data = [];
  for (const c of str.slice(pos + 1)) {
    const d = CHARSET.indexOf(c);
    if (d < 0) throw new Error(`"${c}" is not a Bech32 character`);
    data.push(d);
  }
  const pm = polymod(hrpExpand(hrp).concat(data));
  const spec = pm === BECH32 ? 'bech32' : pm === BECH32M ? 'bech32m' : null;
  return { hrp, data: data.slice(0, -6), checksum: data.slice(-6), spec, valid: spec !== null };
}
export function convertBits(data, from, to, pad = true) {
  let acc = 0, bits = 0;
  const out = [], maxv = (1 << to) - 1;
  for (const v of data) {
    acc = (acc << from) | v; bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & maxv); }
  }
  if (pad) { if (bits) out.push((acc << (to - bits)) & maxv); }
  else if (bits >= from || ((acc << (to - bits)) & maxv)) throw new Error('Invalid padding');
  return out;
}
export function segwitEncode(program, version = 0, hrp = 'bc') {
  const data = [version].concat(convertBits(program, 8, 5));
  return bech32Encode(hrp, data, version === 0 ? BECH32 : BECH32M);
}
export function segwitDecode(addr) {
  const d = bech32Decode(addr);
  if (!d.valid) throw new Error('Checksum is wrong (a character is mistyped)');
  const version = d.data[0];
  const program = Uint8Array.from(convertBits(d.data.slice(1), 5, 8, false));
  if ((version === 0) !== (d.spec === 'bech32')) throw new Error('Wrong checksum type for this witness version');
  return { hrp: d.hrp, version, program };
}

/* ---------- decode any address ---------- */
export function decodeAddress(a) {
  a = a.trim();
  if (/^(bc|tb|bcrt)1/i.test(a)) {
    const { hrp, version, program } = segwitDecode(a);
    const type = version === 0 ? (program.length === 20 ? 'P2WPKH' : 'P2WSH') : version === 1 ? 'P2TR' : `witness v${version}`;
    return { type, hrp, version, program };
  }
  const { payload, valid } = base58CheckDecode(a);
  if (!valid) throw new Error('Checksum mismatch (a character is mistyped)');
  const v = payload[0];
  const type = v === 0 || v === 0x6f ? 'P2PKH' : v === 5 || v === 0xc4 ? 'P2SH' : 'unknown';
  return { type, version: v, program: payload.subarray(1) };
}
