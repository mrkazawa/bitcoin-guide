// Bitcoin Script: opcodes, parse/serialize, and a step-by-step interpreter.
import { bytesToHex, hexToBytes, concat, equal, uintLE, utf8 } from './bytes.js?v=55669ac1';
import { sha256, ripemd160, hash160, hash256 } from './hash.js?v=55669ac1';
import { ecdsaVerify, derDecode, pointFromBytes, schnorrVerify } from './secp256k1.js?v=55669ac1';

export const OP = {
  OP_0: 0x00, OP_PUSHDATA1: 0x4c, OP_PUSHDATA2: 0x4d, OP_PUSHDATA4: 0x4e, OP_1NEGATE: 0x4f,
  OP_1: 0x51, OP_2: 0x52, OP_3: 0x53, OP_4: 0x54, OP_5: 0x55, OP_6: 0x56, OP_7: 0x57, OP_8: 0x58,
  OP_9: 0x59, OP_10: 0x5a, OP_11: 0x5b, OP_12: 0x5c, OP_13: 0x5d, OP_14: 0x5e, OP_15: 0x5f, OP_16: 0x60,
  OP_NOP: 0x61, OP_IF: 0x63, OP_NOTIF: 0x64, OP_ELSE: 0x67, OP_ENDIF: 0x68, OP_VERIFY: 0x69, OP_RETURN: 0x6a,
  OP_TOALTSTACK: 0x6b, OP_FROMALTSTACK: 0x6c, OP_IFDUP: 0x73, OP_DEPTH: 0x74, OP_DROP: 0x75, OP_DUP: 0x76,
  OP_NIP: 0x77, OP_OVER: 0x78, OP_PICK: 0x79, OP_ROLL: 0x7a, OP_ROT: 0x7b, OP_SWAP: 0x7c, OP_TUCK: 0x7d,
  OP_2DROP: 0x6d, OP_2DUP: 0x6e, OP_3DUP: 0x6f, OP_SIZE: 0x82, OP_EQUAL: 0x87, OP_EQUALVERIFY: 0x88,
  OP_1ADD: 0x8b, OP_1SUB: 0x8c, OP_NEGATE: 0x8f, OP_ABS: 0x90, OP_NOT: 0x91, OP_0NOTEQUAL: 0x92,
  OP_ADD: 0x93, OP_SUB: 0x94, OP_BOOLAND: 0x9a, OP_BOOLOR: 0x9b, OP_NUMEQUAL: 0x9c, OP_NUMEQUALVERIFY: 0x9d,
  OP_NUMNOTEQUAL: 0x9e, OP_LESSTHAN: 0x9f, OP_GREATERTHAN: 0xa0, OP_LESSTHANOREQUAL: 0xa1,
  OP_GREATERTHANOREQUAL: 0xa2, OP_MIN: 0xa3, OP_MAX: 0xa4, OP_WITHIN: 0xa5,
  OP_RIPEMD160: 0xa6, OP_SHA1: 0xa7, OP_SHA256: 0xa8, OP_HASH160: 0xa9, OP_HASH256: 0xaa,
  OP_CODESEPARATOR: 0xab, OP_CHECKSIG: 0xac, OP_CHECKSIGVERIFY: 0xad, OP_CHECKMULTISIG: 0xae,
  OP_CHECKMULTISIGVERIFY: 0xaf, OP_CHECKLOCKTIMEVERIFY: 0xb1, OP_CHECKSEQUENCEVERIFY: 0xb2, OP_CHECKSIGADD: 0xba,
};
export const OPNAME = Object.fromEntries(Object.entries(OP).map(([k, v]) => [v, k]));
OPNAME[0x00] = 'OP_0';

