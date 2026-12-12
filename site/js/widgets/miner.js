// Mining: change the nonce until SHA-256(block + nonce) starts with enough zeros.
// Manual stepping and auto-mining, with live stats and luck.
import { h, frame, btn, seg, css, reducedMotion, confetti, fmt, icon } from '../ui/dom.js';
import { sha256 } from '../lib/hash.js';
import { bytesToHex } from '../lib/bytes.js';

css('miner', `
.mn-top { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: end; }
@media (max-width: 600px) { .mn-top { grid-template-columns: 1fr; } }
.mn-nonce { display: flex; align-items: center; gap: 6px; }
.mn-nonce .input { width: 130px; text-align: center; font-family: var(--mono); font-size: 15px; }
.mn-hashbox { margin-top: 14px; padding: 14px; border-radius: 12px; background: var(--bg-2); border: 1.5px solid var(--border); transition: border-color .3s, box-shadow .3s; }
.mn-hashbox.win { border-color: var(--good); box-shadow: 0 0 0 4px var(--good-soft); animation: pop .5s var(--spring); }
.mn-hash { font: 600 15px/1.5 var(--mono); word-break: break-all; color: var(--text-2); letter-spacing: .02em; }
.mn-hash .ok { color: var(--good); } .mn-hash .no { color: var(--bad); text-decoration: underline wavy; text-underline-offset: 4px; }
.mn-need { font-size: 13px; color: var(--muted); margin-top: 6px; display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.mn-stream { height: 112px; overflow: hidden; margin-top: 12px; font: 12px/1.55 var(--mono); color: var(--muted); -webkit-mask-image: linear-gradient(#000 50%, transparent); mask-image: linear-gradient(#000 50%, transparent); }
.mn-stream div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mn-stream .z { color: var(--accent); }
.mn-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 14px; }
@media (max-width: 600px) { .mn-stats { grid-template-columns: 1fr 1fr; } }
.mn-stat { padding: 10px 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--border); }
.mn-stat small { display: block; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .07em; font-weight: 650; }
.mn-stat b { font: 700 17px/1.3 var(--mono); color: var(--text); font-variant-numeric: tabular-nums; }
.mn-bar { height: 6px; border-radius: 6px; background: var(--surface-3); overflow: hidden; margin-top: 12px; }
.mn-bar i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width .15s linear; }
.mn-found { display: grid; gap: 6px; margin-top: 14px; }
.mn-found div { display: flex; gap: 10px; align-items: center; font-size: 13px; padding: 7px 10px; border-radius: 9px; background: var(--surface-2); animation: rise .4s var(--ease) both; flex-wrap: wrap; }
.mn-found b { font-family: var(--mono); }
`);

