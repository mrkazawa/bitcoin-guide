// Base58Check lab: decode into version | payload | checksum, catch typos, encode.
import { h, frame, btn, seg, css, out, setOut, icon, flash } from '../ui/dom.js';
import { bytesToHex, hexToBytes, concat } from '../lib/bytes.js';
import { B58, base58Decode, base58CheckEncode, checksum } from '../lib/encoding.js';

css('base58-lab', `
.b5-alpha { display: grid; grid-template-columns: repeat(31, 1fr); gap: 3px; }
@media (max-width: 720px) { .b5-alpha { grid-template-columns: repeat(16, 1fr); } }
.b5-alpha span { aspect-ratio: 1; display: grid; place-items: center; border-radius: 5px; font: 600 12px/1 var(--mono); background: var(--bg-2); border: 1px solid var(--border); color: var(--muted); transition: all .25s var(--ease); }
.b5-alpha span.used { color: var(--accent-ink); background: var(--accent); border-color: var(--accent); }
.b5-alpha span.ban { color: var(--bad); text-decoration: line-through; background: var(--bad-soft); border-color: color-mix(in srgb, var(--bad) 30%, transparent); }
.b5-bytes { font: 13.5px/1.9 var(--mono); word-break: break-all; }
.b5-bytes span { padding: 2px 3px; border-radius: 4px; }
.b5-v { color: var(--violet); background: color-mix(in srgb, var(--violet) 12%, transparent); }
.b5-p { color: var(--info); background: color-mix(in srgb, var(--info) 10%, transparent); }
.b5-c { color: var(--good); background: var(--good-soft); }
.b5-c.bad { color: var(--bad); background: var(--bad-soft); }
.b5-cmp { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; font: 13px/1.5 var(--mono); align-items: center; }
.b5-cmp dt { font: 650 12px var(--font); color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.b5-cmp dd { margin: 0; }
.b5-typo { color: var(--bad); font-weight: 800; text-decoration: underline wavy; }
`);

