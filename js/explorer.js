// Block explorer: open a real block, read its 80-byte header, hash it yourself,
// rebuild its Merkle root from every txid, and decode any transaction byte by byte.
// Data: public mempool.space API. All checks run in the browser.
import { h, css, btn, status, fmt, icon } from './ui/dom.js?v=55669ac1';
import { hexView, legend } from './ui/hexview.js?v=55669ac1';
import { hexToBytes, bytesToHex } from './lib/bytes.js?v=55669ac1';
import { parseHeader, parseTx, merkleRoot, bitsToTarget, txid as txidOf } from './lib/tx.js?v=55669ac1';
import { lessonById } from './lessons.js?v=55669ac1';

const API = 'https://mempool.space/api';
const PAGE = 25;

css('explorer', `
.bx-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 18px; }
.bx-nav form { display: flex; gap: 6px; margin-left: auto; }
.bx-nav .input { width: 11em; }
.bx-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin: 0 0 8px; }
.bx-fact { padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); }
.bx-fact span { display: block; font-size: 14px; color: var(--text-2); }
.bx-fact b { font: 700 1.1rem var(--sans); overflow-wrap: anywhere; }
.bx-full { height: 6px; margin-top: 6px; border-radius: 3px; background: color-mix(in srgb, var(--c1) 20%, var(--surface)); overflow: hidden; }
.bx-full i { display: block; height: 100%; background: var(--c1); }
.bx-sec { margin-top: 30px; }
.bx-sec > h2 { margin: 0 0 4px !important; }
.bx-hint { color: var(--text-2); margin: 0 0 12px !important; }
.bx-cmp { display: grid; gap: 4px; margin-top: 12px; font: 14px/1.5 var(--mono); word-break: break-all; }
.bx-cmp > .status { display: flex; font-family: var(--sans); margin-top: 6px; word-break: normal; }
.bx-cmp > div:not(.status) { display: grid; grid-template-columns: 5.5em minmax(0, 1fr); gap: 8px; }
.bx-cmp span:first-child { font-family: var(--sans); color: var(--text-2); }
.bx-cmp .z { color: var(--c1); font-weight: 700; }
.bx-levels { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 12px; font-size: 14px; }
.bx-levels span { padding: 3px 8px; border-radius: var(--r); background: color-mix(in srgb, var(--c2) 12%, var(--surface)); border: 1px solid color-mix(in srgb, var(--c2) 35%, var(--border)); font-variant-numeric: tabular-nums; }
.bx-levels i { color: var(--muted); font-style: normal; }
.bx-txs { margin: 0; }
.bx-tx, .bx-th { display: grid; grid-template-columns: 3.4em minmax(0, 1fr) 6.5em 8.5em 7.5em; align-items: center; gap: 12px; padding: 0 8px; font-size: 14px; font-variant-numeric: tabular-nums; }
.bx-th { min-height: 34px; color: var(--muted); border-bottom: 1px solid var(--border); } /* divider */
.bx-tx { width: 100%; min-height: 44px; border: 0; border-bottom: 1px solid var(--border); background: none; color: var(--text); text-align: left; cursor: pointer; } /* divider */
.bx-tx:hover { background: var(--surface-2); }
.bx-tx:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.bx-tx .n { color: var(--muted); }
.bx-tx .id { font-family: var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bx-tx .r, .bx-th .r { text-align: right; }
.bx-tx .io { color: var(--text-2); }
@media (max-width: 640px) {
  .bx-nav form { margin-left: 0; width: 100%; } .bx-nav .input { flex: 1; }
  .bx-tx, .bx-th { grid-template-columns: 2.6em minmax(0, 1fr) auto; gap: 10px; padding: 0 4px; }
  .bx-tx .io, .bx-th .io, .bx-tx .fr, .bx-th .fr { display: none; }
}
/* transaction window: same frame as the quiz window */
.bx-modal { box-sizing: border-box; width: min(820px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 48px); padding: 0; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); color: var(--text); box-shadow: var(--shadow-lg); overflow: auto; overscroll-behavior: contain; }
.bx-modal[open] { animation: fade 0.15s var(--ease); }
.bx-modal::backdrop { background: color-mix(in srgb, var(--bg) 55%, transparent); -webkit-backdrop-filter: blur(14px) saturate(0.8); backdrop-filter: blur(14px) saturate(0.8); }
@supports not (backdrop-filter: blur(1px)) { .bx-modal::backdrop { background: color-mix(in srgb, var(--bg) 94%, transparent); } }
html:has(.bx-modal[open]) { overflow: hidden; }
.bx-mh { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 4px; padding: 10px 10px 10px 20px; background: var(--surface); border-bottom: 1px solid var(--border); } /* divider */
.bx-mh h2 { margin: 0 auto 0 0 !important; font: 700 1.15rem/1.3 var(--sans) !important; }
.bx-mb { padding: 18px 20px 24px; }
.bx-mb h3 { margin: 26px 0 10px !important; font: 700 1rem/1.3 var(--sans) !important; }
.bx-id { display: flex; align-items: center; gap: 4px; margin: 0 0 14px; font: 14px/1.5 var(--mono); color: var(--text-2); word-break: break-all; }
.bx-stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
.bx-stats .bx-fact b { font-size: 1rem; }
.bx-flow { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 10px; align-items: start; }
.bx-flow > .arr { align-self: center; color: var(--muted); }
.bx-flow > .arr svg { display: block; width: 20px; height: 20px; }
.bx-side { display: grid; gap: 6px; min-width: 0; }
.bx-side > span { font-size: 14px; color: var(--muted); }
.bx-io { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; width: 100%; min-height: 44px; padding: 7px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); color: var(--text); font-size: 14px; text-align: left; cursor: pointer; }
.bx-io:hover, .bx-io.on { border-color: var(--fc); background: color-mix(in srgb, var(--fc) 7%, var(--bg)); }
.bx-io b { font-variant-numeric: tabular-nums; }
.bx-io .ad { grid-column: 1 / -1; font-family: var(--mono); color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bx-io.fee { cursor: default; border-style: dashed; background: none; }
.bx-io.fee:hover { border-color: var(--border); }
.bx-io.fee .ad { font-family: var(--sans); }
.bx-more { justify-self: start; }
.bx-hexbox { max-height: 360px; overflow: auto; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg); }
.bx-hexbox .hex .f.hl, .bx-hexbox .hex .f.pin { background: var(--fc); color: var(--bg); }
.bx-learn { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 26px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 15px; } /* divider */
.bx-learn span { color: var(--muted); }
.bx-note { margin: 0 0 14px; font-size: 15px; }
.bx-note code { font-size: 15px; word-break: break-all; }
/* light explain popup over a byte field */
.bx-pop { position: fixed; z-index: 5; width: min(340px, calc(100vw - 24px)); padding: 12px 14px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); box-shadow: var(--shadow-lg); font-size: 14px; animation: fade 0.12s var(--ease); }
.bx-pop .t { display: flex; justify-content: space-between; gap: 8px; color: var(--fc); font-weight: 700; }
.bx-pop .t span { color: var(--muted); font-weight: 400; }
.bx-pop .v { margin: 6px 0; font-family: var(--mono); color: var(--text); word-break: break-all; }
.bx-pop .x { margin: 0 0 6px; color: var(--text); }
.bx-pop p { margin: 0 0 8px; font-size: 14px; line-height: 1.5; color: var(--text-2); }
.bx-pop a { font-size: 14px; }
.bx-modal h2::before, .bx-modal h3::before { content: none !important; display: none !important; } /* no article section numbers in the window */
@media (max-width: 640px) {
  .bx-modal { width: 100vw; height: 100dvh; max-height: 100dvh; border: 0; border-radius: 0; }
  .bx-mh { padding-left: 16px; } .bx-mb { padding: 16px 16px 24px; }
  .bx-flow { grid-template-columns: minmax(0, 1fr); }
  .bx-flow > .arr { justify-self: center; transform: rotate(90deg); }
  .bx-hexbox { max-height: 300px; }
}
`);

