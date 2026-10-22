import { DECK_IDS } from "../types";
import type {
  DeckId,
  DeckState,
  ChannelState,
  MixerState,
  EngineSnapshot,
  Track,
  CuePoint,
  Recording,
} from "../types";
import { clamp, crossfaderGain, quantizePosition, syncPosition } from "./math";

type DeckRuntime = {
  node: AudioWorkletNode;
  time: number;
  position: number;
  commandAt: number;
  scratching: boolean;
  jogTime: number;
  loadToken: number;
  loadResolve?: () => void;
  loadReject?: (error: Error) => void;
  nudgeTimer?: ReturnType<typeof setTimeout>;
  cueHeld: boolean;
  reverseSlip?: { position: number; time: number };
};
type ChannelNodes = {
  input: GainNode;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
  color: AudioWorkletNode;
  fx: AudioWorkletNode;
  analyser: AnalyserNode;
  cue: GainNode;
  fader: GainNode;
  cross: GainNode;
  stereo: [AnalyserNode, AnalyserNode];
  eqRoute: GainNode;
  isoRoute: GainNode;
  isoBands: [GainNode, GainNode, GainNode];
};
const makeDeck = (id: DeckId): DeckState => ({
  id,
  trackId: null,
  playing: false,
  position: 0,
  duration: 0,
  rate: 1,
  bpm: 0,
  originalBpm: 0,
  gridOffset: 0,
  keyLock: true,
  pitch: 0,
  reverse: false,
  slip: false,
  vinyl: true,
  quantize: true,
  quantizeDivision: 1,
  sync: false,
  cue: 0,
  loop: null,
  loopBeats: 4,
  tempoRange: 16,
  startTime: 0,
  stopTime: 0,
  loading: false,
  hotCues: Array(16).fill(null),
});
const defaultMixer = (): MixerState => ({
  channels: DECK_IDS.map((source, i) => ({
    source,
    trim: 1,
    high: 0,
    mid: 0,
    low: 0,
    color: 0,
    fader: i < 2 ? 0.8 : 0,
    cue: false,
    mute: false,
    assignment: i % 2 === 0 ? "A" : "B",
  })),
  crossfader: 0,
  curve: "equal-power",
  hamster: false,
  master: 0.8,
  cueVolume: 0.7,
  cueMix: 0,
  colorFx: "FILTER",
  limiter: true,
  fx: {
    type: "ECHO",
    target: "master",
    beats: 0.5,
    wet: 0.35,
    enabled: false,
    bpm: 120,
    auto: true,
  },
});
const base = import.meta.env.BASE_URL;
const stalledOutputMessage =
  "The audio output clock has stopped. Check your system audio device and select an available master output in Settings. Playback and recording cannot advance until the device recovers.";

