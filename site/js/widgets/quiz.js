// Lesson quiz. The lesson holds a POOL of questions; each attempt draws a
// random set, and the lesson is completed only when every drawn question is
// answered correctly. Usage:
// <div data-widget="quiz"><script type="application/json">[
//   {"q":"…","a":["correct","wrong","wrong","wrong"],"why":"…"},     multiple choice: first answer is correct (shuffled on screen)
//   {"q":"…","input":["50000000"],"hint":"in sats","why":"…"}         typed answer: any listed form is accepted
// ]</script></div>
import { h, icon, confetti, store } from '../ui/dom.js';

export const DRAW = 5;        // questions per attempt
export const PASS_RATIO = 1;  // fraction that must be correct to complete the lesson

// lower-case, drop spaces, commas, underscores, a 0x prefix and trailing dots
export const norm = (s) => String(s).toLowerCase().replace(/[\s,_]+/g, '').replace(/^0x/, '').replace(/\.+$/, '');

const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export default function quiz(el, opts, ctx) {
  const pool = opts.json || [];
  const n = Math.min(DRAW, pool.length);
  const need = Math.ceil(n * PASS_RATIO);
  el.className = 'quiz';
  el.id = 'quiz';
  let qs, i, score, results;
  const prog = h('div.qprog');
  const body = h('div.quiz-body');
  const sub = h('span', { style: { color: 'var(--muted)', fontSize: '13px', fontWeight: 500 } });
  el.replaceChildren(h('div.quiz-head', h('div.w-icon', icon('check')), h('div', h('h3', 'Check yourself'), sub), prog), body);

  const start = () => {
    qs = shuffle(pool).slice(0, n).map((q) => {
      if (q.input) return { ...q, type: 'input' };
      const order = shuffle(q.a.map((_, k) => k));
      return { ...q, type: 'choice', opts: order.map((k) => q.a[k]), correct: order.indexOf(0) };
    });
    i = 0; score = 0; results = [];
    prog.replaceChildren(...qs.map(() => h('i')));
    sub.textContent = `${n} questions drawn from ${pool.length}. Get ${need === n ? 'all' : need} right to complete the lesson.`;
    show();
  };

  const paint = () => [...prog.children].forEach((d, j) => { d.className = results[j] === true ? 'ok' : results[j] === false ? 'no' : j === i ? 'on' : ''; });

  const show = () => {
    paint();
    if (i >= qs.length) return finish();
    const q = qs[i];
    const next = h('button.btn.btn-primary', { hidden: true, on: { click: () => { i++; show(); } } }, i === qs.length - 1 ? 'See result' : 'Next', icon('right'));
    const why = h('div');
    const reveal = (ok, rightText) => {
      results[i] = ok; if (ok) score++;
      why.replaceChildren(h('div.quiz-why', h('strong', ok ? 'Correct. ' : 'Not quite. '),
        !ok && rightText ? h('span', { html: `The answer is <b>${rightText}</b>. ` }) : null,
        h('span', { html: q.why || '' })));
      next.hidden = false; next.focus({ preventScroll: true });
      paint();
    };
    let answerUI;
    if (q.type === 'choice') {
      let answered = false;
      const buttons = q.opts.map((o, j) => h('button.quiz-opt', {
        on: {
          click: () => {
            if (answered) return;
            answered = true;
            const ok = j === q.correct;
            buttons.forEach((b, k) => { b.disabled = true; if (k === q.correct) b.classList.add('ok'); });
            if (!ok) buttons[j].classList.add('no');
            reveal(ok);
          },
        },
      }, h('span.k', String.fromCharCode(65 + j)), h('span', { html: o })));
      answerUI = h('div.quiz-opts', buttons);
    } else {
      const answers = [].concat(q.input);
      const inp = h('input.input.mono', { placeholder: q.hint || 'Type your answer', autocomplete: 'off', spellcheck: false, 'aria-label': 'Answer' });
      const check = h('button.btn', { type: 'submit' }, 'Check');
      const form = h('form.row', { on: {
        submit: (e) => {
          e.preventDefault();
          if (!inp.value.trim() || inp.disabled) return;
          const ok = answers.some((a) => norm(a) === norm(inp.value));
          inp.disabled = true; check.disabled = true;
          inp.classList.add(ok ? 'good' : 'bad');
          reveal(ok, ok ? null : answers[0]);
        },
      } }, h('div.grow', inp), check);
      answerUI = form;
      setTimeout(() => inp.focus({ preventScroll: true }), 50);
    }
    body.replaceChildren(
      h('div.quiz-q', { html: `<span style="color:var(--muted);font-weight:500">${i + 1}/${qs.length} · </span>${q.q}` }),
      answerUI, why, h('div.quiz-foot', next));
  };

  const finish = () => {
    const passed = score >= need;
    const id = ctx.lesson?.id;
    if (id) {
      const best = store.get().quiz || {};
      best[id] = Math.max(typeof best[id] === 'number' ? best[id] : 0, score);
      const pass = store.get().passed || {};
      if (passed) pass[id] = true;
      store.set({ quiz: best, passed: pass });
      if (passed) ctx.markDone(id);
    }
    if (passed) { const r = el.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + 60); }
    const missed = qs.map((q, k) => ({ q, ok: results[k] })).filter((x) => !x.ok);
    body.replaceChildren(h('div.quiz-result',
      h('div.score.pop', { style: { color: passed ? 'var(--good)' : 'var(--text)' } }, `${score}/${qs.length}`),
      h('p', passed ? 'Passed! Lesson complete.' : `Not yet: you need ${need === n ? 'every answer' : need + ' answers'} right. Read the explanations, then try a new set of questions.`),
      missed.length ? h('div', { style: { textAlign: 'left', margin: '14px 0' } }, missed.map(({ q }) =>
        h('div.quiz-why', h('div', { html: `<b>${q.q}</b>` }), h('div', { style: { marginTop: '4px' }, html: `${q.type === 'input' ? 'Answer: <b>' + [].concat(q.input)[0] + '</b>. ' : 'Answer: <b>' + q.a[0] + '</b>. '}${q.why || ''}` })))) : null,
      h('div.row', { style: { justifyContent: 'center' } },
        h('button.btn' + (passed ? '' : '.btn-primary'), { on: { click: start } }, icon('reset'), passed ? 'Practice again' : 'Try a new set'))));
  };

  // keyboard: A-D / 1-4 pick an option
  el.addEventListener('keydown', (e) => {
    if (e.target.matches('input')) return;
    const k = e.key.toUpperCase();
    const idx = 'ABCD'.indexOf(k) >= 0 ? 'ABCD'.indexOf(k) : '1234'.indexOf(k);
    const o = body.querySelectorAll('.quiz-opt');
    if (idx >= 0 && o[idx]) o[idx].click();
  });
  start();
}
