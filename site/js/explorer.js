// Block explorer: open a real block, read its 80-byte header, hash it yourself,
// rebuild its Merkle root from every txid, and decode any transaction byte by byte.
// Data: public mempool.space API. All checks run in the browser.
import { h, css, btn, status, fmt } from './ui/dom.js';
import { hexView, legend } from './ui/hexview.js';
import { hexToBytes } from './lib/bytes.js';
import { parseHeader, parseTx, merkleRoot, bitsToTarget } from './lib/tx.js';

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
.bx-txs { list-style: none; padding: 0 !important; margin: 0 !important; border-top: 1px solid var(--border); } /* divider */
.bx-txs > li { margin: 0 !important; border-bottom: 1px solid var(--border); } /* divider */
.bx-tx { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 8px 4px; border: 0; background: none; color: var(--text); font: 14px var(--mono); text-align: left; cursor: pointer; }
.bx-tx:hover { background: var(--surface-2); }
.bx-tx .n { width: 3.2em; flex: none; color: var(--muted); font-family: var(--sans); }
.bx-tx .id { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bx-tx .chip { font-family: var(--sans); }
.bx-tx .chev { flex: none; transition: transform .15s var(--ease); color: var(--muted); }
.bx-tx[aria-expanded="true"] .chev { transform: rotate(180deg); }
.bx-dec { padding: 4px 0 16px; }
.bx-note { margin: 0 0 10px; font-size: 15px; }
.bx-note code { font-size: 15px; }
@media (max-width: 640px) { .bx-nav form { margin-left: 0; width: 100%; } .bx-nav .input { flex: 1; } }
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

  /* --- transactions --- */
  const list = h('ul.bx-txs');
  let shown = 0;
  const more = btn('Show more', () => page());
  async function page() {
    more.disabled = true;
    try {
      const txs = await get(`/block/${hash}/txs/${shown}`);
      for (const [k, t] of txs.slice(0, PAGE).entries()) list.append(txRow(shown + k, t));
      shown += PAGE;
    } catch (e) { list.append(h('li', status(false, String(e.message || e)))); }
    more.disabled = false;
    more.hidden = shown >= blk.tx_count;
  }
  function txRow(i, t) {
    const dec = h('div.bx-dec', { hidden: true });
    const coinbase = i === 0;
    const b = h('button.bx-tx', { 'aria-expanded': 'false', on: { click: async () => {
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open)); dec.hidden = !open;
      if (open && !dec.childElementCount) {
        dec.append(h('p.bx-hint', 'Loading bytes…'));
        try {
          const tx = parseTx(await get(`/tx/${t.txid}/hex`, 'text'));
          const note = coinbase ? ascii(tx.fields.find((f) => f.key === 'in0.script').value) : '';
          dec.replaceChildren(
            coinbase ? h('p.bx-note', 'Coinbase: the miner pays itself. Its input script holds free text: ', h('code', note || '(none)')) : null,
            legend([...new Set(tx.fields.map((f) => f.group))]),
            hexView(tx.bytes, tx.fields));
        } catch (e) { dec.replaceChildren(status(false, String(e.message || e))); }
      }
    } } },
      h('span.n', `#${i}`), h('span.id', t.txid),
      coinbase ? h('span.chip.good', 'coinbase') : h('span.chip', `${t.vin.length} in · ${t.vout.length} out`),
      h('span.chev', { 'aria-hidden': 'true' }, '▾'));
    return h('li', b, dec);
  }
  art.append(h('section.bx-sec',
    h('h2', `Transactions (${fmt(blk.tx_count)})`),
    h('p.bx-hint', 'Open one to see its raw bytes.'),
    list, h('div.row', { style: { marginTop: '12px' } }, more, h('a', { href: '#/learn/tx-anatomy' }, 'Lesson: Anatomy of a transaction'))));
  page();
}
