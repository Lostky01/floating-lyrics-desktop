const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('cover and visualizer have independent scale and XY controls; lyric sizing remains separate', () => {
  const html = read('src/renderer/settings.html');
  const overlay = read('src/renderer/overlay.js');
  for (const id of ['coverScale','coverX','coverY','visualizerScale','visualizerX','visualizerY']) assert.match(html, new RegExp(`id=\"${id}\"`));
  assert.match(overlay, /--cover-scale/); assert.match(overlay, /--viz-scale/);
  assert.match(overlay, /font-size: calc\(clamp\(16px, min\(2\.8vw, 4\.8vmin\), 96px\) \* var\(--size\)\)/);
});

test('dynamic awareness can be disabled independently and fullscreen override remains configurable', () => {
  const html = read('src/renderer/settings.html');
  const constants = read('src/main/constants.js');
  assert.match(html, /id="d-dynamicOverlay"/);
  assert.match(html, /id="d-fullscreenAutoHide"/);
  assert.match(constants, /dynamicOverlay: true/);
  assert.match(constants, /restorePositions: 'remember'/);
});
