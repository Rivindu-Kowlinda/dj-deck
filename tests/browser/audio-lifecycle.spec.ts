import { test, expect } from "./fixture";
import type { Page } from "@playwright/test";

declare global {
  interface Window {
    __audioLifecycle: {
      engine: any;
      load: (id: string, bpm?: number) => Promise<void>;
      rms: () => number;
    };
  }
}

async function prepare(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "ENABLE AUDIO", exact: true }).click();
  await page.evaluate(async () => {
    // Import the same module instance as the application, including Vite's HMR URL.
    const url = performance
      .getEntriesByType("resource")
      .filter((entry) => entry.name.includes("/src/audio/engine.ts"))
      .at(-1)!.name;
    const { engine } = await import(url);
    await engine.init();
    const context = engine.getContext() as AudioContext;
    engine.setMixer({ master: 1, limiter: false });
    for (let index = 0; index < 4; index++)
      engine.setChannel(index, {
        fader: index === 0 ? 1 : 0,
        assignment: "THRU",
        color: 0,
      });
    window.__audioLifecycle = {
      engine,
      load: async (id, bpm = 120) => {
        const buffer = context.createBuffer(
          2,
          context.sampleRate * 12,
          context.sampleRate,
        );
        for (let ch = 0; ch < 2; ch++) {
          const samples = buffer.getChannelData(ch);
          for (let i = 0; i < samples.length; i++)
            samples[i] =
              Math.sin((2 * Math.PI * 220 * i) / context.sampleRate) * 0.25;
        }
        await engine.loadDeck(
          id,
          {
            id: `lifecycle-${id}`,
            title: `Lifecycle ${id}`,
            artist: "Original test signal",
            bpm,
            gridOffset: 0,
            cue: 0,
            hotCues: [],
            duration: 12,
          },
          buffer,
        );
      },
      rms: () => {
        const analyser = engine.getAnalyser();
        const samples = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(samples);
        return Math.sqrt(
          samples.reduce((sum, sample) => sum + sample * sample, 0) /
            samples.length,
        );
      },
    };
  });
}

test.beforeEach(async ({ page }) => prepare(page));

test("quantized and manually selected loops enter at the loop start from outside the range", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { engine, load } = window.__audioLifecycle;
    await load("A");
    engine.seek("A", 1.9);
    engine.setLoop("A", 4);
    await new Promise((resolve) => setTimeout(resolve, 90));
    const automatic = {
      loop: engine.getSnapshot().decks.A.loop,
      position: engine.getPosition("A"),
    };
    engine.exitLoop("A");
    engine.seek("A", 5);
    engine.setLoopRange("A", 2, 4);
    await new Promise((resolve) => setTimeout(resolve, 90));
    return { automatic, manual: engine.getPosition("A") };
  });
  expect(result.automatic.loop).toEqual({ start: 2, end: 4, active: true });
  expect(result.automatic.position).toBeCloseTo(2, 5);
  expect(result.manual).toBeCloseTo(2, 5);
});

test("sync rejects impossible tempo ratios and reverse on either deck without claiming alignment", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { engine, load } = window.__audioLifecycle;
    await load("A", 300);
    await load("B", 30);
    engine.setMasterDeck("A");
    engine.sync("B");
    const outside = {
      deck: engine.getSnapshot().decks.B,
      error: engine.getSnapshot().error,
    };
    engine.setBeatgrid("A", 120, 0);
    engine.setBeatgrid("B", 128, 0);
    engine.clearError();
    engine.setDeck("B", { reverse: true });
    engine.sync("B");
    const slaveReverse = {
      sync: engine.getSnapshot().decks.B.sync,
      error: engine.getSnapshot().error,
    };
    engine.setDeck("B", { reverse: false });
    engine.setDeck("A", { reverse: true });
    engine.clearError();
    engine.sync("B");
    const masterReverse = {
      sync: engine.getSnapshot().decks.B.sync,
      error: engine.getSnapshot().error,
    };
    engine.setDeck("A", { reverse: false });
    engine.clearError();
    engine.sync("B");
    const valid = {
      sync: engine.getSnapshot().decks.B.sync,
      rate: engine.getSnapshot().decks.B.rate,
    };
    // Let the sample-clock command commit before exercising the manual override.
    await new Promise((resolve) => setTimeout(resolve, 80));
    engine.seek("B", 1);
    return {
      outside,
      slaveReverse,
      masterReverse,
      valid,
      manualSync: engine.getSnapshot().decks.B.sync,
    };
  });
  expect(result.outside.deck.sync).toBe(false);
  expect(result.outside.deck.rate).toBe(1);
  expect(result.outside.error).toContain("exceeds the playback tempo range");
  for (const reversed of [result.slaveReverse, result.masterReverse]) {
    expect(reversed.sync).toBe(false);
    expect(reversed.error).toContain("Turn reverse off");
  }
  expect(result.valid.sync).toBe(true);
  expect(result.valid.rate).toBeCloseTo(120 / 128, 8);
  expect(result.manualSync).toBe(false);
});

