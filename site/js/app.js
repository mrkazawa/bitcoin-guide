// App shell: routing, sidebar, lesson loading, widgets, progress, search.
import { CHAPTERS, LESSONS, TOOLS, lessonById, lessonIndex } from './lessons.js';
import { GLOSSARY, lookup } from './glossary.js';
import { h, $, $$, icon, store, readOpts, copyText } from './ui/dom.js';
import { dueCount } from './review-store.js';

const app = $('#app');
let cleanups = [];
let currentLesson = null;

/* ---------------- progress ---------------- */
const progress = {
  get: () => store.get().progress || {},
  mark(id, state) {
    const p = progress.get();
    if (p[id] === 'done' && state !== 'done') return;
    p[id] = state;
    store.set({ progress: p, last: id });
    renderSidebarState();
  },
  doneCount: () => Object.values(progress.get()).filter((v) => v === 'done').length,
};
// Completion now requires a passed quiz. Older versions had a manual
// "Mark complete" button: demote those lessons to "seen" (runs once).
(() => {
  const st = store.get();
  if (st.migr >= 2) return;
  const p = st.progress || {}, passed = st.passed || {};
  for (const id of Object.keys(p)) if (p[id] === 'done' && !passed[id]) p[id] = 'seen';
  store.set({ progress: p, migr: 2 });
})();
export const markDone = (id) => {
  const was = progress.get()[id] === 'done';
  progress.mark(id, 'done');
  const b = $('.done-banner');
  if (b) setDoneBanner(b, true);
  const ch = lessonById(id)?.chapter;
  if (!was && ch && ch.lessons.every((l) => progress.get()[l.id] === 'done')) {
    const cd = store.get().chDone || {};
    cd[ch.id] = cd[ch.id] || Date.now();
    store.set({ chDone: cd });
    const m = milestone(ch);
    ($('#quiz') || b)?.after(m);
    m.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  return !was;
};
const fmtDay = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function milestone(ch) {
  const p = progress.get();
  const all = LESSONS.every((l) => p[l.id] === 'done');
  const nextCh = CHAPTERS[CHAPTERS.indexOf(ch) + 1];
  const text = all
    ? `I finished all ${LESSONS.length} lessons of Bitcoin, Byte by Byte: ${location.origin}${location.pathname}`
    : `I finished chapter ${ch.n}, ${ch.title}, of Bitcoin, Byte by Byte: ${location.origin}${location.pathname}`;
  return h('section.milestone', { 'aria-live': 'polite' },
    h('div.milestone-k', all ? 'Course complete' : `Chapter ${ch.n} complete`),
    h('h3', all ? `You passed all ${LESSONS.length} quizzes` : ch.title),
    h('p', `${ch.lessons.length} of ${ch.lessons.length} quizzes passed · ${fmtDay(store.get().chDone?.[ch.id] || Date.now())}`),
    h('ul.milestone-list', ch.lessons.map((l) => h('li', h('span.dot.done', { 'aria-hidden': 'true' }), l.title))),
    h('p.milestone-note', 'Anything you missed along the way comes back on the Review page, spaced over the next weeks.'),
    h('div.row',
      nextCh && !all ? h('a.btn.btn-primary', { href: `#/learn/${nextCh.lessons[0].id}` }, `Start chapter ${nextCh.n}: ${nextCh.title}`) : h('a.btn.btn-primary', { href: '#/review' }, 'Go to review'),
      h('button.btn', { on: { click: () => copyText(text) } }, 'Copy as text')));
}

/* ---------------- theme ---------------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const b = $('#theme-btn');
  if (b) b.replaceChildren(icon(t === 'light' ? 'moon' : 'sun'));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#fbfcfd' : '#141618');
}
const theme = store.get().theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
applyTheme(theme);

/* ---------------- shell ---------------- */
function shell() {
  const topbar = h('header.topbar',
    h('button.icon-btn.menu-btn', { 'aria-label': 'Menu', on: { click: () => $('.shell').classList.toggle('side-open') } }, icon('menu')),
    h('a.brand', { href: '#/' }, h('span.brand-mark', '₿'), h('span', 'Bitcoin, Byte by Byte')),
    h('nav.top-links',
      h('a', { href: '#/learn/what-is-bitcoin', 'data-nav': 'learn' }, 'Learn'),
      h('a', { href: '#/review', 'data-nav': 'review' }, 'Review', h('span.count.review-count', { hidden: true })),
      h('a', { href: '#/tools', 'data-nav': 'tools' }, 'Tools'),
      h('a', { href: '#/glossary', 'data-nav': 'glossary' }, 'Glossary')),
    h('div.spacer'),
    h('button.search-btn', { on: { click: openPalette } }, icon('search', 16), h('span', 'Search lessons, tools, terms'), h('kbd', 'Ctrl K')),
    h('div.progress-pill', { title: 'Lessons passed' }, h('span#prog-text')),
    h('button.icon-btn#theme-btn', {
      'aria-label': 'Toggle theme',
      on: { click: () => { const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; store.set({ theme: t }); applyTheme(t); } },
    }, icon(theme === 'light' ? 'moon' : 'sun')),
  );
  const side = h('aside.sidebar', { 'aria-label': 'Lessons' }, sidebar());
  const shellEl = h('div.shell', side, h('div.scrim', { on: { click: () => shellEl.classList.remove('side-open') } }), h('main.main#main'));
  app.replaceChildren(topbar, h('div.read-bar'), shellEl);
  renderSidebarState();
}

function sidebar() {
  const closed = store.get().closedCh || [];
  const frag = document.createDocumentFragment();
  for (const ch of CHAPTERS) {
    const sec = h(`div.side-ch${closed.includes(ch.id) ? '.closed' : ''}`, { 'data-ch': ch.id });
    sec.append(
      h('button.side-ch-head', {
        on: {
          click: () => {
            sec.classList.toggle('closed');
            const c = new Set(store.get().closedCh || []);
            sec.classList.contains('closed') ? c.add(ch.id) : c.delete(ch.id);
            store.set({ closedCh: [...c] });
          },
        },
      }, h('span.side-ch-num', ch.n), ch.title, h('span.side-ch-count', { 'data-count': ch.id, title: 'Quizzes passed' }), h('span.chev', icon('chev'))),
      h('div.side-list', h('ul', ch.lessons.map((l) => h('li', h('a', { href: `#/learn/${l.id}`, 'data-lesson': l.id }, statusDot('', { 'data-dot': l.id }), l.title))))),
    );
    frag.append(sec);
  }
  frag.append(h('div.side-foot',
    statusLegend(),
    h('a', { href: '#/review' }, 'Review missed questions', h('span.count.review-count', { hidden: true })),
    h('a', { href: '#/tools' }, 'All tools'),
    h('a', { href: '#/glossary' }, 'Glossary'),
    h('div', { style: { marginTop: '8px' } }, 'Progress is saved in this browser.')));
  return frag;
}

// two states only: completed (quiz passed) or not
const STATUS = { done: 'Completed (quiz passed)', '': 'Not completed' };
const statusDot = (st = '', attrs = {}) => { st = st === 'done' ? 'done' : ''; return h('span.dot', { class: st, role: 'img', 'aria-label': STATUS[st], title: STATUS[st], ...attrs }); };
const statusLegend = () => h('div.status-legend', ['', 'done'].map((st) => h('span', h('span.dot', { class: st, 'aria-hidden': 'true' }), st ? 'Completed' : 'Not completed')));

function renderSidebarState() {
  const p = progress.get();
  for (const d of $$('[data-dot]')) {
    d.classList.toggle('done', p[d.dataset.dot] === 'done');
    const st = p[d.dataset.dot] === 'done' ? 'done' : '';
    d.setAttribute('aria-label', STATUS[st]); d.title = STATUS[st];
  }
  const due = dueCount();
  for (const c of $$('.review-count')) { c.textContent = due; c.hidden = !due; c.title = `${due} due`; }
  for (const c of $$('[data-count]')) {
    const ch = CHAPTERS.find((x) => x.id === c.dataset.count);
    c.textContent = `${ch.lessons.filter((l) => p[l.id] === 'done').length}/${ch.lessons.length}`;
  }
  const done = Object.values(p).filter((v) => v === 'done').length;
  const t = $('#prog-text');
  if (t) t.textContent = `${done} of ${LESSONS.length} passed`;
}

function setActive(route) {
  for (const a of $$('[data-lesson]')) a.classList.toggle('active', a.dataset.lesson === currentLesson?.id);
  for (const a of $$('[data-nav]')) a.classList.toggle('active', a.dataset.nav === route);
  const act = $('[data-lesson].active');
  if (act) {
    act.closest('.side-ch')?.classList.remove('closed');
    const sb = $('.sidebar'), r = act.getBoundingClientRect();
    if (r.top < 80 || r.bottom > innerHeight - 40) act.scrollIntoView({ block: 'center' });
    void sb;
  }
}

/* ---------------- router ---------------- */
async function route() {
  for (const c of cleanups) try { c?.(); } catch (e) { console.error(e); }
  cleanups = [];
  const hash = location.hash.replace(/^#\/?/, '');
  const [kind, id] = hash.split('/');
  $('.shell')?.classList.remove('side-open');
  const main = $('#main');
  currentLesson = null;
  document.documentElement.style.setProperty('--chapter', 'var(--accent)');
  $('.shell').classList.toggle('no-side', kind === '' || kind === undefined);

  const render = async () => {
    if (kind === 'learn' && lessonById(id)) await renderLesson(main, lessonById(id));
    else if (kind === 'tools') renderTools(main);
    else if (kind === 'tool' && TOOLS.find((t) => t.id === id)) await renderTool(main, TOOLS.find((t) => t.id === id));
    else if (kind === 'glossary') renderGlossary(main, id);
    else if (kind === 'review') await (await import('./review.js')).renderReview(main, { fetchLesson, lessonById, onChange: renderSidebarState });
    else await renderHome(main);
  };
  if (document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches && main.childElementCount) {
    const vt = document.startViewTransition(render);
    vt.ready.catch(() => {}); vt.finished.catch(() => {});
    await vt.updateCallbackDone.catch(() => {});
  } else await render();
  setActive(kind === 'learn' ? 'learn' : kind);
  if (!location.hash.includes('#', 1)) window.scrollTo({ top: 0, behavior: 'instant' });
}

/* ---------------- lesson ---------------- */
const lessonCache = new Map();
async function fetchLesson(id) {
  if (lessonCache.has(id)) return lessonCache.get(id);
  const res = await fetch(`lessons/${id}.html`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Lesson file not found (${res.status})`);
  const t = await res.text();
  lessonCache.set(id, t);
  return t;
}

async function renderLesson(main, lesson) {
  currentLesson = lesson;
  const ch = lesson.chapter;
    document.title = `${lesson.title} · Bitcoin, Byte by Byte`;
  const idx = lessonIndex(lesson.id);
  const prev = LESSONS[idx - 1], next = LESSONS[idx + 1];

  let html;
  try { html = await fetchLesson(lesson.id); }
  catch (e) { html = `<p class="tldr">This lesson is coming soon.</p><p class="w-error">${e.message}</p>`; }

  const article = h('article.article.enter');
  article.innerHTML = html;
  const tldr = article.querySelector('.tldr');
  const head = [
    h('div.crumb', h('span', `${ch.n}. ${ch.title}`), h('span.sep', '·'), h('span.meta', `${lesson.min} min read`), lesson.deep && h('span.badge', 'Deep dive')),
    h('h1', lesson.title),
  ];
  if (tldr) tldr.before(...head); else article.prepend(...head);

  const banner = h('div.done-banner');
  setDoneBanner(banner, progress.get()[lesson.id] === 'done');
  article.append(banner, h('nav.pager',
    prev ? h('a.prev', { href: `#/learn/${prev.id}` }, h('small', '← Previous'), h('b', prev.title)) : h('span'),
    next ? h('a.next', { href: `#/learn/${next.id}` }, h('small', 'Next →'), h('b', next.title)) : h('a.next', { href: '#/tools' }, h('small', 'Last lesson. Next →'), h('b', 'All tools'))));

  const toc = h('aside.toc');
  main.replaceChildren(h('div.page', article, toc));
  enhance(article);
  buildToc(article, toc);
  progress.mark(lesson.id, 'seen');
  mountWidgets(article, { lesson });
  readBar(article);
  if (next) (window.requestIdleCallback || setTimeout)(() => prefetch(next.id));
}

/* ---------------- prefetch: make the next click instant ---------------- */
const prefetched = new Set();
function prefetch(id) {
  if (!lessonById(id) || prefetched.has(id)) return;
  prefetched.add(id);
  fetchLesson(id).then((html) => {
    for (const [, n] of html.matchAll(/data-widget="([a-z0-9-]+)"/g))
      document.head.append(h('link', { rel: 'modulepreload', href: `js/widgets/${n}.js` }));
  }).catch(() => prefetched.delete(id));
}
const onIntent = (e) => {
  const a = e.target.closest?.('a[href^="#/learn/"]');
  if (a) prefetch(a.getAttribute('href').split('/')[2].split('#')[0]);
};
document.addEventListener('pointerover', onIntent, { passive: true });
document.addEventListener('touchstart', onIntent, { passive: true });

function setDoneBanner(b, done) {
  b.classList.toggle('is-done', done);
  b.replaceChildren(
    statusDot(done ? 'done' : ''),
    h('span.grow', done ? 'Lesson complete: you passed the quiz.' : 'Pass the quiz (every answer right) to complete this lesson.'),
    ...(done ? [] : [h('button.btn.btn-sm', { on: { click: () => $('.quiz-start')?.click() } }, 'Take the quiz')]),
  );
}

function enhance(root) {
  // glossary terms
  for (const t of $$('g-t', root)) {
    const k = t.getAttribute('k') || t.textContent;
    if (!lookup(k)) console.warn('Missing glossary term:', k);
    t.tabIndex = 0;
  }
  // heading anchors
  for (const h2 of $$('h2', root)) {
    if (!h2.id) h2.id = h2.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    h2.prepend(h('a.anchor', { href: `#${location.hash.slice(1).split('#')[0]}#${h2.id}`, 'aria-hidden': 'true', on: { click: (e) => { e.preventDefault(); h2.scrollIntoView({ behavior: 'smooth' }); } } }, '#'));
  }
  // figures never shrink below their drawn size (labels stay >= 14px); on phones they scroll sideways
  for (const svg of $$('.fig svg', root)) { const w = svg.viewBox?.baseVal?.width; if (w) svg.style.minWidth = w + 'px'; }
  // internal lesson links: <a data-l="id">
  for (const a of $$('a[data-l]', root)) {
    a.href = `#/learn/${a.dataset.l}`;
    if (!a.textContent.trim()) a.textContent = lessonById(a.dataset.l)?.title || a.dataset.l;
  }
}

function buildToc(article, toc) {
  const hs = $$('h2', article);
  if (hs.length < 2) return;
  toc.append(h('h4', 'On this page'));
  const links = hs.map((x) => {
    const a = h('a', { href: '#', on: { click: (e) => { e.preventDefault(); x.scrollIntoView({ behavior: 'smooth' }); } } }, x.textContent.replace(/^#/, ''));
    toc.append(a);
    return a;
  });
  const io = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) {
      const i = hs.indexOf(e.target);
      links.forEach((l, j) => l.classList.toggle('on', j === i));
    }
  }, { rootMargin: '-15% 0px -75% 0px' });
  hs.forEach((x) => io.observe(x));
  cleanups.push(() => io.disconnect());
}

