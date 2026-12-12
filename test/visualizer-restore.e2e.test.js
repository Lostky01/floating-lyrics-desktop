// Runs the real main.js against a fake Electron with the visualizer saved as ON, to prove the wiring:
// the hidden settings window is created, the capture is started in it, and the watchdog fixes a silent capture.
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module');
const { EventEmitter } = require('node:events');

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-viz-'));
fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({ visualizer: true }));
const wins = [], handlers = {};
class FakeWC extends EventEmitter {
  constructor() { super(); this.sent = []; this.js = []; this.reply = () => true; }
  send(c, p) { this.sent.push([c, p]); } isDestroyed() { return false; }
  async executeJavaScript(code, gesture) { this.js.push({ code, gesture }); return this.reply(code); }
}
class BrowserWindow extends EventEmitter {
  constructor(o) { super(); this.o = o; this.destroyed = false; this.visible = false; this.webContents = new FakeWC(); wins.push(this); }
  setAlwaysOnTop() {} setIgnoreMouseEvents() {} setBounds() {} getBounds() { return { x: 0, y: 0, width: 1920, height: 1079 }; } removeMenu() {}
  loadFile(f) { this.file = path.basename(f); setImmediate(() => { this.emit('ready-to-show'); this.webContents.emit('did-finish-load'); }); }
  showInactive() { this.visible = true; } show() { this.visible = true; } hide() { this.visible = false; } focus() {} isMinimized() { return false; }
  isVisible() { return this.visible; } isDestroyed() { return this.destroyed; } destroy() { this.destroyed = true; this.emit('closed'); }
}
const fakeElectron = {
  app: { requestSingleInstanceLock: () => true, setAppUserModelId() {}, on() {}, whenReady: () => Promise.resolve(), getPath: () => userData, getVersion: () => '0.0.0',
    isPackaged: false, getAppPath: () => '/app', quit() {}, setLoginItemSettings() {} },
  ipcMain: { handle: (n, fn) => { handlers[n] = fn; } }, powerMonitor: { on() {} }, shell: { openPath() {} },
  nativeImage: { createFromPath: () => ({}), createFromBuffer: () => ({ isEmpty: () => false, resize() { return this; }, toBitmap: () => Buffer.from([1, 2, 3, 255]), toJPEG: () => Buffer.from('jpg') }) },
  globalShortcut: { register: () => true, unregisterAll() {} }, BrowserWindow,
  Tray: class { on() {} setImage() {} setToolTip() {} setContextMenu() {} }, Menu: { buildFromTemplate: t => t },
  screen: { on() {}, getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }), getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }), getCursorScreenPoint: () => ({ x: 5, y: 5 }) }
};
const load = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? fakeElectron : load.call(this, req, ...rest); };
let media;
require('../src/main/media').Media = class extends EventEmitter { constructor() { super(); media = this; this.status = { running: true }; } start() {} stop() {} refresh() {} alive() { return true; } };
process.argv.push('--hidden');
global.fetch = async () => ({ ok: false, json: async () => ({}), text: async () => '' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('app started hidden with a saved visualizer creates the hidden settings window and restores the capture with a user gesture', async () => {
  require('../src/main/main.js'); await sleep(80);
  const settings = wins.find(w => w.file === 'settings.html');
  assert.ok(settings, 'settings window must exist even when the app starts in the tray');
  assert.equal(settings.o.show, false, 'and stay hidden');
  const call = settings.webContents.js.find(c => /startVisualizerCapture\(true\)/.test(c.code));
  assert.ok(call, 'capture restore was never requested');
  assert.equal(call.gesture, true);
});

test('when music plays the watchdog checks the capture and restarts a silent one', async () => {
  const settings = wins.find(w => w.file === 'settings.html');
  settings.webContents.js.length = 0;
  settings.webContents.reply = () => 'restarted';
  media.emit('state', [{ app: 'Spotify.exe', status: 'Playing', title: 'Song', artist: 'Band', album: 'A', pos: 12, dur: 210, rate: 1, cover: Buffer.from('x').toString('base64') }], Date.now());
  await sleep(3200);
  const check = settings.webContents.js.find(c => /visualizerHealth/.test(c.code));
  assert.ok(check, 'watchdog never checked the capture after play started');
  assert.equal(check.gesture, true);
});

test.after(() => setTimeout(() => process.exit(0), 20).unref());   // main.js keeps timers running

test('the Desktop tab status says what the app did about the saved visualizer', async () => {
  const status = await handlers['desktop:status']();
  assert.equal(status.visualizerAuto.saved, true);
  assert.ok(status.visualizerAuto.last, 'a last result is reported');
});
