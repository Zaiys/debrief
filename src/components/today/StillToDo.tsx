import type { Navigation } from "@/app/useNavigation";
import { C, mono } from "@/theme";
import type { Item, Reviewable } from "@/types";

import { Eyebrow } from "../ui/atoms";
import { panel } from "../ui/styles";

interface Props {
  items: Item[];
  dueNow: Reviewable[];
  gapsOpen: number;
  streak: number;
  noticedFlag: string;
  nav: Navigation;
}

/** The to-do panel: counts of what is waiting, each a shortcut to where it lives. */
export function StillToDo({ items, dueNow, gapsOpen, streak, noticedFlag, nav }: Props) {
  const taughtCount = items.filter((i) => i.status === "raw" && i.taught).length;
  const rawCount = items.filter((i) => i.status === "raw" && !i.taught).length;
  const decDue = dueNow.filter((r) => r.kind === "decision").length;
  const revDue = dueNow.length - decDue;

  const rows: Array<{ label: string; go: () => void }> = [];
  if (revDue > 0)
    rows.push({
      label: `${revDue} review${revDue > 1 ? "s" : ""} due`,
      go: () => nav.scrollTo("review"),
    });
  if (decDue > 0)
    rows.push({
      label: `${decDue} decision${decDue > 1 ? "s" : ""} to resolve`,
      go: () => nav.scrollTo("review"),
    });
  if (taughtCount > 0) {
    rows.push({
      label: `${taughtCount} taught by AI — verify against a real source, then rebuild from memory`,
      go: () => nav.goToLibrary("notes"),
    });
  }
  if (rawCount > 0)
    rows.push({
      label: `${rawCount} raw note${rawCount > 1 ? "s" : ""} to research & rebuild`,
      go: () => nav.goToLibrary("notes"),
    });
  if (gapsOpen > 0)
    rows.push({
      label: `${gapsOpen} gap${gapsOpen > 1 ? "s" : ""} to close`,
      go: () => nav.goToLibrary("notes"),
    });

  return (
    <section style={{ order: 0, marginBottom: 4 }}>
      <div style={{ ...panel, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <Eyebrow>{rows.length ? "Still to do" : "All clear"}</Eyebrow>
          {rows.length === 0 ? (
            <span style={{ fontSize: 13, color: C.inkSoft }}>
              Nothing waiting — dump something or start a focus block.
            </span>
          ) : (
            rows.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={r.go}
                style={{
                  display: "block",
                  background: "transparent",
                  border: "none",
                  padding: "2px 0",
                  cursor: "pointer",
                  color: C.ink,
                  fontSize: 13,
                  textAlign: "left",
                }}
              >
                → {r.label}
              </button>
            ))
          )}
          {noticedFlag && (
            <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 6 }}>
              noticed: {noticedFlag}
            </div>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: 26,
              fontWeight: 800,
              color: streak > 0 ? C.accent : C.inkSoft,
              lineHeight: 1,
            }}
          >
            {streak}
          </div>
          <div style={{ ...mono, fontSize: 11, color: C.inkSoft }}>day streak</div>
        </div>
      </div>
    </section>
  );
}
