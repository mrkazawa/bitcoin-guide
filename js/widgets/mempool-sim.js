// Mempool & fee market: transactions wait; each block takes the highest fee rates that fit.
import { h, frame, css, btn, seg, icon, onVisible, fmt, toast, reducedMotion } from '../ui/dom.js?v=55669ac1';

css('mempool-sim', `
.mp-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 14px; }
.mp-main { display: grid; grid-template-columns: minmax(0, 1fr) 230px; gap: 14px; }
@media (max-width: 720px) { .mp-main { grid-template-columns: 1fr; } }
.mp-box { border-radius: var(--r-lg); border: 1px solid var(--border); background: var(--bg-2); padding: 10px; min-width: 0; }
.mp-box h4 { margin: 0 0 8px; display: flex; justify-content: space-between; gap: 8px; font: 600 14px var(--sans); color: var(--text-2); }
.mp-box h4 span + span { font-weight: 400; color: var(--muted); }
.mp-pool { display: flex; flex-wrap: wrap; gap: 4px; align-content: flex-start; min-height: 230px; max-height: 300px; overflow: hidden; position: relative; }
.mp-tx { height: 24px; border-radius: 2px; flex: none; display: grid; place-items: center; font: 600 14px/1 var(--mono); color: var(--text); position: relative; border: 1px solid transparent; will-change: transform; }
.mp-tx.nb { border-color: color-mix(in srgb, var(--text) 45%, transparent); }
.mp-tx.you { outline: 2px solid var(--accent); outline-offset: 1px; z-index: 2; }
.mp-tx.you::after { content: 'You'; position: absolute; top: -15px; right: -4px; font: 600 14px/1 var(--sans); background: var(--accent-fill); color: var(--accent-ink); padding: 2px 3px; border-radius: 2px; }
.mp-block { min-height: 120px; display: flex; flex-wrap: wrap; gap: 3px; align-content: flex-start; padding: 8px; border-radius: var(--r); border: 1px dashed var(--border-2); transition: border-color .2s var(--ease), background-color .2s var(--ease); }
.mp-block.sealing { border-style: solid; border-color: var(--good); background: var(--good-soft); }
.mp-cap { height: 6px; border-radius: 1px; background: var(--surface-3); overflow: hidden; margin: 8px 0 4px; }
.mp-cap i { display: block; height: 100%; width: 0; background: var(--good); transition: width .25s var(--ease); }
.mp-timer { height: 3px; border-radius: 1px; background: var(--surface-3); overflow: hidden; margin-top: 6px; }
.mp-timer i { display: block; height: 100%; width: 0; background: var(--muted); }
.mp-chain { display: grid; gap: 6px; margin-top: 10px; }
.mp-chain .bk { padding: 8px 10px; border-radius: var(--r); background: var(--surface); border: 1px solid var(--border); font-size: 14px; color: var(--text-2); animation: rise .2s var(--ease) both; }
.mp-chain .bk b { color: var(--text); font-family: var(--mono); }
.mp-chain .bk.mine { border-color: var(--accent); }
.mp-you { margin-top: 14px; display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; padding: 12px 14px; border-radius: var(--r-lg); border: 1px solid var(--border-2); background: var(--surface-2); }
@media (max-width: 560px) { .mp-you { grid-template-columns: 1fr; } }
.mp-you .rate { font: 600 20px var(--mono); color: var(--accent); }
.mp-msg { font-size: 14px; color: var(--text-2); margin-top: 6px; min-height: 1.3em; }
.mp-legend { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--muted); flex-wrap: wrap; }
/* data scale: matches color() below (low fee → accent → bad) */
.mp-legend i { width: 90px; height: 8px; border-radius: 1px; background: linear-gradient(90deg, var(--surface-3), var(--accent), var(--bad)); }
`);

const CAP = 4000;            // toy block size in vB
// fee rates a node relays: from 0.1 sat/vB (the default minimum since Bitcoin Core 29.1, 2025) upward
const STOPS = [0.1, 0.2, 0.3, 0.5, 0.7, ...Array.from({ length: 150 }, (_, i) => i + 1)];
const SIZES = [110, 141, 141, 141, 170, 225, 250, 300, 420, 560];
const MAX_POOL = 64;
const MINE_EVERY = 9000;     // ms (a "10-minute" block, sped up)
const color = (r) => {
  const t = Math.max(0, Math.min(1, Math.log(r) / Math.log(120)));
  return t < 0.6
    ? `color-mix(in srgb, var(--accent) ${Math.round((t / 0.6) * 100)}%, var(--surface-3))`
    : `color-mix(in srgb, var(--bad) ${Math.round(((t - 0.6) / 0.4) * 100)}%, var(--accent))`;
};

