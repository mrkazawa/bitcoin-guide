// Review page (#/review): asks the missed quiz questions that are due today.
import { h, icon } from './ui/dom.js';
import { prepare, askQuestion, optionKeys, answerText } from './widgets/quiz.js';
import { dueKeys, grade, drop, queued, nextDue, qid } from './review-store.js';

const when = (t) => {
  const days = Math.ceil((t - Date.now()) / 864e5);
  return days <= 0 ? 'now' : days === 1 ? 'tomorrow' : `in ${days} days`;
};
const poolFrom = (html) => {
  const m = html.match(/data-widget="quiz"><script type="application\/json">([\s\S]*?)<\/script>/);
  try { return m ? JSON.parse(m[1]) : []; } catch { return []; }
};

export async function renderReview(main, { fetchLesson, lessonById, onChange }) {
  document.title = 'Review · Bitcoin, Byte by Byte';
  const page = h('article.article.review');
  main.replaceChildren(h('div.page', page));
  const head = (sub) => [h('h1', 'Review'), h('p.tldr', sub)];

  // load the due questions from their lessons
  const items = [];
  for (const key of dueKeys()) {
    const [lid] = key.split(':');
    const lesson = lessonById(lid);
    if (!lesson) { drop(key); continue; }
    let pool = [];
    try { pool = poolFrom(await fetchLesson(lid)); } catch { continue; } // offline: keep it for later
    const q = pool.find((x) => qid(lid, x) === key);
    if (!q) { drop(key); continue; } // question was edited away
    items.push({ key, lesson, q: prepare(q) });
  }
  for (let i = items.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [items[i], items[j]] = [items[j], items[i]]; }

  if (!items.length) {
    const n = queued();
    page.replaceChildren(...head(n
      ? `Nothing due now. ${n} question${n === 1 ? '' : 's'} waiting; the next comes back ${when(nextDue())}.`
      : 'Nothing to review. Questions you miss in a lesson quiz come back here a day later, then after 3, 7 and 21 days until you know them.'),
    h('p', h('a.btn', { href: '#/' }, 'Back to the lessons')));
    return;
  }

  const prog = h('div.qprog', items.map(() => h('i')));
  const body = h('div.quiz-body');
  const box = h('div.quiz', h('div.quiz-head', h('div', h('h3', `${items.length} question${items.length === 1 ? '' : 's'} due`), h('span.quiz-sub', 'Missed earlier. Get one right and it comes back later; miss it and it comes back tomorrow.')), prog), body);
  optionKeys(box);
  page.replaceChildren(...head('Short retrieval practice: answering from memory, spaced over days, is what makes it stick.'), box);

  const results = [];
  const paint = (i) => [...prog.children].forEach((d, j) => { d.className = results[j] === true ? 'ok' : results[j] === false ? 'no' : j === i ? 'on' : ''; });
  const show = (i) => {
    paint(i);
    if (i >= items.length) return finish();
    const it = items[i];
    body.replaceChildren(
      h('div.review-from', 'From ', h('a', { href: `#/learn/${it.lesson.id}` }, `${it.lesson.chapter.n}. ${it.lesson.title}`)),
      askQuestion(it.q, {
        label: `${i + 1}/${items.length} · `,
        nextLabel: i === items.length - 1 ? 'See result' : 'Next',
        onResult: (ok) => { results[i] = ok; it.after = grade(it.key, ok); paint(i); onChange(); },
        onNext: () => show(i + 1),
      }));
  };
  const finish = () => {
    const right = results.filter(Boolean).length;
    const rows = items.map((it, k) => h('li',
      h(`span.rv-mark.${results[k] ? 'good' : 'bad'}`, { title: results[k] ? 'Right' : 'Missed' }, icon(results[k] ? 'check' : 'x')),
      h('span.grow', { html: it.q.q }),
      h('span.review-next', !results[k] ? 'tomorrow' : it.after ? when(it.after.due) : 'mastered')));
    body.replaceChildren(h('div.quiz-result',
      h('div.score.pop', `${right}/${items.length}`),
      h('p', right === items.length ? 'All right. Each one now waits longer before it comes back.' : 'The ones you missed come back tomorrow, with the answer fresh in mind.'),
      h('ul.review-list', rows),
      results.some((r) => !r) ? h('div', { style: { textAlign: 'left', margin: '14px 0' } }, items.filter((_, k) => !results[k]).map((it) =>
        h('div.quiz-why', h('div', { html: `<b>${it.q.q}</b>` }), h('div', { style: { marginTop: '4px' }, html: `Answer: <b>${answerText(it.q)}</b>. ${it.q.why || ''}` })))) : null,
      h('div.row', { style: { justifyContent: 'center' } }, h('a.btn.btn-primary', { href: '#/' }, 'Back to the lessons'))));
  };
  show(0);
}

