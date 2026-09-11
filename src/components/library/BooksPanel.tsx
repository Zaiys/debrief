import { useState } from "react";

import { genreOf, pctOf, type Books } from "@/features/books/useBooks";
import type { CheckpointMode } from "@/store/useDebriefStore";
import { C, mono } from "@/theme";
import type { Book } from "@/types";

import { Eyebrow, MicButton } from "../ui/atoms";
import { card, chip, chipSolid, chipTint, ghost, panel, solid, textarea } from "../ui/styles";

interface Props {
  books: Book[];
  shelf: Books;
  checkpointMode: CheckpointMode;
  onCheckpointDrill: (entryKey: string) => void;
  onDismissCheckpoint: (entryKey: string) => void;
}

/** The shelf and the open book. */
export function BooksPanel(props: Props) {
  return (
    <section>
      {props.shelf.activeBook ? (
        <BookDetail {...props} book={props.shelf.activeBook} />
      ) : (
        <Shelf {...props} />
      )}
    </section>
  );
}

function Shelf({ books, shelf }: Props) {
  return (
    <>
      <Eyebrow>Your shelf — one recap per chapter, in your own words</Eyebrow>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          value={shelf.title}
          onChange={(e) => shelf.setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void shelf.lookup();
          }}
          placeholder="Book title"
          aria-label="Book title"
          style={{
            flex: 2,
            minWidth: 160,
            border: `1px solid ${C.line}`,
            borderRadius: 8,
            padding: "10px 12px",
            fontSize: 15,
            background: C.card,
            color: C.ink,
          }}
        />
        <input
          value={shelf.author}
          onChange={(e) => shelf.setAuthor(e.target.value)}
          placeholder="Author (optional)"
          aria-label="Author"
          style={{
            flex: 1,
            minWidth: 120,
            border: `1px solid ${C.line}`,
            borderRadius: 8,
            padding: "10px 12px",
            fontSize: 15,
            background: C.card,
            color: C.ink,
          }}
        />
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => void shelf.lookup()}
          disabled={shelf.lookingUp}
          style={{
            ...solid(C.accent, C.onAccent, "10px 18px"),
            cursor: shelf.lookingUp ? "wait" : "pointer",
            opacity: shelf.lookingUp ? 0.6 : 1,
          }}
        >
          {shelf.lookingUp ? "Searching…" : "Find the book"}
        </button>
        <button
          type="button"
          onClick={shelf.addManually}
          style={chip({ color: C.ink, padding: "10px 14px", radius: 8 })}
        >
          add manually
        </button>
      </div>

      {shelf.results.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <Eyebrow color={C.accent}>Pick your edition</Eyebrow>
          {shelf.results.map((r, ri) => (
            <div
              key={ri}
              style={{
                ...card,
                border: `1px solid ${C.accent}`,
                padding: "10px 14px",
                marginBottom: 6,
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{r.title}</div>
                <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 2 }}>
                  {[r.author, r.year, r.publisher, r.pages ? r.pages + "p" : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <button
                type="button"
                onClick={() => shelf.addFromResult(r)}
                style={chipSolid(10, "7px 14px")}
              >
                + add
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: 22 }}>
        {books.length === 0 && (
          <p style={{ color: C.inkSoft, fontSize: 14 }}>
            Add the book you&apos;re reading. After each chapter, write what happened from memory —
            the app stitches your recaps into &quot;the story so far&quot;, so you never lose the
            thread of a book again.
          </p>
        )}
        {shelf.shelfGenres.map((g) => (
          <div key={g} style={{ marginBottom: 16 }}>
            <Eyebrow color={C.accent}>{g}</Eyebrow>
            {books
              .filter((b) => genreOf(b) === g)
              .map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => shelf.setActiveBookId(b.id)}
                  style={{
                    ...card,
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    borderLeft: `4px solid ${C.accent}`,
                    marginBottom: 8,
                    cursor: "pointer",
                    color: C.ink,
                  }}
                >
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{b.title}</div>
                  <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 3 }}>
                    {b.author ? b.author + " — " : ""}
                    {b.chapters.length} chapter recap{b.chapters.length === 1 ? "" : "s"}
                    {b.meta?.pages ? ` · ${b.progress || 0}/${b.meta.pages}p` : ""}
                  </div>
                  {b.meta?.pages ? <ProgressBar pct={pctOf(b)} height={5} /> : null}
                </button>
              ))}
          </div>
        ))}
      </div>
    </>
  );
}

