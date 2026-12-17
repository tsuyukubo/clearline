# ClearLine — Reading without barriers

**Live demo:** https://tsuyukubo.github.io/clearline/

ClearLine turns any text — a school notice, a medicine leaflet, homework, an
article — into a calm, accessible reading experience. It was built for
**Hack4Service: AcessHack** (accessibility & inclusion), in the spirit of
SDG 4 (Quality Education) and SDG 10 (Reduced Inequalities).

## The problem

Reading is the gate to school, healthcare, work, and public services — yet
most everyday text is written for nobody in particular: dense sentences,
small type, low contrast, walls of capital letters. For dyslexic readers,
people with low vision, neurodivergent readers, and anyone reading in a
second language, that gate is often closed. Existing "reader modes" only
strip ads; they don't adapt the text to the reader, and they never tell the
*writer* what makes the text hard.

## What ClearLine does

**Try it in 30 seconds:** open the demo (a dense school notice is preloaded) → scroll to *Barrier scan* and tap the 52-word finding → tap *Dyslexia-friendly* → tap *Listen from here*.

- **Barrier scan** — analyses the text itself: a 0–100 barrier score (higher
  is easier to read), long-sentence findings you can tap to jump to the exact
  sentence — each with a suggested split — complex words worth explaining,
  and ALL-CAPS warnings. Writers can fix the barrier, not just readers
  endure it. The score blends Flesch reading ease, average sentence length,
  and ALL-CAPS use; it currently understands English text.
- **One-tap presets** — Everyday, Dyslexia-friendly (wide spacing, cream
  page, bold word starts, reading ruler), Low vision (extra-large,
  high-contrast), and Focus (one sentence at a time, everything else dims).
- **Fine control** — text size, line spacing, letter spacing, line width,
  and four page-colour themes, all applied live.
- **Reading aids** — bold word-start anchoring, a pointer-following
  reading ruler, and a sentence stepper with keyboard shortcuts (J/K).
- **Read aloud** — built-in text-to-speech that highlights each sentence as
  it is spoken, with voice choice (on-device voices preferred, for privacy),
  speed control, pause, and resume.
- **Shareable setup** — "Copy my setup link" encodes your exact reading
  configuration in the URL, so a teacher, librarian, or family member can
  hand someone a page that already fits their eyes.
- **Private by design** — ClearLine has no server, never uploads your text,
  and makes zero third-party requests: fonts and icons are self-hosted, and
  a service worker keeps it working offline after the first load. Read-aloud
  prefers an on-device voice (some browsers' network voices may send spoken
  text to the browser provider — the voice picker labels which is which).
  Settings are saved only in your browser's local storage; pasted text is
  never stored. Setup links contain your reading settings, so share them
  only with people you trust.

The app itself is built to WCAG-minded standards: skip link, landmarks,
labelled controls, visible focus, `aria-live` announcements, 44px touch
targets, reduced-motion support, and a legibility-first typeface
(Atkinson Hyperlegible).

## Tech stack

- HTML5, CSS3 (custom properties, no framework), vanilla JavaScript
- Web Speech API (`speechSynthesis`) for read-aloud
- Lucide icons and Atkinson Hyperlegible + Fraunces fonts, self-hosted (no CDNs)
- Service worker for offline use after first load
- Pure, unit-tested text engine (`engine.js`): sentence splitting,
  syllable estimation, Flesch reading ease, barrier detection
- Hosted on GitHub Pages

## Run it

Open `index.html` in any modern browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Run the engine tests:

```bash
node tests/engine.test.js
```

## AI disclosure

ClearLine was designed and built during the hackathon period with the
assistance of Muse (Anthropic's AI assistant), as permitted by the event
rules ("AI-generated content … are permitted"), and submitted by the entrant
(tsuyu). Presets follow published guidance (British Dyslexia Association
style guide, WCAG) but have not yet been tested with dyslexic and
low-vision readers — that is the first item on the roadmap.

## License

MIT (ClearLine's own code). Third-party assets keep their own licences:
Lucide icons (ISC), Atkinson Hyperlegible and Fraunces fonts (OFL).
