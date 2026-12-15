// HD wallet explorer: entropy → seed phrase (BIP 39) → seed (PBKDF2) → master key
// (BIP 32) → derivation tree (BIP 44/49/84/86) → xpub watch-only addresses.
import { h, s, frame, btn, seg, css, out, setOut, icon, sleep, reducedMotion, legend } from '../ui/dom.js?v=55669ac1';
import { bytesToHex, hexToBytes, randomBytes, concat, utf8 } from '../lib/bytes.js?v=55669ac1';
import { hmacSha512 } from '../lib/hash.js?v=55669ac1';
import * as hd from '../lib/hd.js?v=55669ac1';
import { wifEncode, p2pkhAddress } from '../lib/encoding.js?v=55669ac1';
import { p2trAddress, p2wpkhAddress, p2shP2wpkhAddress } from './address-pipeline.js?v=55669ac1';

css('hd-tree', `
.hd-sec { padding: 16px 0; border-top: 1px solid var(--border); } /* divider */
.hd-sec:first-child { border-top: 0; padding-top: 0; }
.hd-sec h4 { margin: 0 0 10px; font: 600 14.5px var(--sans); display: flex; align-items: center; gap: 10px; color: var(--text); }
.hd-sec h4 .n { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font: 600 14px/1 var(--sans); border: 1px solid var(--border-2); color: var(--text-2); }
.hd-words { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 6px; }
.hd-word { padding: 7px 9px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); animation: fade .18s var(--ease) both; }
.hd-word .wb { font: 14px/1.3 var(--mono); color: var(--muted); }
.hd-word .wb i { font-style: normal; color: var(--pink); font-weight: 600; }
.hd-word .ww { font: 600 14px/1.3 var(--sans); color: var(--text); display: flex; justify-content: space-between; gap: 6px; }
.hd-word .ww span { font: 500 14px var(--mono); color: var(--muted); }
.hd-bar { height: 8px; border-radius: 2px; background: var(--surface-3); overflow: hidden; }
.hd-bar i { display: block; height: 100%; width: 0; background: var(--accent-fill); }
.hd-split { font: 14px/1.6 var(--mono); word-break: break-all; padding: 10px 12px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); }
.hd-split .k { color: var(--accent); } .hd-split .c { color: var(--violet); }
.hd-treebox { overflow-x: auto; border-radius: var(--r-lg); background: var(--bg-2); border: 1px solid var(--border); }
.hd-svg { min-width: 680px; width: 100%; height: auto; display: block; }
.hd-edge { fill: none; stroke: var(--border-2); stroke-width: 1.5; transition: stroke .2s var(--ease); }
.hd-edge.on { stroke: var(--accent); stroke-width: 2; }
@keyframes hd-draw { from { stroke-dashoffset: 400; } to { stroke-dashoffset: 0; } }
.hd-node { cursor: pointer; }
.hd-node rect { fill: var(--surface-2); stroke: var(--border-2); stroke-width: 1.5; transition: fill .15s var(--ease), stroke .15s var(--ease); }
.hd-node.hard rect { stroke-dasharray: 0; stroke: color-mix(in srgb, var(--violet) 60%, var(--border-2)); }
.hd-node.on rect { stroke: var(--accent); fill: var(--accent-soft); }
.hd-node:hover rect { stroke: var(--accent); }
.hd-node:focus-visible { outline: none; }
.hd-node:focus-visible rect { stroke: var(--accent); stroke-width: 2.5; }
.hd-node text { font: 600 13px var(--mono); fill: var(--text); text-anchor: middle; pointer-events: none; } /* svg-scaled */
.hd-node text.sub { font: 500 13px var(--sans); fill: var(--muted); } /* svg-scaled */
.hd-path { font: 600 15px var(--mono); color: var(--text); }
.hd-path span { color: var(--muted); }
.hd-path b { color: var(--violet); }
.hd-xp { display: grid; gap: 6px; }
.hd-xp div { display: grid; grid-template-columns: 70px minmax(0, 1fr) 24px; gap: 10px; align-items: center; font: 14px var(--mono); padding: 6px 10px; border-radius: var(--r); background: var(--bg-2); border: 1px solid var(--border); animation: rise .2s var(--ease) both; }
.hd-xp div span:first-child { color: var(--muted); }
.hd-xp div span:nth-child(2) { word-break: break-all; color: var(--text-2); }
.hd-xp svg { color: var(--good); width: 18px; height: 18px; }
`);