export const OP_INFO = {
  OP_0: 'Push an empty array (= 0 / false).',
  OP_DUP: 'Duplicate the top item.',
  OP_HASH160: 'Replace the top item with RIPEMD160(SHA256(item)).',
  OP_HASH256: 'Replace the top item with SHA256(SHA256(item)).',
  OP_SHA256: 'Replace the top item with SHA256(item).',
  OP_RIPEMD160: 'Replace the top item with RIPEMD160(item).',
  OP_EQUAL: 'Pop two items; push 1 if they are byte-for-byte equal, else 0.',
  OP_EQUALVERIFY: 'Like OP_EQUAL, then fail the script unless the result is true.',
  OP_VERIFY: 'Pop the top item; fail unless it is true.',
  OP_CHECKSIG: 'Pop a public key and a signature; push 1 if the signature is valid for this transaction.',
  OP_CHECKSIGVERIFY: 'OP_CHECKSIG then OP_VERIFY.',
  OP_CHECKMULTISIG: 'Pop n keys and m signatures; push 1 if every signature matches a key, in order.',
  OP_ADD: 'Pop a and b; push a + b.', OP_SUB: 'Pop a and b; push a - b.',
  OP_1ADD: 'Add 1 to the top item.', OP_1SUB: 'Subtract 1 from the top item.',
  OP_NUMEQUAL: 'Pop two numbers; push 1 if equal.', OP_NUMEQUALVERIFY: 'OP_NUMEQUAL then OP_VERIFY.',
  OP_LESSTHAN: 'Pop a, b; push 1 if a < b.', OP_GREATERTHAN: 'Pop a, b; push 1 if a > b.',
  OP_DROP: 'Remove the top item.', OP_2DROP: 'Remove the top two items.',
  OP_SWAP: 'Swap the top two items.', OP_OVER: 'Copy the second item to the top.',
  OP_ROT: 'Move the third item to the top.', OP_2DUP: 'Duplicate the top two items.',
  OP_NIP: 'Remove the second item.', OP_TUCK: 'Copy the top item below the second.',
  OP_SIZE: 'Push the byte length of the top item (keeps the item).',
  OP_NOT: 'Push 1 if the top item is 0, else 0.', OP_DEPTH: 'Push the number of items on the stack.',
  OP_IF: 'Pop the top item; run the next branch only if it is true.', OP_NOTIF: 'Run the next branch only if the top item is false.',
  OP_ELSE: 'Switch to the other branch.', OP_ENDIF: 'End of the IF block.',
  OP_RETURN: 'Fail immediately. Used to mark an output as unspendable data.',
  OP_CHECKLOCKTIMEVERIFY: 'Fail unless the transaction locktime is at least the top item.',
  OP_CHECKSEQUENCEVERIFY: 'Fail unless the input sequence enforces at least this relative delay.',
  OP_TOALTSTACK: 'Move the top item to the alt stack.', OP_FROMALTSTACK: 'Move the top alt-stack item back.',
  OP_1NEGATE: 'Push -1.', OP_MIN: 'Push the smaller of two numbers.', OP_MAX: 'Push the larger of two numbers.',
  OP_BOOLAND: 'Push 1 if both numbers are non-zero.', OP_BOOLOR: 'Push 1 if either number is non-zero.',
  OP_WITHIN: 'Push 1 if x is in [min, max).', OP_NOP: 'Do nothing.',
};

/* ---------- numbers (minimal little-endian sign-magnitude) ---------- */
export function encodeNum(n) {
  n = BigInt(n);
  if (n === 0n) return new Uint8Array(0);
  const neg = n < 0n; let a = neg ? -n : n;
  const out = [];
  while (a > 0n) { out.push(Number(a & 0xffn)); a >>= 8n; }
  if (out[out.length - 1] & 0x80) out.push(neg ? 0x80 : 0);
  else if (neg) out[out.length - 1] |= 0x80;
  return Uint8Array.from(out);
}
export function decodeNum(b) {
  if (b.length === 0) return 0n;
  let n = 0n;
  for (let i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(i === b.length - 1 ? b[i] & 0x7f : b[i]);
  return b[b.length - 1] & 0x80 ? -n : n;
}
export const isTrue = (b) => {
  for (let i = 0; i < b.length; i++) if (b[i] !== 0) return !(i === b.length - 1 && b[i] === 0x80);
  return false;
};

/* ---------- parse / serialize ---------- */
// An op is { op: number, name, data?: Uint8Array, start, end } (byte offsets in the script)
export function parseScript(bytes) {
  if (typeof bytes === 'string') bytes = hexToBytes(bytes);
  const ops = [];
  let i = 0;
  while (i < bytes.length) {
    const start = i, op = bytes[i++];
    let len = -1;
    if (op >= 1 && op <= 75) len = op;
    else if (op === 0x4c) { len = bytes[i]; i += 1; }
    else if (op === 0x4d) { len = bytes[i] | (bytes[i + 1] << 8); i += 2; }
    else if (op === 0x4e) { len = bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24); i += 4; }
    if (len >= 0) {
      if (i + len > bytes.length) throw new Error('Push goes past the end of the script');
      ops.push({ op, name: `PUSH ${len}`, data: bytes.slice(i, i + len), start, end: i + len });
      i += len;
    } else ops.push({ op, name: OPNAME[op] || `OP_UNKNOWN_${op.toString(16)}`, start, end: i });
  }
  return ops;
}

