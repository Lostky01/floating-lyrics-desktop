const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('settings expose scale and XY controls for cover and visualizer while retaining lyric controls', () => {
  const html = read('src/renderer/settings.html');
  for (const prefix of ['cover', 'visualizer']) {
    for (const axis of ['Scale', 'X', 'Y']) assert.match(html, new RegExp(`id="${prefix}${axis}"`));
  }
  for (const axis of ['Scale', 'X', 'Y', 'Z']) assert.match(html, new RegExp(`id="lyrics${axis}"`));
  assert.match(html, /id="resetWaveLayout"/);
  assert.match(html, /id="resetCoverLayout"/);
});

test('layout settings have persisted defaults and live overlay transform bindings', () => {
  const defaults = read('src/main/constants.js');
  const popup = read('src/renderer/popup.js');
  const overlay = read('src/renderer/overlay.js');
  for (const prefix of ['cover', 'visualizer']) {
    for (const axis of ['Scale', 'X', 'Y']) {
      const key = prefix + axis;
      assert.match(defaults, new RegExp(`${key}:`));
      assert.match(popup, new RegExp(key));
    }
  }
  for (const axis of ['Scale', 'X', 'Y', 'Z']) assert.match(popup, new RegExp(`lyrics${axis}`));
  assert.match(popup, /resetWaveLayout/);
  assert.match(popup, /resetCoverLayout/);
  assert.match(overlay, /--visualizer-scale/);
  assert.match(overlay, /--cover-x/);
  assert.match(overlay, /--lyrics-z/);
  assert.match(overlay, /vizCanvas\.clientWidth/);
  assert.match(overlay, /vizCanvas\.clientHeight/);
});