/** Audio graph owner. React only subscribes to immutable snapshots; it never clocks audio. */
export class AudioEngine {
  private context: AudioContext | null = null;
  private initPromise: Promise<void> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | undefined;
  private listeners = new Set<() => void>();
  private state: EngineSnapshot = {
    ready: false,
    contextState: "not-started",
    sampleRate: 0,
    latency: 0,
    decks: Object.fromEntries(
      DECK_IDS.map((id) => [id, makeDeck(id)]),
    ) as Record<DeckId, DeckState>,
    mixer: defaultMixer(),
    masterDeck: "A",
    recording: "inactive",
    recordingSeconds: 0,
    error: null,
  };
  private decks = {} as Record<DeckId, DeckRuntime>;
  private controlState = this.state;
  private channels: ChannelNodes[] = [];
  private sum: GainNode | null = null;
  private masterFx: AudioWorkletNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterStereo: [AnalyserNode, AnalyserNode] | null = null;
  private recorder: AudioWorkletNode | null = null;
  private mainOutput: GainNode | null = null;
  private cueBus: GainNode | null = null;
  private cueSelected: GainNode | null = null;
  private cueMaster: GainNode | null = null;
  private cueGain: GainNode | null = null;
  private cueDestination: MediaStreamAudioDestinationNode | null = null;
  private recordDestination: MediaStreamAudioDestinationNode | null = null;
  private cueElement: HTMLAudioElement | null = null;
  private splitNodes: AudioNode[] = [];
  private splitCue = false;
  private outputDevices = { master: "default", cue: "" };
  private headroomDb = -6;
  private mono = false;
  private emergencyMuted = false;
  private chunks: { left: Float32Array; right: Float32Array }[] = [];
  private recordingFrames = 0;
  private recordingSampleRate = 48000;
  private recordingToken = 0;
  private captureClosed = false;
  private recordingFormat: "wav" | "webm" = "wav";
  private mediaRecorder: MediaRecorder | null = null;
  private mediaChunks: Blob[] = [];
  private recorderStopResolve: ((acknowledged: boolean) => void) | null = null;
  private recordingStop: Promise<Recording | null> | null = null;
  private lastNotify = 0;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private samples = new Map<
    number,
    { source: AudioBufferSourceNode; gain: GainNode }
  >();
  private eqMode: "eq" | "isolator" = "eq";
  private saveTimer?: ReturnType<typeof setTimeout>;
  private crossfade: {
    from: number;
    to: number;
    start: number;
    duration: number;
    timer: ReturnType<typeof setInterval>;
  } | null = null;
  constructor() {
    try {
      const saved = JSON.parse(
        localStorage.getItem("deckroom:audio-settings") || "null",
      );
      if (typeof saved?.headroomDb === "number")
        this.headroomDb = clamp(saved.headroomDb, -18, 0);
      this.mono = Boolean(saved?.mono);
      if (saved?.eqMode === "isolator") this.eqMode = "isolator";
      if (saved?.mixer) {
        const defaults = defaultMixer(),
          m = saved.mixer;
        this.state.mixer = {
          ...defaults,
          ...m,
          fx: { ...defaults.fx, ...m.fx },
          channels: defaults.channels.map((c, index) => ({
            ...c,
            ...m.channels?.[index],
          })),
        };
      }
      for (const id of DECK_IDS)
        if (saved?.decks?.[id])
          this.state.decks[id] = {
            ...this.state.decks[id],
            ...this.preferences(saved.decks[id]),
          };
    } catch {
      /* Missing or invalid preferences safely fall back to defaults. */
    }
  }
  private preferences(d: Partial<DeckState>) {
    return {
      keyLock: d.keyLock ?? true,
      vinyl: d.vinyl ?? true,
      quantize: d.quantize ?? true,
      quantizeDivision: d.quantizeDivision ?? 1,
      tempoRange: d.tempoRange ?? 16,
      loopBeats: d.loopBeats ?? 4,
      startTime: d.startTime ?? 0,
      stopTime: d.stopTime ?? 0,
    };
  }
  private persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(
          "deckroom:audio-settings",
          JSON.stringify({
            eqMode: this.eqMode,
            headroomDb: this.headroomDb,
            mono: this.mono,
            mixer: this.state.mixer,
            decks: Object.fromEntries(
              DECK_IDS.map((id) => [
                id,
                this.preferences(this.state.decks[id]),
              ]),
            ),
          }),
        );
      } catch {
        /* Storage errors never interrupt audio. */
      }
    }, 350);
  }

  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  };
  getSnapshot = () => this.state;
  // Stable across playhead reports so the application shell and mixer do not
  // rerender at waveform cadence. Deck readouts subscribe to their own state.
  getControlSnapshot = () => this.controlState;
  getContext = () => this.context;
  private publish(patch: Partial<EngineSnapshot> = {}, transportOnly = false) {
    this.state = { ...this.state, ...patch };
    if (!transportOnly) this.controlState = this.state;
    for (const listener of this.listeners) listener();
  }
  private deckState(id: DeckId, patch: Partial<DeckState>, publish = true) {
    if (
      Object.entries(patch).every(
        ([key, value]) =>
          this.state.decks[id][key as keyof DeckState] === value,
      )
    )
      return;
    this.state = {
      ...this.state,
      decks: {
        ...this.state.decks,
        [id]: { ...this.state.decks[id], ...patch },
      },
    };
    if (publish) this.publish();
  }
  private error(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    this.publish({ error: message });
  }
  clearError() {
    this.publish({ error: null });
  }
  private ramp(param: AudioParam, value: number, seconds = 0.012) {
    const ctx = this.context;
    if (!ctx) return;
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(value, ctx.currentTime, seconds);
  }
  private send(id: DeckId, data: Record<string, unknown>) {
    this.decks[id]?.node.port.postMessage(data);
  }

  async init(): Promise<void> {
    if (this.context && this.state.ready) {
      await this.context.resume();
      this.publish({ contextState: this.context.state });
      return;
    }
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.initialize();
    try {
      await this.initPromise;
    } catch (error) {
      this.error(error);
      await this.context?.close().catch(() => {});
      this.context = null;
      throw error;
    } finally {
      this.initPromise = null;
    }
  }
  private async initialize() {
    if (typeof AudioContext === "undefined")
      throw new Error(
        "Web Audio is unavailable. Open DECKROOM in a current desktop browser over HTTPS or localhost.",
      );
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.context = ctx;
    if (!ctx.audioWorklet)
      throw new Error(
        "AudioWorklet is unavailable. Use HTTPS or localhost in a current browser.",
      );
    await ctx.resume();
    await Promise.all(
      ["deck-processor.js", "fx-processor.js", "recorder-processor.js"].map(
        (name) => ctx.audioWorklet.addModule(`${base}worklets/${name}`),
      ),
    );
    this.sum = ctx.createGain();
    this.sum.gain.value = Math.pow(10, this.headroomDb / 20);
    this.masterFx = this.createFx("beat");
    this.masterGain = ctx.createGain();
    this.masterGain.channelCountMode = "explicit";
    this.masterGain.channelCount = this.mono ? 1 : 2;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.1;
    this.masterAnalyser = ctx.createAnalyser();
    this.masterAnalyser.fftSize = 2048;
    this.masterStereo = this.stereoMeters(this.masterAnalyser);
    this.recorder = new AudioWorkletNode(ctx, "deckroom-recorder", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.mainOutput = ctx.createGain();
    this.recordDestination = ctx.createMediaStreamDestination();
    this.sum
      .connect(this.masterFx)
      .connect(this.masterGain)
      .connect(this.limiter)
      .connect(this.masterAnalyser)
      .connect(this.recorder);
    this.recorder.connect(this.mainOutput).connect(ctx.destination);
    this.recorder.connect(this.recordDestination);
    this.recorder.port.onmessage = ({ data }) => {
      if (data.token !== this.recordingToken) return;
      if (data.type === "chunk") {
        if (this.captureClosed) return;
        this.recordingFrames += data.left.length;
        if (this.recordingFormat === "wav")
          this.chunks.push({ left: data.left, right: data.right });
        this.publish({
          recordingSeconds: this.recordingFrames / ctx.sampleRate,
        });
        if (
          this.recordingFormat === "wav" &&
          this.recordingFrames * 8 > 512 * 1024 * 1024
        ) {
          this.error(
            "Recording reached the 512 MB memory safety limit. Stop and save this take, then start a new recording.",
          );
          this.pauseRecording();
        }
      }
      if (data.type === "stopped") {
        this.recorderStopResolve?.(true);
        this.recorderStopResolve = null;
      }
    };
    this.cueBus = ctx.createGain();
    this.cueSelected = ctx.createGain();
    this.cueMaster = ctx.createGain();
    this.cueGain = ctx.createGain();
    this.cueDestination = ctx.createMediaStreamDestination();
    this.cueBus
      .connect(this.cueSelected)
      .connect(this.cueGain)
      .connect(this.cueDestination);
    this.recorder.connect(this.cueMaster).connect(this.cueGain);
    this.channels = DECK_IDS.map(() => this.createChannel());
    for (const id of DECK_IDS) {
      const node = new AudioWorkletNode(ctx, "deckroom-deck", {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      this.decks[id] = {
        node,
        time: ctx.currentTime,
        position: 0,
        commandAt: 0,
        scratching: false,
        jogTime: 0,
        loadToken: 0,
        cueHeld: false,
      };
      node.onprocessorerror = () =>
        this.error(
          `Deck ${id} audio processor failed. Reload the page to recover.`,
        );
      node.port.onmessage = ({ data }) => this.receiveDeck(id, data);
    }
    this.routeDecks();
    this.applyMixer();
    if (this.splitCue) this.setSplitCue(true);
    ctx.onstatechange = () => this.publish({ contextState: ctx.state });
    let observedTime = ctx.currentTime;
    let stalledChecks = 0;
    clearInterval(this.healthTimer);
    // Health observation only: all musical timing remains on the audio clock.
    this.healthTimer = setInterval(() => {
      if (this.context !== ctx || ctx.state === "closed") return;
      const time = ctx.currentTime;
      stalledChecks =
        ctx.state === "running" && time <= observedTime ? stalledChecks + 1 : 0;
      observedTime = time;
      if (stalledChecks >= 2 && this.state.contextState !== "stalled") {
        this.publish({
          contextState: "stalled",
          error: this.state.error || stalledOutputMessage,
        });
      } else if (!stalledChecks && this.state.contextState === "stalled") {
        this.publish({
          contextState: ctx.state,
          error:
            this.state.error === stalledOutputMessage ? null : this.state.error,
        });
      }
    }, 1000);
    this.publish({
      ready: true,
      contextState: ctx.state,
      sampleRate: ctx.sampleRate,
      latency:
        (ctx.baseLatency || 0) +
        ((ctx as AudioContext & { outputLatency?: number }).outputLatency || 0),
      error: null,
    });
  }
  private createFx(mode: "color" | "beat") {
    return new AudioWorkletNode(this.context!, "deckroom-fx", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: { mode },
    });
  }
  private createChannel(): ChannelNodes {
    const ctx = this.context!,
      input = ctx.createGain(),
      low = ctx.createBiquadFilter(),
      mid = ctx.createBiquadFilter(),
      high = ctx.createBiquadFilter(),
      color = this.createFx("color"),
      fx = this.createFx("beat"),
      analyser = ctx.createAnalyser(),
      cue = ctx.createGain(),
      fader = ctx.createGain(),
      cross = ctx.createGain();
    low.type = "lowshelf";
    low.frequency.value = 250;
    mid.type = "peaking";
    mid.frequency.value = 1200;
    mid.Q.value = 0.6;
    high.type = "highshelf";
    high.frequency.value = 4000;
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    const eqRoute = ctx.createGain(),
      isoRoute = ctx.createGain();
    isoRoute.gain.value = 0;
    const isoBands = this.createIsolator(input, isoRoute);
    isoRoute.connect(color);
    input
      .connect(low)
      .connect(mid)
      .connect(high)
      .connect(eqRoute)
      .connect(color)
      .connect(fx)
      .connect(analyser);
    analyser.connect(cue).connect(this.cueBus!);
    analyser.connect(fader).connect(cross).connect(this.sum!);
    return {
      input,
      low,
      mid,
      high,
      color,
      fx,
      analyser,
      cue,
      fader,
      cross,
      eqRoute,
      isoRoute,
      isoBands,
      stereo: this.stereoMeters(analyser),
    };
  }
  /** Complementary fourth-order Linkwitz–Riley crossovers at 250 Hz / 2.5 kHz. */
  private createIsolator(
    input: AudioNode,
    output: AudioNode,
  ): [GainNode, GainNode, GainNode] {
    const ctx = this.context!;
    const pair = (
      source: AudioNode,
      type: BiquadFilterType,
      frequency: number,
    ) => {
      const a = ctx.createBiquadFilter(),
        b = ctx.createBiquadFilter();
      for (const f of [a, b]) {
        f.type = type;
        f.frequency.value = frequency;
        f.Q.value = Math.SQRT1_2;
      }
      source.connect(a).connect(b);
      return b;
    };
    const low = pair(input, "lowpass", 250),
      upper = pair(input, "highpass", 250),
      mid = pair(upper, "lowpass", 2500),
      high = pair(upper, "highpass", 2500);
    const phase = ctx.createBiquadFilter();
    phase.type = "allpass";
    phase.frequency.value = 2500;
    phase.Q.value = Math.SQRT1_2;
    low.connect(phase);
    return [phase, mid, high].map((source) => {
      const gain = ctx.createGain();
      source.connect(gain).connect(output);
      return gain;
    }) as [GainNode, GainNode, GainNode];
  }
  getEqMode() {
    return this.eqMode;
  }
  setEqMode(mode: "eq" | "isolator") {
    this.eqMode = mode;
    this.channels.forEach((_, i) => this.applyChannel(i));
    this.persist();
    this.publish();
  }
  private stereoMeters(source: AudioNode): [AnalyserNode, AnalyserNode] {
    const splitter = this.context!.createChannelSplitter(2),
      left = this.context!.createAnalyser(),
      right = this.context!.createAnalyser();
    left.fftSize = 1024;
    right.fftSize = 1024;
    source.connect(splitter);
    splitter.connect(left, 0);
    splitter.connect(right, 1);
    return [left, right];
  }
  private routeDecks() {
    for (const id of DECK_IDS) {
      this.decks[id]?.node.disconnect();
      this.state.mixer.channels.forEach((c, index) => {
        if (c.source === id)
          this.decks[id]?.node.connect(this.channels[index].input);
      });
    }
  }
  private receiveDeck(
    id: DeckId,
    data: {
      type: string;
      token?: number;
      position: number;
      playing: boolean;
      time: number;
      scratching: boolean;
    },
  ) {
    const runtime = this.decks[id];
    if (!runtime) return;
    if (data.type === "loaded") {
      if (data.token === runtime.loadToken) {
        runtime.loadResolve?.();
        runtime.loadResolve = undefined;
        runtime.loadReject = undefined;
      }
      return;
    }
    if (data.type !== "position" || data.time < runtime.commandAt) return;
    const playbackChanged = this.state.decks[id].playing !== data.playing;
    runtime.position = data.position;
    runtime.time = data.time;
    runtime.scratching = data.scratching;
    this.deckState(
      id,
      { position: data.position, playing: data.playing },
      false,
    );
    const now = performance.now();
    if (playbackChanged || now - this.lastNotify > 30) {
      this.lastNotify = now;
      this.publish({}, !playbackChanged);
    }
  }
  async loadDeck(id: DeckId, track: Track, buffer: AudioBuffer) {
    await this.init();
    const runtime = this.decks[id];
    runtime.loadReject?.(
      new Error("Track loading was replaced by a newer request."),
    );
    const token = ++runtime.loadToken;
    this.deckState(id, {
      ...makeDeck(id),
      ...this.preferences(this.state.decks[id]),
      loading: true,
      trackId: track.id,
      duration: buffer.duration,
      originalBpm: track.bpm || 0,
      bpm: track.bpm || 0,
      gridOffset: track.gridOffset || 0,
      cue: track.cue || 0,
      hotCues: [...track.hotCues, ...Array(16).fill(null)].slice(0, 16),
    });
    // Transfer private copies, never detach the library's AudioBuffer data.
    const channels = Array.from(
      { length: Math.min(2, buffer.numberOfChannels) },
      (_, i) => buffer.getChannelData(i).slice(),
    );
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (runtime.loadToken === token) {
          runtime.loadResolve = undefined;
          runtime.loadReject = undefined;
          this.deckState(id, { loading: false });
          reject(
            new Error(
              "Audio processor did not acknowledge this track. Try activating audio again.",
            ),
          );
        }
      }, 10000);
      runtime.loadResolve = () => {
        clearTimeout(timeout);
        resolve();
      };
      runtime.loadReject = (error) => {
        clearTimeout(timeout);
        reject(error);
      };
      runtime.node.port.postMessage(
        { type: "load", channels, sampleRate: buffer.sampleRate, token },
        channels.map((channel) => channel.buffer),
      );
    });
    if (runtime.loadToken !== token) return;
    runtime.position = 0;
    runtime.time = this.context!.currentTime;
    runtime.commandAt = runtime.time;
    this.send(id, {
      type: "settings",
      rate: 1,
      pitch: 0,
      keyLock: this.state.decks[id].keyLock,
      reverse: false,
      slip: false,
    });
    this.seek(id, track.cue || 0);
    this.deckState(id, { loading: false });
  }
  unloadDeck(id: DeckId) {
    this.pause(id, true);
    this.send(id, { type: "unload" });
    this.deckState(id, makeDeck(id));
  }
  getPosition(id: DeckId, at = this.context?.currentTime || 0): number {
    const d = this.state.decks[id],
      r = this.decks[id];
    if (!r) return d.position;
    let position = r.position;
    if (d.playing && !r.scratching)
      position += (at - r.time) * d.rate * (d.reverse ? -1 : 1);
    if (d.loop?.active) {
      const { start, end } = d.loop;
      if (end > start)
        position =
          start +
          ((((position - start) % (end - start)) + (end - start)) %
            (end - start));
    }
    return clamp(position, 0, d.duration);
  }
  private anchor(
    id: DeckId,
    position: number,
    at = this.context?.currentTime || 0,
  ) {
    const runtime = this.decks[id];
    if (runtime) {
      runtime.position = position;
      runtime.time = at;
      runtime.commandAt = at;
    }
    this.deckState(id, { position }, false);
  }
  play(id: DeckId) {
    const d = this.state.decks[id];
    if (!d.trackId || d.loading || !this.context) return;
    if (this.emergencyMuted) {
      this.emergencyMuted = false;
      this.ramp(this.masterGain!.gain, this.state.mixer.master);
    }
    void this.context.resume().catch((error) => this.error(error));
    if (this.getPosition(id) >= d.duration - 0.01) this.seek(id, 0);
    this.anchor(id, this.getPosition(id));
    this.send(id, { type: "play", startTime: d.startTime });
    this.deckState(id, { playing: true });
  }
  pause(id: DeckId, immediate = false) {
    this.anchor(id, this.getPosition(id));
    this.send(id, {
      type: "pause",
      stopTime: immediate ? 0 : this.state.decks[id].stopTime,
    });
    this.deckState(id, { playing: false });
  }
  togglePlay(id: DeckId) {
    this.state.decks[id].playing ? this.pause(id) : this.play(id);
  }
  seek(id: DeckId, seconds: number) {
    const position = clamp(seconds, 0, this.state.decks[id].duration);
    this.anchor(id, position);
    this.send(id, { type: "seek", position });
    this.deckState(id, { sync: false }, false);
    this.publish();
  }
  cueDown(id: DeckId) {
    const d = this.state.decks[id],
      runtime = this.decks[id];
    if (!runtime || !d.trackId) return;
    if (d.playing) {
      this.pause(id, true);
      this.seek(id, d.cue);
      runtime.cueHeld = false;
    } else {
      this.seek(id, d.cue);
      runtime.cueHeld = true;
      this.play(id);
    }
  }
  cueUp(id: DeckId) {
    const runtime = this.decks[id];
    if (runtime?.cueHeld) {
      runtime.cueHeld = false;
      this.pause(id, true);
      this.seek(id, this.state.decks[id].cue);
    }
  }
  setCue(id: DeckId) {
    this.deckState(id, { cue: this.snap(id, this.getPosition(id)) });
  }
  private snap(id: DeckId, position: number) {
    const d = this.state.decks[id];
    return clamp(
      d.quantize && d.originalBpm > 0
        ? quantizePosition(
            position,
            d.originalBpm,
            d.gridOffset,
            d.quantizeDivision,
          )
        : position,
      0,
      d.duration,
    );
  }
  setRate(id: DeckId, rate: number) {
    const d = this.state.decks[id];
    this.anchor(id, this.getPosition(id));
    rate = clamp(rate, 0.25, 4);
    this.send(id, { type: "settings", rate });
    this.deckState(id, { rate, bpm: d.originalBpm * rate, sync: false });
    if (id === this.state.masterDeck) {
      this.refreshAutoFx();
      for (const target of DECK_IDS)
        if (target !== id && this.state.decks[target].sync) this.sync(target);
    }
  }
  setDeck(id: DeckId, patch: Partial<DeckState>) {
    const d = this.state.decks[id],
      safe = { ...patch };
    delete safe.id;
    delete safe.trackId;
    delete safe.position;
    delete safe.playing;
    delete safe.duration;
    delete safe.loading;
    if (safe.rate !== undefined) {
      this.setRate(id, safe.rate);
      delete safe.rate;
    }
    if (safe.reverse !== undefined && safe.reverse !== d.reverse) {
      safe.sync = false;
      const runtime = this.decks[id];
      if (runtime) {
        if (d.slip && safe.reverse)
          runtime.reverseSlip = {
            position: this.getPosition(id),
            time: this.context!.currentTime,
          };
        if (!safe.reverse && runtime.reverseSlip) {
          const r = runtime.reverseSlip;
          this.seek(
            id,
            r.position + (this.context!.currentTime - r.time) * d.rate,
          );
          runtime.reverseSlip = undefined;
        }
      }
      this.anchor(id, this.getPosition(id));
    }
    if (safe.startTime !== undefined)
      safe.startTime = clamp(safe.startTime, 0, 4);
    if (safe.stopTime !== undefined) safe.stopTime = clamp(safe.stopTime, 0, 4);
    if (safe.pitch !== undefined) safe.pitch = clamp(safe.pitch, -12, 12);
    if (safe.quantizeDivision !== undefined)
      safe.quantizeDivision = clamp(safe.quantizeDivision, 1 / 32, 4);
    this.send(id, { type: "settings", ...safe });
    this.deckState(id, safe);
    this.persist();
    if (safe.loop !== undefined)
      this.send(id, { type: "loop", loop: safe.loop });
  }
  setBeatgrid(id: DeckId, bpm: number, offset: number) {
    bpm = clamp(bpm, 30, 300);
    this.deckState(id, {
      originalBpm: bpm,
      bpm: bpm * this.state.decks[id].rate,
      gridOffset: offset,
    });
    this.refreshAutoFx();
  }
  hotCue(
    id: DeckId,
    index: number,
    action: "trigger" | "delete" | "set" = "trigger",
  ) {
    if (index < 0 || index > 15 || !this.state.decks[id].trackId) return;
    const cues = [...this.state.decks[id].hotCues];
    if (action === "delete") cues[index] = null;
    else if (action === "set" || !cues[index])
      cues[index] = {
        position: this.snap(id, this.getPosition(id)),
        label: String.fromCharCode(65 + index),
        color: ["#ed9345", "#57b89b", "#62a4df", "#b58dde"][index % 4],
      };
    else {
      this.seek(id, cues[index]!.position);
      this.play(id);
      return;
    }
    this.deckState(id, { hotCues: cues });
  }
  setHotCues(id: DeckId, cues: (CuePoint | null)[]) {
    this.deckState(id, {
      hotCues: [...cues, ...Array(16).fill(null)].slice(0, 16),
    });
  }
  setLoop(id: DeckId, beats: number) {
    const d = this.state.decks[id];
    if (!d.trackId) return;
    if (!d.originalBpm) {
      this.error("Set a BPM in the beatgrid editor before using beat loops.");
      return;
    }
    beats = clamp(beats, 1 / 32, 64);
    const start = d.loop?.active
        ? d.loop.start
        : this.snap(id, this.getPosition(id)),
      end = Math.min(d.duration, start + (beats * 60) / d.originalBpm);
    this.deckState(id, { loopBeats: beats }, false);
    this.setLoopRange(id, start, end);
  }
  setLoopRange(id: DeckId, start: number, end: number) {
    const d = this.state.decks[id];
    const position = this.getPosition(id);
    start = clamp(start, 0, d.duration);
    end = clamp(end, start + 0.005, d.duration);
    if (end <= start) return;
    const loop = { start, end, active: true };
    this.send(id, { type: "loop", loop });
    this.deckState(id, { loop });
    if (position < start || position >= end) this.seek(id, start);
  }
  loopIn(id: DeckId) {
    const start = this.snap(id, this.getPosition(id));
    this.deckState(id, {
      loop: {
        start,
        end: Math.min(this.state.decks[id].duration, start + 0.01),
        active: false,
      },
    });
  }
  loopOut(id: DeckId) {
    const d = this.state.decks[id],
      start = d.loop?.start ?? d.cue,
      end = this.snap(id, this.getPosition(id));
    if (end > start + 0.005) this.setLoopRange(id, start, end);
  }
  exitLoop(id: DeckId) {
    const loop = this.state.decks[id].loop;
    if (loop) {
      this.anchor(id, this.getPosition(id));
      this.send(id, { type: "loop", loop: { ...loop, active: false } });
      this.deckState(id, { loop: { ...loop, active: false } });
    }
  }
  reloop(id: DeckId) {
    const loop = this.state.decks[id].loop;
    if (loop) {
      this.setLoopRange(id, loop.start, loop.end);
      this.seek(id, loop.start);
    }
  }
  moveLoop(id: DeckId, beats: number) {
    const d = this.state.decks[id],
      loop = d.loop;
    if (!loop) return;
    if (!d.originalBpm) {
      this.error("Set a BPM before moving a loop by beats.");
      return;
    }
    const length = loop.end - loop.start,
      start = clamp(
        loop.start + (beats * 60) / d.originalBpm,
        0,
        d.duration - length,
      );
    this.setLoopRange(id, start, start + length);
  }
  beatJump(id: DeckId, beats: number) {
    const d = this.state.decks[id];
    if (!d.originalBpm) {
      this.error("Set a BPM before using beat jump.");
      return;
    }
    this.seek(
      id,
      this.snap(id, this.getPosition(id) + (beats * 60) / d.originalBpm),
    );
  }
  sync(id: DeckId) {
    let masterId = this.state.masterDeck;
    if (masterId === id) {
      const other = DECK_IDS.find(
        (other) => other !== id && this.state.decks[other].playing,
      );
      if (!other) return;
      masterId = other;
    }
    const master = this.state.decks[masterId],
      d = this.state.decks[id];
    if (!master.trackId || !d.trackId || !this.context) return;
    if (!d.originalBpm || !master.originalBpm) {
      this.error(
        "Set a reliable BPM and beatgrid on both decks before syncing.",
      );
      return;
    }
    const rate = master.bpm / d.originalBpm;
    if (rate < 0.25 || rate > 4 || d.reverse || master.reverse) {
      this.deckState(id, { sync: false });
      this.error(
        d.reverse || master.reverse
          ? "Turn reverse off on both decks before syncing."
          : "Sync exceeds the playback tempo range. Check half/double BPM in the beatgrid editor.",
      );
      return;
    }
    const at = this.context.currentTime + 0.035;
    const position = syncPosition(
      this.getPosition(id, at),
      d.originalBpm,
      d.gridOffset,
      this.getPosition(masterId, at),
      master.originalBpm,
      master.gridOffset,
    );
    this.send(id, { type: "settings", rate, at });
    this.send(id, { type: "seek", position, at });
    this.anchor(id, position, at);
    this.deckState(id, { rate, bpm: d.originalBpm * rate, sync: true });
  }
  setMasterDeck(id: DeckId) {
    this.publish({ masterDeck: id });
    this.refreshAutoFx();
    for (const target of DECK_IDS)
      if (target !== id && this.state.decks[target].sync) this.sync(target);
  }
  jogStart(id: DeckId) {
    const runtime = this.decks[id];
    if (!runtime) return;
    this.deckState(id, { sync: false });
    runtime.jogTime = performance.now();
    if (this.state.decks[id].vinyl) {
      runtime.scratching = true;
      this.send(id, { type: "scratch", active: true });
    }
  }
  jogMove(id: DeckId, deltaSeconds: number, velocity?: number) {
    const runtime = this.decks[id];
    if (!runtime) return;
    const now = performance.now(),
      elapsed = Math.max(0.004, (now - runtime.jogTime) / 1000);
    runtime.jogTime = now;
    if (this.state.decks[id].vinyl) {
      const rate = clamp(velocity ?? deltaSeconds / elapsed, -12, 12);
      this.send(id, { type: "settings", scratchRate: rate });
      clearTimeout(runtime.nudgeTimer);
      runtime.nudgeTimer = setTimeout(
        () => this.send(id, { type: "settings", scratchRate: 0 }),
        60,
      );
    } else {
      const nudge = clamp(1 + (deltaSeconds / elapsed) * 0.06, 0.7, 1.3);
      this.send(id, { type: "settings", nudge });
      clearTimeout(runtime.nudgeTimer);
      runtime.nudgeTimer = setTimeout(
        () => this.send(id, { type: "settings", nudge: 1 }),
        100,
      );
    }
  }
  jogEnd(id: DeckId) {
    const runtime = this.decks[id];
    if (!runtime) return;
    clearTimeout(runtime.nudgeTimer);
    runtime.scratching = false;
    this.send(id, { type: "scratch", active: false });
    this.send(id, { type: "settings", nudge: 1, scratchRate: 0 });
  }
  setChannel(index: number, patch: Partial<ChannelState>) {
    if (index < 0 || index > 3) return;
    const old = this.state.mixer.channels[index],
      next = { ...old, ...patch };
    next.trim = clamp(next.trim, 0, 2);
    next.fader = clamp(next.fader, 0, 1);
    next.color = clamp(next.color, -1, 1);
    for (const band of ["low", "mid", "high"] as const)
      next[band] = clamp(next[band], -48, 12);
    if (!DECK_IDS.includes(next.source)) next.source = old.source;
    const channels = this.state.mixer.channels.map((c, i) =>
      i === index
        ? next
        : patch.source && c.source === next.source
          ? { ...c, source: old.source }
          : c,
    );
    this.state = { ...this.state, mixer: { ...this.state.mixer, channels } };
    if (this.state.ready) {
      if (old.source !== next.source) this.routeDecks();
      this.applyChannel(index);
    }
    this.persist();
    this.publish();
  }
  setMixer(patch: Partial<MixerState>) {
    if (
      patch.crossfader !== undefined ||
      patch.curve !== undefined ||
      patch.hamster !== undefined
    )
      this.cancelCrossfade();
    const mixer = { ...this.state.mixer, ...patch };
    mixer.master = clamp(mixer.master, 0, 1.5);
    mixer.cueVolume = clamp(mixer.cueVolume, 0, 1);
    mixer.cueMix = clamp(mixer.cueMix, 0, 1);
    mixer.crossfader = clamp(mixer.crossfader, -1, 1);
    this.state = { ...this.state, mixer };
    if (this.state.ready) {
      if (patch.channels) this.routeDecks();
      this.applyMixer();
      if (this.splitCue) this.setSplitCue(true);
    }
    this.persist();
    this.publish();
  }
  setFx(patch: Partial<MixerState["fx"]>) {
    const fx = { ...this.state.mixer.fx, ...patch };
    fx.wet = clamp(fx.wet, 0, 1);
    fx.beats = clamp(fx.beats, 1 / 32, 16);
    fx.bpm = clamp(fx.bpm, 30, 300);
    this.state = { ...this.state, mixer: { ...this.state.mixer, fx } };
    this.applyFx();
    this.persist();
    this.publish();
  }
  private applyChannel(index: number) {
    const c = this.state.mixer.channels[index],
      n = this.channels[index];
    if (!n) return;
    this.ramp(n.eqRoute.gain, this.eqMode === "eq" ? 1 : 0);
    this.ramp(n.isoRoute.gain, this.eqMode === "isolator" ? 1 : 0);
    [c.low, c.mid, c.high].forEach((v, i) =>
      this.ramp(n.isoBands[i].gain, v <= -48 ? 0 : Math.pow(10, v / 20)),
    );
    this.ramp(n.input.gain, c.trim);
    this.ramp(n.low.gain, c.low);
    this.ramp(n.mid.gain, c.mid);
    this.ramp(n.high.gain, c.high);
    this.ramp(n.fader.gain, c.mute ? 0 : c.fader * c.fader);
    if (!this.crossfade)
      this.ramp(n.cross.gain, crossfaderGain(this.state.mixer, c.assignment));
    this.ramp(n.cue.gain, c.cue ? 1 : 0);
    n.color.port.postMessage({
      type: this.state.mixer.colorFx,
      amount: c.color,
    });
  }
  private applyMixer() {
    this.state.mixer.channels.forEach((_, i) => this.applyChannel(i));
    this.ramp(
      this.masterGain!.gain,
      this.emergencyMuted ? 0 : this.state.mixer.master,
    );
    this.ramp(this.cueGain!.gain, this.state.mixer.cueVolume);
    this.ramp(
      this.cueSelected!.gain,
      Math.cos((this.state.mixer.cueMix * Math.PI) / 2),
    );
    this.ramp(
      this.cueMaster!.gain,
      Math.sin((this.state.mixer.cueMix * Math.PI) / 2),
    );
    this.ramp(this.limiter!.threshold, this.state.mixer.limiter ? -1 : 0);
    this.ramp(this.limiter!.ratio, this.state.mixer.limiter ? 20 : 1);
    this.applyFx();
  }
  private refreshAutoFx() {
    if (this.state.mixer.fx.auto) {
      const bpm =
        this.state.decks[this.state.masterDeck].bpm ||
        this.state.mixer.fx.bpm ||
        120;
      this.state = {
        ...this.state,
        mixer: { ...this.state.mixer, fx: { ...this.state.mixer.fx, bpm } },
      };
      this.applyFx();
      this.publish();
    }
  }
  private applyFx() {
    const fx = this.state.mixer.fx;
    this.channels.forEach((node, index) =>
      node.fx.port.postMessage({
        ...fx,
        enabled: fx.enabled && fx.target === index,
      }),
    );
    this.masterFx?.port.postMessage({
      ...fx,
      enabled: fx.enabled && fx.target === "master",
    });
  }
  getStereoAnalysers(
    channel: number | "master" = "master",
  ): [AnalyserNode, AnalyserNode] | null {
    return channel === "master"
      ? this.masterStereo
      : this.channels[channel]?.stereo || null;
  }
  getAnalyser(channel: number | "master" = "master"): AnalyserNode | null {
    return channel === "master"
      ? this.masterAnalyser
      : this.channels[channel]?.analyser || null;
  }
  scheduleCrossfade(from: number, to: number, durationSeconds: number) {
    this.cancelCrossfade();
    if (!this.context) return;
    from = clamp(from, -1, 1);
    to = clamp(to, -1, 1);
    const duration = Math.max(0.02, durationSeconds),
      start = this.context.currentTime + 0.01;
    this.state = {
      ...this.state,
      mixer: { ...this.state.mixer, crossfader: from },
    };
    this.channels.forEach((channel, index) => {
      const values = new Float32Array(257);
      for (let i = 0; i < values.length; i++)
        values[i] = crossfaderGain(
          {
            ...this.state.mixer,
            crossfader: from + ((to - from) * i) / (values.length - 1),
          },
          this.state.mixer.channels[index].assignment,
        );
      channel.cross.gain.cancelScheduledValues(this.context!.currentTime);
      channel.cross.gain.setValueAtTime(values[0], this.context!.currentTime);
      channel.cross.gain.setValueCurveAtTime(values, start, duration);
    });
    const timer = setInterval(() => {
      if (!this.crossfade || !this.context) return;
      const progress = clamp(
        (this.context.currentTime - start) / duration,
        0,
        1,
      );
      this.state = {
        ...this.state,
        mixer: {
          ...this.state.mixer,
          crossfader: from + (to - from) * progress,
        },
      };
      this.publish();
      if (progress === 1) {
        clearInterval(timer);
        this.crossfade = null;
        this.persist();
      }
    }, 33);
    this.crossfade = { from, to, start, duration, timer };
    this.publish();
  }
  cancelCrossfade() {
    const fade = this.crossfade;
    if (!fade) return;
    clearInterval(fade.timer);
    this.crossfade = null;
    const position =
      fade.from +
      (fade.to - fade.from) *
        clamp(
          ((this.context?.currentTime || 0) - fade.start) / fade.duration,
          0,
          1,
        );
    this.state = {
      ...this.state,
      mixer: { ...this.state.mixer, crossfader: position },
    };
    this.channels.forEach((channel, index) => {
      channel.cross.gain.cancelScheduledValues(this.context!.currentTime);
      channel.cross.gain.setValueAtTime(
        crossfaderGain(
          this.state.mixer,
          this.state.mixer.channels[index].assignment,
        ),
        this.context!.currentTime,
      );
    });
    this.publish();
  }
  emergencyStop() {
    this.cancelCrossfade();
    this.emergencyMuted = true;
    if (this.masterGain) this.ramp(this.masterGain.gain, 0, 0.005);
    for (const id of DECK_IDS) {
      this.jogEnd(id);
      this.pause(id, true);
    }
    for (const slot of this.samples.keys()) this.stopSample(slot);
    if (this.micGain) this.ramp(this.micGain.gain, 0);
  }
  async startRecording(format: "wav" | "webm" = "wav") {
    if (this.state.recording !== "inactive") return;
    await this.init();
    if (this.recordingStop) await this.recordingStop;
    // Concurrent activation gestures can share init's promise; only one may start.
    if (this.state.recording !== "inactive") return;
    if (
      format === "webm" &&
      (typeof MediaRecorder === "undefined" ||
        !MediaRecorder.isTypeSupported("audio/webm;codecs=opus"))
    )
      throw new Error(
        "WebM/Opus recording is unavailable in this browser. Select WAV.",
      );
    this.recordingFormat = format;
    this.recordingSampleRate = this.context!.sampleRate;
    this.recordingToken++;
    this.captureClosed = false;
    this.chunks = [];
    this.recordingFrames = 0;
    this.mediaChunks = [];
    if (format === "webm") {
      this.mediaRecorder = new MediaRecorder(this.recordDestination!.stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 256000,
      });
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size) this.mediaChunks.push(event.data);
      };
      this.mediaRecorder.start(1000);
    }
    this.recorder!.port.postMessage({
      type: "start",
      token: this.recordingToken,
    });
    this.publish({ recording: "recording", recordingSeconds: 0 });
  }
  pauseRecording() {
    if (this.state.recording !== "recording") return;
    this.recorder?.port.postMessage({ type: "pause" });
    this.mediaRecorder?.pause();
    this.publish({ recording: "paused" });
  }
  resumeRecording() {
    if (this.state.recording !== "paused") return;
    if (this.captureClosed) {
      this.error(
        "Capture has stopped. Retry Stop & Save to recover this take before starting another.",
      );
      return;
    }
    this.recorder?.port.postMessage({ type: "resume" });
    this.mediaRecorder?.resume();
    this.publish({ recording: "recording" });
  }
  async stopRecording(): Promise<Recording | null> {
    if (this.recordingStop) return this.recordingStop;
    if (this.state.recording === "inactive") return null;
    this.recordingStop = this.finishRecording();
    try {
      return await this.recordingStop;
    } finally {
      this.recordingStop = null;
    }
  }
  private async finishRecording(): Promise<Recording> {
    if (!this.captureClosed) {
      const acknowledged = await new Promise<boolean>((resolve) => {
        const finish = (ok: boolean) => {
          clearTimeout(timeout);
          this.recorderStopResolve = null;
          resolve(ok);
        };
        const timeout = setTimeout(() => finish(false), 1500);
        this.recorderStopResolve = finish;
        this.recorder?.port.postMessage({
          type: "stop",
          token: this.recordingToken,
        });
      });
      this.captureClosed = true;
      if (!acknowledged)
        this.error(
          "The audio device did not acknowledge recording stop. Recovering received audio; the final partial block may be missing.",
        );
    }
    this.publish({ recording: "paused" });
    let blob: Blob;
    if (this.recordingFormat === "webm" && this.mediaRecorder) {
      if (this.mediaRecorder.state !== "inactive")
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(
            () =>
              reject(
                new Error(
                  "WebM encoder did not finish. Retry Stop & Save to recover received audio.",
                ),
              ),
            3000,
          );
          this.mediaRecorder!.onstop = () => {
            clearTimeout(timeout);
            resolve();
          };
          this.mediaRecorder!.stop();
        });
      blob = new Blob(this.mediaChunks, { type: "audio/webm" });
      this.mediaRecorder = null;
    } else {
      const chunks = this.chunks;
      blob = await new Promise<Blob>((resolve, reject) => {
        const worker = new Worker(new URL("./wav-worker.ts", import.meta.url), {
          type: "module",
        });
        const timeout = setTimeout(() => {
          worker.terminate();
          reject(
            new Error(
              "WAV export timed out. Captured audio is retained; retry Stop & Save.",
            ),
          );
        }, 60000);
        worker.onmessage = ({ data }) => {
          clearTimeout(timeout);
          worker.terminate();
          if (data.error) reject(new Error(data.error));
          else resolve(data.blob);
        };
        worker.onerror = (event) => {
          clearTimeout(timeout);
          worker.terminate();
          reject(new Error(event.message || "WAV export failed."));
        };
        // Keep the originals until the worker succeeds so an encoder error is retryable.
        worker.postMessage({ chunks, sampleRate: this.recordingSampleRate });
      });
    }
    const recording: Recording = {
      id: crypto.randomUUID(),
      name: `DECKROOM ${new Date().toISOString().replace(/[:.]/g, "-")}`,
      date: Date.now(),
      duration: this.recordingFrames / this.recordingSampleRate,
      blob,
      format: this.recordingFormat,
    };
    this.chunks = [];
    this.mediaChunks = [];
    this.publish({ recording: "inactive" });
    return recording;
  }
  async setMasterOutput(deviceId: string) {
    await this.init();
    const ctx = this.context as AudioContext & {
      setSinkId?: (deviceId: string) => Promise<void>;
    };
    if (!ctx.setSinkId)
      throw new Error(
        "Master device selection needs AudioContext.setSinkId. Use your operating-system output selector in this browser.",
      );
    await ctx.setSinkId(deviceId);
    this.outputDevices.master = deviceId;
  }
  async setCueOutput(deviceId: string) {
    await this.init();
    if (deviceId === "disabled" || deviceId === "") {
      this.cueElement?.pause();
      this.outputDevices.cue = "";
      return;
    }
    const element = this.cueElement || (this.cueElement = new Audio());
    const sink = element as HTMLAudioElement & {
      setSinkId?: (deviceId: string) => Promise<void>;
    };
    if (!sink.setSinkId)
      throw new Error(
        "Independent cue output is unavailable in this browser. Use split cue with a stereo splitter or a browser supporting audio output selection.",
      );
    element.srcObject = this.cueDestination!.stream;
    await sink.setSinkId(deviceId);
    element.muted = this.splitCue;
    await element.play();
    this.outputDevices.cue = deviceId;
  }
  setSplitCue(enabled: boolean) {
    this.splitCue = enabled;
    if (!this.context || !this.mainOutput || !this.cueGain) return;
    this.mainOutput.disconnect();
    for (const node of this.splitNodes) node.disconnect();
    this.splitNodes = [];
    // Disconnect only the previous split-cue tap; the independent cue destination remains attached.
    this.cueGain.disconnect();
    this.cueGain.connect(this.cueDestination!);
    if (enabled) {
      const left = this.context.createGain(),
        right = this.context.createGain(),
        merger = this.context.createChannelMerger(2);
      left.channelCount = 1;
      left.channelCountMode = "explicit";
      right.channelCount = 1;
      right.channelCountMode = "explicit";
      this.mainOutput.connect(left).connect(merger, 0, 0);
      this.cueGain.connect(right).connect(merger, 0, 1);
      merger.connect(this.context.destination);
      this.splitNodes = [left, right, merger];
    } else this.mainOutput.connect(this.context.destination);
    if (this.cueElement) this.cueElement.muted = enabled;
  }
  getRouting() {
    return {
      ...this.outputDevices,
      split: this.splitCue,
      mic: Boolean(this.micStream),
      headroomDb: this.headroomDb,
      mono: this.mono,
    };
  }
  setHeadroom(db: number) {
    this.headroomDb = clamp(db, -18, 0);
    if (this.sum) this.ramp(this.sum.gain, Math.pow(10, this.headroomDb / 20));
    this.persist();
    this.publish();
  }
  setMono(enabled: boolean) {
    this.mono = enabled;
    if (this.masterGain) this.masterGain.channelCount = enabled ? 1 : 2;
    this.persist();
    this.publish();
  }
  async setMic(enabled: boolean, deviceId?: string) {
    if (!enabled) {
      this.micSource?.disconnect();
      this.micGain?.disconnect();
      this.micStream?.getTracks().forEach((track) => track.stop());
      this.micStream = null;
      this.micSource = null;
      this.micGain = null;
      return;
    }
    await this.init();
    if (this.micStream) return;
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error(
        "Microphone input is unavailable. Use HTTPS or localhost.",
      );
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.micSource = this.context!.createMediaStreamSource(this.micStream);
    this.micGain = this.context!.createGain();
    this.micGain.gain.value = 0.5;
    this.micSource.connect(this.micGain).connect(this.sum!);
  }
  setMicGain(gain: number) {
    if (this.micGain) this.ramp(this.micGain.gain, clamp(gain, 0, 2));
  }
  triggerSample(
    slot: number,
    buffer: AudioBuffer,
    options: {
      loop?: boolean;
      gain?: number;
      rate?: number;
      pitch?: number;
      start?: number;
      end?: number;
      quantize?: number;
      route?: number | "master";
    } = {},
  ) {
    if (!this.context || !this.sum) return;
    if (this.emergencyMuted) {
      this.emergencyMuted = false;
      this.ramp(this.masterGain!.gain, this.state.mixer.master);
    }
    this.stopSample(slot);
    const source = this.context.createBufferSource(),
      gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = options.loop || false;
    source.playbackRate.value = clamp(options.rate || 1, 0.25, 4);
    source.detune.value = (options.pitch || 0) * 100;
    gain.gain.value = clamp(options.gain ?? 0.8, 0, 2);
    source
      .connect(gain)
      .connect(
        typeof options.route === "number"
          ? this.channels[options.route]?.input || this.sum
          : this.sum,
      );
    const start = clamp(
        options.start ?? 0,
        0,
        Math.max(0, buffer.duration - 0.001),
      ),
      end = clamp(
        options.end ?? buffer.duration,
        start + 0.001,
        buffer.duration,
      );
    source.loopStart = start;
    source.loopEnd = end;
    const master = this.state.decks[this.state.masterDeck],
      q = options.quantize || 0;
    const phase =
      master.bpm > 0
        ? ((this.getPosition(master.id) - master.gridOffset) *
            master.originalBpm) /
          60
        : 0;
    const when =
      this.context.currentTime +
      (q && master.playing && master.bpm > 0
        ? (((q - (((phase % q) + q) % q)) % q) * 60) / master.bpm
        : 0);
    if (source.loop) source.start(when, start);
    else source.start(when, start, end - start);
    this.samples.set(slot, { source, gain });
    this.publish();
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.samples.get(slot)?.source === source) this.samples.delete(slot);
      this.publish();
    };
  }
  stopSample(slot: number) {
    const sample = this.samples.get(slot);
    if (!sample || !this.context) return;
    this.ramp(sample.gain.gain, 0, 0.005);
    try {
      sample.source.stop(this.context.currentTime + 0.025);
    } catch {}
    this.samples.delete(slot);
    this.publish();
  }
  isSamplePlaying(slot: number) {
    return this.samples.has(slot);
  }
  getPerformanceStats() {
    return {
      sampleRate: this.context?.sampleRate || 0,
      baseLatency: this.context?.baseLatency || 0,
      outputLatency:
        (this.context as (AudioContext & { outputLatency?: number }) | null)
          ?.outputLatency || 0,
      contextState: this.state.contextState,
      activeDecks: DECK_IDS.filter((id) => this.state.decks[id].playing).length,
      recordingBytes: this.recordingFrames * 8,
      limiterReduction: this.limiter?.reduction || 0,
    };
  }
  async dispose() {
    clearInterval(this.healthTimer);
    this.emergencyStop();
    await this.setMic(false);
    this.cueElement?.pause();
    if (this.cueElement) this.cueElement.srcObject = null;
    this.recorderStopResolve?.(false);
    if (this.recordingStop) await this.recordingStop.catch(() => {});
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive")
      this.mediaRecorder.stop();
    this.mediaRecorder = null;
    this.chunks = [];
    this.mediaChunks = [];
    await this.context?.close();
    this.context = null;
    this.publish({
      ready: false,
      contextState: "closed",
      recording: "inactive",
    });
  }
}
export const engine = new AudioEngine();

// Development edits retire the old graph; mode switches and React renders never do.
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    void engine.dispose();
  });
