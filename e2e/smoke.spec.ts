import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke coverage of the flows that need no API key: capture, rebuild, the
 * review queue, books, the decision journal, settings and persistence.
 */

const enterApp = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Dive in" }).click();
  await expect(page.getByRole("button", { name: "01 Today" })).toBeVisible();
};

const capture = async (page: Page, text: string) => {
  await page.getByLabel("Quick capture").fill(text);
  await page.getByRole("button", { name: "Dump it" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
};

test.describe("shell", () => {
  test("lands on the orb and dives into Today", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /DEBRIEF/ }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Talk to the assistant" })).toBeVisible();
    await page.getByRole("button", { name: "Dive in" }).click();
    await expect(page.getByText("Quick capture — no organising, no formatting")).toBeVisible();
    await expect(page.getByText("How Debrief works")).toBeVisible();
  });

  test("every tab renders", async ({ page }) => {
    await enterApp(page);
    await page.getByRole("button", { name: "02 Debrief" }).click();
    await expect(
      page.getByText("Live debrief — it only asks. You do the explaining."),
    ).toBeVisible();
    await page.getByRole("button", { name: "03 Library" }).click();
    await expect(
      page.getByText("Everything you've saved — notes, recaps, debrief chats"),
    ).toBeVisible();
    await page.getByRole("button", { name: "04 Progress" }).click();
    await expect(page.getByText(/Your stats will appear/)).toBeVisible();
  });

  test("settings are reachable before any data exists", async ({ page }) => {
    await enterApp(page);
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    // Every access route is one toggle away, whatever the build defaults to.
    await page.getByRole("button", { name: "free provider" }).click();
    await expect(page.getByLabel("Provider API key")).toBeVisible();
    await page.getByRole("button", { name: "my Claude key" }).click();
    await expect(page.getByLabel("Anthropic API key")).toBeVisible();
    await expect(page.getByRole("button", { name: /export backup/ })).toBeVisible();
  });

  test("the landing points a new user at AI access and the link lands on the key field", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Set it up/ }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    const firstField = page.locator("#access-input");
    await expect(firstField).toBeVisible();
    // Auto-focus is desktop-only: on touch devices it would pop the keyboard open.
    if (test.info().project.name === "desktop") await expect(firstField).toBeFocused();
  });

  test("theme toggle flips the document theme and persists", async ({ page }) => {
    await enterApp(page);
    await page.getByRole("button", { name: "☾ dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
});

test.describe("capture → rebuild → review", () => {
  test("a capture lands in the inbox and survives a reload", async ({ page }) => {
    await enterApp(page);
    await capture(page, "Routine activity theory: offender, target, no guardian");
    await expect(page.getByText("raw — research it, then rebuild")).toBeVisible();
    await expect(page.getByText("1 raw note to research & rebuild")).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Dive in" }).click();
    await expect(
      page.getByText("Routine activity theory: offender, target, no guardian"),
    ).toBeVisible();
  });

  test("rebuilding a note schedules its first review", async ({ page }) => {
    await enterApp(page);
    await capture(page, "Deterrence depends on certainty more than severity");

    // Raw notes are never reviewable.
    await expect(page.getByText("Review — nothing due, you're clear")).toBeVisible();

    await page.getByRole("button", { name: "Rebuild", exact: true }).click();
    await expect(page.getByText(/Rebuild — from memory/)).toBeVisible();
    await page
      .getByLabel("Your rebuild")
      .fill("Certainty of being caught deters more than harsh sentences do.");
    await page.getByRole("button", { name: "Done — reveal my original note" }).click();
    await expect(page.getByText("Original note — check yourself")).toBeVisible();
    await page.getByRole("button", { name: "Save rebuild", exact: true }).click();

    // Back on Today: the note is rebuilt and sits in the scheduled list, due tomorrow.
    await page.getByRole("button", { name: "01 Today" }).click();
    await expect(page.getByText("✓ rebuilt")).toBeVisible();
    await expect(page.getByText("Scheduled — coming back later")).toBeVisible();
    await expect(page.getByText("1d", { exact: true })).toBeVisible();
  });

  test("a decision is logged with its horizon and shown in the Library", async ({ page }) => {
    await enterApp(page);
    await page
      .getByLabel("Quick capture")
      .fill("Take the security consulting placement over the research post");
    await page.getByRole("button", { name: "⚖ log a decision" }).click();
    await page
      .getByLabel("Expected outcome")
      .fill("I'll learn more about physical security in six months than a year of reading.");
    await page.getByRole("button", { name: "1w" }).click();
    await page.getByRole("button", { name: /Log decision — face it in 7d/ }).click();

    await expect(
      page.getByText("1 decision to resolve").or(page.getByText("Scheduled — coming back later")),
    ).toBeVisible();
    await page.getByRole("button", { name: "03 Library" }).click();
    await expect(page.getByText("decisions ⚖")).toBeVisible();
    await expect(page.getByText(/Take the security consulting placement/)).toBeVisible();
  });
});

test.describe("books", () => {
  test("a manual book with a chapter recap enters the review ladder", async ({ page }) => {
    await enterApp(page);
    await page.getByRole("button", { name: "03 Library" }).click();
    await page.getByRole("button", { name: "books", exact: true }).click();
    await page.getByLabel("Book title").fill("Thinking, Fast and Slow");
    await page.getByLabel("Author").fill("Daniel Kahneman");
    await page.getByRole("button", { name: "add manually" }).click();
    await expect(page.getByRole("heading", { name: "Thinking, Fast and Slow" })).toBeVisible();

    await page.getByLabel("Chapter label").fill("Chapter 1");
    await page
      .getByLabel("Chapter recap")
      .fill("Two systems: one fast and intuitive, one slow and deliberate.");
    await page.getByRole("button", { name: "Save recap" }).click();
    await expect(
      page.getByText("Checkpoint — drill the last recap before moving on?"),
    ).toBeVisible();
    await expect(page.getByText("▶ The story so far — in your words")).toBeVisible();

    await page.getByRole("button", { name: "01 Today" }).click();
    await expect(page.getByText("Thinking, Fast and Slow — Chapter 1")).toBeVisible();
  });
});

test.describe("library", () => {
  test("search narrows the archive and topics group notes", async ({ page }) => {
    await enterApp(page);
    await capture(page, "Broken windows theory");
    await capture(page, "Situational crime prevention");
    await page.getByRole("button", { name: "03 Library" }).click();
    await expect(page.getByText("unsorted notes")).toBeVisible();

    await page.getByLabel("Search the library").fill("broken");
    // The match appears both as a suggestion and as the surviving entry card.
    await expect(page.getByText("Broken windows theory").first()).toBeVisible();
    await expect(page.getByText("Situational crime prevention")).toHaveCount(0);
  });
});

test.describe("backup", () => {
  test("export produces a JSON file with every collection", async ({ page }) => {
    await enterApp(page);
    await capture(page, "Export me");
    await page.getByRole("button", { name: "Settings" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /export backup/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^debrief-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const body = JSON.parse((await (await file.createReadStream()).toArray()).join("")) as Record<
      string,
      unknown
    >;
    for (const key of ["items", "books", "sessions", "links", "focusLog", "exams"]) {
      expect(Array.isArray(body[key]), key).toBe(true);
    }
    expect((body.items as unknown[]).length).toBe(1);
  });
});
