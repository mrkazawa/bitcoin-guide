// Lesson quiz. Usage:
// <div data-widget="quiz"><script type="application/json">
//   [{"q":"…","a":["right","wrong","wrong"],"why":"…"}]   (first answer is correct; shuffled on display)
// </script></div>
import { h, icon, confetti, store } from '../ui/dom.js';

export default function quiz(el, opts, ctx) {
  const qs = (opts.json || []).map((q) => {
    const order = q.a.map((_, i) => i).sort(() => Math.random() - 0.5);
    return { ...q, opts: order.map((i) => q.a[i]), correct: order.indexOf(0) };
  });
  el.className = 'quiz';
  let i = 0, score = 0;
  const results = [];
  const prog = h('div.qprog', qs.map(() => h('i')));
  const body = h('div.quiz-body');
  el.replaceChildren(h('div.quiz-head', h('div.w-icon', icon('check')), h('h3', 'Check yourself'), prog), body);

  const paint = () => [...prog.children].forEach((d, j) => { d.className = results[j] === true ? 'ok' : results[j] === false ? 'no' : j === i ? 'on' : ''; });

  const show = () => {
    paint();
    if (i >= qs.length) return finish();
    const q = qs[i];
    let answered = false;
    const next = h('button.btn.btn-primary', { hidden: true, on: { click: () => { i++; show(); } } }, i === qs.length - 1 ? 'See result' : 'Next', icon('right'));
    const why = h('div');
    const buttons = q.opts.map((o, j) => h('button.quiz-opt', {
      on: {
        click: () => {
          if (answered) return;
          answered = true;
          const ok = j === q.correct;
          results[i] = ok; if (ok) score++;
          buttons.forEach((b, k) => { b.disabled = true; if (k === q.correct) b.classList.add('ok'); });
          if (!ok) buttons[j].classList.add('no');
          if (q.why) why.replaceChildren(h('div.quiz-why', h('strong', ok ? 'Correct. ' : 'Not quite. '), q.why));
          next.hidden = false; next.focus({ preventScroll: true });
          paint();
        },
      },
    }, h('span.k', String.fromCharCode(65 + j)), h('span', { html: o })));
    body.replaceChildren(
      h('div.quiz-q', { html: `<span style="color:var(--muted);font-weight:500">${i + 1}/${qs.length} · </span>${q.q}` }),
      h('div.quiz-opts', buttons), why, h('div.quiz-foot', next));
  };

  const finish = () => {
    const perfect = score === qs.length;
    const id = ctx.lesson?.id;
    if (id) {
      const best = store.get().quiz || {};
      best[id] = Math.max(best[id] || 0, score);
      store.set({ quiz: best });
      ctx.markDone(id);
    }
    if (perfect) { const r = el.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + 60); }
    body.replaceChildren(h('div.quiz-result',
      h('div.score.pop', `${score}/${qs.length}`),
      h('p', perfect ? 'Perfect! Lesson complete.' : 'Lesson complete. Review the answers you missed, or try again.'),
      h('div.row', { style: { justifyContent: 'center' } },
        h('button.btn', { on: { click: () => { i = 0; score = 0; results.length = 0; qs.forEach((q) => { const c = q.opts[q.correct]; q.opts.sort(() => Math.random() - 0.5); q.correct = q.opts.indexOf(c); }); show(); } } }, icon('reset'), 'Try again'))));
  };
  // keyboard: A-D / 1-4 select, Enter next
  el.tabIndex = -1;
  el.addEventListener('keydown', (e) => {
    const k = e.key.toUpperCase();
    const idx = 'ABCD'.indexOf(k) >= 0 ? 'ABCD'.indexOf(k) : '1234'.indexOf(k);
    const opts = body.querySelectorAll('.quiz-opt');
    if (idx >= 0 && opts[idx]) opts[idx].click();
  });
  show();
}
