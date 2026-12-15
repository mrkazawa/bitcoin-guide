// Address builder: animated pipeline public key → HASH160 → Base58Check,
// plus the same key as P2SH-P2WPKH, P2WPKH and P2TR addresses.
import { h, frame, btn, seg, css, out, setOut, scramble, icon, sleep, reducedMotion } from '../ui/dom.js?v=55669ac1';
import { bytesToHex, hexToBytes, concat, bigToBytes, bytesToBig, randomBytes } from '../lib/bytes.js?v=55669ac1';
import { sha256, ripemd160, hash256, hash160, taggedHash } from '../lib/hash.js?v=55669ac1';
import { mul, add, liftX, pointFromBytes, pointToBytes, pubFromPriv, N } from '../lib/secp256k1.js?v=55669ac1';
import { base58Encode, p2pkhAddress, p2shAddress, segwitEncode } from '../lib/encoding.js?v=55669ac1';

// BIP 341 key-path-only output key: Q = P + H_TapTweak(x(P))·G, with P the even-y point
export function taprootOutputKey(pub) {
  const P = liftX(pointFromBytes(pub).x);
  const xb = bigToBytes(P.x);
  const t = bytesToBig(taggedHash('TapTweak', xb));
  if (t >= N) throw new Error('Tweak out of range');
  return bigToBytes(add(P, mul(t)).x);
}
export const p2trAddress = (pub, hrp = 'bc') => segwitEncode(taprootOutputKey(pub), 1, hrp);
export const p2wpkhAddress = (pub, hrp = 'bc') => segwitEncode(hash160(pub), 0, hrp);
export const p2shP2wpkhAddress = (pub) => p2shAddress(concat(Uint8Array.of(0, 20), hash160(pub)));

css('address-pipeline', `
.ap-pipe { display: grid; gap: 0; }
.ap-stage { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px 12px; border-radius: var(--r);
  border: 1px solid var(--border); background: var(--bg-2); opacity: .3; transition: opacity .2s var(--ease), border-color .2s var(--ease); }
.ap-stage.on { opacity: 1; }
.ap-stage.cur { border-color: var(--accent-fill); }
.ap-stage .ap-l { font-size: 14px; font-weight: 600; color: var(--text); }
.ap-stage .ap-l small { display: block; font-weight: 400; color: var(--muted); font-size: 14px; }
.ap-stage .ap-v { font: 14px/1.55 var(--mono); word-break: break-all; color: var(--text-2); }
.ap-stage.final .ap-v { font-size: 15px; color: var(--accent); font-weight: 600; }
.ap-arrow { height: 16px; display: grid; place-items: center; }
.ap-arrow i { width: 1px; height: 100%; background: var(--border-2); }
.ap-ver { color: var(--violet); font-weight: 600; } .ap-cs { color: var(--good); font-weight: 600; } .ap-h { color: var(--info); }
@media (max-width: 640px) { .ap-stage { grid-template-columns: 1fr; gap: 4px; } }
.ap-types { display: grid; border-top: 1px solid var(--border); } /* divider */
.ap-type { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 12px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border); } /* divider */
.ap-type .t { font-weight: 600; font-size: 14px; }
.ap-type .t small { display: block; color: var(--muted); font-weight: 400; font-size: 14px; }
.ap-type .out { font-size: 14px; }
@media (max-width: 640px) { .ap-type { grid-template-columns: 1fr; gap: 4px; } }
`);

