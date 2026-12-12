// Hash playground: SHA-256 / HASH256 / RIPEMD-160 / HASH160 of text or hex,
// plus an avalanche mode comparing two inputs bit by bit.
import { h, frame, css, seg, out, setOut, scramble, debounce } from '../ui/dom.js';
import { sha256, hash256, ripemd160, hash160 } from '../lib/hash.js';
import { utf8, hexToBytes, bytesToHex, isHex, bytesToBin } from '../lib/bytes.js';

css('hash-playground', `
.hp-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.hp-io { display: grid; gap: 10px; }
.hp-arrow { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 12.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .07em; }
.hp-arrow::before, .hp-arrow::after { content: ''; flex: 1; height: 1px; background: var(--border); }
.hp-arrow span { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border-2); background: var(--surface-2); color: var(--chapter); }
.hp-digest { font: 600 15px/1.6 var(--mono); color: var(--chapter); word-break: break-all; letter-spacing: .02em; padding: 12px 14px; border-radius: 11px; background: var(--bg-2); border: 1px solid color-mix(in srgb, var(--chapter) 35%, var(--border)); position: relative; }
.hp-meta { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); margin-top: 6px; }
.hp-meta b { color: var(--text); font-family: var(--mono); }
.hp-av { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .hp-av { grid-template-columns: 1fr; } }
.hp-av .hp-digest { font-size: 12.5px; }
.hp-av .hp-digest .same { color: var(--good); background: var(--good-soft); border-radius: 3px; font-weight: 700; }
.hp-score { display: flex; align-items: center; gap: 16px; margin: 16px 0 10px; flex-wrap: wrap; }
.hp-score .big { font: 800 2.1rem/1 var(--font); letter-spacing: -.03em; color: var(--text); font-variant-numeric: tabular-nums; }
.hp-score .bar { flex: 1; min-width: 160px; height: 10px; border-radius: 6px; background: var(--surface-3); position: relative; overflow: hidden; }
.hp-score .bar i { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, var(--chapter), var(--accent-2)); border-radius: 6px; transition: width .5s var(--ease); }
.hp-score .bar::after { content: ''; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 2px; background: var(--text-2); opacity: .5; }
.hp-props { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 16px; }
@media (max-width: 720px) { .hp-props { grid-template-columns: 1fr 1fr; } }
.hp-prop { padding: 10px 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--border); font-size: 12.5px; color: var(--muted); line-height: 1.4; }
.hp-prop b { display: block; color: var(--text); font-size: 13.5px; margin-bottom: 2px; }
.hp-bits { margin-top: 4px; gap: 3px; }
.hp-bits i.diff { transform: none; }
.hp-legend { font-size: 12px; color: var(--muted); margin-top: 8px; display: flex; gap: 14px; flex-wrap: wrap; }
.hp-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; vertical-align: -1px; margin-right: 5px; }
`);

const ALGOS = {
  sha256: { name: 'SHA-256', fn: sha256, bits: 256 },
  hash256: { name: 'HASH256', fn: hash256, bits: 256, note: 'SHA-256 twice' },
  ripemd160: { name: 'RIPEMD-160', fn: ripemd160, bits: 160 },
  hash160: { name: 'HASH160', fn: hash160, bits: 160, note: 'RIPEMD-160 of SHA-256' },
};

