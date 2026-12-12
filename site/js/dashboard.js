// Home dashboard: Bitcoin right now, from the public mempool.space API.
// Every figure links to the lesson that explains it. The last good snapshot is
// kept in localStorage, so a repeat visit (or an offline one) shows numbers at once.
import { h, css, store } from './ui/dom.js';
import { HALVING, supplyAt, rewardAt } from './lib/supply.js';

const API = 'https://mempool.space/api';
const EVERY = 30_000;               // refresh while the page is open and visible

css('dashboard', `
.dash { padding: 40px 0 8px; }
.dash-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; margin-bottom: 18px; }
.dash-head h1 { font: 700 clamp(1.9rem, 4.6vw, 2.5rem)/1.1 var(--sans); letter-spacing: -0.02em; margin: 0; }
.dash-state { font-size: 14px; color: var(--muted); }
.dash-state.bad { color: var(--bad); }
.dash-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr)); gap: 12px; }
@media (max-width: 520px) { .dash-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } }
.stat { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 14px 16px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); color: var(--text); text-decoration: none; transition: border-color .15s var(--ease), background .15s var(--ease); }
.stat:hover { border-color: var(--border-2); background: var(--surface-2); }
.stat:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.stat-k { font: 700 14px var(--sans); color: var(--text-2); }
.stat-v { font: 700 1.6rem/1.15 var(--sans); font-variant-numeric: tabular-nums; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.stat-v small { font-size: max(0.6em, 14px); font-weight: 700; color: var(--text-2); margin-left: 3px; }
.stat-s { font-size: 14px; line-height: 1.4; color: var(--text-2); font-variant-numeric: tabular-nums; }
.stat-bar { height: 6px; margin: 6px 0 2px; border-radius: 3px; background: var(--surface-3); overflow: hidden; }
.stat-bar i { display: block; height: 100%; background: var(--accent-fill); border-radius: 3px; transition: width .4s var(--ease); }
.stat-l { margin-top: auto; padding-top: 8px; font-size: 14px; font-weight: 700; color: var(--accent); }
.stat:hover .stat-l { text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 520px) { .stat { padding: 12px; } .stat-v { font-size: 1.3rem; } .lp { display: none; } }
.chain-h { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 26px 0 10px; }
.chain-h h2 { font: 700 var(--fs-lg) var(--sans); margin: 0; }
.chain-h a { font-size: 14px; font-weight: 700; }
.chain { overflow-x: auto; overscroll-behavior-x: contain; padding-bottom: 4px; }
.chain-row { display: grid; grid-template-columns: repeat(7, minmax(128px, 1fr)); gap: 10px; min-width: 940px; }
.blk { display: grid; gap: 2px; padding: 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); font-size: 14px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.blk b { font: 700 1.05rem var(--sans); color: var(--text); }
.blk.next { border-style: dashed; background: var(--accent-soft); }
.blk.next b { color: var(--accent); }
.blk.fresh { animation: rise .35s var(--ease) both; }
.blk .pool { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dash-src { margin: 10px 0 0; font-size: 14px; color: var(--muted); }
`);

