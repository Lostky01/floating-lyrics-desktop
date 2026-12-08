# Floating Lyrics - desktop (Windows)

Your Chrome extension's overlay, styles, fonts, covers and lyric matching, running as a desktop app that follows
Windows' media session: the Spotify desktop app AND browser tabs (YouTube, YouTube Music, Spotify Web...). No login, no API key.
By default every player is followed and Spotify wins if two play at once (Settings -> Desktop -> Players).

## Run it

```
npm install
npm start            # opens the settings window; the tray icon appears
npm run debug        # same, with the log also printed to the console (cmd.exe)
npm test             # 33 unit/smoke tests (run anywhere, no Windows needed)
npm run dist         # installer + portable exe in dist/
```

Logs: tray icon -> *Open log folder* (`%APPDATA%\Floating Lyrics\logs\watcher.log`). Every step (helper start/exit,
track lookups with source + reason, overlay create/destroy, lifecycle changes, crashes) is logged there.

## How it is put together

```
src/main/      the "watcher": tray, media events, lyric lookup, cache, lifecycle, windows, hotkeys
src/helper/    smtc.ps1: PowerShell reading Windows' media session -> JSON lines
src/renderer/  overlay.js (your file, 3 changed lines), popup.js (your file, status block removed), preload shim
```

- `overlay.js` and `popup.js` still talk to `chrome.storage.local`; `preload.js` provides that API, backed by the
  watcher. The watcher writes the same `clock` and `track` records your background.js used to, so the phase-locked
  clock, word timing and all styles work unchanged.
- `lyrics.js` is background.js's pipeline lifted verbatim (plus a `why` field for the source-status line).
- Lifecycle: Idle -> Playing -> Paused (1.5 s grace -> pause behaviour -> idle timeout) -> Idle. Settings: tray or
  Settings -> Desktop tab.

## First run on your PC - check in this order

1. Start Spotify, play a song, then `npm start`. Settings window, bottom: **Player:** should show `Spotify... (Playing)`.
   If it says "Media helper not running", open the log; the line starting `[smtc]` has the PowerShell error.
2. Lyrics line should say which source matched. Overlay appears over the primary screen.
3. Pause: overlay stays ~1.5 s, then follows your *When paused* setting; closes after the idle timeout.
4. Skip tracks quickly: no flicker between songs. Let an ad play: overlay must stay hidden.
5. Sleep/wake the PC while playing; lyrics must not show stale text afterwards.

## Not built yet (and deliberate deviations from the plan)

- **Watcher is Electron's main process**, not a separate tiny process, so idle memory is roughly Electron's baseline
  (~50-80 MB), not the 5-10 MB the plan's "quit fully" row assumes. Destroying the overlay still frees its renderer.
- **The helper polls** (250 ms while playing, 1 s idle) instead of subscribing to WinRT events. Simpler to get right
  without a Windows machine to test on; cost is small but not exactly 0% idle. Upgrading to events is isolated to smtc.ps1.
- **Not implemented:** edit/drag mode, fullscreen-app auto-hide, auto-update, code signing, per-song cover/offset
  import beyond the JSON import. Multi-monitor supports "primary" and "screen with the mouse".
- Song offsets are keyed `title|artist` as before; Windows may spell multi-artist names differently from the web
  player, so a few imported per-song offsets may not match.
- Glass style's `backdrop-filter` can only blur what is inside the overlay window, not your desktop.


## Browser-extension parity update

The desktop overlay keeps the original extension's cover renderer and lyric animation model. This update aligns
the desktop artwork pipeline with the extension's vivid-colour bucket scoring, reads Windows SMTC thumbnails
through WinRT `DataReader` (avoiding the PowerShell 5.1 `AsStreamForRead` overload issue), and uses the media
helper's original sample timestamp for lyric-clock ingestion rather than the later IPC receipt time.

The desktop app still obtains playback position from Windows SMTC, not Spotify Web's page-world media element
and visible playback clock. Therefore the browser extension's DOM clock-voting correction cannot be copied
literally into the desktop app; this build preserves the SMTC source and removes avoidable timestamp latency.


## Dynamic Overlay Intelligence

On Windows, the foreground window's DWM bounds are sampled by a lightweight PowerShell helper at 4 Hz. The overlay renderer reports separate bounds for the current lyric line, cover, and visualizer; only intersecting elements are hidden. Their saved positions are never rewritten, so they reappear at the same scale and X/Y offsets when the foreground window moves away. Fullscreen auto-hide remains enabled as a whole-overlay safety override and is scoped to the monitor hosting the overlay.

The visualizer includes a true PCM waveform mode driven by `AnalyserNode.getByteTimeDomainData`, alongside the FFT spectrum modes. Waveform boldness is scale-compensated. Cover and visualizer each have independent scale and X/Y sliders; lyric font sizing, alignment, and synchronization are unchanged.

Windows runtime verification is still required for mixed-DPI coordinate conversion and actual foreground-window tracking on the target machine.

## Long lyrics and word timing

- **Maximum lyric height** (Settings -> Lyrics, default 40%): a lyric block is never taller than this share of the screen and
  never runs past the screen edge. It shrinks the *text size of that one line* (via `--size`, which every style
  multiplies into its font-size) down to 30% at most; if even that cannot fit, the line is clipped rather than overflowing.
  Wrapping, protected areas and the global Size setting behave as before. Collage layouts (word burst "scattered") use the
  whole screen by design and are not shrunk.
- **Word timing:** when the NetEase version is the same recording as the playing track (length within 1.5 s), its word times
  are used as-is. They used to be shifted onto the LRC reference, which is stamped by hand and usually leads the vocal, so
  sweeps/bursts/letters finished early. A disagreement over 0.8 s is still treated as a different cut and corrected.
  The status line (Settings -> Desktop) shows `Word timing: kept NetEase's own times (the LRC differed by -0.4s)` or what
  was shifted. **Word sweep timing** (Settings -> Lyrics) nudges word effects only, if your audio path adds latency.
- Songs cached with the old early timing are re-fetched once automatically.
