'use strict';
// The saved "Window priority" must be applied when the overlay window is CREATED (fresh start), not only when the
// dropdown is changed. Runs the real OverlayWindow against a fake Electron that records how the window was set up.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { EventEmitter } = require('node:events');

const made = [];
class FakeWC extends EventEmitter { send() {} isDestroyed() { return false; } }
class BrowserWindow extends EventEmitter {
  constructor(opts) { super(); this.opts = opts; this.top = []; this.webContents = new FakeWC(); made.push(this); }
  setAlwaysOnTop(flag, level) { this.top.push({ flag, level }); }
  setBackgroundColor(color) { this.backgroundColor = color; }
  setOpacity(value) { this.opacity = value; }
  setIgnoreMouseEvents(ignore, options) { this.ignoreMouse = ignore; this.mouseOptions = options; }
  setFocusable(value) { this.focusable = value; }
  setBounds() {} getBounds() { return { x: 0, y: 0, width: 1920, height: 1079 }; }
  getNativeWindowHandle() { const b = Buffer.alloc(8); b.writeBigUInt64LE(123n); return b; }
  loadFile() {} showInactive() { this.visible = true; } hide() { this.visible = false; } isVisible() { return !!this.visible; }
  isDestroyed() { return false; } destroy() {}
}
const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const electron = { BrowserWindow, screen: { on() {}, getPrimaryDisplay: () => display, getAllDisplays: () => [display],
  getDisplayNearestPoint: () => display, getCursorScreenPoint: () => ({ x: 0, y: 0 }) } };
const load = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? electron : load.call(this, req, ...rest); };
const { OverlayWindow } = require('../src/main/overlay-window');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function create(level, onNativeOrder = () => {}) {
  const cfg = level === undefined ? {} : { alwaysOnTopLevel: level };
  const ow = new OverlayWindow({ store: { onChange() {}, attach() {}, get: () => undefined }, log: () => {}, desktop: () => cfg, onNativeOrder });
  ow.show();
  const win = made.at(-1);
  win.emit('ready-to-show');
  await wait(320); // native composition refresh + saved Z-order restoration complete
  return { ow, win };
}
// What the window finally is, after construction options and every setAlwaysOnTop call.
const finalState = win => win.top.length ? win.top.at(-1) : { flag: !!win.opts.alwaysOnTop };

test('"Normal window" saved from last time: a fresh overlay is NOT always-on-top (the reported bug)', async () => {
  const { win } = await create('normal');
  assert.equal(win.opts.alwaysOnTop, false, 'not created topmost');
  assert.equal(finalState(win).flag, false, 'and nothing makes it topmost afterwards');
});

test('"Always on top" and "Above fullscreen apps" are applied at creation with the right level', async () => {
  let w = (await create('floating')).win;
  assert.deepEqual(finalState(w), { flag: true, level: 'floating' });
  w = (await create('screen-saver')).win;
  assert.deepEqual(finalState(w), { flag: true, level: 'screen-saver' });
});

test('default (setting never touched) uses Normal priority and stays non-topmost', async () => {
  assert.equal(finalState((await create(undefined)).win).flag, false);
});

test('an unknown/corrupt saved value falls back to Normal instead of misbehaving', async () => {
  assert.equal(finalState((await create('bogus')).win).flag, false);
  assert.equal(finalState((await create(null)).win).flag, false);
});

test('changing the dropdown while the overlay is up still works, both directions', async () => {
  const { ow, win } = await create('screen-saver');
  ow.setPriority('normal');   assert.equal(finalState(win).flag, false);
  ow.setPriority('floating'); assert.deepEqual(finalState(win), { flag: true, level: 'floating' });
  ow.setPriority('junk');     assert.equal(finalState(win).flag, false);
});

test('re-showing an existing overlay (resume after pause) re-asserts the saved priority', async () => {
  const cfg = { alwaysOnTopLevel: 'normal' };
  const ow = new OverlayWindow({ store: { onChange() {}, attach() {}, get: () => undefined }, log: () => {}, desktop: () => cfg });
  ow.show(); const win = made.at(-1); win.emit('ready-to-show'); await wait(100); ow.win.hide();
  cfg.alwaysOnTopLevel = 'floating';                       // changed while the overlay was hidden / before it was shown again
  ow.show();
  assert.deepEqual(finalState(win), { flag: true, level: 'floating' });
});


