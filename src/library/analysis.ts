/** Offline, deterministic audio analysis. All input is decoded PCM, never display data. */
export interface AudioAnalysis {
  peaks: Float32Array;
  lowPeaks: Float32Array;
  midPeaks: Float32Array;
  highPeaks: Float32Array;
  bpm: number | null;
  bpmConfidence: number;
  key: string | null;
  camelot: string | null;
  keyConfidence: number;
  gridOffset: number;
  loudness: number;
}

const majorProfile = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
const minorProfile = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];
const keyNames = [
  "C",
  "C♯",
  "D",
  "E♭",
  "E",
  "F",
  "F♯",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];
const camelotMajor = [
  "8B",
  "3B",
  "10B",
  "5B",
  "12B",
  "7B",
  "2B",
  "9B",
  "4B",
  "11B",
  "6B",
  "1B",
];
const camelotMinor = [
  "5A",
  "12A",
  "7A",
  "2A",
  "9A",
  "4A",
  "11A",
  "6A",
  "1A",
  "8A",
  "3A",
  "10A",
];

function fft(real: Float64Array, imaginary: Float64Array) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const theta = (-2 * Math.PI) / len;
    const wr = Math.cos(theta),
      wi = Math.sin(theta);
    for (let start = 0; start < n; start += len) {
      let ur = 1,
        ui = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = start + j,
          b = a + len / 2;
        const tr = real[b] * ur - imaginary[b] * ui,
          ti = real[b] * ui + imaginary[b] * ur;
        real[b] = real[a] - tr;
        imaginary[b] = imaginary[a] - ti;
        real[a] += tr;
        imaginary[a] += ti;
        const next = ur * wr - ui * wi;
        ui = ur * wi + ui * wr;
        ur = next;
      }
    }
  }
}

