'use strict';
// One shared key/value state, exposed to the overlay and settings windows through the chrome.storage shim.
// Persistent keys go to settings.json; volatile keys (clock, track...) live in memory only.
const fs = require('node:fs'), path = require('node:path');
const { VOLATILE, STYLES, REMOVED_STYLES, DEFAULT_SETTINGS, DEFAULT_DESKTOP } = require('./constants');

class Store {
  constructor(dir, log) {
    this.dir = dir; this.log = log; this.file = path.join(dir, 'settings.json'); this.dfile = path.join(dir, 'desktop.json');
    this.state = { ...DEFAULT_SETTINGS }; this.volatile = {}; this.desktop = { ...DEFAULT_DESKTOP };
    this.targets = new Set(); this.listeners = new Set(); this.timers = {};
    fs.mkdirSync(dir, { recursive: true });
    Object.assign(this.state, this._read(this.file));
    // A style that no longer exists must not leave the overlay or the settings window without a valid style.
    if (!STYLES.includes(this.state.style)) this.state.style = DEFAULT_SETTINGS.style;
    if (this.state.styleOpts && typeof this.state.styleOpts === 'object') {
      this.state.styleOpts = { ...this.state.styleOpts };
      for (const k of REMOVED_STYLES) delete this.state.styleOpts[k];
    }
    const d = this._read(this.dfile); Object.assign(this.desktop, d, { hotkeys: { ...DEFAULT_DESKTOP.hotkeys, ...d.hotkeys } });
    // v1 saved "only follow spotify" to disk; from v2 on every player (browsers too) is followed, Spotify preferred.
    if ((d.v || 1) < 2) { if (String(d.allowApps || '').trim().toLowerCase() === 'spotify') this.desktop.allowApps = ''; this.desktop.v = 2; }
    // Dynamic region awareness is always enabled by default; v3 also enables the selected
    // combined fullscreen safety override once, while allowing the user to disable it later.
    if ((d.v || 1) < 3) { this.desktop.fullscreenAutoHide = true; this.desktop.dynamicOverlay = true; this.desktop.restorePositions = 'remember'; this.desktop.v = 3; }
    // v4 changes the untouched default from screen-saver topmost to Normal. Older versions
    // wrote their default into desktop.json on exit, so migrate that legacy default once.
    // Explicit Floating remains untouched; users may select either topmost mode again.
    if ((d.v || 1) < 4) {
      if (!('alwaysOnTopLevel' in d) || d.alwaysOnTopLevel === 'screen-saver') this.desktop.alwaysOnTopLevel = 'normal';
      this.desktop.v = 4;
    }
  }

  _read(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') this.log(`store: could not read ${f}: ${e.message}`); return {}; } }
  _write(f, data) { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, f); }   // atomic: a crash never leaves half a file
  _later(name, fn) { clearTimeout(this.timers[name]); this.timers[name] = setTimeout(fn, 300); }

  all() { return { ...this.state, ...this.volatile }; }
  get(k) { return k in this.volatile ? this.volatile[k] : this.state[k]; }

  // Same semantics as chrome.storage.local.set: merge keys, notify everyone (including the sender).
  set(obj) {
    const changes = {}; let persist = false;
    for (const [k, v] of Object.entries(obj)) {
      if (VOLATILE.includes(k)) this.volatile[k] = v; else { this.state[k] = v; persist = true; }
      changes[k] = { newValue: v };
    }
    if (persist) this._later('s', () => this._write(this.file, this.state));
    // IPC structured clone rejects browser/WinRT/native objects. Store state is JSON data;
    // normalize the broadcast to that contract before sending it to either renderer.
    let payload;
    try { payload = JSON.parse(JSON.stringify(changes)); }
    catch (e) { this.log(`store: dropped non-serializable state update: ${e.message}`); payload = {}; }
    for (const wc of this.targets) if (!wc.isDestroyed() && Object.keys(payload).length) { try { wc.send('state:changed', payload); } catch (e) { this.log(`store: IPC state broadcast failed: ${e.message}`); } }
    for (const fn of this.listeners) fn(changes);
  }

  getDesktop() { return this.desktop; }
  setDesktop(patch) {
    Object.assign(this.desktop, patch, patch.hotkeys ? { hotkeys: { ...this.desktop.hotkeys, ...patch.hotkeys } } : {});
    this._later('d', () => this._write(this.dfile, this.desktop));
    for (const fn of this.listeners) fn({ __desktop: patch });
  }

  onChange(fn) { this.listeners.add(fn); }
  attach(wc) { this.targets.add(wc); wc.once('destroyed', () => this.targets.delete(wc)); }
  flush() { for (const t of Object.values(this.timers)) clearTimeout(t); this._write(this.file, this.state); this._write(this.dfile, this.desktop); }
}
module.exports = { Store };
