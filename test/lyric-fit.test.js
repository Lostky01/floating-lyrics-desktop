'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { heightBudget, fitsOnScreen, findFitScale, MIN_SCALE } = require('../src/shared/lyric-fit');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// Wrapping model of a lyric block: text is `chars` wide at scale 1, wraps in a box `boxW` wide, line-height `lh` px.
const block = (chars, { charW = 30, boxW = 1000, lh = 70 } = {}) =>
  k => Math.max(1, Math.ceil(chars * charW * k / boxW)) * lh * k;

test('budget: percent of the screen, but never more than the screen minus margins', () => {
  assert.equal(heightBudget({ viewportHeight: 1000, percent: 40 }), 400);
  assert.equal(heightBudget({ viewportHeight: 1000, percent: 100 }), 964);          // 1000 - 2*18
  assert.equal(heightBudget({ viewportHeight: 1000, percent: 5 }), 150);            // slider floor is 15%
  assert.equal(heightBudget({ viewportHeight: 1000, percent: undefined }), 400);    // default 40%
});

test('a short lyric is left alone', () => {
  const h = block(30), budget = heightBudget({ viewportHeight: 1080, percent: 40 });
  const r = findFitScale(k => fitsOnScreen({ top: 500, height: h(k), viewportHeight: 1080, maxHeight: budget }));
  assert.deepEqual(r, { scale: 1, fitted: true });
});

test('a very long lyric shrinks until it fits, and stays as large as possible', () => {
  const H = 1080, budget = heightBudget({ viewportHeight: H, percent: 40 });
  const h = block(400);                                                              // ~12 wrapped lines at full size = 840px
  assert.ok(h(1) > budget, 'precondition: it overflows at full size');
  const r = findFitScale(k => fitsOnScreen({ top: 0, height: h(k), viewportHeight: H, maxHeight: budget }));
  assert.ok(r.fitted); assert.ok(r.scale < 1 && r.scale >= MIN_SCALE);
  assert.ok(h(r.scale) <= budget + 0.5, `height ${h(r.scale)} within budget ${budget}`);
  assert.ok(h(Math.min(1, r.scale + 0.06)) > budget, 'not shrunk more than necessary');   // within one search step of optimal
});

test('the result never runs past the bottom edge when edges are checked (the reported bug)', () => {
  const H = 1080, h = block(420);
  // Bottom-anchored line: it grows upward, so its top moves as it gets taller.
  const bottomAnchoredTop = k => H - 0.06 * H - h(k);
  const budget = heightBudget({ viewportHeight: H, percent: 100 });
  const r = findFitScale(k => fitsOnScreen({ top: bottomAnchoredTop(k), height: h(k), viewportHeight: H, maxHeight: budget, checkEdges: true }));
  assert.ok(r.fitted);
  const top = bottomAnchoredTop(r.scale);
  assert.ok(top >= 17, `top ${top} on screen`); assert.ok(top + h(r.scale) <= H - 17, 'bottom on screen');
  // A top-anchored line placed low is the other way round: it grows downward past the bottom edge.
  const topAnchored = k => ({ top: 0.55 * H, height: h(k) });
  const r2 = findFitScale(k => fitsOnScreen({ ...topAnchored(k), viewportHeight: H, maxHeight: budget, checkEdges: true }));
  assert.ok(r2.fitted); assert.ok(0.55 * H + h(r2.scale) <= H - 17);
});

test('an impossible fit is reported so the caller can clip instead of overflowing', () => {
  const r = findFitScale(() => false);
  assert.deepEqual(r, { scale: MIN_SCALE, fitted: false });
});

test('overlay wiring: helper is loaded, and all three placement paths apply the height limit', () => {
  assert.match(read('src/renderer/overlay.html'), /lyric-fit\.js/);
  const js = read('src/renderer/overlay.js');
  assert.match(js, /function fitLyricHeight\(/);
  assert.match(js, /fitLyricHeight\(current, false, pad\)/, 'scattered styles');
  assert.match(js, /if \(!scattered\) fitLyricHeight\(current, true\)/, 'natural-position styles');
  assert.match(js, /fitLyricHeight\(current, false\);\s+\/\/ narrower means taller/, 'smart layout candidates');
  assert.match(js, /if \(!s\.lyricSmartLayout\) \{ fitLyricHeight\(current, true\); return; \}/, 'smart layout off');
  assert.match(js, /if \(!current\.classList\.contains\('scatter'\)\) \{\s+if \(!scattered\) fitLyricHeight/, 'fit only runs inside the guard that excludes the full-screen word collage');
  assert.match(js, /setProperty\('--size'/, 'shrinks via --size, which every style multiplies into its font-size');
});

test('settings: height limit and word timing controls exist and have defaults', () => {
  const html = read('src/renderer/settings.html'), consts = read('src/main/constants.js'), popup = read('src/renderer/popup.js');
  for (const id of ['lyricMaxHeight', 'wordOffset']) {
    assert.match(html, new RegExp(`id="${id}"`)); assert.match(consts, new RegExp(`${id}:`)); assert.match(popup, new RegExp(`${id}:`));
  }
});