test('protected-area drawing enables mouse/focus input and temporarily lifts a Normal window', async () => {
  const { ow, win } = await create('normal');
  ow.setProtectedEdit(true);
  assert.equal(win.focusable, true, 'the overlay can receive pointer input while drawing');
  assert.equal(win.ignoreMouse, false, 'mouse events are no longer click-through');
  assert.deepEqual(finalState(win), { flag: true, level: 'floating' }, 'Normal priority is temporarily lifted for the editor');
  ow.setProtectedEdit(false);
  assert.equal(win.focusable, false, 'non-edit playback returns to a non-focusable overlay');
  assert.equal(win.ignoreMouse, true, 'normal overlay is click-through again');
  assert.equal(finalState(win).flag, false, 'saved Normal priority is restored after editing');
});

test('protected-area editor remains available during the fullscreen safety override', async () => {
  const { ow, win } = await create('floating');
  ow.setProtectedEdit(true);
  ow.setFullscreenHidden(true);
  assert.equal(win.isVisible(), true, 'fullscreen auto-hide must not hide an active area editor');
  ow.setFullscreenHidden(false);
  assert.equal(win.isVisible(), true);
});

test('drag mode and protected-area mode share the interactive input state', async () => {
  const { ow, win } = await create('normal');
  ow.setEditMode(true);
  ow.setProtectedEdit(true);
  ow.setEditMode(false);
  assert.equal(win.focusable, true, 'protected editing still owns input');
  assert.equal(win.ignoreMouse, false);
  ow.setProtectedEdit(false);
  assert.equal(win.focusable, false);
  assert.equal(win.ignoreMouse, true);
});


test('startup applies native window priority only after transparent window is visible', async () => {
  const cfg = { alwaysOnTopLevel: 'screen-saver' };
  const ow = new OverlayWindow({ store: { onChange() {}, attach() {}, get: () => undefined }, log: () => {}, desktop: () => cfg });
  ow.show();
  const win = made.at(-1);
  assert.equal(win.opts.alwaysOnTop, false, 'native topmost flag is not set during BrowserWindow construction');
  assert.equal(win.top.length, 0, 'no early setAlwaysOnTop call');
  win.emit('ready-to-show');
  assert.equal(win.isVisible(), true, 'transparent window is shown first');
  await wait(320);
  assert.deepEqual(win.top.at(-1), { flag: true, level: 'screen-saver' }, 'saved priority is applied after show');
});


test('startup explicitly restores native transparent background independent of priority', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main/overlay-window.js'), 'utf8');
  assert.match(source, /setBackgroundColor\('#00000000'\)/);
  assert.match(source, /did-finish-load/);
  assert.match(source, /ready-to-show-after-show/);
  assert.match(source, /post-show/);
});


test('startup never temporarily promotes Normal overlay to topmost', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main/overlay-window.js'), 'utf8');
  assert.doesNotMatch(source, /setAlwaysOnTop\(true, 'floating'\)/);
  assert.match(source, /_applyPriority\(win, saved\)/);
  assert.match(source, /Never promote a Normal overlay to the topmost band/);
});


test('Normal priority publishes the native HWND for foreground-relative Z-ordering', async () => {
  let order = null;
  const { win } = await create('normal', state => { order = state; });
  assert.equal(finalState(win).flag, false);
  assert.deepEqual(order, { hwnd: '123', mode: 'normal', enabled: true });
});

test('edit mode temporarily disables background ordering and restores Normal afterward', async () => {
  const states = [];
  const cfg = { alwaysOnTopLevel: 'normal' };
  const ow = new OverlayWindow({ store: { onChange() {}, attach() {}, get: () => undefined }, log: () => {}, desktop: () => cfg, onNativeOrder: state => states.push(state) });
  ow.show(); const win = made.at(-1); win.emit('ready-to-show'); await wait(320);
  ow.setEditMode(true);
  assert.equal(states.at(-1).enabled, false);
  ow.setEditMode(false);
  assert.equal(states.at(-1).enabled, true);
});

test('Windows region watcher positions Normal overlay behind the foreground app', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const script = fs.readFileSync(path.join(__dirname, '../src/helper/region-watch.ps1'), 'utf8');
  assert.match(script, /SetWindowPos/);
  assert.match(script, /mode -eq 'normal'/);
  assert.match(script, /SWP_NOSIZE \| SWP_NOMOVE \| SWP_NOACTIVATE/);
  assert.match(script, /GetWindow\(IntPtr hWnd, uint uCmd\)/);
  assert.match(script, /GetWindow\(\$overlayHwnd, 3\)/);
  assert.match(script, /Progman.*WorkerW.*Shell_TrayWnd/);
});
