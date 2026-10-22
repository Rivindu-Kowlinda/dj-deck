import { test, expect } from "./fixture";

test("stalled output is disclosed and clears after the audio clock recovers", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "ENABLE AUDIO", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "AUDIO ONLINE", exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    const { engine } = await import(
      performance
        .getEntriesByType("resource")
        .filter((entry) => entry.name.includes("/src/audio/engine.ts"))
        .at(-1)!.name
    );
    const context = engine.getContext();
    // Inject a device clock freeze, without replacing the audio graph or its DSP.
    Object.defineProperty(context, "currentTime", {
      value: context.currentTime,
      configurable: true,
    });
  });
  await expect(
    page.getByRole("button", { name: "CHECK OUTPUT", exact: true }),
  ).toBeVisible({ timeout: 5000 });
  await expect(page.locator(".error-banner")).toContainText(
    "audio output clock has stopped",
  );
  await page.evaluate(async () => {
    const { engine } = await import(
      performance
        .getEntriesByType("resource")
        .filter((entry) => entry.name.includes("/src/audio/engine.ts"))
        .at(-1)!.name
    );
    Reflect.deleteProperty(engine.getContext(), "currentTime");
  });
  await expect(
    page.getByRole("button", { name: "AUDIO ONLINE", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".error-banner")).toHaveCount(0);
});
