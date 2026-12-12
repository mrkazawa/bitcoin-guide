// SHA-256 step-through: padding → message schedule → 64 rounds → final addition.
import { h, frame, css, seg, btn, icon, reducedMotion } from '../ui/dom.js';
import { sha256, K256 } from '../lib/hash.js';
import { utf8, bytesToHex } from '../lib/bytes.js';

css('sha256-stepper', `
.ss-top { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.ss-top .input { flex: 1; min-width: 180px; font-family: var(--mono); }
.ss-stages { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 16px; }
.ss-stage { position: relative; text-align: left; padding: 9px 12px; border-radius: 11px; border: 1px solid var(--border); background: var(--bg-2); cursor: pointer; color: var(--muted); font-size: 13px; transition: border-color .2s, background .2s, color .2s; }
.ss-stage b { display: block; font: 700 11px/1.2 var(--mono); color: var(--muted); letter-spacing: .08em; margin-bottom: 2px; }
.ss-stage:hover { color: var(--text); border-color: var(--border-2); }
.ss-stage.on { color: var(--text); border-color: var(--chapter); background: color-mix(in srgb, var(--chapter) 10%, var(--bg-2)); }
.ss-stage.on b { color: var(--chapter); }
@media (max-width: 600px) { .ss-stages { grid-template-columns: 1fr 1fr; } }
.ss-pane { animation: rise .4s var(--ease) both; }
.ss-explain { font-size: 14px; color: var(--text-2); margin: 0 0 12px; }
.ss-words { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.ss-words.bin { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (max-width: 600px) { .ss-words { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ss-words.bin { grid-template-columns: 1fr; } }
.ss-word { font: 12.5px/1.3 var(--mono); padding: 7px 9px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--border); display: flex; gap: 8px; align-items: baseline; word-break: break-all; }
.ss-word small { color: var(--muted); font-size: 10.5px; flex: none; width: 26px; }
.ss-word span { letter-spacing: .02em; }
.ss-word i { font-style: normal; border-radius: 3px; }
.ss-m { color: var(--chapter); }
.ss-one { color: var(--bg); background: var(--accent); }
.ss-z { color: var(--muted); }
.ss-len { color: var(--info); }
.ss-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); margin-top: 10px; }
.ss-legend span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; background: var(--c); }
.ss-sched { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; }
@media (max-width: 700px) { .ss-sched { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.ss-w { font: 11.5px/1.25 var(--mono); padding: 6px 5px; border-radius: 7px; background: var(--surface-2); border: 1px solid var(--border); cursor: pointer; text-align: center; transition: border-color .2s, background .2s, transform .2s; animation: pop .35s var(--spring) both; }
.ss-w small { display: block; color: var(--muted); font-size: 9.5px; }
.ss-w.src { border-color: color-mix(in srgb, var(--chapter) 50%, var(--border)); color: var(--chapter); }
.ss-w:hover { border-color: var(--text-2); }
.ss-w.sel { background: var(--chapter); color: var(--bg); border-color: var(--chapter); transform: scale(1.06); }
.ss-w.sel small { color: var(--bg); }
.ss-w.in { box-shadow: 0 0 0 2px var(--accent); }
.ss-formula { margin-top: 14px; padding: 12px 14px; border-radius: 11px; background: var(--bg-2); border: 1px solid var(--border); font: 12.5px/1.8 var(--mono); color: var(--text-2); overflow-x: auto; }
.ss-formula b { color: var(--text); font-weight: 600; }
.ss-formula .acc { color: var(--accent); }
.ss-regs { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; }
.ss-regs.bin { grid-template-columns: repeat(4, minmax(0, 1fr)); }
@media (max-width: 700px) { .ss-regs { grid-template-columns: repeat(4, minmax(0, 1fr)); } .ss-regs.bin { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ss-reg { padding: 8px 3px; } .ss-reg .v { font-size: 11px; } }
.ss-reg { border-radius: 11px; padding: 8px 9px; background: var(--surface-2); border: 1px solid var(--border-2); text-align: center; overflow: hidden; }
.ss-reg .n { font: 800 15px/1 var(--font); color: var(--muted); }
.ss-reg .v { display: block; font: 600 12.5px/1.35 var(--mono); color: var(--text); margin-top: 5px; word-break: break-all; }
.ss-regs.bin .ss-reg .v { font-size: 10.5px; }
.ss-reg.new { border-color: var(--chapter); background: color-mix(in srgb, var(--chapter) 14%, var(--surface-2)); }
.ss-reg.new .n { color: var(--chapter); }
.ss-reg.new .v { animation: pop .45s var(--spring) both; }
.ss-reg.sh .v { animation: ss-slide .45s var(--ease) both; }
@keyframes ss-slide { from { transform: translateX(-60%); opacity: 0; } }
.ss-shift { display: flex; justify-content: space-around; font-size: 11px; color: var(--muted); margin: 4px 0 12px; }
.ss-ctrl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 14px 0; }
.ss-ctrl .range { flex: 1; min-width: 140px; }
.ss-round { font: 700 13px/1 var(--mono); color: var(--text); min-width: 92px; text-align: right; }
.ss-calc { display: grid; grid-template-columns: max-content max-content minmax(0, 1fr); gap: 3px 12px; font: 12.5px/1.6 var(--mono); padding: 12px 14px; border-radius: 11px; background: var(--bg-2); border: 1px solid var(--border); overflow-x: auto; }
.ss-calc .k { color: var(--text); font-weight: 600; white-space: nowrap; }
.ss-calc .f { color: var(--muted); white-space: nowrap; }
.ss-calc .r { color: var(--chapter); text-align: right; }
.ss-calc .hr { grid-column: 1 / -1; height: 1px; background: var(--border); margin: 3px 0; }
@media (max-width: 600px) { .ss-calc .f { display: none; } .ss-calc { grid-template-columns: max-content minmax(0, 1fr); } }
.ss-final { display: grid; gap: 6px; }
.ss-frow { display: grid; grid-template-columns: 34px 1fr 18px 1fr 18px 1fr; align-items: center; gap: 6px; font: 12.5px/1.3 var(--mono); animation: rise .4s var(--ease) both; }
.ss-frow > span { padding: 6px 8px; border-radius: 7px; background: var(--surface-2); border: 1px solid var(--border); text-align: center; word-break: break-all; }
.ss-frow > .op { background: none; border: 0; color: var(--muted); padding: 0; }
.ss-frow > .nm { background: none; border: 0; color: var(--muted); font-weight: 700; padding: 0; }
.ss-frow > .res { color: var(--chapter); border-color: color-mix(in srgb, var(--chapter) 45%, var(--border)); }
.ss-digest { margin-top: 14px; font: 700 15px/1.6 var(--mono); color: var(--chapter); word-break: break-all; padding: 12px 14px; border-radius: 11px; background: var(--bg-2); border: 1px solid color-mix(in srgb, var(--chapter) 40%, var(--border)); }
.ss-digest .w { animation: pop .4s var(--spring) both; display: inline-block; margin-right: 6px; }
`);

