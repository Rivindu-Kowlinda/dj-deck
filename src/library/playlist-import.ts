import type { Track } from "../types";

export interface PlaylistImportReport {
  name: string;
  trackIds: string[];
  total: number;
  unresolved: { reference: string; reason: string }[];
  duplicates: number;
}

/** Resolve existing collection references only. Never reads local paths or fetches a URL. */
export function resolvePlaylist(
  text: string,
  filename: string,
  tracks: Pick<Track, "id" | "filename" | "title">[],
): PlaylistImportReport {
  if (text.length > 2 * 1024 * 1024)
    throw new Error("Playlist text exceeds the 2 MB import limit.");
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const entries: { reference: string; title?: string }[] = [];
  let name = filename.replace(/\.(m3u8?|pls)$/i, ""),
    pendingTitle: string | undefined;
  if (
    /\.pls$/i.test(filename) ||
    lines.some((line) => /^\[playlist\]$/i.test(line.trim()))
  ) {
    const records = new Map<number, { reference: string; title?: string }>();
    for (const raw of lines) {
      const match = /^(File|Title)(\d+)\s*=\s*(.*)$/i.exec(raw.trim());
      if (!match) continue;
      const index = Number(match[2]);
      const current = records.get(index) || { reference: "" };
      if (match[1].toLowerCase() === "file")
        current.reference = match[3].trim();
      else current.title = match[3].trim();
      records.set(index, current);
    }
    entries.push(
      ...[...records.entries()]
        .sort(([a], [b]) => a - b)
        .map(([, entry]) => entry)
        .filter((entry) => entry.reference),
    );
  } else {
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (/^#PLAYLIST:/i.test(line)) {
        name = line.slice(10).trim() || name;
        continue;
      }
      if (/^#EXTINF:/i.test(line)) {
        pendingTitle = line.slice(line.indexOf(",") + 1).trim();
        continue;
      }
      if (line.startsWith("#")) continue;
      entries.push({ reference: line, title: pendingTitle });
      pendingTitle = undefined;
    }
  }
  if (entries.length > 10000)
    throw new Error("Playlist has more than 10,000 references.");
  const report: PlaylistImportReport = {
    name: name.slice(0, 120) || "Imported playlist",
    trackIds: [],
    total: entries.length,
    unresolved: [],
    duplicates: 0,
  };
  for (const entry of entries) {
    if (/^(?:https?|ftp|data|blob):/i.test(entry.reference)) {
      report.unresolved.push({
        reference: entry.reference,
        reason: "Remote reference — no audio was fetched.",
      });
      continue;
    }
    let decoded = entry.reference;
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      /* Malformed escapes remain literal text. */
    }
    const basename =
      decoded
        .replace(/\\/g, "/")
        .split("/")
        .pop()
        ?.replace(/^"|"$/g, "")
        .toLocaleLowerCase() || "";
    let matches = tracks.filter(
      (track) => track.filename.toLocaleLowerCase() === basename,
    );
    if (!matches.length && entry.title)
      matches = tracks.filter(
        (track) =>
          track.title.toLocaleLowerCase() === entry.title!.toLocaleLowerCase(),
      );
    if (matches.length !== 1) {
      report.unresolved.push({
        reference: entry.reference,
        reason: matches.length
          ? "Ambiguous: more than one imported track matches."
          : "Audio is not in the local collection. Import it, then retry this playlist.",
      });
      continue;
    }
    if (report.trackIds.includes(matches[0].id)) {
      report.duplicates++;
      continue;
    }
    report.trackIds.push(matches[0].id);
  }
  return report;
}