const get = (p, type = 'json') => fetch(API + p, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r[type]() : Promise.reject(new Error(`mempool.space answered ${r.status}`))));
const ago = (sec) => { const m = (Date.now() / 1000 - sec) / 60; return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : new Date(sec * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const zeros = (hex) => { const n = hex.match(/^0*/)[0].length; return [h('span.z', hex.slice(0, n)), hex.slice(n)]; };
// readable runs (4+ printable characters) inside a script, e.g. a miner's tag
// same breadcrumb as every tool page: the explorer is one of the tools
const crumb = () => h('div.crumb', h('a', { href: '#/tools' }, 'Tools'), h('span.sep', '·'), h('span.meta', 'Live network'));
const ascii = (hex) => ((hex.match(/../g) || []).map((x) => parseInt(x, 16)).map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : '\n')).join('').match(/[^\n]{4,}/g) || []).join(' ').trim();

export async function renderExplorer(main, id) {
  document.title = 'Block explorer · Bitcoin, Byte by Byte';
  const art = h('div.article');
  main.replaceChildren(h('div.page.wide', art));
  art.append(crumb(), h('h1', 'Block explorer'), h('p.bx-hint', 'Loading the block…'));

  let hash;
  try {
    hash = !id ? await get('/blocks/tip/hash', 'text')
      : /^\d+$/.test(id) ? await get(`/block-height/${id}`, 'text')
        : /^[0-9a-f]{64}$/i.test(id) ? id.toLowerCase() : null;
    if (!hash) throw new Error('Enter a block height or a 64-character block hash.');
    var [blk, headerHex, tip] = await Promise.all([get(`/v1/block/${hash}`), get(`/block/${hash}/header`, 'text'), get('/blocks/tip/height', 'text')]);
  } catch (e) {
    art.replaceChildren(crumb(), h('h1', 'Block explorer'), status(false, String(e.message || e).replace('Failed to fetch', 'Could not reach mempool.space. Check your connection.')), searchForm());
    return;
  }
  if (!art.isConnected) return;
  const H = blk.height, latest = H >= +tip;
  document.title = `Block ${fmt(H)} · Explorer`;

  function searchForm() {
    const inp = h('input.input', { placeholder: 'Height or hash', 'aria-label': 'Block height or hash', inputmode: 'search', spellcheck: 'false' });
    return h('form', { on: { submit: (e) => { e.preventDefault(); const v = inp.value.trim().replace(/,/g, ''); if (v) location.hash = `#/block/${v}`; } } }, inp, h('button.btn', 'Go'));
  }

  /* --- summary --- */
  const fact = (k, v, extra) => h('div.bx-fact', h('span', k), h('b', v), extra);
  const fullPct = Math.round((blk.weight / 4e6) * 100);
  art.replaceChildren(
    crumb(),
    h('h1', `Block ${fmt(H)}`),
    h('div.bx-nav',
      h('a.btn.btn-sm', { href: `#/block/${H - 1}`, 'aria-label': 'Older block' }, '← Older'),
      latest ? null : h('a.btn.btn-sm', { href: `#/block/${H + 1}`, 'aria-label': 'Newer block' }, 'Newer →'),
      latest ? h('span.chip.good', 'Latest block') : h('a.btn.btn-sm', { href: '#/block' }, 'Latest'),
      searchForm()),
    h('div.bx-facts',
      fact('Mined', ago(blk.timestamp)),
      fact('Transactions', fmt(blk.tx_count)),
      fact('Size', `${(blk.size / 1e6).toFixed(2)} MB`),
      fact('Full', `${fullPct}%`, h('div.bx-full', { title: `${fmt(blk.weight)} of 4,000,000 weight units` }, h('i', { style: { width: `${Math.min(100, fullPct)}%` } }))),
      fact('Mined by', blk.extras?.pool?.name || 'Unknown'),
      fact('Miner earned', `${(blk.extras?.reward / 1e8 || 0).toFixed(3)} BTC`)),
  );

  /* --- header --- */
  const hdr = parseHeader(hexToBytes(headerHex));
  const cmp = h('div.bx-cmp');
  const hashBtn = btn('Hash the header', () => {
    const target = bitsToTarget(hdr.fields[4].value).toString(16).padStart(64, '0');
    const ok = hdr.hash === hash && BigInt('0x' + hdr.hash) < BigInt('0x' + target);
    cmp.replaceChildren(
      h('div', h('span', 'Your hash'), h('span', zeros(hdr.hash))),
      h('div', h('span', 'Target'), h('span', zeros(target))),
      status(ok, ok ? 'Matches the block id, and it is below the target: valid proof of work.' : 'Does not match.'));
    hashBtn.disabled = true;
  }, { cls: 'btn-primary' });
  art.append(h('section.bx-sec',
    h('h2', 'The 80-byte header'),
    h('p.bx-hint', 'Tap a field to light up its bytes.'),
    hexView(hdr.bytes, hdr.fields),
    h('div.row', { style: { marginTop: '12px' } }, hashBtn, h('a', { href: '#/learn/block-header' }, 'Lesson: The block header')), cmp));

  /* --- merkle --- */
  const mk = h('div');
  const mkBtn = btn(`Rebuild it from ${fmt(blk.tx_count)} txids`, async () => {
    mkBtn.disabled = true; mkBtn.textContent = 'Downloading txids…';
    try {
      const ids = await get(`/block/${hash}/txids`);
      mkBtn.textContent = 'Hashing…';
      await new Promise((r) => setTimeout(r, 30));
      const t0 = performance.now();
      const { root, levels } = merkleRoot(ids);
      const ms = Math.round(performance.now() - t0);
      const ok = root === blk.merkle_root;
      mk.replaceChildren(
        h('div.bx-levels', levels.map((l, i) => [i ? h('i', '→') : null, h('span', { title: `Level ${i}` }, fmt(l.length))])),
        h('div.bx-cmp', h('div', h('span', 'Your root'), h('span', root)), h('div', h('span', 'Header'), h('span', blk.merkle_root))),
        status(ok, ok ? `Same root. ${fmt(ids.length - 1)} pair hashes in ${ms} ms, in your browser.` : 'Different root.'));
      mkBtn.textContent = 'Done';
    } catch (e) { mk.replaceChildren(status(false, String(e.message || e))); mkBtn.disabled = false; mkBtn.textContent = 'Try again'; }
  }, { cls: 'btn-primary' });
  art.append(h('section.bx-sec',
    h('h2', 'Merkle root'),
    h('p.bx-hint', `Every txid, hashed in pairs until one hash is left.`),
    h('div.row', mkBtn, h('a', { href: '#/learn/merkle' }, 'Lesson: Merkle trees')), mk));

  /* --- transactions: short rows; each opens a window with its flow and bytes --- */
  const txs = [];
  const list = h('div.bx-txs', { role: 'list' },
    h('div.bx-th', { 'aria-hidden': 'true' }, h('span', '#'), h('span', 'Transaction id'), h('span.io', 'In → out'), h('span.r', 'Sent'), h('span.r.fr', 'Fee rate')));
  const more = btn('Show 25 more', () => page());
  let loading = null;
  function page() {
    if (loading) return loading;
    more.disabled = true;
    return (loading = get(`/block/${hash}/txs/${txs.length}`).then((got) => {
      for (const t of got.slice(0, PAGE)) { list.append(txRow(txs.length, t)); txs.push(t); }
    }).catch((e) => { list.append(status(false, String(e.message || e))); }).finally(() => {
      loading = null; more.disabled = false; more.hidden = txs.length >= blk.tx_count;
    }));
  }
  const sent = (t) => t.vout.reduce((a, o) => a + o.value, 0);
  const rate = (t) => t.fee / Math.ceil(t.weight / 4);
  function txRow(i, t) {
    const cb = i === 0;
    return h('button.bx-tx', { type: 'button', role: 'listitem', 'aria-label': `Transaction ${i}`, on: { click: () => txWin.open(i) } },
      h('span.n', `#${i}`), h('span.id', cb ? [h('span.chip.good', 'coinbase'), ' '] : null, t.txid),
      h('span.io', `${t.vin.length} → ${t.vout.length}`),
      h('span.r', amt(sent(t))), h('span.r.fr', cb ? '—' : `${rate(t).toFixed(1)} sat/vB`));
  }
  const txWin = txWindow({ txs, page, total: blk.tx_count, height: H });
  art.append(h('section.bx-sec',
    h('h2', `Transactions (${fmt(blk.tx_count)})`),
    h('p.bx-hint', 'Open one to see where the coins go and every byte.'),
    list, h('div.row', { style: { marginTop: '12px' } }, more, h('a', { href: '#/learn/tx-anatomy' }, 'Lesson: Anatomy of a transaction'))),
    txWin.el);
  page();
}

