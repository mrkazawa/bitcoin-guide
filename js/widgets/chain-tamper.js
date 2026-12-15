// Basics: a mini blockchain with real SHA-256. Edit any block and watch every
// later block break. Re-mine to repair: one block at a time.
import { h, frame, btn, css, sleep, reducedMotion } from '../ui/dom.js?v=55669ac1';
import { sha256 } from '../lib/hash.js?v=55669ac1';
import { bytesToHex } from '../lib/bytes.js?v=55669ac1';

css('chain-tamper', `
.ct-row { display: flex; gap: 0; overflow-x: auto; padding: 6px 2px 12px; scroll-snap-type: x proximity; }
.ct-block { flex: none; width: 230px; scroll-snap-align: start; border-radius: var(--r-lg); border: 1px solid color-mix(in srgb, var(--good) 45%, var(--border)); background: var(--bg-2);
  padding: 11px; display: grid; gap: 7px; transition: border-color .2s var(--ease), background-color .2s var(--ease); position: relative; }
.ct-block.bad { border-color: color-mix(in srgb, var(--bad) 70%, var(--border)); background: color-mix(in srgb, var(--bad) 6%, var(--bg-2)); }
.ct-block.ripple { animation: ct-rip .4s var(--ease); }
@keyframes ct-rip { from { outline: 2px solid var(--bad); outline-offset: 0; } to { outline: 2px solid transparent; outline-offset: 0; } }
.ct-block.ok-flash { animation: ct-ok .4s var(--ease); }
@keyframes ct-ok { from { outline: 2px solid var(--good); outline-offset: 0; } to { outline: 2px solid transparent; outline-offset: 0; } }
.ct-head { display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: 14px; color: var(--text); }
.ct-badge { font: 500 14px/1 var(--sans); padding: 3px 6px; border-radius: var(--r); }
.ct-block .ct-badge { color: var(--good); background: var(--good-soft); }
.ct-block.bad .ct-badge { color: var(--bad); background: var(--bad-soft); }
.ct-lbl { font-size: 14px; font-weight: 500; color: var(--muted); }
.ct-data { width: 100%; resize: none; height: 54px; padding: 6px 8px; border-radius: var(--r); border: 1px solid var(--border-2); background: var(--surface); color: var(--text); font: 14px/1.35 var(--sans); }
.ct-data:focus { outline: 2px solid var(--accent-soft); border-color: var(--accent); }
@media (max-width: 640px) { .ct-data { font-size: 16px; height: 60px; } }
.ct-hash { font: 14px/1.45 var(--mono); word-break: break-all; padding: 5px 7px; border-radius: var(--r); background: var(--surface); color: var(--text-2); }
.ct-hash .z { color: var(--good); font-weight: 600; }
.ct-block.bad .ct-hash.own .z { color: var(--bad); }
.ct-nonce { display: flex; align-items: center; justify-content: space-between; gap: 8px; font: 14px var(--mono); color: var(--text-2); }
.ct-link { flex: none; width: 26px; align-self: center; height: 0; border-top: 2px solid var(--good); position: relative; transition: border-color .2s var(--ease); }
.ct-link::after { content: ''; position: absolute; right: -2px; top: -6px; border: 5px solid transparent; border-left-color: var(--good); } /* divider */
.ct-link.bad::after { border-left-color: var(--bad); } /* divider */
.ct-link.bad { border-top: 2px dashed var(--bad); } /* divider */
.ct-sum { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 14px; }
`);

const ZEROS = 3;
const DATA = ['Genesis: hello!', 'Alice pays Bob 2', 'Bob pays Carol 1', 'Carol pays Dan 0.5', 'Dan pays Eve 0.2'];

