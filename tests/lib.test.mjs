// Run: docker run --rm -v "$PWD":/w -w /w node:24-alpine node tests/lib.test.mjs
import { bytesToHex as hx, hexToBytes, utf8, reverse } from '../site/js/lib/bytes.js';
import { sha256, sha512, ripemd160, hash160, hmacSha256, hmacSha512, pbkdf2Sha512, taggedHash } from '../site/js/lib/hash.js';
import * as ec from '../site/js/lib/secp256k1.js';
import * as enc from '../site/js/lib/encoding.js';
import * as sc from '../site/js/lib/script.js';
import * as T from '../site/js/lib/tx.js';
import { DATA } from '../site/js/lib/data.js';
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (String(got).toLowerCase() === String(want).toLowerCase()) pass++;
  else { fail++; console.log(`FAIL ${name}\n  got  ${got}\n  want ${want}`); }
};

// hashes vs node:crypto on random inputs of many lengths
for (let len of [0, 1, 3, 55, 56, 63, 64, 65, 111, 112, 127, 128, 129, 300, 1000]) {
  const m = randomBytes(len);
  eq(`sha256 ${len}`, hx(sha256(m)), createHash('sha256').update(m).digest('hex'));
  eq(`sha512 ${len}`, hx(sha512(m)), createHash('sha512').update(m).digest('hex'));
  eq(`ripemd ${len}`, hx(ripemd160(m)), createHash('ripemd160').update(m).digest('hex'));
  eq(`hmac256 ${len}`, hx(hmacSha256(m.subarray(0, 20), m)), createHmac('sha256', m.subarray(0, 20)).update(m).digest('hex'));
  eq(`hmac512 ${len}`, hx(hmacSha512(m, m)), createHmac('sha512', m).update(m).digest('hex'));
}
eq('ripemd abc', hx(ripemd160('abc')), '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc');
eq('pbkdf2', hx(pbkdf2Sha512('pw', 'salt', 50)), pbkdf2Sync('pw', 'salt', 50, 64, 'sha512').toString('hex'));

