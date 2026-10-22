/** Run against npm run preview -- --port 5181 --strictPort after npm run build. */
import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem("deckroom.setup.dismissed.v1", "true");
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options) {
        super({ ...options, sinkId: { type: "none" } });
      }
    };
  });
  await page.goto(
    process.env.DECKROOM_PRODUCTION_URL || "http://localhost:5181",
  );
  await expect(
    page.locator('meta[http-equiv="Content-Security-Policy"]'),
  ).toHaveCount(1);
  await page.locator(".demo-button").click();
  await expect(page.locator(".deck-b h2")).toHaveText("Concrete Pulse", {
    timeout: 60000,
  });
  await page.getByRole("button", { name: "Deck A play", exact: true }).click();
  await page.getByRole("button", { name: "Deck B play", exact: true }).click();
  await expect(
    page.getByRole("img", { name: /^Master level .*dBFS/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "REC", exact: true }).click();
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await page
    .locator('[data-channel="1"]')
    .getByRole("slider", { name: "LOW", exact: true })
    .press("ArrowDown");
  await page
    .getByRole("slider", { name: "Crossfader", exact: true })
    .press("ArrowRight");
  await page.waitForTimeout(650);
  await page.getByRole("button", { name: "Stop & save", exact: true }).click();
  await expect(page.locator(".recording-history>div")).toHaveCount(1);
  const downloadPromise = page.waitForEvent("download");
  await page
    .locator(".recording-history")
    .getByRole("button", { name: /^Download/ })
    .click();
  const download = await downloadPromise;
  const pcm = await readFile(await download.path());
  assert.equal(pcm.toString("ascii", 0, 4), "RIFF");
  assert.ok(pcm.length > 40000, "download contains actual recorded PCM");
  let peak = 0;
  for (let at = 44; at < pcm.length; at += 2)
    peak = Math.max(peak, Math.abs(pcm.readInt16LE(at)));
  assert.ok(
    peak > 1000,
    "two-deck performance is audible in the downloaded PCM",
  );
  await page
    .getByRole("button", { name: "Close recorder", exact: true })
    .click();
  await page.screenshot({
    path: "docs/screenshots/production-club.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Deck A pause", exact: true }).click();
  await page.getByRole("button", { name: "Deck B pause", exact: true }).click();
  assert.deepEqual(errors, [], "production build has no runtime or CSP errors");
  console.log("Production bundle PASS", {
    wavBytes: pcm.length,
    pcmPeak: peak,
    runtimeErrors: errors.length,
  });
} finally {
  await browser.close();
}
