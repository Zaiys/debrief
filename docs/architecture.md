# Architecture

Debrief is a React 18 single-page app written in TypeScript, built with Vite and installable as a PWA. Data lives in `localStorage`. The AI features reach the Anthropic Messages API either directly with the user's own key or through a small hosted proxy (Supabase Edge Functions, see `supabase/`), which also provides a synthesised voice.

## Layout

```
src/
  main.tsx                 entry
  App.tsx                  composition root: creates the feature hooks, renders the shell and tabs
  types.ts                 domain model (everything that is persisted or derived)
  theme.ts                 palettes, CSS-variable references, shared text styles
  styles/global.css        theme variables, reset, keyframes, touch-layout rules

  api/
    client.ts              callClaude (buffered + streaming), vision and diagram calls, JSON helpers
    provider.ts            which endpoint and credentials a request uses: own key or hosted account
    prompts.ts             every system prompt and the model identifiers

  engine/                  pure logic, fully unit-tested
    scheduler.ts           review ladder, eligibility, grading, weakness score
    flags.ts               proactive flags from stored data
    weekly.ts              the weekly retrospective
    gaps.ts                gap extraction from a transcript
    assistant.ts           reply parsing, action validation, utterance classifiers

  lib/                     small dependency-free helpers (dates, entry keys, storage, image, svg)
  speech/                  recognition, the text-to-speech engines, shared speech state
  audio/                   the microphone loudness meter the orb reads while listening
  store/                   persistence: usePersisted primitives and the app store

  app/                     cross-cutting hooks: navigation, the shared clock
  features/                one folder per feature; each exports a hook that owns its state
    capture/  rebuild/  review/  coach/  books/  library/  hints/  research/
    focus/  progress/  voice/  account/  assistant/  notes/
  components/              presentational components, grouped by view
    layout/  today/  debrief/  library/  progress/  settings/  orb/  ui/

supabase/
  functions/ai             streaming passthrough to the Messages API, with per-user budgets
  functions/tts            Fish Audio synthesis, one sentence per request
  migrations/              the usage tables and budget functions
```

### How the layers relate

- **`engine/` and `lib/`** know nothing about React. They take plain data and return plain data, which is why they carry most of the unit tests.
- **`store/`** owns everything that is persisted. `useDebriefStore` exposes the collections (`items`, `books`, `sessions`, `links`, `focusLog`, `exams`) with a `persist*` setter for each, plus the user's settings.
- **`features/*`** are hooks that own one feature's state and expose a small API. They receive the store and, where needed, other features' APIs as arguments. Dependencies point one way: `hints → coach → review/books → assistant`. The assistant is the only hook that sees most of the others, because the voice interface can drive everything.
- **`components/*`** are presentational. Each view receives exactly the feature objects it renders; nothing reaches into the store directly except the settings view.
- **`App.tsx`** is the only place hooks are composed. The order there is the dependency order.

Two cross-cutting values are created once in `App` and threaded through: `now` (from `useNow`, refreshed each minute, so due-ness and streaks are computed consistently) and `speaking` (the global text-to-speech indicator).

## Data model

All shapes are in `src/types.ts`. The important ones:

| Type | What it is |
| --- | --- |
| `Item` | A note (`status: "raw" \| "rebuilt"`) or a decision (`status: "decision"`). Carries its review clock, review history, gaps, attached sources and cards. |
| `Book` / `Chapter` | A book on the shelf and its chapter recaps; each recap has its own review clock. |
| `Session` | A saved debrief transcript with its mode (`debrief`, `quiz`, `feynman`, `drill`) and the entry it was about. |
| `Link` | An undirected edge between two entry keys, optionally with the user's note on why. |
| `Exam` | A named date; notes assigned to it jump the review queue as it approaches. |
| `Reviewable` | Derived: anything that can be reviewed — a rebuilt note, a card, a chapter, an unresolved decision. |
| `Entry` | Derived: anything the Library can show. |
| `Backup` | The export file: every collection plus a timestamp. |

**Entry keys.** Everything linkable has a string key: `n<id>` note, `d<id>` decision, `c<id>` card, `b<id>` chapter, `s<id>` chat. Links, sessions and gap targets all use them (`lib/keys.ts`).

**The review ladder.** Intervals are `[1, 2, 4, 7, 14, 30, 60]` days. `sr.idx` is the position; `sr.due` the next due time. `again` resets to the bottom, `hard` halves the current interval, `good` climbs one rung, `easy` two. Never-reviewed items have `idx: -1` and are due immediately. Only rebuilt notes, cards and recaps are ever on the ladder.

## Persistence

`localStorage`, namespaced with the prefix `debrief:`. Keys are listed in `lib/storage.ts` (`STORAGE_KEYS`). Reads happen synchronously in the store's initialisers, so the first render already has the data. Writes go through `usePersistedJSON` / `usePersistedSetting`, which report a failed write so the UI can say the data is session-only.

Export and restore (`Progress → backup`) serialise the `Backup` type. Restore validates each collection's shape before replacing it.

## The model boundary

