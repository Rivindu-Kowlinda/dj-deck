import { test, expect } from "./fixture";
test("workspace renders without overflow at target sizes and preserves playback across modes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.locator(".demo-button").click();
  await expect(
    page.locator(".deck").last().locator(".track-heading h2"),
  ).not.toHaveText("No track loaded");
  await page.evaluate(async () => {
    const { engine } = await import(
      performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/src/audio/engine.ts"))
        .at(-1)!.name
    );
    engine.play("A");
    engine.play("B");
  });
  for (const name of ["PERFORMANCE", "4 DECKS", "LIBRARY", "CLUB"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const state = await page.evaluate(async () => {
      const { engine } = await import(
        performance
          .getEntriesByType("resource")
          .filter((e) => e.name.includes("/src/audio/engine.ts"))
          .at(-1)!.name
      );
      return engine.getSnapshot();
    });
    expect(state.decks.A.playing).toBe(true);
    expect(state.decks.B.playing).toBe(true);
  }
  for (const size of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    if (size.width === 1440)
      await page.screenshot({
        path: "docs/screenshots/club-1440.png",
        fullPage: true,
      });
  }
  await page.evaluate(async () => {
    const { engine } = await import(
      performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/src/audio/engine.ts"))
        .at(-1)!.name
    );
    engine.emergencyStop();
  });
  expect(errors).toEqual([]);
});
test("settings edits, sampler, and recorder render and operate", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".demo-button").click();
  await expect(page.locator(".track-heading h2").first()).not.toHaveText(
    "No track loaded",
  );
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Keyboard", exact: true }).click();
  await expect(page.getByText("Deck A · Play / pause")).toBeVisible();
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.getByRole("button", { name: "SAMPLER", exact: true }).click();
  await page.getByLabel("Sampler pad track").selectOption({ index: 1 });
  await page.locator(".sample-pad").first().click();
  await expect(page.locator(".sample-pad").first()).toHaveClass(/playing/);
  await page.getByRole("button", { name: "Stop all", exact: true }).click();
  await page.getByRole("button", { name: "Close sampler" }).click();
  await page.getByRole("button", { name: "REC", exact: true }).click();
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Stop & save" })).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Stop & save" }).click();
  await expect(page.locator(".recording-history>div")).toHaveCount(1);
});
