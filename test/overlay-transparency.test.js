'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/overlay.html'), 'utf8');
test('overlay document keeps the entire root surface explicitly transparent', () => {
  assert.match(html, /html, body[^{]*\{[^}]*background:\s*rgba\(0,0,0,0\)\s*!important/s);
  assert.match(html, /background-color:\s*transparent\s*!important/);
});
