'use strict';
// Keeps a saved "visualizer on" actually working. The Windows loopback capture can be started while nothing is
// playing (or on an output device that later changes) and then stays silent until it is restarted by hand.
// While music plays, this checks the capture in the settings window and restarts it when it is not running or has
// heard nothing for SILENT_MS.
const SILENT_MS = 4000;
const CHECK_MS = 6000;           // normal spacing between checks while playing
const FIRST_CHECK_MS = 2500;     // after play starts: long enough for audio to reach the capture
const BACKOFF_MS = 60000;        // after repeated failed fixes (e.g. a genuinely silent track or a broken device)
const MAX_STREAK = 4;
// What the app itself last did about restoring the visualizer; shown in the Desktop tab so a failure is visible.
const autoState = { attempts: 0, last: 'not tried yet', at: 0 };
const note = (last, counts = true) => { if (counts) autoState.attempts++; autoState.last = last; autoState.at = Date.now(); };
const CHECK_JS = `(async () => {
  const h = window.visualizerHealth && window.visualizerHealth();
  if (!h) return 'unavailable';
  if (!h.running) return (await window.startVisualizerCapture(true)) ? 'started' : 'failed';
  if (h.sinceSignal > ${SILENT_MS}) return (await window.restartVisualizerCapture()) ? 'restarted' : 'failed';
  return 'ok';
})()`;

function createVisualizerGuard({ store, log = () => {}, isPlaying, getWindow, openHidden, timers = { set: setTimeout, clear: clearTimeout } }) {
  let timer = null, busy = false, streak = 0;
  const stop = () => { if (timer) timers.clear(timer); timer = null; };
  const schedule = ms => { stop(); timer = timers.set(() => { timer = null; tick(); }, ms); };

  async function check(reason) {
    if (busy || !store.get('visualizer') || !isPlaying()) return null;
    const win = getWindow();
    if (!win || win.isDestroyed()) { openHidden(); return 'opening'; }   // its page load restores the capture
    busy = true;
    try {
      // The `true` makes this call count as a user gesture, which the browser requires to start capture.
      const result = await win.webContents.executeJavaScript(CHECK_JS, true);
      if (result === 'ok') { streak = 0; note('capture running', false); }
      else { streak++; note(`${reason}: ${result}`); log(`visualizer guard (${reason}): ${result}`); }
      return result;
    } catch (e) { streak++; note(`${reason}: error ${e.message}`); log(`visualizer guard (${reason}) error: ${e.message}`); return 'error'; }
    finally { busy = false; }
  }

  async function tick() {
    if (!isPlaying() || !store.get('visualizer')) return;      // loop ends; the next play restarts it
    await check('periodic');
    if (isPlaying() && store.get('visualizer')) schedule(streak >= MAX_STREAK ? BACKOFF_MS : CHECK_MS);
  }

  return {
    onPlaying() { streak = 0; if (store.get('visualizer')) schedule(FIRST_CHECK_MS); },
    onResume() { streak = 0; if (isPlaying() && store.get('visualizer')) schedule(3000); },
    stop, check
  };
}
module.exports = { createVisualizerGuard, SILENT_MS, CHECK_JS, autoState, note };
