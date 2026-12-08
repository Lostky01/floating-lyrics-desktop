// Lyrics pipeline, lifted from the extension's background.js. Matching/alignment logic is unchanged;
// only the artist split (also on ';', which Windows uses) and the `why` diagnostics were added.
'use strict';

// Looks for NetEase word timing for ANY version of the song, then proves it fits our line timing.
// The old code only tried one exact-title, duration<=2s match; most rejections came from that.
// Now: several searches, fuzzy titles, wider duration, and the result is aligned to the lines we
// already trust (a constant offset between versions is corrected instead of causing a rejection).
async function findWordTimed(m, refLines, knownId) {
  const artist = m.artist.split(/[,;]/)[0].trim(), want = norm(m.title), who = norm(artist);
  const ids = new Set(knownId ? [knownId] : []);
  const queries = [`${m.title} ${artist}`, m.title, `${m.title} ${artist}`.replace(/\(.*?\)|\[.*?\]/g, '')];
  const lists = await Promise.allSettled(queries.map(q => getJSON(
    `https://music.163.com/api/search/get?${new URLSearchParams({ s: q, type: 1, limit: 10 })}`)));
  const all = lists.flatMap(r => r.value?.result?.songs || []).map(x => {
    const t = norm(x.name), a = norm(x.artists.map(a => a.name).join(''));
    const titleOk = t === want || (want.length > 2 && (t.includes(want) || want.includes(t)) && t.length > 2);
    const gap = m.duration ? Math.abs(x.duration / 1000 - m.duration) : 0;
    return { id: x.id, titleOk, artistOk: a.includes(who) || who.includes(a), gap };
  });
  const rank = (a, b) => (b.titleOk - a.titleOk) || (b.artistOk - a.artistOk) || (a.gap - b.gap);
  let cands = all.filter(c => c.titleOk && c.gap <= 12).sort(rank);
  // Localized titles/artists (e.g. Japanese songs listed in kana/kanji on NetEase) never match by text.
  // Fall back to near-identical length; align() below still has to prove the timing fits.
  if (!cands.length) cands = all.filter(c => c.gap <= 3).sort(rank);
  for (const c of cands) ids.add(c.id);
  const gapOf = new Map(all.map(c => [c.id, c.gap]));
  for (const id of [...ids].slice(0, 5)) {
    const lines = await wordTimed(id).catch(() => []);
    // Same recording as the one playing (length within NATIVE_GAP)? Then NetEase's word times are already right for it.
    const native = m.duration > 0 && gapOf.has(id) && gapOf.get(id) <= NATIVE_GAP;
    const fit = align(lines, refLines, m.duration, { native });
    if (fit) return fit;
  }
  return null;
}

// Shifts word-timed lines so they sit on the reference lines, but only if the result is provably right.
// The old version matched each line to the NEAREST reference line in time. In a song with evenly spaced
// lines that is ambiguous (off by one line still "agrees"), which could lock the lyrics a line or two off.
// Now lines are matched by their TEXT, every match votes for an offset, and the winner must be clear.
// If the texts can't be compared (different language/romanization), a strict timing-only check is used.
// Word timing is only worth having if it is right, and an LRC reference is the *less* precise of the two: LRC lines are
// stamped by hand and usually lead the vocal by a few tenths of a second. Dragging NetEase's word times onto them made
// sweeps/bursts/letters finish before the singer did. So when the NetEase version is the same recording (length within
// NATIVE_GAP), a small disagreement (up to NATIVE_OFF) is treated as LRC error and the word times are left untouched.
// A big disagreement still means a different cut/intro and is corrected as before.
const NATIVE_GAP = 1.5, NATIVE_OFF = 0.8;

