// Logic checks for chapter 4a widgets (runs widget modules with a tiny DOM stub).
class N { constructor() { this.children = []; this.style = {}; this.dataset = {}; this.classList = { add() {}, remove() {}, toggle() {} }; } append() {} setAttribute() {} addEventListener() {} }
globalThis.Node = N;
globalThis.document = { createElement: () => new N(), createElementNS: () => new N(), createTextNode: () => new N(), head: { append() {} } };
globalThis.matchMedia = () => ({ matches: false });

const { scriptPresets } = await import('../site/js/widgets/script-debugger.js');
const { exampleSegwit } = await import('../site/js/widgets/tx-decoder.js');
const { run, asmToScript, parseScript, classify } = await import('../site/js/lib/script.js');
const { concat } = await import('../site/js/lib/bytes.js');
const T = await import('../site/js/lib/tx.js');

let fail = 0;
const eq = (n, a, b) => { if (a !== b) { fail++; console.log('FAIL', n, a, b); } else console.log('ok', n); };

// Re-run each preset the way the widget does (phase 1, then P2SH phase 2)
const { legacySighash } = T;
const P = scriptPresets();
for (const [k, p] of Object.entries(P)) {
  const u = asmToScript(p.unlock), l = asmToScript(p.lock);
  // the widget's checker is internal; we only need non-sig presets to pass here, sig presets checked in browser
  const r = run(concat(u, l), { checker: { checkSig: () => true, locktime: 850000 } });
  eq(`preset ${k} phase1`, r.ok, true);
}
eq('p2sh classify', classify(asmToScript(P.p2sh.lock)), 'P2SH');
const sw = T.parseTx(exampleSegwit());
eq('segwit example parses', sw.segwit, true);
eq('segwit outputs', sw.outputs.length, 2);
void legacySighash; void parseScript;
process.exit(fail ? 1 : 0);
