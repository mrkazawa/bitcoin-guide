// Course map. Order here = order on the site.
export const CHAPTERS = [
  {
    id: 'basics', n: 1, title: 'The Big Picture', blurb: 'How Bitcoin works, without any math.',
    lessons: [
      { id: 'what-is-bitcoin', title: 'What is Bitcoin?', summary: 'A shared ledger that nobody owns.', min: 3 },
      { id: 'transactions-basics', title: 'Transactions & coins', summary: 'Spend old coins, create new ones.', min: 4 },
      { id: 'blockchain-basics', title: 'Blocks & the chain', summary: 'Why history can’t be rewritten.', min: 4 },
      { id: 'mining-basics', title: 'Mining', summary: 'A lottery that secures the ledger.', min: 4 },
      { id: 'network-basics', title: 'The network', summary: 'Thousands of nodes, one truth.', min: 4 },
    ],
  },
  {
    id: 'crypto', n: 2, title: 'Crypto Toolkit', blurb: 'The building blocks: bytes, hashes, curves, signatures.',
    lessons: [
      { id: 'hex', title: 'Bytes & hex', summary: 'How computers write numbers.', min: 4 },
      { id: 'hashing', title: 'Hash functions', summary: 'Digital fingerprints.', min: 4 },
      { id: 'sha256', title: 'Inside SHA-256', summary: 'Watch the 64 rounds run.', min: 6, deep: true },
      { id: 'elliptic-curves', title: 'Elliptic curves', summary: 'Easy one way, impossible back.', min: 6 },
      { id: 'signatures', title: 'Digital signatures', summary: 'Prove you own a key without showing it.', min: 5 },
    ],
  },
  {
    id: 'keys', n: 3, title: 'Keys & Addresses', blurb: 'From a random number to a bc1 address.',
    lessons: [
      { id: 'private-key', title: 'Private keys', summary: 'A 256-bit secret number.', min: 4 },
      { id: 'public-key', title: 'Public keys', summary: 'Private key × G.', min: 4 },
      { id: 'address', title: 'Addresses', summary: 'Hash160 + Base58Check.', min: 5 },
      { id: 'bech32', title: 'SegWit & Taproot addresses', summary: 'bc1q and bc1p, with error detection.', min: 5 },
      { id: 'hd-wallets', title: 'Seed phrases & HD wallets', summary: '12 words → unlimited keys.', min: 6 },
    ],
  },
  {
    id: 'tx', n: 4, title: 'Transactions', blurb: 'Every byte of a real transaction.',
    lessons: [
      { id: 'tx-anatomy', title: 'Anatomy of a transaction', summary: 'Decode real bytes from 2009.', min: 6 },
      { id: 'script', title: 'Script', summary: 'A tiny stack language that locks coins.', min: 7 },
      { id: 'locking-scripts', title: 'Locking script types', summary: 'P2PK → P2PKH → P2SH → P2WPKH → P2TR.', min: 6 },
      { id: 'signing', title: 'Signing a transaction', summary: 'Verify Satoshi’s signature yourself.', min: 7, deep: true },
      { id: 'segwit', title: 'SegWit', summary: 'Witness data, weight and vbytes.', min: 6 },
      { id: 'taproot', title: 'Taproot & Schnorr', summary: 'Simpler signatures, hidden scripts.', min: 6 },
      { id: 'multisig', title: 'Multisig wallets & PSBT', summary: 'Several keys, several devices, one transaction.', min: 6 },
      { id: 'fees', title: 'Fees & the mempool', summary: 'Who gets in the next block?', min: 5 },
    ],
  },
  {
    id: 'blocks', n: 5, title: 'Blocks & Mining', blurb: 'Headers, Merkle trees, targets, the 21M cap and pools.',
    lessons: [
      { id: 'block-header', title: 'The block header', summary: '80 bytes that seal a block.', min: 5 },
      { id: 'merkle', title: 'Merkle trees', summary: 'One hash for thousands of transactions.', min: 5 },
      { id: 'target', title: 'Target & difficulty', summary: 'How small must the hash be?', min: 5 },
      { id: 'difficulty-adjustment', title: 'Difficulty adjustment', summary: 'Keeping blocks at 10 minutes.', min: 5 },
      { id: 'supply', title: 'Block reward & 21 million', summary: 'Halvings and the supply curve.', min: 4 },
      { id: 'mining-pools', title: 'Mining pools', summary: 'Why miners share the search.', min: 5 },
    ],
  },
  {
    id: 'security', n: 6, title: 'Network & Security', blurb: 'Forks, attacks, light clients and Lightning.',
    lessons: [
      { id: 'forks', title: 'Forks & reorgs', summary: 'When two miners win at once.', min: 5 },
      { id: 'double-spend', title: 'Double-spend attacks', summary: 'Why you wait for confirmations.', min: 5 },
      { id: 'spv', title: 'Light clients & SPV', summary: 'Check a payment without the whole chain.', min: 5 },
      { id: 'lightning', title: 'The Lightning Network', summary: 'Instant payments that settle on Bitcoin.', min: 6 },
    ],
  },
];

