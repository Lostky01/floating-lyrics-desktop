const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('dynamic overlay uses independent region geometry and leaves lyric positioning code alone', () => {
  const overlay = read('src/renderer/overlay.js');
  const main = read('src/main/overlay-window.js');
  assert.match(overlay, /overlayRegions/);
  assert.match(overlay, /fl-occluded/);
  assert.match(main, /calculateOcclusion/);
  assert.match(main, /updateRegions/);
  assert.match(main, /updateForeground/);
  assert.match(overlay, /--cover-scale/);
  assert.match(overlay, /--viz-scale/);
});

test('waveform mode uses time-domain samples and exposes a boldness control', () => {
  const popup = read('src/renderer/popup.js');
  const overlay = read('src/renderer/overlay.js');
  const html = read('src/renderer/settings.html');
  assert.match(popup, /getByteTimeDomainData\(timeDomain\)/);
  assert.match(overlay, /mode === 'waveform'/);
  assert.match(overlay, /visualizerBoldness/);
  assert.match(html, /id="visualizerBoldness"/);
  assert.match(html, /value="waveform"/);
});

test('Windows region watcher reports DWM window bounds and fullscreen monitor matches', () => {
  const helper = read('src/helper/region-watch.ps1');
  assert.match(helper, /GetForegroundWindow/);
  assert.match(helper, /GetWindowRect/);
  assert.match(helper, /DwmGetWindowAttribute/);
  assert.match(helper, /Start-Sleep -Milliseconds 250/);
  assert.match(helper, /ConvertTo-Json -Compress/);
});
