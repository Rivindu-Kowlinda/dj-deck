import { test, expect } from "./fixture";
async function engineState(page: import("@playwright/test").Page) {
  return page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("/src/audio/engine.ts"))
      .at(-1)!.name;
    return (await import(url)).engine.getSnapshot();
  });
}
test("physical controls change real deck state, jog position, looping and persistent cues", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".demo-button").click();
  await expect(page.locator(".deck-b h2")).toHaveText("Concrete Pulse", {
    timeout: 60000,
  });
  const cueButton = page.getByRole("button", {
    name: "Deck A cue hold to preview",
  });
  await cueButton.focus();
  await page.keyboard.down("Space");
  await expect
    .poll(async () => (await engineState(page)).decks.A.playing)
    .toBe(true);
  await page.keyboard.up("Space");
  await expect
    .poll(async () => (await engineState(page)).decks.A.playing)
    .toBe(false);
  const cross = page.getByRole("slider", { name: "Crossfader", exact: true });
  await expect(cross).toHaveAttribute("aria-orientation", "horizontal");
  await cross.press("Home");
  expect((await engineState(page)).mixer.crossfader).toBe(-1);
  await cross.dblclick();
  expect((await engineState(page)).mixer.crossfader).toBe(0);
  const low = page
    .locator('[data-channel="1"]')
    .getByRole("slider", { name: "LOW", exact: true });
  await low.press("Home");
  expect((await engineState(page)).mixer.channels[0].low).toBe(-48);
  await low.dblclick();
  expect((await engineState(page)).mixer.channels[0].low).toBe(0);
  await page.getByRole("slider", { name: "Deck A tempo" }).press("ArrowUp");
  expect((await engineState(page)).decks.A.rate).not.toBe(1);
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("/src/audio/engine.ts"))
      .at(-1)!.name;
    const { engine } = await import(url);
    engine.setRate("A", 1);
    engine.seek("A", 10);
  });
  const wheel = page.getByRole("slider", { name: "Deck A jog wheel" }),
    box = (await wheel.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.5);
  await page.mouse.down();
  // A real-time arc allows the worklet to render each scratch velocity.
  for (let step = 1; step <= 8; step++) {
    const angle = ((step / 8) * Math.PI) / 2;
    await page.mouse.move(
      box.x + box.width * (0.5 + 0.35 * Math.cos(angle)),
      box.y + box.height * (0.5 + 0.35 * Math.sin(angle)),
    );
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await engineState(page)).decks.A.position - 10))
    .toBeGreaterThan(0.01);
  await page.locator(".deck-a .hotcue-pad").first().click();
  const cue = (await engineState(page)).decks.A.hotCues[0];
  expect(cue).not.toBeNull();
  await page.getByRole("button", { name: "Prepare deck A" }).click();
  await page.getByLabel("Quantize beat division").selectOption("0.25");
  expect((await engineState(page)).decks.A.quantizeDivision).toBe(0.25);
  await page.getByRole("button", { name: "Close preparation" }).click();
  await page.locator(".deck-a .loop-value").click();
  const loop = (await engineState(page)).decks.A.loop;
  expect(loop.active).toBe(true);
  expect(loop.end - loop.start).toBeCloseTo((4 * 60) / 124, 3);
  await page.locator(".deck-a .play-button").click();
  await page.waitForTimeout(2250);
  const played = (await engineState(page)).decks.A;
  expect(played.playing).toBe(true);
  expect(played.position).toBeGreaterThanOrEqual(loop.start);
  expect(played.position).toBeLessThan(loop.end);
  await page.locator(".deck-a .play-button").click();
  await page.reload();
  await page.locator(".demo-button").click();
  await expect(page.locator(".deck-a .hotcue-pad").first()).toHaveClass(
    /is-set/,
  );
  expect((await engineState(page)).decks.A.hotCues[0]).toEqual(cue);
});
test("smart playlist rules and harmonic filtering use real imported track data", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".demo-button").click();
  await expect(page.locator(".deck-b h2")).toHaveText("Concrete Pulse", {
    timeout: 60000,
  });
  await page
    .getByRole("button", { name: "Create smart playlist", exact: true })
    .click();
  await page.getByLabel("Playlist name").fill("Fast selections");
  await page.getByLabel("Minimum BPM", { exact: true }).fill("128");
  await page.getByRole("button", { name: "Save smart playlist" }).click();
  await expect(
    page.locator('.library-table tbody tr[draggable="true"]'),
  ).toHaveCount(2);
  await page.getByRole("button", { name: /All tracks/ }).click();
  await page
    .getByRole("button", { name: "Toggle harmonic mixing assistant" })
    .click();
  await page
    .getByRole("button", { name: "Use 9A as harmonic reference", exact: true })
    .click();
  await page.getByLabel("Filter compatible keys").check();
  await expect(page.locator(".library-harmonic-panel")).toContainText(
    "9A → 9A · 9B · 8A · 10A",
  );
});
