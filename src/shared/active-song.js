'use strict';
function resolveActiveSongKey({ hasActiveSession, currentKey, clockKey, trackInfoKey, trackKey }) {
  if (!hasActiveSession) return '';
  for (const value of [currentKey, clockKey, trackInfoKey, trackKey]) {
    if (typeof value === 'string' && value.trim()) return value;
  }
  return '';
}
module.exports = { resolveActiveSongKey };
