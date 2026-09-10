# Architecture

Debrief is a React 18 single-page app written in TypeScript, built with Vite, and wrapped with Capacitor for iOS. There is no backend: data lives in `localStorage`, and the AI features call the Anthropic Messages API directly from the client with the user's own key.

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
    prompts.ts             every system prompt and the model identifiers

  engine/                  pure logic, fully unit-tested
    scheduler.ts           review ladder, eligibility, grading, weakness score
    flags.ts               proactive flags from stored data
    weekly.ts              the weekly retrospective
    gaps.ts                gap extraction from a transcript
    assistant.ts           reply parsing, action validation, utterance classifiers

  lib/                     small dependency-free helpers (dates, entry keys, storage, image, svg)
  speech/                  recognition (web + native), synthesis, shared speech state
  store/                   persistence: usePersisted primitives and the app store
  notifications.ts         iOS local notifications

  app/                     cross-cutting hooks: navigation, the shared clock, notification sync
  features/                one folder per feature; each exports a hook that owns its state
    capture/  rebuild/  review/  coach/  books/  library/  hints/  research/
    focus/  progress/  voice/  assistant/  notes/
  components/              presentational components, grouped by tab
    layout/  today/  debrief/  library/  progress/  orb/  voice/  ui/
```

### How the layers relate

- **`engine/` and `lib/`** know nothing about React. They take plain data and return plain data, which is why they carry most of the unit tests.
- **`store/`** owns everything that is persisted. `useDebriefStore` exposes the collections (`items`, `books`, `sessions`, `links`, `focusLog`, `exams`) with a `persist*` setter for each, plus the user's settings.
- **`features/*`** are hooks that own one feature's state and expose a small API. They receive the store and, where needed, other features' APIs as arguments. Dependencies point one way: `hints → coach → review/books → assistant`. The assistant is the only hook that sees most of the others, because the voice interface can drive everything.
- **`components/*`** are presentational. Each tab receives exactly the feature objects it renders; nothing reaches into the store directly except the settings panel.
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

`api/client.ts` is the only module that talks to the API. Calls carry the user's key from settings (or a build-time key for personal builds) with the direct-browser-access header. A turn that pauses on a web search is resumed until prose arrives. The assistant streams its reply and starts speaking sentence by sentence as soon as the `"say"` field opens, falling back to the buffered path on any failure.

Everything the model returns is treated as untrusted input: JSON is parsed defensively, actions are validated against a closed vocabulary, SVG is sanitised, and study material is filed rather than summarised regardless of what the reply says. See [design.md](design.md) for the rules these mechanisms enforce.

## Speech

`speech/recognition.ts` exposes `useSpeech(onFinal)`; every dictation field owns one instance. In the browser it wraps `webkitSpeechRecognition`; in the iOS app it routes through the Capacitor plugin, where a single "owner" token stops one utterance landing in every field at once. `speech/synthesis.ts` handles playback (web `speechSynthesis` or the native bridge for voices the webview cannot see), the mute-while-speaking guard, optional barge-in, and streamed playback. Shared flags live in `speech/state.ts`.

## Styling

Colours are CSS custom properties defined in `styles/global.css` and switched by `data-theme` on `<html>`; `theme.ts` exposes `C` (the `var(--…)` references) for inline style objects and the raw palettes for the two places a real colour value is needed (canvas export, the diagram palette sent to the model). Components use inline style objects with a small set of shared fragments in `components/ui/styles.ts`; there is no CSS framework.

## Testing

- **Unit** (`vitest`): `src/**/*.test.ts` — the scheduler, flags, weekly retrospective, gap extraction (API mocked), reply and action parsing, the streaming decoder, the SVG sanitiser. Fixtures in `src/test/fixtures.ts`.
- **End-to-end** (`playwright`): `e2e/` — capture, rebuild, the review queue, books, the decision journal, search, settings, theme, backup — on desktop and phone viewports, against the production build.

CI runs typecheck, lint, format check, unit tests, build and the browser suite on every push.
