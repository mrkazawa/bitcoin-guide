// ECDSA on the real secp256k1 curve: sign a message, then verify it.
// Tamper with anything and watch verification fail.
import { h, frame, css, btn, out, setOut, status, flash, seg, debounce, short } from '../ui/dom.js';
import { sha256 } from '../lib/hash.js';
import { bytesToHex, bigToHex, hexToBytes, utf8, randomBytes, bytesToBig } from '../lib/bytes.js';
import { N, ecdsaSign, ecdsaVerify, derEncode, pubFromPriv, pointFromBytes, validPriv } from '../lib/secp256k1.js';

css('ecdsa-lab', `
.ec-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
@media (max-width: 760px) { .ec-cols { grid-template-columns: 1fr; } }
.ec-side { border-radius: 14px; border: 1px solid var(--border); background: var(--bg-2); padding: 14px; display: grid; gap: 12px; align-content: start; position: relative; }
.ec-side h4 { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
.ec-side h4 .who { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font: 700 12px var(--font); color: var(--bg); }
.ec-steps { display: grid; gap: 6px; }
.ec-step { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 7px 10px; border-radius: 9px; background: var(--surface); border: 1px solid var(--border); font-size: 13px; animation: rise .4s var(--ease) both; }
.ec-step .k { font: 700 13px var(--mono); color: var(--chapter); }
.ec-step .v { font: 12px/1.45 var(--mono); color: var(--text); word-break: break-all; }
.ec-step .v small { display: block; font: 11.5px var(--font); color: var(--muted); }
.ec-der { font: 12.5px/1.7 var(--mono); word-break: break-all; }
.ec-der span { padding: 2px 1px; border-radius: 3px; }
.ec-der .t { color: var(--f-version); } .ec-der .l { color: var(--f-count); } .ec-der .r { color: var(--f-input); } .ec-der .s { color: var(--f-output); }
.ec-pipe { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 2px 0; color: var(--muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .07em; }
.ec-arrow { position: absolute; top: 50%; right: -26px; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-2); border: 1px solid var(--border-2); z-index: 2; color: var(--chapter); transform: translateY(-50%); }
@media (max-width: 760px) { .ec-arrow { display: none; } }
.ec-verdict { transition: all .3s; }
.ec-tamper { display: flex; flex-wrap: wrap; gap: 6px; }
`);

