// Spaced review of missed quiz questions (Leitner boxes).
// A missed question comes back after 1 day; each correct review moves it to the
// next box (3, 7, 21 days); after the last box it is mastered and leaves the queue.
// A wrong review sends it back to 1 day. Stored in localStorage under `review`.
import { store } from './ui/dom.js';

export const INTERVALS = [1, 3, 7, 21]; // days
const DAY = 864e5;

// stable id for a question: lesson + hash of its text (survives pool reordering)
export const qid = (lessonId, q) => {
  let x = 5381;
  for (const c of q.q) x = ((x << 5) + x + c.charCodeAt(0)) | 0;
  return `${lessonId}:${(x >>> 0).toString(36)}`;
};

const get = () => store.get().review || {};
const put = (r) => store.set({ review: r });

export function addMissed(lessonId, q, now = Date.now()) {
  const r = get();
  r[qid(lessonId, q)] = { box: 0, due: now + INTERVALS[0] * DAY };
  put(r);
}

// returns the new entry, or null when the question is mastered
export function grade(key, ok, now = Date.now()) {
  const r = get();
  const e = r[key] || { box: 0 };
  if (ok) {
    e.box += 1;
    if (e.box >= INTERVALS.length) { delete r[key]; put(r); return null; }
  } else e.box = 0;
  e.due = now + INTERVALS[e.box] * DAY;
  r[key] = e;
  put(r);
  return e;
}

export const drop = (key) => { const r = get(); delete r[key]; put(r); };
export const dueKeys = (now = Date.now()) => Object.entries(get()).filter(([, e]) => e.due <= now).map(([k]) => k);
export const dueCount = (now = Date.now()) => dueKeys(now).length;
export const queued = () => Object.keys(get()).length;
export const nextDue = () => Math.min(...Object.values(get()).map((e) => e.due), Infinity);
