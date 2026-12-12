// Bits ↔ target ↔ difficulty, plus "how long would I need?" for several machines.
import { h, frame, css, seg, btn, flash } from '../ui/dom.js';
import { bitsToTarget, targetToBits, MAX_TARGET } from '../lib/tx.js';

css('target-lab', `
.tl-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .tl-row { grid-template-columns: 1fr; } }
.tl-bits { display: flex; gap: 6px; align-items: stretch; }
.tl-bits .input { font: 600 18px var(--mono); letter-spacing: .06em; }
.tl-split { display: flex; gap: 4px; margin-top: 6px; font: 12.5px var(--mono); }
.tl-split span { padding: 3px 7px; border-radius: 6px; }
.tl-split .e { background: color-mix(in srgb, var(--violet) 18%, transparent); color: var(--violet); }
.tl-split .m { background: color-mix(in srgb, var(--info) 18%, transparent); color: var(--info); }
.tl-target { font: 13.5px/1.6 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); }
.tl-target .z { color: var(--muted); opacity: .55; }
.tl-target .m { color: var(--info); font-weight: 700; }
.tl-target .r { color: var(--text-2); }
.tl-scale { position: relative; height: 46px; margin: 16px 0 4px; }
.tl-scale .track { position: absolute; left: 0; right: 0; top: 14px; height: 12px; border-radius: 6px; background: linear-gradient(90deg, var(--good), var(--amber) 55%, var(--bad)); opacity: .25; }
.tl-scale .fill { position: absolute; left: 0; top: 14px; height: 12px; border-radius: 6px; background: linear-gradient(90deg, var(--chapter), var(--accent-2)); transition: width .6s var(--ease); }
.tl-scale .tick { position: absolute; top: 30px; font: 11px var(--mono); color: var(--muted); transform: translateX(-50%); }
.tl-scale .knob { position: absolute; top: 6px; width: 4px; height: 28px; border-radius: 3px; background: var(--text); transform: translateX(-50%); transition: left .6s var(--ease); }
.tl-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 14px; }
@media (max-width: 640px) { .tl-cards { grid-template-columns: 1fr; } }
.tl-card { padding: 12px 14px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); }
.tl-card .k { font-size: 11.5px; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); }
.tl-card .v { font: 700 1.25rem/1.3 var(--font); color: var(--text); margin-top: 4px; word-break: break-word; }
.tl-card .s { font-size: 12.5px; color: var(--muted); }
.tl-time { margin-top: 14px; padding: 14px; border-radius: 12px; border: 1px dashed var(--border-2); }
.tl-time .big { font: 800 1.6rem/1.2 var(--font); color: var(--chapter); margin-top: 8px; letter-spacing: -.02em; }
`);

const TWO256 = 1n << 256n;
const PRESETS = [
  ['1d00ffff', 'Genesis (2009)'],
  ['17034219', '2024 era (approx.)'],
  ['1b0404cb', '2010 era (approx.)'],
  ['207fffff', 'Regtest (easiest)'],
];
const MACHINES = [
  ['cpu', 'Laptop CPU', 1e7, '10 MH/s'],
  ['asic', 'One modern ASIC', 2e14, '200 TH/s'],
  ['net', 'Whole network', 7e20, '≈700 EH/s'],
];

// BigInt → "1.23 × 10^45" or plain with commas
export function fmtBig(n) {
  n = BigInt(n);
  if (n < 10n ** 15n) return Number(n).toLocaleString('en-US');
  const s = n.toString();
  return `${s[0]}.${s.slice(1, 3)} × 10^${s.length - 1}`;
}
function fmtDur(sec) {
  if (!Number.isFinite(sec)) return '∞';
  const units = [['years', 31557600], ['days', 86400], ['hours', 3600], ['minutes', 60], ['seconds', 1]];
  if (sec < 1) return sec < 0.001 ? 'instant' : `${(sec * 1000).toFixed(0)} ms`;
  for (const [u, s] of units) if (sec >= s) {
    const v = sec / s;
    if (u === 'years' && v > 1e6) return `${v.toExponential(1).replace('e+', ' × 10^')} years`;
    return `${v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u}`;
  }
}