export function pushData(data) {
  const n = data.length;
  if (n === 0) return Uint8Array.of(0);
  if (n === 1 && data[0] >= 1 && data[0] <= 16) return Uint8Array.of(0x50 + data[0]);
  if (n <= 75) return concat(Uint8Array.of(n), data);
  if (n <= 255) return concat(Uint8Array.of(0x4c, n), data);
  return concat(Uint8Array.of(0x4d), uintLE(n, 2), data);
}

// ASM like: OP_DUP OP_HASH160 <89ab...> OP_EQUALVERIFY OP_CHECKSIG  ("<...>" or bare hex or numbers)
export function asmToScript(asm) {
  const parts = asm.trim().split(/\s+/).filter(Boolean);
  const out = [];
  for (let p of parts) {
    const up = p.toUpperCase();
    const name = up.startsWith('OP_') ? up : 'OP_' + up;
    if (p.startsWith('<') && p.endsWith('>')) p = p.slice(1, -1);
    else if (OP[name] !== undefined) { out.push(Uint8Array.of(OP[name])); continue; }
    else if (/^'.*'$/.test(p)) { out.push(pushData(utf8(p.slice(1, -1)))); continue; }
    else if (/^-?\d+$/.test(p) && p.length < 8) {
      const n = BigInt(p);
      if (n === 0n) out.push(Uint8Array.of(0));
      else if (n === -1n) out.push(Uint8Array.of(0x4f));
      else if (n >= 1n && n <= 16n) out.push(Uint8Array.of(0x50 + Number(n)));
      else out.push(pushData(encodeNum(n)));
      continue;
    }
    if (!/^([0-9a-f]{2})*$/i.test(p)) throw new Error(`Unknown word "${p}"`);
    const d = hexToBytes(p);
    out.push(d.length === 1 && d[0] >= 1 && d[0] <= 16 ? concat(Uint8Array.of(1), d) : pushData(d));
  }
  return concat(...out);
}

export function scriptToAsm(bytes) {
  return parseScript(bytes).map((o) => (o.data ? (o.data.length ? `<${bytesToHex(o.data)}>` : 'OP_0') : o.name)).join(' ');
}

/* ---------- templates ---------- */
export const templates = {
  p2pk: (pub) => concat(pushData(pub), Uint8Array.of(OP.OP_CHECKSIG)),
  p2pkh: (h160) => concat(Uint8Array.of(OP.OP_DUP, OP.OP_HASH160), pushData(h160), Uint8Array.of(OP.OP_EQUALVERIFY, OP.OP_CHECKSIG)),
  p2sh: (h160) => concat(Uint8Array.of(OP.OP_HASH160), pushData(h160), Uint8Array.of(OP.OP_EQUAL)),
  p2wpkh: (h160) => concat(Uint8Array.of(0), pushData(h160)),
  p2wsh: (h256) => concat(Uint8Array.of(0), pushData(h256)),
  p2tr: (x32) => concat(Uint8Array.of(OP.OP_1), pushData(x32)),
  multisig: (m, pubs) => concat(Uint8Array.of(0x50 + m), ...pubs.map(pushData), Uint8Array.of(0x50 + pubs.length, OP.OP_CHECKMULTISIG)),
  p2a: () => Uint8Array.of(OP.OP_1, 2, 0x4e, 0x73), // pay-to-anchor: witness v1, 2-byte program 4e73, no key
  opReturn: (data) => concat(Uint8Array.of(OP.OP_RETURN), pushData(data)),
};

