const test = require('node:test'), assert = require('node:assert');
const { Lifecycle } = require('../src/main/lifecycle');
const { fakeTimers } = require('./helpers');

function make(over = {}) {
  const cfg = { graceMs: 1500, idleTimeoutSec: 30, pauseMode: 'hide', pauseFadeSec: 5, pauseDim: 0.35, ...over };
  const log = [], timers = fakeTimers();
  const lc = new Lifecycle(() => cfg, {
    show: () => log.push('show'), teardown: () => log.push('teardown'),
    setPaused: p => log.push(p ? `paused:${p.opacity}` : 'paused:off')
  }, timers);
  return { lc, log, timers, cfg };
}
const P = { present: true, playing: true }, S = { present: true, playing: false }, GONE = { present: false, playing: false };

test('play opens the overlay once', () => {
  const { lc, log } = make();
  lc.update(P); lc.update(P); lc.update(P);
  assert.deepEqual(log, ['show', 'paused:off']); assert.equal(lc.state, 'playing');
});

test('gap between two songs (stop shorter than grace) never hides or tears down', () => {
  const { lc, log, timers } = make();
  lc.update(P); log.length = 0;
  lc.update(S); timers.advance(900); lc.update(P);
  assert.deepEqual(log, ['paused:1', 'paused:off']);          // stayed fully visible, no teardown, no re-show
  assert.equal(lc.state, 'playing');
});

test('hide mode: hides after grace, tears down at the idle timeout', () => {
  const { lc, log, timers } = make();
  lc.update(P); log.length = 0; lc.update(S);
  timers.advance(1500); assert.equal(log.at(-1), 'paused:off');
  timers.advance(28400); assert.ok(!log.includes('teardown'));
  timers.advance(200); assert.equal(log.at(-1), 'teardown'); assert.equal(lc.state, 'idle');
});

test('dim mode dims after grace', () => {
  const { lc, log, timers } = make({ pauseMode: 'dim' });
  lc.update(P); log.length = 0; lc.update(S); timers.advance(1500);
  assert.equal(log.at(-1), 'paused:0.35');
});

test('fade mode stays visible for N seconds then fades', () => {
  const { lc, log, timers } = make({ pauseMode: 'fade', pauseFadeSec: 5 });
  lc.update(P); log.length = 0; lc.update(S); timers.advance(4900);
  assert.ok(!log.includes('paused:off')); timers.advance(200); assert.equal(log.at(-1), 'paused:off');
});

test('resume while hidden (before teardown) just un-hides, no new window', () => {
  const { lc, log, timers } = make();
  lc.update(P); lc.update(S); timers.advance(5000); log.length = 0;
  lc.update(P); assert.deepEqual(log, ['paused:off']); assert.equal(lc.state, 'playing');   // window still exists: just un-hide
  assert.equal(timers.pending(), 0);                          // idle timer cancelled
});

test('player closed while playing: torn down right after grace, not after idle timeout', () => {
  const { lc, log, timers } = make();
  lc.update(P); log.length = 0; lc.update(GONE);
  timers.advance(1499); assert.ok(!log.includes('teardown')); timers.advance(2);
  assert.equal(log.at(-1), 'teardown');
});

test('player closed while paused (after grace) tears down immediately', () => {
  const { lc, log, timers } = make();
  lc.update(P); lc.update(S); timers.advance(2000); log.length = 0;
  lc.update(GONE); assert.deepEqual(log, ['teardown']);
});

test('idle timeout 0 = teardown right after grace; -1 = never', () => {
  let t = make({ idleTimeoutSec: 0 }); t.lc.update(P); t.lc.update(S); t.timers.advance(1600);
  assert.equal(t.lc.state, 'idle');
  t = make({ idleTimeoutSec: -1 }); t.lc.update(P); t.lc.update(S); t.timers.advance(10 * 60 * 1000);
  assert.equal(t.lc.state, 'paused');
});

test('disabling tears down; re-enabling while music plays brings it back', () => {
  const { lc, log } = make();
  lc.update(P); log.length = 0;
  lc.setEnabled(false); assert.deepEqual(log, ['teardown']); lc.update(P); assert.equal(log.length, 1);
  lc.setEnabled(true); assert.equal(log.at(-2), 'show');
});

test('changing the idle timeout while paused applies immediately', () => {
  const { lc, log, timers, cfg } = make({ idleTimeoutSec: 300 });
  lc.update(P); lc.update(S); timers.advance(2000);
  cfg.idleTimeoutSec = 10; lc.reconfigure(); timers.advance(8600);
  assert.equal(log.at(-1), 'teardown');
});

test('resume after teardown re-creates the overlay', () => {
  const { lc, log, timers } = make({ idleTimeoutSec: 5 });
  lc.update(P); lc.update(S); timers.advance(6000); assert.equal(lc.state, 'idle'); log.length = 0;
  lc.update(P); assert.deepEqual(log, ['show', 'paused:off']);
});