/* ---------------- transaction window ---------------- */
const amt = (s) => (s >= 1e5 ? `${(s / 1e8).toLocaleString('en-US', { maximumFractionDigits: s >= 1e9 ? 2 : 4 })} BTC` : `${fmt(s)} sats`);
const sats = (s) => `${fmt(s)} sats = ${(s / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 })} BTC`;
const shortHex = (x, n = 14) => (x.length > n * 2 + 1 ? `${x.slice(0, n)}…${x.slice(-n)}` : x || '(empty)');
// output types as mempool.space names them → label + the lesson that explains them
const TYPES = {
  p2pkh: ['P2PKH', 'locking-scripts'], p2sh: ['P2SH', 'locking-scripts'], p2pk: ['P2PK', 'locking-scripts'], multisig: ['Bare multisig', 'locking-scripts'],
  v0_p2wpkh: ['P2WPKH', 'segwit'], v0_p2wsh: ['P2WSH', 'segwit'], v1_p2tr: ['P2TR', 'taproot'], op_return: ['OP_RETURN', 'script'], anchor: ['P2A', 'locking-scripts'],
};
const type = (o) => TYPES[o?.scriptpubkey_type] || [o?.scriptpubkey_type ? 'Other' : '?', 'locking-scripts'];
const SHOW = 6; // inputs/outputs listed before "+N more"
const CAP = 4000; // bytes drawn before "Show all"

