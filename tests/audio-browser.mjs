/** Run against a live Vite server: DECKROOM_URL=http://localhost:5180 node tests/audio-browser.mjs */
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const NativeAudioContext = window.AudioContext;
    window.AudioContext = class extends NativeAudioContext {
      constructor(options) {
        super({ ...options, sinkId: { type: "none" } });
      }
    };
  });
  page.on("pageerror", (e) => console.log("PAGE_ERROR", e.message));
  await page.goto(process.env.DECKROOM_URL || "http://localhost:5180");
  const result = await page.evaluate(async () => {
    const { engine } = await import("/src/audio/engine.ts");
    await engine.init();
    const ctx = engine.getContext();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const create = (f, rightGain = 1) => {
      const b = ctx.createBuffer(2, ctx.sampleRate * 8, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = b.getChannelData(ch);
        for (let i = 0; i < data.length; i++)
          data[i] =
            Math.sin((2 * Math.PI * f * i) / ctx.sampleRate) *
            0.2 *
            (ch ? rightGain : 1);
      }
      return b;
    };
    const track = (id, bpm) => ({
      id,
      title: id,
      artist: "Test",
      bpm,
      gridOffset: 0,
      cue: 0,
      hotCues: [],
      duration: 8,
    });
    const rms = () => {
      const a = engine.getAnalyser(),
        data = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((a, b) => a + b * b, 0) / data.length);
    };
    engine.setMixer({ master: 1, limiter: false, crossfader: 0 });
    await engine.loadDeck("A", track("a", 120), create(80, 0.25));
    engine.setChannel(0, { fader: 1, assignment: "THRU", low: 0 });
    engine.play("A");
    await wait(400);
    const clean = rms();
    const stereo = engine.getStereoAnalysers().map((a) => {
      const data = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((s, x) => s + x * x, 0) / data.length);
    });
    engine.setChannel(0, { low: -48 });
    await wait(350);
    const lowCut = rms();
    engine.setChannel(0, { low: 0 });
    engine.setEqMode("isolator");
    engine.setChannel(0, { low: 0, mid: 0, high: 0 });
    await wait(350);
    const isoFlat = rms();
    engine.setChannel(0, { low: -48, mid: -48, high: -48 });
    await wait(450);
    const isoKill = rms();
    engine.setEqMode("eq");
    engine.setChannel(0, { low: 0, mid: 0, high: 0 });
    engine.setChannel(0, { fader: 0, cue: true });
    await wait(350);
    const cueLeak = rms();
    await engine.startRecording();
    await wait(160);
    const cueTake = await engine.stopRecording();
    const cuePcm = new DataView(await cueTake.blob.arrayBuffer());
    let cueRecordingPeak = 0;
    for (let at = 44; at < cuePcm.byteLength; at += 2)
      cueRecordingPeak = Math.max(
        cueRecordingPeak,
        Math.abs(cuePcm.getInt16(at, true)),
      );
    engine.setChannel(0, { fader: 1, assignment: "A" });
    engine.setMixer({ crossfader: 1 });
    await wait(350);
    const crossLeak = rms();
    engine.setMixer({ crossfader: -1 });
    await wait(250);
    const crossOpen = rms();
    await engine.loadDeck("B", track("b", 128), create(330));
    await engine.loadDeck("C", track("c", 110), create(550));
    await engine.loadDeck("D", track("d", 140), create(770));
    for (let i = 0; i < 4; i++) {
      engine.setChannel(i, { fader: 0.7, assignment: "THRU" });
      engine.play(["A", "B", "C", "D"][i]);
    }
    await wait(350);
    const fourDecks = rms(),
      positions = ["A", "B", "C", "D"].map((id) => engine.getPosition(id));
    engine.setFx({
      enabled: true,
      type: "TRANS",
      target: 0,
      beats: 0.25,
      bpm: 120,
      auto: false,
      wet: 1,
    });
    const fxLevels = [[], []];
    for (let i = 0; i < 20; i++) {
      await wait(15);
      for (let c = 0; c < 2; c++) {
        const a = engine.getAnalyser(c),
          data = new Float32Array(a.fftSize);
        a.getFloatTimeDomainData(data);
        fxLevels[c].push(
          Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length),
        );
      }
    }
    engine.setFx({ enabled: false });
    engine.sync("B");
    await wait(250);
    const d = engine.getSnapshot().decks;
    const phase = (((engine.getPosition("A") / 0.5) % 1) + 1) % 1,
      phaseB = (((engine.getPosition("B") / (60 / 128)) % 1) + 1) % 1;
    await engine.startRecording("wav");
    await wait(300);
    engine.pauseRecording();
    await wait(100);
    engine.resumeRecording();
    await wait(200);
    const recording = await engine.stopRecording();
    const header = new DataView(await recording.blob.arrayBuffer());
    engine.scheduleCrossfade(-1, 1, 0.2);
    await wait(300);
    const fade = engine.getSnapshot().mixer.crossfader;
    engine.emergencyStop();
    await wait(300);
    const stopped = rms();
    const state = engine.getSnapshot();
    await engine.dispose();
    return {
      state: state.contextState,
      sampleRate: ctx.sampleRate,
      clean,
      stereo,
      lowCut,
      isoFlat,
      isoKill,
      cueLeak,
      cueRecordingPeak,
      fxLevels: fxLevels.map((values) => ({
        min: Math.min(...values),
        max: Math.max(...values),
      })),
      crossLeak,
      crossOpen,
      fourDecks,
      positions,
      syncBpm: d.B.bpm,
      syncRate: d.B.rate,
      phaseError: Math.min(
        Math.abs(phase - phaseB),
        1 - Math.abs(phase - phaseB),
      ),
      recording: {
        bytes: recording.blob.size,
        duration: recording.duration,
        sampleRate: header.getUint32(24, true),
      },
      fade,
      stopped,
    };
  });
  console.log("Measured audio", JSON.stringify(result, null, 2));
  assert.ok(
    result.stereo[0] / result.stereo[1] > 3.8,
    "master stereo meters must measure distinct left/right signals",
  );
  assert.equal(
    result.cueRecordingPeak,
    0,
    "headphone-only source must remain absent from captured PCM",
  );
  assert.ok(
    result.fxLevels[0].min < 0.01,
    "targeted TRANS effect must gate channel A",
  );
  assert.ok(
    result.fxLevels[1].min > 0.1,
    "channel B must remain unaffected by channel A effect",
  );
  assert.ok(
    result.isoFlat > result.clean * 0.8 && result.isoFlat < result.clean * 1.2,
    "isolator neutral response must preserve level",
  );
  assert.ok(result.isoKill < 0.00001, "isolator full kill must mute all bands");
  assert.ok(result.clean > 0.03, "deck source must reach master");
  assert.ok(result.lowCut < result.clean * 0.1, "LOW EQ must attenuate bass");
  assert.ok(result.cueLeak < 0.0001, "pre-fader cue must not leak into master");
  assert.ok(
    result.crossLeak < 0.0001,
    "crossfader must mute opposite assigned side",
  );
  assert.ok(result.crossOpen > 0.03, "crossfader must restore assigned source");
  assert.ok(result.fourDecks > 0.04, "four independent deck signals must mix");
  assert.ok(
    result.positions.every((position) => position > 0),
    "every transport must advance",
  );
  assert.equal(result.syncBpm, 120);
  assert.equal(result.syncRate, 120 / 128);
  assert.ok(
    result.phaseError < 0.03,
    "scheduled synchronization must align beat phase",
  );
  assert.ok(result.recording.bytes > 10000, "recording must contain real PCM");
  assert.ok(
    result.recording.duration > 0.35 && result.recording.duration < 0.65,
    "recording pause must exclude paused time",
  );
  assert.equal(result.recording.sampleRate, result.sampleRate);
  assert.equal(result.fade, 1);
  assert.ok(result.stopped < 0.0001, "emergency stop must silence all decks");
  console.log(
    "AudioWorklet browser smoke PASS",
    JSON.stringify(result, null, 2),
  );
} finally {
  await browser.close();
}
