// Bech32 / Bech32m lab: decode bc1 addresses into colored parts, mistype a
// character to see the checksum fail, encode a witness program.
import { h, frame, btn, seg, css, out, setOut, icon, flash } from '../ui/dom.js';
import { bytesToHex, hexToBytes } from '../lib/bytes.js';
import { CHARSET, bech32Decode, convertBits, segwitEncode } from '../lib/encoding.js';

css('bech32-lab', `
.b32-tiles { display: flex; flex-wrap: wrap; gap: 3px; }
.b32-t { display: grid; grid-template-rows: auto auto; justify-items: center; min-width: 22px; padding: 4px 2px 3px; border-radius: 6px; border: 1px solid transparent; cursor: pointer;
  background: color-mix(in srgb, var(--tc) 12%, transparent); color: var(--tc); font: 700 14px/1.1 var(--mono); transition: transform .2s var(--spring), background .2s; user-select: none; }
.b32-t small { font: 500 9px/1 var(--mono); color: var(--muted); margin-top: 3px; }
.b32-t:hover { transform: translateY(-2px); border-color: var(--tc); }
.b32-t.changed { background: var(--bad); color: var(--bg); animation: pop .35s var(--spring); }
.b32-t.changed small { color: var(--bg); }
.b32-hrp { --tc: var(--violet); } .b32-sep { --tc: var(--slate); } .b32-ver { --tc: var(--teal); }
.b32-prog { --tc: var(--info); } .b32-cs { --tc: var(--pink); }
.b32-leg { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); }
.b32-leg span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: var(--tc); margin-right: 5px; vertical-align: -1px; }
`);

