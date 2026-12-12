# Bitcoin, Byte by Byte (bitcoin-guide)

An interactive course that teaches how Bitcoin works: 30 short lessons, each with something to click, change and break.

- Live site: https://mrkazawa.github.io/bitcoin-guide/
- Repo: github.com/mrkazawa/bitcoin-guide · Docker image: `yoktian/bitcoin-guide`
- Markup reference and quiz rules: [AUTHORING.md](AUTHORING.md). Read it before editing a lesson or widget.

These rules are the project's philosophy. Every change must follow them. If a change can't, ask first.

## 1. Writing: no yapping

- **Concise and easy, both.** Short is not enough; a student new to the topic must understand it on first read.
- One idea per paragraph, 1-3 sentences. Plain words. Define a term the first time it appears (`<g-t>`).
- **Complex topics get smaller steps, not more words.** Split into numbered steps, use a concrete example with real numbers, then show it in a widget or figure. Never a wall of text.
- Show, then tell: the visual or widget comes right after the idea, with one line saying what to try.
- Cut: history lessons, hype, "In this lesson we will…", "It's important to note…", repeated summaries, filler adjectives, rhetorical questions.
- Every number, byte and claim must be exact. Compute with `site/js/lib/`, don't guess.
- UI text: verbs that say what happens ("Mine block", "Flip a bit"), not "Get started", "Learn more", "Submit".

## 2. Every concept is something you can see or touch

- Each lesson has at least one interactive widget (simulation, playground, step-through) and, where the idea has a shape (a structure, a flow, a layout of bytes), a figure.
- A figure is inline SVG in the lesson (`<figure class="fig">`, see AUTHORING.md). No raster images, no stock art, no decoration. A figure must explain something the text and widget don't already show.
- Widgets use real Bitcoin data (genesis block, block 170, real scripts) and the tested library. They react instantly to input.
- Animation exists only to show cause and effect (bits flipping, a hash changing, blocks linking). Never decorative.

## 3. Fast and light

The site must feel instant on a cheap phone on a slow connection.

- No frameworks, no build step, no npm packages in the site, no web fonts, no images except inline SVG, no third-party requests (the CSP forbids them).
- **Budgets** (uncompressed): first load (HTML + CSS + JS needed for the home page) ≤ 120 KB; one widget ≤ 25 KB; one lesson HTML ≤ 25 KB. `tests/budget.test.mjs` enforces them.
- Widgets load lazily (`import()` when the lesson opens). Heavy loops start only when visible (`onVisible`) and stop in cleanup.
- Links prefetch the next page's files on hover/touch. A service worker caches everything for repeat visits and offline use (not registered on localhost).
- Avoid layout shift: reserve widget height, no fonts that swap.
- Respect `prefers-reduced-motion`.

## 4. Mobile first

- Must work at 360 px wide with no horizontal scroll (wide hex/code scrolls inside its own box).
- Touch targets ≥ 40 px. Nothing important hidden behind hover. Inputs ≥ 16 px font (no iOS zoom).
- Test every change at 375 px and 1280 px, in both themes.

## 5. Design: must not look AI-made or templated

### Our look: an engineering notebook

Cool white graph paper, black ink, sans-serif text, real data in monospace. Precise, calm and dense, like an engineer's notebook with working instruments taped in. Bitcoin orange marks only the thing that is active right now.

| Token | Rule |
|---|---|
| Color | Cool white paper (`--bg`) with a faint 24 px graph grid (`--grid`, the only allowed background pattern) and black ink (`--text`). Links in blue ink (`--link`). **Orange (`--accent-fill`) only for the active element**: the primary button, the current step, the changed bit, the selected tab. Semantic colors (good/bad/info) and byte-field colors only where they carry meaning. All colors are CSS variables in `css/base.css`; never hard-code colors in widgets. |
| Dark theme | Neutral graphite, not navy, not pure black, faint grid. Same rules, no glow. |
| Type | Everything in system sans (`--sans`), headings bold and tight. Hex, code, numbers from the protocol, section numbers: `--mono`. `--serif` exists only to quote print (the Times headline). Sizes from the scale in `base.css`, not ad hoc. Sentence case everywhere. |
| Shape | Hairline 1 px borders and rules. Radius `--r` (2 px) for controls, `--r-lg` (4 px) max for panels. **No shadows** except a single subtle one on floating layers (popover, palette, toast). |
| Layout | Left-aligned reading column (~68ch). Asymmetric, content-led pages. Lists and tables before cards. |
| Motion | Short (120-250 ms), ease-out (`--ease`). No bounce or overshoot. Animate specific properties, never `all`. |

