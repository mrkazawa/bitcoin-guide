// Private key generator: 256 coin flips, dice rolls or the OS random generator.
import { h, frame, btn, seg, css, out, setOut, scramble, reducedMotion, icon } from '../ui/dom.js';
import { bytesToHex, bigToBytes, randomBytes, bytesToBig } from '../lib/bytes.js';
import { N } from '../lib/secp256k1.js';
import { wifEncode } from '../lib/encoding.js';

css('privkey-gen', `
.pk-coins { display: grid; grid-template-columns: repeat(32, 1fr); gap: 3px; perspective: 600px; }
@media (max-width: 640px) { .pk-coins { grid-template-columns: repeat(16, 1fr); } }
.pk-coin { aspect-ratio: 1; border-radius: 50%; border: 0; padding: 0; cursor: pointer; position: relative; transform-style: preserve-3d;
  transition: transform .5s var(--spring); background: transparent; }
.pk-coin span { position: absolute; inset: 0; border-radius: 50%; display: grid; place-items: center; font: 700 9px/1 var(--mono); backface-visibility: hidden; }
.pk-coin .q { background: var(--surface-3); color: var(--muted); border: 1px dashed var(--border-2); }
.pk-coin .v { transform: rotateY(180deg); }
.pk-coin.b0 .v { background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border-2); }
.pk-coin.b1 .v { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-ink); }
.pk-coin.set { transform: rotateY(180deg); cursor: default; }
.pk-coin:not(.set):hover .q { border-color: var(--accent); color: var(--accent); }
.pk-meter { height: 6px; border-radius: 6px; background: var(--surface-3); overflow: hidden; }
.pk-meter i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width .3s var(--ease); }
.pk-dice { display: flex; flex-wrap: wrap; gap: 5px; min-height: 40px; }
.pk-die { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; font: 700 14px/1 var(--mono); background: var(--surface-2); border: 1px solid var(--border-2); color: var(--text); animation: pk-roll .45s var(--spring) both; }
@keyframes pk-roll { from { transform: rotate(-200deg) scale(.3); opacity: 0; } }
.pk-scale { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 4px; }
@media (max-width: 640px) { .pk-scale { grid-template-columns: 1fr; } }
.pk-scale div { padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); font-size: 13px; color: var(--muted); }
.pk-scale b { display: block; font: 700 16px/1.3 var(--mono); color: var(--text); }
.pk-bin { font: 11px/1.6 var(--mono); color: var(--muted); word-break: break-all; letter-spacing: .5px; }
.pk-bin .o { color: var(--accent); }
`);

