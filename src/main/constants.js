'use strict';

// Keys that live only in memory (never written to settings.json).
const VOLATILE = ['clock', 'track', 'debug', 'showWhilePaused', 'pausedOpacity'];

// Same option order as the extension's popup.
const STYLES = ['float', 'subtitle', 'box', 'karaoke', 'neon', 'outline', 'glass', 'pop', 'gradient', 'wave', 'typewriter',
  'glitch', 'retro', 'marker', 'cinema', 'burst', 'ring', 'ticker', 'cursor', 'ransom', 'assemble', 'crawl', 'kinetic', 'solo',
  'mask', 'drop', 'blurin', 'flip', 'split', 'shout', 'hollow', 'stamp', 'slot', 'decode', 'rubber', 'slice', 'flicker', 'longshadow', 'tracking', 'redact', 'swing', 'echo', 'underline', 'focus', 'hop'];

// Styles removed from earlier builds; saved settings that still name one fall back to the default.
const REMOVED_STYLES = ['minimal', 'pill', 'emboss', 'duotone'];

// Overlay features that need the cursor position (the overlay is click-through, so it can't see the mouse itself).
const CURSOR_STYLES = ['cursor'];
const CURSOR_COVERS = ['tilt', 'pet'];

// Extension settings (chrome.storage.local) -> overlay/popup read these. Defaults mirror popup.js.
const DEFAULT_SETTINGS = {
  enabled: true, offset: 0, songOffsets: {}, style: 'float', font: 'Poppins', italic: false, fps60: false, syncHud: false,
  wordStretch: 1, coverStyle: 'fade', coverShape: 'soft', coverPos: 'br', coverSize: 32, coverOpacity: 0.6, coverSpeed: 1,
  coverScale: 1, coverX: 0, coverY: 0, visualizerScale: 0.45, visualizerX: 0, visualizerY: 0, visualizerRotation: 0, visualizerBoldness: 4, visualizerContourBoldness: 4, visualizerWaveHeight: 1.5,
  lyricSmartLayout: true, lyricMaxWidth: 65, lyricMaxHeight: 40, lyricWrap: true, wordOffset: 0, protectedAreas: [],
  size: 1, color: '#ffffff', customColor: false, coverColor: '#ffffff', customCoverColor: false, visualizer: false, visualizerStyle: 'bars', styleOpts: {}
};

// Desktop-only behaviour (see plan sections 3-8).
const DEFAULT_DESKTOP = {
  autostart: true,
  idleTimeoutSec: 30,        // -1 = never tear down, 0 = right after the grace period
  graceMs: 1500,             // gap between songs looks like a stop; don't react to it
  pauseMode: 'hide',         // hide | fade | dim
  pauseFadeSec: 5,           // for pauseMode 'fade'
  pauseDim: 0.35,            // for pauseMode 'dim'
  teardown: 'destroy',       // hide | destroy
  allowApps: '',             // comma list, matched against the player's app id; empty = any player (Spotify app AND browsers). Order = priority.
  preferApps: 'spotify',     // when several players are playing at once, these win (not exclusive)
  blockApps: '',
  v: 3,                      // v2 follows browsers; v3 enables combined fullscreen + dynamic region hiding
  display: 'primary',        // primary | cursor | display:<id>
  alwaysOnTopLevel: 'normal', // normal (behind active apps) | floating | screen-saver
  fullscreenAutoHide: true,
  dynamicOverlay: true,       // independently hide only overlay regions intersected by the foreground app
  collisionBehavior: 'independent',
  restorePositions: 'remember',
  hotkeys: { toggle: 'Control+Alt+L', earlier: 'Control+Alt+Left', later: 'Control+Alt+Right', style: 'Control+Alt+S' },
  importedExtension: false
};

module.exports = { VOLATILE, STYLES, REMOVED_STYLES, CURSOR_STYLES, CURSOR_COVERS, DEFAULT_SETTINGS, DEFAULT_DESKTOP };
