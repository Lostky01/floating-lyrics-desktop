const test = require('node:test'), assert = require('node:assert');
const { choose } = require('../src/main/select');
const mk = (app, status, title = 'Song', extra = {}) => ({ app, status, title, artist: 'A', dur: 200, ...extra });
const cfg = { allowApps: 'spotify', blockApps: '' };

test('follows the playing Spotify session, ignores browser', () => {
  const r = choose([mk('chrome.exe', 'Playing', 'Video'), mk('Spotify.exe', 'Playing')], cfg);
  assert.equal(r.session.app, 'Spotify.exe'); assert.equal(r.playing, true);
});
test('allowlist filters everything else out => nothing to follow', () => {
  assert.equal(choose([mk('chrome.exe', 'Playing')], cfg), null);
});
test('empty allowlist = any player; priority list orders players', () => {
  assert.equal(choose([mk('chrome.exe', 'Playing')], { allowApps: '', blockApps: '' }).session.app, 'chrome.exe');
  const r = choose([mk('YouTubeMusic', 'Playing'), mk('Spotify.exe', 'Playing')], { allowApps: 'spotify, youtubemusic', blockApps: '' });
  assert.equal(r.session.app, 'Spotify.exe');
});
test('blocklist wins', () => {
  assert.equal(choose([mk('Spotify.exe', 'Playing')], { allowApps: '', blockApps: 'spotify' }), null);
});
test('playing beats paused regardless of priority', () => {
  const r = choose([mk('Spotify.exe', 'Paused'), mk('YouTubeMusic', 'Playing')], { allowApps: 'spotify,youtubemusic', blockApps: '' });
  assert.equal(r.session.app, 'YouTubeMusic');
});
test('ads and podcasts do not count as playing', () => {
  assert.equal(choose([mk('Spotify.exe', 'Playing', 'Advertisement')], cfg).playing, false);
  assert.equal(choose([mk('Spotify.exe', 'Playing', 'Ep 12', { dur: 3600 })], cfg).skip, 'too long (podcast/video)');
});
test('paused session is still "present"', () => {
  const r = choose([mk('Spotify.exe', 'Paused')], cfg); assert.ok(r); assert.equal(r.playing, false);
});
