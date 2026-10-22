import { TransportCore } from "./transport-core.js";
class DeckProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.core = new TransportCore(sampleRate);
    this.pending = [];
    this.report = 0;
    this.port.onmessage = ({ data: m }) => {
      if (m.at && m.at > currentTime) this.pending.push(m);
      else this.command(m);
    };
  }
  command(m) {
    const c = this.core;
    switch (m.type) {
      case "load":
        this.pending = [];
        c.load(m.channels, m.sampleRate);
        this.port.postMessage({ type: "loaded", token: m.token });
        break;
      case "seek":
        c.seek(m.position);
        break;
      case "play":
        c.startMotor(m.startTime || 0);
        break;
      case "pause":
        c.stopMotor(m.stopTime || 0);
        break;
      case "settings":
        for (const k of [
          "rate",
          "pitch",
          "keyLock",
          "reverse",
          "slip",
          "nudge",
          "scratchRate",
        ])
          if (m[k] !== undefined) c[k] = m[k];
        break;
      case "loop":
        c.setLoop(m.loop);
        break;
      case "scratch":
        c.setScratch(m.active);
        break;
      case "unload":
        this.pending = [];
        c.load([]);
        break;
    }
  }
  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output?.[0]) return true;
    const left = output[0],
      right = output[1] || output[0];
    // Commands are applied at the requested audio-clock sample, including within a render quantum.
    for (let offset = 0; offset < left.length;) {
      this.pending.sort((a, b) => a.at - b.at);
      while (
        this.pending.length &&
        this.pending[0].at <=
          currentTime + offset / sampleRate + 0.5 / sampleRate
      )
        this.command(this.pending.shift());
      const next = this.pending[0];
      const count = next
        ? Math.max(
            1,
            Math.min(
              left.length - offset,
              Math.ceil((next.at - currentTime) * sampleRate) - offset,
            ),
          )
        : left.length - offset;
      this.core.process(
        left.subarray(offset, offset + count),
        right.subarray(offset, offset + count),
      );
      offset += count;
    }
    if ((this.report += left.length) >= sampleRate / 30) {
      this.report = 0;
      this.port.postMessage({
        type: "position",
        position: this.core.seconds(),
        playing: this.core.playing,
        time: currentTime + left.length / sampleRate,
        scratching: this.core.scratching,
      });
    }
    return true;
  }
}
registerProcessor("deckroom-deck", DeckProcessor);
