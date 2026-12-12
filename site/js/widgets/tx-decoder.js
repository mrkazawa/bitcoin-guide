// Transaction decoder: colour-coded raw bytes, field table, txid, weight and scripts.
// opts: data-preset="tx170|genesis|segwit", data-compact (hide the paste box + presets)
import { h, frame, css, seg, out, setOut, btn, icon, onVisible, sleep, fmt, reducedMotion } from '../ui/dom.js';
import { hexView, legend } from '../ui/hexview.js';
import { bytesToHex, hexToBytes, concat, fromUtf8 } from '../lib/bytes.js';
import { parseTx, txid, wtxid, weight, bip143Sighash, serializeTx } from '../lib/tx.js';
import { parseScript, scriptToAsm, classify, templates } from '../lib/script.js';
import { hash160, sha256 } from '../lib/hash.js';
import { pubFromPriv, ecdsaSign, derEncode } from '../lib/secp256k1.js';
import { base58CheckEncode, segwitEncode } from '../lib/encoding.js';
import { DATA } from '../lib/data.js';

css('tx-decoder', `
.txd-top { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.txd-paste { margin-bottom: 14px; }
.txd-sum { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 16px 0 6px; }
@media (max-width: 640px) { .txd-sum { grid-template-columns: 1fr 1fr; } }
.txd-stat { padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); }
.txd-stat small { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); font-weight: 650; }
.txd-stat b { font: 700 16px/1.3 var(--mono); color: var(--text); }
.txd-caption { min-height: 46px; margin: 12px 0 0; padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); font-size: 13.5px; color: var(--text-2); display: flex; gap: 10px; align-items: flex-start; }
.txd-caption b { color: var(--fc, var(--text)); }
.txd-io { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 16px; }
@media (max-width: 720px) { .txd-io { grid-template-columns: 1fr; } }
.txd-io h4 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); }
.txd-card { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-2); margin-bottom: 8px; border-left: 3px solid var(--fc); font-size: 13px; }
.txd-card .t { display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 6px; color: var(--text); font-weight: 600; }
.txd-card .asm { font: 12px/1.5 var(--mono); color: var(--text-2); word-break: break-all; }
.txd-card .txt { margin-top: 6px; font-size: 12.5px; color: var(--accent); font-style: italic; }
.txd-card .addr { font: 12px var(--mono); color: var(--muted); margin-top: 4px; word-break: break-all; }
.txd-hex .hex .f.cur { background: var(--fc); color: var(--bg); box-shadow: 0 0 0 3px color-mix(in srgb, var(--fc) 45%, transparent); }
.txd-hex .hex .f { transition: opacity .25s, background .15s, color .15s; }
.txd-hex .hex .f.dim { opacity: .18; }
.txd-hex { max-height: 340px; overflow-y: auto; padding-right: 4px; }
.txd-fields { max-height: 420px; overflow-y: auto; }
`);

/* ---------- example SegWit transaction, signed by our own library ---------- */
let segwitHex;
export function exampleSegwit() {
  if (segwitHex) return segwitHex;
  const d = 0x5eed5eedn, pub = pubFromPriv(d);
  const myScript = templates.p2wpkh(hash160(pub));
  const tx = {
    version: 2, locktime: 0,
    inputs: [{ txid: bytesToHex(sha256('uco example prev tx')), vout: 1, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] }],
    outputs: [
      { value: 75000, scriptPubKey: templates.p2wpkh(hash160(pubFromPriv(0xb0bn))) },
      { value: 24000, scriptPubKey: myScript },
    ],
  };
  const sh = bip143Sighash(tx, 0, templates.p2pkh(hash160(pub)), 100000).hash;
  tx.inputs[0].witness = [concat(derEncode(ecdsaSign(d, sh)), Uint8Array.of(1)), pub];
  // serialize via tx lib
  segwitHex = bytesToHex(serializeTx(tx));
  return segwitHex;
}

const PRESETS = {
  tx170: { label: 'Block 170', hex: DATA.tx170, about: '12 Jan 2009: Satoshi sends 10 BTC to Hal Finney, the first payment between two people.' },
  genesis: { label: 'Genesis coinbase', hex: DATA.genesisCoinbase, about: 'The only transaction in block 0. Its input hides a newspaper headline.' },
  segwit: { label: 'SegWit', hex: null, about: 'A native SegWit (P2WPKH) spend, built and signed by this site’s own code. Not on the real chain.' },
};

