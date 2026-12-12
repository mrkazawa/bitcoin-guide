// Number converter: decimal / hex / binary / text → bytes, with big- vs little-endian.
import { h, frame, css, seg, out, setOut, reducedMotion } from '../ui/dom.js';
import { utf8, bytesToHex } from '../lib/bytes.js';

css('hex-converter', `
.hx-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
@media (max-width: 640px) { .hx-grid { grid-template-columns: 1fr; } }
.hx-grid .input { font-family: var(--mono); font-size: 14px; }
.hx-tiles { display: flex; flex-wrap: wrap; gap: 6px; min-height: 58px; padding: 10px; border-radius: 12px; background: var(--bg-2); border: 1px solid var(--border); position: relative; }
.hx-tile { width: 46px; flex: none; text-align: center; border-radius: 9px; padding: 6px 0 5px; background: var(--surface-2); border: 1px solid var(--border-2);
  transition: transform .6s var(--ease), background .3s, border-color .3s; }
.hx-tile b { display: block; font: 700 15px/1.2 var(--mono); color: var(--text); }
.hx-tile small { display: block; font: 10px/1.2 var(--mono); color: var(--muted); }
.hx-tile.msb { border-color: color-mix(in srgb, var(--chapter) 60%, var(--border-2)); background: color-mix(in srgb, var(--chapter) 12%, var(--surface-2)); }
.hx-meta { font-size: 13px; color: var(--muted); }
.hx-meta b { color: var(--text); font-family: var(--mono); }
.hx-sec { margin-top: 16px; }
.hx-label { display: flex; align-items: center; gap: 10px; justify-content: space-between; margin-bottom: 8px; flex-wrap: wrap; }
.hx-bin { font: 12.5px/1.7 var(--mono); color: var(--text-2); word-break: break-all; }
.hx-bin span:nth-child(odd) { color: var(--text); }
.hx-chars { display: flex; flex-wrap: wrap; gap: 6px; }
.hx-ch { text-align: center; border-radius: 9px; padding: 5px 7px; background: var(--surface-2); border: 1px solid var(--border-2); animation: pop .35s var(--spring) both; }
.hx-ch b { display: block; font: 600 15px/1.3 var(--font); color: var(--text); min-width: 16px; }
.hx-ch small { display: block; font: 11px/1.3 var(--mono); color: var(--chapter); }
`);

const MAX = (1n << 256n) - 1n;

