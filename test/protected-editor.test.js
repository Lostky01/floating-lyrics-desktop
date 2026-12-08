'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/renderer/overlay.js'), 'utf8');

test('protected editor does not dim the entire desktop', () => {
  assert.match(source, /\.protected-editor\s*\{[^}]*background:\s*transparent/s);
  assert.doesNotMatch(source, /\.protected-editor\.active\s*\{[^}]*background:\s*#0002/s);
});

test('protected editor handles pointer capture, pointer cancellation and drawing completion', () => {
  assert.match(source, /protectedEditor\.setPointerCapture\(e\.pointerId\)/);
  assert.match(source, /addEventListener\('pointercancel',\s*finishProtectedDraw\)/);
  assert.match(source, /addEventListener\('pointerup'/);
  assert.match(source, /saveProtectedAreas\(\)/);
});
