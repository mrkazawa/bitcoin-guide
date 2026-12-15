// Lightning: one payment channel. Open it (1 on-chain tx), pay back and forth by
// re-signing the split, then close together, close alone, or cheat with an old state.
import { h, frame, btn, css, fmt } from '../ui/dom.js?v=55669ac1';

css('channel-lab', `
.cl { display: grid; gap: 14px; }
.cl-chain { display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; min-height: 62px; }
.cl-tx { flex: 1 1 150px; min-width: 0; padding: 8px 10px; border: 1px solid var(--border-2); border-radius: var(--r); background: var(--bg-2); font-size: 14px; color: var(--text-2); animation: rise .2s var(--ease) both; }
.cl-tx b { display: block; color: var(--text); }
.cl-tx.bad { border-color: var(--bad); background: var(--bad-soft); }
.cl-none { flex: 1; display: grid; place-items: center; border: 1px dashed var(--border-2); border-radius: var(--r); font-size: 14px; color: var(--muted); }
.cl-label { font-size: 14px; color: var(--muted); margin-bottom: 4px; }
.cl-bar { display: flex; height: 26px; border: 1px solid var(--border-2); border-radius: var(--r); overflow: hidden; background: var(--bg-2); }
.cl-bar i { display: block; height: 100%; transition: width .25s var(--ease); }
.cl-bar .a { background: var(--accent-fill); }
.cl-bar .b { background: var(--info); }
.cl-sides { display: flex; justify-content: space-between; gap: 12px; margin-top: 6px; font-size: 14px; color: var(--text-2); }
.cl-sides b { font-family: var(--mono); color: var(--text); }
.cl-sides .sw { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; }
.cl-pay { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; color: var(--text-2); }
.cl-pay .input { width: 8.5em; font-family: var(--mono); }
.cl-msg { min-height: 2.9em; font-size: 14px; color: var(--text-2); }
.cl-msg.bad { color: var(--bad); } .cl-msg.good { color: var(--good); }
.cl-stats { display: flex; flex-wrap: wrap; gap: 8px 22px; font-size: 14px; color: var(--text-2); }
.cl-stats b { font: 700 1.25rem var(--mono); color: var(--text); margin-right: 6px; }
.cl-log { display: grid; gap: 4px; max-height: 148px; overflow: auto; font-size: 14px; }
.cl-row { display: grid; grid-template-columns: 2.6em minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 4px 8px; border-radius: var(--r); background: var(--bg-2); font-variant-numeric: tabular-nums; }
.cl-row.old { color: var(--muted); }
.cl-row.old span:nth-child(2) { text-decoration: line-through; }
.cl-row .n { font-family: var(--mono); }
`);

const CAP = 1000000, DELAY = 144;

