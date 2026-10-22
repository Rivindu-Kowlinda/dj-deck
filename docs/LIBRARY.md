# Library, preparation, analysis and local storage

The `library` singleton in `src/library/library.ts` owns persistent track data. React subscribes to stable snapshots with `useSyncExternalStore`. Audio timing does not depend on this store. Import work is serialized, metadata changes for each track are serialized, and playlist membership updates use the latest stored membership to avoid losing concurrent edits.

## Persistence

IndexedDB database `deckroom-library` contains three stores: `tracks` holds metadata, cues, loops, grid edits and cached waveform arrays; `audio` holds the original `Blob` keyed by track ID; `playlists` holds named ordered track references. An import publishes a track only after the metadata/audio transaction commits. Playback decoding reads the original audio from IndexedDB. Audio never goes to a server.

Browser storage can be removed by clearing site data, private browsing, quota enforcement or browser eviction. IndexedDB is local browser storage, not a permanent archival guarantee. Keep source music and export backups. Quota failures are reported in the library error strip. Restores merge by ID and run as one transaction, preserving the existing library if validation or the transaction fails.

**BACKUP** exports JSON containing preparation data, waveform arrays, playlists and base64-encoded original audio. A 128 MB combined source-audio limit avoids constructing unbounded strings in the browser. **METADATA** exports the same preparation data without source audio, for large collections. **RESTORE** accepts DECKROOM version 1 JSON up to 200 MB. After a metadata-only restore, track actions → **Relink original audio file** associates an original file with the existing ID, preserving cues, grid, tags and playlist membership. A duration mismatch is reported so cues can be checked. Audio-inclusive backups remain subject to the browser's available memory and quota.

The preparation queue is persisted as track IDs in localStorage. Deleting a track removes its audio and playlist references; active decks may retain their already-decoded source until unloaded. Queue display ignores missing IDs. Favorites, five-star ratings, tags, comments, history fields and track color live on each persisted track.

## Decoding and memory

A single `OfflineAudioContext` is used for decoding. Library analysis does not create a live audio output or request autoplay permission. The decoded LRU cache holds at most four tracks and aims to stay within 256 MB; concurrent decode requests for the same ID share one promise. Source blobs are loaded on demand and are excluded from React snapshots.

Before decoding, `music-metadata` reads file metadata and duration. A file whose expected decoded PCM exceeds 256 MB is rejected; the actual decoded size is checked as well. If duration is unavailable, files above 64 MB are rejected before decode. This protects live playback against common oversized imports, but a browser decoder necessarily allocates memory before reporting a malformed file's real length. Original file size is capped at 350 MB. Format support ultimately depends on the browser's decoder; parseable metadata alone does not imply playable audio.

The library renders only a visible window of table rows. Imported tracks are analyzed one at a time. The audio engine owns its active deck buffers independently of the library cache, so total application memory also depends on loaded decks.

## Actual PCM analysis

`analysis.worker.ts` performs analysis off the interaction thread. Stereo PCM is mixed to mono and transferred to the worker. The worker returns transferable `Float32Array` waveform peaks and numeric estimates. The arrays are derived from decoded samples, not generated visual patterns.

Waveforms have up to 8,192 bins, approximately 80 bins per second. Full-scale peak values and three frequency bands are cached: a single-pole 220 Hz low-pass, a 220–2,600 Hz difference band and the remainder above the 2,600 Hz low-pass. The library's tiny preview draws downsampled cached peaks. These inexpensive bands are an analysis display, not spectral separation or stems.

BPM estimation uses a roughly 200 Hz energy envelope emphasizing bass, positive onset changes and normalized autocorrelation over 75–180 BPM. A small tempo prior reduces half-time ambiguity. A refined lag estimates fractional BPM, and an onset-phase search estimates the first beat. Confidence is the normalized correlation strength, not a calibrated probability. Tempo tags take precedence and are shown with confidence 1 as explicit file metadata. Sync should be verified by ear for variable-tempo material and imperfect grids. Track preparation allows BPM halving/doubling and first-beat edits.

Key estimation samples up to 160 windowed 4,096-point FFTs, accumulates chroma from 65–2,100 Hz and compares major/minor Krumhansl profiles. It supplies a key, Camelot label and correlation/margin confidence. Keys are estimates; dense percussion, pitch changes, tuning offsets and ambiguous harmony can produce incorrect results. Silence has no invented key or tempo. The estimator does not detect phrases, chord changes, stems or loudness-normalized LUFS. `loudness` is measured unweighted PCM RMS in dBFS.

The track editor exposes key confidence, BPM confidence, metadata, tags, grid offset and editable cue position/label/color. Grid edits apply to the next load of the track. A manually corrected BPM receives confidence 1, representing the user's explicit correction.

## Original demonstrations

Four original locally synthesized WAVs are available: **After Hours** (124 BPM), **Concrete Pulse** (128), **Blue Current** (120) and **Late Transit** (132). Each contains 128 beats of synthesized drums, bass and chord tones. No copyrighted recordings or third-party samples are embedded. They are clearly labeled `DECKROOM Originals` / `ORIGINAL DEMO`. The synthesis worker creates real stereo 16-bit / 22.05 kHz PCM, which follows the normal import, decode, waveform and key-analysis path.

Demo BPM and initial beat position are exact composition inputs; confidence 1 for those fields is intentional. Demo key remains the measured estimate. Demo creation never starts playback. Repeated demo loads reuse the same stable IDs instead of adding duplicate tracks.

