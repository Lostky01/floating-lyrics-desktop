'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chooseLyricsRect } = require('../src/shared/lyric-layout');

test('keeps preferred lyric position when no protected area intersects', () => {
  const result = chooseLyricsRect({ viewport: { width: 1600, height: 900 }, size: { width: 500, height: 70 }, preferred: { x: 550, y: 400 } });
  assert.equal(result.blocked, false);
  assert.equal(result.rect.x, 550);
  assert.equal(result.rect.y, 400);
});

test('moves lyrics away from a protected face rectangle', () => {
  const result = chooseLyricsRect({ viewport: { width: 1600, height: 900 }, size: { width: 650, height: 90 }, preferred: { x: 475, y: 405 }, obstacles: [{ x: 650, y: 0, width: 850, height: 750 }] });
  assert.equal(result.blocked, false);
  assert.ok(result.rect.x + result.rect.width <= 650 || result.rect.x >= 1500 || result.rect.y >= 750);
});

test('reports blocked when all candidate placements intersect protected areas', () => {
  const result = chooseLyricsRect({ viewport: { width: 800, height: 600 }, size: { width: 760, height: 560 }, preferred: { x: 20, y: 20 }, obstacles: [{ x: 0, y: 0, width: 800, height: 600 }] });
  assert.equal(result.blocked, true);
});

test('searches obstacle edges and grid positions instead of only fixed corners', () => {
  const result = chooseLyricsRect({
    viewport: { width: 1200, height: 800 },
    size: { width: 360, height: 110 },
    preferred: { x: 420, y: 330 },
    obstacles: [
      { x: 0, y: 0, width: 760, height: 800 },
      { x: 900, y: 0, width: 300, height: 620 }
    ]
  });
  assert.equal(result.blocked, false);
  assert.ok(result.rect.x >= 760 || result.rect.y >= 620);
});

test('returns a visible least-overlap fallback when every placement is obstructed', () => {
  const result = chooseLyricsRect({
    viewport: { width: 900, height: 600 },
    size: { width: 650, height: 180 },
    preferred: { x: 120, y: 200 },
    obstacles: [{ x: 0, y: 0, width: 900, height: 600 }]
  });
  assert.equal(result.blocked, true);
  assert.ok(result.rect);
});
