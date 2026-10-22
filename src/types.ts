export type DeckId = "A" | "B" | "C" | "D";
export const DECK_IDS: DeckId[] = ["A", "B", "C", "D"];
export type LayoutMode = "club" | "performance" | "four" | "library" | "focus";
export interface CuePoint {
  position: number;
  label: string;
  color: string;
}
export interface SavedLoop {
  start: number;
  end: number;
  label: string;
}
export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  filename: string;
  duration: number;
  bpm: number | null;
  bpmConfidence: number;
  key: string | null;
  camelot: string | null;
  keyConfidence: number;
  gridOffset: number;
  peaks: Float32Array;
  lowPeaks: Float32Array;
  midPeaks: Float32Array;
  highPeaks: Float32Array;
  artwork?: string;
  added: number;
  playCount: number;
  lastPlayed?: number;
  rating: number;
  favorite: boolean;
  color: string;
  comments: string;
  tags: string[];
  hotCues: (CuePoint | null)[];
  savedLoops: SavedLoop[];
  cue: number;
  loudness: number;
  analysisStatus: "ready" | "analyzing" | "error";
  blob?: Blob;
  demo?: boolean;
}
export interface DeckState {
  id: DeckId;
  trackId: string | null;
  playing: boolean;
  position: number;
  duration: number;
  rate: number;
  bpm: number;
  originalBpm: number;
  gridOffset: number;
  keyLock: boolean;
  pitch: number;
  reverse: boolean;
  slip: boolean;
  vinyl: boolean;
  quantize: boolean;
  quantizeDivision: number;
  sync: boolean;
  cue: number;
  loop: { start: number; end: number; active: boolean } | null;
  loopBeats: number;
  tempoRange: number;
  startTime: number;
  stopTime: number;
  loading: boolean;
  hotCues: (CuePoint | null)[];
}
export type ColorFx =
  "FILTER" | "DUB ECHO" | "SWEEP" | "NOISE" | "CRUSH" | "SPACE";
export type BeatFx =
  | "DELAY"
  | "ECHO"
  | "PING PONG"
  | "REVERB"
  | "SPIRAL"
  | "FILTER"
  | "FLANGER"
  | "PHASER"
  | "TRANS"
  | "ROLL"
  | "TRIPLET ROLL"
  | "HELIX";
export interface ChannelState {
  source: DeckId;
  trim: number;
  high: number;
  mid: number;
  low: number;
  color: number;
  fader: number;
  cue: boolean;
  mute: boolean;
  assignment: "A" | "B" | "THRU";
}
export interface MixerState {
  channels: ChannelState[];
  crossfader: number;
  curve: "equal-power" | "linear" | "scratch";
  hamster: boolean;
  master: number;
  cueVolume: number;
  cueMix: number;
  colorFx: ColorFx;
  limiter: boolean;
  fx: {
    type: BeatFx;
    target: number | "master";
    beats: number;
    wet: number;
    enabled: boolean;
    bpm: number;
    auto: boolean;
  };
}
export interface EngineSnapshot {
  ready: boolean;
  contextState: string;
  sampleRate: number;
  latency: number;
  decks: Record<DeckId, DeckState>;
  mixer: MixerState;
  masterDeck: DeckId;
  recording: "inactive" | "recording" | "paused";
  recordingSeconds: number;
  error: string | null;
}
export interface Recording {
  id: string;
  name: string;
  date: number;
  duration: number;
  blob: Blob;
  format: string;
}
export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  smart?: {
    bpmMin?: number;
    bpmMax?: number;
    key?: string;
    favorite?: boolean;
  };
}