export default function targetLab(el) {
  const { body, setFoot } = frame(el, { title: 'Bits → target → difficulty', sub: 'Type 8 hex digits or pick a preset', icon: 'target', tag: 'Calculator' });
  let machine = 'asic';
  const inp = h('input.input', { value: '1d00ffff', maxlength: 8, spellcheck: false, 'aria-label': 'Bits (hex)' });
  const split = h('div.tl-split');
  const tgt = h('div.tl-target');
  const fill = h('div.fill'), knob = h('div.knob');
  const scale = h('div.tl-scale', h('div.track'), fill, knob,
    ...[0, 64, 128, 192, 256].map((b) => h('div.tick', { style: { left: (b / 256) * 100 + '%' } }, `2^${b}`)));
  const cDiff = h('div.v'), cZero = h('div.v'), cHashes = h('div.v'), cHashesS = h('div.s');
  const timeBig = h('div.big'), timeSub = h('div.s', { style: { fontSize: '13px', color: 'var(--muted)' } });
  const machSeg = seg(MACHINES.map(([v, l]) => [v, l]), machine, (v) => { machine = v; paint(); });

  body.append(
    h('div.tl-row',
      h('div.field', h('label', 'Bits (header field, hex)'), h('div.tl-bits', inp), split),
      h('div.field', h('label', 'Presets'), h('div.row.tight', PRESETS.map(([b, l]) => btn(l, () => { inp.value = b; paint(true); }, { cls: 'btn-sm' }))))),
    h('div.label', { style: { margin: '16px 0 6px' } }, 'Target (256-bit). A block hash must be below this number.'), tgt,
    scale, h('div', { style: { fontSize: '12.5px', color: 'var(--muted)' } }, 'Size of the target on a log scale. Shorter bar = smaller target = harder.'),
    h('div.tl-cards',
      h('div.tl-card', h('div.k', 'Difficulty'), cDiff, h('div.s', 'vs. the genesis target')),
      h('div.tl-card', h('div.k', 'Leading zero bits'), cZero, h('div.s', 'a hash needs at least this many')),
      h('div.tl-card', h('div.k', 'Expected hashes'), cHashes, cHashesS)),
    h('div.tl-time', h('div.row', h('div.label', 'Expected time to find one block with'), machSeg), timeBig, timeSub));

  const paint = (doFlash) => {
    const v = inp.value.trim().toLowerCase();
    if (!/^[0-9a-f]{8}$/.test(v)) { inp.classList.add('bad'); return; }
    inp.classList.remove('bad');
    const bits = parseInt(v, 16);
    if (bits & 0x00800000) { inp.classList.add('bad'); split.replaceChildren(h('span', { style: { color: 'var(--bad)' } }, 'Mantissa sign bit set: negative target, invalid')); return; }
    const target = bitsToTarget(bits);
    if (target === 0n) { inp.classList.add('bad'); return; }
    split.replaceChildren(h('span.e', `exponent 0x${v.slice(0, 2)} = ${bits >>> 24} bytes`), h('span.m', `mantissa 0x${v.slice(2)}`));
    const hex = target.toString(16).padStart(64, '0');
    const z = hex.match(/^0*/)[0].length;
    const mant = v.slice(2).replace(/^0+/, '');
    tgt.innerHTML = `<span class="z">${hex.slice(0, z)}</span><span class="m">${hex.slice(z, z + mant.length)}</span><span class="r">${hex.slice(z + mant.length)}</span>`;
    if (doFlash) flash(tgt);
    const bl = target.toString(2).length;
    fill.style.width = (bl / 256) * 100 + '%';
    knob.style.left = (bl / 256) * 100 + '%';
    const diff = Number(MAX_TARGET) / Number(target);
    cDiff.textContent = diff >= 1e6 ? `${(diff / 1e12 >= 1 ? (diff / 1e12).toFixed(2) + ' T' : (diff / 1e6).toFixed(2) + ' M')}` : diff < 0.001 ? diff.toExponential(2) : diff.toLocaleString('en-US', { maximumFractionDigits: 3 });
    cZero.textContent = String(256 - bl);
    const expected = TWO256 / (target + 1n);
    cHashes.textContent = fmtBig(expected);
    cHashesS.textContent = `chance per hash: 1 in ${fmtBig(expected)}`;
    const [, name, rate, rateS] = MACHINES.find((m) => m[0] === machine);
    const sec = Number(expected) / rate;
    timeBig.textContent = fmtDur(sec);
    timeSub.textContent = `${name} at ${rateS}. ${sec > 600 * 1000 ? 'Mining alone at this difficulty is hopeless, which is why miners join pools.' : ''}`;
    const back = targetToBits(target).toString(16).padStart(8, '0');
    setFoot(h('span', `Round trip: target → bits = ${back}${back === v ? ' ✓' : ' (normalized form)'}`), h('span.grow'),
      h('span', 'target = mantissa × 256^(exponent − 3)'));
  };
  inp.addEventListener('input', () => paint());
  paint();
}
