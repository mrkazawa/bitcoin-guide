# Authoring guide

How lessons and widgets are written. Keep to this so the site feels like one voice.

## Writing rules: no yapping

- Start every lesson with **one sentence** in `<p class="tldr">`: the whole lesson in one line.
- Short sections (`<h2>`). At most 2-3 short paragraphs before something visual or interactive.
- Plain words. Define a term the first time with `<g-t>term</g-t>` (glossary popover). No hype, no history lessons, no "In this lesson we will…".
- Show, then tell: put the widget right after the idea it demonstrates, and tell the student what to try (one line, or a `<div class="tip">`).
- End with `<div class="key"><ul>…</ul></div>` (3-5 bullets), then a quiz of 3-4 questions.
- Target 350-700 words of prose per lesson. If it's longer, cut.
- Link other lessons with `<a data-l="lesson-id"></a>` (the title fills in automatically) or `<a data-l="id">custom text</a>`.
- English, US spelling. Use real numbers and real data where possible.

## Lesson file

`site/lessons/<id>.html` is an HTML fragment (no `<html>`, no `<h1>`; the app adds the title and chapter). The id must exist in `site/js/lessons.js`.

Available blocks:

| Markup | What it is |
|---|---|
| `<p class="tldr">` | One-line summary (required, first) |
| `<div class="key">`, `.note`, `.tip`, `.warn` | Callouts |
| `<ol class="steps">` | Numbered steps with round badges |
| `<table>` | Styled table |
| `<g-t>UTXO</g-t>`, `<g-t k="private key">keys</g-t>` | Glossary term, key from `site/js/glossary.js` |
| `<div data-widget="name" data-opts='{"x":1}'></div>` | Interactive widget |
| `<div data-widget="quiz"><script type="application/json">[{"q":"…","a":["correct","wrong",…],"why":"…"}]</script></div>` | Quiz; the first answer is the correct one (shuffled on screen). `q`/`a` may contain inline HTML |

## Widget file

`site/js/widgets/<name>.js` exports a default function `(el, opts, ctx)`:

- `el` is the placeholder div. `opts` = parsed `data-opts` plus other `data-*` attributes. `ctx.lesson` is the current lesson; `ctx.markDone(id)` completes it.
- Optional return value: a cleanup function (stop timers and animation loops).
- Use `frame(el, { title, sub, icon, tag })` from `ui/dom.js` for the standard card. It returns `{ body, setFoot }`.
- Style with `css('<name>', \`…\`)` (injected once). Prefix classes with a short widget prefix. Use the CSS variables from `css/base.css` only; never hard-code colours, so light and dark themes both work.
- Reuse shared pieces: `h()`, `s()` (SVG), `btn()`, `seg()`, `out()/setOut()`, `status()`, `icon()`, `scramble()`, `countTo()`, `onVisible()`, `confetti()`, `toast()` from `ui/dom.js`; `hexView()` and `legend()` from `ui/hexview.js`.
- Crypto comes from `site/js/lib/` (all tested in `tests/`). Don't reimplement it.
- Animations: CSS transitions or `requestAnimationFrame`. Respect `reducedMotion()`. Start heavy loops only when visible (`onVisible`) and stop them in the cleanup.
- Must work at 360 px wide and in both themes. No network requests, no external libraries.

## Checks

```bash
# library tests (no local Node needed)
docker run --rm -v "$PWD":/w -w /w node:24-alpine node tests/lib.test.mjs
docker run --rm -v "$PWD":/w -w /w node:24-alpine node tests/hd.test.mjs
# preview with live files
docker run --rm -p 8890:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.31.10-alpine
```
