import type { Playlist, Track } from "../types";

export function compatibleKeys(key: string): string[] {
  const match = /^(1[0-2]|[1-9])([AB])$/.exec(key.toUpperCase());
  if (!match) return [];
  const number = Number(match[1]),
    mode = match[2];
  return [
    `${number}${mode}`,
    `${number}${mode === "A" ? "B" : "A"}`,
    `${number === 1 ? 12 : number - 1}${mode}`,
    `${number === 12 ? 1 : number + 1}${mode}`,
  ];
}
export function matchesPlaylist(track: Track, playlist: Playlist): boolean {
  if (!playlist.smart) return playlist.trackIds.includes(track.id);
  const rules = playlist.smart;
  return (
    (rules.bpmMin === undefined ||
      (track.bpm !== null && track.bpm >= rules.bpmMin)) &&
    (rules.bpmMax === undefined ||
      (track.bpm !== null && track.bpm <= rules.bpmMax)) &&
    (!rules.key ||
      track.camelot?.toUpperCase() === rules.key.toUpperCase() ||
      track.key?.toLowerCase() === rules.key.toLowerCase()) &&
    (!rules.favorite || track.favorite)
  );
}
