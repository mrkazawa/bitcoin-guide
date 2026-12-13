# Bitcoin, Byte by Byte

How Bitcoin works, from the shared ledger down to the bytes. 31 short lessons in 6 chapters, each with something to click, change and break: mine a block, step through SHA-256, sign with secp256k1, run Script one opcode at a time, decode real transactions from 2009, open a Lightning channel. A lesson counts as complete only when its quiz is passed.

- **Website:** https://mrkazawa.github.io/bitcoin-guide/
- **Docker image** (works offline once pulled):

  ```bash
  docker run -d -p 8080:80 --name bitcoin yoktian/bitcoin-guide
  ```

  Then open http://localhost:8080.

## How it's built

- Plain HTML, CSS and JavaScript modules in `site/`. No build step, no dependencies, no web fonts, no trackers. The home dashboard and the block explorer read live data from the public mempool.space API; everything else works offline.
- The cryptography is written from scratch in `site/js/lib/` so students can read it: SHA-256, SHA-512, RIPEMD-160, HMAC, PBKDF2, secp256k1, ECDSA (RFC 6979), Schnorr (BIP 340), Base58Check, Bech32/Bech32m, BIP 32/39, Script and transactions.
- `tests/` checks the library against known vectors and real chain data (genesis block, block 170, Satoshi's signature, BIP 32/173/340/350), validates every quiz pool, and enforces size budgets. The Docker build and CI run them.

Rules for contributors (writing, design, performance): [CLAUDE.md](CLAUDE.md). Markup and quiz reference: [AUTHORING.md](AUTHORING.md).

## Run locally (Docker only, no Node needed)

```bash
docker run --rm -p 8890:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.31.10-alpine
docker run --rm -v "$PWD":/w -w /w node:24-alpine sh -c 'for t in tests/*.test.mjs; do node $t || exit 1; done'
```

## Publishing

Every push to `main` runs the tests, deploys `site/` to the `gh-pages` branch (GitHub Pages), and, if the repository variable `DOCKERHUB_USERNAME` and secret `DOCKERHUB_TOKEN` are set, pushes the image. Manual image build:

```bash
docker build -t yoktian/bitcoin-guide:latest . && docker push yoktian/bitcoin-guide:latest
```

## Safety

The crypto code is for teaching: readable, not constant-time. Never use it for real funds, and never type a real private key or seed phrase into any website.
