import { expect, test } from "./fixture";
import { readFile } from "node:fs/promises";
import type { library as Library } from "../../src/library/library";

declare global {
  interface Window {
    __libraryForTests: typeof Library;
  }
}

function wavFixture() {
  const rate = 8000,
    length = rate * 4,
    buffer = new ArrayBuffer(44 + length * 2),
    view = new DataView(buffer);
  const word = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      view.setUint8(offset + i, text.charCodeAt(i));
  };
  word(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  word(8, "WAVE");
  word(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const within = (i / rate) % 0.5;
    view.setInt16(
      44 + i * 2,
      Math.sin(2 * Math.PI * 70 * within) * Math.exp(-within * 22) * 26000,
      true,
    );
  }
  return Array.from(new Uint8Array(buffer));
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .find((url) => new URL(url).pathname === "/src/library/library.ts") ||
      "/src/library/library.ts";
    window.__libraryForTests = (await import(path)).library;
    await window.__libraryForTests.init();
  });
});

test("imports ten real files, persists preparation and audio, and restores a complete backup", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const result = await page.evaluate(async (bytes) => {
    const library = window.__libraryForTests;
    const files = Array.from(
      { length: 10 },
      (_, i) =>
        new File([new Uint8Array(bytes)], `Original fixture ${i + 1}.wav`, {
          type: "audio/wav",
        }),
    );
    const tracks = await library.importFiles(files);
    const first = tracks[0];
    await Promise.all([
      library.updateTrack(first.id, { rating: 4 }),
      library.updateTrack(first.id, { favorite: true }),
      library.updateTrack(first.id, {
        comments: "Persistent preparation",
        gridOffset: 0.025,
        hotCues: [
          { position: 1, label: "First drop", color: "#e7a54b" },
          null,
          null,
          null,
          null,
          null,
          null,
          null,
        ],
        savedLoops: [{ start: 1, end: 3, label: "Practice loop" }],
      }),
    ]);
    const playlist = await library.createPlaylist("Browser persistence test");
    await Promise.all(
      tracks.map((track) => library.addToPlaylist(playlist.id, track.id)),
    );
    const decoded = await library.getBuffer(first.id);
    return {
      firstId: first.id,
      playlistId: playlist.id,
      count: tracks.length,
      duration: decoded.duration,
      peaks: tracks.every((t) => t.peaks.some((v) => v > 0.2)),
      statuses: tracks.map((t) => t.analysisStatus),
      metadata: tracks[0].title,
    };
  }, wavFixture());
  expect(result.count).toBe(10);
  expect(result.peaks).toBe(true);
  expect(result.duration).toBeCloseTo(4, 2);
  expect(result.statuses.every((s) => s === "ready")).toBe(true);
  expect(result.metadata).toBe("Original fixture 1");

  await page.reload();
  const persisted = await page.evaluate(async ({ firstId, playlistId }) => {
    const path =
      performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .find((url) => new URL(url).pathname === "/src/library/library.ts") ||
      "/src/library/library.ts";
    const library = (await import(path)).library as typeof Library;
    window.__libraryForTests = library;
    await library.init();
    const state = library.getSnapshot(),
      track = state.tracks.find((t) => t.id === firstId)!,
      buffer = await library.getBuffer(firstId);
    return {
      count: state.tracks.length,
      cues: track.hotCues,
      loops: track.savedLoops,
      rating: track.rating,
      favorite: track.favorite,
      comments: track.comments,
      grid: track.gridOffset,
      playlistCount: state.playlists.find((p) => p.id === playlistId)?.trackIds
        .length,
      audio: buffer.getChannelData(0).some((v) => Math.abs(v) > 0.2),
      duration: buffer.duration,
    };
  }, result);
  expect(persisted).toMatchObject({
    count: 10,
    rating: 4,
    favorite: true,
    comments: "Persistent preparation",
    grid: 0.025,
    playlistCount: 10,
    audio: true,
    duration: 4,
  });
  expect(persisted.cues[0]).toEqual({
    position: 1,
    label: "First drop",
    color: "#e7a54b",
  });
  expect(persisted.loops).toEqual([
    { start: 1, end: 3, label: "Practice loop" },
  ]);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "BACKUP", exact: true }).click();
  const download = await downloadPromise,
    path = testInfo.outputPath("library-backup.json");
  await download.saveAs(path);
  const backup = JSON.parse(await readFile(path, "utf8"));
  expect(backup.tracks).toHaveLength(10);
  expect(
    backup.tracks.every((t: { audio?: { data: string } }) => t.audio?.data),
  ).toBe(true);
  await page.evaluate(async () => {
    const library = window.__libraryForTests;
    for (const track of [...library.getSnapshot().tracks])
      await library.removeTrack(track.id);
  });
  expect(
    await page.evaluate(
      () => window.__libraryForTests.getSnapshot().tracks.length,
    ),
  ).toBe(0);
  await page
    .locator('input[accept=".json,application/json"]')
    .setInputFiles(path);
  await expect
    .poll(() =>
      page.evaluate(() => window.__libraryForTests.getSnapshot().tracks.length),
    )
    .toBe(10);
  const restored = await page.evaluate(async (id) => {
    const library = window.__libraryForTests,
      track = library.getSnapshot().tracks.find((t) => t.id === id)!;
    const buffer = await library.getBuffer(id);
    return {
      cue: track.hotCues[0],
      audio: buffer.getChannelData(0).some((v) => Math.abs(v) > 0.2),
    };
  }, result.firstId);
  expect(restored).toEqual({
    cue: { position: 1, label: "First drop", color: "#e7a54b" },
    audio: true,
  });
});

