'use strict';
// The overlay: a transparent, always-on-top, click-through window covering one display.
// Created when music plays, destroyed (or hidden) when it is no longer needed. A watchdog restarts it if it crashes.
const { BrowserWindow, screen } = require('electron');
const path = require('node:path');
const { CURSOR_STYLES, CURSOR_COVERS } = require('./constants');
const { calculateOcclusion, validRect, intersection } = require('./regions');
const { watch } = require('./diag');

// "Window priority" setting values. Anything else (missing, corrupt, from an older version) means the default.
const PRIORITY_LEVELS = ['normal', 'floating', 'screen-saver'];
const DEFAULT_PRIORITY = 'normal';
const priorityOf = v => PRIORITY_LEVELS.includes(v) ? v : DEFAULT_PRIORITY;

class OverlayWindow {
  constructor({ store, log, desktop, onNativeOrder = () => {} }) {
    this.store = store; this.log = log; this.desktop = desktop; this.onNativeOrder = onNativeOrder;
    this.win = null; this.crashes = []; this.mouseTimer = null; this.gaveUp = false; this.editMode = false; this.protectedEditMode = false; this.fullscreenHidden = false;
    this.dynamicEnabled = this.desktop().dynamicOverlay !== false; this.regionRects = {}; this.foregroundRect = null; this.occlusion = { cover: false, lyrics: false, visualizer: false };
    for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, () => this._place());
    store.onChange(c => { if (c.style || c.coverStyle || c.__desktop) this._syncMouse(); });
  }

  // The saved priority must be applied whenever a window is created or shown, not only when the dropdown changes:
  // otherwise a fresh start ignores "Normal window" and the overlay sits above other apps until the setting is toggled.
  _applyPriority(win = this.win, level = this.desktop().alwaysOnTopLevel) {
    if (!win || win.isDestroyed()) return;
    let chosen = priorityOf(level);
    // Interactive edit tools must remain reachable even when the user's saved
    // priority is Normal. Temporarily lift the overlay only while editing.
    if (chosen === 'normal' && (this.editMode || this.protectedEditMode)) chosen = 'floating';
    try {
      if (chosen === 'normal') win.setAlwaysOnTop(false);
      else win.setAlwaysOnTop(true, chosen);
    } catch (e) {
      this.log(`overlay: priority ${chosen} failed: ${e.message}`);
      try { win.setAlwaysOnTop(chosen !== 'normal'); } catch {}
    }
    // Clearing WS_EX_TOPMOST alone does not put a newly shown normal window behind
    // an already-open maximized app. Publish its HWND so the Windows watcher can
    // place it immediately behind the current foreground window without activating it.
    try {
      const handle = win.getNativeWindowHandle?.();
      const hwnd = handle && handle.length >= 4
        ? (handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0))).toString()
        : '';
      this.onNativeOrder({ hwnd, mode: chosen, enabled: chosen === 'normal' && !(this.editMode || this.protectedEditMode) && win.isVisible() });
    } catch (e) { this.log(`overlay: native Z-order sync failed: ${e.message}`); }
  }

  _setInteractiveInput(enabled) {
    if (!this.exists()) return;
    const active = !!enabled;
    try { this.win.setFocusable?.(active); } catch (e) { this.log(`overlay: focusable toggle failed: ${e.message}`); }
    try { this.win.setIgnoreMouseEvents(!active, active ? undefined : { forward: true }); }
    catch (e) { this.log(`overlay: mouse input toggle failed: ${e.message}`); }
    if (active && !this.win.isVisible()) this.win.showInactive();
  }

  // Windows can briefly paint a transparent Electron window with its fallback
  // surface color. Reassert native alpha after the renderer has loaded and
  // again after the HWND is shown; this is independent of Z-order/priority.
  _restoreTransparency(win = this.win, reason = 'runtime') {
    if (!win || win.isDestroyed()) return;
    try { win.setBackgroundColor('#00000000'); }
    catch (e) { this.log(`overlay: transparent background (${reason}) failed: ${e.message}`); }
    try { win.setOpacity(1); }
    catch (e) { this.log(`overlay: opacity reset (${reason}) failed: ${e.message}`); }
  }

  _refreshNativeComposition(win = this.win) {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    // Never promote a Normal overlay to the topmost band, even briefly.
    // The old composition workaround caused a visible startup Z-order flash
    // and could leave the overlay above maximized applications.
    const saved = priorityOf(this.desktop().alwaysOnTopLevel);
    this._restoreTransparency(win, 'composition-refresh');
    this._applyPriority(win, saved);
    this.log(`overlay: startup composition restored (${saved})`);
  }

  exists() { return !!this.win && !this.win.isDestroyed(); }
  info() { return { exists: this.exists(), visible: this.exists() && this.win.isVisible(), gaveUp: this.gaveUp, crashes: this.crashes.length, dynamicEnabled: this.dynamicEnabled, occlusion: { ...this.occlusion } }; }

  sendVisualizerFrame(data) {
    if (!this.exists() || !this.win.webContents || this.win.webContents.isDestroyed()) return false;
    const clean = values => Array.isArray(values) ? values.slice(0, 512).map(v => Math.max(0, Math.min(255, Number(v) || 0))) : [];
    const frame = Array.isArray(data) ? { frequency: clean(data), waveform: [] } : {
      frequency: clean(data?.frequency), waveform: clean(data?.waveform)
    };
    this.win.webContents.send('visualizer:frame', frame);
    return true;
  }

  setDynamicEnabled(enabled) {
    this.dynamicEnabled = !!enabled;
    this._applyOcclusion();
  }

  updateForeground(rect, isFullscreen = false) {
    this.foregroundRect = validRect(rect) ? rect : null;
    let fullscreenOnOverlayDisplay = false;
    if (isFullscreen && this.foregroundRect && this.exists()) {
      const b = this._display().bounds;
      const dip = { x: b.x, y: b.y, width: b.width, height: b.height };
      let target = dip;
      try { if (typeof screen.dipToScreenRect === 'function') target = screen.dipToScreenRect(this.win, dip); } catch {}
      fullscreenOnOverlayDisplay = !!intersection(this.foregroundRect, target);
    }
    this.setFullscreenHidden(this.desktop().fullscreenAutoHide === true && fullscreenOnOverlayDisplay);
    this._applyOcclusion();
  }

  updateRegions(regions) {
    const next = {};
    for (const key of ['cover', 'lyrics', 'visualizer']) {
      const r = regions?.[key];
      if (!validRect(r)) continue;
      const b = this.exists() ? this.win.getBounds() : { x: 0, y: 0 };
      const dip = { x: b.x + r.x, y: b.y + r.y, width: r.width, height: r.height };
      try { next[key] = typeof screen.dipToScreenRect === 'function' && this.exists() ? screen.dipToScreenRect(this.win, dip) : dip; }
      catch { next[key] = dip; }
    }
    this.regionRects = next;
    this._applyOcclusion();
  }

  _applyOcclusion() {
    const next = calculateOcclusion(this.regionRects, this.foregroundRect, this.dynamicEnabled);
    if (Object.keys(next).every(k => next[k] === this.occlusion[k])) return;
    this.occlusion = next;
    if (this.exists() && !this.win.webContents.isDestroyed()) {
      try { this.win.webContents.send('overlay:occlusion', next); } catch (e) { this.log(`overlay: occlusion IPC failed: ${e.message}`); }
    }
  }

  _display() {
    const mode = this.desktop().display || 'primary';
    if (mode === 'cursor') return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    if (mode.startsWith('display:')) return screen.getAllDisplays().find(d => String(d.id) === mode.slice(8)) || screen.getPrimaryDisplay();
    return screen.getPrimaryDisplay();
  }

  // Bounds are set twice: Electron places a window on the wrong scale on mixed-DPI setups the first time.
  _place() {
    if (!this.exists()) return;
    const b = this._display().bounds;
    // 1px shorter than the screen so Windows never treats it as a fullscreen app (that hides the taskbar / alters other windows).
    const r = { x: b.x, y: b.y, width: b.width, height: b.height - 1 };
    this.win.setBounds(r); this.win.setBounds(r);
    this.regionRects = {};
    if (this.exists() && !this.win.webContents.isDestroyed()) this.win.webContents.send('overlay:report-regions');
  }

  show() {
    if (this.gaveUp) return;
    if (this.exists()) {
      this._place();
      if (!this.fullscreenHidden && !this.win.isVisible()) this.win.showInactive();
      this._setInteractiveInput(this.editMode || this.protectedEditMode);
      // Re-assert the native topmost level only after the HWND is visible. On
      // Windows, applying it during construction can leave a transparent
      // layered window showing its opaque fallback surface until toggled.
      this._applyPriority();
      this._syncMouse();
      return;
    }
    const w = this.win = new BrowserWindow({
      show: false, transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
      // Start non-topmost. Apply the requested level after the transparent
      // window is visible; setting it in BrowserWindow options is the startup
      // path that can leave a grey opaque surface on some Windows/DWM setups.
      skipTaskbar: true, focusable: !!(this.editMode || this.protectedEditMode), hasShadow: false, fullscreenable: false, alwaysOnTop: false,
      backgroundColor: '#00000000',
      webPreferences: { preload: path.join(__dirname, '../renderer/preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
    });
    w.setIgnoreMouseEvents(!(this.editMode || this.protectedEditMode), { forward: true }); // interactive only in edit modes
    this.store.attach(w.webContents);
    w.webContents.on('render-process-gone', (_e, d) => this._crashed(`renderer gone: ${d.reason}`));
    w.on('unresponsive', () => this._crashed('unresponsive'));
    watch(w.webContents, 'overlay', this.log);
    w.webContents.on('did-finish-load', () => {
      this._restoreTransparency(w, 'did-finish-load');
      // A second pass after Chromium's first compositor frame catches the
      // Windows fallback-gray surface seen before the priority menu is touched.
      setTimeout(() => this._restoreTransparency(w, 'post-load'), 120);
    });
    w.once('ready-to-show', () => {
      this._place();
      this._restoreTransparency(w, 'ready-to-show-before-show');
      if (!this.fullscreenHidden || this.editMode || this.protectedEditMode) w.showInactive();
      this._setInteractiveInput(this.editMode || this.protectedEditMode);
      this._restoreTransparency(w, 'ready-to-show-after-show');
      // Reassert alpha after Windows has had time to composite the visible HWND.
      // Priority is applied separately and must never be required to clear the surface.
      setTimeout(() => {
        if (this.win !== w || w.isDestroyed() || !w.isVisible()) return;
        this._restoreTransparency(w, 'post-show');
        this._refreshNativeComposition(w);
      }, 180);
      this._syncMouse();
      w.webContents.send('overlay:edit-mode', this.editMode);
      w.webContents.send('overlay:protected-edit', this.protectedEditMode);
      w.webContents.send('overlay:occlusion', this.occlusion);
      this.log('overlay: shown');
    });
    w.on('closed', () => { this._stopMouse(); this.onNativeOrder({ hwnd: '', mode: 'normal', enabled: false }); if (this.win === w) this.win = null; });
    w.loadFile(path.join(__dirname, '../renderer/overlay.html'));
    this._place();
    this.log('overlay: created');
  }

  setEditMode(enabled) {
    this.editMode = !!enabled;
    if (this.editMode && !this.exists()) this.show();
    if (this.exists()) {
      this._setInteractiveInput(this.editMode || this.protectedEditMode);
      this.win.webContents.send('overlay:edit-mode', this.editMode);
      if (this.editMode) this.win.showInactive();
      else if (this.fullscreenHidden && !this.protectedEditMode) this.win.hide();
      this._applyPriority();
    }
    this.log(`overlay: edit mode ${this.editMode ? 'on' : 'off'}`);
    return this.editMode;
  }

  setProtectedEdit(enabled) {
    this.protectedEditMode = !!enabled;
    if (this.protectedEditMode && !this.exists()) this.show();
    if (this.exists()) {
      this._setInteractiveInput(this.editMode || this.protectedEditMode);
      this.win.webContents.send('overlay:protected-edit', this.protectedEditMode);
      if (this.protectedEditMode) this.win.showInactive();
      else if (this.fullscreenHidden && !this.editMode) this.win.hide();
      else if (!this.editMode && !this.store.get('clock')?.playing && !this.store.get('showWhilePaused')) this.win.hide();
      this._applyPriority();
    }
    this.log(`overlay: protected-area edit ${this.protectedEditMode ? 'on' : 'off'}`);
    return this.protectedEditMode;
  }

  setFullscreenHidden(hidden) {
    const next = !!hidden;
    if (next === this.fullscreenHidden) return;
    if (next) { this.fullscreenWasVisible = this.exists() && this.win.isVisible(); this.fullscreenHidden = true; if (this.exists() && !this.editMode && !this.protectedEditMode) { this.win.hide(); this.onNativeOrder({ hwnd: '', mode: 'normal', enabled: false }); } return; }
    this.fullscreenHidden = false;
    const clock = this.store.get('clock');
    const shouldShow = this.store.get('enabled') !== false && (clock?.playing || this.store.get('showWhilePaused'));
    if (this.exists() && (this.editMode || this.protectedEditMode || shouldShow)) {
      this.win.showInactive();
      this._applyPriority();
    }
    this.fullscreenWasVisible = false;
  }
  setPriority(level) { this._applyPriority(this.win, level); this.log(`overlay: window priority ${priorityOf(level)}`); }

  // 'destroy' frees the renderer entirely (lowest idle memory); 'hide' keeps it loaded for instant wake-up.
  teardown() {
    this._stopMouse();
    if (!this.exists()) return;
    if (this.desktop().teardown === 'hide') { this.win.hide(); this.onNativeOrder({ hwnd: '', mode: 'normal', enabled: false }); this.log('overlay: hidden'); }
    else { this.onNativeOrder({ hwnd: '', mode: 'normal', enabled: false }); this.win.destroy(); this.win = null; this.log('overlay: destroyed'); }
  }

  // Watchdog: restart a crashed/hung overlay, but give up after 3 failures in a minute so it can never loop forever.
  _crashed(why) {
    this.log(`overlay: ${why}`);
    const now = Date.now(); this.crashes = this.crashes.filter(t => now - t < 60000); this.crashes.push(now);
    try { this.onNativeOrder({ hwnd: '', mode: 'normal', enabled: false }); this.win?.destroy(); } catch {} this.win = null; this._stopMouse();
    if (this.crashes.length > 3) { this.gaveUp = true; this.log('overlay: gave up restarting'); return; }
    setTimeout(() => this.onRestart?.(), 500);
  }
  resetWatchdog() { this.gaveUp = false; this.crashes = []; }

  // Global cursor poll, only while a cursor-following style is active.
  _syncMouse() {
    const s = this.store.get('style'), c = this.store.get('coverStyle');
    const need = this.exists() && this.win.isVisible() && (CURSOR_STYLES.includes(s) || CURSOR_COVERS.includes(c));
    if (need && !this.mouseTimer) {
      this.mouseTimer = setInterval(() => {
        if (!this.exists()) return this._stopMouse();
        const p = screen.getCursorScreenPoint(), b = this.win.getBounds();
        this.win.webContents.send('overlay:mouse', { x: p.x - b.x, y: p.y - b.y });
      }, 33);
    } else if (!need) this._stopMouse();
  }
  _stopMouse() { clearInterval(this.mouseTimer); this.mouseTimer = null; }
}
module.exports = { OverlayWindow };