export default function miner(el, opts = {}) {
  const { body, setFoot } = frame(el, { title: 'Mine a block', sub: 'Find a nonce that makes the hash start with zeros', icon: 'pick', tag: 'Real SHA-256' });
  let height = Number(opts.height) || 840001;
  let zeros = Number(opts.zeros) || 3;
  let nonce = 0, tries = 0, running = false, alive = true, raf = 0;
  const found = [];
  const blockText = () => `Block ${height} | prev 00000000a1b2… | Alice pays Bob 1 BTC | nonce `;

  const header = h('input.input.mono', { value: blockText(), 'aria-label': 'Block data' });
  const nonceIn = h('input.input', { value: '0', inputmode: 'numeric', 'aria-label': 'Nonce' });
  const diff = seg([1, 2, 3, 4, 5].map((n) => [n, '0'.repeat(n)]), zeros, (v) => { zeros = Number(v); resetStats(); update(); });
  const hashEl = h('div.mn-hash'), needEl = h('div.mn-need'), box = h('div.mn-hashbox', hashEl, needEl);
  const stream = h('div.mn-stream');
  const st = (label) => { const b = h('b', '0'); return [h('div.mn-stat', h('small', label), b), b]; };
  const [s1, triesEl] = st('Hashes tried'), [s2, rateEl] = st('Hash rate'), [s3, expEl] = st('Expected tries'), [s4, luckEl] = st('This block');
  const bar = h('i');
  const foundEl = h('div.mn-found');

  body.append(
    h('div.mn-top',
      h('div.field', h('label', 'Block data (what gets hashed, plus the nonce)'), header),
      h('div.field', h('label', 'Difficulty: hash must start with'), diff)),
    h('div.field', { style: { marginTop: '12px' } }, h('label', 'Nonce'),
      h('div.mn-nonce',
        btn('', () => setNonce(nonce - 1), { cls: 'btn-sm', icon: 'minus', title: 'Nonce − 1' }),
        nonceIn,
        btn('', () => setNonce(nonce + 1), { cls: 'btn-sm', icon: 'plus', title: 'Nonce + 1' }),
        h('span', { style: { fontSize: '13px', color: 'var(--muted)' } }, 'Try a few by hand…'))),
    box, h('div.mn-bar', bar), h('div.mn-stats', s1, s2, s3, s4), stream, foundEl);

  const hashFor = (n) => bytesToHex(sha256(header.value + n));
  const target = () => '0'.repeat(zeros);
  const expected = () => 16 ** zeros;

  const paintHash = (hex) => {
    let i = 0;
    while (i < zeros && hex[i] === '0') i++;
    const ok = i === zeros;
    hashEl.innerHTML = `<span class="ok">${hex.slice(0, i)}</span>${ok ? '' : `<span class="no">${hex[i]}</span>`}${hex.slice(ok ? i : i + 1)}`;
    return ok;
  };
  const update = () => {
    const hex = hashFor(nonce);
    const ok = paintHash(hex);
    needEl.replaceChildren(h('span', `Need ${zeros} leading zero${zeros > 1 ? 's' : ''}: ${ok ? '✓ valid block!' : 'not yet'}`), h('span', `1 in ${fmt(expected())} hashes works`));
    box.classList.toggle('win', ok && !running);
    expEl.textContent = fmt(expected());
    return ok;
  };
  const setNonce = (n) => {
    if (running) return;
    nonce = Math.max(0, n); nonceIn.value = nonce; tries++; triesEl.textContent = fmt(tries);
    if (update()) win();
  };
  const resetStats = () => { tries = 0; triesEl.textContent = '0'; luckEl.textContent = '–'; bar.style.width = '0'; rateEl.textContent = '–'; };

  nonceIn.addEventListener('input', () => { const v = parseInt(nonceIn.value, 10); if (Number.isFinite(v)) { nonce = v; update(); } });
  header.addEventListener('input', () => { resetStats(); update(); });

  const win = () => {
    const t = tries;
    const luck = t / expected();
    found.unshift({ height, nonce, t, luck, hex: hashFor(nonce) });
    foundEl.prepend(h('div', h('span.chip.good', `#${height}`), h('span', 'nonce ', h('b', fmt(nonce))), h('span', `${fmt(t)} tries`),
      h('span.chip', { class: luck < 1 ? 'accent' : '' }, luck < 1 ? `lucky · ${luck.toFixed(2)}× expected` : `unlucky · ${luck.toFixed(2)}× expected`)));
    while (foundEl.children.length > 5) foundEl.lastChild.remove();
    luckEl.textContent = `${luck.toFixed(2)}×`;
    box.classList.remove('win'); void box.offsetWidth; box.classList.add('win');
    const r = box.getBoundingClientRect();
    if (running || t > 1) confetti(r.left + r.width / 2, r.top + 20);
  };

  const streamLine = (n, hex) => {
    const z = hex.match(/^0*/)[0].length;
    stream.prepend(h('div', { html: `${String(n).padStart(8, ' ')}  <span class="z">${hex.slice(0, z)}</span>${hex.slice(z, 48)}` }));
    while (stream.children.length > 7) stream.lastChild.remove();
  };

  const start = () => {
    if (running) return;
    running = true; show(startB, false); show(stopB, true);
    box.classList.remove('win');
    let t0 = performance.now(), count0 = tries;
    const tStart = t0, triesStart = tries;
    const tick = () => {
      if (!alive || !running) return;
      const frameStart = performance.now();
      let hex, ok = false;
      do {
        for (let k = 0; k < 200; k++) {
          nonce++; tries++;
          hex = hashFor(nonce);
          if (hex.startsWith(target())) { ok = true; break; }
        }
      } while (!ok && performance.now() - frameStart < (reducedMotion() ? 40 : 14));
      nonceIn.value = nonce;
      triesEl.textContent = fmt(tries);
      streamLine(nonce, hex);
      paintHash(hex);
      const now = performance.now();
      if (now - t0 > 400) { rateEl.textContent = `${fmt(Math.round((tries - count0) / ((now - t0) / 1000)))} H/s`; t0 = now; count0 = tries; }
      bar.style.width = `${Math.min(100, (tries / expected()) * 100)}%`;
      luckEl.textContent = `${(tries / expected()).toFixed(2)}×`;
      if (ok) { const secs = (performance.now() - tStart) / 1000; if (secs > 0.05) rateEl.textContent = `${fmt(Math.round((tries - triesStart) / secs))} H/s`; stop(); update(); win(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  const stop = () => { running = false; cancelAnimationFrame(raf); show(startB, true); show(stopB, false); };
  const show = (b, on) => { b.style.display = on ? "" : "none"; };
  const next = () => {
    stop(); height++; header.value = blockText(); nonce = 0; nonceIn.value = 0; resetStats(); stream.replaceChildren(); update();
  };

  const startB = btn('Start mining', start, { cls: 'btn-primary', icon: 'play' });
  const stopB = btn("Stop", stop, { icon: "pause" }); stopB.style.display = "none";
  setFoot(startB, stopB, btn('Next block', next, { cls: 'btn-ghost', icon: 'right' }), h('span.grow'), h('span', icon('info', 14), ' Each extra zero = 16× more work'));
  update();
  return () => { alive = false; cancelAnimationFrame(raf); };
}
