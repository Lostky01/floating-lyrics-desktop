const test = require('node:test');
const assert = require('node:assert/strict');
const { pickCatalogCover } = require('../src/main/cover-match');

const song = (trackName, artistName, collectionName, art) => ({ wrapperType: 'track', kind: 'song', trackName, artistName, collectionName, artworkUrl100: `https://img/${art}/100x100bb.jpg` });
// The same song on three releases, in the order a catalog might return them (the rhythm-game soundtrack first).
const RELEASES = [
  song('True Story', '久慈川りせ(CV:釘宮理恵)', 'Persona 4: Dancing All Night Original Soundtrack + Advanced CD', 'dancing'),
  song('True Story', '久慈川りせ(CV:釘宮理恵)', 'Persona 4 Original Soundtrack', 'yellow'),
  song('True Story', '久慈川りせ(CV:釘宮理恵)', 'Persona 4 Golden Original Soundtrack', 'golden')
];

test('the album being played decides which release\'s cover is used', () => {
  const pick = album => pickCatalogCover({ results: RELEASES, title: 'True Story', artist: '久慈川りせ(CV:釘宮理恵)', album });
  assert.match(pick('Persona 4 Original Soundtrack').artworkUrl100, /yellow/);
  assert.match(pick('Persona 4 Golden Original Soundtrack').artworkUrl100, /golden/);
  assert.match(pick('Persona 4: Dancing All Night Original Soundtrack + Advanced CD').artworkUrl100, /dancing/);
});

test('a known album with no matching release gives no cover rather than another release\'s cover', () => {
  assert.equal(pickCatalogCover({ results: RELEASES, title: 'True Story', artist: '久慈川りせ(CV:釘宮理恵)', album: 'Some Other Album' }), null);
});

test('album results are matched by album name, and a compilation may credit a different artist only on an exact album name', () => {
  const albums = [{ wrapperType: 'collection', collectionName: 'Persona 4 Original Soundtrack', artistName: 'Shoji Meguro', artworkUrl100: 'https://img/p4/100x100bb.jpg' }];
  assert.ok(pickCatalogCover({ results: albums, title: 'True Story', artist: '久慈川りせ', album: 'Persona 4 Original Soundtrack' }));
  assert.equal(pickCatalogCover({ results: albums, title: 'True Story', artist: '久慈川りせ', album: 'Persona 4 Soundtrack Collection Deluxe' }), null);
});

test('without album information the previous title + artist matching still applies, and wrong songs are ignored', () => {
  assert.ok(pickCatalogCover({ results: RELEASES, title: 'True Story', artist: '久慈川りせ(CV:釘宮理恵)' }));
  assert.equal(pickCatalogCover({ results: RELEASES, title: 'Different Song', artist: '久慈川りせ(CV:釘宮理恵)' }), null);
  assert.equal(pickCatalogCover({ results: RELEASES, title: 'True Story', artist: 'Someone Else Entirely' }), null);
});

test('edition suffixes in brackets do not break the album match', () => {
  const r = [song('Song', 'Artist', 'My Album (Deluxe Edition)', 'deluxe')];
  assert.ok(pickCatalogCover({ results: r, title: 'Song', artist: 'Artist', album: 'My Album' }));
});
