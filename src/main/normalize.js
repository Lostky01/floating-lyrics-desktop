'use strict';
// Browser players (YouTube, YouTube Music, Spotify Web...) report messy metadata: the title is the video title, the artist is
// the channel. Clean that up so the lyric lookup sees "Song" + "Artist" like it does for the Spotify desktop app.
// Pure function, unit-tested in test/normalize.test.js.
const NOISE = /\s*[\(\[【（][^\)\]】）]*\b(official|lyrics?|lyric video|audio|video|mv|m\/v|music video|visuali[sz]er|hd|4k|hq|remaster(ed)?|full (song|version)|color coded|romaji|eng(lish)? sub(s|titles)?)\b[^\)\]】）]*[\)\]】）]/gi;

function normalizeTrack(s) {
  let title = String(s.title || '').trim(), artist = String(s.artist || '').trim();
  const app = String(s.app || '').toLowerCase();
  const isSpotifyApp = app.includes('spotify') && !/chrome|edge|brave|firefox|opera|vivaldi/.test(app);
  if (isSpotifyApp) return { title, artist };                       // Spotify desktop metadata is already clean

  artist = artist.replace(/\s*-\s*Topic$/i, '').replace(/\s*VEVO$/i, '').replace(/\s*Official$/i, '').trim();
  title = title.replace(NOISE, '').replace(/\s{2,}/g, ' ').trim();

  // "Artist - Song" in the title (typical for YouTube uploads): trust it over the channel name.
  const m = title.match(/^(.{1,80}?)\s+[-–—]\s+(.{1,120})$/);
  if (m && !/^(topic)$/i.test(m[1])) {
    const left = m[1].trim(), right = m[2].trim();
    const channelIsArtist = artist && left.toLowerCase().includes(artist.toLowerCase());
    if (!artist || channelIsArtist || !right.toLowerCase().includes(artist.toLowerCase())) { artist = left; title = right; }
  }
  // Strip a leading/trailing "ft."/"feat." only from the title; the artist field keeps the featured names.
  title = title.replace(NOISE, '').trim();
  return { title, artist };
}
module.exports = { normalizeTrack };