/** Chroma/profile correlation is an estimate, not a claim of definitive musical key. */
function estimateKey(samples: Float32Array, sampleRate: number) {
  const step = Math.max(1, Math.floor(sampleRate / 11025)),
    rate = sampleRate / step;
  const size = 4096,
    chroma = new Float64Array(12),
    real = new Float64Array(size),
    imaginary = new Float64Array(size);
  const frames = Math.min(160, Math.floor(samples.length / (size * step)));
  if (!frames) return { key: null, camelot: null, keyConfidence: 0 };
  for (let frame = 0; frame < frames; frame++) {
    const start = Math.floor(
      (frame * (samples.length - size * step)) / Math.max(1, frames - 1),
    );
    imaginary.fill(0);
    for (let i = 0; i < size; i++)
      real[i] =
        samples[start + i * step] *
        (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
    fft(real, imaginary);
    for (let bin = 1; bin < size / 2; bin++) {
      const frequency = (bin * rate) / size;
      if (frequency < 65 || frequency > 2100) continue;
      const note = 69 + 12 * Math.log2(frequency / 440),
        rounded = Math.round(note);
      if (Math.abs(note - rounded) > 0.36) continue;
      const magnitude = Math.hypot(real[bin], imaginary[bin]);
      chroma[((rounded % 12) + 12) % 12] += magnitude ** 0.8;
    }
  }
  const sum = chroma.reduce((a, b) => a + b, 0);
  if (sum < 1e-6) return { key: null, camelot: null, keyConfidence: 0 };
  const mean = sum / 12;
  const scores: { score: number; root: number; minor: boolean }[] = [];
  for (const minor of [false, true]) {
    const profile = minor ? minorProfile : majorProfile;
    const profileMean = profile.reduce((a, b) => a + b, 0) / 12;
    for (let root = 0; root < 12; root++) {
      let dot = 0,
        aa = 0,
        bb = 0;
      for (let pitch = 0; pitch < 12; pitch++) {
        const a = chroma[pitch] - mean,
          b = profile[(pitch - root + 12) % 12] - profileMean;
        dot += a * b;
        aa += a * a;
        bb += b * b;
      }
      scores.push({ score: dot / Math.sqrt(aa * bb || 1), root, minor });
    }
  }
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  const confidence = Math.max(
    0,
    Math.min(1, best.score * 0.65 + (best.score - scores[1].score) * 1.5),
  );
  return {
    key: `${keyNames[best.root]} ${best.minor ? "minor" : "major"}`,
    camelot: (best.minor ? camelotMinor : camelotMajor)[best.root],
    keyConfidence: confidence,
  };
}

export function estimateTempo(energy: Float32Array, rate: number) {
  if (energy.length < rate * 3)
    return { bpm: null, bpmConfidence: 0, gridOffset: 0 };
  const onset = new Float32Array(energy.length);
  let sum = 0,
    previous = 0;
  for (let i = 0; i < energy.length; i++) {
    onset[i] = Math.max(0, energy[i] - previous);
    previous = energy[i] * 0.65 + previous * 0.35;
    sum += onset[i] * onset[i];
  }
  if (sum < 1e-10) return { bpm: null, bpmConfidence: 0, gridOffset: 0 };
  let bestLag = 0,
    bestScore = -Infinity;
  const scores: number[] = [];
  for (
    let lag = Math.floor((rate * 60) / 180);
    lag <= Math.ceil((rate * 60) / 75);
    lag++
  ) {
    let dot = 0,
      aa = 0,
      bb = 0;
    for (let i = lag; i < onset.length; i++) {
      dot += onset[i] * onset[i - lag];
      aa += onset[i] ** 2;
      bb += onset[i - lag] ** 2;
    }
    const score = dot / Math.sqrt(aa * bb || 1);
    scores[lag] = score;
    // A gentle dance-tempo prior helps avoid choosing the half-time harmonic.
    const weighted =
      score * (1 - Math.abs(Math.log2((60 * rate) / lag / 124)) * 0.08);
    if (weighted > bestScore) {
      bestScore = weighted;
      bestLag = lag;
    }
  }
  let refined = bestLag;
  if (scores[bestLag - 1] !== undefined && scores[bestLag + 1] !== undefined) {
    const left = scores[bestLag - 1],
      center = scores[bestLag],
      right = scores[bestLag + 1];
    const denominator = left - 2 * center + right;
    if (Math.abs(denominator) > 1e-8)
      refined += Math.max(
        -0.5,
        Math.min(0.5, (0.5 * (left - right)) / denominator),
      );
  }
  let phase = 0,
    phaseScore = -Infinity;
  for (let i = 0; i < bestLag; i++) {
    let score = 0;
    for (let beat = i; beat < onset.length; beat += refined)
      score += onset[Math.round(beat)] || 0;
    if (score > phaseScore) {
      phaseScore = score;
      phase = i;
    }
  }
  return {
    bpm: Math.round(((60 * rate) / refined) * 10) / 10,
    bpmConfidence: Math.max(0, Math.min(1, scores[bestLag])),
    gridOffset: phase / rate,
  };
}

export function analyzePCM(
  samples: Float32Array,
  sampleRate: number,
): AudioAnalysis {
  const bins = Math.min(
    8192,
    Math.max(256, Math.ceil((samples.length / sampleRate) * 80)),
  );
  const peaks = new Float32Array(bins),
    lowPeaks = new Float32Array(bins),
    midPeaks = new Float32Array(bins),
    highPeaks = new Float32Array(bins);
  const envelopeRate = 200,
    envelopeHop = Math.max(1, Math.round(sampleRate / envelopeRate));
  const energy = new Float32Array(Math.ceil(samples.length / envelopeHop));
  const lowAlpha = 1 - Math.exp((-2 * Math.PI * 220) / sampleRate),
    highAlpha = 1 - Math.exp((-2 * Math.PI * 2600) / sampleRate);
  let low = 0,
    highCut = 0,
    squares = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = Number.isFinite(samples[i]) ? samples[i] : 0;
    low += lowAlpha * (sample - low);
    highCut += highAlpha * (sample - highCut);
    const mid = highCut - low,
      high = sample - highCut;
    const bin = Math.min(bins - 1, Math.floor((i * bins) / samples.length));
    peaks[bin] = Math.max(peaks[bin], Math.abs(sample));
    lowPeaks[bin] = Math.max(lowPeaks[bin], Math.abs(low));
    midPeaks[bin] = Math.max(midPeaks[bin], Math.abs(mid));
    highPeaks[bin] = Math.max(highPeaks[bin], Math.abs(high));
    energy[Math.floor(i / envelopeHop)] += low * low + sample * sample * 0.12;
    squares += sample * sample;
  }
  for (let i = 0; i < energy.length; i++)
    energy[i] = Math.sqrt(energy[i] / envelopeHop);
  return {
    peaks,
    lowPeaks,
    midPeaks,
    highPeaks,
    ...estimateTempo(energy, sampleRate / envelopeHop),
    ...estimateKey(samples, sampleRate),
    loudness: squares
      ? 20 * Math.log10(Math.sqrt(squares / samples.length))
      : -96,
  };
}