function ProgressBar({ pct, height }: { pct: number; height: number }) {
  return (
    <div
      style={{
        marginTop: height === 5 ? 7 : 8,
        height,
        background: C.bg,
        border: `1px solid ${C.line}`,
        borderRadius: 999,
        overflow: "hidden",
      }}
    >
      <div style={{ width: pct + "%", height: "100%", background: pct >= 100 ? C.ok : C.accent }} />
    </div>
  );
}

function BookDetail({
  book,
  shelf,
  checkpointMode,
  onCheckpointDrill,
  onDismissCheckpoint,
}: Props & { book: Book }) {
  const [storyOpen, setStoryOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const pct = pctOf(book);
  const { speech } = shelf;
  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={() => shelf.setActiveBookId(null)}
          style={{ ...ghost(10), padding: 0, marginBottom: 10 }}
        >
          ← shelf
        </button>
        <button
          type="button"
          onClick={() => shelf.remove(book)}
          style={{ ...chip({ color: C.rec, padding: "5px 12px" }), marginBottom: 10 }}
        >
          delete book
        </button>
      </div>
      <h2 style={{ margin: "0 0 2px", fontSize: 22, fontWeight: 800 }}>{book.title}</h2>
      <div style={{ ...mono, fontSize: 11, color: C.inkSoft }}>
        {[
          book.author,
          book.meta?.year,
          book.meta?.publisher,
          book.meta?.pages ? book.meta.pages + "p" : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
      {book.meta?.description && (
        <div style={{ marginTop: 8 }}>
          <button
            type="button"
            onClick={() => setDescOpen((d) => !d)}
            style={chip({ color: C.line, fg: C.inkSoft, size: 9, padding: "4px 10px", radius: 5 })}
          >
            {descOpen ? "▾ hide description" : "▸ what it's about"}
          </button>
          {descOpen && (
            <p style={{ fontSize: 13, color: C.inkSoft, marginTop: 8, whiteSpace: "pre-wrap" }}>
              {book.meta.description.slice(0, 900)}
              {book.meta.description.length > 900 ? "…" : ""}
            </p>
          )}
        </div>
      )}

      <div style={{ ...panel, marginTop: 14 }}>
        <Eyebrow>Reading progress</Eyebrow>
        {book.meta?.pages ? (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, color: C.inkSoft }}>Page</span>
              <input
                type="number"
                min="0"
                max={book.meta.pages}
                value={book.progress || 0}
                aria-label="Current page"
                onChange={(e) => shelf.setProgress(book, e.target.value)}
                style={{
                  width: 74,
                  border: `1px solid ${C.line}`,
                  borderRadius: 6,
                  padding: "7px 8px",
                  fontSize: 14,
                  background: C.bg,
                  color: C.ink,
                }}
              />
              <span style={{ fontSize: 13, color: C.inkSoft }}>of {book.meta.pages}</span>
              <span
                style={{
                  ...mono,
                  fontSize: 11,
                  color: pct >= 100 ? C.ok : C.accent,
                  marginLeft: "auto",
                }}
              >
                {pct >= 100 ? "✓ finished" : pct + "%"}
              </span>
            </div>
            <ProgressBar pct={pct} height={8} />
          </>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, color: C.inkSoft }}>How many pages does it have?</span>
            <input
              type="number"
              min="1"
              placeholder="e.g. 320"
              aria-label="Total pages"
              onKeyDown={(e) => {
                if (e.key === "Enter") shelf.setTotalPages(book, e.currentTarget.value);
              }}
              onBlur={(e) => {
                if (e.target.value) shelf.setTotalPages(book, e.target.value);
              }}
              style={{
                width: 90,
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                padding: "7px 8px",
                fontSize: 14,
                background: C.bg,
                color: C.ink,
              }}
            />
          </div>
        )}
      </div>

      {book.chapters.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            onClick={() => setStoryOpen((s) => !s)}
            style={{
              ...solid(storyOpen ? C.ink : C.accentSoft, storyOpen ? C.bg : C.accent, "10px 18px"),
              border: `1px solid ${C.accent}`,
            }}
          >
            {storyOpen ? "Hide the story so far" : "▶ The story so far — in your words"}
          </button>
          {storyOpen && (
            <div
              style={{
                marginTop: 12,
                background: C.card,
                border: `1px solid ${C.line}`,
                borderRadius: 10,
                padding: 16,
              }}
            >
              {book.chapters.map((ch) => (
                <div key={ch.id} style={{ marginBottom: 14 }}>
                  <Eyebrow color={C.accent}>{ch.label}</Eyebrow>
                  <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{ch.recap}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {book.checkpointPending && (
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
            background: C.accentSoft,
            border: `1px solid ${C.accent}`,
            borderRadius: 8,
            padding: "10px 12px",
            marginTop: 22,
          }}
        >
          <span style={{ fontSize: 13, flex: 1, minWidth: 180 }}>
            Checkpoint — drill the last recap before{" "}
            {checkpointMode === "required" ? "the next chapter" : "moving on"}?
          </span>
          <button
            type="button"
            onClick={() => onCheckpointDrill(book.checkpointPending!)}
            style={chipSolid(9, "7px 14px")}
          >
            take the 3-question drill
          </button>
          {checkpointMode === "optional" && (
            <button
              type="button"
              onClick={() => onDismissCheckpoint(book.checkpointPending!)}
              style={ghost(9)}
            >
              skip
            </button>
          )}
        </div>
      )}

      <div style={{ marginTop: 22 }}>
        <Eyebrow color={C.accent}>New chapter recap — from memory, book closed</Eyebrow>
        <input
          value={shelf.chapterLabel}
          onChange={(e) => shelf.setChapterLabel(e.target.value)}
          placeholder={`Label (default: Chapter ${book.chapters.length + 1})`}
          aria-label="Chapter label"
          style={{
            width: "100%",
            border: `1px solid ${C.line}`,
            borderRadius: 8,
            padding: "9px 12px",
            fontSize: 14,
            background: C.card,
            color: C.ink,
            marginBottom: 8,
          }}
        />
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <textarea
            value={shelf.chapterDraft + (speech.interim ? " " + speech.interim : "")}
            onChange={(e) => shelf.setChapterDraft(e.target.value)}
            placeholder="What happened? Who did what, and why does it matter? Type or dictate."
            aria-label="Chapter recap"
            rows={5}
            style={{ ...textarea, border: `1px solid ${speech.listening ? C.rec : C.line}` }}
          />
          <MicButton
            listening={speech.listening}
            supported={speech.supported}
            onClick={speech.toggle}
            size={48}
          />
        </div>
        <button
          type="button"
          onClick={shelf.addChapter}
          disabled={shelf.recapBlocked}
          style={{
            ...solid(),
            marginTop: 10,
            cursor: shelf.recapBlocked ? "not-allowed" : "pointer",
            opacity: shelf.recapBlocked ? 0.45 : 1,
          }}
        >
          Save recap
        </button>
        {shelf.recapBlocked && (
          <div style={{ ...mono, fontSize: 11, color: C.rec, marginTop: 6 }}>
            blocked — take the checkpoint drill on the last recap first (checkpoints are set to
            required in Progress)
          </div>
        )}
      </div>

      {book.chapters.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <Eyebrow>Chapters — get debriefed on any of them (no spoilers past it)</Eyebrow>
          {[...book.chapters].reverse().map((ch) => (
            <div
              key={ch.id}
              style={{
                ...card,
                padding: "10px 14px",
                marginBottom: 8,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 600 }}>{ch.label}</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => shelf.debriefChapter(book, ch)}
                  style={chipTint()}
                >
                  Debrief me
                </button>
                <button
                  type="button"
                  onClick={() => shelf.removeChapter(book, ch)}
                  style={{ ...ghost(10), padding: "6px 8px" }}
                >
                  remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
