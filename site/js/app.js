// App shell: routing, sidebar, lesson loading, widgets, progress, search.
import { CHAPTERS, LESSONS, TOOLS, lessonById, lessonIndex } from './lessons.js';
import { GLOSSARY, lookup } from './glossary.js';
import { h, $, $$, icon, store, readOpts, debounce, toast, confetti } from './ui/dom.js';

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
  return !was;
};

/* ---------------- theme ---------------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const b = $('#theme-btn');
  if (b) b.replaceChildren(icon(t === 'light' ? 'moon' : 'sun'));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f7f6f2' : '#0a0c11');
}
const theme = store.get().theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
applyTheme(theme);

/* ---------------- shell ---------------- */
function shell() {
  const topbar = h('header.topbar',
    h('button.icon-btn.menu-btn', { 'aria-label': 'Menu', on: { click: () => $('.shell').classList.toggle('side-open') } }, icon('menu')),
    h('a.brand', { href: '#/' }, h('span.brand-mark', '₿'), h('span', 'Bitcoin, Byte by Byte'), h('small', '· UCO')),
    h('nav.top-links',
      h('a', { href: '#/learn/what-is-bitcoin', 'data-nav': 'learn' }, 'Learn'),
      h('a', { href: '#/tools', 'data-nav': 'tools' }, 'Tools'),
      h('a', { href: '#/glossary', 'data-nav': 'glossary' }, 'Glossary')),
    h('div.spacer'),
    h('button.search-btn', { on: { click: openPalette } }, icon('search', 16), h('span', 'Search lessons, tools, terms'), h('kbd', 'Ctrl K')),
    h('div.progress-pill', { title: 'Lessons completed' }, ring(), h('span#prog-text')),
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

function ring() {
  const t = document.createElement("div");
  t.innerHTML = `<svg viewBox="0 0 22 22" width="22" height="22">${'<circle cx="11" cy="11" r="8.5" fill="none" stroke="var(--surface-3)" stroke-width="3"/><circle id="ring-fg" cx="11" cy="11" r="8.5" fill="none" stroke="var(--good)" stroke-width="3" stroke-linecap="round" stroke-dasharray="53.4" stroke-dashoffset="53.4" transform="rotate(-90 11 11)" style="transition:stroke-dashoffset .8s var(--ease)"/>'}</svg>`;
  return t.firstChild;
}

function sidebar() {
  const closed = store.get().closedCh || [];
  const frag = document.createDocumentFragment();
  for (const ch of CHAPTERS) {
    const sec = h(`div.side-ch${closed.includes(ch.id) ? '.closed' : ''}`, { style: { '--c': ch.color }, 'data-ch': ch.id });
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
      }, h('span.side-ch-num', ch.n), ch.title, h('span.chev', icon('chev'))),
      h('div.side-list', h('ul', ch.lessons.map((l) => h('li', h('a', { href: `#/learn/${l.id}`, 'data-lesson': l.id }, h('span.dot', { 'data-dot': l.id }), l.title))))),
    );
    frag.append(sec);
  }
  frag.append(h('div.side-foot',
    h('a', { href: '#/tools' }, '🧰  All tools'),
    h('a', { href: '#/glossary' }, '📖  Glossary'),
    h('div', { style: { marginTop: '8px' } }, 'Progress is saved in this browser.')));
  return frag;
}

function renderSidebarState() {
  const p = progress.get();
  for (const d of $$('[data-dot]')) {
    d.classList.toggle('done', p[d.dataset.dot] === 'done');
    d.classList.toggle('seen', p[d.dataset.dot] === 'seen');
  }
  const done = Object.values(p).filter((v) => v === 'done').length;
  const t = $('#prog-text');
  if (t) t.textContent = `${done}/${LESSONS.length}`;
  const fg = $('#ring-fg');
  if (fg) fg.setAttribute('stroke-dashoffset', String(53.4 * (1 - done / LESSONS.length)));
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
    else await renderHome(main);
  };
  if (document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches && main.childElementCount) {
    const vt = document.startViewTransition(render);
    vt.finished.catch(() => {});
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
  document.documentElement.style.setProperty('--chapter', ch.color);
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
    h('div.crumb', h('span', `Chapter ${ch.n} · ${ch.title}`), h('span.sep', '/'), h('span.meta', `${lesson.min} min`), lesson.deep && h('span.badge.deep', 'Deep dive')),
    h('h1', lesson.title),
  ];
  if (tldr) tldr.before(...head); else article.prepend(...head);

  const banner = h('div.done-banner');
  setDoneBanner(banner, progress.get()[lesson.id] === 'done');
  article.append(banner, h('nav.pager',
    prev ? h('a.prev', { href: `#/learn/${prev.id}` }, h('small', '← Previous'), h('b', prev.title)) : h('span'),
    next ? h('a.next', { href: `#/learn/${next.id}` }, h('small', 'Next →'), h('b', next.title)) : h('a.next', { href: '#/tools' }, h('small', 'Finished! →'), h('b', 'Play with all the tools'))));

  const toc = h('aside.toc');
  main.replaceChildren(h('div.page', article, toc));
  enhance(article);
  buildToc(article, toc);
  progress.mark(lesson.id, 'seen');
  mountWidgets(article, { lesson });
  readBar(article);
}

