// Block subsidy and coin supply, exactly as the consensus rules pay them:
// 50 BTC shifted right once per 210,000 blocks, counted in whole satoshis.
export const HALVING = 210_000;
export const subsidySats = (height) => Math.floor(5e9 / 2 ** Math.floor(height / HALVING));
export const rewardAt = (height) => subsidySats(height) / 1e8;

// Satoshis created by blocks 0..height.
export function supplyAt(height) {
  let sats = 0, left = height + 1;
  for (let e = 0; left > 0 && e < 64; e++) { const k = Math.min(left, HALVING); sats += k * Math.floor(5e9 / 2 ** e); left -= k; }
  return sats;
}