export default function ecdsaLab(el, opts) {
  const { body, setFoot } = frame(el, { title: 'Sign & verify (ECDSA, secp256k1)', sub: 'Real Bitcoin signature math, running in your browser', icon: 'pen' });

  let d = 0n, sig = null, signedMsg = '';
  const privIn = h('input.input.mono', { spellcheck: false, 'aria-label': 'Private key (hex)' });
  const pubOut = out('');
  const msgIn = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Message' });
  msgIn.value = opts.message ?? 'Pay Bob 1 BTC';
  const zOut = out('');
  let kMode = 'rfc';
  const kSeg = seg([['rfc', 'k from RFC 6979'], ['rand', 'random k']], kMode, (v) => { kMode = v; sign(); });
  const signSteps = h('div.ec-steps');
  const der = h('div.out.ec-der');

  // verifier side
  const vMsg = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Received message' });
  const vR = h('input.input.mono', { spellcheck: false, 'aria-label': 'r' });
  const vS = h('input.input.mono', { spellcheck: false, 'aria-label': 's' });
  const vPub = h('input.input.mono', { spellcheck: false, 'aria-label': 'Public key' });
  const vSteps = h('div.ec-steps');
  const verdict = h('div.ec-verdict');

  const signer = h('div.ec-side',
    h('h4', h('span.who', { style: { background: 'var(--info)' } }, 'A'), 'Alice signs'),
    h('div.field', h('label', 'Private key d (secret)'), h('div.row.tight', h('div.grow', privIn), btn('', () => newKey(), { cls: 'btn-sm', icon: 'dice', title: 'New random key' }))),
    h('div.field', h('label', 'Public key Q = d·G (shared)'), pubOut),
    h('div.field', h('label', 'Message'), msgIn),
    h('div.field', h('label', 'z = SHA-256(message)'), zOut),
    h('div.row', kSeg),
    signSteps,
    h('div.field', h('label', 'Signature, DER-encoded'), der),
    h('div.ec-arrow', '→'));
  const verifier = h('div.ec-side',
    h('h4', h('span.who', { style: { background: 'var(--good)' } }, 'B'), 'Bob verifies'),
    h('div.field', h('label', 'Message he received'), vMsg),
    h('div.grid2', h('div.field', h('label', 'r'), vR), h('div.field', h('label', 's'), vS)),
    h('div.field', h('label', 'Alice’s public key'), vPub),
    vSteps, verdict,
    h('div.field', h('label', 'Tamper with it'), h('div.ec-tamper',
      btn('Change the message', () => { vMsg.value = vMsg.value.replace(/\d+/, (m) => String(Number(m) * 10)) || vMsg.value + '!'; if (vMsg.value === signedMsg) vMsg.value += '!'; verify(true); }, { cls: 'btn-sm' }),
      btn('Change one digit of s', () => { const v = vS.value; const i = v.length - 1; vS.value = v.slice(0, i) + (v[i] === '0' ? '1' : '0'); verify(true); }, { cls: 'btn-sm' }),
      btn('Wrong public key', () => { vPub.value = bytesToHex(pubFromPriv(bytesToBig(randomBytes(32)) % (N - 1n) + 1n)); verify(true); }, { cls: 'btn-sm' }),
      btn('Reset', () => copyToVerifier(), { cls: 'btn-sm btn-ghost', icon: 'reset' }))));
  body.append(h('div.ec-cols', signer, verifier));
  setFoot(h('span', 'Never type a real private key into a website. These keys are for practice only.'));

  const newKey = () => {
    let k;
    do { k = bytesToBig(randomBytes(32)); } while (!validPriv(k));
    privIn.value = bigToHex(k);
    sign();
  };

  const step = (k, v, note) => h('div.ec-step', h('span.k', k), h('span.v', v, note && h('small', note)));

  const sign = () => {
    let v;
    try {
      v = BigInt('0x' + privIn.value.trim().replace(/^0x/i, ''));
      if (!validPriv(v)) throw new Error();
      privIn.classList.remove('bad');
    } catch { privIn.classList.add('bad'); return; }
    d = v;
    const pub = pubFromPriv(d);
    setOut(pubOut, bytesToHex(pub));
    signedMsg = msgIn.value;
    const z = sha256(utf8(signedMsg));
    setOut(zOut, bytesToHex(z));
    let kOverride;
    if (kMode === 'rand') { do { kOverride = bytesToBig(randomBytes(32)); } while (!validPriv(kOverride)); }
    sig = ecdsaSign(d, z, kOverride);
    signSteps.replaceChildren(
      step('k', short(bigToHex(sig.k), 8), kMode === 'rfc' ? 'Secret one-time number, made from d and z (RFC 6979). Never reuse it.' : 'Fresh random number. Must never repeat.'),
      step('R = k·G', short(bigToHex(sig.R.x), 8), 'A point on the curve (its x coordinate shown).'),
      step('r', short(bigToHex(sig.r), 8), 'r = R.x mod n'),
      step('s', short(bigToHex(sig.s), 8), `s = k⁻¹ (z + r·d) mod n${sig.flippedS ? ' · flipped to n − s (Bitcoin requires the “low” s)' : ''}`),
    );
    const derB = bytesToHex(derEncode(sig));
    const rl = parseInt(derB.slice(6, 8), 16) * 2;
    const sOff = 8 + rl;
    der.innerHTML = `<span class="t">30</span><span class="l">${derB.slice(2, 4)}</span> <span class="t">02</span><span class="l">${derB.slice(6, 8)}</span><span class="r">${derB.slice(8, sOff)}</span> <span class="t">02</span><span class="l">${derB.slice(sOff + 2, sOff + 4)}</span><span class="s">${derB.slice(sOff + 4)}</span>` +
      `<div style="font-family:var(--font);font-size:11.5px;color:var(--muted);margin-top:4px">${derB.length / 2} bytes: <span class="t">30</span> sequence, <span class="t">02</span> integer, <span class="l">lengths</span>, <span class="r">r</span>, <span class="s">s</span></div>`;
    flash(der);
    copyToVerifier();
  };

  const copyToVerifier = () => {
    if (!sig) return;
    vMsg.value = signedMsg;
    vR.value = bigToHex(sig.r);
    vS.value = bigToHex(sig.s);
    vPub.value = pubOut.dataset.v;
    verify(true);
  };

  let lastOk = null;
  const verify = (anim) => {
    let res, z;
    try {
      const r = BigInt('0x' + vR.value.trim()), s = BigInt('0x' + vS.value.trim());
      const Q = pointFromBytes(hexToBytes(vPub.value.trim()));
      z = sha256(utf8(vMsg.value));
      res = ecdsaVerify({ r, s }, z, Q);
      vSteps.replaceChildren(
        step('z', short(bytesToHex(z), 8), z && vMsg.value !== signedMsg ? 'Hash of the message Bob got (different!)' : 'Bob hashes the message himself.'),
        step('w', short(bigToHex(res.w ?? 0n), 8), 'w = s⁻¹ mod n'),
        step('u1, u2', `${short(bigToHex(res.u1 ?? 0n), 4)}, ${short(bigToHex(res.u2 ?? 0n), 4)}`, 'u1 = z·w, u2 = r·w'),
        step('X', res.X ? short(bigToHex(res.X.x), 8) : '∞', 'X = u1·G + u2·Q. Valid if X.x mod n equals r.'),
      );
    } catch (e) {
      res = { ok: false };
      vSteps.replaceChildren(step('error', e.message || 'Bad input', 'Check the hex values.'));
    }
    const v = status(res.ok, res.ok ? 'Valid: only the owner of d could have made this signature for this message.' : 'Invalid: the signature does not match this message and key.');
    verdict.replaceChildren(v);
    if (anim || lastOk !== res.ok) flash(v, res.ok ? 'pop' : 'shake');
    lastOk = res.ok;
  };

  const deb = debounce(sign, 200);
  privIn.addEventListener('input', deb);
  msgIn.addEventListener('input', deb);
  const debV = debounce(() => verify(false), 120);
  [vMsg, vR, vS, vPub].forEach((i) => i.addEventListener('input', debV));

  if (opts.priv) { privIn.value = opts.priv; sign(); } else newKey();
}
