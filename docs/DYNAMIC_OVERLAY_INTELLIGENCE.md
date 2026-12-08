# Dynamic Overlay Intelligence

- Foreground window geometry is sampled by `src/helper/region-watch.ps1` at 4 Hz using Win32 window APIs and DWM extended frame bounds.
- The helper reports physical screen-pixel rectangles. Electron converts overlay-local DIP rectangles to physical screen coordinates with `screen.dipToScreenRect`.
- The renderer reports only three independent regions: album cover, current lyric line, and visualizer canvas.
- `src/main/regions.js` calculates overlap. Only a meaningful intersection hides the affected element; no lyric size, alignment, clock, or synchronization state is changed.
- Region visibility is restored automatically when the foreground window no longer overlaps. Positions remain in their saved cover/visualizer settings (remember mode); collision handling never moves or resets them.
- Existing fullscreen auto-hide remains an optional whole-overlay safety override, scoped to the display hosting the overlay.
- The visualizer now supports a true PCM waveform from `getByteTimeDomainData`, in addition to the FFT spectrum modes. Waveform boldness is compensated for the visualizer scale so it remains legible when the canvas is reduced.

Windows runtime verification is still required for DPI mapping, DWM bounds, and PowerShell window tracking on the user's multi-monitor setup.


## Protected wallpaper regions and smart lyric layout

- `protectedAreas` is a persistent list of normalized `{x,y,width,height}` rectangles in the selected overlay display's viewport. It is edited by drawing rectangles on the transparent overlay; coordinates are normalized so they survive resolution changes.
- The lyric layout pass applies a configurable maximum width and optional word wrapping, measures the rendered lyric element, and selects the nearest non-overlapping candidate around protected rectangles and the visible album cover.
- If every candidate intersects a protected region, the current lyric line is hidden until a free placement becomes available. The layout pass does not change lyric font size, karaoke timing, word animation, synchronization clock, or manual cover/visualizer transforms.
- The protected-area editor temporarily enables mouse input on the overlay. Drawing and editing are opt-in; normal playback remains click-through.