const EXAMPLES = [
  ['P2WPKH', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'],
  ['P2WSH', 'bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3'],
  ['P2TR', 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr'],
  ['Testnet', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'],
];

export default function bech32Lab(el) {
  const { body } = frame(el, { title: 'Bech32 decoder', sub: 'Click any character to mistype it', icon: 'code', tag: 'Live' });
  let original = EXAMPLES[0][1];

  const inp = h('input.input.mono', { spellcheck: false, value: original, 'aria-label': 'Bech32 address' });
  const tiles = h('div.b32-tiles');
  const st = h('div');
  const info = h('dl.kv');

  const decode = () => {
    const a = inp.value.trim();
    const low = a.toLowerCase();
    const pos = low.lastIndexOf('1');
    tiles.replaceChildren(...[...low].map((c, i) => {
      const cls = pos < 0 ? 'b32-prog' : i < pos ? 'b32-hrp' : i === pos ? 'b32-sep' : i === pos + 1 ? 'b32-ver' : i >= low.length - 6 ? 'b32-cs' : 'b32-prog';
      const v = i > pos ? CHARSET.indexOf(c) : -1;
      const t = h(`span.b32-t.${cls}`, { title: i > pos ? `value ${v} = ${v >= 0 ? v.toString(2).padStart(5, '0') : '?'}` : '' }, c, h('small', v >= 0 ? v : '·'));
      if (original && original.toLowerCase()[i] !== c) t.classList.add('changed');
      if (i > pos) t.addEventListener('click', () => mistype(i));
      return t;
    }));
    try {
      const d = bech32Decode(a);
      const version = d.data[0];
      let prog = null, progErr = '';
      try { prog = Uint8Array.from(convertBits(d.data.slice(1), 5, 8, false)); } catch (e) { progErr = e.message; }
      const type = !prog ? '—' : version === 0 ? (prog.length === 20 ? 'P2WPKH (pay to public key hash)' : prog.length === 32 ? 'P2WSH (pay to script hash)' : 'invalid length') : version === 1 && prog.length === 32 ? 'P2TR (Taproot)' : `witness v${version}`;
      const wantSpec = version === 0 ? 'bech32' : 'bech32m';
      info.replaceChildren(
        h('dt', 'Network'), h('dd', d.hrp === 'bc' ? 'bc = mainnet' : d.hrp === 'tb' ? 'tb = testnet' : d.hrp === 'bcrt' ? 'bcrt = regtest' : d.hrp),
        h('dt', 'Witness version'), h('dd', `${version} (character “${CHARSET[version]}”)`),
        h('dt', 'Type'), h('dd', type),
        h('dt', 'Program'), h('dd', prog ? out(bytesToHex(prog)) : h('span.w-error', progErr)),
        h('dt', 'Checksum type'), h('dd', d.spec ? `${d.spec}${d.spec !== wantSpec ? ` (wrong: version ${version} needs ${wantSpec})` : ''}` : 'neither: checksum fails'));
      const ok = d.valid && d.spec === wantSpec && !!prog;
      st.replaceChildren(h(`div.status.${ok ? 'good' : 'bad'}.pop`, icon(ok ? 'check' : 'x'),
        h('span', ok ? `Valid ${d.spec} address.` : d.valid ? 'Checksum is valid, but the wrong kind for this witness version.' : 'Invalid checksum. A typo was caught before any money moved.')));

    } catch (e) {
      info.replaceChildren();
      st.replaceChildren(h('div.status.bad', icon('x'), h('span', e.message)));
    }
  };
  const mistype = (i) => {
    const s = inp.value.trim().toLowerCase();
    const cur = CHARSET.indexOf(s[i]);
    const c = CHARSET[(cur + 1 + ((Math.random() * 31) | 0)) % 32];
    inp.value = s.slice(0, i) + c + s.slice(i + 1);
    decode();
  };
  inp.addEventListener('input', decode);

  /* encode */
  const ver = h('select.select', h('option', { value: 0 }, '0 · SegWit v0 (bech32)'), h('option', { value: 1 }, '1 · Taproot (bech32m)'));
  const hrp = h('select.select', h('option', { value: 'bc' }, 'bc · mainnet'), h('option', { value: 'tb' }, 'tb · testnet'));
  const prog = h('input.input.mono', { spellcheck: false, value: '751e76e8199196d454941c45d1b3a323f1433bd6', 'aria-label': 'Witness program hex' });
  const encOut = out('—', 'big.accent');
  const encErr = h('div.w-error');
  const encode = () => {
    try {
      const p = hexToBytes(prog.value.trim());
      if (p.length < 2 || p.length > 40) throw new Error('Program must be 2-40 bytes (20 or 32 for standard types)');
      setOut(encOut, segwitEncode(p, Number(ver.value), hrp.value), true);
      encErr.textContent = ''; prog.classList.remove('bad');
    } catch (e) { encErr.textContent = e.message; prog.classList.add('bad'); }
  };
  [ver, hrp].forEach((x) => x.addEventListener('change', encode));
  prog.addEventListener('input', encode);

  body.append(
    h('div.field', h('label', 'Address'), inp),
    h('div.row.tight', { style: { margin: '10px 0 14px' } }, EXAMPLES.map(([l, v]) => btn(l, () => { original = v; inp.value = v; decode(); }, { cls: 'btn-sm btn-ghost' })),
      h('span.grow'), btn('Restore', () => { inp.value = original; decode(); }, { cls: 'btn-sm', icon: 'reset' })),
    tiles,
    h('div.b32-leg', { style: { margin: '10px 0 14px' } }, h('span.b32-hrp', 'human-readable part'), h('span.b32-sep', 'separator “1”'), h('span.b32-ver', 'witness version'), h('span.b32-prog', 'program (5 bits per char)'), h('span.b32-cs', 'checksum (6 chars)')),
    st, h('div', { style: { marginTop: '14px' } }, info),
    h('div.label', { style: { margin: '24px 0 8px' } }, 'Encode a witness program'),
    h('div.grid3', h('div.field', h('label', 'Network'), hrp), h('div.field', h('label', 'Version'), ver), h('div.field', h('label', 'Program (hex)'), prog)),
    encErr, h('div', { style: { marginTop: '10px' } }, encOut));
  decode(); encode();
}