export default function hashPlayground(el, opts) {
  const { body } = frame(el, { title: 'Hash playground', sub: 'Everything is hashed live in your browser', icon: 'hash' });
  let mode = opts.mode || 'single';
  let algo = opts.algo || 'sha256';
  let fmt = 'text';

  const modeSeg = seg([['single', 'Hash'], ['avalanche', 'Avalanche']], mode, (v) => { mode = v; render(); });
  const algoSeg = seg(Object.entries(ALGOS).map(([k, a]) => [k, a.name]), algo, (v) => { algo = v; update(true); });
  const fmtSeg = seg([['text', 'Text'], ['hex', 'Hex']], fmt, (v) => { fmt = v; update(true); });
  const content = h('div');
  body.append(h('div.hp-top', modeSeg, h('div.row.tight', fmtSeg, algoSeg)), content);

  const parse = (s) => {
    if (fmt === 'hex') {
      if (!isHex(s)) throw new Error('Hex needs pairs of 0-9 a-f');
      return hexToBytes(s);
    }
    return utf8(s);
  };

  // ---- single ----
  const inA = h('textarea.textarea', { rows: 2, spellcheck: false, 'aria-label': 'Input' });
  inA.value = opts.input ?? 'Hello, Bitcoin!';
  const digest = h('div.hp-digest');
  const metaA = h('div.hp-meta');
  // ---- avalanche ----
  const av1 = h('input.input', { spellcheck: false, value: opts.a ?? 'Bitcoin', 'aria-label': 'Input A' });
  const av2 = h('input.input', { spellcheck: false, value: opts.b ?? 'bitcoin', 'aria-label': 'Input B' });
  const d1 = h('div.hp-digest'), d2 = h('div.hp-digest');
  const big = h('div.big'), barFill = h('i'), scoreTxt = h('div', { style: { fontSize: '13px', color: 'var(--muted)', maxWidth: '260px' } });
  const grid = h('div.bits.hp-bits');

  const props = h('div.hp-props',
    prop('Deterministic', 'Same input → same hash, every time.'),
    prop('Fixed size', 'Any input → always the same length.'),
    prop('One-way', 'No way back from hash to input.'),
    prop('Collision-resistant', 'Nobody can find two inputs with one hash.'));

  const render = () => {
    if (mode === 'single') {
      content.replaceChildren(h('div.hp-io', inA, h('div.hp-arrow', h('span', 'hash function')), digest, metaA), props);
    } else {
      content.replaceChildren(
        h('div.hp-av', h('div.stack', h('label.label', 'Input A'), av1, d1), h('div.stack', h('label.label', 'Input B'), av2, d2)),
        h('div.hp-score', big, h('div.bar', barFill), scoreTxt), grid,
        h('div.hp-legend', h('span', h('i', { style: { background: 'var(--accent)' } }), 'bit is different'), h('span', h('i', { style: { background: 'var(--text-2)' } }), 'bit is 1 in both'), h('span', h('i', { style: { background: 'var(--surface-3)' } }), 'bit is 0 in both'), h('span', h('i', { style: { background: 'var(--good)' } }), 'hex digit matches by chance')));
    }
    update(true);
  };

  let last = '';
  const update = (anim) => {
    const A = ALGOS[algo];
    try {
      if (mode === 'single') {
        const bytes = parse(inA.value);
        inA.classList.remove('bad');
        const hx = bytesToHex(A.fn(bytes));
        if (hx !== last) { anim ? scramble(digest, hx, { dur: 450 }) : (digest.textContent = hx); last = hx; }
        metaA.innerHTML = `<span>Input: <b>${bytes.length}</b> bytes</span><span>Output: <b>${hx.length / 2}</b> bytes = <b>${A.bits}</b> bits</span>${A.note ? `<span>${A.name} = ${A.note}</span>` : ''}`;
      } else {
        const b1 = parse(av1.value), b2 = parse(av2.value);
        av1.classList.remove('bad'); av2.classList.remove('bad');
        const h1 = A.fn(b1), h2 = A.fn(b2);
        const x1 = bytesToHex(h1), x2 = bytesToHex(h2);
        const mark = (a, b) => [...a].map((c, i) => (c === b[i] ? `<span class="same">${c}</span>` : c)).join('');
        d1.innerHTML = mark(x1, x2); d2.innerHTML = mark(x2, x1);
        const s1 = bytesToBin(h1), s2 = bytesToBin(h2);
        let diff = 0;
        if (grid.childElementCount !== A.bits) grid.replaceChildren(...Array.from({ length: A.bits }, () => h('i')));
        [...grid.children].forEach((c, i) => {
          const d = s1[i] !== s2[i];
          if (d) diff++;
          c.className = d ? 'diff' : s1[i] === '1' ? 'on' : '';
        });
        big.textContent = `${diff}/${A.bits}`;
        barFill.style.width = `${(diff / A.bits) * 100}%`;
        const pct = Math.round((diff / A.bits) * 100);
        scoreTxt.textContent = x1 === x2 ? 'Identical inputs give identical hashes.' : `${pct}% of the bits flipped. For any change, expect about half (line = 50%).`;
      }
    } catch (e) {
      (mode === 'single' ? [inA] : [av1, av2]).forEach((i) => i.classList.add('bad'));
      if (mode === 'single') { digest.textContent = e.message; last = ''; }
    }
  };
  const deb = debounce(() => update(false), 60);
  [inA, av1, av2].forEach((i) => i.addEventListener('input', deb));
  render();
}

const prop = (t, d) => h('div.hp-prop', h('b', t), d);
