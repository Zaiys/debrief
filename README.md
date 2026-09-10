# Debrief

*Explain it or you don't know it.*

Debrief is a personal learning app built around one rule: **the AI may question, point and flag — it never produces the understanding.** You capture ideas, rebuild them from memory, get interrogated by a Socratic "debriefing officer", and let spaced repetition, calibration tracking and a decision journal make the growth measurable.

It runs as a web app and as a native iOS app (via Capacitor). All data stays on the device.

## Features

**Today** — a to-do panel of what's waiting, the review queue (blurt, quiz, Feynman round, mixed drill), decision-journal reckonings, quick capture, snap-and-ask for diagrams and slides, and a focus timer.

**Debrief** — a live session with the officer. She only asks; you explain. Sessions can be seeded from a note, a book chapter, a quiz, a checkpoint drill or an interleaved drill across your weakest topics, and end with a verdict whose gaps are pinned back onto the topic.

**Library** — notes grouped by topic with fuzzy search; attached sources the officer questions from (never summarises); self-written flashcards with a checker that flags but never rewrites; gaps with links to human-made resources; books with chapter recaps and reading progress; an idea map with a connection workout; and "ask my material", a verbatim lookup over everything you've written.

**Progress** — streak, recall rate, calibration, judgment score, a knowledge-strength ladder, focus minutes, a weekly retrospective, backup and restore, and settings.

**The assistant** — a voice interface that greets you by name, knows your archive, files thoughts on the go, runs multi-step actions ("research X, link it to my note on Y, remind me tomorrow"), can be given a photo of a slide (transcribed verbatim into your sources, never summarised), and offers a once-a-day brief with proactive flags computed from your own data.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
```

The AI features (officer, assistant, checkers, lookups) need an Anthropic API key. Create one at [console.anthropic.com](https://console.anthropic.com) and paste it under **Progress → API key**. It is stored only in the browser. Everything else works without it.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build to `dist/` (includes the service worker) |
| `npm run preview` | Serve the production build locally |
| `npm run check` | Typecheck, lint, format check and unit tests |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser smoke tests (Playwright) |
| `npm run ios` | Build, sync into the iOS project and open Xcode |

## Deploying the web app

Debrief is a static site. Import the repository into Netlify or Vercel (framework: Vite, build: `npm run build`, output: `dist`), or publish `dist/` to GitHub Pages. On iPhone, open the URL in Safari and use **Share → Add to Home Screen**; the app is installable and works offline.

The iOS build is documented in [docs/ios.md](docs/ios.md).

## Data

Everything lives in the browser's `localStorage`, per device. Move between devices with **Progress → export backup / restore backup**. The backup is plain JSON and is the canonical schema for the app's data (see [docs/architecture.md](docs/architecture.md)).

## Documentation

- [docs/design.md](docs/design.md) — the design principles. Read this before changing anything the model can say.
- [docs/architecture.md](docs/architecture.md) — module map, data model, storage keys and how the pieces fit.
- [docs/ios.md](docs/ios.md) — building and installing the native app.

## Licence

MIT — see [LICENSE](LICENSE).