function readBar(article) {
  const bar = $('.read-bar');
  const on = () => {
    const r = article.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight + 100)));
    bar.style.transform = `scaleX(${p})`;
  };
  addEventListener('scroll', on, { passive: true });
  on();
  cleanups.push(() => { removeEventListener('scroll', on); bar.style.transform = 'scaleX(0)'; });
}

/* ---------------- widgets ---------------- */
export function mountWidgets(root, ctx = {}) {
  for (const el of $$('[data-widget]', root)) {
    const name = el.dataset.widget;
    const opts = readOpts(el);
    el.classList.add('w-loading');
    if (!el.childElementCount || el.querySelector(':scope > script')) el.append(h('div.loading', { style: { minHeight: '120px' } }, h('div.spinner')));
    import(`./widgets/${name}.js`)
      .then((m) => {
        el.classList.remove('w-loading');
        const r = m.default(el, opts, { ...ctx, markDone });
        if (typeof r === 'function') cleanups.push(r);
      })
      .catch((e) => {
        console.error(name, e);
        el.classList.add('w');
        el.replaceChildren(h('div.w-body', h('div.w-error', `Could not load widget "${name}": ${e.message}`)));
      });
  }
}

/* ---------------- glossary popover ---------------- */
let pop;
function showPop(t) {
  const k = t.getAttribute('k') || t.textContent;
  const g = lookup(k);
  if (!g) return;
  if (!pop) { pop = h('div.gpop', { role: 'tooltip' }); document.body.append(pop); }
  pop.replaceChildren(h('b', g.t), g.d);
  const r = t.getBoundingClientRect();
  pop.classList.add('show');
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = Math.min(innerWidth - pw - 12, Math.max(12, r.left + r.width / 2 - pw / 2));
  let y = r.top - ph - 10;
  if (y < 70) y = r.bottom + 10;
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
const hidePop = () => pop?.classList.remove('show');
document.addEventListener('mouseover', (e) => { const t = e.target.closest?.('g-t'); if (t) showPop(t); });
document.addEventListener('mouseout', (e) => { if (e.target.closest?.('g-t')) hidePop(); });
document.addEventListener('focusin', (e) => { if (e.target.matches?.('g-t')) showPop(e.target); });
document.addEventListener('focusout', (e) => { if (e.target.matches?.('g-t')) hidePop(); });
document.addEventListener('click', (e) => {
  const t = e.target.closest?.('g-t');
  if (t && matchMedia('(hover: none)').matches) showPop(t);
});
addEventListener('scroll', hidePop, { passive: true });

/* ---------------- home ---------------- */
async function renderHome(main) {
  document.title = 'Bitcoin, Byte by Byte: how Bitcoin works, down to the bytes';
  const p = progress.get();
  const last = store.get().last;
  const resume = last && lessonById(last);
  const start = resume || LESSONS[0];
  const done = progress.doneCount();

  const head = h('header.home-head',
    h('h1', 'Bitcoin, Byte by Byte'),
    h('p.lead', `How Bitcoin works, from the shared ledger down to the bytes. ${LESSONS.length} short lessons; each one has something to click, change and break.`),
    h('div.row',
      h('a.btn.btn-primary.btn-lg', { href: `#/learn/${start.id}` }, resume ? `Continue: ${resume.title}` : 'Start lesson 1'),
      done ? h('span.resume', `${done} of ${LESSONS.length} lessons passed`) : h('a', { href: '#/tools' }, 'or open the tools')),
    dueCount() ? h('a.review-due', { href: '#/review' }, h('span.count', dueCount()), `review question${dueCount() === 1 ? '' : 's'} waiting from earlier quizzes`, h('span.go', 'Review now →')) : null);

  // A real instrument on the front page: SHA-256 of whatever you type.
  const FIRST = 'Hello, Bitcoin', FIRST_HASH = 'd8125d715a1f87012093af8dfd389e1d96d9c68ab58bf024a7a8d9e73056724b';
  const input = h('input.input.mono', { value: FIRST, 'aria-label': 'Text to hash', spellcheck: 'false', autocomplete: 'off' });
  const outEl = h('div.out', { 'aria-live': 'polite' }, FIRST_HASH);
  let lib;
  input.addEventListener('input', async () => {
    lib ||= await Promise.all([import('./lib/hash.js'), import('./lib/bytes.js')]);
    const hex = lib[1].bytesToHex(lib[0].sha256(lib[1].utf8(input.value)));
    outEl.innerHTML = [...hex].map((c, i) => (c === FIRST_HASH[i] ? c : `<span class="hdiff">${c}</span>`)).join('');
  });
  const tryIt = h('section.try',
    h('div', h('h2', 'Try it: a digital fingerprint'),
      h('p', 'Edit the text. Its SHA-256 hash changes completely, even for one letter. Green marks every digit that differs from the original. Bitcoin uses this to seal every block.'),
      h('p', h('a', { href: '#/learn/hashing' }, 'Lesson 2.2: Hash functions'))),
    h('div', h('label.label', { for: 'try-in' }, 'Text'), Object.assign(input, { id: 'try-in' }), h('div.label', { style: { marginTop: '10px' } }, 'SHA-256'), outEl));

  const toc = h('section.toc-home', h('h2', 'Contents'), statusLegend(), h('div.toc-chs', CHAPTERS.map((ch) =>
    h('div.toc-ch',
      h('h3', h('span.n', ch.n), ch.title, store.get().chDone?.[ch.id] && h('span.ch-done', { title: 'Every quiz in this chapter passed' }, h('span.dot.done', { 'aria-hidden': 'true' }), `Complete · ${fmtDay(store.get().chDone[ch.id])}`)), h('p', ch.blurb),
      h('ol', ch.lessons.map((l, i) => h('li', h('a', { href: `#/learn/${l.id}` },
        h('span.ln', `${ch.n}.${i + 1}`), h('span.t', l.title), l.deep && h('span.badge', 'deep dive'),
        h('span.m', `${l.min} min`), statusDot(p[l.id])))))))));

  main.replaceChildren(h('div.home', head, tryIt, toc,
    h('footer.home-foot',
      h('div', 'Everything runs in your browser: no account, no tracking. Pages you have opened also work offline.'),
      h('div', 'Run it on your own machine: ', h('code', 'docker run -p 8080:80 yoktian/bitcoin-guide')),
      h('div', 'Teaching code only. Never paste a real private key or seed phrase into any website, including this one.'),
      h('div', 'Made for students at Universitas Ciputra · ', h('a', { href: 'https://github.com/mrkazawa/bitcoin-guide' }, 'Source on GitHub')))));
}

/* ---------------- tools ---------------- */
function renderTools(main) {
  document.title = 'Tools · Bitcoin, Byte by Byte';
  const groups = [...new Set(TOOLS.map((t) => t.group))];
  main.replaceChildren(h('div.page.wide', h('div.article',
    h('h1', 'Tools'),
    h('p.tldr', 'Every widget from the lessons, on its own page.'),
    groups.map((g) => [h('h2', g), h('ul.tools-list', TOOLS.filter((t) => t.group === g).map((t) =>
      h('li', h('a', { href: `#/tool/${t.id}` }, h('b', t.title), h('span', t.desc)))))]))));
}
async function renderTool(main, t) {
  document.title = `${t.title} · Tools`;
  const el = h('div', { 'data-widget': t.widget, 'data-full': '1' });
  main.replaceChildren(h('div.page.wide', h('div.article',
    h('div.crumb', h('a', { href: '#/tools' }, 'Tools'), h('span.sep', '·'), h('span.meta', t.group)),
    h('h1', t.title), h('p', { style: { color: 'var(--muted)', marginTop: '-8px' } }, t.desc), el)));
  mountWidgets(main);
}

/* ---------------- glossary ---------------- */
function renderGlossary(main, anchor) {
  document.title = 'Glossary · Bitcoin, Byte by Byte';
  const entries = Object.entries(GLOSSARY).filter(([k, v], i, arr) => arr.findIndex(([, w]) => w.t === v.t) === i)
    .sort((a, b) => a[1].t.localeCompare(b[1].t));
  const input = h('input.input', { placeholder: `Filter ${entries.length} terms…`, autofocus: true });
  const list = h('div.gloss-list');
  const draw = () => {
    const q = input.value.toLowerCase();
    list.replaceChildren(...entries.filter(([k, v]) => !q || v.t.toLowerCase().includes(q) || v.d.toLowerCase().includes(q)).map(([k, v]) =>
      h('div.gloss-item', { id: 'g-' + k.replace(/\W+/g, '-') }, h('b', v.t), h('p', v.d, ' ', v.l && h('a', { href: `#/learn/${v.l}` }, `→ ${lessonById(v.l)?.title || ''}`)))));
  };
  input.addEventListener('input', draw);
  draw();
  main.replaceChildren(h('div.page.wide', h('div.article', { style: { maxWidth: '820px' } }, h('h1', 'Glossary'), input, list)));
}

/* ---------------- command palette ---------------- */
function openPalette() {
  if ($('.palette-wrap')) return;
  const items = [
    ...LESSONS.map((l) => ({ type: 'Lesson', name: l.title, desc: `${l.chapter.n}. ${l.chapter.title}`, href: `#/learn/${l.id}`, s: `${l.title} ${l.summary}` })),
    ...TOOLS.map((t) => ({ type: 'Tool', name: t.title, desc: t.desc, href: `#/tool/${t.id}`, s: `${t.title} ${t.desc}` })),
    ...Object.entries(GLOSSARY).map(([k, g]) => ({ type: 'Term', name: g.t, desc: g.d, href: g.l ? `#/learn/${g.l}` : '#/glossary', s: `${g.t} ${k}` })),
  ];
  let sel = 0, shown = [];
  const input = h('input', { placeholder: 'Search lessons, tools and terms…', 'aria-label': 'Search' });
  const list = h('ul');
  const wrap = h('div.palette-wrap', { on: { click: (e) => { if (e.target === wrap) close(); } } }, h('div.palette', input, list));
  const close = () => wrap.remove();
  const go = (it) => { if (it) { location.hash = it.href; close(); } };
  const draw = () => {
    const q = input.value.toLowerCase().trim();
    const words = q.split(/\s+/).filter(Boolean);
    shown = (q ? items.filter((it) => words.every((w) => it.s.toLowerCase().includes(w)))
      .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q))) : items.filter((i) => i.type !== 'Term')).slice(0, 40);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.replaceChildren(...(shown.length ? shown.map((it, i) => h(`li${i === sel ? '.on' : ''}`, { on: { click: () => go(it), mousemove: () => { if (sel !== i) { sel = i; draw(); } } } },
      h('span.pt', it.type), h('span.pn', it.name), h('span.pd', it.desc))) : [h('div.empty', 'Nothing found')]));
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') go(shown[sel]);
    else if (e.key === 'Escape') close();
  });
  document.body.append(wrap);
  draw();
  input.focus();
}

