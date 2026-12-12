// Double-spend race: an attacker with share q of the hashrate secretly mines a
// competing chain while the merchant waits z confirmations. Includes the
// whitepaper (section 11) probability and a Monte Carlo check.
import { h, frame, css, btn, sleep, reducedMotion } from '../ui/dom.js';

css('attack-race', `
.ar-ctrl { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
@media (max-width: 640px) { .ar-ctrl { grid-template-columns: 1fr; } }
.ar-ctrl .lab { display: flex; justify-content: space-between; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
.ar-ctrl .lab b { color: var(--text); font: 700 14px var(--mono); }
.ar-track { margin: 18px 0 6px; display: grid; gap: 8px; }
.ar-lane { display: grid; grid-template-columns: 92px minmax(0, 1fr) 34px; gap: 10px; align-items: center; }
.ar-lane .nm { font-size: 12.5px; font-weight: 650; color: var(--text-2); }
.ar-lane .cnt { font: 700 14px var(--mono); text-align: right; color: var(--text); }
.ar-blocks { display: flex; gap: 4px; height: 26px; align-items: center; overflow: hidden; }
.ar-b { flex: none; width: 22px; height: 22px; border-radius: 6px; animation: pop .35s var(--spring) both; }
.ar-lane.hon .ar-b { background: color-mix(in srgb, var(--good) 70%, transparent); }
.ar-lane.hon .ar-b.pay { background: var(--good); box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--good); }
.ar-lane.att .ar-b { background: color-mix(in srgb, var(--bad) 70%, transparent); }
.ar-lane.att .ar-b.pay { background: var(--bad); box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--bad); }
.ar-b.ghost { background: transparent !important; border: 1.5px dashed var(--border-2); animation: none; }
.ar-msg { min-height: 44px; font-size: 14px; color: var(--text-2); padding: 10px 12px; border-radius: 10px; background: var(--bg-2); border: 1px solid var(--border); }
.ar-msg b { color: var(--text); }
.ar-table { display: table !important; width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
.ar-table td:last-child { width: 100%; }
.ar-table th { white-space: nowrap; }
.ar-table td, .ar-table th { padding: 4px 8px; border-bottom: 1px solid var(--border); text-align: left; }
.ar-table th { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.ar-table td.num { font-family: var(--mono); white-space: nowrap; width: 110px; }
.ar-table tr.on td { background: var(--accent-soft); color: var(--text); font-weight: 650; }
.ar-bar { height: 8px; border-radius: 4px; background: linear-gradient(90deg, var(--bad), var(--amber)); transition: width .4s var(--ease); min-width: 2px; }
`);

// Satoshi's formula (Bitcoin whitepaper, section 11)
export function attackerSuccess(q, z) {
  const p = 1 - q;
  if (q >= p) return 1;
  const lambda = z * (q / p);
  let sum = 1;
  for (let k = 0; k <= z; k++) {
    let poisson = Math.exp(-lambda);
    for (let i = 1; i <= k; i++) poisson *= lambda / i;
    sum -= poisson * (1 - Math.pow(q / p, z - k));
  }
  return Math.max(0, sum);
}

// One race. Returns { success, events } where events = 'h' | 'a' in order.
function race(q, z, giveUp = 30) {
  let hon = 0, att = 0;
  const events = [];
  while (true) {
    // Satoshi's model: the attacker wins once they have caught up with the honest chain
    if (hon >= z && att >= hon) return { success: true, events, hon, att };
    const who = Math.random() < q ? 'a' : 'h';
    events.push(who);
    if (who === 'a') att++; else hon++;
    if (hon - att >= giveUp || events.length > 400) return { success: false, events, hon, att };
  }
}