export const LESSONS = CHAPTERS.flatMap((c) => c.lessons.map((l) => ({ ...l, chapter: c })));
export const lessonById = (id) => LESSONS.find((l) => l.id === id);
export const lessonIndex = (id) => LESSONS.findIndex((l) => l.id === id);

// Standalone tools (each is a widget that can also run full-page)
export const TOOLS = [
  { id: 'explorer', href: '#/block', title: 'Block explorer', desc: 'Open a real block: header bytes, Merkle root, transactions.', group: 'Live network' },
  { id: 'hash', widget: 'hash-playground', title: 'SHA-256 hasher', desc: 'Hash text or hex. See the avalanche effect.', group: 'Crypto' },
  { id: 'sha256-steps', widget: 'sha256-stepper', title: 'SHA-256 step-through', desc: 'Every round, every word.', group: 'Crypto' },
  { id: 'hex', widget: 'hex-converter', title: 'Number converter', desc: 'Decimal, hex, binary, little-endian.', group: 'Crypto' },
  { id: 'curve', widget: 'curve-finite', title: 'Elliptic curve explorer', desc: 'Point addition on a small curve.', group: 'Crypto' },
  { id: 'ecdsa', widget: 'ecdsa-lab', title: 'ECDSA sign & verify', desc: 'Real secp256k1 signatures.', group: 'Crypto' },
  { id: 'keys', widget: 'privkey-gen', title: 'Key generator', desc: 'Private key → WIF → public key.', group: 'Keys' },
  { id: 'address', widget: 'address-pipeline', title: 'Address builder', desc: 'Public key → every address type.', group: 'Keys' },
  { id: 'base58', widget: 'base58-lab', title: 'Base58Check', desc: 'Encode, decode, catch typos.', group: 'Keys' },
  { id: 'bech32', widget: 'bech32-lab', title: 'Bech32 decoder', desc: 'Decode bc1 addresses, find errors.', group: 'Keys' },
  { id: 'hd', widget: 'hd-tree', title: 'HD wallet explorer', desc: 'Derive keys from a seed.', group: 'Keys' },
  { id: 'tx', widget: 'tx-decoder', title: 'Transaction decoder', desc: 'Paste raw hex, see every field.', group: 'Transactions' },
  { id: 'script', widget: 'script-debugger', title: 'Script debugger', desc: 'Step through Bitcoin Script.', group: 'Transactions' },
  { id: 'multisig', widget: 'psbt-lab', title: 'Multisig signer', desc: 'Collect 2 of 3 real signatures.', group: 'Transactions' },
  { id: 'channel', widget: 'channel-lab', title: 'Payment channel', desc: 'Open, pay, close or cheat on Lightning.', group: 'Transactions' },
  { id: 'weight', widget: 'weight-calc', title: 'Weight calculator', desc: 'vbytes and fees for each address type.', group: 'Transactions' },
  { id: 'miner', widget: 'miner', title: 'Toy miner', desc: 'Search for a nonce yourself.', group: 'Blocks' },
  { id: 'merkle', widget: 'merkle-tree', title: 'Merkle tree builder', desc: 'Build trees and proofs.', group: 'Blocks' },
  { id: 'target', widget: 'target-lab', title: 'Bits ↔ target', desc: 'Decode the difficulty field.', group: 'Blocks' },
  { id: 'pool', widget: 'pool-sim', title: 'Solo vs pool', desc: 'A year of mining income, alone and pooled.', group: 'Blocks' },
  { id: 'units', widget: 'units', title: 'Unit converter', desc: 'BTC, mBTC, bits, sats.', group: 'Basics' },
];
