const test = require('node:test');
const assert = require('node:assert/strict');
const { createVisualizerGuard, CHECK_JS, SILENT_MS } = require('../src/main/visualizer-guard');

const flush = () => new Promise(r => setImmediate(r));
function rig({ on = true, playing = true, results = [] } = {}) {
  const calls = [], logs = [], timers = []; let opened = 0, destroyed = false;
  const win = { isDestroyed: () => destroyed, webContents: { executeJavaScript: async (js, gesture) => { calls.push({ js, gesture }); const r = results.shift(); if (r instanceof Error) throw r; return r ?? 'ok'; } } };
  const state = { on, playing, win };
  const fake = { set: (fn, ms) => { const t = { ms, live: true }; t.fn = () => { t.live = false; fn(); }; timers.push(t); return t; }, clear: t => { if (t) t.live = false; } };
  const guard = createVisualizerGuard({
    store: { get: k => (k === 'visualizer' ? state.on : undefined) }, log: m => logs.push(m), isPlaying: () => state.playing,
    getWindow: () => state.win, openHidden: () => { opened++; }, timers: fake
  });
  const next = () => timers.filter(t => t.live).at(-1);
  return { guard, state, calls, logs, timers, next, opened: () => opened, destroy: () => { destroyed = true; } };
}

test('the check restarts a silent capture and starts one that is not running, with a simulated user gesture', async () => {
  assert.match(CHECK_JS, /window\.restartVisualizerCapture\(\)/);
  assert.match(CHECK_JS, /window\.startVisualizerCapture\(true\)/);
  assert.match(CHECK_JS, new RegExp(`sinceSignal > ${SILENT_MS}`));
  const r = rig({ results: ['restarted'] });
  assert.equal(await r.guard.check('test'), 'restarted');
  assert.equal(r.calls[0].gesture, true);
  assert.match(r.logs[0], /restarted/);
});

test('playing starts a check loop that keeps going while music plays and ends when it stops', async () => {
  const r = rig({ results: ['restarted', 'ok', 'ok'] });
  r.guard.onPlaying();
  assert.equal(r.next().ms, 2500);
  r.next().fn(); await flush();
  assert.equal(r.calls.length, 1);
  assert.equal(r.next().ms, 6000);                 // keeps checking every few seconds
  r.next().fn(); await flush();
  assert.equal(r.calls.length, 2);
  r.state.playing = false;
  r.next().fn(); await flush();
  assert.equal(r.calls.length, 2, 'no check once music stopped');
  assert.equal(r.next(), undefined, 'loop ended');
});

test('repeated failed fixes back off instead of restarting capture every few seconds forever', async () => {
  const r = rig({ results: ['restarted', 'restarted', 'restarted', 'restarted', 'restarted'] });
  r.guard.onPlaying();
  for (let i = 0; i < 4; i++) { r.next().fn(); await flush(); }
  assert.equal(r.next().ms, 60000);
});

test('nothing runs when the visualizer is off or nothing is playing, and a missing settings window is recreated hidden', async () => {
  const off = rig({ on: false }); off.guard.onPlaying(); assert.equal(off.next(), undefined); assert.equal(await off.guard.check('x'), null);
  const idle = rig({ playing: false }); assert.equal(await idle.guard.check('x'), null);
  const gone = rig(); gone.destroy(); assert.equal(await gone.guard.check('x'), 'opening'); assert.equal(gone.opened(), 1);
});

test('a throwing page is logged and does not stop the loop', async () => {
  const r = rig({ results: [new Error('page crashed')] });
  r.guard.onPlaying();
  r.next().fn(); await flush();
  assert.match(r.logs[0], /page crashed/);
  assert.equal(r.next().ms, 6000);
});

test('wake from sleep schedules a fresh check only while music plays', () => {
  const r = rig(); r.guard.onResume(); assert.equal(r.next().ms, 3000);
  const stopped = rig({ playing: false }); stopped.guard.onResume(); assert.equal(stopped.next(), undefined);
});
