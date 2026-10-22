import { engine } from "../audio/engine";
import { library } from "../library/library";
import { readLocal, writeLocal, download } from "../utils/format";
import { DECK_IDS } from "../types";
export type Action = {
  id: string;
  label: string;
  continuous?: boolean;
  run: (value?: number) => void | Promise<void>;
};
export const actions: Action[] = [
  ...DECK_IDS.flatMap((id, i): Action[] => [
    {
      id: `play${id}`,
      label: `Deck ${id} · Play / pause`,
      run: () => engine.togglePlay(id),
    },
    {
      id: `cue${id}`,
      label: `Deck ${id} · Return to cue`,
      run: () => {
        engine.pause(id);
        engine.seek(id, engine.getSnapshot().decks[id].cue);
      },
    },
    {
      id: `sync${id}`,
      label: `Deck ${id} · Beat sync`,
      run: () => engine.sync(id),
    },
    {
      id: `loop${id}`,
      label: `Deck ${id} · 4-beat loop`,
      run: () => {
        const d = engine.getSnapshot().decks[id];
        if (d.loop?.active) engine.exitLoop(id);
        else engine.setLoop(id, 4);
      },
    },
    {
      id: `rate${id}`,
      label: `Deck ${id} · Tempo`,
      continuous: true,
      run: (v) => engine.setRate(id, 0.84 + (v ?? 0.5) * 0.32),
    },
    {
      id: `fader${id}`,
      label: `Channel ${i + 1} · Fader`,
      continuous: true,
      run: (v) => engine.setChannel(i, { fader: v ?? 0.8 }),
    },
    ...(["high", "mid", "low"] as const).map((band) => ({
      id: `${band}${id}`,
      label: `Channel ${i + 1} · ${band} EQ`,
      continuous: true,
      run: (v?: number) =>
        engine.setChannel(i, { [band]: (v ?? 0.8) * 60 - 48 }),
    })),
    {
      id: `filter${id}`,
      label: `Channel ${i + 1} · Color`,
      continuous: true,
      run: (v) => engine.setChannel(i, { color: (v ?? 0.5) * 2 - 1 }),
    },
    ...Array.from({ length: 8 }, (_, cue) => ({
      id: `hot${id}${cue}`,
      label: `Deck ${id} · Hot cue ${cue + 1}`,
      run: () => engine.hotCue(id, cue),
    })),
  ]),
  ...Array.from({ length: 32 }, (_, i) => ({
    id: `sample${i}`,
    label: `Sampler · ${i < 16 ? "A" : "B"} pad ${(i % 16) + 1}`,
    run: async () => {
      const slot = readLocal<
        Array<{
          trackId: string | null;
          volume: number;
          loop: boolean;
          start: number;
          end: number;
          quantize?: boolean;
          route?: number | "master";
        }>
      >("samples", [])[i];
      if (!slot?.trackId) return;
      await engine.init();
      const buffer = await library.getBuffer(slot.trackId);
      engine.triggerSample(i, buffer, {
        gain: slot.volume,
        loop: slot.loop,
        start: slot.start,
        end: slot.end || buffer.duration,
        quantize: slot.quantize ? 1 : 0,
        route: slot.route,
      });
    },
  })),
  {
    id: "crossfader",
    label: "Mixer · Crossfader",
    continuous: true,
    run: (v) => engine.setMixer({ crossfader: (v ?? 0.5) * 2 - 1 }),
  },
  {
    id: "fxwet",
    label: "Beat FX · Depth",
    continuous: true,
    run: (v) => engine.setFx({ wet: v ?? 0.3 }),
  },
  {
    id: "fx",
    label: "Beat FX · On / off",
    run: () =>
      engine.setFx({ enabled: !engine.getSnapshot().mixer.fx.enabled }),
  },
  {
    id: "stop",
    label: "Emergency stop · All decks",
    run: () => engine.emergencyStop(),
  },
];
export const defaultKeys: Record<string, string> = {
  playA: "Space",
  playB: "KeyL",
  cueA: "KeyQ",
  cueB: "KeyP",
  syncA: "KeyS",
  syncB: "KeyK",
  loopA: "KeyE",
  loopB: "KeyI",
  stop: "Escape",
  hotA0: "Digit1",
  hotA1: "Digit2",
  hotA2: "Digit3",
  hotA3: "Digit4",
  hotB0: "Digit7",
  hotB1: "Digit8",
  hotB2: "Digit9",
  hotB3: "Digit0",
};
export class MidiController {
  access: MIDIAccess | null = null;
  mapping = readLocal<Record<string, string>>("midi", {});
  learn: string | null = null;
  onChange: (() => void) | null = null;
  async connect() {
    if (!navigator.requestMIDIAccess)
      throw new Error(
        "Web MIDI is unavailable in this browser. Use Chrome or Edge, or the keyboard controls.",
      );
    const access = await navigator.requestMIDIAccess({ sysex: false });
    this.access = access;
    this.attach();
    access.onstatechange = () => this.attach();
  }
  attach() {
    this.access?.inputs.forEach((input) => {
      input.onmidimessage = (e) =>
        this.receive(input.id, e.data ?? new Uint8Array());
    });
    this.onChange?.();
  }
  receive(device: string, data: Uint8Array) {
    const [status, note, value = 0] = data,
      kind = status & 0xf0;
    if (kind !== 0xb0 && kind !== 0x90) return;
    const key = `${device}:${status}:${note}`;
    if (this.learn) {
      this.mapping[key] = this.learn;
      this.learn = null;
      writeLocal("midi", this.mapping);
      this.onChange?.();
      return;
    }
    const a = actions.find((a) => a.id === this.mapping[key]);
    if (a && (a.continuous || value > 0))
      void Promise.resolve(a.run(value / 127)).catch((e) =>
        window.dispatchEvent(
          new CustomEvent("deckroom:error", { detail: String(e) }),
        ),
      );
  }
  export() {
    download(
      new Blob([JSON.stringify(this.mapping, null, 2)], {
        type: "application/json",
      }),
      "deckroom-midi.json",
    );
  }
  async import(file: File) {
    const data: unknown = JSON.parse(await file.text());
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new Error("Invalid MIDI mapping file.");
    for (const v of Object.values(data))
      if (typeof v !== "string" || !actions.some((a) => a.id === v))
        throw new Error("Unknown action in mapping.");
    this.mapping = data as Record<string, string>;
    writeLocal("midi", this.mapping);
    this.onChange?.();
  }
}
export const midi = new MidiController();
