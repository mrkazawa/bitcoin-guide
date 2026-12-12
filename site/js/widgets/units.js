// BTC unit converter: type in any field, the others follow.
import { h, frame, css } from '../ui/dom.js';

css('units', `
.un-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
@media (max-width: 640px) { .un-grid { grid-template-columns: 1fr 1fr; } }
.un-grid .input { font-family: var(--mono); font-size: 15px; text-align: right; }
.un-bar { display: flex; height: 10px; border-radius: 6px; overflow: hidden; margin-top: 14px; background: var(--surface-3); }
.un-bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width .5s var(--ease); }
.un-note { font-size: 13px; color: var(--muted); margin-top: 8px; }
`);

const UNITS = [['BTC', 1e8], ['mBTC', 1e5], ['bits (µBTC)', 100], ['sats', 1]];

export default function units(el) {
  const { body } = frame(el, { title: 'Unit converter', sub: 'Type in any box', icon: 'coins' });
  let sats = 100000000;
  const inputs = UNITS.map(([name, mult]) => {
    const inp = h('input.input', { inputmode: 'decimal', 'aria-label': name });
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value.replace(/,/g, ''));
      if (!Number.isFinite(v) || v < 0) { inp.classList.add('bad'); return; }
      inp.classList.remove('bad');
      sats = Math.round(v * mult);
      paint(inp);
    });
    return { inp, name, mult };
  });
  const bar = h('i'), note = h('div.un-note');
  body.append(h('div.un-grid', inputs.map(({ inp, name }) => h('div.field', h('label', name), inp))), h('div.un-bar', bar), note);
  const paint = (skip) => {
    for (const { inp, mult } of inputs) if (inp !== skip) inp.value = (sats / mult).toLocaleString('en-US', { maximumFractionDigits: 8, useGrouping: mult === 1 });
    const pct = (sats / 21e14) * 100;
    bar.style.width = Math.max(0.4, Math.min(100, Math.log10(1 + sats) / Math.log10(21e14) * 100)) + '%';
    note.textContent = sats > 21e14 ? 'That is more than will ever exist (21,000,000 BTC).' : `= ${pct < 0.0001 ? pct.toExponential(2) : pct.toPrecision(3)}% of all bitcoin that will ever exist (bar is log scale).`;
  };
  paint();
}