function setDoneBanner(b, done) {
  b.classList.toggle('is-done', done);
  b.replaceChildren(
    h('span.dot', { class: done ? 'done' : '', style: { width: '22px', height: '22px', '--c': 'var(--good)' } }),
    h('span.grow', done ? 'Lesson complete: you passed the quiz.' : 'Pass the quiz (every answer right) to complete this lesson.'),
    !done && h('button.btn.btn-sm', { on: { click: () => $('.quiz, [data-widget="quiz"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) } }, icon('check'), 'Go to quiz'),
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
  document.title = 'Bitcoin, Byte by Byte · Learn how Bitcoin really works';
  const p = progress.get();
  const last = store.get().last;
  const startId = last && lessonById(last) ? last : LESSONS[0].id;
  const hasStarted = Object.keys(p).length > 0;
  const hero = h('section.hero',
    h('div.hero-glow'),
    h('div',
      h('h1', 'Learn Bitcoin', h('br'), h('span.hl', 'byte by byte.')),
      h('p.lead', 'Short lessons. Real data. Every concept comes with something you can click, change and break: hashes, keys, signatures, scripts and blocks, all running live in your browser.'),
      h('div.row',
        h('a.btn.btn-primary.btn-lg', { href: `#/learn/${startId}` }, hasStarted ? 'Continue learning' : 'Start learning', icon('right')),
        h('a.btn.btn-lg', { href: '#/tools' }, icon('tool'), 'Open the toolbox')),
      h('div.stats',
        h('div', h('b', CHAPTERS.length), 'chapters'),
        h('div', h('b', LESSONS.length), 'short lessons'),
        h('div', h('b', '30+'), 'live widgets'),
        h('div', h('b', '0'), 'trackers or servers'))),
    h('div', { 'data-widget': 'hero-chain' }),
  );
  const chapters = h('div.chapters', CHAPTERS.map((ch) => {
    const done = ch.lessons.filter((l) => p[l.id] === 'done').length;
    return h('div.ch-card', { style: { '--c': ch.color } },
      h('div.ch-n', `CHAPTER ${ch.n}`),
      h('h3', ch.title), h('p', ch.blurb),
      h('ol', ch.lessons.map((l, i) => h('li', h('a', { href: `#/learn/${l.id}` },
        h('span.dot', { class: p[l.id] || '', style: { '--c': ch.color } }), h('span.grow', l.title), l.deep && h('span.badge.deep', 'deep'))))),
      h('div.ch-bar', h('i', { style: { width: `${(done / ch.lessons.length) * 100}%` } })));
  }));
  const features = h('div.features',
    feature('zap', 'No yapping', 'Every lesson starts with one sentence that says it all. Then just the essentials, in plain words.'),
    feature('eye', 'See it happen', 'Animated, interactive widgets for every idea. Mine a block, step through SHA-256, run Script one opcode at a time.'),
    feature('shield', 'Real, verified bytes', 'Decode the genesis block and the first-ever payment, then verify Satoshi’s 2009 signature yourself. The crypto code is written from scratch and tested.'),
  );
  main.replaceChildren(h('div.home',
    hero,
    h('div.section-title', h('h2', 'The course'), h('p', 'Go in order, or jump to what you need.')), chapters,
    h('div.section-title', h('h2', 'Why this site')), features,
    h('p', { style: { textAlign: 'center', color: 'var(--muted)', fontSize: '13.5px', marginTop: '60px' } },
      'Made for students at Universitas Ciputra. Teaching code only: never paste a real private key or seed into any website, including this one.')));
  mountWidgets(main);
}
const feature = (ic, t, d) => h('div.feature', h('div.fi', icon(ic)), h('h3', t), h('p', d));

/* ---------------- tools ---------------- */
function renderTools(main) {
  document.title = 'Tools · Bitcoin, Byte by Byte';
  const groups = [...new Set(TOOLS.map((t) => t.group))];
  main.replaceChildren(h('div.page.wide', h('div.article',
    h('div.crumb', 'Toolbox'), h('h1', 'All the tools'),
    h('p.tldr', 'Every widget from the lessons, on its own page. Everything runs offline in your browser.'),
    groups.map((g) => [h('h2', g), h('div.tools-grid', TOOLS.filter((t) => t.group === g).map((t) =>
      h('a.tool-card', { href: `#/tool/${t.id}` }, h('div.tg', t.group), h('h3', t.title), h('p', t.desc))))]))));
}
async function renderTool(main, t) {
  document.title = `${t.title} · Tools`;
  const el = h('div', { 'data-widget': t.widget, 'data-full': '1' });
  main.replaceChildren(h('div.page.wide', h('div.article',
    h('div.crumb', h('a', { href: '#/tools' }, 'Toolbox'), h('span.sep', '/'), h('span.meta', t.group)),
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
  main.replaceChildren(h('div.page.wide', h('div.article', { style: { maxWidth: '820px' } }, h('div.crumb', 'Reference'), h('h1', 'Glossary'), input, list)));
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
export { confetti };