test("synthesizes original demos with real waveforms without starting playback", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page
    .getByRole("region", { name: "Music library" })
    .getByRole("button", { name: "Load original demo tracks", exact: true })
    .click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () => window.__libraryForTests.getSnapshot().tracks.length,
        ),
      { timeout: 60_000 },
    )
    .toBe(4);
  await expect
    .poll(() =>
      page.evaluate(() => window.__libraryForTests.getSnapshot().loading),
    )
    .toBe(false);
  const demos = await page.evaluate(async () => {
    const library = window.__libraryForTests;
    await library.loadDemos();
    const tracks = library.getSnapshot().tracks;
    const path =
      performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .find((url) => new URL(url).pathname === "/src/audio/engine.ts") ||
      "/src/audio/engine.ts";
    const { engine } = await import(path);
    return {
      count: tracks.length,
      original: tracks.every(
        (t) => t.demo && t.artist === "DECKROOM Originals",
      ),
      peaks: tracks.every(
        (t) => t.peaks.length > 1000 && t.peaks.some((v) => v > 0.3),
      ),
      bpms: tracks.map((t) => t.bpm).sort(),
      playing: Object.values(engine.getSnapshot().decks).some(
        (d: any) => d.playing,
      ),
      duration: (await library.getBuffer(tracks[0].id)).duration,
    };
  });
  expect(demos).toMatchObject({
    count: 4,
    original: true,
    peaks: true,
    bpms: [120, 124, 128, 132],
    playing: false,
  });
  expect(demos.duration).toBeGreaterThan(50);
});

