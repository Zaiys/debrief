import type { LibrarySub, Navigation } from "@/app/useNavigation";
import type { Books } from "@/features/books/useBooks";
import type { Coach } from "@/features/coach/useCoach";
import type { MaterialHints } from "@/features/hints/useMaterialHints";
import type { Archive } from "@/features/library/useArchive";
import type { Gaps } from "@/features/library/useGaps";
import type { SourcesAndCards } from "@/features/library/useSourcesAndCards";
import type { Rebuild } from "@/features/rebuild/useRebuild";
import type { ResearchScout } from "@/features/research/useResearchScout";
import type { CheckpointMode } from "@/store/useDebriefStore";
import { C, mono } from "@/theme";
import type { Book, Exam, Item, Link } from "@/types";

import { Eyebrow } from "../ui/atoms";
import { ArchivePanel } from "./ArchivePanel";
import { BooksPanel } from "./BooksPanel";
import { IdeaMap } from "./IdeaMap";
import { RebuildPanel } from "./RebuildPanel";

interface Props {
  nav: Navigation;
  items: Item[];
  books: Book[];
  links: Link[];
  exams: Exam[];
  checkpointMode: CheckpointMode;
  rebuild: Rebuild;
  shelf: Books;
  archive: Archive;
  gaps: Gaps;
  cards: SourcesAndCards;
  hints: MaterialHints;
  coach: Coach;
  scout: ResearchScout;
  onDebrief: (item: Item) => void;
}

const SUBS: ReadonlyArray<[LibrarySub, string]> = [
  ["notes", "notes"],
  ["books", "books"],
  ["map", "map"],
];

/** Notes (with rebuild), books, and the idea map. */
export function LibraryTab(props: Props) {
  const { nav, rebuild, shelf } = props;
  const sub = nav.librarySub;

  const selectSub = (id: LibrarySub) => {
    nav.setLibrarySub(id);
    rebuild.cancel();
    shelf.setActiveBookId(null);
    nav.setOpenEntry(null);
  };

  return (
    <>
      <nav aria-label="Library sections" style={{ display: "flex", gap: 4, marginBottom: 18 }}>
        {SUBS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => selectSub(id)}
            aria-current={sub === id ? "page" : undefined}
            style={{
              ...mono,
              fontSize: 10,
              padding: "7px 16px",
              borderRadius: 999,
              cursor: "pointer",
              border: `1px solid ${sub === id ? C.accent : C.line}`,
              background: sub === id ? C.accentSoft : "transparent",
              color: sub === id ? C.accent : C.inkSoft,
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {sub === "notes" && rebuild.active && (
        <RebuildPanel rebuild={rebuild} active={rebuild.active} onDebrief={props.onDebrief} />
      )}

      {sub === "books" && (
        <BooksPanel
          books={props.books}
          shelf={shelf}
          checkpointMode={props.checkpointMode}
          onCheckpointDrill={props.coach.checkpointDrill}
          onDismissCheckpoint={props.coach.dismissCheckpoint}
        />
      )}

      {(sub === "notes" || sub === "map") && !rebuild.active && (
        <section>
          <Eyebrow>Everything you&apos;ve saved — notes, recaps, debrief chats</Eyebrow>
          {sub === "map" ? (
            <IdeaMap archive={props.archive} links={props.links} onOpen={nav.openInLibrary} />
          ) : (
            <ArchivePanel
              openEntry={nav.openEntry}
              setOpenEntry={nav.setOpenEntry}
              onOpen={nav.setOpenEntry}
              items={props.items}
              exams={props.exams}
              archive={props.archive}
              gaps={props.gaps}
              cards={props.cards}
              hints={props.hints}
              coach={props.coach}
              scout={props.scout}
              checkpointMode={props.checkpointMode}
              onRebuild={rebuild.open}
              onDebrief={props.onDebrief}
              onDebriefChapter={(e) => shelf.debriefChapter(e.book, e.ch)}
            />
          )}
        </section>
      )}
    </>
  );
}