export function classify(script) {
  if (typeof script === 'string') script = hexToBytes(script);
  const s = script, n = s.length;
  if (n === 25 && s[0] === 0x76 && s[1] === 0xa9 && s[2] === 20 && s[23] === 0x88 && s[24] === 0xac) return 'P2PKH';
  if (n === 23 && s[0] === 0xa9 && s[1] === 20 && s[22] === 0x87) return 'P2SH';
  if (n === 22 && s[0] === 0 && s[1] === 20) return 'P2WPKH';
  if (n === 34 && s[0] === 0 && s[1] === 32) return 'P2WSH';
  if (n === 34 && s[0] === 0x51 && s[1] === 32) return 'P2TR';
  if (n === 4 && s[0] === 0x51 && s[1] === 2 && s[2] === 0x4e && s[3] === 0x73) return 'P2A';
  if ((n === 35 && s[0] === 33) || (n === 67 && s[0] === 65)) if (s[n - 1] === 0xac) return 'P2PK';
  if (n > 0 && s[0] === 0x6a) return 'OP_RETURN';
  if (n > 0 && s[n - 1] === 0xae) return 'P2MS';
  return 'non-standard';
}

/* ---------- interpreter ---------- */
// checker: { checkSig(sig, pub, scriptCode) -> bool, locktime?, sequence? }
// Returns { ok, error, steps: [{ pc, op, stack, alt, note, exec }] }
export function run(scriptBytes, { stack: initStack = [], checker = {}, maxSteps = 500 } = {}) {
  const ops = parseScript(scriptBytes);
  const stack = initStack.map((x) => Uint8Array.from(x));
  const alt = [];
  const cond = []; // execution flags for IF/ELSE
  const steps = [];
  const snap = (pc, note, exec = true) => steps.push({ pc, op: ops[pc], stack: stack.map((x) => x.slice()), alt: alt.map((x) => x.slice()), note, exec });
  const fail = (pc, msg) => { snap(pc, msg); steps[steps.length - 1].error = true; return { ok: false, error: msg, steps, ops }; };
  const need = (k, pc) => { if (stack.length < k) throw new Error(`Needs ${k} item(s) on the stack`); };
  const num = (b) => { if (b.length > 4) throw new Error('Number longer than 4 bytes'); return decodeNum(b); };

  snap(-1, 'Start', true);
  for (let pc = 0; pc < ops.length; pc++) {
    if (steps.length > maxSteps) return fail(pc, 'Too many steps');
    const o = ops[pc];
    const executing = cond.every(Boolean);
    try {
      if (o.op >= 0x63 && o.op <= 0x68) {
        if (o.op === OP.OP_IF || o.op === OP.OP_NOTIF) {
          let v = false;
          if (executing) { need(1); v = isTrue(stack.pop()); if (o.op === OP.OP_NOTIF) v = !v; }
          cond.push(v);
          snap(pc, executing ? (v ? 'Condition true: run this branch' : 'Condition false: skip to ELSE/ENDIF') : 'Skipped');
        } else if (o.op === OP.OP_ELSE) {
          if (!cond.length) throw new Error('ELSE without IF');
          cond[cond.length - 1] = !cond[cond.length - 1];
          snap(pc, 'Switch branch');
        } else if (o.op === OP.OP_ENDIF) {
          if (!cond.length) throw new Error('ENDIF without IF');
          cond.pop(); snap(pc, 'End of IF');
        }
        continue;
      }
      if (!executing) { snap(pc, 'Skipped (inside a false branch)', false); continue; }
      if (o.data) { stack.push(o.data); snap(pc, o.data.length ? `Push ${o.data.length} bytes` : 'Push empty (0)'); continue; }
      const op = o.op;
      if (op === OP.OP_0) { stack.push(new Uint8Array(0)); snap(pc, 'Push 0'); continue; }
      if (op === OP.OP_1NEGATE) { stack.push(encodeNum(-1)); snap(pc, 'Push -1'); continue; }
      if (op >= OP.OP_1 && op <= OP.OP_16) { stack.push(encodeNum(op - 0x50)); snap(pc, `Push ${op - 0x50}`); continue; }
      let note = OP_INFO[o.name] || '';
      switch (op) {
        case OP.OP_NOP: break;
        case OP.OP_VERIFY: need(1); if (!isTrue(stack.pop())) return fail(pc, 'VERIFY failed: top item is false'); break;
        case OP.OP_RETURN: return fail(pc, 'OP_RETURN: this output can never be spent');
        case OP.OP_TOALTSTACK: need(1); alt.push(stack.pop()); break;
        case OP.OP_FROMALTSTACK: if (!alt.length) throw new Error('Alt stack is empty'); stack.push(alt.pop()); break;
        case OP.OP_IFDUP: need(1); if (isTrue(stack.at(-1))) stack.push(stack.at(-1)); break;
        case OP.OP_DEPTH: stack.push(encodeNum(stack.length)); break;
        case OP.OP_DROP: need(1); stack.pop(); break;
        case OP.OP_2DROP: need(2); stack.pop(); stack.pop(); break;
        case OP.OP_DUP: need(1); stack.push(stack.at(-1)); break;
        case OP.OP_2DUP: need(2); stack.push(stack.at(-2), stack.at(-2)); break;
        case OP.OP_3DUP: need(3); stack.push(stack.at(-3), stack.at(-3), stack.at(-3)); break;
        case OP.OP_NIP: need(2); stack.splice(-2, 1); break;
        case OP.OP_OVER: need(2); stack.push(stack.at(-2)); break;
        case OP.OP_PICK: case OP.OP_ROLL: {
          need(2); const n = Number(num(stack.pop())); need(n + 1);
          const item = stack[stack.length - 1 - n];
          if (op === OP.OP_ROLL) stack.splice(stack.length - 1 - n, 1);
          stack.push(item); break;
        }
        case OP.OP_ROT: need(3); stack.push(stack.splice(-3, 1)[0]); break;
        case OP.OP_SWAP: need(2); stack.push(stack.splice(-2, 1)[0]); break;
        case OP.OP_TUCK: need(2); stack.splice(-2, 0, stack.at(-1)); break;
        case OP.OP_SIZE: need(1); stack.push(encodeNum(stack.at(-1).length)); break;
        case OP.OP_EQUAL: case OP.OP_EQUALVERIFY: {
          need(2); const b = stack.pop(), a = stack.pop(); const eq = equal(a, b);
          if (op === OP.OP_EQUALVERIFY) { if (!eq) return fail(pc, 'EQUALVERIFY failed: the two items are different'); note = 'Items are equal, continue'; }
          else { stack.push(eq ? encodeNum(1) : new Uint8Array(0)); note = eq ? 'Equal: push 1' : 'Not equal: push 0'; }
          break;
        }
        case OP.OP_1ADD: case OP.OP_1SUB: case OP.OP_NEGATE: case OP.OP_ABS: case OP.OP_NOT: case OP.OP_0NOTEQUAL: {
          need(1); let a = num(stack.pop());
          a = op === OP.OP_1ADD ? a + 1n : op === OP.OP_1SUB ? a - 1n : op === OP.OP_NEGATE ? -a : op === OP.OP_ABS ? (a < 0n ? -a : a) : op === OP.OP_NOT ? BigInt(a === 0n) : BigInt(a !== 0n);
          stack.push(encodeNum(a)); break;
        }
        case OP.OP_ADD: case OP.OP_SUB: case OP.OP_BOOLAND: case OP.OP_BOOLOR: case OP.OP_NUMEQUAL: case OP.OP_NUMEQUALVERIFY:
        case OP.OP_NUMNOTEQUAL: case OP.OP_LESSTHAN: case OP.OP_GREATERTHAN: case OP.OP_LESSTHANOREQUAL:
        case OP.OP_GREATERTHANOREQUAL: case OP.OP_MIN: case OP.OP_MAX: {
          need(2); const b = num(stack.pop()), a = num(stack.pop());
          const r = {
            [OP.OP_ADD]: a + b, [OP.OP_SUB]: a - b, [OP.OP_BOOLAND]: BigInt(a !== 0n && b !== 0n), [OP.OP_BOOLOR]: BigInt(a !== 0n || b !== 0n),
            [OP.OP_NUMEQUAL]: BigInt(a === b), [OP.OP_NUMEQUALVERIFY]: BigInt(a === b), [OP.OP_NUMNOTEQUAL]: BigInt(a !== b),
            [OP.OP_LESSTHAN]: BigInt(a < b), [OP.OP_GREATERTHAN]: BigInt(a > b), [OP.OP_LESSTHANOREQUAL]: BigInt(a <= b),
            [OP.OP_GREATERTHANOREQUAL]: BigInt(a >= b), [OP.OP_MIN]: a < b ? a : b, [OP.OP_MAX]: a > b ? a : b,
          }[op];
          if (op === OP.OP_NUMEQUALVERIFY) { if (!r) return fail(pc, 'NUMEQUALVERIFY failed'); }
          else stack.push(encodeNum(r));
          note = `${a} and ${b} → ${op === OP.OP_NUMEQUALVERIFY ? 'equal, continue' : r}`;
          break;
        }
        case OP.OP_WITHIN: { need(3); const mx = num(stack.pop()), mn = num(stack.pop()), x = num(stack.pop()); stack.push(encodeNum(BigInt(x >= mn && x < mx))); break; }
        case OP.OP_RIPEMD160: need(1); stack.push(ripemd160(stack.pop())); break;
        case OP.OP_SHA256: need(1); stack.push(sha256(stack.pop())); break;
        case OP.OP_HASH160: need(1); stack.push(hash160(stack.pop())); break;
        case OP.OP_HASH256: need(1); stack.push(hash256(stack.pop())); break;
        case OP.OP_CODESEPARATOR: break;
        case OP.OP_CHECKSIG: case OP.OP_CHECKSIGVERIFY: {
          need(2); const pub = stack.pop(), sig = stack.pop();
          const ok = sig.length > 0 && !!checker.checkSig?.(sig, pub, scriptBytes);
          if (op === OP.OP_CHECKSIGVERIFY) { if (!ok) return fail(pc, 'CHECKSIGVERIFY failed: bad signature'); note = 'Signature valid, continue'; }
          else { stack.push(ok ? encodeNum(1) : new Uint8Array(0)); note = ok ? 'Signature is valid: push 1' : 'Signature is NOT valid: push 0'; }
          break;
        }
        case OP.OP_CHECKMULTISIG: case OP.OP_CHECKMULTISIGVERIFY: {
          need(1); const n = Number(num(stack.pop())); need(n); const pubs = [];
          for (let i = 0; i < n; i++) pubs.unshift(stack.pop());
          need(1); const m = Number(num(stack.pop())); need(m); const sigs = [];
          for (let i = 0; i < m; i++) sigs.unshift(stack.pop());
          need(1); stack.pop(); // the famous off-by-one dummy element
          let ki = 0, ok = true;
          for (const sg of sigs) {
            while (ki < pubs.length && !checker.checkSig?.(sg, pubs[ki], scriptBytes)) ki++;
            if (ki >= pubs.length) { ok = false; break; }
            ki++;
          }
          if (op === OP.OP_CHECKMULTISIGVERIFY) { if (!ok) return fail(pc, 'CHECKMULTISIGVERIFY failed'); }
          else stack.push(ok ? encodeNum(1) : new Uint8Array(0));
          note = `${m}-of-${n}: ${ok ? 'all signatures match, push 1' : 'signatures do not match, push 0'} (also pops one extra dummy item)`;
          break;
        }
        case OP.OP_CHECKLOCKTIMEVERIFY: {
          need(1); const t = num(stack.at(-1));
          const lt = BigInt(checker.locktime ?? 0);
          if (lt < t) return fail(pc, `Locktime ${lt} is earlier than required ${t}`);
          note = `Locktime ${lt} ≥ ${t}: OK (item stays on the stack)`; break;
        }
        case OP.OP_CHECKSEQUENCEVERIFY: {
          need(1); const t = num(stack.at(-1));
          const sq = BigInt(checker.sequence ?? 0xffffffff);
          if (sq < t) return fail(pc, `Sequence ${sq} is lower than required ${t}`);
          note = `Relative delay ${sq} ≥ ${t}: OK`; break;
        }
        default: return fail(pc, `${o.name} is disabled or not supported here`);
      }
      snap(pc, note);
    } catch (e) {
      return fail(pc, e.message);
    }
  }
  if (cond.length) return fail(ops.length - 1, 'Unbalanced IF/ENDIF');
  const ok = stack.length > 0 && isTrue(stack.at(-1));
  steps.push({ pc: ops.length, stack: stack.map((x) => x.slice()), alt: [], note: ok ? 'Top of stack is true: VALID' : 'Top of stack is false or empty: INVALID', final: true, ok });
  return { ok, error: ok ? null : 'Script finished, but the top item is not true', steps, ops };
}

// Helper checker for ECDSA given a precomputed sighash function
export function ecdsaChecker(sighashFn) {
  return {
    checkSig(sig, pub) {
      try {
        const hashType = sig[sig.length - 1];
        const s = derDecode(sig.subarray(0, -1));
        return ecdsaVerify(s, sighashFn(hashType), pointFromBytes(pub)).ok;
      } catch { return false; }
    },
  };
}

export { schnorrVerify };