`api/client.ts` is the only module that talks to the model, and `api/provider.ts` decides where. Every caller builds an Anthropic-shaped `MessageRequest`; `resolveAccess()` returns the endpoint, headers and wire format for the current mode:

- **Free provider** (`compat`): any OpenAI-compatible endpoint the user has a key for — presets for Google AI Studio, Groq and a local Ollama, plus custom. `api/openai.ts` translates the request (system prompt → first message, image blocks → data-URL parts, Anthropic-only tools dropped) and decodes both buffered and streamed replies. Called straight from the browser; Gemini, Groq, Mistral and OpenRouter accept that, GitHub Models and Cerebras do not. The configured model replaces both `MODELS.fast` and `MODELS.capable`.
- **Own key** (`byok`): straight to Anthropic with the key from settings (or a build-time key for personal builds) and the direct-browser-access header.
- **Hosted** — offered only when the build carries `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: the user signs in by email and requests go to the `ai` Edge Function with their session token; the function checks the daily budget, forwards with the server's key and streams the reply back byte for byte.

A new install defaults to the free provider unless a Claude key is already saved or hosted mode is available. On Anthropic endpoints a turn that pauses on a web search is resumed until prose arrives; other providers simply answer without searching. The assistant streams its reply and starts speaking sentence by sentence as soon as the `"say"` field opens, falling back to the buffered path on any failure.

Everything the model returns is treated as untrusted input: JSON is parsed defensively, actions are validated against a closed vocabulary, SVG is sanitised, and study material is filed rather than summarised regardless of what the reply says. See [design.md](design.md) for the rules these mechanisms enforce.

## Speech

`speech/recognition.ts` exposes `useSpeech(onFinal)` over the Web Speech API; every dictation field owns one instance. Playback goes through `speech/engine.ts`, which owns the current engine and voice, the "app is speaking" flag, the echo guard before the mic reopens, supersession, and back-to-back sentence streaming. Engines implement one method — `speak` for a single utterance — plus optional `prefetch` and `level` hooks. Two exist: `speech/browser.ts` (the browser's `speechSynthesis`) and `speech/fish.ts` (Fish Audio via the hosted `tts` function, one MP3 per sentence, decoded and played through Web Audio; each queued sentence is fetched ahead so playback is gap-free, and any failure falls back to the browser voice for that utterance). `useVoices` resolves which engine applies — the hosted voice whenever hosted mode is signed in, unless pinned to the browser — and pushes the persisted settings into the engine layer, so callers say `speak(text)` and nothing else. Shared flags live in `speech/state.ts`.

## The orb

`components/orb/Orb.tsx` draws the assistant on a canvas: a paper core in a ring of ink particles that breathes at rest, draws inward while listening, churns while thinking and flares outward while speaking. Its motion model is `components/orb/drive.ts`, which is pure and unit-tested: a level in 0..1 passes through an envelope with instant attack and geometric decay (raw levels strobe), and states outside speaking/listening ignore the level entirely. The level comes from the active speech engine's `level()` while speaking (real RMS from Fish playback; word-boundary pulses from the browser engine, or nothing) and from `audio/micLevel.ts` while listening; when no measurement exists a syllable-rate cadence stands in. The landing also supports hold-Space-to-talk.

## Views and navigation

Four numbered tabs (Today, Debrief, Library, Progress) plus Settings, reached from the header rather than the tab bar. The orb landing sits over everything until the user dives in; the header's "talk" button brings it back. `app/useNavigation.ts` owns the current tab and the jumps other features make (`goToLibrary`, `openInLibrary`, `goToAccess`, `scrollTo`); scroll targets are element ids from `SECTION_IDS`.

Empty states teach rather than apologise: `components/ui/EmptyState.tsx` renders a title, a sentence, optional numbered steps and actions, and is used on Today (the three-step loop, until the first note exists), the Library archive and Progress. Settings is built from `SettingSection` / `SettingRow` (`components/settings/SettingRow.tsx`): a label, the control, and a note in plain sentences underneath.

## Styling

Colours are CSS custom properties defined in `styles/global.css` and switched by `data-theme` on `<html>`; `theme.ts` exposes `C` (the `var(--…)` references) for inline style objects and the raw palettes for the two places a real colour value is needed (canvas export, the diagram palette sent to the model). Components use inline style objects with a small set of shared fragments in `components/ui/styles.ts`; there is no CSS framework. Type scale: the mono small-caps style (`mono` in `theme.ts`) is for short labels — eyebrows, chips, tabs — and never goes below 11 px; explanations and notes are sentence-case sans at 12–13 px (`helpText`, `settingNote`); body copy is 13–15 px.

## Testing

- **Unit** (`vitest`): `src/**/*.test.ts` — the scheduler, flags, weekly retrospective, gap extraction (API mocked), reply and action parsing, the streaming decoder, the SVG sanitiser. Fixtures in `src/test/fixtures.ts`.
- **End-to-end** (`playwright`): `e2e/` — capture, rebuild, the review queue, books, the decision journal, search, settings, theme, backup — on desktop and phone viewports, against the production build.

CI runs typecheck, lint, format check, unit tests, build and the browser suite on every push.