export default function privkeyGen(el) {
  const { body, setFoot } = frame(el, { title: 'Make a private key', sub: 'A private key is just a random 256-bit number', icon: 'key', tag: 'Teaching only' });
  let bits = new Array(256).fill(null);
  let dice = [];
  let mode = 'coins';
  let timers = [];
  const stopTimers = () => { timers.forEach(clearTimeout); timers = []; };

  /* ---- coin mode ---- */
  const meter = h('i');
  const count = h('span', '0 / 256 flips');
  const coins = bits.map((_, i) => h('button.pk-coin', { type: 'button', 'aria-label': `Coin ${i + 1}`, on: { click: () => flip(i) } }, h('span.q', '?'), h('span.v', '')));
  const flip = (i) => {
    if (bits[i] !== null) return;
    const b = crypto.getRandomValues(new Uint8Array(1))[0] & 1;
    bits[i] = b;
    coins[i].classList.add('set', `b${b}`);
    coins[i].lastChild.textContent = b;
    paintCoins();
  };
  const flipMany = (n) => {
    stopTimers();
    const left = bits.map((b, i) => (b === null ? i : -1)).filter((i) => i >= 0).slice(0, n);
    const gap = reducedMotion() ? 0 : Math.max(4, 600 / left.length);
    left.forEach((i, k) => timers.push(setTimeout(() => flip(i), k * gap)));
  };
  const paintCoins = () => {
    const done = bits.filter((b) => b !== null).length;
    meter.style.width = (done / 256) * 100 + '%';
    count.textContent = `${done} / 256 flips`;
    if (done === 256) setKey(BigInt('0b' + bits.join('')));
  };
  const coinPane = h('div.stack',
    h('p', { style: { margin: 0, fontSize: '14px' } }, 'Click coins to flip them (orange = 1), or flip them all at once.'),
    h('div.pk-coins', coins),
    h('div.row', h('div.pk-meter.grow', meter), count),
    h('div.row', btn('Flip 32', () => flipMany(32), { icon: 'shuffle' }), btn('Flip all', () => flipMany(256), { cls: 'btn-primary', icon: 'zap' }),
      btn('Reset', () => { stopTimers(); bits.fill(null); coins.forEach((c) => { c.className = 'pk-coin'; c.lastChild.textContent = ''; }); paintCoins(); clearKey(); }, { cls: 'btn-ghost', icon: 'reset' })));

  /* ---- dice mode: 99 rolls of a d6 give log2(6^99) ≈ 256 bits ---- */
  const diceBox = h('div.pk-dice');
  const diceCount = h('span', '0 / 99 rolls');
  const diceMeter = h('i');
  const roll = (n) => {
    for (let k = 0; k < n && dice.length < 99; k++) {
      const v = (crypto.getRandomValues(new Uint8Array(1))[0] % 6) + 1; // tiny bias is fine for a demo
      dice.push(v);
      diceBox.append(h('span.pk-die', { style: { animationDelay: `${k * 25}ms` } }, v));
    }
    diceCount.textContent = `${dice.length} / 99 rolls`;
    diceMeter.style.width = (dice.length / 99) * 100 + '%';
    if (dice.length === 99) {
      let n6 = 0n;
      for (const d of dice) n6 = n6 * 6n + BigInt(d - 1);
      setKey(n6 % (1n << 256n));
    }
  };
  const dicePane = h('div.stack',
    h('p', { style: { margin: 0, fontSize: '14px' } }, 'Each roll of a die adds about 2.58 bits. 99 rolls ≈ 256 bits. Read the rolls as one big base-6 number.'),
    diceBox, h('div.row', h('div.pk-meter.grow', diceMeter), diceCount),
    h('div.row', btn('Roll 1', () => roll(1), { icon: 'dice' }), btn('Roll 10', () => roll(10), { icon: 'dice' }), btn('Roll all', () => roll(99), { cls: 'btn-primary', icon: 'zap' }),
      btn('Reset', () => { dice = []; diceBox.replaceChildren(); roll(0); clearKey(); }, { cls: 'btn-ghost', icon: 'reset' })));

  /* ---- random mode ---- */
  const randPane = h('div.stack',
    h('p', { style: { margin: 0, fontSize: '14px' } }, 'Real wallets ask the operating system’s secure random generator for 32 bytes. That is all a private key is.'),
    h('div.row', btn('Generate 32 random bytes', () => setKey(bytesToBig(randomBytes(32))), { cls: 'btn-primary', icon: 'zap' }),
      btn('Use key = 1', () => setKey(1n), { cls: 'btn-ghost' })));

  const panes = { coins: coinPane, dice: dicePane, random: randPane };
  const paneBox = h('div', coinPane);
  const modes = seg([['coins', 'Coin flips'], ['dice', 'Dice'], ['random', 'Computer']], mode, (v) => { mode = v; paneBox.replaceChildren(panes[v]); });

  /* ---- result ---- */
  const hexOut = out('—', 'big.accent');
  const decOut = out('—');
  const binOut = h('div.pk-bin', '—');
  const rangeEl = h('div');
  const wifC = out('—'), wifU = out('—');
  const result = h('div.stack', { style: { marginTop: '18px', opacity: 0.45, transition: 'opacity .4s' } },
    h('div.field', h('label', 'Hex (64 characters = 32 bytes)'), hexOut),
    h('div.field', h('label', 'Decimal'), decOut),
    h('div.field', h('label', 'Binary'), binOut),
    rangeEl,
    h('div.grid2',
      h('div.field', h('label', 'WIF, compressed (K… / L…)'), wifC),
      h('div.field', h('label', 'WIF, uncompressed (5…)'), wifU)));

  const clearKey = () => { result.style.opacity = 0.45; };
  function setKey(k) {
    result.style.opacity = 1;
    const hex = bytesToHex(bigToBytes(k));
    setOut(hexOut, hex);
    scramble(hexOut.firstChild, hex, { dur: 700 });
    setOut(decOut, k.toString());
    const bin = k.toString(2).padStart(256, '0');
    binOut.innerHTML = bin.replace(/1/g, '<span class="o">1</span>');
    const ok = k > 0n && k < N;
    rangeEl.replaceChildren(h(`div.status.${ok ? 'good' : 'bad'}.pop`, icon(ok ? 'check' : 'x'),
      h('span', ok ? 'Valid: 1 ≤ key < n (the number of points on the curve).' : k === 0n ? 'Zero is not allowed.' : 'Too big: must be below n. (Chance of this by luck: about 1 in 2¹²⁸.)')));
    if (ok) { setOut(wifC, wifEncode(k, true)); setOut(wifU, wifEncode(k, false)); }
    else { setOut(wifC, '—'); setOut(wifU, '—'); }
  }

  const scale = h('div.pk-scale',
    h('div', h('b', '2²⁵⁶ ≈ 1.2 × 10⁷⁷'), 'possible keys'),
    h('div', h('b', '≈ 10⁸⁰'), 'atoms in the observable universe'),
    h('div', h('b', '≈ 10⁵⁷ years'), 'to try them all at 10¹² keys/second'));

  body.append(h('div.row', { style: { marginBottom: '14px' } }, modes), paneBox, result, h('div', { style: { marginTop: '16px' } }, h('div.label', { style: { marginBottom: '6px' } }, 'How big is 256 bits?'), scale));
  setFoot(icon('alert', 16), h('span', 'Never use a key made on a website for real money. This page is for learning.'));
  return stopTimers;
}
