/** Pure transport/DSP core. All positions and scheduling use the audio sample clock. */
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const wrap = (n, lo, hi) =>
  lo + ((((n - lo) % (hi - lo)) + hi - lo) % (hi - lo));
export class TransportCore {
  constructor(sampleRate = 48000) {
    this.sampleRate = sampleRate;
    this.channels = [];
    this.length = 0;
    this.position = 0;
    this.rate = 1;
    this.pitch = 0;
    this.keyLock = true;
    this.reverse = false;
    this.playing = false;
    this.loop = null;
    this.slip = false;
    this.slipPosition = 0;
    this.scratching = false;
    this.scratchRate = 0;
    this.nudge = 1;
    this.gain = 0;
    this.grains = [];
    this.hopCounter = 0;
    this.last = [0, 0];
    this.fade = 0;
    this.fadeFrom = [0, 0];
    this.endReached = false;
    this.motor = 1;
    this.motorTarget = 1;
    this.motorStep = 0;
    this.motorStop = false;
    this.grainLength = 2048;
    this.hop = 512;
  }
  load(channels, sourceRate = this.sampleRate) {
    this.channels = channels;
    this.length = channels[0]?.length || 0;
    this.sourceRatio = sourceRate / this.sampleRate;
    this.position = 0;
    this.playing = false;
    this.motor = 1;
    this.motorTarget = 1;
    this.motorStep = 0;
    this.motorStop = false;
    this.gain = 0;
    this.loop = null;
    this.loopSlip = false;
    this.scratching = false;
    this.scratchRate = 0;
    this.nudge = 1;
    this.resetGrains();
  }
  startMotor(seconds = 0) {
    this.playing = true;
    this.endReached = false;
    this.motorStop = false;
    this.motorTarget = 1;
    this.motor = seconds > 0 ? 0 : 1;
    this.motorStep = seconds > 0 ? 1 / (seconds * this.sampleRate) : 0;
    this.resetGrains();
  }
  stopMotor(seconds = 0) {
    if (seconds > 0 && this.playing) {
      this.motorTarget = 0;
      this.motorStep = -this.motor / (seconds * this.sampleRate);
      this.motorStop = true;
    } else {
      this.playing = false;
      this.motor = 1;
      this.motorTarget = 1;
      this.motorStep = 0;
      this.motorStop = false;
    }
  }
  resetGrains() {
    this.grains.length = 0;
    this.hopCounter = 0;
  }
  seek(seconds) {
    this.fadeFrom[0] = this.last[0];
    this.fadeFrom[1] = this.last[1];
    this.fade = 48;
    this.position = clamp(
      seconds * this.sampleRate * (this.sourceRatio || 1),
      0,
      Math.max(0, this.length - 1),
    );
    this.endReached = false;
    this.resetGrains();
  }
  seconds() {
    return this.position / (this.sampleRate * (this.sourceRatio || 1));
  }
  setLoop(loop) {
    if (loop?.active && !this.loop?.active && this.slip) {
      this.slipPosition = this.position;
      this.loopSlip = true;
    }
    if (!loop?.active && this.loopSlip) {
      this.seek(
        this.slipPosition / (this.sampleRate * (this.sourceRatio || 1)),
      );
      this.loopSlip = false;
    }
    this.loop = loop
      ? {
          start: loop.start * this.sampleRate * this.sourceRatio,
          end: loop.end * this.sampleRate * this.sourceRatio,
          active: loop.active,
        }
      : null;
    if (this.loop && this.loop.end <= this.loop.start) this.loop.active = false;
  }
  read(channel, pos) {
    const data = this.channels[channel] || this.channels[0];
    if (!data) return 0;
    if (this.loop?.active) pos = wrap(pos, this.loop.start, this.loop.end);
    if (pos < 0 || pos >= this.length - 1) return 0;
    const i = Math.floor(pos),
      f = pos - i;
    let value = data[i] + (data[i + 1] - data[i]) * f;
    if (this.loop?.active) {
      const width = Math.min(32, (this.loop.end - this.loop.start) / 8),
        backwards = this.scratching ? this.scratchRate < 0 : this.reverse;
      const distance = backwards ? pos - this.loop.start : this.loop.end - pos;
      if (distance < width) {
        const anchor = backwards
          ? Math.min(data.length - 1, Math.ceil(this.loop.end) - 1)
          : Math.max(0, Math.floor(this.loop.start));
        const mix = 1 - distance / width;
        value = value * (1 - mix) + (data[anchor] || 0) * mix;
      }
    }
    return value;
  }
  setScratch(active) {
    if (active && !this.scratching) {
      this.slipPosition = this.position;
      this.scratchRate = 0;
    }
    if (!active && this.scratching) {
      if (this.slip)
        this.seek(this.slipPosition / (this.sampleRate * this.sourceRatio));
      this.scratchRate = 0;
    }
    this.scratching = active;
    this.resetGrains();
  }
  alignGrain(expected, pitchStep) {
    const previous = this.grains[this.grains.length - 1];
    if (!previous) return expected;
    // WSOLA: align the next grain with the overlapping waveform. This prevents
    // the phase cancellation/pitch sidebands of naïve fixed-offset overlap-add.
    const reference = previous.start + previous.age * pitchStep;
    const radius = 384 * (this.sourceRatio || 1);
    let best = expected,
      bestScore = -Infinity;
    const score = (candidate) => {
      let dot = 0,
        aa = 0,
        bb = 0;
      for (let j = 0; j < 192; j += 8) {
        const a = this.read(0, reference + j * pitchStep),
          b = this.read(0, candidate + j * pitchStep);
        dot += a * b;
        aa += a * a;
        bb += b * b;
      }
      return dot / Math.sqrt(aa * bb + 1e-12);
    };
    for (let offset = -radius; offset <= radius; offset += 8) {
      const candidate = expected + offset,
        s = score(candidate);
      if (s > bestScore) {
        bestScore = s;
        best = candidate;
      }
    }
    const coarse = best;
    for (let offset = -7; offset <= 7; offset++) {
      const candidate = coarse + offset,
        s = score(candidate);
      if (s > bestScore) {
        bestScore = s;
        best = candidate;
      }
    }
    return best;
  }
  process(left, right) {
    const sr = this.sourceRatio || 1;
    for (let i = 0; i < left.length; i++) {
      let l = 0,
        r = 0;
      if (this.motorStep) {
        this.motor = clamp(this.motor + this.motorStep, 0, 1);
        if (
          (this.motorStep > 0 && this.motor >= 1) ||
          (this.motorStep < 0 && this.motor <= 0)
        ) {
          this.motorStep = 0;
          if (this.motorStop) this.playing = false;
        }
      }
      const moving = this.playing || this.scratching;
      const direction = this.reverse ? -1 : 1;
      const step = this.scratching
        ? this.scratchRate * sr
        : this.rate * this.nudge * this.motor * direction * sr;
      const pitchStep = Math.pow(2, this.pitch / 12) * direction * sr;
      const stretch =
        this.motor === 1 &&
        this.keyLock &&
        !this.scratching &&
        Math.abs(this.rate * this.nudge - Math.pow(2, this.pitch / 12)) >
          0.00001;
      if (moving && this.length) {
        if (stretch) {
          if (this.hopCounter-- <= 0) {
            this.grains.push({
              start: this.alignGrain(this.position, pitchStep),
              age: 0,
            });
            this.hopCounter = this.hop - 1;
          }
          let weight = 0;
          for (const grain of this.grains) {
            const w =
              0.5 -
              0.5 * Math.cos((2 * Math.PI * grain.age) / this.grainLength);
            const p = grain.start + grain.age * pitchStep;
            l += this.read(0, p) * w;
            r += this.read(1, p) * w;
            weight += w;
            grain.age++;
          }
          while (this.grains[0]?.age >= this.grainLength) this.grains.shift();
          if (weight > 0.00001) {
            l /= weight;
            r /= weight;
          }
        } else {
          l = this.read(0, this.position);
          r = this.read(1, this.position);
        }
        if (this.fade > 0) {
          const f = this.fade / 48;
          l = l * (1 - f) + this.fadeFrom[0] * f;
          r = r * (1 - f) + this.fadeFrom[1] * f;
          this.fade--;
        }
        const target = this.scratching
          ? Math.min(1, Math.abs(this.scratchRate) * 4)
          : Math.min(1, this.motor * 8);
        this.gain += (target - this.gain) * 0.015;
        l *= this.gain;
        r *= this.gain;
        this.position += step;
        if ((this.scratching || this.loopSlip) && this.slip && this.playing)
          this.slipPosition += this.rate * direction * sr;
        if (this.loop?.active)
          this.position = wrap(this.position, this.loop.start, this.loop.end);
        else if (this.position >= this.length || this.position < 0) {
          this.position = clamp(this.position, 0, Math.max(0, this.length - 1));
          this.playing = false;
          this.endReached = true;
        }
      } else {
        this.gain *= 0.985;
        l = this.last[0] * 0.985;
        r = this.last[1] * 0.985;
        if (this.gain < 0.00001) {
          l = 0;
          r = 0;
        }
      }
      left[i] = Number.isFinite(l) ? l : 0;
      right[i] = Number.isFinite(r) ? r : 0;
      this.last[0] = left[i];
      this.last[1] = right[i];
    }
  }
}
