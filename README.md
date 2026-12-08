# Floating Lyrics

Floating Lyrics is a Windows desktop application that displays
synchronized lyrics and album artwork in a configurable overlay. It uses
the Windows System Media Transport Controls (SMTC) to detect media
sessions and playback position.

The application is built with Electron and includes a settings window
and system tray integration.

## Features

-   Synchronized lyrics for supported Windows media sessions, including
    Spotify desktop and supported browser players.
-   Multiple lyric display styles, fonts, animations, and positioning
    options.
-   Album artwork display with configurable appearance and color
    accents.
-   Audio visualizer with spectrum and waveform modes.
-   Visualizer color modes: automatic album-art palette, custom solid
    color, and custom two-color gradient.
-   Global and per-song lyric synchronization adjustments.
-   Per-song correction controls in 0.3-second increments.
-   Multi-monitor display selection.
-   Window priority settings.
-   Protected wallpaper regions and dynamic overlay awareness.
-   Independent positioning and scaling controls for the album cover and
    visualizer.
-   Settings persistence and import of Chrome extension settings.

## Requirements

-   Windows 10 or Windows 11.
-   Node.js and npm.
-   Windows Media Session support from the media player being used.

The application uses Windows-specific PowerShell helpers for
media-session access, audio capture, and foreground-window detection.

## Installation

Clone the repository and install the dependencies:

``` bash
git clone https://github.com/Lostky01/floating-lyrics-desktop.git
cd floating-lyrics-desktop
npm install
```

Start the application:

``` bash
npm start
```

The settings window will open and the application will add an icon to
the Windows system tray.

## Development

Run the application with debug logging enabled:

``` bash
npm run debug
```

Run the automated test suite:

``` bash
npm test
```

The tests use Node.js's built-in test runner and do not require a
Windows desktop session.

## Build

Create the Windows installer and portable executable:

``` bash
npm run dist
```

Build an unpacked application directory:

``` bash
npm run pack
```

Build output is written to the `dist/` directory.

## Synchronization

The Sync settings provide two adjustment levels:

-   **All songs:** applies a global offset from -5 to +5 seconds in
    0.1-second increments.
-   **This song only:** applies a correction to the active track in
    0.3-second increments.

" Lyrics are late " advances the lyric timing by 0.3 seconds per click.
" Lyrics are early " delays it by 0.3 seconds per click. Per-song
corrections are stored separately and are not written into the source
lyric files.

## Visualizer

The visualizer analyzes Windows desktop audio while enabled. Available
rendering modes include spectrum bars, mirrored bars, spectrum contour,
radial spectrum, and live waveform.

Color can be configured in three modes:

-   **Automatic:** uses colors extracted from the current album artwork.
-   **Single color:** uses a manually selected color.
-   **Gradient:** uses manually selected start and end colors.

The visualizer also provides independent controls for scale, screen
position, contour thickness, waveform thickness, and waveform height.

Audio analysis is performed locally. Audio is not recorded or
transmitted by the application.

## Project Structure

``` text
src/
  main/       Electron main process, media handling, lyric lookup, cache,
              lifecycle, window management, and IPC
  renderer/   Settings interface, lyric overlay, and renderer-side controls
  shared/     Shared lyric layout and fitting utilities
  helper/     PowerShell helpers for Windows media sessions and window tracking
assets/       Application icons and tray images
test/         Automated tests
docs/         Implementation notes and behavior documentation
```

## Logs

Application logs are available from the system tray menu through **Open
log folder**.

On Windows, logs are stored under:

``` text
%APPDATA%\Floating Lyrics\logs\
```

The main log file is `watcher.log`.

## Limitations

-   The application currently targets Windows.
-   Media detection depends on Windows SMTC. A player must publish a
    compatible media session to be detected.
-   Browser-extension playback-clock access is not available in the
    desktop application. Playback timing is based on Windows SMTC.
-   Audio visualizer capture requires a fresh user interaction after
    application startup.
-   Foreground-window tracking, mixed-DPI monitor behavior, and window
    ordering should be tested on the target Windows configuration.
-   Some browser players may expose different track metadata from their
    desktop counterparts. This can affect matching saved per-song
    corrections.

## Privacy

The application does not require a user account, Spotify login, or API
key.

Lyric lookup requests send track title and artist information to the
configured lyric providers. Album artwork and font resources may also be
fetched when required. Desktop audio analysis is performed locally while
the visualizer is enabled.