### Banned patterns (the common AI/template tells)

Layout
- Hero with giant headline + subtitle + two CTA buttons + floating mockup.
- Stats rows ("30+ widgets · 0 trackers"), "hero metric" layouts.
- Three (or N) identical cards with icon, heading and blurb ("Why this site" sections).
- Cards wrapping everything, cards inside cards. Use rules, spacing and headings instead.
- Everything centered. Same spacing everywhere.

Color and effects
- Gradients on text, buttons or backgrounds; purple/indigo/blue gradients above all.
- Glows, neon accents, colored or soft drop shadows, `box-shadow` halos, blurred blobs, glassmorphism/`backdrop-filter`.
- Pure `#000` backgrounds and flat empty `#fff` pages; cyan-on-black "tech" palettes.
- Gray text on colored backgrounds with poor contrast.

Typography
- Gradient or glowing headings; all-caps letter-spaced eyebrow labels ("CHAPTER 2 · CRYPTO TOOLKIT").
- Monospace for non-data text to look "techy".
- Default Inter/Roboto look with no choice made.
- **The Claude/Anthropic look**: cream or beige paper + serif headings + clay/terracotta orange. It is the house style of AI products now, so it reads as AI-made. (We had it once; don't drift back.)

Components and decoration
- An icon above or beside every heading; generic line icons as decoration; emoji as icons.
- Thick colored left-border callouts on every box.
- Pill badges everywhere; every button styled as primary.
- Decorative sparklines, fake charts, particles, confetti, sparkles.
- Modals for things that can be inline.

Motion
- Bounce/elastic/spring easing, hover-scale on every card, fade-up-on-scroll reveals, `transition: all`.

Copy
- Weightless slogans ("Learn smarter. Master Bitcoin."), heading + subheading saying the same thing, generic CTAs, "Unlock", "Dive in", "Seamless", "Powerful", "Journey".
- Feature blurbs about the site itself. Let the content show it.

Before finishing any UI change, check the screen against this list. Two or more hits means redo it.

## 6. Structure

```
site/            static site (served as-is, no build)
  index.html     shell; css/ base.css (tokens, layout) + components.css
  js/app.js      router (#/learn/<id>, #/tools, #/tool/<id>, #/glossary), sidebar, search, quiz gating
  js/lessons.js  course outline · js/glossary.js terms · js/ui/ shared DOM helpers
  js/lib/        Bitcoin crypto from scratch (BigInt), fully tested
  js/widgets/    one file per widget, lazy-loaded
  lessons/*.html lesson fragments
  sw.js          service worker (version stamped in CI)
tests/           node tests: library vectors, quiz pools, size budgets
```

- Progress lives in `localStorage` key `bbb:v1`. A lesson is complete only after its quiz is passed (all 5 drawn questions right).
- Never break the library: every crypto function has test vectors.

## 7. Commands

The host has no Node; run everything in Docker (Git Bash: prefix with `MSYS_NO_PATHCONV=1`).

```bash
# all tests (library, quiz pools, budgets)
docker run --rm -v "$PWD":/w -w /w node:24-alpine sh -c 'for t in tests/*.test.mjs; do node $t || exit 1; done'
# dev server with live files
docker run -d --rm --name bbb-dev -p 8890:80 -v "$PWD/site":/usr/share/nginx/html:ro -v "$PWD/nginx.conf":/etc/nginx/conf.d/default.conf:ro nginx:1.31.10-alpine
# image (runs the tests during build)
docker build -t yoktian/bitcoin-guide .
```

CI (`.github/workflows/publish.yml`): tests → GitHub Pages (gh-pages branch) → Docker Hub (only if the `DOCKERHUB_USERNAME` variable is set).

Commit and push only when the user asks.
