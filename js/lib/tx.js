// Transactions and block headers: parse with byte ranges (for the colour-coded
// hex viewer), serialize, txid/wtxid, weight, legacy + BIP143 signature hashes.
import { bytesToHex, hexToBytes, concat, uintLE, readUintLE, varint, readVarint, reverse } from './bytes.js?v=55669ac1';
import { hash256, sha256 } from './hash.js?v=55669ac1';

// Field list: [{ key, label, start, end, value, group, info }]
export function parseTx(hex) {
  const b = typeof hex === 'string' ? hexToBytes(hex) : hex;
  let o = 0;
  const fields = [];
  const f = (key, label, size, value, group, info) => {
    fields.push({ key, label, start: o, end: o + size, value, group, info });
    o += size;
  };
  const tx = { version: 0, inputs: [], outputs: [], locktime: 0, segwit: false };
  tx.version = readUintLE(b, o, 4);
  f('version', 'Version', 4, tx.version, 'version', 'Transaction format version (little-endian).');
  if (b[o] === 0x00 && b[o + 1] === 0x01) {
    tx.segwit = true;
    f('marker', 'Marker', 1, 0, 'segwit', '0x00 means "this transaction has witness data".');
    f('flag', 'Flag', 1, 1, 'segwit', 'Must be 0x01.');
  }
  let vi = readVarint(b, o);
  f('incount', 'Input count', vi.size, vi.value, 'count', 'How many inputs (varint).');
  for (let i = 0; i < vi.value; i++) {
    const inp = {};
    inp.txid = bytesToHex(reverse(b.subarray(o, o + 32)));
    f(`in${i}.txid`, `Input ${i} · TXID`, 32, inp.txid, 'input', 'The transaction that created the coin being spent. Stored in reverse byte order.');
    inp.vout = readUintLE(b, o, 4);
    f(`in${i}.vout`, `Input ${i} · VOUT`, 4, inp.vout, 'input', 'Which output of that transaction (0 = first).');
    const sl = readVarint(b, o);
    f(`in${i}.slen`, `Input ${i} · ScriptSig size`, sl.size, sl.value, 'input', 'Length of the unlocking script in bytes.');
    inp.scriptSig = b.slice(o, o + sl.value);
    f(`in${i}.script`, `Input ${i} · ScriptSig`, sl.value, bytesToHex(inp.scriptSig), 'script', 'Unlocking script: proves the right to spend (e.g. a signature, or signature + public key).');
    inp.sequence = readUintLE(b, o, 4);
    f(`in${i}.seq`, `Input ${i} · Sequence`, 4, inp.sequence, 'input', '0xffffffff = final. Lower values can set a relative timelock (and once signalled RBF).');
    inp.witness = [];
    tx.inputs.push(inp);
  }
  const vo = readVarint(b, o);
  f('outcount', 'Output count', vo.size, vo.value, 'count', 'How many outputs (varint).');
  for (let i = 0; i < vo.value; i++) {
    const out = {};
    out.value = Number(readUintLE(b, o, 8));
    f(`out${i}.value`, `Output ${i} · Amount`, 8, out.value, 'output', 'Amount in satoshis (8 bytes, little-endian). 1 BTC = 100,000,000 sats.');
    const sl = readVarint(b, o);
    f(`out${i}.slen`, `Output ${i} · ScriptPubKey size`, sl.size, sl.value, 'output', 'Length of the locking script.');
    out.scriptPubKey = b.slice(o, o + sl.value);
    f(`out${i}.script`, `Output ${i} · ScriptPubKey`, sl.value, bytesToHex(out.scriptPubKey), 'script', 'Locking script: the condition someone must meet to spend this output.');
    tx.outputs.push(out);
  }
  if (tx.segwit) {
    for (let i = 0; i < tx.inputs.length; i++) {
      const n = readVarint(b, o);
      f(`wit${i}.count`, `Witness ${i} · Items`, n.size, n.value, 'witness', 'Number of witness items for this input.');
      for (let j = 0; j < n.value; j++) {
        const l = readVarint(b, o);
        f(`wit${i}.${j}.len`, `Witness ${i}.${j} · Size`, l.size, l.value, 'witness', 'Length of this witness item.');
        const item = b.slice(o, o + l.value);
        f(`wit${i}.${j}`, `Witness ${i}.${j}`, l.value, bytesToHex(item), 'witness', j === 0 && n.value === 2 ? 'Signature (DER + sighash byte).' : n.value === 2 ? 'Public key.' : 'Witness item.');
        tx.inputs[i].witness.push(item);
      }
    }
  }
  tx.locktime = readUintLE(b, o, 4);
  f('locktime', 'Locktime', 4, tx.locktime, 'locktime', '0 = no lock. Below 500,000,000 it is a block height, otherwise a Unix time.');
  if (o !== b.length) throw new Error(`Extra bytes at the end (${b.length - o})`);
  tx.fields = fields;
  tx.bytes = b;
  return tx;
}

