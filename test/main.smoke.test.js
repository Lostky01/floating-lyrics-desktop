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

test('end to end: play -> lyrics -> pause -> teardown -> resume', async () => {
  require('../src/main/main.js'); await sleep(50);
  assert.ok(media, 'media helper created'); assert.ok(handlers['state:all']);
  await handlers['desktop:set'](null, { graceMs: 80, idleTimeoutSec: 0 });

  media.emit('state', [sess()], Date.now()); await sleep(150);
  let s = await state();
  assert.equal(s.clock.playing, true); assert.equal(s.clock.key, 'Song|Band'); assert.ok(Math.abs(s.clock.pos - 12) < 0.01);
  assert.equal(overlays().length, 1, 'overlay window created on play');
  assert.equal(s.track.key, 'Song|Band'); assert.equal(s.track.lines.length, 5); assert.equal(s.track.source, 'LRCLIB');
  assert.ok(s.track.image.startsWith('data:image/jpeg;base64,')); assert.match(s.track.color, /^rgb\(/);
  assert.equal(s.showWhilePaused, false);
  const st = await handlers['desktop:status'](); assert.equal(st.lifecycle, 'playing'); assert.equal(st.track.why.tier >= 1, true);

  // second sample of the same song must not trigger another lookup, and updates the clock
  const before = fetchCalls; media.emit('state', [sess({ pos: 12.3 })], Date.now()); await sleep(30);
  assert.equal(fetchCalls, before); assert.ok(Math.abs((await state()).clock.pos - 12.3) < 0.01);

  // pause: stays visible through the grace period, hidden after, window destroyed (idle timeout 0)
  media.emit('state', [sess({ status: 'Paused', pos: 20 })], Date.now()); await sleep(10);
  s = await state(); assert.equal(s.clock.playing, false); assert.equal(s.showWhilePaused, true); assert.equal(overlays().length, 1);
  await sleep(150);
  assert.equal(overlays().length, 0, 'overlay destroyed after grace + idle timeout');

  // resume: window comes back, track comes from the disk cache (no new network lookups)
  const calls = fetchCalls; media.emit('state', [sess({ pos: 21 })], Date.now()); await sleep(60);
  assert.equal(overlays().length, 1, 'overlay re-created on resume');
  assert.equal(fetchCalls, calls, 'served from cache');
  s = await state(); assert.equal(s.track.lines.length, 5); assert.equal(s.showWhilePaused, false);
});

test('ads never open the overlay; a browser is ignored only when the allow list says spotify', async () => {
  await handlers['desktop:action'](null, 'clearCache');
  const w0 = wins.length;
  media.emit('state', [sess({ status: 'Paused' })], Date.now()); await sleep(200);   // make sure we are idle first
  media.emit('state', [sess({ title: 'Advertisement', artist: 'Spotify' })], Date.now()); await sleep(60);
  await handlers['desktop:set'](null, { allowApps: 'spotify' });
  media.emit('state', [sess({ app: 'chrome.exe', title: 'Some video', artist: 'Chan' })], Date.now()); await sleep(60);
  assert.equal(wins.slice(w0).filter(w => w.file === 'overlay.html').length, 0, 'no overlay for ad / browser');
  const s = await state(); assert.equal(s.track.key, '', 'ad has no lyrics track');
  await handlers['desktop:set'](null, { allowApps: '' });     // back to the default: every player
});

test('import of extension settings keeps appearance, drops runtime keys', async () => {
  const r = await handlers['desktop:action'](null, 'import', JSON.stringify({ style: 'neon', font: 'Lobster', songOffsets: { 'a|b': 0.6 }, clock: { x: 1 }, track: { y: 2 }, debug: {} }));
  assert.deepEqual(r, { ok: true, count: 3 });
  const s = await state(); assert.equal(s.style, 'neon'); assert.equal(s.songOffsets['a|b'], 0.6); assert.notEqual(s.clock?.x, 1);
  assert.equal((await handlers['desktop:action'](null, 'import', 'nope')).ok, false);
});

test('chrome.storage shim contract: state:set broadcasts to the live overlay window', async () => {
  media.emit('state', [sess({ pos: 30 })], Date.now()); await sleep(100);
  const target = overlays()[0]; assert.ok(target, 'overlay is up');
  // The first sample is not broadcast: the new window reads it from state:all on load (position handoff). Later ones are.
  assert.equal((await state()).clock.pos, 30);
  media.emit('state', [sess({ pos: 30.3 })], Date.now()); await sleep(30);
  await handlers['state:set'](null, { size: 1.4 });
  assert.ok(target.webContents.sent.some(([c, p]) => c === 'state:changed' && p.size?.newValue === 1.4));
  assert.ok(target.webContents.sent.some(([c, p]) => c === 'state:changed' && p.clock), 'clock samples reach the overlay');
  assert.ok(shortcuts.length >= 1, 'hotkeys registered');
});

test.after(() => setTimeout(() => process.exit(0), 50));