// keys
const pub1 = ec.pubFromPriv(1n);
eq('pub(1)', hx(pub1), '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798');
eq('addr(1) c', enc.p2pkhAddress(pub1), '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH');
eq('addr(1) u', enc.p2pkhAddress(ec.pubFromPriv(1n, false)), '1EHNa6Q4Jz2uvNExL497mE43ikXhwF6kZm');
eq('wif(1) c', enc.wifEncode(1n), 'KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn');
eq('wif(1) u', enc.wifEncode(1n, false), '5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf');
eq('wif decode', enc.wifDecode('KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn').d, 1n);
eq('bech32 p2wpkh', enc.segwitEncode(hash160(pub1)), 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4');
eq('bech32 decode', hx(enc.segwitDecode('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4').program), '751e76e8199196d454941c45d1b3a323f1433bd6');
eq('bech32m vector', enc.bech32Decode('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0').spec, 'bech32m');
eq('bech32 bad', enc.bech32Decode('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5').valid, false);
eq('p2sh addr', enc.decodeAddress('3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy').type, 'P2SH');
eq('mul vs add', JSON.stringify(ec.mul(3n), (k, v) => typeof v === 'bigint' ? v.toString() : v), JSON.stringify(ec.add(ec.add(ec.G, ec.G), ec.G), (k, v) => typeof v === 'bigint' ? v.toString() : v));
eq('n*G = inf', ec.mul(ec.N - 1n) && ec.add(ec.mul(ec.N - 1n), ec.G), null);
eq('decompress', hx(ec.pointToBytes(ec.pointFromBytes(ec.pubFromPriv(12345n)), false)), hx(ec.pubFromPriv(12345n, false)));

// ECDSA RFC6979 vector (privkey 1, "Satoshi Nakamoto")
const h = sha256('Satoshi Nakamoto');
const sig = ec.ecdsaSign(1n, h);
eq('rfc6979 k', sig.k.toString(16), '8f8a276c19f4149656b280621e358cce24f5f52542772691ee69063b74f15d15');
eq('ecdsa der', hx(ec.derEncode(sig)), '3045022100934b1ea10a4b3c1757e2b0c017d0b6143ce3c9a7e6a4a49860d7a6ab210ee3d802202442ce9d2b916064108014783e923ec36b49743e2ffa1c4496f01a512aafd9e5');
eq('ecdsa verify', ec.ecdsaVerify(sig, h, pub1).ok, true);
eq('ecdsa verify bad', ec.ecdsaVerify(sig, sha256('x'), pub1).ok, false);

// Schnorr BIP340 vector 0
const s0 = ec.schnorrSign(3n, new Uint8Array(32), new Uint8Array(32));
eq('schnorr pub', hx(ec.xonly(3n)), 'f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9');
eq('schnorr sig', hx(s0.sig), 'e907831f80848d1069a5371b402410364bdf1c5f8307b0084c55f1ce2dca821525f66a4a85ea8b71e482a74f382d2ce5ebeee8fdb2172f477df4900d310536c0');
eq('schnorr verify', ec.schnorrVerify(ec.xonly(3n), new Uint8Array(32), s0.sig), true);

// Genesis block
const gh = T.parseHeader(DATA.genesisHeader);
eq('genesis hash', gh.hash, '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f');
const gcb = T.parseTx(DATA.genesisCoinbase);
eq('genesis coinbase txid', T.txid(gcb), '4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b');
eq('genesis merkle', gh.fields[2].value, T.txid(gcb));
eq('bits->target', T.bitsToTarget(0x1d00ffff).toString(16), 'ffff0000000000000000000000000000000000000000000000000000');
eq('target->bits', T.targetToBits(T.bitsToTarget(0x1d00ffff)).toString(16), '1d00ffff');
eq('difficulty 1', T.difficulty(0x1d00ffff), 1);

// Block 170: first person-to-person tx; verify Satoshi's signature for real
const t170 = T.parseTx(DATA.tx170);
eq('tx170 txid', T.txid(t170), 'f4184fc596403b9d638783cf57adfe4c75c605f6356fbc91338530e9831e9e16');
eq('tx170 roundtrip', hx(T.serializeTx(t170)), DATA.tx170);
const prevScript = hexToBytes(DATA.block9Script);
eq('classify p2pk', sc.classify(prevScript), 'P2PK');
const checker = sc.ecdsaChecker((ht) => T.legacySighash(t170, 0, prevScript, ht).hash);
const sigPush = sc.parseScript(t170.inputs[0].scriptSig)[0].data;
const r = sc.run(prevScript, { stack: [sigPush], checker });
eq('tx170 script valid', r.ok, true);

// Script basics
eq('asm roundtrip', sc.scriptToAsm(sc.asmToScript('OP_DUP OP_HASH160 <751e76e8199196d454941c45d1b3a323f1433bd6> OP_EQUALVERIFY OP_CHECKSIG')), 'OP_DUP OP_HASH160 <751e76e8199196d454941c45d1b3a323f1433bd6> OP_EQUALVERIFY OP_CHECKSIG');
eq('2+3=5', sc.run(sc.asmToScript('2 3 OP_ADD 5 OP_EQUAL')).ok, true);
eq('2+3!=6', sc.run(sc.asmToScript('2 3 OP_ADD 6 OP_EQUAL')).ok, false);
eq('if/else', sc.run(sc.asmToScript('0 OP_IF 0 OP_ELSE 1 OP_ENDIF')).ok, true);
eq('num enc', hx(sc.encodeNum(-255)), 'ff80');
eq('num dec', sc.decodeNum(hexToBytes('ff80')), -255n);

// Build, sign and verify a P2PKH and a P2WPKH spend with our own code
{
  const d = 0xc0ffeen;
  const pub = ec.pubFromPriv(d);
  const spk = sc.templates.p2pkh(hash160(pub));
  const tx = { version: 2, locktime: 0, inputs: [{ txid: 'aa'.repeat(32), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xffffffff, witness: [] }], outputs: [{ value: 90000, scriptPubKey: spk }] };
  const sh = T.legacySighash(tx, 0, spk, 1).hash;
  const s = ec.ecdsaSign(d, sh);
  const sigb = new Uint8Array([...ec.derEncode(s), 1]);
  tx.inputs[0].scriptSig = new Uint8Array([...sc.pushData(sigb), ...sc.pushData(pub)]);
  const parsed = T.parseTx(T.serializeTx(tx));
  const ck = sc.ecdsaChecker((ht) => T.legacySighash(parsed, 0, spk, ht).hash);
  const stack = sc.parseScript(parsed.inputs[0].scriptSig).map((o) => o.data);
  eq('own p2pkh', sc.run(spk, { stack, checker: ck }).ok, true);
  // segwit
  const tx2 = { ...tx, inputs: [{ ...tx.inputs[0], scriptSig: new Uint8Array(0) }] };
  const sh2 = T.bip143Sighash(tx2, 0, spk, 100000).hash;
  tx2.inputs[0].witness = [new Uint8Array([...ec.derEncode(ec.ecdsaSign(d, sh2)), 1]), pub];
  const p2 = T.parseTx(T.serializeTx(tx2));
  eq('segwit parse', p2.segwit, true);
  const w = T.weight(p2);
  eq('weight formula', w.weight, w.base * 4 + w.witness);
  const ck2 = sc.ecdsaChecker(() => T.bip143Sighash(p2, 0, spk, 100000).hash);
  eq('own p2wpkh', sc.run(spk, { stack: p2.inputs[0].witness, checker: ck2 }).ok, true);
}

// merkle (2 leaves, block 170 style shape)
const mr = T.merkleRoot(['aa'.repeat(32), 'bb'.repeat(32), 'cc'.repeat(32)]);
eq('merkle levels', mr.levels.length, 3);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
