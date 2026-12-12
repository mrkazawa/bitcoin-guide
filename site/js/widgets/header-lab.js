// Block header lab: the real genesis header, colour-coded. Edit nonce/time/version
// and watch the HASH256 change; compare it against the target from "bits".
import { h, frame, css, btn, status, scramble } from '../ui/dom.js';
import { hexView } from '../ui/hexview.js';
import { hexToBytes, bytesToHex, uintLE, reverse, bytesToBig, fromUtf8 } from '../lib/bytes.js';
import { hash256 } from '../lib/hash.js';
import { parseHeader, bitsToTarget, parseTx } from '../lib/tx.js';
import { parseScript } from '../lib/script.js';
import { DATA } from '../lib/data.js';

css('header-lab', `
.hl-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 16px 0 6px; }
@media (max-width: 640px) { .hl-grid { grid-template-columns: 1fr; } }
.hl-grid .input { font-family: var(--mono); }
.hl-num { display: flex; gap: 4px; }
.hl-num .btn { padding: 6px 9px; }
.hl-hash { font: 600 14px/1.5 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); }
.hl-hash .z { color: var(--good); }
.hl-hash .nz { color: var(--text-2); }
.hl-hash.bad .z { color: var(--accent); }
.hl-meter { position: relative; height: 34px; margin: 12px 0 4px; border-radius: 9px; background: var(--surface-3); overflow: hidden; }
.hl-meter .fill { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width .45s var(--ease), background .3s; }
.hl-meter.ok .fill { background: linear-gradient(90deg, var(--good), color-mix(in srgb, var(--good) 60%, var(--info))); }
.hl-meter .need { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--text); }
.hl-meter .need span { position: absolute; top: 50%; transform: translate(6px, -50%); font: 600 11.5px var(--font); color: var(--text); white-space: nowrap; }
.hl-meter .val { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); font: 700 12px var(--mono); color: var(--bg); mix-blend-mode: normal; }
.hl-cap { font-size: 12.5px; color: var(--muted); }
.hl-times { margin-top: 16px; padding: 14px 16px; border-radius: 12px; border: 1px dashed var(--border-2); background: var(--bg-2); }
.hl-times q { display: block; font: 600 1.05rem/1.4 Georgia, 'Times New Roman', serif; color: var(--text); margin-top: 6px; quotes: '“' '”'; }
`);

