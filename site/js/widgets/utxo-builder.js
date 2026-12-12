// Basics: a wallet is a pile of coins (UTXOs). Pick coins as inputs, pay someone,
// get change back. Inputs are destroyed whole; new outputs are created.
import { h, frame, btn, css, sleep, reducedMotion, fmtBTC, icon } from '../ui/dom.js';

css('utxo-builder', `
.ub { display: grid; grid-template-columns: 1fr 1.25fr 1fr; gap: 14px; align-items: stretch; }
@media (max-width: 760px) { .ub { grid-template-columns: 1fr; } }
.ub-col { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-2); padding: 12px; min-height: 190px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.ub-col h4 { margin: 0; font-size: 11.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; }
.ub-col h4 b { color: var(--text); font-family: var(--mono); letter-spacing: 0; text-transform: none; font-size: 12.5px; }
.ub-coins { display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; min-height: 52px; }
.ub-coin { position: relative; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; width: 74px; height: 74px; border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--accent) 70%, transparent); cursor: pointer; padding: 0;
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--accent) 30%, var(--surface)), var(--surface-2) 70%);
  color: var(--text); font: 700 13px/1.1 var(--mono); box-shadow: 0 6px 16px -8px var(--accent), inset 0 0 0 4px color-mix(in srgb, var(--accent) 12%, transparent);
  transition: transform .2s var(--spring), box-shadow .2s; }
.ub-coin small { font: 600 9.5px/1 var(--font); color: var(--muted); margin-top: 3px; letter-spacing: .04em; }
.ub-coin:hover { transform: translateY(-3px) rotate(-4deg); }
.ub-coin.new { animation: pop .55s var(--spring) both; }
.ub-coin.change { border-color: color-mix(in srgb, var(--good) 80%, transparent); box-shadow: 0 6px 16px -8px var(--good), inset 0 0 0 4px color-mix(in srgb, var(--good) 14%, transparent);
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--good) 28%, var(--surface)), var(--surface-2) 70%); }
.ub-coin.pay { border-color: color-mix(in srgb, var(--info) 80%, transparent); box-shadow: 0 6px 16px -8px var(--info);
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--info) 28%, var(--surface)), var(--surface-2) 70%); cursor: default; }
.ub-coin.burn { animation: ub-burn .8s var(--ease) forwards; pointer-events: none; }
@keyframes ub-burn { 30% { transform: scale(1.12); box-shadow: 0 0 30px 6px var(--bad); border-color: var(--bad); } 100% { transform: scale(.2) rotate(40deg); opacity: 0; filter: blur(3px); } }
.ub-tx { gap: 8px; }
.ub-slot { border: 1.5px dashed var(--border-2); border-radius: 10px; padding: 8px; min-height: 92px; }
.ub-empty { font-size: 12.5px; color: var(--muted); align-self: center; padding: 18px 4px; text-align: center; width: 100%; }
.ub-arrow { display: flex; justify-content: center; color: var(--muted); }
.ub-arrow svg { width: 18px; height: 18px; transform: rotate(90deg); }
.ub-out { display: grid; gap: 6px; }
.ub-orow { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 9px; background: var(--surface); border: 1px solid var(--border); font-size: 13px; }
.ub-orow b { margin-left: auto; font-family: var(--mono); font-weight: 600; color: var(--text); }
.ub-orow .sw { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.ub-orow.fee { border-style: dashed; color: var(--muted); }
.ub-pay { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 13.5px; color: var(--text-2); }
.ub-pay .input { width: 110px; font-family: var(--mono); padding: 6px 9px; }
.ub-msg { font-size: 13.5px; min-height: 1.4em; color: var(--muted); }
.ub-msg.bad { color: var(--bad); } .ub-msg.good { color: var(--good); }
.ub-miner { margin-top: auto; padding: 8px 10px; border-radius: 9px; border: 1px dashed var(--border-2); font-size: 12.5px; color: var(--muted); display: flex; justify-content: space-between; }
.ub-miner b { font-family: var(--mono); color: var(--accent); }
`);

const FEE = 10000; // sats, flat, to keep it simple
const START = [50000000, 20000000, 8000000, 130000000, 3000000];

