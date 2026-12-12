# Bitcoin, Byte by Byte

Interactive Bitcoin lessons for students at Universitas Ciputra. The course has 30 short lessons in 6 chapters, each with animated, clickable widgets: mine a block, step through SHA-256, sign and verify with secp256k1, run Script one opcode at a time, and decode real transactions from 2009.

Published two ways:

- **Docker image** `yoktian/uco-bitcoin`, like `docker/getting-started`:

  ```bash
  docker run -d -p 8080:80 --name bitcoin yoktian/uco-bitcoin
  ```

  Then open http://localhost:8080. Works fully offline once pulled.
- **Website** on GitHub Pages: https://mrkazawa.github.io/uco-bitcoin/

## How it's built

- No build step and no dependencies. Plain HTML, CSS and JavaScript modules in `site/`.
- All the cryptography is written from scratch in `site/js/lib/`, so students can read it: SHA-256, SHA-512, RIPEMD-160, HMAC, PBKDF2, secp256k1, ECDSA (RFC 6979), Schnorr (BIP 340), Base58Check, Bech32/Bech32m, BIP 32, Script and transactions.
- `tests/` checks the library against Node's crypto and against known vectors and real chain data: the genesis block hash, the block 170 txid, Satoshi's real signature, and BIP 32/173/340/350 vectors. The Docker build runs these tests and fails if any test fails.

```
site/
  index.html         app entry
  css/               design system (dark + light themes)
  js/app.js          router, sidebar, search (Ctrl K), progress, glossary popovers
  js/lessons.js      course map: chapters, lessons, tools
  js/glossary.js     glossary terms
  js/lib/            crypto + Bitcoin library (tested)
  js/ui/             DOM helpers, hex viewer
  js/widgets/        one file per interactive widget
  lessons/           one HTML fragment per lesson
tests/               library tests (node)
AUTHORING.md         how to write lessons and widgets
```

## Run and edit locally (no Node or Python needed)

```bash
# live preview of the files in site/
docker run --rm -p 8890:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.31.10-alpine
# library tests
docker run --rm -v "$PWD":/w -w /w node:24-alpine sh -c 'for t in tests/*.test.mjs; do node $t || exit 1; done'
```

## Update the image manually

```bash
docker build -t yoktian/uco-bitcoin:latest .
docker push yoktian/uco-bitcoin:latest
```

## Publish (one time)

1. Create a public GitHub repo `uco-bitcoin` and push this folder to `main`.
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → `gh-pages` / `(root)`.
3. Optional, auto-push the image on every commit: add repository variable `DOCKERHUB_USERNAME` and secret `DOCKERHUB_TOKEN`.

## Safety

The crypto code is for teaching. It is readable, not constant-time. Never use it for real funds, and never type a real private key or seed phrase into any website.
