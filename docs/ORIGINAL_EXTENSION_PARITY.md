# Original extension parity

The uploaded `floating-lyrics` extension was used as the behavioral reference.

## Ported / aligned

- The desktop renderer retains the original extension's Shadow-DOM lyric and album-art renderer, including the original cover modes, positioning, masks, animation and lyric effects. Desktop-specific additions (multi-colour palette, visualizer canvas and edit mode) remain layered around it.
- The cover colour scoring now follows the original extension's vivid-colour bucket scoring and sampling density. Desktop still extracts companion colours for gradients.
- The Windows thumbnail reader now uses WinRT `DataReader`, avoiding the Windows PowerShell 5.1 `AsStreamForRead` overload that failed in the supplied debug log.
- The desktop lyric clock now uses the timestamp emitted by the media helper at the time the SMTC position was sampled, instead of the later IPC receive time.

## Platform-specific difference

The extension reads Spotify Web's page-world HTMLMediaElement and Spotify's visible playback clock. It estimates a constant offset by voting on second-rollover brackets. The desktop app reads Windows Global System Media Transport Controls (SMTC), which does not expose the same DOM playback clock or media-element identity. That browser-only voting algorithm cannot be copied verbatim into the desktop process. The desktop clock therefore keeps the existing phase-locked estimator and uses the more accurate SMTC sample timestamp.

## Runtime verification still required

The PowerShell WinRT thumbnail read and Windows SMTC timestamps must be exercised on the target Windows machine with Spotify Desktop and a browser player. The automated Node tests cannot emulate Windows WinRT or real Spotify playback.


## Sync and window-priority parity

- The Sync tab keeps the extension's global `offset` slider (-5 to +5 seconds, 0.1-second steps).
- Per-song corrections remain keyed by the original track key in `songOffsets`; “Lyrics are late” adds 0.3 seconds and “Lyrics are early” subtracts 0.3 seconds per click, rounded to 0.1-second precision.
- Rendering applies `position + offset + songOffsets[trackKey] + LEAD` once. Source LRC timestamps and cached lyrics are never rewritten.
- The untouched desktop window-priority default is Normal. Legacy v3 default screen-saver values migrate to Normal, while explicit Floating selections are retained. On Windows, the region watcher keeps a Normal-priority overlay immediately behind the active foreground application, but leaves its placement intact when the desktop shell is foreground so the overlay remains visible on wallpaper. Floating and screen-saver priorities are not reordered; interactive edit modes temporarily lift Normal priority and disable background ordering.