export function serializeTx(tx, { witness = true } = {}) {
  const seg = witness && tx.inputs.some((i) => i.witness && i.witness.length);
  const parts = [uintLE(tx.version, 4)];
  if (seg) parts.push(Uint8Array.of(0, 1));
  parts.push(varint(tx.inputs.length));
  for (const i of tx.inputs) parts.push(reverse(hexToBytes(i.txid)), uintLE(i.vout, 4), varint(i.scriptSig.length), i.scriptSig, uintLE(i.sequence ?? 0xffffffff, 4));
  parts.push(varint(tx.outputs.length));
  for (const out of tx.outputs) parts.push(uintLE(out.value, 8), varint(out.scriptPubKey.length), out.scriptPubKey);
  if (seg) for (const i of tx.inputs) {
    const w = i.witness || [];
    parts.push(varint(w.length));
    for (const item of w) parts.push(varint(item.length), item);
  }
  parts.push(uintLE(tx.locktime ?? 0, 4));
  return concat(...parts);
}

export const txid = (tx) => bytesToHex(reverse(hash256(serializeTx(tx, { witness: false }))));
export const wtxid = (tx) => bytesToHex(reverse(hash256(serializeTx(tx))));

export function weight(tx) {
  const base = serializeTx(tx, { witness: false }).length;
  const total = serializeTx(tx).length;
  const w = base * 3 + total;
  return { base, total, witness: total - base, weight: w, vsize: Math.ceil(w / 4) };
}

export const SIGHASH = { ALL: 1, NONE: 2, SINGLE: 3, ANYONECANPAY: 0x80 };

// Legacy signature hash (SIGHASH_ALL only, plus NONE/SINGLE basics). Returns { preimage, hash }.
export function legacySighash(tx, index, scriptCode, hashType = 1) {
  const copy = {
    version: tx.version, locktime: tx.locktime,
    inputs: tx.inputs.map((inp, i) => ({ ...inp, witness: [], scriptSig: i === index ? scriptCode : new Uint8Array(0) })),
    outputs: tx.outputs.slice(),
  };
  const base = hashType & 0x1f;
  if (base === SIGHASH.NONE) { copy.outputs = []; copy.inputs.forEach((x, i) => { if (i !== index) x.sequence = 0; }); }
  if (base === SIGHASH.SINGLE) {
    copy.outputs = copy.outputs.slice(0, index + 1).map((o, i) => (i < index ? { value: 0xffffffffffffffffn, scriptPubKey: new Uint8Array(0) } : o));
    copy.inputs.forEach((x, i) => { if (i !== index) x.sequence = 0; });
  }
  if (hashType & SIGHASH.ANYONECANPAY) copy.inputs = [copy.inputs[index]];
  const preimage = concat(serializeTx(copy, { witness: false }), uintLE(hashType, 4));
  return { preimage, hash: hash256(preimage) };
}