function align(lines, ref, duration, opts = {}) {
  if (lines.length < 5) return null;
  const refLines = ref.filter(l => l.text);
  if (refLines.length < 5) return null;
  if (duration && lines.at(-1).t > duration + 4) return null;      // a longer/different version
  // Match complete normalized lyric lines, not the first 40 characters. Truncating
  // made long/repeated chorus lines collide and allowed one YRC line to vote against
  // several LRC occurrences. That can bias the global alignment by a few tenths.
  // Match occurrences monotonically (one reference occurrence per YRC line), choosing
  // the closest still-available occurrence inside a generous version-offset window.
  const key = t => norm(t);
  const byText = new Map();
  for (let i = 0; i < refLines.length; i++) {
    const k = key(refLines[i].text);
    if (k.length >= 3) (byText.get(k) || byText.set(k, []).get(k)).push({ t: refLines[i].t, i });
  }
  const votes = [];
  let matchable = 0, lastRefIndex = -1;
  for (const l of lines) {
    const hits = byText.get(key(l.text));
    if (!hits) continue;
    const candidates = hits.filter(h => h.i > lastRefIndex && Math.abs(h.t - l.t) < 15);
    if (!candidates.length) continue;
    const hit = candidates.reduce((best, h) =>
      Math.abs(h.t - l.t) < Math.abs(best.t - l.t) ? h : best, candidates[0]);
    lastRefIndex = hit.i;
    matchable++;
    votes.push(hit.t - l.t);
  }
  let off = null;
  if (matchable >= Math.max(4, lines.length * 0.4)) {
    votes.sort((a, b) => a - b);
    let best = 0, at = 0;                                          // densest 0.5 s window of offsets
    for (let i = 0, j = 0; i < votes.length; i++) {
      while (votes[i] - votes[j] > 0.5) j++;
      if (i - j + 1 > best) { best = i - j + 1; at = j; }
    }
    if (best < Math.max(3, matchable * 0.5)) return null;
    const win = votes.slice(at, at + best);
    off = win[win.length >> 1];
  } else {
    const starts = refLines.map(l => l.t);
    const near = t => starts.reduce((b, x) => Math.abs(x - t) < Math.abs(b - t) ? x : b, starts[0]) - t;
    const offs = lines.map(l => near(l.t)).filter(o => Math.abs(o) < 3).sort((a, b) => a - b);
    if (offs.length < lines.length * 0.8) return null;
    off = offs[offs.length >> 1];
    if (lines.filter(l => Math.abs(near(l.t) - off) < 0.5).length < lines.length * 0.8) return null;
    if (Math.abs(lines.length - refLines.length) > refLines.length * 0.3) return null;
  }
  // Both ends must land on the reference: catches a whole verse or line count being different.
  const end = (a, b) => Math.abs(a - b) < 2.5;
  if (!end(lines[0].t + off, refLines[0].t) || !end(lines.at(-1).t + off, refLines.at(-1).t)) return null;
  const keepNative = !!opts.native && Math.abs(off) <= NATIVE_OFF;
  const shift = keepNative || Math.abs(off) < 0.25 ? 0 : off;      // tiny offsets are noise, leave them alone
  const out = lines.map(l => ({ ...l, t: l.t + shift, words: l.words.map(w => ({ ...w, t: w.t + shift })) }));
  // Diagnostics for the status panel: what the reference said, and what was actually applied.
  out.info = { refOffset: +off.toFixed(2), shift: +shift.toFixed(2), native: keepNative };
  return out;
}

const getJSON = async url => (await fetch(url, { signal: AbortSignal.timeout(4500) })).json();
const norm = t => (t || '').normalize('NFKC').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]| - .*$/g, '').replace(/[^\p{L}\p{N}]/gu, '');

function parse(lrc = '') {
  return lrc.split('\n').flatMap(row => {
    const text = row.replace(/\[[^\]]*\]/g, '').trim();
    if (/^(作词|作詞|作曲|编曲|編曲|制作)/.test(text)) return [];
    return [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map(x => ({ t: +x[1] * 60 + +x[2], text }));
  }).sort((a, b) => a.t - b.t);
}