export default function channelLab(el) {
  const { body, setFoot } = frame(el, { title: 'A payment channel', sub: 'Open it, pay back and forth, then close it.' });
  let st;

  const chainEl = h('div.cl-chain'), barBox = h('div'), msgEl = h('div.cl-msg', { role: 'status' });
  const statsEl = h('div.cl-stats'), logEl = h('div.cl-log'), actions = h('div.row');
  const amount = h('input.input', { value: '300000', inputmode: 'numeric', 'aria-label': 'Amount in sats' });
  const aToB = btn('Alice pays Bob', () => pay('a'), { cls: 'btn-primary' });
  const bToA = btn('Bob pays Alice', () => pay('b'));
  body.append(h('div.cl',
    h('div', h('div.cl-label', 'On the blockchain'), chainEl),
    barBox,
    h('div.cl-pay', amount, 'sats', aToB, bToA),
    msgEl, statsEl,
    h('div', h('div.cl-label', 'Signed splits, kept off the chain'), logEl),
    actions));
  setFoot(h('span', 'Left out to keep it simple: on-chain fees and the small reserve each side must keep.'));

  const say = (text, cls = '') => { msgEl.className = `cl-msg ${cls}`; msgEl.textContent = text; };
  const cur = () => st.states[st.states.length - 1];

  function reset() {
    st = { phase: 'none', states: [], pays: 0, chain: [], final: null };
    say('Nothing is locked yet. Opening a channel takes one on-chain transaction.');
    draw();
  }
  function open() {
    st.phase = 'open';
    st.states = [{ a: CAP, b: 0 }];
    st.chain = [{ t: 'Funding transaction', d: `${fmt(CAP)} sats in a 2-of-2 output` }];
    say('Channel open. Alice funded it, so all the coins start on her side.');
    draw();
  }
  function pay(from) {
    const v = Number(amount.value.replace(/[,_\s]/g, ''));
    if (!Number.isInteger(v) || v <= 0) return say('Enter a whole number of sats.', 'bad');
    const c = cur(), to = from === 'a' ? 'b' : 'a';
    const who = from === 'a' ? 'Alice' : 'Bob';
    if (v > c[from]) return say(`${who} has only ${fmt(c[from])} sats on that side of the channel. A channel can send only what is on the sender’s side.`, 'bad');
    st.states.push({ [from]: c[from] - v, [to]: c[to] + v });
    st.pays++;
    say(`Both sign split #${st.states.length - 1} and revoke #${st.states.length - 2}. Nothing was broadcast.`);
    draw();
  }
  function close(kind) {
    const c = cur(), n = st.states.length - 1;
    if (kind === 'together') {
      st.chain.push({ t: 'Closing transaction', d: `Alice ${fmt(c.a)} · Bob ${fmt(c.b)}, spendable at once` });
      st.final = c;
      say(`${fmt(st.pays)} payment${st.pays === 1 ? '' : 's'}, 2 on-chain transactions.`, 'good');
    } else if (kind === 'alone') {
      st.chain.push({ t: `Alice broadcasts split #${n}`, d: `Bob ${fmt(c.b)} now · Alice ${fmt(c.a)} after ${DELAY} blocks` });
      st.final = c;
      say(`Valid: it is the latest split. Alice still waits ${DELAY} blocks for her coins. That wait is what gives Bob time to punish an old split.`);
    } else {
      // the revoked split that pays Alice the most
      let i = -1;
      st.states.slice(0, -1).forEach((s, k) => { if (i < 0 || s.a > st.states[i].a) i = k; });
      if (i < 0 || st.states[i].a <= c.a) return say('No old split pays Alice more than the latest one. Let Alice pay Bob first.', 'bad');
      const old = st.states[i];
      st.chain.push({ t: `Alice broadcasts old split #${i}`, d: `claims Alice ${fmt(old.a)} · Bob ${fmt(old.b)}`, bad: true },
        { t: 'Bob’s penalty transaction', d: `Bob takes all ${fmt(CAP)} sats` });
      st.final = { a: 0, b: CAP };
      say(`Split #${i} was revoked, and Bob holds its secret. Within the ${DELAY}-block wait he takes the whole channel. Alice ends with 0.`, 'bad');
    }
    st.phase = 'closed';
    draw();
  }

  function draw() {
    const isOpen = st.phase === 'open';
    chainEl.replaceChildren(...(st.chain.length
      ? st.chain.map((x) => h(`div.cl-tx${x.bad ? '.bad' : ''}`, h('b', x.t), x.d))
      : [h('div.cl-none', 'No transactions yet')]));
    const c = st.final || cur() || { a: 0, b: 0 };
    barBox.replaceChildren(
      h('div.cl-label', st.phase === 'closed' ? 'Paid out on chain' : isOpen ? `Latest split of the ${fmt(CAP)} sats` : 'Channel not open'),
      h('div.cl-bar', h('i.a', { style: { width: `${(c.a / CAP) * 100}%` } }), h('i.b', { style: { width: `${(c.b / CAP) * 100}%` } })),
      h('div.cl-sides',
        h('span', h('i.sw', { style: { background: 'var(--accent-fill)' } }), 'Alice ', h('b', fmt(c.a))),
        h('span', h('i.sw', { style: { background: 'var(--info)' } }), 'Bob ', h('b', fmt(c.b)))));
    amount.disabled = aToB.disabled = bToA.disabled = !isOpen;
    statsEl.replaceChildren(
      h('span', h('b', fmt(st.pays)), st.pays === 1 ? 'payment' : 'payments'),
      h('span', h('b', fmt(st.chain.length)), st.chain.length === 1 ? 'on-chain transaction' : 'on-chain transactions'));
    const last = st.states.length - 1;
    logEl.replaceChildren(...(st.states.length
      ? st.states.map((s, i) => h(`div.cl-row${i < last ? '.old' : ''}`,
        h('span.n', `#${i}`), h('span', `Alice ${fmt(s.a)} · Bob ${fmt(s.b)}`),
        h(`span.chip${i < last ? '' : '.good'}`, i < last ? 'revoked' : 'latest'))).reverse()
      : [h('div.cl-row.old', h('span.n', '–'), h('span', { style: { textDecoration: 'none' } }, 'None yet'), '')]));
    actions.replaceChildren(...(isOpen
      ? [btn('Close together', () => close('together')), btn('Alice closes alone', () => close('alone')), btn('Alice broadcasts an old split', () => close('cheat'))]
      : [btn(st.phase === 'closed' ? 'Open a new channel' : 'Open a channel', () => (st.phase === 'closed' ? (reset(), open()) : open()), { cls: 'btn-primary' })]));
  }

  reset();
}
