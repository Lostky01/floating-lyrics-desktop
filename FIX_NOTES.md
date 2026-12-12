# Floating Lyrics — sync parity and window-priority fix

## Restored Chrome-extension sync behavior

- Global offset remains `-5.0s` to `+5.0s` in `0.1s` steps.
- “Lyrics are late” adds `0.3s` to the current song's correction.
- “Lyrics are early” subtracts `0.3s` from the current song's correction.
- Repeated clicks accumulate and are rounded to `0.1s` precision.
- Per-song values remain keyed by the track key and persist in `songOffsets`.
- Button clicks now use an explicit main-process IPC adjustment, avoid renderer-side read/modify/write races, and show a visible result or error.
- The current-song offset display now refreshes when the active track or saved offsets change.
- Rendering still uses `position + global offset + per-song offset + compositor lead`, exactly once. LRC source timestamps and cache entries are not modified.

## Window-priority behavior

- New installations default to **Normal window** rather than the old implicit **Above fullscreen apps** default.
- Legacy v3 settings that only contain the old default `screen-saver` value migrate to Normal once. Explicit Floating selections are retained; users can choose either topmost mode again.
- In Normal mode, the Windows region watcher checks the actual native Z-order and positions the overlay directly behind the active foreground application without activating either window. It checks the actual order on every poll, even when the foreground HWND has not changed. It leaves the last placement intact when the desktop shell is foreground so the overlay can remain visible over wallpaper.
- Removed the startup workaround that temporarily promoted the overlay into the topmost band. PowerShell watcher stderr is now captured in the app log for diagnosis.
- Always on top and Above fullscreen apps retain their selected topmost levels.
- Drag/protected-area editing temporarily lifts a Normal overlay and restores its saved priority when editing ends.
- The latest transparent-window composition recovery from the supplied desktop project is preserved.

## Verification

- JavaScript syntax checks: passed.
- Automated test suite: **99 passed, 0 failed**.
- The PowerShell/Win32 Z-order path still needs a real Windows runtime check; this build environment cannot execute Windows PowerShell or Electron's Windows window manager.


## Sync loading + visualizer color controls (2026-12-08)
- The Sync tab now reads the active song offset through a dedicated main-process IPC action rather than depending on the renderer storage read completing.
- Active song key resolution uses the playback clock first and current track metadata as a fallback, so the value can render while the first clock sample is pending.
- Per-song +0.3/-0.3 adjustments are applied in the main process and return the resulting value for immediate UI feedback.
- Restored visualizer color mode controls: automatic cover palette, single custom color, and two-color custom gradient.
- Visualizer color mode is applied at the canvas renderer, preserving the existing visualizer styles, boldness, scale, and position controls.


## Karaoke letter spacing and package size
- Added a per-style Karaoke Sweep `Letter spacing` slider (0.00–0.18em) with a live numeric readout. The default is 0.06em; the existing outline-width control remains independent.
- The slider only affects non-classic letter-by-letter Karaoke looks, leaving classic word sweep and other lyric styles unchanged.
- Limited packaged Chromium locale resources to `en-US` and retained maximum NSIS compression.
- Electron packages Chromium, Node.js, and Electron runtime DLLs. A roughly 99 MB compressed Windows installer is already close to the practical floor for this Electron-based app; larger reductions would require removing functionality/runtime components or moving to a different app framework.

## Sync tab stuck on "Waiting for active song…" (2026-12-08)
- The song key for the Sync tab now comes from the same clock the overlay uses (`songOffsets[clock.key]`), not only from the session picker, so a transient "no session" sample can no longer leave the tab waiting forever.
- The Sync tab has a fallback: if the watcher says "no song", it reads the overlay clock + saved offsets from the settings store; "Lyrics are late/early" falls back the same way.
- Every Sync IPC call has a 3 s timeout (a stalled watcher shows an error instead of freezing the old text) and calls never overlap.
- The tab no longer re-queries on every clock sample (~4/s); only when the song or the saved offsets change, plus every 2 s.
- If the watcher still has no song, it logs why once every 10 s (`sync: no active song (...)`) in watcher.log.
- New test: test/sync-active-song.test.js (real main process, fake Electron).

\n## Text glow rectangle regression fix
- Kinetic Stack inherited the base `.line` multi-layer `text-shadow`; its `.m` word wrappers use `overflow:hidden` for the rise animation, clipping inherited shadows to rectangular wrapper bounds.
- Removed inherited shadows from Kinetic Stack and moved the shadow to a `drop-shadow()` on the clipped wrapper's rendered alpha, so the glow follows glyph silhouettes.
- Classic Karaoke Sweep now applies its drop shadow to each `.kw` word span instead of the whole line and explicitly clears background/box-shadow/filter leakage from the line container.
- Added explicit transparent background resets for both modes so other style/effect rules cannot paint rectangular backing blocks.


## Ransom note options, new typography styles, four styles removed
- Removed the styles **Minimal clean, Rounded pill, Embossed, Duotone glow** (dropdown, settings schema, overlay CSS). Saved settings that still name one of them fall back to the default style once on start, and their saved options are dropped.
- **Ransom note** now has: Paper (classic, pastel, newsprint, neon, cover colors, mono, noir), Cut shape (square, torn, rounded, mixed), Letter fonts (selected, mixed serif, mixed wild), Tilt, Size variety, Shadow (soft, hard, none), Letter case, plus animation settings:
  - Enter animation: none (default, same as before), stamp, pop, drop, spin, slide, snap
  - Enter timing: with singing (each letter lands when it is sung), cascade, at once
  - Idle motion: none (default), shuffle (stop-motion), wobble, flutter
  - Motion speed
  - Enter animations are scrubbed from the playback clock like the other word effects, so seeking stays in sync.
