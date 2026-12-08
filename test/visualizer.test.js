const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('visualizer capture state is initialized before asynchronous settings callbacks', () => {
  const popup = read('src/renderer/popup.js');
  const declaration = popup.indexOf('let visualizerStream = null');
  const firstAsyncCallback = popup.indexOf("chrome.storage.local.get({ enabled: true");
  assert.ok(declaration >= 0 && declaration < firstAsyncCallback);
  assert.match(popup, /visualizerAnalyser\.fftSize = 512/);
});

test('visualizer frames use a dedicated channel rather than settings-store broadcasts', () => {
  const main = read('src/main/main.js');
  const popup = read('src/renderer/popup.js');
  const overlay = read('src/main/overlay-window.js');
  const preload = read('src/renderer/preload.js');
  assert.match(main, /visualizerData'\) \{ overlay\.sendVisualizerFrame\(arg\)/);
  assert.doesNotMatch(main, /visualizerData'\) \{ store\.set/);
  assert.match(overlay, /sendVisualizerFrame\(data\)/);
  assert.match(preload, /visualizer:frame/);
  assert.match(popup, /new Array\(48\)/);
  assert.match(popup, /\}, 50\)/);
});

test('visualizer renderer throttles canvas draws and caps backing scale', () => {
  const overlay = read('src/renderer/overlay.js');
  assert.match(overlay, /ts - visualizerLastDraw < 50/);
  assert.match(overlay, /Math\.min\(devicePixelRatio \|\| 1, 1\)/);
  assert.match(overlay, /Math\.min\(48, frequency\.length\)/);
});


test('spectrum contour and PCM waveform have independent thickness and height controls', () => {
  const settings = read('src/renderer/settings.html');
  const overlay = read('src/renderer/overlay.js');
  const defaults = read('src/main/constants.js');
  const popup = read('src/renderer/popup.js');
  assert.match(settings, /id=\"visualizerContourBoldness\"/);
  assert.match(settings, /id=\"visualizerBoldness\"/);
  assert.match(settings, /id=\"visualizerWaveHeight\"/);
  assert.match(overlay, /s\.visualizerContourBoldness/);
  assert.match(overlay, /s\.visualizerBoldness/);
  assert.match(overlay, /s\.visualizerWaveHeight/);
  assert.match(defaults, /visualizerContourBoldness: 4/);
  assert.match(defaults, /visualizerWaveHeight: 1\.5/);
  assert.match(popup, /visualizerContourBoldness: 4/);
  assert.match(popup, /visualizerWaveHeight: 1\.5/);
});
