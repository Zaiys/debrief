# Debrief

*Explain it or you don't know it.*

Debrief is a personal learning app built around one rule: **the AI may question, point and flag — it never produces the understanding.** You capture ideas, rebuild them from memory, get interrogated by a Socratic "debriefing officer", and let spaced repetition, calibration tracking and a decision journal make the growth measurable.

It is a web app you can install to your home screen. All data stays on the device.

## Features

**Today** — a to-do panel of what's waiting, the review queue (blurt, quiz, Feynman round, mixed drill), decision-journal reckonings, quick capture, snap-and-ask for diagrams and slides, and a focus timer.

**Debrief** — a live session with the officer. She only asks; you explain. Sessions can be seeded from a note, a book chapter, a quiz, a checkpoint drill or an interleaved drill across your weakest topics, and end with a verdict whose gaps are pinned back onto the topic.

**Library** — notes grouped by topic with fuzzy search; attached sources the officer questions from (never summarises); self-written flashcards with a checker that flags but never rewrites; gaps with links to human-made resources; books with chapter recaps and reading progress; an idea map with a connection workout; and "ask my material", a verbatim lookup over everything you've written.

**Progress** — streak, recall rate, calibration, judgment score, a knowledge-strength ladder, focus minutes and a weekly retrospective.

**Settings** — AI access, voice, the assistant, study rules, backup and restore.

**The assistant** — a voice interface that greets you by name, knows your archive, files thoughts on the go, runs multi-step actions ("research X, link it to my note on Y, remind me tomorrow"), can be given a photo of a slide (transcribed verbatim into your sources, never summarised), and offers a once-a-day brief with proactive flags computed from your own data. The orb reacts to her voice and to yours; hold Space to talk.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
```

The AI features (officer, assistant, checkers, lookups) need a model behind them, in one of three ways — all under **Settings → AI access**:

- **A free provider** — a free-tier key from [Google AI Studio](https://aistudio.google.com/apikey) (Gemini, understands photos) or [Groq](https://console.groq.com/keys) (Llama, text only), called straight from the browser. Costs nothing; the one thing these can't do is Claude's web research.
- **Your own Claude key** — create one at [console.anthropic.com](https://console.anthropic.com). Best quality, pay-as-you-go.
- **Hosted account** — the default in this build: sign in once per device with an email link and no key is ever typed. The keys live on the server (see [supabase/README.md](supabase/README.md)). Hosted mode also provides a natural voice (Fish Audio) for the assistant; otherwise she speaks with whatever voice your browser ships.

Keys are stored only in the browser and sent only to the provider they belong to. Everything else in the app works without any of them.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build to `dist/` (includes the service worker) |
| `npm run preview` | Serve the production build locally |
| `npm run check` | Typecheck, lint, format check and unit tests |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser smoke tests (Playwright) |

## Deploying the web app

Debrief is a static site. `.github/workflows/deploy.yml` publishes it to GitHub Pages on every push to `main` once Pages is enabled with "GitHub Actions" as the source; Netlify, Vercel and Cloudflare Pages work too (framework: Vite, build: `npm run build`, output: `dist`). On a phone, open the URL and use **Add to Home Screen**; the app is installable and works offline.

## Data

Everything lives in the browser's `localStorage`, per device. Move between devices with **Settings → Data → export backup / restore backup**. The backup is plain JSON and is the canonical schema for the app's data (see [docs/architecture.md](docs/architecture.md)).

## Documentation

- [docs/design.md](docs/design.md) — the design principles. Read this before changing anything the model can say.
- [docs/architecture.md](docs/architecture.md) — module map, data model, storage keys and how the pieces fit.
- [supabase/README.md](supabase/README.md) — deploying hosted mode (sign-in, proxy, voice, budgets).

## Licence

MIT — see [LICENSE](LICENSE).
