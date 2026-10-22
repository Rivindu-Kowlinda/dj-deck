export const time = (seconds: number) => {
  const n = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(n / 60)
    .toString()
    .padStart(2, "0")}:${(n % 60).toString().padStart(2, "0")}`;
};
export const db = (value: number) =>
  value <= -48 ? "−∞ dB" : `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`deckroom.${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(`deckroom.${key}`, JSON.stringify(value));
  } catch {
    /* IndexedDB library errors are reported independently. */
  }
}