export default function hexConverter(el, opts) {
  const mode = opts.mode || 'number';
  const { body } = frame(el, { title: 'Number converter', sub: 'Type in any box. Max 256 bits.', icon: 'hash' });

  let value = BigInt(opts.value ?? 2009);
  let order = 'be';

  const fields = [
    ['Decimal', 10, (v) => v.toString(10), (s) => BigInt(s)],
    ['Hex', 16, (v) => v.toString(16), (s) => BigInt('0x' + s.replace(/^0x/i, ''))],
    ['Binary', 2, (v) => v.toString(2), (s) => BigInt('0b' + s.replace(/^0b/i, ''))],
  ].map(([name, base, fmt, parse]) => {
    const inp = h('input.input', { spellcheck: false, autocomplete: 'off', 'aria-label': name });
    const re = base === 10 ? /^\d+$/ : base === 16 ? /^(0x)?[0-9a-f]+$/i : /^(0b)?[01]+$/;
    inp.addEventListener('input', () => {
      const s = inp.value.trim().replace(/[\s_,]/g, '');
      if (!re.test(s)) { inp.classList.add('bad'); return; }
      const v = parse(s);
      if (v > MAX) { inp.classList.add('bad'); meta.innerHTML = '<span style="color:var(--bad)">Bigger than 256 bits. Bitcoin numbers stop at 32 bytes.</span>'; return; }
      inp.classList.remove('bad');
      value = v;
      paint(inp);
    });
    return { inp, fmt, name };
  });

  const meta = h('div.hx-meta');
  const tiles = h('div.hx-tiles');
  const bin = h('div.hx-bin');
  const hexOut = out('');
  const orderSeg = seg([['be', 'Big-endian'], ['le', 'Little-endian']], order, (v) => { order = v; flip(); });

  body.append(
    h('div.hx-grid', fields.map(({ inp, name }) => h('div.field', h('label', name), inp))),
    h('div.hx-sec',
      h('div.hx-label', h('span.label', 'Bytes'), orderSeg),
      tiles,
      h('div', { style: { marginTop: '8px' } }, hexOut),
      h('div', { style: { marginTop: '8px' } }, meta)),
    h('div.hx-sec', h('div.hx-label', h('span.label', 'Bits')), bin),
  );

  // text → bytes section
  const textIn = h('input.input', { value: opts.text ?? 'Bitcoin ₿', spellcheck: false, 'aria-label': 'Text' });
  const chars = h('div.hx-chars');
  const textHex = out('');
  const textMeta = h('div.hx-meta');
  const paintText = () => {
    const parts = [...textIn.value].map((c) => ({ c, b: utf8(c) }));
    chars.replaceChildren(...parts.map(({ c, b }) => h('div.hx-ch', h('b', c === ' ' ? '␠' : c), h('small', bytesToHex(b)))));
    const all = utf8(textIn.value);
    setOut(textHex, bytesToHex(all) || ' ');
    textMeta.innerHTML = `<b>${[...textIn.value].length}</b> characters → <b>${all.length}</b> bytes (UTF-8). Most letters are 1 byte; symbols like ₿ take more.`;
  };
  textIn.addEventListener('input', paintText);
  if (mode !== 'number-only') {
    body.append(h('div.hx-sec', h('hr', { style: { margin: '6px 0 16px' } }), h('div.hx-label', h('span.label', 'Text → bytes')), textIn, h('div', { style: { marginTop: '10px' } }, chars), h('div', { style: { marginTop: '8px' } }, textHex), h('div', { style: { marginTop: '6px' } }, textMeta)));
    paintText();
  }

  const bytesOf = (v) => {
    let hx = v.toString(16);
    if (hx.length % 2) hx = '0' + hx;
    return hx.match(/../g);
  };

  let tileEls = [];
  const paintTiles = () => {
    const bs = bytesOf(value);
    tileEls = bs.map((b, i) => h(`div.hx-tile${i === 0 ? '.msb' : ''}`, h('b', b), h('small', parseInt(b, 16))));
    tiles.replaceChildren(...tileEls);
    if (order === 'le') layoutLE(false);
  };

  // move tiles to reversed positions with a FLIP animation
  const layoutLE = (animate) => {
    const n = tileEls.length;
    if (!animate || reducedMotion()) {
      tiles.replaceChildren(...(order === 'le' ? [...tileEls].reverse() : tileEls));
      return;
    }
    const first = tileEls.map((t) => t.getBoundingClientRect());
    tiles.replaceChildren(...(order === 'le' ? [...tileEls].reverse() : tileEls));
    tileEls.forEach((t, i) => {
      const last = t.getBoundingClientRect();
      const dx = first[i].left - last.left, dy = first[i].top - last.top;
      t.style.transition = 'none';
      t.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        t.style.transition = '';
        t.style.transform = '';
        t.style.transitionDelay = `${Math.min(i, 31) * 12}ms`;
        setTimeout(() => { t.style.transitionDelay = ''; }, 900);
      }));
    });
  };

  const flip = () => {
    layoutLE(true);
    paintHexOut();
  };

  const paintHexOut = () => {
    const bs = bytesOf(value);
    const shown = order === 'le' ? [...bs].reverse() : bs;
    setOut(hexOut, shown.join(''), true);
  };

  const paint = (skip) => {
    for (const f of fields) if (f.inp !== skip) { f.inp.value = f.fmt(value); f.inp.classList.remove('bad'); }
    const bs = bytesOf(value);
    const bits = value.toString(2).length;
    meta.innerHTML = `<b>${bs.length}</b> byte${bs.length > 1 ? 's' : ''} · uses <b>${value === 0n ? 0 : bits}</b> bits. Highlighted tile = most significant byte.`;
    const b = value.toString(2).padStart(bs.length * 8, '0').match(/.{8}/g);
    bin.replaceChildren(...b.map((x) => h('span', x + ' ')));
    paintTiles();
    paintHexOut();
  };
  paint();
}