export function addressOf(spk) {
  const t = classify(spk);
  try {
    if (t === 'P2PKH') return base58CheckEncode(concat(Uint8Array.of(0), spk.subarray(3, 23)));
    if (t === 'P2SH') return base58CheckEncode(concat(Uint8Array.of(5), spk.subarray(2, 22)));
    if (t === 'P2WPKH' || t === 'P2WSH') return segwitEncode(spk.subarray(2), 0);
    if (t === 'P2TR') return segwitEncode(spk.subarray(2), 1);
    if (t === 'P2PK') return '(no address: the full public key is in the script)';
  } catch { /* ignore */ }
  return null;
}

const printable = (b) => b.length >= 4 && b.every((x) => x >= 32 && x < 127);

const fmtValue = (f, raw) => {
  const v = f.value;
  if (f.group === 'script' && typeof v === 'string') {
    if (!v) return '(empty)';
    try { const a = scriptToAsm(hexToBytes(v)); return a.length > 150 ? a.slice(0, 140) + '…' : a; } catch { return v.slice(0, 64) + '…'; }
  }
  if (typeof v === 'number') {
    if (f.key.endsWith('value')) return `${fmt(v)} sats = ${(v / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 })} BTC`;
    if (f.key.endsWith('seq') || f.key === 'locktime') return `${v === 0xffffffff ? 'ffffffff (final)' : v}${f.key === 'locktime' && v === 0 ? ' (no lock)' : ''}`;
    return `${v}   (raw ${raw})`;
  }
  if (typeof v === 'string' && v.length > 80) return v.slice(0, 64) + '…' + v.slice(-12);
  return v === '' ? '(empty)' : String(v);
};

