'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const L = require('../src/main/lyrics');
const { Cache } = require('../src/main/cache');

const text = ['we are the', 'ones who wait', 'for the sun', 'to come back', 'home again soon', 'under the sky'];
const yrc = (shift = 0) => text.map((x, i) => ({ t: 10 + i * 4 + shift, text: x,
  words: x.split(' ').map((w, k) => ({ t: 10 + i * 4 + shift + k * 0.35, d: 0.33, text: w + ' ' })) }));
const ref = early => text.map((x, i) => ({ t: 10 + i * 4 - early, text: x }));       // LRC stamped `early` seconds before the vocal
const firstWord = lines => lines[0].words[0].t;

test('same recording: NetEase word times are NOT dragged onto an early-stamped LRC (the reported bug)', () => {
  const out = L.align(yrc(), ref(0.45), 40, { native: true });
  assert.ok(out); assert.equal(firstWord(out), 10); assert.equal(out[0].t, 10);
  assert.deepEqual(out.info, { refOffset: -0.45, shift: 0, native: true });
});

test('before the fix this was the behaviour: words pulled 0.45 s early (kept for different-version matches)', () => {
  const out = L.align(yrc(), ref(0.45), 40);                  // native not established
  assert.ok(Math.abs(firstWord(out) - 9.55) < 1e-9); assert.equal(out.info.native, false);
});

test('same recording but a big disagreement is still a different cut and is corrected', () => {
  const out = L.align(yrc(), ref(2.0), 40, { native: true }); // NATIVE_OFF is 0.8 s
  assert.ok(Math.abs(firstWord(out) - 8) < 1e-9); assert.equal(out.info.native, false);
});

test('late-stamped LRC is handled symmetrically', () => {
  const out = L.align(yrc(), ref(-0.5), 40, { native: true });
  assert.equal(firstWord(out), 10);
});

// ── end to end through findWordTimed with mocked NetEase responses ──
function mockNetease(duration, shift) {
  const yrcText = yrc(shift).map(l => `[${Math.round(l.t * 1000)},3000]` + l.words.map(w => `(${Math.round(w.t * 1000)},${Math.round(w.d * 1000)},0)${w.text}`).join('')).join('\n');
  return async url => {
    const u = String(url);
    if (u.includes('/search/get')) return { json: async () => ({ result: { songs: [{ id: 42, name: 'Song', artists: [{ name: 'Band' }], duration: duration * 1000 }] } }) };
    if (u.includes('/song/lyric/v1')) return { json: async () => ({ yrc: { lyric: yrcText } }) };
    return { json: async () => ({}) };
  };
}
async function run(neteaseDuration, shift = 0) {
  const real = global.fetch; global.fetch = mockNetease(neteaseDuration, shift);
  try { return await L.findWordTimed({ title: 'Song', artist: 'Band', duration: 40 }, ref(0.45), null); } finally { global.fetch = real; }
}

test('findWordTimed: NetEase length matches Spotify (<=1.5 s) -> native timing kept', async () => {
  const out = await run(40.6);
  assert.ok(out); assert.equal(firstWord(out), 10); assert.equal(out.info.native, true);
});

test('findWordTimed: NetEase is a different cut (6 s longer, still accepted) -> aligned as before', async () => {
  const out = await run(46, 0);
  assert.ok(out); assert.ok(Math.abs(firstWord(out) - 9.55) < 1e-9); assert.equal(out.info.native, false);
});

test('findWordTimed: unknown Spotify duration can never prove "same recording"', async () => {
  const real = global.fetch; global.fetch = mockNetease(40.2, 0);
  try {
    const out = await L.findWordTimed({ title: 'Song', artist: 'Band', duration: 0 }, ref(0.45), null);
    assert.ok(out); assert.equal(out.info.native, false);
  } finally { global.fetch = real; }
});

// ── cache ──
test('cache: word-timed entries saved before the fix are refetched once; new ones are kept', () => {
  const c = new Cache(fs.mkdtempSync(path.join(os.tmpdir(), 'fl-c-')), () => {});
  const lines = [{ t: 1, text: 'hi', words: [] }];
  c.set('Old|Band', { lines, source: 'NetEase (word-timed)' });
  assert.equal(c.get('Old|Band'), null);
  c.set('New|Band', { lines, source: 'NetEase (word-timed)', wordSync: { refOffset: -0.4, shift: 0, native: true } });
  assert.ok(c.get('New|Band'));
  c.set('Plain|Band', { lines, source: 'LRCLIB' });
  assert.ok(c.get('Plain|Band'));
});

test('overlay: word sweep timing offset applies to word effects only, and status panel shows what align did', () => {
  const js = fs.readFileSync(path.join(__dirname, '../src/renderer/overlay.js'), 'utf8');
  assert.match(js, /drive\(viewNow - \(Number\(s\.wordOffset\) \|\| 0\)\)/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/renderer/desktop-tab.js'), 'utf8'), /Word timing:/);
});


test('align: repeated chorus occurrences vote once and remain in lyric order', () => {
  const repeated = [
    { t: 10, text: 'we are the same long chorus line that continues beyond forty characters alpha' },
    { t: 18, text: 'another line in between the chorus returns' },
    { t: 26, text: 'we are the same long chorus line that continues beyond forty characters alpha' },
    { t: 34, text: 'final line to close the section' },
    { t: 42, text: 'we are the same long chorus line that continues beyond forty characters alpha' },
  ];
  const yrcLines = repeated.map((l, i) => ({
    t: l.t + 0.35, text: l.text,
    words: [{ t: l.t + 0.35, d: 0.3, text: l.text }]
  }));
  const reference = repeated.map(l => ({ t: l.t, text: l.text }));
  const out = L.align(yrcLines, reference, 50);
  assert.ok(out);
  assert.ok(Math.abs(out.info.refOffset + 0.35) < 0.01);
  assert.ok(Math.abs(out[2].words[0].t - 26) < 0.01);
});

test('align: long lines sharing the same first 40 characters are not treated as duplicates', () => {
  const prefix = 'we are the ones who keep on walking through the night ';
  const yrcLines = Array.from({ length: 6 }, (_, i) => ({
    t: 5 + i * 5 + 0.4,
    text: prefix + `chapter ${i} and its unique ending`,
    words: [{ t: 5 + i * 5 + 0.4, d: 0.25, text: 'word' }]
  }));
  const reference = yrcLines.map(l => ({ t: l.t - 0.4, text: l.text }));
  const out = L.align(yrcLines, reference, 40);
  assert.ok(out);
  assert.ok(Math.abs(out.info.refOffset + 0.4) < 0.01);
});
