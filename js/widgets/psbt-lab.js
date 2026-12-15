// A 2-of-3 multisig wallet signing one transaction, PSBT style: three devices each
// add a real ECDSA signature (BIP 143 sighash); finalizing runs the real script.
import { h, frame, btn, css, fmt, status, short } from '../ui/dom.js?v=55669ac1';
import { bytesToHex, bytesToBig, concat, utf8 } from '../lib/bytes.js?v=55669ac1';
import { sha256, hash160 } from '../lib/hash.js?v=55669ac1';
import { pubFromPriv, ecdsaSign, derEncode } from '../lib/secp256k1.js?v=55669ac1';
import { templates, run, ecdsaChecker } from '../lib/script.js?v=55669ac1';
import { bip143Sighash, txid } from '../lib/tx.js?v=55669ac1';
import { segwitEncode } from '../lib/encoding.js?v=55669ac1';

css('psbt-lab', `
.pl { display: grid; gap: 14px; }
.pl-label { font-size: 14px; color: var(--muted); margin-bottom: 4px; }
.pl-desc { padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--r); background: var(--bg-2); font: 14px/1.6 var(--mono); word-break: break-all; }
.pl-desc b { color: var(--accent); font-weight: 400; }
.pl-tx { display: grid; gap: 6px; padding: 10px 12px; border: 1px solid var(--border-2); border-radius: var(--r-lg); background: var(--surface); font-size: 14px; }
.pl-line { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 12px; color: var(--text-2); }
.pl-line b { font-family: var(--mono); color: var(--text); }
.pl-line .input { width: 8.5em; font-family: var(--mono); }
.pl-line .ad { font-family: var(--mono); }
.pl-signers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 640px) { .pl-signers { grid-template-columns: 1fr; } }
.pl-s { display: grid; gap: 6px; align-content: start; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--bg-2); font-size: 14px; color: var(--text-2); min-width: 0; }
.pl-s b { color: var(--text); }
.pl-s .sig { font-family: var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pl-s .chip { justify-self: start; }
.pl-s.ok { border-color: var(--good); }
.pl-s.stale { border-color: var(--bad); }
.pl-count { font-size: 14px; color: var(--text-2); }
.pl-count b { font: 700 1.25rem var(--mono); color: var(--text); margin-right: 6px; }
.pl-wit { display: grid; gap: 4px; margin-top: 10px; font: 14px/1.5 var(--mono); }
.pl-wit .pl-label { font-family: var(--sans); margin: 0; }
.pl-wit .r { display: grid; grid-template-columns: 8em minmax(0, 1fr); gap: 8px; }
.pl-wit span:first-child { font-family: var(--sans); color: var(--text-2); }
.pl-wit span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`);

const UTXO = 5000000, FEE = 600;
const priv = (s) => bytesToBig(sha256(utf8(s)));
const SIGNERS = [
  { name: 'Phone', where: 'Online, used every day', d: priv('bbb wallet phone') },
  { name: 'Hardware wallet', where: 'Offline, signs only', d: priv('bbb wallet hardware') },
  { name: 'Backup key', where: 'On paper, in a safe', d: priv('bbb wallet backup') },
];

