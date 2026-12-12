// Pure-logic checks for chapter 5-6 widgets (stubs a tiny DOM so modules import)
globalThis.document = { createElement: () => ({ classList: { add() {} }, append() {}, setAttribute() {}, style: {} }), createTextNode: () => ({}), head: { append() {} } };
globalThis.Node = class {};
const { supplyAt, subsidy, MAX_SUPPLY } = await import('../site/js/widgets/supply-chart.js');
const { attackerSuccess } = await import('../site/js/widgets/attack-race.js');
const { buildTree } = await import('../site/js/widgets/merkle-tree.js');
const { merkleRoot } = await import('../site/js/lib/tx.js');
let f = 0; const eq = (n, a, b) => { if (String(a) !== String(b)) { f++; console.log('FAIL', n, a, b); } else console.log('ok', n); };
eq('max supply', MAX_SUPPLY, 2099999997690000n);
eq('subsidy 0', subsidy(0), 5000000000n);
eq('subsidy 840000', subsidy(840000), 312500000n);
eq('supply at 209999', supplyAt(209999), 210000n * 5000000000n);
const near = (a, b) => Math.abs(a - b) < 1e-6;
eq('P(0.1,0)', attackerSuccess(0.1, 0), 1);
eq('P(0.1,1)', near(attackerSuccess(0.1, 1), 0.2045873), true);
eq('P(0.1,5)', near(attackerSuccess(0.1, 5), 0.0009137), true);
eq('P(0.3,5)', near(attackerSuccess(0.3, 5), 0.1773523), true);
for (const n of [1, 2, 3, 5, 7, 8]) {
  const ids = Array.from({ length: n }, (_, i) => (i + 1).toString(16).padStart(2, '0').repeat(32));
  const t = buildTree(ids);
  eq(`merkle ${n}`, t[t.length - 1][0].hx, merkleRoot(ids).root);
}
process.exit(f ? 1 : 0);
