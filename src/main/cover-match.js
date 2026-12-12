'use strict';
// Chooses artwork from iTunes catalog results when Windows gave no thumbnail.
// The same song is usually on several releases (original soundtrack, "Golden", a rhythm-game soundtrack ...) with
// different covers, so the album Spotify reports decides which release is meant. Without that, the first hit wins and
// the cover can belong to a different release than the one playing.
const norm = value => String(value || '').normalize('NFKC').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
const like = (a, b, min) => !!a && !!b && (a === b || (Math.min(a.length, b.length) > min && (a.includes(b) || b.includes(a))));

function pickCatalogCover({ results = [], title, artist, album }) {
  const wantTitle = norm(title), wantArtist = norm(artist), wantAlbum = norm(album);
  const scored = [];
  for (const item of results) {
    if (!item?.artworkUrl100) continue;
    const isSong = item.wrapperType === 'track' || item.kind === 'song' || item.trackName !== undefined;
    const gotAlbum = norm(item.collectionName);
    const titleMatch = isSong ? like(norm(item.trackName), wantTitle, 4) : true;   // album results carry no track title
    if (!titleMatch) continue;
    const artistMatch = !wantArtist || like(norm(item.artistName), wantArtist, 3);
    const albumScore = wantAlbum ? (gotAlbum === wantAlbum ? 3 : like(gotAlbum, wantAlbum, 5) ? 2 : 0) : 0;
    if (wantAlbum) {
      // A known album must match; a wrong release's cover is worse than no cover.
      if (!albumScore) continue;
      if (!artistMatch && albumScore < 3) continue;     // compilations credit other artists, but only on an exact album name
    } else if (!(isSong && artistMatch && (wantTitle === norm(item.trackName) || like(norm(item.trackName), wantTitle, 4)))) continue;
    scored.push({ item, score: albumScore * 2 + (artistMatch ? 2 : 0) + (isSong && norm(item.trackName) === wantTitle ? 1 : 0) });
  }
  scored.sort((a, b) => b.score - a.score);   // stable: ties keep the catalog's own order
  return scored[0]?.item || null;
}
module.exports = { pickCatalogCover, norm };
