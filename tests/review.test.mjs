// Spaced-review schedule (site/js/review-store.js) with a fake localStorage.
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
const R = await import('../site/js/review-store.js');

const DAY = 864e5, t0 = Date.UTC(2026, 0, 1);
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL ' + msg); } };
const q = { q: 'What does a node check first?' };
const key = R.qid('mining', q);

ok(R.qid('mining', q) === key && R.qid('mining', { q: 'other' }) !== key, 'qid is stable and distinct');
R.addMissed('mining', q, t0);
ok(R.dueCount(t0) === 0, 'not due right after missing');
ok(R.dueCount(t0 + DAY) === 1, 'due one day later');
// correct answers walk the boxes 3, 7, 21 days, then mastered
let now = t0 + DAY;
for (const days of [3, 7, 21]) {
  const e = R.grade(key, true, now);
  ok(e && e.due === now + days * DAY, `correct -> next review in ${days} days`);
  ok(R.dueCount(now + days * DAY - 1) === 0 && R.dueCount(now + days * DAY) === 1, `not due before ${days} days`);
  now += days * DAY;
}
ok(R.grade(key, true, now) === null && R.queued() === 0, 'mastered after the last box');
// a miss resets to one day
R.addMissed('mining', q, t0);
R.grade(key, true, t0 + DAY);
const e = R.grade(key, false, t0 + 5 * DAY);
ok(e.box === 0 && e.due === t0 + 6 * DAY, 'wrong answer resets to 1 day');
ok(R.nextDue() === t0 + 6 * DAY, 'nextDue reports the earliest');
R.drop(key);
ok(R.queued() === 0 && R.nextDue() === Infinity, 'drop removes it');

console.log(`review: ${fails ? fails + ' failed' : 'schedule ok'}`);
if (fails) process.exit(1);