export default function attackRace(el) {
  const { body, setFoot } = frame(el, { title: 'Double-spend race', sub: 'Attacker vs. the honest network', icon: 'shield', tag: 'Simulation' });
  let q = 0.3, z = 2, alive = true, running = false;
  const qIn = h('input.range', { type: 'range', min: 1, max: 50, value: 30, 'aria-label': 'Attacker hashrate' });
  const zIn = h('input.range', { type: 'range', min: 0, max: 10, value: 2, 'aria-label': 'Confirmations' });
  const qLab = h('b'), zLab = h('b');
  const honBlocks = h('div.ar-blocks'), attBlocks = h('div.ar-blocks'), honCnt = h('span.cnt', '0'), attCnt = h('span.cnt', '0');
  const msg = h('div.ar-msg');
  const tbody = h('tbody');
  body.append(
    h('div.ar-ctrl',
      h('div', h('div.lab', h('span', 'Attacker’s share of hashrate (q)'), qLab), qIn),
      h('div', h('div.lab', h('span', 'Merchant waits for (z) confirmations'), zLab), zIn)),
    h('div.ar-track',
      h('div.ar-lane.hon', h('span.nm', 'Honest chain'), honBlocks, honCnt),
      h('div.ar-lane.att', h('span.nm', 'Attacker (secret)'), attBlocks, attCnt)),
    msg,
    h('table.ar-table', h('thead', h('tr', h('th', 'z'), h('th', 'P(attacker wins)'), h('th', ''))), tbody));

  const paintTable = () => {
    qLab.textContent = `${Math.round(q * 100)}%`;
    zLab.textContent = z;
    tbody.replaceChildren(...Array.from({ length: 11 }, (_, k) => {
      const P = attackerSuccess(q, k);
      return h(`tr${k === z ? '.on' : ''}`, h('td', k), h('td.num', P >= 0.9995 ? '100%' : P < 1e-6 ? '< 0.0001%' : `${(P * 100).toPrecision(3)}%`),
        h('td', h('div.ar-bar', { style: { width: `${Math.max(0.3, P * 100)}%` } })));
    }));
  };
  const resetLanes = () => {
    honBlocks.replaceChildren(h('div.ar-b.pay', { title: 'Block with the payment to the merchant' }));
    attBlocks.replaceChildren(h('div.ar-b.pay', { title: 'Attacker’s block: pays the same coins back to the attacker' }));
    honCnt.textContent = '0'; attCnt.textContent = '0';
  };
  qIn.addEventListener('input', () => { q = qIn.value / 100; paintTable(); });
  zIn.addEventListener('input', () => { z = Number(zIn.value); paintTable(); });

  const raceB = btn('Run one race', async () => {
    if (running) return;
    running = true; raceB.disabled = mcB.disabled = true;
    resetLanes();
    msg.innerHTML = 'The merchant’s payment is in the green block. The attacker secretly mines a chain where the same coins go back to the attacker (red).';
    const r = race(q, z, 12);
    let hon = 0, att = 0;
    const MAXV = 14;
    for (const ev of r.events) {
      if (!alive) return;
      await (reducedMotion() ? Promise.resolve() : sleep(260));
      if (ev === 'h') { hon++; if (hon < MAXV) honBlocks.append(h('div.ar-b')); honCnt.textContent = hon; }
      else { att++; if (att < MAXV) attBlocks.append(h('div.ar-b')); attCnt.textContent = att; }
      if (hon === z && ev === 'h') msg.innerHTML = `<b>${z} confirmation${z === 1 ? '' : 's'}.</b> The merchant ships the goods. The attacker keeps mining…`;
      if (hon - att > 12) break;
    }
    msg.innerHTML = r.success
      ? `<b style="color:var(--bad)">Attacker wins.</b> The secret chain caught up (${r.att} vs ${r.hon}). One more block and the attacker publishes a longer chain; nodes reorg to it and the payment vanishes.`
      : `<b style="color:var(--good)">Honest chain wins.</b> The attacker fell ${r.hon - r.att} blocks behind and gave up. Those blocks are worthless.`;
    running = false; raceB.disabled = mcB.disabled = false;
  }, { cls: 'btn-primary', icon: 'play' });
  const mcB = btn('Run 10,000 races', () => {
    let wins = 0;
    const N = 10000;
    for (let i = 0; i < N; i++) if (race(q, z).success) wins++;
    const P = attackerSuccess(q, z);
    msg.innerHTML = `Attacker won <b>${wins.toLocaleString('en-US')}</b> of ${N.toLocaleString('en-US')} races = <b>${((wins / N) * 100).toFixed(2)}%</b>. Whitepaper formula: <b>${(P * 100).toFixed(2)}%</b>. (Small differences are randomness; the formula is an approximation.)`;
  }, { icon: 'zap' });
  setFoot(raceB, mcB, h('span.grow'), h('span', 'At q ≥ 50% the attacker always wins eventually.'));
  resetLanes(); paintTable();
  msg.innerHTML = 'Set the attacker’s hashrate and the number of confirmations, then run a race.';
  return () => { alive = false; };
}
