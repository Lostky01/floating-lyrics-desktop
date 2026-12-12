'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/renderer/settings.html'), 'utf8');
const popup = fs.readFileSync(path.join(root, 'src/renderer/popup.js'), 'utf8');
const overlay = fs.readFileSync(path.join(root, 'src/renderer/overlay.js'), 'utf8');

test('Sync tab retains the extension global offset range and precision', () => {
  assert.match(html, /id=\"offset\" min=\"-5\" max=\"5\" step=\"0\.1\"/);
  assert.match(popup, /offset\.oninput[\s\S]*offset: Number\(offset\.value\)/);
});

test('per-song correction buttons retain extension directions and use main-process adjustment', () => {
  assert.match(popup, /earlier'\)\.onclick = \(\) => nudge\(0\.3\)/);
  assert.match(popup, /later'\)\.onclick = \(\) => nudge\(-0\.3\)/);
  assert.match(popup, /desktop\.action\('adjustSongOffset', step\)/);
  const main = fs.readFileSync(path.join(root, 'src/main/main.js'), 'utf8');
  assert.match(main, /name === 'adjustSongOffset'/);
  assert.match(main, /const activeSongKey = \(\) => \{[\s\S]*resolveActiveSongKey\(/);
  assert.match(main, /offsets\[key\] = Math\.round/);
  assert.match(main, /store\.set\(\{ songOffsets: offsets \}\)/);
});

test('render clock applies global and per-song offsets exactly once', () => {
  assert.match(overlay, /const now = pos \+ \(s\.offset \|\| 0\) \+ \(s\.songOffsets\?\.\[c\.key\] \|\| 0\) \+ LEAD/);
});

test('Sync offset read uses main-process IPC and does not hang on renderer storage reads', () => {
  assert.match(popup, /desktop\.action\('getSongOffset'\)/);
  assert.match(popup, /Waiting for active song/);
  const main = fs.readFileSync(path.join(root, 'src/main/main.js'), 'utf8');
  assert.match(main, /name === 'getSongOffset'/);
  assert.match(main, /offset: key \? Math\.round/);
});

test('Visualizer exposes cover palette, solid override and two-color gradient controls', () => {
  assert.match(html, /id="visualizerColorMode"/);
  assert.match(html, /id="visualizerColor"/);
  assert.match(html, /id="visualizerGradientStart"/);
  assert.match(html, /id="visualizerGradientEnd"/);
  assert.match(overlay, /s\.visualizerColorMode/);
  assert.match(overlay, /s\.visualizerGradientStart/);
  assert.match(overlay, /s\.visualizerGradientEnd/);
});
