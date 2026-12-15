// Public key lab: private key × G = public key point; compressed vs uncompressed; one-way.
import { h, frame, btn, seg, css, out, setOut, icon, sleep, reducedMotion, fmt } from '../ui/dom.js?v=55669ac1';
import { bytesToHex, bigToBytes, randomBytes, bytesToBig } from '../lib/bytes.js?v=55669ac1';
import { N, G, mul, add, pointToBytes } from '../lib/secp256k1.js?v=55669ac1';

css('pubkey-lab', `
.pb-steps { display: flex; flex-wrap: wrap; gap: 2px; min-height: 18px; }
.pb-steps i { width: 6px; height: 14px; border-radius: 2px; background: var(--surface-3); transition: background-color .2s var(--ease); }
.pb-steps i.d.on { background: var(--violet); }
.pb-steps i.a.on { background: var(--accent-fill); }
.pb-legend { font-size: 14px; color: var(--muted); display: flex; gap: 14px; flex-wrap: wrap; }
.pb-legend b { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
.pb-key { font: 14px/1.7 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); }
.pb-key span { border-radius: 2px; padding: 1px 2px; transition: background-color .2s var(--ease), color .2s var(--ease); }
.pb-key .pre { background: color-mix(in srgb, var(--violet) 22%, transparent); color: var(--violet); font-weight: 600; }
.pb-key .x { color: var(--info); }
.pb-key .y { color: var(--good); }
.pb-key .y.gone { text-decoration: line-through; opacity: .35; }
.pb-key .last { background: var(--accent-fill); color: var(--accent-ink); font-weight: 600; }
.pb-par { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--text-2); flex-wrap: wrap; }
.pb-par .chip { font-family: var(--mono); }
.pb-rev { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
@media (max-width: 640px) { .pb-rev { grid-template-columns: 1fr; } }
.pb-rev div { padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); font-size: 14px; color: var(--muted); }
.pb-rev b { display: block; font: 600 16px/1.3 var(--mono); color: var(--text); }
`);