const PURPOSES = {
  44: { name: 'BIP 44 · legacy', addr: (pub) => p2pkhAddress(pub) },
  49: { name: 'BIP 49 · wrapped SegWit', addr: (pub) => p2shP2wpkhAddress(pub) },
  84: { name: 'BIP 84 · native SegWit', addr: (pub) => p2wpkhAddress(pub) },
  86: { name: 'BIP 86 · Taproot', addr: (pub) => p2trAddress(pub) },
};
const TV1 = '000102030405060708090a0b0c0d0e0f';

// PBKDF2-HMAC-SHA512, one block, run in slices so we can draw progress
async function pbkdf2Progress(pass, salt, iters, onProgress, isAlive) {
  const P = utf8(pass);
  let u = hmacSha512(P, concat(utf8(salt), Uint8Array.of(0, 0, 0, 1)));
  const t = u.slice();
  for (let i = 1; i < iters; i++) {
    u = hmacSha512(P, u);
    for (let j = 0; j < 64; j++) t[j] ^= u[j];
    if (i % 64 === 0) { onProgress(i / iters); if (!reducedMotion()) await sleep(0); if (!isAlive()) return null; }
  }
  onProgress(1);
  return t;
}

export default function hdTree(el) {
  const { body, setFoot } = frame(el, { title: 'HD wallet explorer', sub: 'Make a phrase, then click any node in the tree', tag: 'BIP 39 · 32 · 84' });
  let alive = true, words = null;
  let strength = 16, master = null, purpose = 84, change = 0, selected = null;

  /* ---- 1. entropy → words ---- */
  const wordsBox = h('div.hd-words');
  const wlNote = h('div');
  const mnemo = h('textarea.textarea.mono', { rows: 2, spellcheck: false, 'aria-label': 'Seed phrase' });
  const mnStatus = h('div');
  const showEntropy = (ent) => {
    const r = hd.entropyToMnemonic(ent);
    const ENT = r.ENT;
    wordsBox.replaceChildren(...r.groups.map((g, i) => {
      const startBit = i * 11;
      let bitsHTML = '';
      for (let k = 0; k < 11; k++) bitsHTML += startBit + k >= ENT ? `<i>${g[k]}</i>` : g[k];
      return h('div.hd-word', { style: { animationDelay: `${i * 30}ms` } },
        h('div.wb', { html: bitsHTML }),
        h('div.ww', r.words ? r.words[i] : `#${r.indexes[i]}`, h('span', r.indexes[i])));
    }));
    if (r.words) { mnemo.value = r.words.join(' '); checkMnemonic(); }
    note1.textContent = `${ENT} bits of entropy + ${r.CS} checksum bits = ${ENT + r.CS} bits = ${r.groups.length} groups of 11 bits. Each group picks one of 2048 words.`;
  };
  const note1 = h('p', { style: { fontSize: '14px', margin: '10px 0 0' } });
  const checkMnemonic = () => {
    if (!words) return;
    try {
      const { valid } = hd.mnemonicToEntropy(mnemo.value);
      mnStatus.replaceChildren(h(`div.status.${valid ? 'good' : 'bad'}`, icon(valid ? 'check' : 'x'), h('span', valid ? 'Valid phrase: the last word’s checksum bits match.' : 'All words exist, but the checksum is wrong.')));
      seedBtn.disabled = !valid;
    } catch (e) { mnStatus.replaceChildren(h('div.status.bad', icon('x'), h('span', e.message))); seedBtn.disabled = true; }
  };
  mnemo.addEventListener('input', checkMnemonic);
  const strengthSeg = seg([[16, '12 words'], [32, '24 words']], strength, (v) => { strength = Number(v); showEntropy(randomBytes(strength)); });

  /* ---- 2. words → seed ---- */
  const pass = h('input.input', { placeholder: 'optional passphrase (“25th word”)', 'aria-label': 'Passphrase' });
  const bar = h('i');
  const barText = h('span', { style: { fontSize: '14px', color: 'var(--muted)', fontVariantNumeric: 'tabular-nums', minWidth: '120px' } }, '');
  const seedBtn = btn('Make seed: PBKDF2 × 2048', async () => {
    seedBtn.disabled = true;
    const m = mnemo.value.trim().toLowerCase().split(/\s+/).join(' ');
    const seed = await pbkdf2Progress(m.normalize('NFKD'), ('mnemonic' + pass.value).normalize('NFKD'), 2048,
      (p) => { bar.style.width = p * 100 + '%'; barText.textContent = `round ${Math.round(p * 2048)} / 2048`; }, () => alive);
    seedBtn.disabled = false;
    if (seed) { seedInp.value = bytesToHex(seed); loadSeed(); seedInp.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }, { cls: 'btn-primary' });

  /* ---- 3. seed → master ---- */
  const seedInp = h('input.input.mono', { spellcheck: false, value: TV1, 'aria-label': 'Seed hex' });
  const seedErr = h('div.w-error');
  const split = h('div.hd-split');
  const xprvOut = out('—');
  const loadSeed = () => {
    try {
      const seed = hexToBytes(seedInp.value.trim());
      if (seed.length < 16 || seed.length > 64) throw new Error('Seed must be 16-64 bytes');
      const I = hmacSha512('Bitcoin seed', seed);
      master = hd.masterFromSeed(seed);
      split.replaceChildren(h('span.k', bytesToHex(I.subarray(0, 32))), h('span.c', bytesToHex(I.subarray(32))));
      setOut(xprvOut, hd.serialize(master, false), true);
      seedErr.textContent = ''; seedInp.classList.remove('bad');
      drawTree(true);
    } catch (e) { seedErr.textContent = e.message; seedInp.classList.add('bad'); }
  };
  seedInp.addEventListener('input', () => { clearTimeout(seedInp._t); seedInp._t = setTimeout(loadSeed, 300); });

  /* ---- 4. tree ---- */
  const svg = s('svg', { viewBox: '0 0 720 300', class: 'hd-svg' });
  const detail = h('div.stack', { style: { marginTop: '14px' } });
  const xpBox = h('div.hd-xp');
  const X = [44, 160, 276, 392, 512, 640];
  const nodeAt = (path) => hd.derivePath(master, path).at(-1);
  const pathOf = (depth, idx) => {
    const parts = [`${purpose}'`, "0'", "0'", String(change), String(idx)].slice(0, depth);
    return 'm' + (parts.length ? '/' + parts.join('/') : '');
  };
  let nodes = [];
  const drawTree = (animate) => {
    if (!master) return;
    svg.replaceChildren();
    nodes = [];
    const pos = [];
    pos.push({ d: 0, y: 150, label: 'm', sub: 'master', path: 'm', hard: false });
    pos.push({ d: 1, y: 150, label: `${purpose}'`, sub: 'purpose', path: `m/${purpose}'`, hard: true });
    pos.push({ d: 2, y: 150, label: "0'", sub: 'coin: bitcoin', path: `m/${purpose}'/0'`, hard: true });
    pos.push({ d: 3, y: 150, label: "0'", sub: 'account 0', path: `m/${purpose}'/0'/0'`, hard: true });
    pos.push({ d: 4, y: 95, label: '0', sub: 'receive', path: `m/${purpose}'/0'/0'/0`, hard: false, ch: 0 });
    pos.push({ d: 4, y: 205, label: '1', sub: 'change', path: `m/${purpose}'/0'/0'/1`, hard: false, ch: 1 });
    for (let i = 0; i < 5; i++) pos.push({ d: 5, y: 38 + i * 56, label: String(i), sub: `address ${i}`, path: `m/${purpose}'/0'/0'/${change}/${i}`, hard: false });
    const parentOf = (p) => (p.d === 0 ? null : p.d <= 3 ? pos[p.d - 1] : p.d === 4 ? pos[3] : pos[4 + change]);
    const onPath = (p) => selected && (selected === p.path || selected.startsWith(p.path + '/'));
    pos.forEach((p, k) => {
      const par = parentOf(p);
      if (!par) return;
      const x1 = X[par.d] + 42, y1 = par.y, x2 = X[p.d] - 42, y2 = p.y, mx = (x1 + x2) / 2;
      const path = s('path', { class: `hd-edge${onPath(p) ? ' on' : ''}`, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` });
      svg.append(path);
      if (animate && !reducedMotion()) {
        path.style.strokeDasharray = 400;
        path.style.animation = `hd-draw .3s ${k * 60}ms var(--ease) both`;
      }
    });
    for (const p of pos) {
      const g = s('g', { class: `hd-node${p.hard ? ' hard' : ''}${selected === p.path ? ' on' : ''}`, tabindex: 0, role: 'button', 'aria-label': p.path },
        s('rect', { x: X[p.d] - 42, y: p.y - 18, width: 84, height: 36, rx: 3 }),
        s('text', { x: X[p.d], y: p.y - 1 }, p.label),
        s('text', { class: 'sub', x: X[p.d], y: p.y + 13 }, p.sub));
      const pick = () => { if (p.ch !== undefined) change = p.ch; selected = p.path; drawTree(false); showDetail(); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      if (animate && !reducedMotion()) g.style.animation = `fade .2s ${p.d * 90}ms var(--ease) both`;
      svg.append(g);
    }
    if (!selected || !pos.some((p) => p.path === selected)) { selected = pos[6].path; drawTree(animate); return; }
    if (animate) {
      // on narrow screens, scroll the selected node into view
      const box = svg.parentElement, sel = pos.find((p) => p.path === selected);
      if (box && sel) requestAnimationFrame(() => { box.scrollLeft = (X[sel.d] / 720) * svg.clientWidth - box.clientWidth / 2; });
    }
    showDetail();
    showXpub();
  };

  const showDetail = () => {
    if (!master || !selected) return;
    const n = nodeAt(selected);
    const parts = selected.split('/');
    detail.replaceChildren(
      h('div.hd-path', ...parts.flatMap((p, i) => [i ? h('span', ' / ') : null, p.endsWith("'") ? h('b', p) : p])),
      h('div', { style: { fontSize: '14px', color: 'var(--muted)' } }, n.depth === 0 ? 'The root of the tree.' : n.index >= hd.HARD ? 'Hardened (′): can only be derived with the parent’s private key.' : 'Normal: can be derived from the parent’s public key (xpub) too.'),
      h('dl.kv',
        h('dt', 'Address'), h('dd', out(PURPOSES[purpose].addr(n.publicKey), 'accent')),
        h('dt', 'Public key'), h('dd', out(bytesToHex(n.publicKey))),
        h('dt', 'Private key'), h('dd', out(wifEncode(n.key))),
        h('dt', 'Chain code'), h('dd', out(bytesToHex(n.chainCode))),
        h('dt', 'xpub'), h('dd', out(hd.serialize(n, true)))));
  };

  const showXpub = () => {
    if (!master) return;
    const account = nodeAt(`m/${purpose}'/0'/0'`);
    const watch = hd.neuter(account);
    const xpub = hd.serialize(watch, true);
    xpBox.replaceChildren(h('div.field', { style: { display: 'grid', gridTemplateColumns: '1fr', background: 'none', border: 0, padding: 0 } }, h('label', `Account xpub (m/${purpose}'/0'/0')`), out(xpub)));
    const recv = hd.deriveChild(watch, 0);
    for (let i = 0; i < 4; i++) {
      const fromPub = PURPOSES[purpose].addr(hd.deriveChild(recv, i).publicKey);
      const fromPriv = PURPOSES[purpose].addr(nodeAt(`m/${purpose}'/0'/0'/0/${i}`).publicKey);
      xpBox.append(h('div', { style: { animationDelay: `${i * 70}ms` } }, h('span', `0/${i}`), h('span', fromPub), fromPub === fromPriv ? icon('check') : icon('x')));
    }
  };

  const purposeSeg = seg(Object.entries(PURPOSES).map(([k, v]) => [k, `${k}'`]), purpose, (v) => { purpose = Number(v); selected = null; drawTree(true); });
  const purposeName = h('span', { style: { fontSize: '14px', color: 'var(--muted)' } });
  const paintPurpose = () => { purposeName.textContent = PURPOSES[purpose].name; };
  purposeSeg.addEventListener('click', paintPurpose);

  const sec = (n, title, ...kids) => h('div.hd-sec', h('h4', h('span.n', n), title), ...kids);
  const sec1 = sec(1, 'Random entropy → seed phrase',
    h('div.row', { style: { marginBottom: '10px' } }, strengthSeg, btn('New random', () => showEntropy(randomBytes(strength)), { cls: 'btn-sm' }),
      btn('Test phrase “abandon … about”', () => { showEntropy(new Uint8Array(16)); }, { cls: 'btn-sm btn-ghost' })),
    wordsBox, legend([['box', 'var(--muted)', 'Entropy bits'], ['box', 'var(--pink)', 'Checksum bits']]), note1, wlNote);
  const sec2 = sec(2, 'Seed phrase → 64-byte seed',
    h('div.field', h('label', 'Seed phrase (you can edit it)'), mnemo), mnStatus,
    h('div.row', { style: { marginTop: '10px' } }, h('div.grow', pass), seedBtn),
    h('div.row', { style: { marginTop: '10px' } }, h('div.hd-bar.grow', bar), barText));
  const sec3 = sec(3, 'Seed → master key',
    h('div.field', h('label', 'Seed (hex)'), h('div.row', h('div.grow', seedInp), btn('BIP 32 test vector', () => { seedInp.value = TV1; loadSeed(); }, { cls: 'btn-sm btn-ghost' }))), seedErr,
    h('p', { style: { fontSize: '14px', margin: '10px 0 6px' } }, 'HMAC-SHA512(“Bitcoin seed”, seed) gives 64 bytes: the left half is the ', h('span', { style: { color: 'var(--accent)', fontWeight: 600 } }, 'master private key'), ', the right half is the ', h('span', { style: { color: 'var(--violet)', fontWeight: 600 } }, 'chain code'), '.'),
    split, h('div.field', { style: { marginTop: '10px' } }, h('label', 'Master xprv'), xprvOut));
  const sec4 = sec(4, 'Derive the tree: click any node',
    h('div.row', { style: { marginBottom: '10px' } }, purposeSeg, purposeName),
    h('div.hd-treebox', svg), detail);
  const sec5 = sec(5, 'Watch-only: addresses from the xpub alone',
    h('p', { style: { fontSize: '14px', margin: '0 0 8px' } }, 'The account xpub has no private keys, yet it derives the same receive addresses (✓ = matches the private derivation). Give it to a shop server; it can make addresses but can’t spend.'), xpBox);
  body.append(sec1, sec2, sec3, sec4, sec5);
  setFoot(h('span', 'Never type a real seed phrase into any website, including this one.'));

  paintPurpose();
  hd.loadWordlist().then((w) => { words = w; showEntropy(randomBytes(strength)); })
    .catch(() => {
      wlNote.replaceChildren(h('div.note', h('p', 'Word list not available offline here, so word numbers (0-2047) are shown instead. Use the BIP 32 test-vector seed in step 3.')));
      seedBtn.disabled = true; mnemo.disabled = true; mnemo.placeholder = 'Needs the BIP 39 word list';
      showEntropy(randomBytes(strength));
    });
  loadSeed();
  return () => { alive = false; };
}