/* ---------------- keyboard ---------------- */
addEventListener('keydown', (e) => {
  const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); openPalette(); }
  if (currentLesson && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    const i = lessonIndex(currentLesson.id) + (e.key === 'ArrowRight' ? 1 : -1);
    if (LESSONS[i]) location.hash = `#/learn/${LESSONS[i].id}`;
  }
});

/* ---------------- boot ---------------- */
shell();
addEventListener('hashchange', (e) => {
  // in-page anchors look like #/learn/x#section: don't re-render
  const [a] = location.hash.split('#').slice(1);
  const [b] = new URL(e.oldURL).hash.split('#').slice(1);
  if (a === b && location.hash.split('#').length > 2) return;
  route();
});
route();

// Offline + instant repeat visits. Not on localhost, so local edits show at once.
// A new deploy takes over → reload once so nobody keeps seeing the old version.
// Never mid-quiz: wait until the quiz window is closed and the reader moves on.
if ('serviceWorker' in navigator && !/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  const hadSW = !!navigator.serviceWorker.controller;
  let reloading = false;
  const reload = () => { if (!reloading) { reloading = true; location.reload(); } };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSW) return;
    if (!document.querySelector('.quiz-modal[open]')) reload();
    else addEventListener('hashchange', reload, { once: true });
  });
}