const n0 = (x) => Math.round(x).toLocaleString('en-US');
const fee = (v) => (v == null ? '…' : v < 1 ? v.toFixed(2) : v < 10 ? (+v.toFixed(1)).toString() : n0(v));
const ago = (sec) => { const s = Math.max(0, Date.now() / 1000 - sec); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min ago`; };
const inDays = (ms) => { const d = ms / 86_400_000; return d < 1 ? `${Math.max(1, Math.round(d * 24))} hours` : d < 60 ? `${Math.round(d)} days` : `${(d / 30.44).toFixed(0)} months`; };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sci = (x) => { const e = Math.floor(Math.log10(x)); return `${(x / 10 ** e).toFixed(1)} × 10${[...String(e)].map((c) => SUP[c]).join('')}`; };
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const get = (path) => fetch(API + path, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

export function dashboard() {
  const snap = store.get().dash || {};
  let lastOk = snap.at || 0, failed = false, prevTip = snap.blocks?.[0]?.height;

  const stateEl = h('span.dash-state', { 'aria-live': 'polite' });
  const grid = h('div.dash-grid');
  const row = h('div.chain-row');
  const el = h('section.dash', { 'aria-label': 'Bitcoin right now' },
    h('div.dash-head', h('h1', 'Bitcoin right now'), stateEl),
    grid,
    h('div.chain-h', h('h2', 'The latest blocks'), h('a', { href: '#/learn/blockchain-basics' }, 'How blocks chain together →')),
    h('div.chain', row),
    h('p.dash-src', 'Live data from the public ', h('a', { href: 'https://mempool.space', rel: 'noopener', target: '_blank' }, 'mempool.space'), ' API, refreshed every 30 seconds.'));

  const card = (k, v, sub, lesson, label, bar) => h('a.stat', { href: `#/learn/${lesson}` },
    h('span.stat-k', k), h('span.stat-v', v), bar != null && h('span.stat-bar', { role: 'img', 'aria-label': `${Math.round(bar)}%` }, h('i', { style: { width: `${Math.min(100, Math.max(0, bar))}%` } })),
    h('span.stat-s', sub), h('span.stat-l', h('span.lp', 'Learn: '), `${label} →`));

  function paint(fresh = false) {
    const d = store.get().dash || {};
    const tip = d.blocks?.[0];
    const H = tip?.height;
    const usd = d.prices?.USD;
    const nx = d.next || [], m = d.mempool, da = d.diff, nb = d.next?.[0];
    const avg = da?.timeAvg || 600_000;
    const dash = '…';
    const cards = [
      card('Block height', H ? n0(H) : dash, tip ? `Last block ${ago(tip.timestamp)}` : 'Loading', 'blockchain-basics', 'Blocks & the chain'),
      card('Price', usd ? `$${n0(usd)}` : dash, usd ? `1 dollar = ${n0(1e8 / usd)} sats` : 'Loading', 'what-is-bitcoin', 'What is Bitcoin?'),
      card('Fee for the next block', nb ? [fee(nb.medianFee), h('small', 'sat/vB')] : dash,
        nb ? `In ~30 min ${fee((nx[2] || nx.at(-1)).medianFee)} · in ~1 hour ${fee((nx[5] || nx.at(-1)).medianFee)}` : 'Loading', 'fees', 'Fees & the mempool'),
      card('Waiting in the mempool', m ? [n0(m.count), h('small', 'txs')] : dash,
        m ? `${(m.vsize / 1e6).toFixed(1)} MvB, about ${Math.max(1, Math.ceil(m.vsize / 1e6))} blocks of space` : 'Loading', 'fees', 'Fees & the mempool'),
      card('Hashrate', d.hash ? [n0(d.hash / 1e18), h('small', 'EH/s')] : dash,
        d.difficulty ? `About ${sci(d.difficulty * 2 ** 32)} guesses to find one block` : 'Loading', 'mining-basics', 'Mining'),
      card('Next difficulty change', da ? `${da.difficultyChange > 0 ? '+' : ''}${da.difficultyChange.toFixed(1)}%` : dash,
        da ? `Estimate · in ${n0(da.remainingBlocks)} blocks (${inDays(da.remainingTime)})` : 'Loading', 'difficulty-adjustment', 'Difficulty adjustment', da ? da.progressPercent : null),
      card('Coins mined', H ? [(supplyAt(H) / 1e8).toLocaleString('en-US', { maximumFractionDigits: 0 }), h('small', 'BTC')] : dash,
        H ? `${(supplyAt(H) / 21e14 * 100).toFixed(2)}% of the 21 million cap` : 'Loading', 'supply', 'Block reward & 21 million', H ? supplyAt(H) / 21e14 * 100 : null),
      card('Next halving', H ? [n0(HALVING - (H % HALVING)), h('small', 'blocks')] : dash,
        H ? `About ${day(Date.now() + (HALVING - (H % HALVING)) * avg)} · reward ${rewardAt(H)} → ${rewardAt(H + HALVING)} BTC` : 'Loading', 'supply', 'Block reward & 21 million',
        H ? (H % HALVING) / HALVING * 100 : null),
    ];
    grid.replaceChildren(...cards);

    const blocks = (d.blocks || []).slice(0, 6);
    row.replaceChildren(
      h('div.blk.next', h('b', 'Next block'), nb ? [h('span', 'being mined now'), h('span', `${n0(nb.nTx)} txs`), h('span', `median ${fee(nb.medianFee)} sat/vB`)] : h('span', '…')),
      ...blocks.map((b, i) => h(`div.blk${fresh && i === 0 && b.height !== prevTip ? '.fresh' : ''}`,
        h('b', `#${n0(b.height)}`), h('span', ago(b.timestamp)), h('span', `${n0(b.tx_count)} txs · ${(b.size / 1e6).toFixed(2)} MB`),
        h('span.pool', b.extras?.pool?.name || ' '))));
    if (fresh) prevTip = blocks[0]?.height;
    paintState();
  }

  function paintState() {
    stateEl.classList.toggle('bad', failed);
    stateEl.textContent = !lastOk ? (failed ? 'Live data unavailable right now' : 'Loading live data…')
      : failed ? `Offline · showing data from ${ago(lastOk / 1000)}` : `Updated ${ago(lastOk / 1000)}`;
  }

  async function load() {
    const old = store.get().dash || {};
    const [blocks, mempool, next, prices] = await Promise.allSettled([get('/v1/blocks'), get('/mempool'), get('/v1/fees/mempool-blocks'), get('/v1/prices')]);
    const v = (r, k) => (r.status === 'fulfilled' ? r.value : old[k]);
    const d = { ...old, blocks: v(blocks, 'blocks'), mempool: v(mempool, 'mempool'), next: v(next, 'next'), prices: v(prices, 'prices') };
    if (d.mempool) d.mempool = { count: d.mempool.count, vsize: d.mempool.vsize };   // drop the big histogram
    if (d.next) d.next = d.next.slice(0, 6).map(({ nTx, medianFee }) => ({ nTx, medianFee }));
    if (d.blocks) d.blocks = d.blocks.slice(0, 6).map(({ height, timestamp, tx_count, size, extras }) => ({ height, timestamp, tx_count, size, extras: { pool: { name: extras?.pool?.name } } }));
    // difficulty and hashrate change per block: refetch only when the tip moves
    if (d.blocks?.[0]?.height !== old.blocks?.[0]?.height || !old.diff || !old.hash) {
      const [diff, hash] = await Promise.allSettled([get('/v1/difficulty-adjustment'), get('/v1/mining/hashrate/3d')]);
      if (diff.status === 'fulfilled') d.diff = diff.value;
      if (hash.status === 'fulfilled') { d.hash = hash.value.currentHashrate; d.difficulty = hash.value.currentDifficulty; }
    }
    failed = blocks.status === 'rejected';
    if (!failed) { lastOk = Date.now(); d.at = lastOk; }
    store.set({ dash: d });
    paint(true);
  }

  paint();
  // keep going while the dashboard is on screen; pause in background tabs
  let timer = 0, lastTry = 0;
  const tick = async () => {
    if (!el.isConnected) return;
    if (document.visibilityState === 'visible' && Date.now() - lastTry > EVERY - 1000) { lastTry = Date.now(); await load().catch(() => { failed = true; paintState(); }); }
    else paint();
    timer = setTimeout(tick, document.visibilityState === 'visible' ? 10_000 : 30_000);
  };
  setTimeout(tick, 0);
  el.stop = () => clearTimeout(timer);
  return el;
}
