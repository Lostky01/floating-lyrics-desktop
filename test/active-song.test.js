'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveActiveSongKey } = require('../src/shared/active-song');

test('uses the current media-session track for song-specific adjustments', () => {
  assert.equal(resolveActiveSongKey({ hasActiveSession: true, currentKey: 'Let Her Go|Passenger', clockKey: 'old|track' }), 'Let Her Go|Passenger');
});
test('falls back to track metadata during clock startup races', () => {
  assert.equal(resolveActiveSongKey({ hasActiveSession: true, currentKey: '', clockKey: '', trackInfoKey: 'Let Her Go|Passenger' }), 'Let Her Go|Passenger');
});
test('does not reuse a stale song after the active session disappears', () => {
  assert.equal(resolveActiveSongKey({ hasActiveSession: false, currentKey: 'old|track', clockKey: 'old|track' }), '');
});
