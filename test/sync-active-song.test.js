// Runs the real main.js against a fake Electron + fake media helper, to check the wiring end to end.
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module');
const { EventEmitter } = require('node:events');

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-smoke-'));
const wins = [], handlers = {}, shortcuts = [];
class FakeWC extends EventEmitter { constructor() { super(); this.sent = []; } send(c, p) { this.sent.push([c, p]); } isDestroyed() { return false; } }
class BrowserWindow extends EventEmitter {
  constructor(o) { super(); this.o = o; this.destroyed = false; this.visible = false; this.webContents = new FakeWC(); wins.push(this); }
  setAlwaysOnTop() {} setIgnoreMouseEvents() {} setBounds() {} getBounds() { return { x: 0, y: 0, width: 1920, height: 1079 }; } removeMenu() {}
  loadFile(f) { this.file = path.basename(f); setImmediate(() => this.emit('ready-to-show')); }
  showInactive() { this.visible = true; } show() { this.visible = true; } hide() { this.visible = false; } focus() {} isMinimized() { return false; }
  isVisible() { return this.visible; } isDestroyed() { return this.destroyed; } destroy() { this.destroyed = true; this.visible = false; this.emit('closed'); }
}
const fakeElectron = {
  app: { requestSingleInstanceLock: () => true, setAppUserModelId() {}, on() {}, whenReady: () => Promise.resolve(), getPath: () => userData, getVersion: () => '0.0.0',
    isPackaged: false, getAppPath: () => '/app', quit() {}, setLoginItemSettings() {} },
  ipcMain: { handle: (n, fn) => { handlers[n] = fn; } },
  powerMonitor: { on() {} }, shell: { openPath() {} },
  nativeImage: { createFromPath: () => ({}), createFromBuffer: () => ({ isEmpty: () => false, resize() { return this; },
    toBitmap: () => Buffer.from([10, 20, 250, 255, 12, 22, 240, 255]), toJPEG: () => Buffer.from('jpg') }) },
  globalShortcut: { register: (k) => { shortcuts.push(k); return true; }, unregisterAll() {} },
  BrowserWindow, Tray: class { constructor() { this.calls = []; } on() {} setImage() {} setToolTip() {} setContextMenu(m) { this.menu = m; } },
  Menu: { buildFromTemplate: t => t },
  screen: { on() {}, getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }),
    getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }), getCursorScreenPoint: () => ({ x: 5, y: 5 }) }
};
const load = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? fakeElectron : load.call(this, req, ...rest); };

// Fake helper standing in for the PowerShell process.
let media;
const realMedia = require('../src/main/media');
realMedia.Media = class extends require('node:events').EventEmitter {
  constructor() { super(); media = this; this.status = { running: true }; } start() {} stop() {} refresh() {} alive() { return true; }
};
process.argv.push('--hidden');

const lrc = ['one two three', 'four five six', 'seven eight nine', 'ten eleven twelve', 'thirteen fourteen'].map((x, i) => `[0:${String(5 + i * 5).padStart(2, '0')}.00]${x}`).join('\n');
let fetchCalls = 0;
global.fetch = async url => { fetchCalls++; const u = String(url);
  if (u.includes('lrclib')) return { ok: true, json: async () => [{ trackName: 'Song', artistName: 'Band', duration: 210, syncedLyrics: lrc }] };
  if (u.includes('fonts.g')) return { ok: false, text: async () => '' };
  return { json: async () => ({ result: { songs: [] } }) }; };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const sess = (o = {}) => ({ app: 'Spotify.exe', status: 'Playing', title: 'Song', artist: 'Band', album: 'A', pos: 12, dur: 210, rate: 1, cover: Buffer.from('img').toString('base64'), ...o });
const state = () => handlers['state:all']();
const overlays = () => wins.filter(w => w.file === 'overlay.html' && !w.destroyed);

test('Sync tab key comes from the overlay clock, even when the session picker has nothing', async () => {
  require('../src/main/main.js'); await sleep(50);
  media.emit('state', [sess()], Date.now()); await sleep(150);
  let r = await handlers['desktop:action'](null, 'getSongOffset', null);
  assert.deepEqual([r.ok, r.key, r.offset], [true, 'Song|Band', 0]);
  // a transient sample with no usable session (lastPick = null) must not make the tab wait forever
  media.emit('state', [], Date.now()); await sleep(30);
  r = await handlers['desktop:action'](null, 'getSongOffset', null);
  assert.equal(r.key, 'Song|Band');
  const a = await handlers['desktop:action'](null, 'adjustSongOffset', 0.3);
  assert.deepEqual([a.ok, a.key, a.offset], [true, 'Song|Band', 0.3]);
  r = await handlers['desktop:action'](null, 'getSongOffset', null);
  assert.equal(r.offset, 0.3);
});
test.after(() => setTimeout(() => process.exit(0), 50));
