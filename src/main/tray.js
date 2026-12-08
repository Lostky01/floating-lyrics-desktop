'use strict';
const { Tray, Menu, nativeImage, app } = require('electron');
const path = require('node:path');

const IDLE_CHOICES = [[0, 'Right after pausing'], [10, '10 seconds'], [30, '30 seconds'], [60, '1 minute'], [300, '5 minutes'], [-1, 'Never']];
const PAUSE_CHOICES = [['hide', 'Hide'], ['fade', 'Stay, then fade out'], ['dim', 'Stay visible, dimmed']];

function createTray({ store, lifecycle, openSettings, openLogs, quit, toggle }) {
  const icon = n => nativeImage.createFromPath(path.join(__dirname, `../../assets/tray-${n}.png`));
  const icons = { idle: icon('idle'), playing: icon('playing'), off: icon('off') };
  const tray = new Tray(icons.idle);
  tray.on('click', openSettings);

  function refresh() {
    const d = store.getDesktop(), on = store.get('enabled') !== false;
    const kind = !on ? 'off' : lifecycle.state === 'playing' ? 'playing' : 'idle';
    tray.setImage(icons[kind]);
    const t = store.get('track'), c = store.get('clock');
    tray.setToolTip(!on ? 'Floating Lyrics (overlay off)' : c?.playing && t?.key ? `Floating Lyrics - ${t.key.replace('|', ' - ')}` : 'Floating Lyrics');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Show overlay', type: 'checkbox', checked: on, click: toggle },
      { type: 'separator' },
      { label: 'Close overlay after pause', submenu: IDLE_CHOICES.map(([v, label]) => ({
        label, type: 'radio', checked: d.idleTimeoutSec === v, click: () => store.setDesktop({ idleTimeoutSec: v }) })) },
      { label: 'When paused', submenu: PAUSE_CHOICES.map(([v, label]) => ({
        label, type: 'radio', checked: d.pauseMode === v, click: () => store.setDesktop({ pauseMode: v }) })) },
      { type: 'separator' },
      { label: 'Settings...', click: openSettings },
      { label: 'Open log folder', click: openLogs },
      { type: 'separator' },
      { label: 'Quit Floating Lyrics', click: quit }
    ]));
  }
  refresh();
  return { refresh };
}
module.exports = { createTray };