test("relinks a metadata-only restore while retaining preparation IDs and cues", async ({
  page,
}) => {
  const result = await page.evaluate(async (bytes) => {
    const library = window.__libraryForTests,
      track = (
        await library.importFiles([
          new File([new Uint8Array(bytes)], "Original fixture.wav", {
            type: "audio/wav",
          }),
        ])
      )[0];
    await library.updateTrack(track.id, {
      hotCues: [
        { position: 2, label: "Restore cue", color: "#ffffff" },
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    });
    const backupPath = "/src/library/backup.ts",
      backup = await import(backupPath);
    const serialized = backup.serializeTrack(library.getSnapshot().tracks[0]);
    await library.removeTrack(track.id);
    await library.importBackup(
      new File(
        [
          JSON.stringify({
            format: "deckroom-library",
            version: 1,
            tracks: [serialized],
            playlists: [],
          }),
        ],
        "metadata.json",
        { type: "application/json" },
      ),
    );
    let missing = false;
    try {
      await library.getBuffer(track.id);
    } catch {
      missing = true;
    }
    await library.relinkTrack(
      track.id,
      new File([new Uint8Array(bytes)], "Relinked source.wav", {
        type: "audio/wav",
      }),
    );
    const buffer = await library.getBuffer(track.id),
      restored = library.getSnapshot().tracks[0];
    return {
      missing,
      id: restored.id,
      expectedId: track.id,
      cue: restored.hotCues[0],
      duration: buffer.duration,
    };
  }, wavFixture());
  expect(result.missing).toBe(true);
  expect(result.id).toBe(result.expectedId);
  expect(result.cue).toEqual({
    position: 2,
    label: "Restore cue",
    color: "#ffffff",
  });
  expect(result.duration).toBe(4);
});

test("supports range and additive selection, bulk preparation, playlists and keyboard navigation", async ({
  page,
}) => {
  await page.evaluate(async (bytes) => {
    await window.__libraryForTests.importFiles(
      Array.from(
        { length: 5 },
        (_, index) =>
          new File(
            [new Uint8Array(bytes)],
            `Selection fixture ${index + 1}.wav`,
            { type: "audio/wav" },
          ),
      ),
    );
  }, wavFixture());
  const rows = page.locator(".library-table tr[data-track-id]");
  await rows.first().click();
  await rows.nth(2).click({ modifiers: ["Shift"] });
  await expect(
    page.getByRole("group", { name: "Bulk selection actions" }),
  ).toContainText("3 selected");
  await rows.nth(4).click({ modifiers: ["Meta"] });
  await expect(
    page.getByRole("group", { name: "Bulk selection actions" }),
  ).toContainText("4 selected");
  const selectedIds = await page
    .locator('.library-table tr[aria-selected="true"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-track-id")),
    );
  await page.getByRole("button", { name: "Prepare", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Bulk track preparation" });
  await editor
    .getByLabel("Append tags, comma separated")
    .fill("Warmup, Selected");
  await editor.getByLabel("Set genre").fill("House");
  await editor.getByLabel("Set rating").selectOption("4");
  await editor.getByLabel("Favorite status").selectOption("yes");
  await editor
    .getByRole("button", { name: "Save 4 tracks", exact: true })
    .click();
  await expect(editor).toBeHidden();
  const prepared = await page.evaluate(
    (ids) =>
      window.__libraryForTests
        .getSnapshot()
        .tracks.map((track) => ({
          chosen: ids.includes(track.id),
          favorite: track.favorite,
          rating: track.rating,
          tags: track.tags,
          genre: track.genre,
        })),
    selectedIds,
  );
  expect(
    prepared
      .filter((track) => track.chosen)
      .every(
        (track) =>
          track.favorite &&
          track.rating === 4 &&
          track.tags.includes("Warmup") &&
          track.genre === "House",
      ),
  ).toBe(true);
  expect(
    prepared
      .filter((track) => !track.chosen)
      .every(
        (track) =>
          !track.favorite &&
          track.rating === 0 &&
          !track.tags.includes("Warmup"),
      ),
  ).toBe(true);
  const playlistId = await page.evaluate(
    async () =>
      (await window.__libraryForTests.createPlaylist("Selected collection")).id,
  );
  await page
    .getByRole("combobox", {
      name: "Add selected tracks to playlist",
      exact: true,
    })
    .selectOption(playlistId);
  await expect
    .poll(() =>
      page.evaluate(
        (id) =>
          window.__libraryForTests
            .getSnapshot()
            .playlists.find((p) => p.id === id)?.trackIds.length,
        playlistId,
      ),
    )
    .toBe(4);
  await page
    .getByRole("group", { name: "Bulk selection actions" })
    .getByRole("button", { name: "Add to queue" })
    .click();
  await page.getByRole("button", { name: /Prepare queue/ }).click();
  await expect(rows).toHaveCount(4);
  await rows.first().focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(
    page.locator('.library-table tr[aria-selected="true"]'),
  ).toHaveCount(2);
  await page.keyboard.press("Meta+a");
  await expect(
    page.locator('.library-table tr[aria-selected="true"]'),
  ).toHaveCount(4);
});

test("imports playlist references locally and shows an unresolved report without fetching audio", async ({
  page,
}) => {
  await page.evaluate(async (bytes) => {
    await window.__libraryForTests.importFiles(
      ["One.wav", "Two.wav"].map(
        (name) =>
          new File([new Uint8Array(bytes)], name, { type: "audio/wav" }),
      ),
    );
  }, wavFixture());
  const remoteRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("playlist.example"))
      remoteRequests.push(request.url());
  });
  await page
    .locator('input[accept=".m3u,.m3u8,.pls"]')
    .setInputFiles({
      name: "Show.m3u8",
      mimeType: "audio/x-mpegurl",
      buffer: Buffer.from(
        "#EXTM3U\n/old/music/Two.wav\nfile:///Users/DJ/One.wav\nhttps://playlist.example/not-downloaded.mp3\n",
      ),
    });
  const report = page.getByRole("dialog", { name: "Playlist import report" });
  await expect(report).toBeVisible();
  await expect(report).toContainText("2 matched · 1 unresolved");
  await expect(
    report.getByRole("textbox", { name: "Unresolved playlist references" }),
  ).toContainText("Remote reference");
  expect(remoteRequests).toEqual([]);
  await report.getByRole("button", { name: "Done", exact: true }).click();
  expect(
    await page.evaluate(
      () => window.__libraryForTests.getSnapshot().playlists[0].trackIds.length,
    ),
  ).toBe(2);
  await page.reload();
  await expect(page.locator(".library-playlists")).toContainText("Show");
});