// BIP143 (SegWit v0) signature hash, SIGHASH_ALL
export function bip143Sighash(tx, index, scriptCode, amount, hashType = 1) {
  const prevouts = concat(...tx.inputs.map((i) => concat(reverse(hexToBytes(i.txid)), uintLE(i.vout, 4))));
  const seqs = concat(...tx.inputs.map((i) => uintLE(i.sequence ?? 0xffffffff, 4)));
  const outs = concat(...tx.outputs.map((o) => concat(uintLE(o.value, 8), varint(o.scriptPubKey.length), o.scriptPubKey)));
  const inp = tx.inputs[index];
  const parts = {
    version: uintLE(tx.version, 4),
    hashPrevouts: hash256(prevouts),
    hashSequence: hash256(seqs),
    outpoint: concat(reverse(hexToBytes(inp.txid)), uintLE(inp.vout, 4)),
    scriptCode: concat(varint(scriptCode.length), scriptCode),
    amount: uintLE(amount, 8),
    sequence: uintLE(inp.sequence ?? 0xffffffff, 4),
    hashOutputs: hash256(outs),
    locktime: uintLE(tx.locktime, 4),
    hashType: uintLE(hashType, 4),
  };
  const preimage = concat(...Object.values(parts));
  return { parts, preimage, hash: hash256(preimage) };
}

/* ---------- block header ---------- */
export function parseHeader(hex) {
  const b = typeof hex === 'string' ? hexToBytes(hex) : hex;
  if (b.length !== 80) throw new Error('A block header is exactly 80 bytes');
  const fields = [
    { key: 'version', label: 'Version', start: 0, end: 4, value: readUintLE(b, 0, 4), group: 'version', info: 'Block version. Since 2016 (BIP 9) its bits also signal soft-fork readiness.' },
    { key: 'prev', label: 'Previous block hash', start: 4, end: 36, value: bytesToHex(reverse(b.subarray(4, 36))), group: 'input', info: 'Hash of the block before this one. This is the "chain". Reversed byte order.' },
    { key: 'merkle', label: 'Merkle root', start: 36, end: 68, value: bytesToHex(reverse(b.subarray(36, 68))), group: 'output', info: 'One hash that commits to every transaction in the block.' },
    { key: 'time', label: 'Time', start: 68, end: 72, value: readUintLE(b, 68, 4), group: 'locktime', info: 'Unix timestamp chosen by the miner (seconds since 1970).' },
    { key: 'bits', label: 'Bits', start: 72, end: 76, value: readUintLE(b, 72, 4), group: 'count', info: 'Compact encoding of the target. The block hash must be below the target.' },
    { key: 'nonce', label: 'Nonce', start: 76, end: 80, value: readUintLE(b, 76, 4), group: 'script', info: 'The number miners change to search for a valid hash.' },
  ];
  return { fields, bytes: b, hash: blockHash(b) };
}
export const blockHash = (header) => bytesToHex(reverse(hash256(header)));

export function bitsToTarget(bits) {
  const exp = BigInt(bits >>> 24), mant = BigInt(bits & 0x007fffff);
  return exp <= 3n ? mant >> (8n * (3n - exp)) : mant << (8n * (exp - 3n));
}
export function targetToBits(target) {
  let hex = target.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  let size = hex.length / 2;
  let mant = parseInt(hex.slice(0, 6).padEnd(6, '0'), 16);
  if (mant & 0x800000) { mant >>= 8; size++; }
  return ((size << 24) | mant) >>> 0;
}
export const MAX_TARGET = bitsToTarget(0x1d00ffff);
export const difficulty = (bits) => Number(MAX_TARGET * 1000000n / bitsToTarget(bits)) / 1e6;

export function merkleRoot(txidsHexBE) {
  let level = txidsHexBE.map((h) => reverse(hexToBytes(h)));
  if (!level.length) throw new Error('No transactions');
  const levels = [level];
  while (level.length > 1) {
    if (level.length % 2) level = level.concat([level[level.length - 1]]);
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(hash256(concat(level[i], level[i + 1])));
    level = next;
    levels.push(level);
  }
  return { root: bytesToHex(reverse(level[0])), levels: levels.map((l) => l.map((x) => bytesToHex(reverse(x)))) };
}

export { sha256 };