// Word timing looks like [lineStart,length](wordStart,length,0)word, in milliseconds.
async function wordTimed(id) {
  const res = await getJSON(`https://music.163.com/api/song/lyric/v1?id=${id}&cp=false&lv=0&yv=0`);
  return (res.yrc?.lyric || '').split('\n').flatMap(row => {
    const head = row.match(/^\[(\d+),\d+\]/);
    if (!head) return [];
    const words = [...row.matchAll(/\((\d+),(\d+),\d+\)([^(]*(?:\((?!\d+,)[^(]*)*)/g)]
      .map(w => ({ t: w[1] / 1000, d: w[2] / 1000, text: w[3] }));
    const text = words.map(w => w.text).join('').trim();
    return /^(作词|作詞|作曲|编曲|編曲|制作)/.test(text) ? [] : [{ t: head[1] / 1000, text, words }];
  }).sort((a, b) => a.t - b.t);
}

// Each source returns candidates; lrc() fetches the timed text.
const sources = {
  async LRCLIB({ title, artist }) {
    const urls = [{ track_name: title, artist_name: artist }, { track_name: title }, { q: `${title} ${artist}` }]
      .map(p => `https://lrclib.net/api/search?${new URLSearchParams(p)}`);
    const lists = await Promise.all(urls.map(getJSON));
    return lists.flat().filter(x => x.syncedLyrics).map(x => ({
      title: x.trackName, artist: x.artistName, duration: x.duration, lrc: async () => x.syncedLyrics
    }));
  },
  async NetEase({ title, artist }) {
    const p = new URLSearchParams({ s: `${title} ${artist}`, type: 1, limit: 8 });
    const res = await getJSON(`https://music.163.com/api/search/get?${p}`);
    return (res.result?.songs || []).map(x => ({
      id: x.id, title: x.name, artist: x.artists.map(a => a.name).join(', '), duration: x.duration / 1000,
      lrc: async () => (await getJSON(`https://music.163.com/api/song/lyric?id=${x.id}&lv=1`)).lrc?.lyric
    }));
  }
};

async function lyrics(m) {
  const query = { ...m, artist: m.artist.split(/[,;]/)[0].trim() };
  const results = await Promise.allSettled(Object.entries(sources).map(
    async ([source, search]) => (await search(query)).map(c => ({ ...c, source }))));
  const want = norm(m.title), who = norm(query.artist);
  const pool = results.flatMap(r => r.value || []).map(c => {
    const gap = m.duration ? Math.abs(c.duration - m.duration) : 0;
    const t = norm(c.title), a = norm(c.artist);
    const sameArtist = !!who && (a.includes(who) || who.includes(a));
    const exactTitle = t === want;
    const looseTitle = exactTitle || (want.length > 2 && t.length > 2 && (t.includes(want) || want.includes(t)));
    // Length matters more than anything: a version that is 4 s off is usually a different edit whose
    // timing is wrong from the first line on (this was the "Your Affection" problem).
    return { ...c, gap, sameArtist, exactTitle, looseTitle, score: (sameArtist ? 3 : 0) + (exactTitle ? 1 : 0) - gap };
  });
  // Strict first (as before, but tighter), then progressively looser for songs listed under another
  // title/artist spelling (e.g. Japanese songs), where nothing matched at all before.
  const tiers = [
    c => c.exactTitle && c.gap <= (c.sameArtist ? 3 : 2),
    c => c.exactTitle && c.gap <= 5,
    c => c.looseTitle && c.gap <= 3 && (c.sameArtist || c.gap <= 1.5),
    c => c.gap <= 1.5 && c.sameArtist,
    c => c.looseTitle && c.gap <= 6,
  ];
  const tried = new Set();
  for (const tier of tiers) {
    const ranked = pool.filter(c => tier(c) && !tried.has(c)).sort((a, b) => b.score - a.score);
    for (const c of ranked.slice(0, 4)) {
      tried.add(c);
      const lines = parse(await c.lrc().catch(() => ''));
      if (lines.length <= 4) continue;
      if (m.duration && lines.at(-1).t > m.duration + 3) continue;   // lyrics run past the song: wrong cut
      const exact = pool.find(x => x.source === 'NetEase' && x.gap <= 2 && x.looseTitle);
      // DESKTOP: `why` feeds the settings window's source-status view (which source, which tier, how far off in length).
      return { lines, source: c.source, wordId: c.source === 'NetEase' && c.gap <= 2 ? c.id : exact?.id,
        why: { tier: tiers.indexOf(tier) + 1, matched: `${c.title} - ${c.artist}`, gap: +c.gap.toFixed(2), sameArtist: c.sameArtist, candidates: pool.length } };
    }
  }
  return { lines: [], why: { tier: 0, candidates: pool.length } };
}


module.exports = { lyrics, findWordTimed, align, parse, norm, wordTimed };
