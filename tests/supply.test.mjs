// Home dashboard math (site/js/lib/supply.js): supply and block reward follow the consensus rules.
const { supplyAt, rewardAt } = await import('../site/js/lib/supply.js');

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
const BTC = 1e8;
ok(supplyAt(0) === 50 * BTC, 'genesis pays 50 BTC');
ok(supplyAt(209_999) === 210_000 * 50 * BTC, 'end of epoch 0: 10.5M');
ok(supplyAt(839_999) === 19_687_500 * BTC, 'before the 2024 halving: 19,687,500 BTC');
ok(supplyAt(840_000) === 19_687_500 * BTC + 3.125 * BTC, 'block 840,000 pays 3.125');
ok(rewardAt(839_999) === 6.25 && rewardAt(840_000) === 3.125 && rewardAt(1_050_000) === 1.5625, 'reward halves every 210,000 blocks');
ok(supplyAt(7_000_000) < 21e6 * BTC && supplyAt(7_000_000) === 2_099_999_997_690_000, 'final supply just under 21M (satoshi rounding)');
console.log(`dashboard: ${fails ? fails + ' failed' : 'supply math ok'}`);
if (fails) process.exit(1);