export default function txDecoder(el, opts = {}) {
  const compact = opts.compact != null && opts.compact !== 'false';
  let preset = PRESETS[opts.preset] ? opts.preset : 'tx170';
  const { body, setFoot } = frame(el, { title: 'Transaction decoder', sub: 'Hover any byte. Click to pin it.', icon: 'code', tag: 'Real bytes' });

  const about = h('div', { style: { fontSize: '13.5px', color: 'var(--muted)' } });
  const presetSeg = seg([...Object.entries(PRESETS).map(([k, p]) => [k, p.label]), ['custom', 'Paste']], preset, (v) => { if (v === 'custom') { paste.hidden = false; ta.focus(); } else { preset = v; paste.hidden = true; load(); } });
  const ta = h('textarea.textarea.mono', { rows: 4, placeholder: 'Paste a raw transaction in hex (01000000… or 02000000…)', spellcheck: false });
  const err = h('div.w-error');
  const paste = h('div.txd-paste', { hidden: true }, ta, h('div.row', { style: { marginTop: '8px' } }, btn('Decode', () => load(ta.value), { cls: 'btn-primary btn-sm', icon: 'play' }), err));
  const view = h('div');
  body.append(compact ? null : h('div.txd-top', presetSeg), compact ? null : paste, about, view);

  let current = null, sweeping = false, stop = false;

  const load = (customHex) => {
    stop = true;
    err.textContent = '';
    const hex = customHex != null ? customHex.replace(/\s+/g, '') : (preset === 'segwit' ? exampleSegwit() : PRESETS[preset].hex);
    let tx;
    try { tx = parseTx(hex); }
    catch (e) { err.textContent = `Can’t decode: ${e.message}`; ta.classList.add('bad'); return; }
    ta.classList.remove('bad');
    about.textContent = customHex != null ? 'Your transaction.' : PRESETS[preset].about;
    current = tx;
    render(tx);
  };

  const render = (tx) => {
    const hv = hexView(tx.bytes, tx.fields, { formatValue: (f) => fmtValue(f, bytesToHex(tx.bytes.subarray(f.start, f.end))) });
    const hexEl = hv.querySelector('.hex'), table = hv.querySelector('.fields');
    const caption = h('div.txd-caption', icon('info', 16), h('span', 'Press ', h('b', 'Animate parse'), ' to watch a node read this transaction byte by byte.'));
    const w = weight(tx);
    const total = tx.outputs.reduce((a, o) => a + o.value, 0);
    const idOut = out(txid(tx));
    const stats = h('div.txd-sum',
      stat('Size', `${fmt(w.total)} B`), stat('Weight', `${fmt(w.weight)} WU`), stat('Virtual size', `${fmt(w.vsize)} vB`), stat('Outputs total', `${(total / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 })} ₿`));
    const ids = h('dl.kv', { style: { marginTop: '12px' } },
      h('dt', 'TXID'), h('dd', idOut),
      tx.segwit && h('dt', 'wTXID'), tx.segwit && h('dd', out(wtxid(tx))));
    const ins = h('div', h('h4', `Inputs (${tx.inputs.length})`), tx.inputs.map((inp, i) => {
      const coinbase = /^0+$/.test(inp.txid);
      let asm = '', text = '';
      try {
        const ops = parseScript(inp.scriptSig);
        asm = scriptToAsm(inp.scriptSig);
        const t = ops.filter((o) => o.data && printable(o.data)).map((o) => fromUtf8(o.data));
        if (t.length) text = `“${t.join(' ')}”`;
      } catch { asm = bytesToHex(inp.scriptSig); }
      return h('div.txd-card.f-input', { on: { mouseenter: () => hv.highlight(`in${i}.txid`, true), mouseleave: () => hv.highlight(`in${i}.txid`, false) } },
        h('div.t', h('span', `#${i}`), h('span.chip', coinbase ? 'coinbase (new coins)' : `spends ${inp.txid.slice(0, 10)}…:${inp.vout}`)),
        h('div.asm', asm || (inp.witness.length ? '(empty scriptSig: the proof is in the witness)' : '(empty)')),
        inp.witness.length ? h('div.asm', { style: { color: 'var(--f-witness)', marginTop: '4px' } }, 'witness: ', inp.witness.map((x) => `<${bytesToHex(x).slice(0, 16)}…>`).join(' ')) : null,
        text && h('div.txt', text));
    }));
    const outs = h('div', h('h4', `Outputs (${tx.outputs.length})`), tx.outputs.map((o, i) => {
      const a = addressOf(o.scriptPubKey);
      return h('div.txd-card.f-output', { on: { mouseenter: () => hv.highlight(`out${i}.value`, true), mouseleave: () => hv.highlight(`out${i}.value`, false) } },
        h('div.t', h('span', `#${i} · ${(o.value / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 })} BTC`), h('span.chip.accent', classify(o.scriptPubKey))),
        h('div.asm', scriptToAsm(o.scriptPubKey)),
        a && h('div.addr', a));
    }));

    hexEl.parentElement.removeChild(hexEl);
    const hexBox = h('div.txd-hex', hexEl);
    table.classList.add('txd-fields');
    const animB = btn('Animate parse', () => sweep(hv, caption, animB), { cls: 'btn-sm', icon: 'play' });
    view.replaceChildren(
      h('div.row', { style: { justifyContent: 'space-between', marginTop: '12px' } }, legend(tx.segwit ? null : ['version', 'count', 'input', 'output', 'script', 'locktime']), animB),
      hexBox, caption, stats, ids, h('div.txd-io', ins, outs), compact ? null : h('details', { open: true, style: { marginTop: '14px' } }, h('summary', { style: { cursor: 'pointer', color: 'var(--text-2)', fontWeight: 600, fontSize: '14px' } }, 'Every field'), hv));
    setFoot(h('span', tx.segwit ? 'SegWit: TXID skips marker, flag and witness. wTXID includes them.' : 'TXID = HASH256 of these bytes, shown in reverse byte order.'));
  };

  const sweep = async (hv, caption, b) => {
    if (sweeping) { stop = true; return; }
    sweeping = true; stop = false;
    b.replaceChildren(icon('pause'), 'Stop');
    const spans = [...hv.spans.entries()];
    spans.forEach(([, s]) => s.classList.add('dim'));
    const fieldOf = new Map(current.fields.map((f) => [f.key, f]));
    for (const [key, s] of spans) {
      if (stop) break;
      const f = fieldOf.get(key);
      s.classList.remove('dim'); s.classList.add('cur');
      s.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
      caption.style.setProperty('--fc', `var(--f-${f.group})`);
      caption.replaceChildren(icon('right', 16), h('span', h('b', f.label), ` · ${f.end - f.start} byte${f.end - f.start === 1 ? '' : 's'}. ${f.info || ''}`));
      await sleep(reducedMotion() ? 80 : Math.min(1100, 520 + (f.end - f.start) * 6));
      s.classList.remove('cur');
    }
    spans.forEach(([, s]) => s.classList.remove('dim', 'cur'));
    if (!stop) caption.replaceChildren(icon('check', 16), h('span', h('b', 'Done. '), `${current.fields.length} fields, ${current.bytes.length} bytes. Every node in the network parses it exactly like this.`));
    sweeping = false; stop = false;
    b.replaceChildren(icon('play'), 'Animate parse');
  };

  if (opts.hex) load(String(opts.hex)); else load();
  return () => { stop = true; };
}

const stat = (k, v) => h('div.txd-stat', h('small', k), h('b', v));
