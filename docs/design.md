# Design principles

These principles are the product. A feature that breaks one of them is a bug, however useful it looks in isolation.

## The one rule

**The AI may question, point and flag — it never produces the understanding.**

Debrief exists because AI summaries make you feel informed while you learn nothing. Every feature protects the effortful part of learning — recalling, rebuilding, explaining — because the effort *is* the learning (the generation effect; desirable difficulty).

## Hard constraints

1. **No model-generated content enters your knowledge.** No summaries of sources, no generated notes, flashcards or decision entries. The officer, the assistant and the checkers may ask questions, give short pointers (under 70 words) and flag weaknesses. They never write the artefact.

2. **Raw captures never enter the review queue.** Only rebuilding — writing the idea again from memory — earns a first review. Chapter recaps and self-written cards count as rebuilds.

3. **Retrieval before resources.** The order of the interface is intentional: attempt → reveal → sources → gaps → resources. Nothing lets content reach you before you have tried to recall it.

4. **Checkers flag; you fix.** The decision checker and the card checker are forbidden, in their prompts, from rewriting or supplying example wording. Keep it that way.

5. **No engagement gamification.** Streaks and the strength ladder are made of real learning and stay. Points, badges, levels and social feeds are out.

6. **Your words are sacred.** "The story so far", blurt history and decision outcomes are always your own text, never paraphrased.

## How the rule is enforced in code

The rule is not only a prompt. The application enforces it wherever the model could otherwise slip:

- A slide or page photographed for the assistant is **always** filed as a verbatim source, whatever the model replies, and any request to summarise it is intercepted (`engine/assistant.ts → isSummaryRequest`).
- Tutor-mode explanations create a note whose body is **your questions only**; the model supplies a topic label and nothing else. The note is marked `taught` and is not reviewable until you rebuild it.
- Hints and "ask my material" quote your own notes verbatim; the prompts forbid outside knowledge, and the result is labelled as a quote in the interface.
- The assistant's actions come from a closed vocabulary (`dump`, `research`, `link`, `nudge`, `timer`, `open`) validated in code. Unknown steps are dropped and reported, never guessed at.
- Diagrams the assistant draws are ephemeral, sanitised SVG, allowed in the learning domain only inside a tutor thread, and the related note is flagged so you redraw the diagram from memory.
- Proactive flags, the daily brief and every notification are templates over counts and your own titles — nothing generated.

## Voice and manner

The officer is strict during questioning and lets a warm, honest mentor through only at verdict time: concrete credit for what was solid, plain naming of gaps, no cushioning, no pep talk. The assistant is a sharp, kind human — encouraging where the facts justify it, blunt where they don't, never a cheerleader. Neither ever recites your statistics; they may cite one when it is relevant.

## Prompts

System prompts live in `src/api/prompts.ts`. Their wording carries the constraints above, so treat a prompt edit like a data-model change: read the surrounding rule, keep the constraint, and check the behaviour.