export default function pubkeyLab(el) {
  const { body } = frame(el, { title: 'Private key → public key', sub: 'Change the private key to see the public key.' });
  let d = 1n, P = G, fmtMode = 'compressed';

  const inp = h('input.input.mono', { value: '1', 'aria-label': 'Private key', spellcheck: false });
  const err = h('div.w-error');
  const steps = h('div.pb-steps');
  const stepNote = h('div.pb-legend', h('span', h('b', { style: { background: 'var(--violet)' } }), 'double'), h('span', h('b', { style: { background: 'var(--accent-fill)' } }), 'add G'), h('span.grow'));
  const xOut = out('—'), yOut = out('—');
  const keyBox = h('div.pb-key');
  const parity = h('div.pb-par');
  const sizeChip = h('span.chip.accent');

  let anim = 0;
  const compute = async () => {
    const raw = inp.value.trim();
    try {
      d = /^[0-9]+$/.test(raw) && raw.length < 70 ? BigInt(raw) : BigInt('0x' + raw.replace(/^0x/i, ''));
      if (d <= 0n || d >= N) throw new Error('Key must be between 1 and n − 1');
      err.textContent = ''; inp.classList.remove('bad');
    } catch (e) { err.textContent = e.message.includes('Cannot convert') ? 'Enter a decimal number or hex' : e.message; inp.classList.add('bad'); return; }
    P = mul(d);
    setOut(xOut, bytesToHex(bigToBytes(P.x)), true);
    setOut(yOut, bytesToHex(bigToBytes(P.y)), true);
    paintKey();
    // double-and-add visual: one bar per operation
    const bin = d.toString(2);
    const ops = [];
    for (let i = 1; i < bin.length; i++) { ops.push('d'); if (bin[i] === '1') ops.push('a'); }
    stepNote.lastChild.textContent = `${bin.length - 1} doublings + ${ops.filter((o) => o === 'a').length} additions = ${fmt(ops.length)} steps`;
    steps.replaceChildren(...ops.slice(0, 400).map((o) => h(`i.${o}`)));
    const my = ++anim;
    const bars = [...steps.children];
    if (reducedMotion()) { bars.forEach((b) => b.classList.add('on')); return; }
    for (let i = 0; i < bars.length; i += 4) {
      if (my !== anim) return;
      for (let k = i; k < i + 4 && k < bars.length; k++) bars[k].classList.add('on');
      await sleep(8);
    }
  };

  const paintKey = () => {
    const x = bytesToHex(bigToBytes(P.x)), y = bytesToHex(bigToBytes(P.y));
    const even = (P.y & 1n) === 0n;
    const comp = fmtMode === 'compressed';
    keyBox.replaceChildren(
      h('span.pre.pop', comp ? (even ? '02' : '03') : '04'),
      h('span.x', x),
      h('span', { class: `y${comp ? ' gone' : ''}` }, y.slice(0, -1), h('span.last', y.slice(-1))));
    sizeChip.textContent = comp ? '33 bytes' : '65 bytes';
    parity.replaceChildren(
      h('span', 'Last hex digit of y:'), h('span.chip', y.slice(-1)),
      h('span', '→'), h(`span.chip.${even ? 'good' : 'accent'}`, even ? 'even → prefix 02' : 'odd → prefix 03'),
      h('span', { style: { color: 'var(--muted)', fontSize: '14px' } }, 'For each x there are only two possible y values (one even, one odd), so one bit is enough.'));
  };

  const fmtSeg = seg([['compressed', 'Compressed'], ['uncompressed', 'Uncompressed']], fmtMode, (v) => { fmtMode = v; paintKey(); });

  /* ---- one-way demo ---- */
  const revOut = h('div.pb-rev',
    h('div', h('b', '—'), 'keys tried'), h('div', h('b', '—'), 'per second here'), h('div', h('b', '≈ 2¹²⁸'), 'steps the best known attack needs'));
  const revStatus = h('div');
  let revRun = false;
  const reverse = async () => {
    if (revRun) { revRun = false; return; }
    revRun = true; revBtn.lastChild.textContent = 'Stop';
    const target = P;
    let k = 1n, Q = G;
    const t0 = performance.now();
    revStatus.replaceChildren();
    while (revRun) {
      for (let i = 0; i < 300; i++) {
        if (Q.x === target.x && Q.y === target.y) { revRun = false; break; }
        Q = add(Q, G); k++;
      }
      const secs = (performance.now() - t0) / 1000;
      revOut.children[0].firstChild.textContent = fmt(Number(k));
      revOut.children[1].firstChild.textContent = fmt(Math.round(Number(k) / Math.max(secs, 0.001)));
      if (!revRun) break;
      if (secs > 8) { revRun = false; break; }
      await sleep(0);
    }
    const found = Q.x === target.x && Q.y === target.y;
    revStatus.replaceChildren(h(`div.status.${found ? 'bad' : 'good'}.pop`, icon(found ? 'alert' : 'shield'),
      h('span', found ? `Found it: the private key is ${k}. Tiny keys are guessable, so real keys are random 256-bit numbers.` : 'Gave up. For a random key this would take far longer than the age of the universe.')));
    revBtn.lastChild.textContent = 'Try to reverse it';
  };
  const revBtn = btn('Try to reverse it', reverse);

  inp.addEventListener('input', () => { clearTimeout(inp._t); inp._t = setTimeout(compute, 250); });

  body.append(
    h('div.field', h('label', 'Private key (decimal or hex)'), h('div.row', h('div.grow', inp),
      btn('1', () => { inp.value = '1'; compute(); }, { cls: 'btn-sm' }),
      btn('2', () => { inp.value = '2'; compute(); }, { cls: 'btn-sm' }),
      btn('Random', () => { inp.value = bytesToHex(randomBytes(32)); compute(); }, { cls: 'btn-sm' })), err),
    h('div.field', { style: { marginTop: '14px' } }, h('label', 'Double-and-add: how the computer multiplies by G'), steps, stepNote),
    h('div.grid2', { style: { marginTop: '14px' } }, h('div.field', h('label', 'x coordinate'), xOut), h('div.field', h('label', 'y coordinate'), yOut)),
    h('div.row', { style: { marginTop: '18px', marginBottom: '8px' } }, h('div.label.grow', 'Public key as bytes'), sizeChip, fmtSeg),
    keyBox, h('div', { style: { marginTop: '10px' } }, parity),
    h('div.field', { style: { marginTop: '20px' } }, h('label', 'Can we go back from the public key?'),
      h('p', { style: { margin: '0 0 8px', fontSize: '14px' } }, 'Brute force: add G again and again until we hit the public key. Works for key 1-1000. Try a random key.'),
      h('div.row', revBtn), revOut, revStatus),
  );
  compute();
  return () => { revRun = false; anim++; };
}
