import { test, expect } from "./fixture";
test.use({ skipSetup: false });

test("first session activates the real engine, selects four decks and stays dismissed", async ({
  page,
}) => {
  await page.goto("/");
  const setup = page.getByRole("dialog", { name: "Make yourself at home." });
  await expect(setup).toBeVisible();
  await setup.getByRole("button", { name: "ACTIVATE", exact: true }).click();
  await expect(
    setup.getByRole("button", { name: "AUDIO READY", exact: true }),
  ).toBeVisible();
  await setup.getByRole("radio", { name: /2 DECKS/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(setup.getByRole("radio", { name: /4 DECKS/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  const box = await setup.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(768);
  await page.screenshot({ path: "docs/screenshots/first-session.png" });
  await page.keyboard.press("Escape");
  await expect(setup).toHaveCount(0);
  await expect(page.locator(".deck")).toHaveCount(4);
  await page.reload();
  await expect(setup).toHaveCount(0);
  await expect(page.locator(".deck")).toHaveCount(4);
});