export default function psbtLab(el) {
  const { body, setFoot } = frame(el, { title: 'Sign with 2 of 3 keys', sub: 'Collect two signatures, then finalize.' });
  for (const s of SIGNERS) s.pub = pubFromPriv(s.d);
  // sortedmulti: keys in byte order, so every device builds the same script
  const pubs = SIGNERS.map((s) => s.pub).sort((a, b) => (bytesToHex(a) < bytesToHex(b) ? -1 : 1));
  const ws = templates.multisig(2, pubs);
  const prog = sha256(ws);
  const address = segwitEncode(prog, 0);
  const dest = templates.p2wpkh(hash160(pubFromPriv(priv('bbb wallet shop'))));
  const destAddr = segwitEncode(dest.subarray(2), 0);

  let sigs, done;
  const amount = h('input.input', { value: '1200000', inputmode: 'numeric', 'aria-label': 'Amount to pay in sats' });
  const pay = () => { const v = Number(amount.value.replace(/[,_\s]/g, '')); return Number.isInteger(v) && v > 0 && v <= UTXO - FEE ? v : 0; };
  const tx = () => {
    const p = pay(), change = UTXO - FEE - p;
    return {
      version: 2, locktime: 0,
      inputs: [{ txid: bytesToHex(sha256(utf8('bbb wallet coin'))), vout: 0, scriptSig: new Uint8Array(0), sequence: 0xfffffffd, witness: [] }],
      outputs: [{ value: p, scriptPubKey: dest }, ...(change ? [{ value: change, scriptPubKey: templates.p2wsh(prog) }] : [])],
    };
  };
  const sighash = (t, type = 1) => bip143Sighash(t, 0, ws, UTXO, type).hash;

  const txEl = h('div.pl-tx'), signersEl = h('div.pl-signers'), countEl = h('div.pl-count'), result = h('div');
  const key = (p) => h('b', short(bytesToHex(p), 5));
  body.append(h('div.pl',
    h('div', h('div.pl-label', 'The wallet, as a descriptor'),
      h('div.pl-desc', 'wsh(sortedmulti(2,', key(pubs[0]), ',', key(pubs[1]), ',', key(pubs[2]), '))')),
    h('div', h('div.pl-label', 'The unsigned transaction (the PSBT)'), txEl),
    signersEl, countEl,
    h('div.row', btn('Finalize and broadcast', () => finalize(), { cls: 'btn-primary' }), btn('Start over', () => reset())),
    result));
  setFoot(h('span', 'Real ECDSA signatures over a real SegWit signing hash. The keys and the coin are made up.'));
  amount.addEventListener('input', () => { done = false; result.replaceChildren(); draw(); });

  function reset() { sigs = new Map(); done = false; amount.value = '1200000'; result.replaceChildren(); draw(); }
  function sign(i) {
    if (!pay()) return;
    const z = sighash(tx());
    sigs.set(i, { sig: concat(derEncode(ecdsaSign(SIGNERS[i].d, z)), Uint8Array.of(1)), z: bytesToHex(z) });
    result.replaceChildren(); draw();
  }
  function finalize() {
    const p = pay();
    if (!p) return result.replaceChildren(status(false, `Enter an amount from 1 to ${fmt(UTXO - FEE)} sats.`));
    if (sigs.size < 2) return result.replaceChildren(status(false, `The script needs 2 signatures and the PSBT has ${sigs.size}. Nothing to broadcast yet.`));
    const t = tx(), now = bytesToHex(sighash(t));
    // signatures must appear in the same order as their keys in the script; prefer the ones that still match
    const have = pubs.map((pk) => SIGNERS.findIndex((s) => s.pub === pk)).filter((i) => sigs.has(i));
    const pick = [...have.filter((i) => sigs.get(i).z === now), ...have.filter((i) => sigs.get(i).z !== now)].slice(0, 2).sort((a, b) => have.indexOf(a) - have.indexOf(b));
    const stack = [new Uint8Array(0), ...pick.map((i) => sigs.get(i).sig)];
    const ok = run(ws, { stack, checker: ecdsaChecker((type) => sighash(t, type)) }).ok;
    if (!ok) return result.replaceChildren(status(false, 'Rejected: a signature was made for a different transaction. Each signature covers the exact amounts, so the signers must sign again.'));
    done = true;
    result.replaceChildren(
      status(true, `Valid. The script ran with 2 of 3 signatures. On chain this is an ordinary transaction, txid ${short(txid(t), 6)}.`),
      h('div.pl-wit', h('div.pl-label', 'Witness: 4 items (empty, 2 signatures, script)'),
        h('div.r', h('span', 'Empty item'), h('span', 'for CHECKMULTISIG')),
        ...pick.map((i) => h('div.r', h('span', SIGNERS[i].name), h('span', bytesToHex(sigs.get(i).sig)))),
        h('div.r', h('span', 'Witness script'), h('span', bytesToHex(ws)))));
    draw();
  }

  function draw() {
    const p = pay(), change = p ? UTXO - FEE - p : 0;
    const now = p ? bytesToHex(sighash(tx())) : '';
    txEl.replaceChildren(
      h('div.pl-line', h('span', 'Spends one coin at ', h('span.ad', short(address, 8))), h('b', `${fmt(UTXO)} sats`)),
      h('div.pl-line', h('span', 'Pays ', h('span.ad', short(destAddr, 8))), h('span', amount, ' sats')),
      h('div.pl-line', h('span', 'Change back to the wallet'), h('b', `${fmt(change)} sats`)),
      h('div.pl-line', h('span', 'Fee'), h('b', `${fmt(FEE)} sats`)));
    let good = 0;
    signersEl.replaceChildren(...SIGNERS.map((s, i) => {
      const g = sigs.get(i), fresh = g && g.z === now;
      if (fresh) good++;
      return h(`div.pl-s${g ? (fresh ? '.ok' : '.stale') : ''}`,
        h('b', s.name), h('span', s.where),
        g ? h('span.sig', { title: bytesToHex(g.sig) }, bytesToHex(g.sig)) : h('span', `Screen: pay ${fmt(p)} sats, fee ${fmt(FEE)}`),
        g ? h(`span.chip${fresh ? '.good' : '.bad'}`, fresh ? 'signed' : 'signed a different amount')
          : btn('Sign', () => sign(i), { cls: 'btn-sm', disabled: !p || done }));
    }));
    countEl.replaceChildren(h('b', `${good} of 2`), 'matching signatures collected');
  }

  reset();
}