export default function headerLab(el) {
  const { body, setFoot } = frame(el, { title: 'The genesis block header', sub: 'Hover a field. Edit the nonce, time or version.', icon: 'block', tag: 'Real data' });
  const orig = hexToBytes(DATA.genesisHeader);
  let hdr = orig.slice();
  const g = parseHeader(orig);
  const target = bitsToTarget(g.fields[4].value);
  const targetZeroBits = 256 - target.toString(2).length;

  const viewBox = h('div');
  const mkInput = (label, key, off, max) => {
    const inp = h('input.input', { inputmode: 'numeric', value: String(g.fields.find((f) => f.key === key).value) });
    const set = (v) => {
      v = Math.max(0, Math.min(max, Math.floor(v)));
      inp.value = String(v);
      hdr.set(uintLE(v, 4), off);
      paint();
    };
    inp.addEventListener('input', () => { const v = Number(inp.value); if (Number.isFinite(v)) { inp.classList.remove('bad'); set(v); } else inp.classList.add('bad'); });
    const step = (d) => set(Number(inp.value) + d);
    inp.set = set;
    return { inp, node: h('div.field', h('label', label), h('div.hl-num', inp, btn('−', () => step(-1), { cls: 'btn-sm' }), btn('+', () => step(1), { cls: 'btn-sm' }))) };
  };
  const nonce = mkInput('Nonce', 'nonce', 76, 0xffffffff);
  const time = mkInput('Time (Unix)', 'time', 68, 0xffffffff);
  const ver = mkInput('Version', 'version', 0, 0xffffffff);

  const hashEl = h('div.hl-hash');
  const meterFill = h('div.fill'), meterVal = h('div.val');
  const needPct = (targetZeroBits / 80) * 100;
  const meter = h('div.hl-meter', meterFill, h('div.need', { style: { left: needPct + '%' } }, h('span', `target needs ≥ ${targetZeroBits} zero bits`)), meterVal);
  const verdict = h('div');
  const timeCap = h('div.hl-cap');

  // The Times headline in the genesis coinbase scriptSig
  const cb = parseTx(DATA.genesisCoinbase);
  const pushes = parseScript(cb.inputs[0].scriptSig).filter((o) => o.data);
  const headline = fromUtf8(pushes[pushes.length - 1].data);

  body.append(viewBox, h('div.hl-grid', nonce.node, time.node, ver.node), timeCap,
    h('div.label', { style: { marginTop: '14px' } }, 'Block hash = HASH256(header), shown reversed'), hashEl, meter,
    h('div.hl-cap', 'Bar = leading zero bits of the hash (scale 0-80). It must pass the white line.'), verdict,
    h('div.hl-times', h('div.label', 'Hidden in the genesis coinbase transaction'), h('q', headline),
      h('div.hl-cap', { style: { marginTop: '6px' } }, 'Front page of The Times, 3 January 2009. It proves the block was not mined before that day.')));

  let last = '';
  const paint = () => {
    const p = parseHeader(hdr);
    viewBox.replaceChildren(hexView(hdr, p.fields));
    const hex = p.hash;
    const zeroHex = hex.match(/^0*/)[0].length;
    const n = bytesToBig(reverse(hash256(hdr)));
    const zbits = n === 0n ? 256 : 256 - n.toString(2).length;
    const ok = n < target;
    hashEl.className = 'hl-hash' + (ok ? '' : ' bad');
    const html = `<span class="z">${hex.slice(0, zeroHex)}</span><span class="nz">${hex.slice(zeroHex)}</span>`;
    if (hex !== last) { hashEl.innerHTML = html; last = hex; }
    meter.classList.toggle('ok', ok);
    meterFill.style.width = Math.min(100, (zbits / 80) * 100) + '%';
    meterVal.textContent = `${zbits} bits`;
    verdict.replaceChildren(h('div', { style: { marginTop: '10px' } }, status(ok, ok ? 'Below the target: a valid block!' : 'Above the target: not a valid block. Keep changing the nonce.')));
    const t = Number(time.inp.value);
    timeCap.textContent = `Time = ${new Date(t * 1000).toUTCString()}`;
    const genuine = bytesToHex(hdr) === DATA.genesisHeader;
    resetB.disabled = genuine;
  };
  const resetB = btn('Restore real values', () => { hdr = orig.slice(); nonce.inp.value = '2083236893'; time.inp.value = String(g.fields[3].value); ver.inp.value = '1'; last = ''; paint(); }, { icon: 'reset' });
  const tryB = btn('Try 10,000 nonces', () => {
    let start = Number(nonce.inp.value), best = null;
    for (let i = 1; i <= 10000; i++) {
      const nn = (start + i) >>> 0;
      hdr.set(uintLE(nn, 4), 76);
      const n = bytesToBig(reverse(hash256(hdr)));
      if (!best || n < best.n) best = { n, nn };
    }
    nonce.inp.set(best.nn);
    const z = 256 - best.n.toString(2).length;
    scramble(hashEl, parseHeader(hdr).hash).then(() => { last = ''; paint(); });
    setFoot(resetB, tryB, h('span.grow'), h('span', `Best of 10,000: ${z} zero bits. Satoshi needed ${targetZeroBits}+ (about 4 billion tries on average).`));
  }, { cls: 'btn-primary', icon: 'pick' });
  setFoot(resetB, tryB, h('span.grow'), h('span', 'Change one digit and the hash changes completely.'));
  paint();
}