const EXAMPLES = [
  ['Address (1…)', '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH'],
  ['Address (3…)', '3JvL6Ymt8MVWiCNHC7oWU6nLeHNJKLZGLN'],
  ['WIF key', 'KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn'],
  ['Satoshi’s genesis address', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'],
];
const VERS = { 0x00: 'P2PKH address (mainnet)', 0x05: 'P2SH address (mainnet)', 0x80: 'WIF private key (mainnet)', 0x6f: 'P2PKH address (testnet)', 0xc4: 'P2SH address (testnet)', 0xef: 'WIF private key (testnet)' };

export default function base58Lab(el) {
  const { body } = frame(el, { title: 'Base58Check', sub: 'Version byte + data + 4-byte checksum, written with 58 friendly characters', icon: 'code' });
  let mode = 'decode', typoAt = -1;

  const alpha = h('div.b5-alpha', [...B58].map((c) => h('span', { 'data-c': c }, c)), ['0', 'O', 'I', 'l'].map((c) => h('span.ban', { title: 'Not used: looks like another character' }, c)));

  /* decode */
  const inp = h('input.input.mono', { spellcheck: false, value: EXAMPLES[0][1], 'aria-label': 'Base58Check string' });
  const shown = h('div.b5-bytes');
  const cmp = h('dl.b5-cmp');
  const st = h('div');
  const decode = () => {
    const s = inp.value.trim();
    for (const sp of alpha.children) sp.classList.toggle('used', !sp.classList.contains('ban') && s.includes(sp.dataset.c));
    try {
      const bad = [...s].find((c) => !B58.includes(c));
      if (bad) throw new Error(`“${bad}” is not in the Base58 alphabet${'0OIl'.includes(bad) ? ' (it is too easy to confuse with another character)' : ''}`);
      const raw = base58Decode(s);
      if (raw.length < 5) throw new Error('Too short');
      const ver = raw[0], payload = raw.subarray(1, -4), cs = raw.subarray(-4);
      const want = checksum(raw.subarray(0, -4));
      const ok = bytesToHex(cs) === bytesToHex(want);
      shown.replaceChildren(h('span.b5-v', bytesToHex(Uint8Array.of(ver))), ' ', h('span.b5-p', bytesToHex(payload)), ' ', h(`span.b5-c${ok ? '' : '.bad'}`, bytesToHex(cs)));
      cmp.replaceChildren(
        h('dt', 'Version'), h('dd', h('span.b5-v', bytesToHex(Uint8Array.of(ver))), ' ', h('span', { style: { color: 'var(--muted)', fontFamily: 'var(--font)' } }, VERS[ver] || 'unknown type')),
        h('dt', 'Payload'), h('dd', `${payload.length} bytes`),
        h('dt', 'Checksum in string'), h('dd', h(`span.b5-c${ok ? '' : '.bad'}`, bytesToHex(cs))),
        h('dt', 'HASH256(first part)'), h('dd', h('span.b5-c', bytesToHex(want)), h('span', { style: { color: 'var(--muted)' } }, ' …first 4 bytes')));
      st.replaceChildren(h(`div.status.${ok ? 'good' : 'bad'}.pop`, icon(ok ? 'check' : 'x'), h('span', ok ? 'Checksum matches. The string is valid.' : 'Checksum mismatch! A wallet would refuse to send to this.')));

    } catch (e) {
      shown.replaceChildren(); cmp.replaceChildren();
      st.replaceChildren(h('div.status.bad', icon('x'), h('span', e.message)));
    }
  };
  const typo = () => {
    const s = inp.value.trim();
    if (!s) return;
    const i = 1 + Math.floor(Math.random() * (s.length - 1));
    let c; do { c = B58[(Math.random() * 58) | 0]; } while (c === s[i]);
    inp.value = s.slice(0, i) + c + s.slice(i + 1);
    typoAt = i;
    typoNote.replaceChildren('Changed character ', h('b', String(i + 1)), ': ', h('span.mono', s[i]), ' → ', h('span.b5-typo', c));
    decode();
  };
  const typoNote = h('div', { style: { fontSize: '13px', color: 'var(--muted)', minHeight: '1.3em' } });
  inp.addEventListener('input', () => { typoNote.replaceChildren(); decode(); });
  const decodePane = h('div.stack',
    h('div.field', h('label', 'Paste an address or WIF key'), inp),
    h('div.row.tight', EXAMPLES.map(([l, v]) => btn(l, () => { inp.value = v; typoNote.replaceChildren(); decode(); }, { cls: 'btn-sm btn-ghost' })),
      h('span.grow'), btn('Make a typo', typo, { cls: 'btn-sm btn-bad', icon: 'alert' })),
    typoNote, shown, cmp, st);

  /* encode */
  const verSel = h('select.select', Object.entries(VERS).map(([v, l]) => h('option', { value: v }, `${Number(v).toString(16).padStart(2, '0')} · ${l}`)));
  const pay = h('input.input.mono', { spellcheck: false, value: '751e76e8199196d454941c45d1b3a323f1433bd6', 'aria-label': 'Payload hex' });
  const encOut = out('—', 'big.accent');
  const encBytes = h('div.b5-bytes');
  const encErr = h('div.w-error');
  const encode = () => {
    try {
      const v = Uint8Array.of(Number(verSel.value));
      const p = hexToBytes(pay.value.trim());
      const cs = checksum(concat(v, p));
      encBytes.replaceChildren(h('span.b5-v', bytesToHex(v)), ' ', h('span.b5-p', bytesToHex(p)), ' ', h('span.b5-c', bytesToHex(cs)));
      setOut(encOut, base58CheckEncode(concat(v, p)), true);
      encErr.textContent = ''; pay.classList.remove('bad');
    } catch (e) { encErr.textContent = e.message; pay.classList.add('bad'); }
  };
  verSel.addEventListener('change', encode); pay.addEventListener('input', encode);
  const encodePane = h('div.stack',
    h('div.grid2', h('div.field', h('label', 'Version byte'), verSel), h('div.field', h('label', 'Payload (hex)'), pay)),
    encErr, h('div.field', h('label', 'Bytes'), encBytes), h('div.field', h('label', 'Base58Check'), encOut));

  const paneBox = h('div', decodePane);
  body.append(
    h('div.row', { style: { marginBottom: '14px' } }, seg([['decode', 'Decode'], ['encode', 'Encode']], mode, (v) => { mode = v; paneBox.replaceChildren(v === 'decode' ? decodePane : encodePane); if (v === 'encode') encode(); else decode(); })),
    paneBox,
    h('div.field', { style: { marginTop: '18px' } }, h('label', 'The Base58 alphabet (lit = used in your string)'), alpha));
  decode();
}