test("emergency stop remains silent when mixer settings change while noise FX is generating signal", async ({
  page,
}) => {
  await page.evaluate(() => {
    const { engine } = window.__audioLifecycle;
    engine.setMixer({ colorFx: "NOISE" });
    engine.setChannel(0, { color: 0.8, fader: 1 });
  });
  await expect
    .poll(() => page.evaluate(() => window.__audioLifecycle.rms()))
    .toBeGreaterThan(0.001);
  await page.evaluate(() => {
    const { engine } = window.__audioLifecycle;
    engine.emergencyStop();
    engine.setMixer({ cueMix: 0.6, limiter: false, master: 1 });
  });
  await expect
    .poll(() => page.evaluate(() => window.__audioLifecycle.rms()))
    .toBeLessThan(0.000001);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__audioLifecycle.rms())).toBeLessThan(
    0.000001,
  );
});

test("concurrent recording starts create one capture session and preserve real PCM", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { engine, load } = window.__audioLifecycle;
    await load("A");
    engine.play("A");
    const port = engine.recorder.port as MessagePort;
    const original = port.postMessage.bind(port);
    let starts = 0;
    // Observe messages to the real worklet; the DSP and recording are not replaced.
    port.postMessage = ((
      message: { type: string },
      transfer?: Transferable[],
    ) => {
      if (message.type === "start") starts++;
      original(message, transfer || []);
    }) as typeof port.postMessage;
    try {
      await Promise.all([
        engine.startRecording("wav"),
        engine.startRecording("wav"),
        engine.startRecording("wav"),
      ]);
    } finally {
      port.postMessage = original;
    }
    await new Promise((resolve) => setTimeout(resolve, 260));
    const take = await engine.stopRecording();
    const view = new DataView(await take.blob.arrayBuffer());
    let peak = 0;
    for (let at = 44; at < view.byteLength; at += 2)
      peak = Math.max(peak, Math.abs(view.getInt16(at, true)));
    return {
      starts,
      bytes: take.blob.size,
      duration: take.duration,
      peak,
      state: engine.getSnapshot().recording,
    };
  });
  expect(result.starts).toBe(1);
  expect(result.bytes).toBeGreaterThan(10000);
  expect(result.duration).toBeGreaterThan(0.15);
  expect(result.peak).toBeGreaterThan(1000);
  expect(result.state).toBe("inactive");
});

test("WAV worker failure retains captured PCM and Stop & Save can retry the complete take", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { engine, load } = window.__audioLifecycle;
    await load("A");
    engine.play("A");
    await engine.startRecording("wav");
    await new Promise((resolve) => setTimeout(resolve, 270));
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      private failWav: boolean;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.failWav = String(url).includes("wav-worker");
      }
      postMessage(
        message: unknown,
        options?: Transferable[] | StructuredSerializeOptions,
      ) {
        if (this.failWav)
          queueMicrotask(() =>
            this.dispatchEvent(
              new ErrorEvent("error", {
                message: "Injected WAV encoder failure",
              }),
            ),
          );
        else if (Array.isArray(options)) super.postMessage(message, options);
        else super.postMessage(message, options);
      }
    };
    let failure = "";
    try {
      await engine.stopRecording();
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    } finally {
      window.Worker = NativeWorker;
    }
    const failedState = engine.getSnapshot().recording;
    const capturedFrames = engine.recordingFrames as number;
    const retainedFrames = engine.chunks.reduce(
      (sum: number, chunk: { left: Float32Array }) => sum + chunk.left.length,
      0,
    );
    const take = await engine.stopRecording();
    const pcm = new DataView(await take.blob.arrayBuffer());
    let peak = 0;
    for (let at = 44; at < pcm.byteLength; at += 2)
      peak = Math.max(peak, Math.abs(pcm.getInt16(at, true)));
    return {
      failure,
      failedState,
      capturedFrames,
      retainedFrames,
      bytes: take.blob.size,
      peak,
      state: engine.getSnapshot().recording,
    };
  });
  expect(result.failure).toContain("Injected WAV encoder failure");
  expect(result.failedState).toBe("paused");
  expect(result.capturedFrames).toBeGreaterThan(6000);
  expect(result.retainedFrames).toBe(result.capturedFrames);
  expect(result.bytes).toBe(44 + result.capturedFrames * 4);
  expect(result.peak).toBeGreaterThan(1000);
  expect(result.state).toBe("inactive");
});

test("missing recording stop acknowledgement times out and exports already received PCM", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { engine, load } = window.__audioLifecycle;
    await load("A");
    engine.play("A");
    await engine.startRecording("wav");
    await new Promise((resolve) => setTimeout(resolve, 290));
    const port = engine.recorder.port as MessagePort;
    const original = port.onmessage;
    // Drop only the acknowledgement; real PCM chunks and audio processing continue.
    port.onmessage = function (event: MessageEvent) {
      if (event.data.type !== "stopped") original?.call(port, event);
    };
    const before = performance.now();
    let take;
    try {
      take = await engine.stopRecording();
    } finally {
      port.onmessage = original;
    }
    return {
      elapsed: performance.now() - before,
      bytes: take.blob.size,
      duration: take.duration,
      error: engine.getSnapshot().error,
      state: engine.getSnapshot().recording,
    };
  });
  expect(result.elapsed).toBeGreaterThanOrEqual(1400);
  expect(result.elapsed).toBeLessThan(4500);
  expect(result.bytes).toBeGreaterThan(10000);
  expect(result.duration).toBeGreaterThan(0.15);
  expect(result.error).toContain("did not acknowledge recording stop");
  expect(result.state).toBe("inactive");
});