export default function chainTamper(el) {
  const { body, setFoot } = frame(el, { title: 'Mini blockchain', sub: 'Edit a block, then re-mine the chain', tag: 'Real SHA-256' });
  const target = '0'.repeat(ZEROS);
  const blocks = DATA.map((d, i) => ({ n: i, data: d, nonce: 0, prev: '0'.repeat(64), hash: '' }));
  const hashOf = (b) => bytesToHex(sha256(`${b.n}|${b.prev}|${b.data}|${b.nonce}`));
  const mineSync = (b) => { for (;;) { b.hash = hashOf(b); if (b.hash.startsWith(target)) return; b.nonce++; } };
  // initial chain: mine everything once
  for (const b of blocks) { b.prev = b.n ? blocks[b.n - 1].hash : '0'.repeat(64); mineSync(b); }

  const row = h('div.ct-row');
  const summary = h('div.ct-sum');
  body.append(row, summary);
  const views = [];
  let alive = true, mining = null, totalWork = 0;

  const fmtHash = (hex) => { const z = hex.match(/^0*/)[0].length; return `<span class="z">${hex.slice(0, z)}</span>${hex.slice(z)}`; };
  const valid = (b) => b.hash.startsWith(target) && b.prev === (b.n ? blocks[b.n - 1].hash : '0'.repeat(64));

  blocks.forEach((b, i) => {
    const data = h('textarea.ct-data', { spellcheck: false, 'aria-label': `Block ${i} data` }, b.data);
    const prev = h('div.ct-hash'), hash = h('div.ct-hash.own'), nonce = h('b'), badge = h('span.ct-badge');
    const mineB = btn('Mine', () => mine(i), { cls: 'btn-sm' });
    const card = h('div.ct-block', h('div.ct-head', `Block #${i}`, badge),
      h('div.ct-lbl', 'Data'), data, h('div.ct-lbl', 'Previous hash'), prev,
      h('div.ct-nonce', h('span', 'Nonce ', nonce), mineB), h('div.ct-lbl', 'Hash'), hash);
    const link = i ? h('div.ct-link') : null;
    if (link) row.append(link);
    row.append(card);
    data.addEventListener('input', () => { b.data = data.value; recompute(i, true); });
    views.push({ card, prev, hash, nonce, badge, link, mineB, data });
  });

  // recompute hashes from block i onward (prev pointers follow automatically)
  const recompute = (from, animate) => {
    for (let j = from; j < blocks.length; j++) {
      const b = blocks[j];
      b.prev = j ? blocks[j - 1].hash : '0'.repeat(64);
      b.hash = hashOf(b);
    }
    paint(animate ? from : -1);
  };

  const paint = (rippleFrom = -1) => {
    let firstBad = -1;
    blocks.forEach((b, j) => {
      const v = views[j], ok = valid(b);
      if (!ok && firstBad < 0) firstBad = j;
      const wasBad = v.card.classList.contains('bad');
      v.card.classList.toggle('bad', !ok);
      v.badge.textContent = ok ? 'valid' : 'invalid';
      v.prev.innerHTML = fmtHash(b.prev);
      v.hash.innerHTML = fmtHash(b.hash);
      v.nonce.textContent = b.nonce.toLocaleString('en-US');
      if (v.link) v.link.classList.toggle('bad', !ok || !valid(blocks[j - 1]));
      if (rippleFrom >= 0 && j >= rippleFrom && !ok && !wasBad && !reducedMotion()) {
        v.card.style.animationDelay = `${(j - rippleFrom) * 110}ms`;
        v.card.classList.remove('ripple'); void v.card.offsetWidth; v.card.classList.add('ripple');
      }
    });
    summary.replaceChildren(firstBad < 0
      ? h('span.chip.good', 'Chain valid')
      : h('span.chip.bad', `Broken from block #${firstBad}: ${blocks.length - firstBad} block${blocks.length - firstBad > 1 ? 's' : ''} to re-mine`),
    h('span', { style: { color: 'var(--muted)' } }, totalWork ? `Hashes spent re-mining: ${totalWork.toLocaleString('en-US')}` : firstBad < 0 ? 'Try changing “Alice pays Bob 2” to “Alice pays Bob 20”.' : `Now press Mine on block #${firstBad}, then look at the block after it.`));
  };

  const mine = async (i) => {
    if (mining !== null) return;
    mining = i;
    views.forEach((v) => { v.mineB.disabled = true; });
    const b = blocks[i], v = views[i];
    b.prev = i ? blocks[i - 1].hash : '0'.repeat(64);
    b.nonce = 0;
    const per = reducedMotion() ? 1e9 : 60;
    await new Promise((res) => {
      const step = () => {
        if (!alive) return res();
        for (let k = 0; k < per; k++) {
          b.hash = hashOf(b); totalWork++;
          if (b.hash.startsWith(target)) break;
          b.nonce++;
        }
        v.nonce.textContent = b.nonce.toLocaleString('en-US');
        v.hash.innerHTML = fmtHash(b.hash);
        if (b.hash.startsWith(target)) res(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (!alive) return;
    recompute(i + 1, false);
    paint();
    v.card.classList.remove('ok-flash'); void v.card.offsetWidth; v.card.classList.add('ok-flash');
    mining = null;
    views.forEach((x) => { x.mineB.disabled = false; });
  };

  const mineAll = async () => {
    for (let i = 0; i < blocks.length && alive; i++) if (!valid(blocks[i])) { await mine(i); await sleep(150); }
  };
  const resetB = btn('Reset', () => {
    if (mining !== null) return;
    blocks.forEach((b, i) => { b.data = DATA[i]; b.nonce = 0; views[i].data.value = DATA[i]; b.prev = i ? blocks[i - 1].hash : '0'.repeat(64); mineSync(b); });
    totalWork = 0; paint();
  }, { cls: 'btn-ghost' });
  setFoot(btn('Re-mine all broken blocks', mineAll), resetB, h('span.grow'), h('span', `Valid = hash starts with ${target} and links to the block before`));
  paint();
  return () => { alive = false; };
}
