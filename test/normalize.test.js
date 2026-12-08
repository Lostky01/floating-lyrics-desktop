const test = require('node:test'), assert = require('node:assert');
const { normalizeTrack } = require('../src/main/normalize');
const { choose } = require('../src/main/select');

test('Spotify desktop metadata is left alone', () => {
  assert.deepEqual(normalizeTrack({ app: 'Spotify.exe', title: 'Color Your Night', artist: 'Lotus Juice' }), { title: 'Color Your Night', artist: 'Lotus Juice' });
});
test('YouTube "Artist - Song (Official Video)" is split and cleaned', () => {
  assert.deepEqual(normalizeTrack({ app: 'Chrome', title: 'Lotus Juice - Color Your Night (Official Video)', artist: 'ATLUS Music' }), { title: 'Color Your Night', artist: 'Lotus Juice' });
});
test('YouTube Music "- Topic" channel is stripped', () => {
  assert.deepEqual(normalizeTrack({ app: 'MSEdge', title: 'Shadow World', artist: 'Shihoko Hirata - Topic' }), { title: 'Shadow World', artist: 'Shihoko Hirata' });
});
test('Spotify Web in a browser keeps its own artist', () => {
  assert.deepEqual(normalizeTrack({ app: 'Chrome', title: 'SNOWFLAKES', artist: 'Shihoko Hirata' }), { title: 'SNOWFLAKES', artist: 'Shihoko Hirata' });
});
test('empty allow list follows browsers too, Spotify preferred when both play', () => {
  const cfg = { allowApps: '', blockApps: '', preferApps: 'spotify' };
  const chrome = { app: 'Chrome', status: 'Playing', title: 'A', artist: 'B', dur: 200 };
  const spot = { app: 'Spotify.exe', status: 'Playing', title: 'C', artist: 'D', dur: 200 };
  assert.equal(choose([chrome], cfg).session.app, 'Chrome');
  assert.equal(choose([chrome, spot], cfg).session.app, 'Spotify.exe');
});
