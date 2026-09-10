import { describe, expect, it } from "vitest";

import { DAY } from "@/lib/dates";
import { item, rawItem, review } from "@/test/fixtures";
import type { Flag } from "@/types";

import { FLAG_RULES, computeFlags, pickSpokenFlag } from "./flags";

describe("computeFlags — proactive flags from stored data only", () => {
  const now = Date.UTC(2026, 7, 20, 12);
  const inDays = (n: number) => new Date(now + n * DAY).toISOString();

  it("exam ≤10 days with an assigned note below SR level 3 → fragile flag, weakest note named", () => {
    const exams = [{ id: 1, name: "Crime Science exam", date: inDays(5) }];
    const items = [
      item({ id: 10, text: "Routine activity theory", examId: 1, sr: { idx: 1, due: 0 } }),
      item({ id: 11, text: "Broken windows", examId: 1, sr: { idx: 4, due: 0 } }), // above threshold
    ];
    const f = computeFlags({ items, exams, now });
    expect(f[0].id).toBe("exam:1:10");
    expect(f[0].text).toBe(
      "your Crime Science exam is in 5 days and Routine activity theory is still fragile",
    );
  });

  it("exam outside the window, or all notes at level ≥3, produces no exam flag", () => {
    const items = [item({ id: 10, text: "X", examId: 1, sr: { idx: 1, due: 0 } })];
    expect(computeFlags({ items, exams: [{ id: 1, name: "E", date: inDays(11) }], now })).toEqual(
      [],
    );
    const solid = [item({ id: 10, text: "X", examId: 1, sr: { idx: 3, due: 0 } })];
    expect(
      computeFlags({ items: solid, exams: [{ id: 1, name: "E", date: inDays(2) }], now }),
    ).toEqual([]);
  });

  it("topic asked ≥3 times (tutor Q-lines + research map + Q: capture), never rebuilt → asked flag", () => {
    const items = [
      rawItem({ id: 1, text: "Bayes theorem\nQ: explain bayes\nQ: why the prior", taught: true }), // 2 asks
      rawItem({ id: 2, text: "bayes theorem\n\n▸ Some paper — label", researchMap: true }), // +1
    ];
    const f = computeFlags({ items, exams: [], now });
    expect(f).toHaveLength(1);
    expect(f[0].id).toBe("asked:bayes theorem");
    expect(f[0].text).toBe("third time on Bayes theorem — still not rebuilt");
    // rebuilding clears it
    const rebuilt = items.map((i) => item({ ...i, status: "rebuilt", rebuild: "mine" }));
    expect(computeFlags({ items: rebuilt, exams: [], now })).toEqual([]);
  });

  it("calibration: last 10 predictions with confidence ≥30 points ahead of recall → flag; partial window never flags", () => {
    const mk = (n: number, pred: boolean, ok: boolean) =>
      Array.from({ length: n }, (_, i) =>
        review({ pred, ok, ts: new Date(now - i * 1000).toISOString() }),
      );
    // 10 predicted-yes, only 4 right: confidence 100 vs recall 40
    const items = [
      item({
        id: 1,
        sr: { idx: 2, due: 0 },
        reviews: [...mk(4, true, true), ...mk(6, true, false)],
      }),
    ];
    expect(computeFlags({ items, exams: [], now }).map((f) => f.id)).toEqual(["calib"]);
    const partial = [item({ id: 1, sr: { idx: 2, due: 0 }, reviews: mk(9, true, false) })];
    expect(computeFlags({ items: partial, exams: [], now })).toEqual([]);
    const calibrated = [
      item({
        id: 1,
        sr: { idx: 2, due: 0 },
        reviews: [...mk(7, true, true), ...mk(3, false, false)],
      }),
    ];
    expect(computeFlags({ items: calibrated, exams: [], now })).toEqual([]);
  });

  it("priority order is exam > asked > calibration", () => {
    const items = [
      item({
        id: 10,
        text: "Fragile topic",
        examId: 1,
        sr: { idx: 0, due: 0 },
        reviews: Array.from({ length: 10 }, (_, i) =>
          review({ pred: true, ok: false, ts: new Date(now - i).toISOString() }),
        ),
      }),
      rawItem({ id: 2, text: "Osmosis\nQ: a\nQ: b\nQ: c", taught: true }),
    ];
    const f = computeFlags({ items, exams: [{ id: 1, name: "Bio", date: inDays(3) }], now });
    expect(f.map((x) => x.id.split(":")[0])).toEqual(["exam", "asked", "calib"]);
  });
});

describe("pickSpokenFlag — one per day, cooldown per flag", () => {
  const flags: Flag[] = [
    { id: "a", text: "A" },
    { id: "b", text: "B" },
  ];

  it("returns the top flag when nothing has been spoken", () => {
    expect(pickSpokenFlag(flags, { spokenDay: "", history: {} }, "2026-8-20")?.id).toBe("a");
  });

  it("speaks at most one flag per day", () => {
    expect(
      pickSpokenFlag(flags, { spokenDay: "2026-8-20", history: { a: "2026-8-20" } }, "2026-8-20"),
    ).toBeNull();
  });

  it("skips a flag spoken within the cooldown and falls through to the next", () => {
    expect(
      pickSpokenFlag(flags, { spokenDay: "2026-8-19", history: { a: "2026-8-19" } }, "2026-8-20")
        ?.id,
    ).toBe("b");
    expect(
      pickSpokenFlag(flags, { spokenDay: "2026-8-17", history: { a: "2026-8-17" } }, "2026-8-20")
        ?.id,
    ).toBe("a"); // 3 days → eligible again
    expect(FLAG_RULES.REPEAT_COOLDOWN_DAYS).toBe(3);
  });
});