## Verification

`tests/library-analysis.test.ts` checks a real periodic audio signal's tempo, silence handling, frequency-band separation, a C-major chroma fixture, short clips and a generated demo's WAV structure, duration, waveform and measured tempo. `tests/library-backup.test.ts` checks lossless waveform/cue/loop serialization, playlist reference cleanup, binary audio round-tripping, schema rejection and unsafe artwork filtering.

Run these with `npx vitest run tests/library-analysis.test.ts tests/library-backup.test.ts`. Real browser import, reload, download and IndexedDB quota behavior require browser integration checks; unit tests do not claim to verify browser persistence.

## Smart playlists and harmonic preparation

Smart playlists apply live BPM bounds, key and favorite rules without duplicating audio. The harmonic wheel filters the user's actual analyzed/manual Camelot keys to the same key, adjacent numbers and relative major/minor; suggestions sort matching library tracks by tempo proximity. They are assistive estimates, not generated song recommendations. Table column width/order preferences persist locally and can be reset. Browser integration tests cover smart-rule filtering and the harmonic selection interface.

`tests/browser/library.spec.ts` verifies original audio decoding after reload, concurrent metadata/playlist writes, a ten-file backup/delete/restore roundtrip, and relinking a metadata-only restore while retaining preparation. Physical storage exhaustion and browser eviction have not been induced by those tests.

## Selection and preparation workflows

Click a row to select it. Command-click / Control-click toggles additional tracks; Shift-click selects a contiguous range in the current sort/filter. With focus in the table, Up/Down/Home/End navigate, Shift extends the range, Command-A / Control-A selects the filtered collection, Space toggles the focused row and Escape clears the multi-selection. Enter loads the focused track into Deck A. Multi-selected rows can be dropped onto a manual playlist as a group; deck drops still carry the specifically dragged track.

The bulk toolbar prepares selected tracks, appends tags, sets genre/rating/favorite/color, adds tracks to the queue or a manual playlist, creates a new playlist from the selection, and removes selected tracks with an explicit UI confirmation. Bulk metadata writes preserve per-track cues, loops and grids. Search history stores the twelve most recent nonempty searches when Enter is pressed or the search field loses focus; native input suggestions recall them. The filters panel can clear recent searches.

Table headers can be dragged to reorder columns. Drag a header's right edge to resize; double-click the edge restores that column's width. Order and widths persist across reloads. **Reset columns** restores defaults.

## External playlist references

The sidebar's **Import M3U or PLS playlist** action reads M3U, UTF-8 M3U8 and PLS text up to 2 MB / 10,000 references. It resolves each entry against audio already imported into the local collection, first by filename and then by an exact EXTINF/PLS title if available. Local paths are treated only as text identifiers; they do not grant filesystem access. Remote HTTP/FTP/data/blob references are reported unresolved and never fetched. Ambiguous duplicate filenames are reported, not selected arbitrarily. Repeated references to the same resolved track are deduplicated while first-occurrence order is retained.

A complete import report shows the number matched, unresolved and deduplicated, with every unresolved reference and its reason. Import missing audio before retrying the playlist. This importer does not copy audio from file paths and does not implement remote streaming playlists.

## Library acceptance coverage and remaining boundaries

| Capability                                                                            | Status and evidence                                                                                                             |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Import ten audio files, actual decoded waveforms, metadata fallback                   | Implemented; Chrome integration test imports ten generated WAVs and decodes restored audio.                                     |
| IndexedDB audio and preparation survive reload                                        | Implemented; Chrome reload checks cues, loops, favorites, rating, grid, playlist membership and decoded signal.                 |
| Full and metadata-only backups, relinking                                             | Implemented; Chrome download/delete/restore and missing-audio/relink scenarios. Audio backup is bounded to 128 MB source audio. |
| Search, history, sort, rating, favorites, tags and bulk preparation                   | Implemented; targeted browser interactions test range/additive/keyboard selection and persistent bulk updates.                  |
| Manual and smart playlists                                                            | Implemented; rule evaluation is unit tested and smart-rule UI uses imported track data.                                         |
| M3U/M3U8/PLS references                                                               | Implemented for existing local audio only; parsing/order/ambiguity tests and browser unresolved-report test.                    |
| Camelot wheel and compatible suggestions                                              | Implemented against measured/manual keys; approximate analysis must still be checked by ear.                                    |
| Column order and width preferences                                                    | Implemented and tested across browser reload.                                                                                   |
| Nested playlist folders, auto file deduplication, source-file tag writing             | Not implemented. Metadata changes remain in DECKROOM's database.                                                                |
| Streaming huge tracks, filesystem directory watches, multi-resolution waveform caches | Not implemented. Decode/cache/import budgets apply; waveform metadata is loaded for the collection.                             |
| Phrase/structure/chord detection or calibrated key probability                        | Not implemented. BPM/key estimates and their limitations are described above.                                                   |
| Browser quota exhaustion/eviction recovery tests                                      | Not induced. Failures are surfaced and backup/relink paths exist.                                                               |

`tests/library-playlist.test.ts` adds local-reference parsing, duplicate/ambiguity behavior, Camelot wrapping and smart-rule checks. `tests/browser/library.spec.ts` additionally checks selection, bulk edits, local-only playlist reports, recent searches and column preferences. Browser tests import the library module URL that the app actually loaded, avoiding a duplicate singleton when Vite appends a hot-reload query string.