export default function utxoBuilder(el) {
  const { body, setFoot } = frame(el, { title: 'Build a transaction', sub: 'Click coins to use them as inputs', icon: 'coins', tag: 'Interactive' });
  let id = 0;
  const coin = (sats, kind = '') => ({ id: ++id, sats, kind });
  let wallet = START.map((s) => coin(s));
  let inputs = [];
  let bobCoins = [];
  let minerTotal = 0;
  let busy = false;

  const walletBox = h('div.ub-coins'), inBox = h('div.ub-coins'), bobBox = h('div.ub-coins');
  const walletTotal = h('b'), inTotal = h('b'), bobTotal = h('b');
  const amount = h('input.input', { value: '0.6', inputmode: 'decimal', 'aria-label': 'Amount to pay in BTC' });
  const outs = h('div.ub-out');
  const msg = h('div.ub-msg');
  const minerEl = h('b', '0');

  body.append(h('div.ub',
    h('div.ub-col', h('h4', 'Your wallet', walletTotal), walletBox),
    h('div.ub-col.ub-tx',
      h('h4', 'Inputs (spent whole)', inTotal), h('div.ub-slot', inBox),
      h('div.ub-arrow', icon('right')),
      h('div.ub-pay', 'Pay Bob', amount, 'BTC'),
      h('h4', 'Outputs (new coins)'), outs, msg),
    h('div.ub-col', h('h4', 'Bob’s wallet', bobTotal), bobBox, h('div.ub-miner', 'Fees to miners', minerEl))));

  const sum = (a) => a.reduce((s, c) => s + c.sats, 0);
  const payAmt = () => { const v = parseFloat(amount.value); return Number.isFinite(v) && v > 0 ? Math.round(v * 1e8) : 0; };

  const coinEl = (c, onClick) => h(`button.ub-coin${c.kind ? '.' + c.kind : ''}${c.fresh ? '.new' : ''}`, {
    type: 'button', 'data-id': c.id, title: `${c.sats.toLocaleString('en-US')} sats`, on: { click: onClick },
  }, fmtBTC(c.sats), h('small', c.kind === 'change' ? 'CHANGE' : c.kind === 'pay' ? 'FROM YOU' : 'BTC'));

  // FLIP: animate coins from their old position to the new one
  const flip = (fn) => {
    const before = new Map([...el.querySelectorAll('.ub-coin')].map((n) => [n.dataset.id, n.getBoundingClientRect()]));
    fn();
    if (reducedMotion()) return;
    for (const n of el.querySelectorAll('.ub-coin')) {
      const b = before.get(n.dataset.id);
      if (!b) continue;
      const a = n.getBoundingClientRect();
      const dx = b.left - a.left, dy = b.top - a.top;
      if (dx || dy) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  };

  const draw = () => {
    walletBox.replaceChildren(...(wallet.length ? wallet.map((c) => coinEl(c, () => move(c, true))) : [h('div.ub-empty', 'Empty')]));
    inBox.replaceChildren(...(inputs.length ? inputs.map((c) => coinEl(c, () => move(c, false))) : [h('div.ub-empty', 'Click coins in your wallet')]));
    bobBox.replaceChildren(...(bobCoins.length ? bobCoins.map((c) => coinEl(c)) : [h('div.ub-empty', 'No coins yet')]));
    [...wallet, ...inputs, ...bobCoins].forEach((c) => { c.fresh = false; });
    walletTotal.textContent = `${fmtBTC(sum(wallet) + sum(inputs))} BTC`;
    inTotal.textContent = `${fmtBTC(sum(inputs))} BTC`;
    bobTotal.textContent = `${fmtBTC(sum(bobCoins))} BTC`;
    minerEl.textContent = `${fmtBTC(minerTotal)} BTC`;
    drawOuts();
  };

  const drawOuts = () => {
    const inSum = sum(inputs), pay = payAmt();
    const change = inSum - pay - FEE;
    const row = (sw, label, v, cls = '') => h(`div.ub-orow${cls}`, h('span.sw', { style: { background: sw } }), label, h('b', `${fmtBTC(v)} BTC`));
    outs.replaceChildren(
      row('var(--info)', 'To Bob', pay),
      row('var(--good)', 'Change → you', Math.max(0, change)),
      row('var(--accent)', 'Fee (inputs − outputs)', FEE, '.fee'));
    let ok = false;
    if (!pay) { msg.className = 'ub-msg bad'; msg.textContent = 'Enter an amount to pay.'; }
    else if (!inputs.length) { msg.className = 'ub-msg'; msg.textContent = 'Pick coins whose total covers the payment + fee.'; }
    else if (change < 0) { msg.className = 'ub-msg bad'; msg.textContent = `Not enough: add ${fmtBTC(-change)} BTC more in inputs.`; }
    else { ok = true; msg.className = 'ub-msg good'; msg.textContent = change === 0 ? 'Exact amount: no change needed.' : 'Balanced: inputs = outputs + fee.'; }
    sendB.disabled = !ok || busy;
  };

  const move = (c, toInputs) => {
    if (busy) return;
    flip(() => {
      if (toInputs) { wallet = wallet.filter((x) => x !== c); inputs.push(c); }
      else { inputs = inputs.filter((x) => x !== c); wallet.push(c); }
      draw();
    });
  };

  const send = async () => {
    busy = true; sendB.disabled = true;
    const pay = payAmt(), change = sum(inputs) - pay - FEE;
    msg.className = 'ub-msg'; msg.textContent = 'Signed and broadcast. The input coins are destroyed…';
    inBox.querySelectorAll('.ub-coin').forEach((n, i) => { n.style.animationDelay = `${i * 90}ms`; n.classList.add('burn'); });
    await sleep(reducedMotion() ? 0 : 800 + inputs.length * 90);
    inputs = [];
    const p = coin(pay, 'pay'); p.fresh = true; bobCoins.push(p);
    if (change > 0) { const ch = coin(change, 'change'); ch.fresh = true; wallet.push(ch); }
    minerTotal += FEE;
    busy = false;
    draw();
    msg.className = 'ub-msg good';
    msg.textContent = change > 0 ? `New coins created: ${fmtBTC(pay)} for Bob and ${fmtBTC(change)} change for you.` : `New coin created: ${fmtBTC(pay)} for Bob.`;
  };

  const sendB = btn('Sign & send', send, { cls: 'btn-primary', icon: 'zap' });
  const resetB = btn('Reset', () => { if (busy) return; id = 0; wallet = START.map((s) => coin(s)); inputs = []; bobCoins = []; minerTotal = 0; draw(); }, { cls: 'btn-ghost', icon: 'reset' });
  setFoot(sendB, resetB, h('span.grow'), h('span', `Fee: ${FEE.toLocaleString('en-US')} sats`));
  amount.addEventListener('input', () => { amount.classList.toggle('bad', !payAmt()); drawOuts(); });
  draw();
}
