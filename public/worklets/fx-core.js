/** Bounded stereo feedback DSP shared by color and beat effects. */
export class FxCore {
  constructor(sampleRate = 48000, mode = "beat") {
    this.sampleRate = sampleRate;
    this.mode = mode;
    this.type = mode === "color" ? "FILTER" : "ECHO";
    this.amount = 0;
    this.smoothed = 0;
    this.enabled = false;
    this.wet = 0.3;
    this.mix = 0;
    this.beats = 0.5;
    this.bpm = 120;
    this.size = Math.ceil(sampleRate * 8);
    this.ring = [new Float32Array(this.size), new Float32Array(this.size)];
    this.write = 0;
    this.lp = [0, 0];
    this.hp = [0, 0];
    this.allpass = [new Float32Array(4), new Float32Array(4)];
    this.hold = [0, 0];
    this.holdCount = 0;
    this.phase = 0;
    this.seed = 123456;
    this.freezeStart = 0;
    this.freezeLength = 0;
    this.wasEnabled = false;
    this.previousType = this.type;
    this.previousBeats = this.beats;
    this.previousBpm = this.bpm;
    this.previousDelay = sampleRate / 4;
    this.previousBeatSeconds = 0.5;
    this.tailActive = false;
    this.tailType = this.type;
    this.tailDelay = 0;
    this.tailBeatSeconds = 0.5;
    this.tailWet = 0;
    this.tailAge = 0;
    this.tailFrames = 0;
  }
  tap(ch, delay) {
    const at = (((this.write - delay) % this.size) + this.size) % this.size,
      i = Math.floor(at),
      f = at - i;
    return this.ring[ch][i] * (1 - f) + this.ring[ch][(i + 1) % this.size] * f;
  }
  noise() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return this.seed / 2147483648;
  }
  process(left, right, outL, outR) {
    const requestedBeatSeconds = 60 / Math.max(30, this.bpm);
    const requestedDelay = Math.max(
      16,
      Math.min(
        this.size - 2,
        requestedBeatSeconds * Math.max(1 / 32, this.beats) * this.sampleRate,
      ),
    );
    const tailTypes = [
      "DELAY",
      "ECHO",
      "PING PONG",
      "REVERB",
      "SPIRAL",
      "HELIX",
    ];
    if (this.mode === "beat") {
      if (this.enabled) this.tailActive = false;
      else if (this.wasEnabled && tailTypes.includes(this.previousType)) {
        // Stop feeding new input into feedback on bypass, but let the existing
        // wet signal decay beside a restored dry signal. All tails are bounded.
        this.tailActive = true;
        this.tailType = this.previousType;
        this.tailDelay = this.previousDelay;
        this.tailBeatSeconds = this.previousBeatSeconds;
        this.tailWet = this.mix;
        this.tailAge = 0;
        const seconds =
          this.tailType === "HELIX"
            ? 0.35
            : this.tailType === "REVERB"
              ? 2.5
              : Math.min(
                  16,
                  Math.max(0.25, (this.tailDelay / this.sampleRate) * 8),
                );
        this.tailFrames = Math.ceil(seconds * this.sampleRate);
      }
    }
    const fxType = this.tailActive ? this.tailType : this.type;
    const beatSeconds = this.tailActive
      ? this.tailBeatSeconds
      : requestedBeatSeconds;
    const delay = this.tailActive ? this.tailDelay : requestedDelay;
    const roll =
      this.mode === "beat" &&
      ["ROLL", "TRIPLET ROLL", "HELIX"].includes(fxType);
    if (
      roll &&
      this.enabled &&
      (!this.wasEnabled ||
        this.previousType !== this.type ||
        this.previousBeats !== this.beats ||
        this.previousBpm !== this.bpm)
    ) {
      // A type/length/tempo change while enabled is also a capture boundary.
      // Otherwise selecting ROLL with FX already on freezes an uninitialized buffer.
      this.freezeLength = Math.floor(
        delay * (fxType === "TRIPLET ROLL" ? 2 / 3 : 1),
      );
      this.freezeStart =
        (this.write - this.freezeLength + this.size) % this.size;
      this.phase = 0;
    }
    this.wasEnabled = this.enabled;
    this.previousType = this.type;
    this.previousBeats = this.beats;
    this.previousBpm = this.bpm;
    this.previousDelay = requestedDelay;
    this.previousBeatSeconds = requestedBeatSeconds;
    for (let i = 0; i < outL.length; i++) {
      const l = left?.[i] || 0,
        r = right?.[i] ?? l;
      this.smoothed += (this.amount - this.smoothed) * 0.002;
      this.mix +=
        ((this.mode === "color"
          ? Math.min(1, Math.abs(this.smoothed) * 1.4)
          : this.enabled
            ? this.wet
            : 0) -
          this.mix) *
        0.002;
      const a = this.smoothed,
        mag = Math.abs(a),
        t = this.phase / this.sampleRate;
      const color = this.mode === "color";
      let yl = l,
        yr = r,
        fb = 0.0;
      if ((color && fxType === "FILTER") || (!color && fxType === "FILTER")) {
        const sweep = color
          ? mag
          : Math.sin(
              (2 * Math.PI * t) / Math.max(0.02, beatSeconds * this.beats),
            ) *
              0.5 +
            0.5;
        const high = color ? a > 0 : false;
        const freq = high
          ? 30 * Math.pow(500, sweep)
          : 19000 * Math.pow(0.008, sweep);
        const k = 1 - Math.exp((-2 * Math.PI * freq) / this.sampleRate);
        this.lp[0] += k * (l - this.lp[0]);
        this.lp[1] += k * (r - this.lp[1]);
        yl = high ? l - this.lp[0] : this.lp[0];
        yr = high ? r - this.lp[1] : this.lp[1];
      } else if (color && fxType === "SWEEP") {
        const freq = 100 * Math.pow(100, (a + 1) / 2),
          k = 1 - Math.exp((-2 * Math.PI * freq) / this.sampleRate);
        this.lp[0] += k * (l - this.lp[0]);
        this.lp[1] += k * (r - this.lp[1]);
        this.hp[0] += 0.03 * (this.lp[0] - this.hp[0]);
        this.hp[1] += 0.03 * (this.lp[1] - this.hp[1]);
        yl = (this.lp[0] - this.hp[0]) * 2;
        yr = (this.lp[1] - this.hp[1]) * 2;
      } else if (color && fxType === "NOISE") {
        const noise = this.noise() * 0.16,
          k = 0.01 + mag * 0.4;
        this.lp[0] += k * (noise - this.lp[0]);
        yl = l + this.lp[0];
        yr = r + this.lp[0];
      } else if (color && fxType === "CRUSH") {
        const bits = Math.max(3, Math.round(16 - mag * 13)),
          levels = Math.pow(2, bits - 1),
          period = Math.max(1, Math.round(1 + mag * 30));
        if (this.holdCount++ % period === 0) {
          this.hold[0] = Math.round(l * levels) / levels;
          this.hold[1] = Math.round(r * levels) / levels;
        }
        yl = this.hold[0];
        yr = this.hold[1];
      } else if (fxType === "PHASER") {
        const k =
          0.15 +
          0.7 *
            (Math.sin((2 * Math.PI * t) / (beatSeconds * this.beats)) * 0.5 +
              0.5);
        let x = l,
          y = r;
        for (let p = 0; p < 4; p++) {
          const z = -k * x + this.allpass[0][p];
          this.allpass[0][p] = x + k * z;
          x = z;
          const q = -k * y + this.allpass[1][p];
          this.allpass[1][p] = y + k * q;
          y = q;
        }
        yl = (l + x) * 0.5;
        yr = (r + y) * 0.5;
      } else if (fxType === "TRANS") {
        const gate = (this.phase % Math.max(8, delay)) / delay < 0.5 ? 1 : 0;
        this.lp[0] += 0.08 * (gate - this.lp[0]);
        yl = l * this.lp[0];
        yr = r * this.lp[0];
      } else if (
        roll &&
        (this.enabled || this.tailActive) &&
        this.freezeLength
      ) {
        const speed = fxType === "HELIX" ? 1 + Math.sin(t * 0.7) * 0.2 : 1;
        const index =
          (this.freezeStart +
            (Math.floor(this.phase * speed) % this.freezeLength)) %
          this.size;
        yl = this.ring[0][index];
        yr = this.ring[1][index];
      } else if (fxType === "REVERB" || fxType === "SPACE") {
        yl =
          (this.tap(0, this.sampleRate * 0.0297) +
            this.tap(1, this.sampleRate * 0.0371) +
            this.tap(0, this.sampleRate * 0.0411) +
            this.tap(1, this.sampleRate * 0.0533)) *
          0.25;
        yr =
          (this.tap(1, this.sampleRate * 0.0313) +
            this.tap(0, this.sampleRate * 0.0397) +
            this.tap(1, this.sampleRate * 0.0437) +
            this.tap(0, this.sampleRate * 0.0591)) *
          0.25;
        fb = color ? 0.35 + mag * 0.5 : 0.72;
      } else {
        let d = delay;
        if (color) d = this.sampleRate * (0.08 + mag * 0.55);
        if (fxType === "FLANGER")
          d =
            this.sampleRate *
            (0.002 +
              0.003 *
                (Math.sin(
                  (2 * Math.PI * t) / Math.max(0.1, beatSeconds * this.beats),
                ) *
                  0.5 +
                  0.5));
        if (fxType === "SPIRAL") d = delay * (0.85 + 0.15 * Math.sin(t * 0.4));
        yl = this.tap(fxType === "PING PONG" ? 1 : 0, d);
        yr = this.tap(fxType === "PING PONG" ? 0 : 1, d);
        fb =
          fxType === "DELAY"
            ? 0
            : fxType === "FLANGER"
              ? 0.5
              : color
                ? 0.2 + mag * 0.55
                : 0.52;
        if (fxType === "FLANGER") {
          yl = (l + yl) * 0.7;
          yr = (r + yr) * 0.7;
        }
      }
      if (!(roll && (this.enabled || this.tailActive))) {
        // Feedback has a hard bound; no effect can create an unbounded feedback loop.
        this.ring[0][this.write] = Math.max(
          -4,
          Math.min(4, (this.tailActive ? 0 : l) + yl * fb),
        );
        this.ring[1][this.write] = Math.max(
          -4,
          Math.min(4, (this.tailActive ? 0 : r) + yr * fb),
        );
        this.write = (this.write + 1) % this.size;
      }
      let mix = this.mix;
      // Filter is a complete insert at full sweep; exact zero retains the original input.
      if (color && fxType === "FILTER") mix = Math.min(1, mag * 12);
      let wet = mix;
      if (this.tailActive) {
        const fadeFrames =
          fxType === "HELIX"
            ? this.tailFrames
            : Math.min(this.sampleRate * 0.1, this.tailFrames * 0.2);
        const envelope = Math.min(
          1,
          Math.max(0, (this.tailFrames - this.tailAge) / fadeFrames),
        );
        wet = this.tailWet * envelope;
        if (++this.tailAge >= this.tailFrames) this.tailActive = false;
      }
      outL[i] = l * (1 - mix) + yl * wet;
      outR[i] = r * (1 - mix) + yr * wet;
      this.phase++;
    }
  }
}