function txWindow({ txs, page, total, height }) {
  const hexCache = new Map();
  const title = h('h2', { id: 'bx-title' });
  const prev = h('button.icon-btn', { type: 'button', 'aria-label': 'Previous transaction', title: 'Previous (←)', on: { click: () => step(-1) } }, icon('left'));
  const next = h('button.icon-btn', { type: 'button', 'aria-label': 'Next transaction', title: 'Next (→)', on: { click: () => step(1) } }, icon('right'));
  const body = h('div.bx-mb');
  const pop = h('div.bx-pop', { hidden: true, role: 'tooltip' });
  const el = h('dialog.bx-modal', { 'aria-labelledby': 'bx-title' },
    h('div.bx-mh', title, prev, next,
      h('button.icon-btn', { type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', on: { click: () => close() } }, icon('x'))),
    body, pop);
  let cur = -1, pinned = null, hideT;

  // the phone back button closes the window instead of leaving the explorer
  const onPop = () => { if (el.open) { el.close(); cleanup(); } };
  const cleanup = () => { hidePop(); removeEventListener('popstate', onPop); };
  function close() {
    if (!el.open) return;
    el.close(); cleanup();
    if (history.state?.bxtx) history.back();
  }
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (pinned) hidePop(); else close(); });
  el.addEventListener('click', (e) => {
    if (e.target === el) return close(); // backdrop
    // a lesson link: drop the window's history step first, so Back from the lesson returns here
    const a = e.target.closest('a[href^="#/"]');
    if (a) {
      e.preventDefault();
      const go = () => { location.hash = a.getAttribute('href'); };
      if (history.state?.bxtx) addEventListener('popstate', go, { once: true });
      close();
      if (!history.state?.bxtx) go();
      return;
    }
    if (pinned && !e.target.closest('.f, .bx-pop')) hidePop();
  });
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
  el.addEventListener('scroll', () => pinned || hidePop(), true);

  async function step(d) {
    const i = cur + d;
    if (i < 0 || i >= total) return;
    if (i >= txs.length) await page();
    if (txs[i]) show(i);
  }
  function open(i) {
    if (!el.open) {
      el.showModal();
      history.pushState({ ...history.state, bxtx: 1 }, '');
      addEventListener('popstate', onPop);
    }
    show(i);
  }

  async function show(i) {
    cur = i; hidePop();
    const t = txs[i], cb = i === 0;
    title.textContent = cb ? `Transaction #0 · coinbase` : `Transaction #${i}`;
    prev.disabled = i === 0; next.disabled = i >= total - 1;
    const copy = h('button.icon-btn', { type: 'button', 'aria-label': 'Copy transaction id', title: 'Copy', on: { click: async () => {
      try { await navigator.clipboard.writeText(t.txid); copy.replaceChildren(icon('check')); setTimeout(() => copy.replaceChildren(icon('copy')), 1200); } catch { /* clipboard blocked */ }
    } } }, icon('copy'));
    const vsize = Math.ceil(t.weight / 4);
    const stat = (k, v) => h('div.bx-fact', h('span', k), h('b', v));
    const hexBox = h('div.bx-hexbox', h('p.bx-hint', 'Loading bytes…'));
    const check = h('div');
    body.replaceChildren(
      h('div.bx-id', h('span', t.txid), copy),
      h('div.bx-stats',
        stat('Sent', amt(t.vout.reduce((a, o) => a + o.value, 0))),
        cb ? stat('Fees collected', amt(t.vout.reduce((a, o) => a + o.value, 0) - subsidy(t))) : stat('Fee', `${fmt(t.fee)} sats`),
        cb ? stat('New coins', amt(subsidy(t))) : stat('Fee rate', `${(t.fee / vsize).toFixed(1)} sat/vB`),
        stat('Size', `${fmt(vsize)} vB`),
        stat('Format', t.vin.some((x) => x.witness?.length) ? 'SegWit' : 'Legacy')),
      h('h3', 'Where the coins go'),
      flow(t, cb),
      h('h3', `Raw bytes · ${fmt(t.size)} B`),
      hexBox, check,
      learn(t, cb));
    el.scrollTop = 0;

    try {
      let hex = hexCache.get(t.txid);
      if (!hex) { hex = await get(`/tx/${t.txid}/hex`, 'text'); hexCache.set(t.txid, hex); }
      if (cur !== i) return;
      const tx = parseTx(hex);
      const note = cb ? ascii(tx.fields.find((f) => f.key === 'in0.script').value) : '';
      hexBox.before(cb ? h('p.bx-note', 'The miner pays itself. Its input script holds free text: ', h('code', note || '(none)')) : '', legend([...new Set(tx.fields.map((f) => f.group))]));
      hexBox.replaceChildren(hexFields(tx, t, cb));
      hexBox.after(h('p.bx-hint', { style: { margin: '8px 0 0' } }, matchMedia('(hover: hover)').matches ? 'Point at a byte field to see what it means. Click to keep it open.' : 'Tap a byte field to see what it means.'));
      const btnId = btn('Compute the txid', () => {
        const mine = txidOf(tx);
        check.replaceChildren(h('div.bx-cmp', h('div', h('span', 'Your txid'), h('span', mine))),
          status(mine === t.txid, mine === t.txid ? `Matches. SHA-256 twice over the bytes${tx.segwit ? ' without the witness' : ''}, reversed.` : 'Does not match.'));
        btnId.disabled = true;
      }, { cls: 'btn-primary' });
      check.replaceChildren(h('div.row', { style: { marginTop: '12px' } }, btnId, tx.segwit ? h('a', { href: '#/learn/segwit' }, 'Why the witness is left out') : h('a', { href: '#/learn/hashing' }, 'Lesson: Hash functions')));
    } catch (e) { if (cur === i) hexBox.replaceChildren(status(false, String(e.message || e))); }
  }

  // block subsidy at this height (the coinbase pays subsidy + every fee)
  const subsidy = () => Math.floor(50e8 / 2 ** Math.floor(height / 210000));

  function flow(t, cb) {
    const side = (label, items, mk) => {
      const box = h('div.bx-side', h('span', label));
      const add = (from, to) => items.slice(from, to).forEach((x, k) => box.insertBefore(mk(x, from + k), moreBtn));
      const moreBtn = items.length > SHOW ? h('button.btn.btn-sm.bx-more', { type: 'button', on: { click: () => { add(SHOW, items.length); moreBtn.remove(); } } }, `+${fmt(items.length - SHOW)} more`) : null;
      if (moreBtn) box.append(moreBtn);
      add(0, SHOW);
      return box;
    };
    const ins = side(`Inputs (${t.vin.length})`, t.vin, (x, k) => cb
      ? ioBtn('input', `in${k}.`, 'New coins', 'Block reward + fees', 'No earlier coin: the miner creates it')
      : ioBtn('input', `in${k}.`, amt(x.prevout?.value ?? 0), type(x.prevout)[0], x.prevout?.scriptpubkey_address || shortHex(x.txid, 10) + ':' + x.vout));
    const outs = side(`Outputs (${t.vout.length})`, t.vout, (o, k) => ioBtn('output', `out${k}.`, amt(o.value), type(o)[0], o.scriptpubkey_address || (o.scriptpubkey_type === 'op_return' ? 'Data, unspendable' : shortHex(o.scriptpubkey, 10))));
    if (!cb) outs.append(h('div.bx-io.fee', h('b', amt(t.fee)), h('span.chip', 'Fee'), h('span.ad', 'Goes to the miner')));
    return h('div.bx-flow', ins, h('span.arr', { 'aria-hidden': 'true' }, icon('right')), outs);
  }
  function ioBtn(group, prefix, value, kind, addr) {
    return h(`button.bx-io.f-${group}`, { type: 'button', title: 'Show its bytes', on: { click: (e) => markIO(prefix, e.currentTarget) } },
      h('b', value), h('span.chip', kind), h('span.ad', addr));
  }
  // light up every byte of one input (its witness too) or one output
  function markIO(prefix, b) {
    const on = !b.classList.contains('on');
    for (const x of body.querySelectorAll('.bx-io.on, .hex .f.hl')) x.classList.remove('on', 'hl');
    if (!on) return;
    b.classList.add('on');
    const wit = prefix.startsWith('in') ? `wit${prefix.slice(2)}` : null;
    const spans = [...body.querySelectorAll('.hex .f')].filter((s) => s.dataset.k.startsWith(prefix) || (wit && s.dataset.k.startsWith(wit)));
    spans.forEach((s) => s.classList.add('hl'));
    spans[0]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function hexFields(tx, t, cb) {
    const hexEl = h('div.hex');
    const byKey = new Map(tx.fields.map((f) => [f.key, f]));
    const draw = (fields) => { for (const f of fields) if (f.end > f.start) hexEl.append(h(`span.f.f-${f.group}`, { 'data-k': f.key }, bytesToHex(tx.bytes.subarray(f.start, f.end)))); };
    const head = tx.fields.filter((f) => f.end <= CAP), rest = tx.fields.slice(head.length);
    draw(head);
    const wrap = h('div', hexEl);
    if (rest.length) wrap.append(btn(`Show all ${fmt(tx.bytes.length)} bytes`, (e) => { draw(rest); e.currentTarget.remove(); }, { cls: 'btn-sm' }));
    const fieldOf = (e) => { const s = e.target.closest?.('.f'); return s && [s, byKey.get(s.dataset.k)]; };
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (fine) {
      hexEl.addEventListener('mouseover', (e) => { const p = fieldOf(e); if (p && !pinned) showPop(p[0], p[1], tx, t, cb); });
      hexEl.addEventListener('mouseout', (e) => { if (!pinned && fieldOf(e)) hideT = setTimeout(hidePop, 150); });
    }
    hexEl.addEventListener('click', (e) => {
      const p = fieldOf(e); if (!p) return;
      if (pinned === p[0]) return hidePop();
      showPop(p[0], p[1], tx, t, cb); pinned = p[0]; p[0].classList.add('pin');
    });
    return wrap;
  }

  pop.addEventListener('mouseenter', () => clearTimeout(hideT));
  pop.addEventListener('mouseleave', () => { if (!pinned) hidePop(); });
  function hidePop() {
    clearTimeout(hideT);
    pinned?.classList.remove('pin');
    pinned = null; pop.hidden = true;
  }
  function showPop(span, f, tx, t, cb) {
    clearTimeout(hideT);
    if (pinned) { pinned.classList.remove('pin'); pinned = null; }
    const [lbl, val, extra, lesson] = explain(f, tx, t, cb);
    const L = lessonById(lesson);
    pop.className = `bx-pop f-${f.group}`;
    pop.replaceChildren(
      h('div.t', lbl, h('span', `${f.end - f.start} byte${f.end - f.start === 1 ? '' : 's'}`)),
      h('div.v', val),
      extra ? h('div.x', extra) : null,
      h('p', f.info),
      L ? h('a', { href: `#/learn/${L.id}` }, `Lesson: ${L.title}`) : null);
    pop.hidden = false;
    const r = span.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    const x = Math.max(12, Math.min(innerWidth - pw - 12, r.left + r.width / 2 - pw / 2));
    const below = r.bottom + 8 + ph < innerHeight - 8;
    pop.style.left = `${x}px`;
    pop.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - ph - 8)}px`;
  }
  return { el, open };
}

// what one field means in THIS transaction: [label, value, extra line, lesson id]
function explain(f, tx, t, cb) {
  const [, kind, i] = f.key.match(/^(in|out|wit)(\d+)/) || [];
  const v = f.value;
  const sub = f.key.split('.').pop();
  if (f.key === 'version') return [f.label, String(v), null, 'tx-anatomy'];
  if (f.key === 'marker' || f.key === 'flag') return [f.label, `0x0${v}`, null, 'segwit'];
  if (f.key === 'incount' || f.key === 'outcount') return [f.label, fmt(v), null, 'tx-anatomy'];
  if (f.key === 'locktime') return [f.label, String(v), v === 0 ? 'No lock: valid in any block.' : v < 5e8 ? `Can only be mined after block ${fmt(v)}.` : `Can only be mined after ${new Date(v * 1000).toUTCString()}.`, 'tx-anatomy'];
  if (kind === 'in') {
    const x = t.vin[i];
    if (cb && sub === 'txid') return [f.label, 'All zeros', 'A coinbase spends no earlier coin.', 'supply'];
    if (sub === 'txid') return [f.label, shortHex(v, 16), x?.prevout ? `Spends ${amt(x.prevout.value)} from ${x.prevout.scriptpubkey_address || type(x.prevout)[0]}.` : null, 'transactions-basics'];
    if (sub === 'vout') return [f.label, cb ? '0xffffffff' : String(v), cb ? null : `Output ${v} of that transaction.`, 'transactions-basics'];
    if (sub === 'slen') return [f.label, `${fmt(v)} bytes`, null, 'tx-anatomy'];
    if (sub === 'script') return [f.label, shortHex(v), cb ? 'Block height, then whatever the miner wants to write.' : v ? null : 'Empty: the proof sits in the witness instead.', cb ? 'supply' : 'script'];
    if (sub === 'seq') return [f.label, `0x${v.toString(16).padStart(8, '0')}`, v === 0xffffffff ? 'Final.' : v >= 0xfffffffe ? 'Final, but the locktime applies.' : 'Can set a relative timelock (and once signalled RBF; nodes now allow replacement anyway).', 'tx-anatomy'];
  }
  if (kind === 'out') {
    const o = t.vout[i];
    if (sub === 'value') return [f.label, sats(v), null, 'tx-anatomy'];
    if (sub === 'slen') return [f.label, `${fmt(v)} bytes`, null, 'tx-anatomy'];
    if (sub === 'script') { const [tl, ls] = type(o); return [f.label, shortHex(v), `${tl}${o?.scriptpubkey_address ? ` · ${o.scriptpubkey_address}` : o?.scriptpubkey_type === 'op_return' ? ' · data, nobody can spend it' : ''}`, ls]; }
  }
  if (kind === 'wit') {
    const taproot = t.vin[i]?.prevout?.scriptpubkey_type === 'v1_p2tr';
    if (/^wit\d+\.count$/.test(f.key)) return [f.label, fmt(v), null, taproot ? 'taproot' : 'segwit'];
    if (sub === 'len') return [f.label, `${fmt(v)} bytes`, null, 'segwit'];
    const n = (f.end - f.start);
    const what = taproot && n === 64 ? 'A Schnorr signature (64 bytes).' : taproot && n === 65 ? 'A Schnorr signature + sighash byte.' : n === 33 && /^0[23]/.test(v) ? 'A compressed public key.' : n >= 70 && n <= 73 && v.startsWith('30') ? 'An ECDSA signature (DER) + sighash byte.' : null;
    return [f.label, shortHex(v), what, taproot ? 'taproot' : n === 33 ? 'public-key' : 'signatures'];
  }
  return [f.label, String(v), null, 'tx-anatomy'];
}

// the lessons this transaction touches
function learn(t, cb) {
  const ids = ['tx-anatomy', cb ? 'supply' : 'fees', 'locking-scripts'];
  if (t.vin.some((x) => x.witness?.length)) ids.push('segwit');
  if ([...t.vout, ...t.vin.map((x) => x.prevout)].some((o) => o?.scriptpubkey_type === 'v1_p2tr')) ids.push('taproot');
  return h('div.bx-learn', h('span', 'Lessons:'), ids.map((id) => h('a', { href: `#/learn/${id}` }, lessonById(id).title)));
}
