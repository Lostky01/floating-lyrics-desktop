const test = require('node:test'), assert = require('node:assert');
const L = require('../src/main/lyrics');

const lrc = lines => lines.map(([t, x]) => `[${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}]${x}`).join('\n');
const words = (t, text) => ({ t, text, words: text.split(' ').map((w, i) => ({ t: t + i * 0.3, d: 0.3, text: w + ' ' })) });

test('parse reads LRC, drops credit lines, sorts', () => {
  const out = L.parse('[00:10.50]second\n[00:05.00]first\n[00:01.00]作词 : x');
  assert.deepEqual(out.map(l => l.text), ['first', 'second']); assert.equal(out[0].t, 5);
});

test('align shifts word-timed lines onto reference lines by TEXT, not nearest time', () => {
  const text = ['we are the', 'ones who wait', 'for the sun', 'to come back', 'home again soon', 'under the sky'];
  const ref = L.parse(lrc(text.map((x, i) => [10 + i * 4, x])));
  const wt = text.map((x, i) => words(10.7 + i * 4, x));          // same song, whole file 0.7s late
  const fit = L.align(wt, ref, 40);
  assert.ok(fit); assert.ok(Math.abs(fit[0].t - 10) < 0.01); assert.ok(Math.abs(fit[0].words[0].t - 10) < 0.01);
});

test('align rejects a different edit (line count / end mismatch)', () => {
  const text = ['a b c', 'd e f', 'g h i', 'j k l', 'm n o', 'p q r'];
  const ref = L.parse(lrc(text.map((x, i) => [10 + i * 4, x])));
  const longer = text.concat(['s t u', 'v w x', 'y z a']).map((x, i) => words(10 + i * 4, x));
  assert.equal(L.align(longer, ref, 40), null);
});

test('lyrics(): picks the right-length version, rejects the 4s-off edit (the "Your Affection" case)', async () => {
  const good = lrc(['one two three', 'four five six', 'seven eight nine', 'ten eleven twelve', 'thirteen fourteen'].map((x, i) => [5 + i * 5, x]));
  const bad = lrc(['one two three', 'four five six', 'seven eight nine', 'ten eleven twelve', 'thirteen fourteen'].map((x, i) => [9 + i * 5, x]));
  const realFetch = global.fetch;
  global.fetch = async url => {
    const u = String(url);
    if (u.includes('lrclib')) return { json: async () => [
      { trackName: 'Song', artistName: 'Band', duration: 214, syncedLyrics: bad },     // 4s off: other edit
      { trackName: 'Song', artistName: 'Band', duration: 210.4, syncedLyrics: good }] };
    return { json: async () => ({ result: { songs: [] } }) };
  };
  try {
    const r = await L.lyrics({ title: 'Song', artist: 'Band', duration: 210 });
    assert.equal(r.source, 'LRCLIB'); assert.equal(r.lines[0].t, 5); assert.equal(r.why.matched, 'Song - Band'); assert.ok(r.why.gap < 1);
    const none = await L.lyrics({ title: 'Nothing', artist: 'Nobody', duration: 100 });
    assert.deepEqual(none.lines, []);
  } finally { global.fetch = realFetch; }
});
