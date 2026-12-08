'use strict';
const { BrowserWindow } = require('electron');
const path = require('node:path');
const { watch } = require('./diag');

let win = null;
function openSettings(store, log = () => {}) {
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return win; }
  win = new BrowserWindow({
    width: 460, height: 720, minWidth: 380, minHeight: 480, title: 'Floating Lyrics', backgroundColor: '#12121c', autoHideMenuBar: true,
    icon: path.join(__dirname, '../../assets/icon.png'),
    webPreferences: { preload: path.join(__dirname, '../renderer/preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.removeMenu();
  store.attach(win.webContents);
  watch(win.webContents, 'settings', log);
  win.loadFile(path.join(__dirname, '../renderer/settings.html'));
  win.on('close', e => { if (store.get('visualizer')) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
  return win;
}
module.exports = { openSettings };
