(() => {
const chrome = window.fl?.chrome;   // bridge from preload.js
// Declare capture state before registering any asynchronous callbacks or UI listeners.
// This prevents a fast checkbox interaction from touching a lexical binding in its TDZ.
let visualizerStream = null, visualizerContext = null, visualizerAnalyser = null, visualizerTimer = null;
let visualizerSource = null, visualizerData = null, visualizerLastStatusAt = 0;
let visualizerStartedAt = 0, visualizerSignalAt = 0, visualizerStarting = null;   // used by the app's watchdog to tell a live capture from a silent one
const on = document.getElementById('on'), offset = document.getElementById('offset'), val = document.getElementById('val');
chrome.storage.local.get({ enabled: true, offset: 0 }).then(s => {
  on.checked = s.enabled; offset.value = s.offset; val.textContent = s.offset;
});
on.onchange = () => chrome.storage.local.set({ enabled: on.checked });
offset.oninput = () => {
  val.textContent = offset.value;
  chrome.storage.local.set({ offset: Number(offset.value) });
};

// (status line is rendered by desktop-tab.js)

chrome.storage.local.get({ style: 'float', font: 'Poppins', italic: false, fps60: false, syncHud: false, wordStretch: 1, coverStyle: 'fade', coverShape: 'soft', coverPos: 'br', coverSize: 32, coverOpacity: 0.6, coverSpeed: 1, size: 1, color: '#ffffff', customColor: false, coverColor: '#ffffff', customCoverColor: false, visualizer: false, visualizerStyle: 'bars', visualizerColorMode: 'cover', visualizerColor: '#ffffff', visualizerGradientStart: '#ffffff', visualizerGradientEnd: '#6b70ff', visualizerBoldness: 4, visualizerContourBoldness: 4, visualizerWaveHeight: 1.5, lyricSmartLayout: true, lyricMaxWidth: 65, lyricMaxHeight: 40, lyricWrap: true, wordOffset: 0, protectedAreas: [], visualizerScale: 0.45, visualizerX: 0, visualizerY: 0, visualizerRotation: 0, coverScale: 1, coverX: 0, coverY: 0 }).then(s => {
  if (s.visualizer) {
    // The saved "on" is kept across launches. The app (main process) restarts the capture right after this
    // page loads, so the box stays checked and the status line shows that it is being restored.
    const status = document.getElementById('visualizerStatus');
    if (status && !visualizerStream) status.textContent = 'Restoring desktop-audio capture…';
    startVisualizerCapture(true);   // the app and the watchdog also ask; they share this one attempt
  }
  for (const [id, value] of Object.entries(s)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el[el.type === 'checkbox' ? 'checked' : 'value'] = value;
    const save = () => chrome.storage.local.set({
      [id]: el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value
    });
    el.addEventListener('input', save);
    el.addEventListener('change', save);
  }
  const visualizerToggle = document.getElementById('visualizer');
  if (visualizerToggle) visualizerToggle.addEventListener('change', () => visualizerToggle.checked ? startVisualizerCapture() : stopVisualizerCapture());
  const autoColor = document.getElementById('autoColor');
  if (autoColor) autoColor.addEventListener('click', () => {
    const toggle = document.getElementById('customColor');
    if (toggle) toggle.checked = false;
    chrome.storage.local.set({ customColor: false });
  });
  // Choosing a swatch is an explicit override action. Enable that override automatically,
  // otherwise the selected value appears to do nothing while auto-palette mode is active.
  for (const [pickerId, toggleId] of [['color', 'customColor'], ['coverColor', 'customCoverColor']]) {
    const picker = document.getElementById(pickerId), toggle = document.getElementById(toggleId);
    if (picker && toggle) {
      const applyColor = () => {
        toggle.checked = true;
        chrome.storage.local.set({ [pickerId]: picker.value, [toggleId]: true });
      };
      picker.addEventListener('input', applyColor);
      picker.addEventListener('change', applyColor);
    }
  }
});

// Settings for each style: [key, label, choices | [min, max, step] | 'color', default]
const motion = ['motion', 'Drift', ['up', 'down', 'left', 'right', 'still'], 'up'];
const area = ['area', 'Area', ['sides', 'anywhere', 'top', 'bottom'], 'sides'];
const position = ['position', 'Position', ['top', 'middle', 'bottom'], 'bottom'];
const align = ['align', 'Align', ['left', 'center', 'right'], 'center'];
const opacity = d => ['opacity', 'Background', [0.2, 1, 0.1], d];
const SCHEMA = {
  float: [motion, area],
  neon: [motion, area, ['glow', 'Glow', [0.3, 2, 0.1], 1]],
  outline: [motion, area, ['stroke', 'Outline', [2, 12, 1], 6]],
  subtitle: [position, align],
  box: [position, align, opacity(0.7)],
  glass: [position, align, opacity(0.6)],
  karaoke: [position, align, ['look', 'Look', ['classic', 'anime', 'glow', 'rainbow', 'fire'], 'classic'],
    ['effect', 'Letter effect', ['pop', 'jump', 'sparkle', 'pop+sparkle', 'jump+sparkle', 'pop+jump+sparkle', 'none'], 'pop'], ['stroke', 'Outline', [2, 12, 1], 6], ['tracking', 'Letter spacing', [0, 0.18, 0.01], 0.06], ['autoGlow', 'Auto glow', ['on', 'off'], 'on'], ['glowAmount', 'Glow strength', [0.5, 2, 0.1], 1], ['unsung', 'Unsung color', 'color', '#ffffff']],
  pop: [['position', 'Position', position[2], 'middle'], align, ['bounce', 'Bounce', ['bouncy', 'gentle'], 'bouncy']]
};
for (const k of ['gradient', 'wave', 'glitch', 'retro']) SCHEMA[k] = [motion, area];
for (const k of ['typewriter', 'marker', 'cinema']) SCHEMA[k] = [position, align];
const mid = ['position', 'Position', position[2], 'middle'];
const caseOpt = d => ['case', 'Letter case', ['normal', 'UPPER', 'lower'], d];
SCHEMA.assemble = [mid, align];
SCHEMA.burst = [mid, align, ['layout', 'Layout', ['line', 'compact', 'scattered'], 'line'],
  ['enter', 'Entrance', ['slam', 'drop', 'spin', 'rise', 'pop', 'slide'], 'slam'],
  ['variation', 'Size variety', [0, 1, 0.05], 0.5], ['tilt', 'Tilt', [0, 25, 1], 10], caseOpt('normal')];
SCHEMA.kinetic = [mid, align, caseOpt('UPPER')];
SCHEMA.solo = [mid, align, caseOpt('UPPER')];
for (const k of ['mask', 'drop', 'blurin', 'flip', 'split', 'shout', 'rubber', 'flicker', 'slice']) SCHEMA[k] = [position, align, caseOpt('normal')];
SCHEMA.stamp = [mid, align, ['frame', 'Frame', ['box', 'double', 'none'], 'box'], ['tilt', 'Tilt', [0, 12, 1], 4], caseOpt('UPPER')];
SCHEMA.slot = [mid, align, ['rolls', 'Roll length', [3, 14, 1], 6], caseOpt('UPPER')];
SCHEMA.decode = [mid, align, ['charset', 'Characters', ['letters', 'binary', 'symbols', 'katakana'], 'letters'], caseOpt('UPPER')];
SCHEMA.longshadow = [position, align, ['shadowLen', 'Shadow length', [10, 60, 2], 30], ['dir', 'Direction', ['down-right', 'down-left', 'up-right', 'up-left'], 'down-right'], caseOpt('normal')];
SCHEMA.redact = [position, align, caseOpt('normal')];
SCHEMA.swing = [position, align, caseOpt('normal')];
SCHEMA.echo = [position, align, caseOpt('normal')];
SCHEMA.focus = [position, align, caseOpt('normal')];
SCHEMA.underline = [position, align, ['thick', 'Thickness', [1, 10, 1], 4], caseOpt('normal')];
SCHEMA.hop = [position, align, ['height', 'Hop height', [0.2, 1, 0.05], 0.5], caseOpt('normal')];
SCHEMA.tracking = [position, align, ['spread', 'Spread', [0.1, 1, 0.05], 0.5], caseOpt('normal')];
SCHEMA.hollow = [position, align];
SCHEMA.crawl = [position, align];
SCHEMA.ticker = [position];
SCHEMA.ring = SCHEMA.cursor = [];
SCHEMA.ransom = [motion, area,
  ['paper', 'Paper', ['classic', 'pastel', 'newsprint', 'neon', 'cover', 'mono', 'noir'], 'classic'],
  ['cut', 'Cut shape', ['square', 'torn', 'rounded', 'mixed'], 'square'],
  ['fonts', 'Letter fonts', ['selected', 'mixed serif', 'mixed wild'], 'selected'],
  ['tilt', 'Tilt', [0, 25, 1], 9], ['variety', 'Size variety', [0, 1, 0.05], 0.25],
  ['shadow', 'Shadow', ['soft', 'hard', 'none'], 'soft'],
  ['enter', 'Enter animation', ['none', 'stamp', 'pop', 'drop', 'spin', 'slide', 'snap'], 'none'],
  ['timing', 'Enter timing', ['with singing', 'cascade', 'at once'], 'with singing'],
  ['alive', 'Idle motion', ['none', 'shuffle', 'wobble', 'flutter'], 'none'],
  ['speed', 'Motion speed', [0.3, 2, 0.1], 1], caseOpt('normal')];
async function renderOptions() {
  const { style = 'float', styleOpts = {} } = await chrome.storage.local.get(['style', 'styleOpts']);
  const box = document.getElementById('opts');
  box.replaceChildren(...(SCHEMA[style] || []).map(([key, label, type, fallback]) => {
    const row = document.createElement('label');
    const select = Array.isArray(type) && typeof type[0] === 'string';
    const el = document.createElement(select ? 'select' : 'input');
    if (select) el.append(...type.map(v => new Option(v, v)));
    else if (type === 'color') el.type = 'color';
    else Object.assign(el, { type: 'range', min: type[0], max: type[1], step: type[2] });
    el.value = styleOpts[style]?.[key] ?? fallback;
    let readout = null;
    if (el.type === 'range') {
      readout = document.createElement('output');
      readout.className = 'opt-value';
      const format = value => key === 'tracking' ? `${Number(value).toFixed(2)}em` : String(value);
      readout.textContent = format(el.value);
      el.addEventListener('input', () => { readout.textContent = format(el.value); });
    }
    el.oninput = () => {
      (styleOpts[style] ||= {})[key] = el.type === 'range' ? Number(el.value) : el.value;
      chrome.storage.local.set({ styleOpts });
    };
    const control = document.createElement('span');
    control.className = 'opt-control';
    control.append(el);
    if (readout) control.append(readout);
    row.append(`${label} `, control);
    return row;
  }));
}
renderOptions();
chrome.storage.onChanged.addListener(c => { if (c.style) renderOptions(); });

// Sync tab: the song key comes from the watcher, with the overlay's own clock as a fallback, and no call can hang the tab.
let syncBusy = false, lastSyncKey = '';
const withTimeout = (promise, ms, what) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what} timed out`)), ms))]);
async function currentSong() {
  let result = null, failure = null;
  try { result = await withTimeout(window.fl.desktop.action('getSongOffset'), 3000, 'watcher'); } catch (error) { failure = error; }
  if (result?.ok && result.key) return { key: result.key, offset: Number(result.offset) || 0 };
  // Fallback: the same clock + saved offsets the overlay itself is using.
  try {
    const st = await withTimeout(chrome.storage.local.get(['clock', 'songOffsets']), 3000, 'settings store');
    const c = st.clock;
    if (c?.key && Date.now() - (c.seen || 0) < 15000) return { key: c.key, offset: Number(st.songOffsets?.[c.key]) || 0 };
  } catch (error) { failure ||= error; }
  if (failure) throw failure;
  return { key: '', offset: 0 };
}
async function refreshSongOffset() {
  const output = document.getElementById('songVal');
  if (!output || syncBusy) return;
  syncBusy = true;
  try {
    const song = await currentSong();
    lastSyncKey = song.key;
    output.textContent = song.key ? `${song.offset.toFixed(1)} s` : 'Waiting for active song…';
    output.title = song.key || '';
  } catch (error) {
    output.textContent = `Sync status unavailable (${error.message})`;
    console.error('[sync] failed to read current song offset:', error);
  } finally { syncBusy = false; }
}
async function nudge(step) {
  const buttons = [document.getElementById('earlier'), document.getElementById('later')].filter(Boolean);
  buttons.forEach(el => { el.disabled = true; });
  const output = document.getElementById('songVal');
  try {
    let result = null;
    try { result = await withTimeout(window.fl.desktop.action('adjustSongOffset', step), 3000, 'watcher'); } catch { /* fall back below */ }
    if (!result?.ok) {                       // same arithmetic as the watcher, applied to the overlay's own clock key
      const st = await chrome.storage.local.get(['clock', 'songOffsets']);
      const key = st.clock?.key;
      if (!key) throw new Error(result?.error || 'No active song yet');
      const offsets = { ...(st.songOffsets || {}) };
      offsets[key] = Math.round(((Number(offsets[key]) || 0) + step) * 10) / 10;
      await chrome.storage.local.set({ songOffsets: offsets });
      result = { ok: true, offset: offsets[key] };
    }
    lastSyncKey = result.key || lastSyncKey;
    if (output) output.textContent = `${Number(result.offset).toFixed(1)} s`;
  } catch (error) {
    if (output) output.textContent = error.message || 'Adjustment failed';
    console.error('[sync] adjustment failed:', error);
  } finally {
    buttons.forEach(el => { el.disabled = false; });
  }
}
// Original extension semantics: a late lyric is brought forward (+0.3s to
// the playback clock); an early lyric is delayed (-0.3s).
document.getElementById('earlier').onclick = () => nudge(0.3);
document.getElementById('later').onclick = () => nudge(-0.3);
refreshSongOffset();
setInterval(refreshSongOffset, 2000);
// The clock changes ~4 times a second: only re-read when the song itself or the saved offsets change.
chrome.storage.onChanged.addListener(changes => {
  if (changes.songOffsets || (changes.clock && changes.clock.newValue?.key !== lastSyncKey)) refreshSongOffset();
});



// Capture Windows desktop output only after the user explicitly enables the visualizer.
// auto = started by the app on launch rather than by a click: a failure then keeps the saved "on" so the next
// launch tries again; a failure after a click turns the option off as before. Resolves true when capture is running.
// One start at a time: the page, the app and the watchdog may all ask for it, and they must share one capture.
// This wrapper stays synchronous up to the capture request so a click's user gesture is still valid there.
function startVisualizerCapture(auto = false) {
  if (visualizerAnalyser || visualizerStream) return Promise.resolve(true);
  if (!visualizerStarting) visualizerStarting = openVisualizerCapture(auto).finally(() => { visualizerStarting = null; });
  return visualizerStarting;
}
async function openVisualizerCapture(auto) {
  const msg = document.getElementById('visualizerStatus');
  try {
    if (msg) msg.textContent = 'Requesting Windows desktop-audio capture…';
    chrome.storage.local.set({ visualizer: true });
    window.fl?.desktop?.action('visualizerStatus', { state: 'requesting', message: 'Requesting Windows loopback audio' });
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Desktop audio capture is unavailable in this build.');
    // getDisplayMedia must be invoked from the checkbox's user gesture; Electron's main process
    // supplies the screen source and Windows loopback audio without exposing a video preview.
    // Create/resume the context synchronously from the checkbox gesture, before the
    // display-capture permission promise can consume transient user activation.
    visualizerContext = new AudioContext();
    const resumeAudio = visualizerContext.resume();
    // Invoke capture before the first await so Electron receives the checkbox click as the user gesture.
    // An automatic start has no click behind it and getDisplayMedia can refuse that; the classic desktop-audio
    // constraint (Windows loopback) needs no gesture, so it is the fallback for automatic starts only.
    const captureRequest = navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1 }, audio: true }).catch(error => auto
      ? navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'desktop' } }, video: { mandatory: { chromeMediaSource: 'desktop' } } }).catch(() => { throw error; })
      : Promise.reject(error));
    const stream = await captureRequest;
    await resumeAudio;
    visualizerStream = stream;
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) throw new Error('Windows returned no loopback audio track. Check that Spotify is playing and retry.');
    stream.getVideoTracks().forEach(track => track.stop());
    visualizerAnalyser = visualizerContext.createAnalyser();
    visualizerAnalyser.fftSize = 512; visualizerAnalyser.smoothingTimeConstant = 0.82;
    visualizerAnalyser.minDecibels = -90; visualizerAnalyser.maxDecibels = -35;
    visualizerSource = visualizerContext.createMediaStreamSource(stream);
    visualizerSource.connect(visualizerAnalyser);
    const raw = new Uint8Array(visualizerAnalyser.frequencyBinCount);
    const timeDomain = new Uint8Array(visualizerAnalyser.fftSize);
    // Keep IPC and canvas work light: average the FFT into 48 bands and sample 256 PCM points at 20 Hz.
    visualizerData = new Array(48).fill(0);
    visualizerStartedAt = performance.now(); visualizerSignalAt = 0;
    visualizerTimer = setInterval(() => {
      const analyser = visualizerAnalyser;
      if (!analyser) return;
      analyser.getByteFrequencyData(raw);
      analyser.getByteTimeDomainData(timeDomain);
      let peak = 0;
      const group = raw.length / visualizerData.length;
      for (let i = 0; i < visualizerData.length; i++) {
        let sum = 0; const from = Math.floor(i * group), to = Math.max(from + 1, Math.floor((i + 1) * group));
        for (let j = from; j < to; j++) sum += raw[j];
        const value = Math.round(sum / (to - from));
        visualizerData[i] = value; if (value > peak) peak = value;
      }
      if (peak > 2) visualizerSignalAt = performance.now();
      // Dedicated one-way frame channel: do not persist/broadcast every spectrum frame as settings.
      window.fl?.desktop?.action('visualizerData', { frequency: visualizerData.slice(), waveform: Array.from(timeDomain) });
      const now = performance.now();
      if (msg && now - visualizerLastStatusAt > 1000) {
        visualizerLastStatusAt = now;
        msg.textContent = peak > 4 ? `Visualizer active · audio signal ${peak}/255` : 'Visualizer connected · no audio signal yet. Check Spotify output/device volume.';
      }
    }, 50);
    if (msg) msg.textContent = `Visualizer active · ${audioTracks.length} audio track(s) · local loopback`;
    window.fl?.desktop?.action('visualizerStatus', { state: 'active', message: `${audioTracks.length} audio track(s) · local loopback` }); 
    stream.getAudioTracks().forEach(track => track.addEventListener('ended', stopVisualizerCapture, { once: true }));
    return true;
  } catch (e) {
    const toggle = document.getElementById('visualizer');
    if (toggle) toggle.checked = false;
    if (!auto) chrome.storage.local.set({ visualizer: false });
    if (msg) msg.textContent = auto ? `Visualizer could not restart automatically (${e.message}). Tick the box to start it.` : `Visualizer could not start: ${e.message}`;
    window.fl?.desktop?.action('visualizerStatus', { state: 'error', message: e.message });
    // Clean up without replacing the useful error status with the generic 'off' state.
    if (visualizerTimer) clearInterval(visualizerTimer);
    visualizerTimer = null;
    if (visualizerStream) visualizerStream.getTracks().forEach(track => track.stop());
    visualizerStream = null; visualizerAnalyser = null; visualizerData = null;
    try { visualizerSource?.disconnect(); } catch {} visualizerSource = null;
    if (visualizerContext && visualizerContext.state !== 'closed') await visualizerContext.close().catch(() => {});
    visualizerContext = null;
    return false;
  }
}
window.startVisualizerCapture = startVisualizerCapture;   // the app calls this on launch to restore a saved "on"
// The loopback capture can come up silent (started before any audio was playing, or the output device changed since).
// Ticking the box off and on fixed that by hand; the app's watchdog does the same restart when it sees no signal.
window.visualizerHealth = () => {
  const running = !!visualizerAnalyser, now = performance.now();
  return { running, sinceSignal: running ? now - Math.max(visualizerSignalAt, visualizerStartedAt) : Infinity, everSignal: visualizerSignalAt > 0 };
};
window.restartVisualizerCapture = async () => { await stopVisualizerCapture(); return startVisualizerCapture(true); };
async function stopVisualizerCapture() {
  if (visualizerTimer) clearInterval(visualizerTimer);
  visualizerTimer = null;
  if (visualizerStream) visualizerStream.getTracks().forEach(track => track.stop());
  visualizerStream = null; visualizerAnalyser = null; visualizerData = null;
  try { visualizerSource?.disconnect(); } catch {} visualizerSource = null;
  if (visualizerContext && visualizerContext.state !== 'closed') await visualizerContext.close().catch(() => {});
  visualizerContext = null;
  window.fl?.desktop?.action('visualizerData', []);
  const msg = document.getElementById('visualizerStatus');
  if (msg) msg.textContent = 'Visualizer is off.';
  window.fl?.desktop?.action('visualizerStatus', { state: 'off', message: 'Visualizer is off.' });
}
})();