test("persists recent searches and resizable reordered table columns", async ({
  page,
}) => {
  const search = page.getByLabel("Search music library", { exact: true });
  await search.fill("Late night");
  await search.press("Enter");
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("deckroom-search-history") || "[]"),
    ),
  ).toEqual(["Late night"]);
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  const handle = page.getByRole("separator", {
    name: "Resize title column",
    exact: true,
  });
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + 2, box!.y + 5);
  await page.mouse.down();
  await page.mouse.move(box!.x + 72, box!.y + 5);
  await page.mouse.up();
  const resized = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("deckroom-library-columns") || "[]").find(
        (column: { id: string }) => column.id === "title",
      ).width,
  );
  expect(resized).toBeGreaterThan(300);
  await page
    .locator('th[data-column="title"]')
    .dragTo(page.locator('th[data-column="bpm"]'));
  expect(
    await page
      .locator(".library-table th")
      .evaluateAll((headers) =>
        headers.map((header) => header.getAttribute("data-column")),
      ),
  ).toEqual([
    "favorite",
    "artist",
    "title",
    "bpm",
    "key",
    "duration",
    "wave",
    "genre",
    "rating",
    "actions",
  ]);
  await page.reload();
  await expect(page.locator("#deckroom-search-history option")).toHaveAttribute(
    "value",
    "Late night",
  );
  expect(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("deckroom-library-columns") || "[]",
        ).find((column: { id: string }) => column.id === "title").width,
    ),
  ).toBe(resized);
  expect(
    await page.locator(".library-table th").nth(1).getAttribute("data-column"),
  ).toBe("artist");
});
