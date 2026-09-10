import { beforeEach, describe, expect, it, vi } from "vitest";

import { book, chapter, item } from "@/test/fixtures";
import type { Book, ChatMessage, Item } from "@/types";

vi.mock("@/api/client", async (importOriginal) => {
  const actual: Record<string, unknown> = await importOriginal();
  return { ...actual, callClaude: vi.fn() };
});

import { callClaude } from "@/api/client";

import { runGapExtraction } from "./gaps";

const mockedCall = vi.mocked(callClaude);

describe("runGapExtraction — per-topic sorting (mocked API)", () => {
  const items = [
    item({ id: 1, text: "Note one" }),
    item({ id: 2, text: "Note two", gaps: [{ text: "old gap", done: true, ts: "t0" }] }),
  ];
  const books = [
    book({
      id: 5,
      chapters: [chapter({ id: 10, label: "Ch 1" }), chapter({ id: 11, label: "Ch 2" })],
    }),
  ];
  const msgList: ChatMessage[] = [
    { role: "user", content: "answer" },
    { role: "assistant", content: "verdict" },
  ];
  let persist: ReturnType<typeof vi.fn<(items: Item[]) => void>>;
  let persistBooks: ReturnType<typeof vi.fn<(books: Book[]) => void>>;

  beforeEach(() => {
    vi.clearAllMocks();
    persist = vi.fn();
    persistBooks = vi.fn();
  });

  const run = (topics: string[]) =>
    runGapExtraction({ msgList, source: null, topics, items, books, persist, persistBooks });

  it("sorts gaps onto the correct topics — notes and book chapters", async () => {
    mockedCall.mockResolvedValue(
      JSON.stringify([
        { key: "n2", gap: "gap for note two" },
        { key: "b10", gap: "gap for chapter one" },
        { key: "n2", gap: "second gap for note two" },
        { key: "n999", gap: "unknown key — must be dropped" },
      ]),
    );
    const msg = await run(["n1", "n2", "b10"]);
    expect(msg).toBe("✓ 3 gaps sorted across 2 topics — all due for review again");

    const savedItems = persist.mock.calls[0][0];
    const n1 = savedItems.find((i) => i.id === 1)!;
    const n2 = savedItems.find((i) => i.id === 2)!;
    expect(n1.gaps).toBeUndefined(); // topic in drill but no gaps → untouched
    expect(n2.gaps?.map((g) => g.text)).toEqual([
      "old gap",
      "gap for note two",
      "second gap for note two",
    ]);
    expect(n2.sr).toEqual({ idx: 0, due: 0 }); // knocked back and due immediately
    expect(n1.sr).toBeUndefined();

    const savedBooks = persistBooks.mock.calls[0][0];
    const ch10 = savedBooks[0].chapters.find((c) => c.id === 10)!;
    const ch11 = savedBooks[0].chapters.find((c) => c.id === 11)!;
    expect(ch10.gaps?.map((g) => g.text)).toEqual(["gap for chapter one"]);
    expect(ch10.sr).toEqual({ idx: 0, due: 0 });
    expect(ch11.gaps).toBeUndefined();
  });

  it("an empty extraction saves nothing", async () => {
    mockedCall.mockResolvedValue("[]");
    const msg = await run(["n1", "b10"]);
    expect(msg).toBe("No real gaps in this session — nothing saved");
    expect(persist).not.toHaveBeenCalled();
    expect(persistBooks).not.toHaveBeenCalled();
  });

  it("gaps that only name unknown topics save nothing", async () => {
    mockedCall.mockResolvedValue(JSON.stringify([{ key: "nX", gap: "misfiled" }]));
    const msg = await run(["n1", "b10"]);
    expect(msg).toBe("No real gaps in this session — nothing saved");
    expect(persist).not.toHaveBeenCalled();
    expect(persistBooks).not.toHaveBeenCalled();
  });

  it("single-topic (quiz) path: empty extraction saves nothing there too", async () => {
    mockedCall.mockResolvedValue("[]");
    const msg = await runGapExtraction({
      msgList,
      source: "n1",
      topics: [],
      items,
      books,
      persist,
      persistBooks,
    });
    expect(msg).toBe("No real gaps in this session — nothing saved");
    expect(persist).not.toHaveBeenCalled();
    expect(persistBooks).not.toHaveBeenCalled();
  });

  it("single-topic path pins gaps to the source note and resets its clock", async () => {
    mockedCall.mockResolvedValue(JSON.stringify(["mechanism: certainty vs severity"]));
    const msg = await runGapExtraction({
      msgList,
      source: "n1",
      topics: [],
      items,
      books,
      persist,
      persistBooks,
    });
    expect(msg).toBe("✓ 1 gap pinned to the topic — it's due for review again");
    const saved = persist.mock.calls[0][0].find((i) => i.id === 1)!;
    expect(saved.gaps?.map((g) => g.text)).toEqual(["mechanism: certainty vs severity"]);
    expect(saved.sr).toEqual({ idx: 0, due: 0 });
  });
});