- Eight new typography styles: **Rubber stamp, Slot roll, Decrypt, Rubber band, Sliced, Neon flicker-on, Long shadow, Letterspace**. Each has position/align/case settings, and some have their own (stamp frame and tilt, slot roll length, decrypt character set, long-shadow length and direction, letterspace spread).
- New tests: `test/typography-styles.test.js` (style registry, dropdown/style parity, schema coverage, migration, ransom options).
- Verification: syntax checks pass; 115 of 117 tests pass. The two failures (`layout.test.js`, looking for a `lyricsScale` control) were already failing in the supplied build and are unrelated. New styles were also rendered in headless Chromium with no script errors; the Electron window itself was not run.


## Visualizer setting now persists across restarts
- Cause: `popup.js` switched the saved visualizer option back off on every launch (it assumed Windows capture always needs a fresh click), and the audio capture runs inside the settings window, which does not exist when the app starts hidden in the tray.
- Now the option stays saved. At launch the app creates the settings window hidden (also when started with `--hidden` at login) and starts the capture itself, using a simulated user gesture, with retries after 3 s, 10 s and 30 s in case the audio device is not ready yet.
- If it still cannot start, the box shows unchecked with a message, the saved setting is kept so the next launch tries again, and ticking the box retries immediately. A failure after you tick the box turns the option off as before.
- The Windows capture itself could not be run here (no Windows or Electron in the build sandbox). The restore logic was tested in headless Chromium with a stubbed capture, and a log line `visualizer: restored from saved setting` appears in the app log when it works.


## Wrong cover on songs that appear on several releases
- Cause: when Windows gives no thumbnail, the app falls back to an iTunes catalog search. It matched on song title and artist only and took the first hit, so a song that exists on several releases (original soundtrack, "Golden", a rhythm-game soundtrack, ...) could get another release's cover, e.g. "True Story" showing the Persona 4: Dancing All Night cover while the original soundtrack was playing.
- Now the album reported by the player is used: it first looks up that album, then the song restricted to releases whose album name matches (edition suffixes in brackets are ignored). If the album is known but no release matches, no cover is shown instead of a wrong one. Without album info the old title + artist matching still applies. Logic lives in `src/main/cover-match.js` with tests in `test/cover-match.test.js`.
- The log now says which release a fallback cover came from: `cover: catalog fallback received ... from release "..."`. A line `cover: received N bytes` instead means the cover came straight from Windows/Spotify, not from the catalog.


## Visualizer ticked after restart but not drawing
- Symptom: after a restart the Music visualizer box was ticked but nothing rendered until it was unticked and ticked again.
- Likely cause: the Windows loopback capture is restarted at launch, often before any audio is playing (or before the output device settles after login), and can then stay silent. Re-ticking works because it opens a fresh capture while audio is playing.
- Fix: a watchdog (`src/main/visualizer-guard.js`). While music plays and the saved option is on, it checks the capture in the settings window: when play starts (after 2.5 s), every 6 s while playing, and 3 s after waking from sleep. If the capture is not running, or has heard no signal for 4 s, it starts or restarts it, the same thing ticking the box does, using a simulated user gesture. After 4 failed fixes in a row it backs off to once a minute, so a genuinely silent track or a broken device cannot cause constant restarts.
- The log shows `visualizer guard (periodic): restarted` (or `started` / `failed`) each time it had to intervene. If you see `restarted` on every check, the capture is getting no signal at all from Windows: send that log section.
- Tested: the guard logic (`test/visualizer-guard.test.js`) and the page-side health/restart functions in headless Chromium with a silent and an audible fake stream. The real Windows loopback capture was not run here.


## Visualizer still not drawing after restart (v0.1.1) + more lyric and cover styles
- The Desktop tab showed `Visualizer: off — Visualizer is off. Enable it from the Lyrics tab.` while the box was ticked. That text is the app's starting value, so no start attempt had reached the app at all: the capture simply never began, and ticking the box was the only thing that started it.
- The capture now has three independent triggers that share one attempt (a single-flight lock, so they can never open two captures): (1) the settings page starts it itself as soon as it loads with the option saved on, (2) the app starts it at launch, (3) the watchdog checks while music plays and restarts a silent or missing capture. An automatic start that is refused for lack of a click falls back to Windows' desktop-audio constraint, which needs no click.
- The Desktop tab has a new line: `Visualizer auto-start: saved ON · <what happened>`. If it still fails, that line (and the `visualizer:` lines in the log folder, tray menu > Open log folder) say why.
- The version is now 0.1.1 so you can confirm which build is running.
- New lyric styles: **Redacted** (black bars wipe off as words are sung), **Hanging sign** (words swing in from a hinge), **Echo trail** (ghost copies collapse into the word), **Underline draw** (underline draws across each word, with a thickness setting), **Viewfinder** (corner brackets jump to the current word), **Letter hop** (letters hop as they are sung, with a height setting).
- New covers: **Film strip**, **Spinning coin**, **Floating card**, **Spotlight**, **Taped photo**, **Morphing blob**.
- Tests: `test/visualizer-restore.e2e.test.js` runs the real main process against a fake Electron with the option saved on; the new styles are covered in `test/typography-styles.test.js`. 132 of 134 pass; the 2 failures (`layout.test.js`, `lyricsScale`) were already failing in the supplied build.
- Not verified here: the real Windows loopback capture (no Windows/Electron in the build sandbox).
