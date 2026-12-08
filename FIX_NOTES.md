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
