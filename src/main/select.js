'use strict';
// Decides which Windows media session the overlay should follow (plan section 2).
// Pure functions, no Electron: unit-tested in test/select.test.js.

const tokens = s => String(s || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);

// Ads report the title "Advertisement"; podcasts/long videos have no lyrics.
const MAX_SONG_SEC = 30 * 60;
function skipReason(s) {
  if (!s.title) return 'no title';
  if (/^advertisement$/i.test(s.title.trim()) || /^spotify$/i.test(s.title.trim())) return 'ad';
  if (s.dur > MAX_SONG_SEC) return 'too long (podcast/video)';
  return null;
}

// allow list order doubles as the priority list.
// `allow` empty = any player. `prefer` only reorders (e.g. Spotify wins over a browser tab when both are playing).
function appRank(app, allow, block, prefer = []) {
  const id = String(app || '').toLowerCase();
  if (block.some(b => id.includes(b))) return -1;
  if (allow.length) { const i = allow.findIndex(a => id.includes(a)); return i < 0 ? -1 : i; }
  const j = prefer.findIndex(a => id.includes(a));
  return j < 0 ? prefer.length : j;
}

/**
 * @returns {{session, playing, skip}|null}  null = nothing to follow (player closed / filtered out)
 * `skip` is set (and the lifecycle must treat it as "not playing") for ads/podcasts.
 */
function choose(sessions, cfg) {
  const allow = tokens(cfg.allowApps), block = tokens(cfg.blockApps), prefer = tokens(cfg.preferApps);
  const ranked = (Array.isArray(sessions) ? sessions : [])
    .map(s => ({ s, rank: appRank(s.app, allow, block, prefer) }))
    .filter(x => x.rank >= 0 && (x.s.title || x.s.status === 'Playing'));
  if (!ranked.length) return null;
  const playing = ranked.filter(x => x.s.status === 'Playing').sort((a, b) => a.rank - b.rank);
  const pick = (playing[0] || ranked.sort((a, b) => a.rank - b.rank)[0]).s;
  const skip = skipReason(pick);
  return { session: pick, playing: pick.status === 'Playing' && !skip, skip };
}

module.exports = { choose, skipReason, tokens };