export default function mempoolSim(el) {
  const { body, setFoot } = frame(el, { title: 'Mempool', sub: 'Broadcast a transaction and watch it get mined', tag: 'Simulation' });
  let traffic = 1, auto = true, height = 870000, uid = 0;
  let pool = [];             // {id, size, rate, el, you}
  let mining = false, lastMine = performance.now();
  let you = null, youT0 = 0;

  const poolEl = h('div.mp-pool');
  const poolInfo = h('span');
  const blockEl = h('div.mp-block');
  const capBar = h('i'), timerBar = h('i');
  const nextInfo = h('div', { style: { fontSize: '14px', color: 'var(--muted)' } });
  const chain = h('div.mp-chain');
  const autoB = btn('Auto-mine: on', () => { auto = !auto; autoB.lastChild.textContent = `Auto-mine: ${auto ? 'on' : 'off'}`; lastMine = performance.now(); }, { cls: 'btn-sm' });
  const mineB = btn('Mine a block now', () => mine(), { cls: 'btn-sm' });

  const rate = h('input.range', { type: 'range', min: 0, max: STOPS.length - 1, value: STOPS.indexOf(12), 'aria-label': 'Your fee rate' });
  const rateV = () => STOPS[+rate.value];
  const rateOut = h('span.rate');
  const feeOut = h('span', { style: { fontSize: '14px', color: 'var(--text-2)' } });
  const msg = h('div.mp-msg', 'Pick a fee rate and broadcast your own transaction.');
  const sendB = btn('Broadcast my tx', () => sendYours(), { cls: 'btn-primary' });
  const MY_SIZE = 141;
  const paintRate = () => { rateOut.textContent = `${rateV()} sat/vB`; feeOut.textContent = ` = ${fmt(Math.ceil(rateV() * MY_SIZE))} sats fee for a ${MY_SIZE} vB tx`; sendB.lastChild.textContent = you ? 'Bump fee (RBF)' : 'Broadcast my tx'; };
  rate.addEventListener('input', paintRate);

  body.append(
    h('div.mp-top', h('span.label', 'Traffic'), seg([[0.4, 'Calm'], [1, 'Busy'], [2.6, 'Frenzy']], 1, (v) => { traffic = Number(v); }), h('span.grow'), autoB, mineB),
    h('div.mp-main',
      h('div.mp-box', h('h4', h('span', 'Mempool (waiting)'), poolInfo), poolEl,
        h('div.mp-legend', { style: { marginTop: '8px' } }, 'low fee', h('i'), 'high fee', h('span.grow'), h('span', { style: { border: '1px solid var(--text-2)', borderRadius: '2px', padding: '0 4px' } }, 'outlined'), '= fits next block')),
      h('div.mp-box', h('h4', h('span', `Next block`), h('span', `${fmt(CAP)} vB`)), blockEl, h('div.mp-cap', capBar), nextInfo, h('div.mp-timer', timerBar), chain)),
    h('div.mp-you',
      h('div', h('div', h('span.label', 'Your fee rate  '), rateOut, feeOut), rate, msg),
      sendB));
  setFoot(h('span', 'Box width = size (vB). Toy numbers: a real block holds about 1,000,000 vB and comes every ~10 minutes.'));
  paintRate();

  const makeTx = (r, size, isYou = false) => {
    const t = { id: ++uid, size, rate: r, you: isYou };
    t.el = h(`div.mp-tx${isYou ? '.you' : ''}`, { title: `${size} vB · ${r} sat/vB · fee ${fmt(Math.ceil(size * r))} sats`, style: { width: `${Math.round(size / 9)}px`, background: color(r) } }, size / 9 > String(r).length * 8.5 + 4 ? String(r) : '');
    return t;
  };

  // FLIP: animate boxes from old to new positions after re-ordering
  const flip = (els, mutate, { dur = 420, stagger = 0 } = {}) => {
    const first = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    mutate();
    if (reducedMotion()) return;
    els.forEach((e, i) => {
      const a = first.get(e), b = e.getBoundingClientRect();
      if (!a || !e.isConnected) return;
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: dur, delay: i * stagger, easing: 'ease-out', fill: 'backwards' });
    });
  };

  const relayout = () => {
    pool.sort((a, b) => b.rate - a.rate || a.id - b.id);
    // mark what would fit in the next block
    let used = 0;
    for (const t of pool) { const fit = used + t.size <= CAP; if (fit) used += t.size; t.el.classList.toggle('nb', fit); t.fit = fit; }
    const minIn = pool.filter((t) => t.fit).reduce((m, t) => Math.min(m, t.rate), Infinity);
    nextInfo.textContent = pool.length ? `Next block would include ${pool.filter((t) => t.fit).length} txs, min ${minIn === Infinity ? '-' : minIn} sat/vB` : 'Mempool is empty';
    poolInfo.textContent = `${pool.length} txs · ${fmt(pool.reduce((a, t) => a + t.size, 0))} vB`;
    flip(pool.map((t) => t.el), () => pool.forEach((t) => poolEl.append(t.el)));
    if (you) {
      const pos = pool.indexOf(you);
      if (pos >= 0) msg.innerHTML = you.fit ? `Waiting… you’re <b>#${pos + 1}</b> in line and <b style="color:var(--good)">inside the next block</b>.` : `Waiting… you’re <b>#${pos + 1}</b> in line, <b style="color:var(--bad)">below the cut-off</b>. Raise the fee (RBF) or wait for calmer traffic.`;
    }
  };

  const arrive = (t) => {
    pool.push(t);
    poolEl.append(t.el);
    if (!reducedMotion()) t.el.animate([{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    // evict the cheapest when the pool is full (never the user's)
    while (pool.length > MAX_POOL) {
      const victims = pool.filter((x) => !x.you).sort((a, b) => a.rate - b.rate);
      const v = victims[0]; if (!v) break;
      pool.splice(pool.indexOf(v), 1);
      v.el.remove();
    }
    relayout();
  };

  const randomRate = () => {
    const base = Math.exp(Math.log(0.1) + Math.random() * Math.log(400)); // 0.1..40 log-uniform
    const r = base * (0.6 + traffic * 0.6) + (traffic > 2 ? Math.random() * 40 : 0);
    return r < 1 ? Math.max(0.1, Math.round(r * 10) / 10) : Math.round(r);
  };

  const sendYours = () => {
    const r = rateV();
    if (you) {
      if (r <= you.rate) { msg.textContent = `RBF needs a higher fee than your current ${you.rate} sat/vB.`; return; }
      pool.splice(pool.indexOf(you), 1); you.el.remove();
      toast(`Replaced: ${you.rate} → ${r} sat/vB`);
    } else youT0 = performance.now();
    you = makeTx(r, MY_SIZE, true);
    arrive(you);
    paintRate();
  };

  const mine = async () => {
    if (mining) return;
    mining = true; mineB.disabled = true;
    lastMine = performance.now();
    pool.sort((a, b) => b.rate - a.rate || a.id - b.id);
    let used = 0;
    const picked = [];
    for (const t of pool) if (used + t.size <= CAP) { used += t.size; picked.push(t); }
    pool = pool.filter((t) => !picked.includes(t));
    flip(picked.map((t) => t.el), () => picked.forEach((t) => blockEl.append(t.el)), { dur: 650, stagger: 18 });
    capBar.style.width = `${(used / CAP) * 100}%`;
    relayout();
    await wait(800 + picked.length * 18);
    blockEl.classList.add('sealing');
    await wait(650);
    const fees = picked.reduce((a, t) => a + Math.ceil(t.size * t.rate), 0);
    const rates = picked.map((t) => t.rate).sort((a, b) => a - b);
    const mineHad = picked.find((t) => t.you);
    const bk = h(`div.bk${mineHad ? '.mine' : ''}`, h('b', `#${fmt(++height)}`), ` · ${picked.length} txs · fees ${fmt(fees)} sats`, h('br'),
      picked.length ? `fee rates ${rates[0]}–${rates[rates.length - 1]} sat/vB` : 'empty block');
    chain.prepend(bk);
    while (chain.children.length > 3) chain.lastChild.remove();
    blockEl.replaceChildren(); blockEl.classList.remove('sealing'); capBar.style.width = '0';
    if (mineHad) {
      const secs = ((performance.now() - youT0) / 1000).toFixed(1);
      msg.innerHTML = `<b style="color:var(--good)">Confirmed</b> in block #${fmt(height)} after ${secs}s at ${mineHad.rate} sat/vB (fee ${fmt(Math.ceil(mineHad.rate * MY_SIZE))} sats).`;
      toast('Your transaction is confirmed');
      you = null; paintRate();
    }
    mining = false; mineB.disabled = false;
    lastMine = performance.now();
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));

  // seed + loop (runs only while visible)
  for (let i = 0; i < 22; i++) { const t = makeTx(randomRate(), SIZES[(Math.random() * SIZES.length) | 0]); pool.push(t); poolEl.append(t.el); }
  relayout();
  let visible = false, raf = 0, acc = 0, last = performance.now();
  const loop = (now) => {
    const dt = now - last; last = now;
    if (visible && !mining) {
      acc += dt * traffic * 0.0024;
      while (acc >= 1) { acc -= 1; arrive(makeTx(randomRate(), SIZES[(Math.random() * SIZES.length) | 0])); }
      if (auto) {
        const p = (now - lastMine) / MINE_EVERY;
        timerBar.style.width = `${Math.min(100, p * 100)}%`;
        if (p >= 1) mine();
      } else timerBar.style.width = '0';
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const stopVis = onVisible(el, (v) => { visible = v; if (v) lastMine = performance.now(); }, { once: false, threshold: 0.15 });
  return () => { cancelAnimationFrame(raf); stopVis(); };
}
void icon;
