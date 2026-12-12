// Home page hero: a toy chain that mines real SHA-256 blocks forever.
import { h, onVisible, reducedMotion } from '../ui/dom.js';
import { sha256 } from '../lib/hash.js';
import { bytesToHex } from '../lib/bytes.js';

const ZEROS = 3; // hex zeros required (toy difficulty)
const MSGS = ['Alice → Bob 0.5', 'Bob → Carol 0.2', 'Carol → Dan 1.1', 'Dan → Eve 0.05', 'Eve → Frank 3.0', 'Frank → Alice 0.7', 'Gus → Hana 0.3', 'Hana → Ivan 2.4'];

export default function heroChain(el) {
  el.className = 'hero-chain';
  const track = h('div.hc-track');
  const caption = h('div.hc-caption');
  el.replaceChildren(h('div.hc-stage', track), caption);
  let height = 840000, prev = '0000000000000000000320283a032748cef8227873ff4872689bf23f1cda83a5'.slice(0, 64);
  let alive = true, running = false;
  const blocks = [];

  const card = (b, mining) => {
    const hashEl = h('div.hb-hash');
    const nonceEl = h('b', String(b.nonce));
    const node = h(`div.hc-block${mining ? '.mining' : ''}`,
      h('div.hb-h', 'Block', h('span', `#${b.height}`)),
      h('div.hb-row', 'prev', h('b', b.prev.slice(0, 12) + '…')),
      h('div.hb-row', 'tx', h('b', b.tx)),
      h('div.hb-row', 'nonce', nonceEl),
      hashEl);
    node.setHash = (hex) => {
      const z = hex.match(/^0*/)[0].length;
      hashEl.innerHTML = `<span class="z">${hex.slice(0, z)}</span>${hex.slice(z, 40)}…`;
    };
    node.setNonce = (n) => { nonceEl.textContent = n.toLocaleString('en-US'); };
    node.setHash(b.hash || '…'.repeat(1));
    return node;
  };

  const seed = () => {
    for (let i = 0; i < 2; i++) {
      const b = { height: height++, prev, tx: MSGS[i], nonce: 0 };
      mineSync(b);
      prev = b.hash;
      const c = card(b);
      c.classList.add('found');
      blocks.push(c);
      if (track.childElementCount) track.append(h('div.hc-link'));
      track.append(c);
    }
  };

  const mineSync = (b) => {
    for (;;) {
      const hex = bytesToHex(sha256(`${b.height}|${b.prev}|${b.tx}|${b.nonce}`));
      if (hex.startsWith('0'.repeat(ZEROS))) { b.hash = hex; return; }
      b.nonce++;
    }
  };

  const mineNext = async () => {
    if (!alive) return;
    running = true;
    const b = { height: height++, prev, tx: MSGS[(height) % MSGS.length], nonce: Math.floor(Math.random() * 1000) };
    const c = card(b, true);
    track.append(h('div.hc-link'), c);
    layout();
    const perFrame = reducedMotion() ? 1e9 : 40;
    await new Promise((res) => {
      const step = () => {
        if (!alive) return res();
        let hex;
        for (let i = 0; i < perFrame; i++) {
          hex = bytesToHex(sha256(`${b.height}|${b.prev}|${b.tx}|${b.nonce}`));
          if (hex.startsWith('0'.repeat(ZEROS))) { b.hash = hex; break; }
          b.nonce++;
        }
        c.setNonce(b.nonce); c.setHash(hex);
        caption.innerHTML = b.hash ? `Found! Hash starts with <b>${'0'.repeat(ZEROS)}</b> after ${b.nonce.toLocaleString('en-US')} tries.` : `Mining block #${b.height}: trying nonce <b>${b.nonce.toLocaleString('en-US')}</b>`;
        if (b.hash) res(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (!alive) return;
    c.classList.remove('mining'); c.classList.add('found');
    prev = b.hash;
    blocks.push(c);
    await new Promise((r) => setTimeout(r, 1600));
    // drop the oldest block
    if (blocks.length > 3) {
      const old = blocks.shift();
      old.style.opacity = '0'; old.style.transform = 'translateY(-20px) scale(0.9)';
      await new Promise((r) => setTimeout(r, 500));
      old.nextElementSibling?.remove(); old.remove();
    }
    layout();
    running = false;
    setTimeout(mineNext, 900);
  };

  // keep the newest block centered-right
  const layout = () => {
    const kids = [...track.querySelectorAll('.hc-block')];
    const w = 190 + 28;
    const shift = Math.max(0, kids.length - 2.2) * w;
    void shift;
  };

  seed();
  layout();
  onVisible(el, () => { if (!running) setTimeout(mineNext, 600); });
  return () => { alive = false; };
}
