'use strict';
const { BrowserWindow } = require('electron');
const path = require('node:path');
const { watch } = require('./diag');
const { note } = require('./visualizer-guard');

let win = null;
const RESTORE_RETRY_MS = [3000, 10000, 30000];   // audio devices can still be starting when the app launches at login

// The loopback capture runs in this window's page, so a saved "visualizer on" must be started again every launch.
// executeJavaScript(..., true) counts as a user gesture, which Chromium requires before it allows screen/audio capture.
function restoreVisualizer(w, store, log, attempt = 0) {
  if (!store.get('visualizer') || w.isDestroyed()) return;
  w.webContents.executeJavaScript('window.startVisualizerCapture ? window.startVisualizerCapture(true) : false', true)
    .then(ok => {
      if (ok) { note('launch: capture running', false); return log('visualizer: restored from saved setting'); }
      note(`launch: not started (try ${attempt + 1})`);
      log(`visualizer: restore attempt ${attempt + 1} did not start the capture`);
      if (attempt < RESTORE_RETRY_MS.length) setTimeout(() => restoreVisualizer(w, store, log, attempt + 1), RESTORE_RETRY_MS[attempt]);
      else log('visualizer: saved setting could not be restored; tick the box in settings to start it');
    })
    .catch(e => { note(`launch: error ${e.message}`); log(`visualizer: restore failed: ${e.message}`); });
}

function openSettings(store, log = () => {}, { show = true } = {}) {
  if (win && !win.isDestroyed()) {
    if (!show) return win;
    if (win.isMinimized()) win.restore(); win.show(); win.focus(); return win;
  }
  win = new BrowserWindow({
    width: 460, height: 720, minWidth: 380, minHeight: 480, title: 'Floating Lyrics', backgroundColor: '#12121c', autoHideMenuBar: true, show,
    icon: path.join(__dirname, '../../assets/icon.png'),
    webPreferences: { preload: path.join(__dirname, '../renderer/preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.removeMenu();
  store.attach(win.webContents);
  watch(win.webContents, 'settings', log);
  win.loadFile(path.join(__dirname, '../renderer/settings.html'));
  win.webContents.once('did-finish-load', () => restoreVisualizer(win, store, log));
  win.on('close', e => { if (store.get('visualizer')) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
  return win;
}
const getSettingsWindow = () => win;
module.exports = { openSettings, restoreVisualizer, getSettingsWindow };