export default function addressPipeline(el) {
  const { body } = frame(el, { title: 'Address builder', sub: 'Paste a public key or pick a random one' });
  let d = 1n, comp = true;
  const inp = h('input.input.mono', { spellcheck: false, 'aria-label': 'Public key hex' });
  const err = h('div.w-error');
  const compSeg = seg([['c', 'Compressed'], ['u', 'Uncompressed']], 'c', (v) => { comp = v === 'c'; inp.value = bytesToHex(pubFromPriv(d, comp)); run(); });

  const stageDefs = [
    ['Public key', 'input'],
    ['SHA-256', '32 bytes'],
    ['RIPEMD-160', '20 bytes = HASH160'],
    ['+ version byte', '00 = mainnet P2PKH'],
    ['HASH256', 'checksum = first 4 bytes'],
    ['+ checksum', '25 bytes'],
    ['Base58', 'the address'],
  ];
  const stages = stageDefs.map(([l, s], i) => h(`div.ap-stage${i === stageDefs.length - 1 ? '.final' : ''}`, h('div.ap-l', l, h('small', s)), h('div.ap-v', '…')));
  const pipe = h('div.ap-pipe');
  stages.forEach((st, i) => { if (i) pipe.append(h('div.ap-arrow', h('i'))); pipe.append(st); });

  const types = h('div.ap-types');
  let run_id = 0;
  const run = async () => {
    const my = ++run_id;
    let pub;
    try {
      pub = hexToBytes(inp.value.trim());
      pointFromBytes(pub);
      err.textContent = ''; inp.classList.remove('bad');
    } catch (e) { err.textContent = 'Not a valid public key: ' + e.message; inp.classList.add('bad'); return; }
    const s1 = sha256(pub), h160 = ripemd160(s1);
    const ver = concat(Uint8Array.of(0), h160);
    const cs = hash256(ver).subarray(0, 4);
    const full = concat(ver, cs);
    const addr = base58Encode(full);
    const vals = [
      [h('span', bytesToHex(pub))],
      [bytesToHex(s1)],
      [h('span.ap-h', bytesToHex(h160))],
      [h('span.ap-ver', '00'), h('span.ap-h', bytesToHex(h160))],
      [h('span.ap-cs', bytesToHex(cs)), h('span', bytesToHex(hash256(ver)).slice(8))],
      [h('span.ap-ver', '00'), h('span.ap-h', bytesToHex(h160)), h('span.ap-cs', bytesToHex(cs))],
      [addr],
    ];
    stages.forEach((st) => st.classList.remove('on', 'cur'));
    for (let i = 0; i < stages.length; i++) {
      if (my !== run_id) return;
      const st = stages[i], v = st.lastChild;
      v.replaceChildren(...vals[i].map((x) => (typeof x === 'string' ? document.createTextNode(x) : x)));
      if (i === 4) v.lastChild.style.opacity = 0.35;
      st.classList.add('on', 'cur');
      if (typeof vals[i][0] === 'string') scramble(v, vals[i][0], { dur: 380, chars: i === 6 ? '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz' : undefined });
      if (!reducedMotion()) await sleep(380);
      st.classList.remove('cur');
    }
    // other types
    const rows = [['P2PKH', 'legacy · 1…', addr]];
    if (pub.length === 33) {
      rows.push(['P2SH-P2WPKH', 'wrapped SegWit · 3…', p2shP2wpkhAddress(pub)], ['P2WPKH', 'native SegWit · bc1q…', p2wpkhAddress(pub)], ['P2TR', 'Taproot · bc1p…', p2trAddress(pub)]);
    }
    types.replaceChildren(...rows.map(([t, s, a]) => h('div.ap-type', h('div.t', t, h('small', s)), out(a))));
    if (pub.length !== 33) types.append(h('div.note', h('p', 'SegWit and Taproot addresses require a compressed public key.')));
  };

  const setPriv = (k) => { d = k; inp.value = bytesToHex(pubFromPriv(d, comp)); run(); };
  inp.addEventListener('input', () => { clearTimeout(inp._t); inp._t = setTimeout(run, 300); });

  body.append(
    h('div.field', h('label', 'Public key (hex)'), inp, err),
    h('div.row', { style: { margin: '10px 0 16px' } },
      btn('Key of private key 1', () => setPriv(1n), { cls: 'btn-sm' }),
      btn('Random key', () => setPriv(bytesToBig(randomBytes(32)) % (N - 1n) + 1n), { cls: 'btn-sm' }),
      btn('Replay', run, { cls: 'btn-sm btn-ghost' }), h('span.grow'), compSeg),
    pipe,
    h('div.label', { style: { margin: '22px 0 8px' } }, 'The same key, four address types'),
    types,
  );
  setPriv(1n);
  return () => { run_id++; };
}