const hx8 = (x) => (x >>> 0).toString(16).padStart(8, '0');
const bin32 = (x) => (x >>> 0).toString(2).padStart(32, '0').replace(/(.{8})(?=.)/g, '$1 ');
const rotr = (x, n) => (x >>> n) | (x << (32 - n));
const REG = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export default function sha256Stepper(el, opts) {
  const { body } = frame(el, { title: 'SHA-256, step by step', sub: 'The real algorithm, traced as it runs', icon: 'layers', tag: 'Deep dive' });
  let fmt = 'hex', stage = Number(opts.stage ?? 0), blockIx = 0, round = 0, selW = 16;
  let traces = [], msgLen = 0, digestHex = '';
  let timer = null, speed = 450;

  const input = h('input.input', { value: opts.input ?? 'abc', spellcheck: false, 'aria-label': 'Message' });
  const fmtSeg = seg([['hex', 'Hex'], ['bin', 'Binary']], fmt, (v) => { fmt = v; draw(); });
  const blockSel = h('div.seg');
  const top = h('div.ss-top', input, fmtSeg, blockSel);
  const stageBtns = ['Padding', 'Message schedule', '64 rounds', 'Final hash'].map((t, i) =>
    h('button.ss-stage', { type: 'button', on: { click: () => { stage = i; stopPlay(); draw(); } } }, h('b', `STEP ${i + 1}`), t));
  const pane = h('div');
  body.append(top, h('div.ss-stages', stageBtns), pane);

  const compute = () => {
    traces = [];
    const m = utf8(input.value);
    msgLen = m.length;
    digestHex = bytesToHex(sha256(m, (t) => traces.push(t)));
    blockIx = Math.min(blockIx, traces.length - 1);
    blockSel.replaceChildren(...(traces.length > 1 ? traces.map((_, i) => h(`button${i === blockIx ? '.on' : ''}`, { type: 'button', on: { click: () => { blockIx = i; round = 0; draw(); } } }, `Block ${i + 1}`)) : []));
    blockSel.hidden = traces.length < 2;
  };
  input.addEventListener('input', () => { stopPlay(); compute(); round = Math.min(round, 64); draw(); });

  const fw = (x) => (fmt === 'hex' ? hx8(x) : bin32(x));

  /* ---------- stage 1: padding ---------- */
  const drawPadding = () => {
    const T = traces[blockIx];
    const block = T.block;
    const off = blockIx * 64;
    const bitLen = msgLen * 8;
    const lenStart = traces.length * 64 - 8;
    const cls = (gi) => (gi < msgLen ? 'ss-m' : gi === msgLen ? 'ss-one' : gi >= lenStart ? 'ss-len' : 'ss-z');
    const words = [];
    for (let w = 0; w < 16; w++) {
      const parts = [];
      for (let b = 0; b < 4; b++) {
        const i = w * 4 + b, gi = off + i;
        const v = block[i];
        const txt = fmt === 'hex' ? v.toString(16).padStart(2, '0') : v.toString(2).padStart(8, '0');
        parts.push(h(`i.${cls(gi)}`, txt), fmt === 'bin' && b < 3 ? ' ' : '');
      }
      words.push(h('div.ss-word', { style: { animationDelay: `${w * 20}ms` } }, h('small', `W${w}`), h('span', parts)));
    }
    pane.replaceChildren(h('div.ss-pane',
      h('p.ss-explain', { html: `SHA-256 eats 512-bit (64-byte) blocks. Your message is <b>${msgLen} bytes = ${bitLen} bits</b>. Append a <b>1</b> bit, then zeros, then the length as a 64-bit number, so the total is a multiple of 512. ${traces.length > 1 ? `Too long for one block: it needs <b>${traces.length} blocks</b>.` : 'It fits in one block.'}` }),
      h(`div.ss-words${fmt === 'bin' ? '.bin' : ''}`, words),
      h('div.ss-legend',
        h('span', { style: { '--c': 'var(--chapter)' } }, 'your message'),
        h('span', { style: { '--c': 'var(--accent)' } }, 'the 1 bit (0x80)'),
        h('span', { style: { '--c': 'var(--muted)' } }, 'zero padding'),
        h('span', { style: { '--c': 'var(--info)' } }, `length = ${bitLen}`))));
  };

  /* ---------- stage 2: schedule ---------- */
  const drawSchedule = () => {
    const W = traces[blockIx].W;
    const cells = W.map((w, t) => h(`div.ss-w${t < 16 ? '.src' : ''}${t === selW ? '.sel' : ''}`, {
      style: { animationDelay: `${t * 8}ms` },
      on: { click: () => { selW = t; drawSchedule(); } },
    }, h('small', `W${t}`), fmt === 'hex' ? hx8(w) : hx8(w)));
    const t = selW;
    let formula;
    if (t < 16) formula = h('div.ss-formula', { html: `<b>W${t}</b> = word ${t} of the padded block = <span class="acc">${fw(W[t])}</span><br>The first 16 words are copied straight from the block.` });
    else {
      const a = W[t - 15], b = W[t - 2];
      const s0 = (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) >>> 0;
      const s1 = (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10)) >>> 0;
      [t - 16, t - 15, t - 7, t - 2].forEach((i) => cells[i].classList.add('in'));
      formula = h('div.ss-formula', { html:
        `<b>W${t}</b> = σ1(W${t - 2}) + W${t - 7} + σ0(W${t - 15}) + W${t - 16}  <span style="color:var(--muted)">(mod 2³²)</span><br>` +
        `σ0(W${t - 15}) = (x⋙7) ⊕ (x⋙18) ⊕ (x≫3) = ${fw(s0)}<br>` +
        `σ1(W${t - 2}) = (x⋙17) ⊕ (x⋙19) ⊕ (x≫10) = ${fw(s1)}<br>` +
        `<b>W${t}</b> = ${fw(s1)} + ${fw(W[t - 7])} + ${fw(s0)} + ${fw(W[t - 16])} = <span class="acc">${fw(W[t])}</span>` });
    }
    pane.replaceChildren(h('div.ss-pane',
      h('p.ss-explain', { html: 'The 16 block words are stretched into <b>64 words</b>. Each new word mixes four earlier ones with rotations (⋙), shifts (≫) and XOR (⊕). Click any word to see how it was made.' }),
      h('div.ss-sched', cells), formula));
  };

  /* ---------- stage 3: rounds ---------- */
  let regsEl, calcEl, roundLbl, slider, playB, prevShown = -1;
  const stateAt = (r) => (r === 0 ? traces[blockIx].before : traces[blockIx].rounds[r - 1].state);
  const drawRounds = () => {
    regsEl = h(`div.ss-regs${fmt === 'bin' ? '.bin' : ''}`);
    calcEl = h('div');
    roundLbl = h('div.ss-round');
    slider = h('input.range', { type: 'range', min: 0, max: 64, value: round, 'aria-label': 'Round' });
    slider.addEventListener('input', () => { stopPlay(); setRound(Number(slider.value), false); });
    playB = btn('Play', togglePlay, { cls: 'btn-primary btn-sm', icon: 'play' });
    pane.replaceChildren(h('div.ss-pane',
      h('p.ss-explain', { html: 'Eight registers <b>a-h</b> start with fixed constants. Each round mixes in one word <b>W[t]</b> and one constant <b>K[t]</b>. Only <b>a</b> and <b>e</b> get new values; the others just shift one place right.' }),
      regsEl,
      h('div.ss-shift', REG.slice(0, 7).map((r, i) => h('span', `${r} → ${REG[i + 1]}`))),
      h('div.ss-ctrl',
        btn('', () => { stopPlay(); setRound(0); }, { cls: 'btn-sm btn-ghost', icon: 'reset', title: 'Start' }),
        btn('', () => { stopPlay(); setRound(round - 1); }, { cls: 'btn-sm', icon: 'back', title: 'Previous round' }),
        playB,
        btn('', () => { stopPlay(); setRound(round + 1); }, { cls: 'btn-sm', icon: 'step', title: 'Next round' }),
        seg([['900', '½×'], ['450', '1×'], ['120', '4×']], String(speed), (v) => { speed = Number(v); if (timer) { stopPlay(); togglePlay(); } }),
        slider, roundLbl),
      calcEl));
    prevShown = -1;
    setRound(round, false);
  };
  const setRound = (r, animate = true) => {
    round = Math.max(0, Math.min(64, r));
    if (slider) slider.value = round;
    const st = stateAt(round);
    const moved = animate && !reducedMotion() && round === prevShown + 1;
    regsEl.replaceChildren(...REG.map((n, i) => h(`div.ss-reg${round > 0 && (i === 0 || i === 4) ? '.new' : moved ? '.sh' : ''}`, h('div.n', n), h('span.v', fw(st[i])))));
    prevShown = round;
    roundLbl.textContent = round === 0 ? 'start' : `round ${round}/64`;
    if (round === 0) {
      calcEl.replaceChildren(h('div.ss-formula', { html: `Initial values H0-H7: the first 32 bits of the fractional parts of the square roots of the first 8 primes (2, 3, 5 … 19). Press <b>Play</b> or <b>Next</b>.${blockIx > 0 ? '<br>For block ' + (blockIx + 1) + ', they are the hash so far from the previous block.' : ''}` }));
      return;
    }
    const R = traces[blockIx].rounds[round - 1];
    const p = stateAt(round - 1);
    const t = R.t, W = traces[blockIx].W[t];
    const row = (k, f, r) => [h('span.k', k), h('span.f', f), h('span.r', fw(r))];
    calcEl.replaceChildren(h('div.ss-calc',
      row('Σ1(e)', '(e⋙6) ⊕ (e⋙11) ⊕ (e⋙25)', R.S1),
      row('Ch(e,f,g)', '(e ∧ f) ⊕ (¬e ∧ g)  "choose"', R.ch),
      row(`K[${t}]`, 'round constant (cube roots of primes)', K256[t]),
      row(`W[${t}]`, 'word from the schedule', W),
      row('T1', 'h + Σ1 + Ch + K + W', R.T1),
      h('div.hr'),
      row('Σ0(a)', '(a⋙2) ⊕ (a⋙13) ⊕ (a⋙22)', R.S0),
      row('Maj(a,b,c)', '(a∧b) ⊕ (a∧c) ⊕ (b∧c)  "majority"', R.maj),
      row('T2', 'Σ0 + Maj', R.T2),
      h('div.hr'),
      row('new a', 'T1 + T2', R.state[0]),
      row('new e', `d + T1  (d was ${hx8(p[3])})`, R.state[4]),
    ));
  };
  const togglePlay = () => {
    if (timer) return stopPlay();
    if (round >= 64) setRound(0, false);
    playB.replaceChildren(icon('pause'), 'Pause');
    timer = setInterval(() => { if (round >= 64) return stopPlay(); setRound(round + 1); }, speed);
  };
  const stopPlay = () => {
    clearInterval(timer); timer = null;
    if (playB) playB.replaceChildren(icon('play'), 'Play');
  };

  /* ---------- stage 4: final ---------- */
  const drawFinal = () => {
    const T = traces[blockIx];
    const last = T.rounds[63].state;
    const rows = REG.map((n, i) => h('div.ss-frow', { style: { animationDelay: `${i * 70}ms` } },
      h('span.nm', `H${i}`), h('span', fw(T.before[i])), h('span.op', '+'), h('span', fw(last[i])), h('span.op', '='), h('span.res', fw(T.after[i]))));
    const isLast = blockIx === traces.length - 1;
    const words = digestHex.match(/.{8}/g);
    pane.replaceChildren(h('div.ss-pane',
      h('p.ss-explain', { html: `After round 64, each register is added to the value it started with (mod 2³²). ${isLast ? 'Glue the 8 words together: that is the hash.' : `This becomes the starting value for block ${blockIx + 2}.`}` }),
      h('div.ss-frow', { style: { color: 'var(--muted)', fontSize: '11px' } }, h('span.nm', ''), h('span.op', 'start'), h('span.op', ''), h('span.op', 'after 64 rounds'), h('span.op', ''), h('span.op', 'new H')),
      h('div.ss-final', rows),
      isLast && h('div.ss-digest', words.map((w, i) => h('span.w', { style: { animationDelay: `${600 + i * 80}ms` } }, w))),
      isLast && h('p.ss-explain', { style: { marginTop: '10px' } }, `SHA-256("${input.value.length > 40 ? input.value.slice(0, 40) + '…' : input.value}") — 32 bytes, always.`)));
  };

  const draw = () => {
    stageBtns.forEach((b, i) => b.classList.toggle('on', i === stage));
    [...blockSel.children].forEach((b, i) => b.classList.toggle('on', i === blockIx));
    [drawPadding, drawSchedule, drawRounds, drawFinal][stage]();
  };
  compute();
  draw();
  return () => stopPlay();
}
