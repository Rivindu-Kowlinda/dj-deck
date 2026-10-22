import { test as base } from "@playwright/test";
export { expect } from "@playwright/test";

// Real native Web Audio rendering, detached from the host's physical sound card.
// This keeps signal/timing tests reliable when macOS output is disconnected or busy.
export const test = base.extend<{ silentAudio: void; skipSetup: boolean }>({
  skipSetup: [true, { option: true }],
  silentAudio: [
    async ({ page, skipSetup }, use) => {
      await page.addInitScript((skipSetup) => {
        if (skipSetup)
          localStorage.setItem("deckroom.setup.dismissed.v1", "true");
        const NativeAudioContext = window.AudioContext;
        window.AudioContext = class extends NativeAudioContext {
          constructor(options?: AudioContextOptions) {
            super({
              ...options,
              sinkId: { type: "none" },
            } as AudioContextOptions);
          }
        };
      }, skipSetup);
      await use();
    },
    { auto: true },
  ],
});
