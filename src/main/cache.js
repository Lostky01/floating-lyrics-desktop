'use strict';
// Persistent per-song cache (lyrics + cover + colour) so recent songs load with no network wait and work offline.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const MAX_FILES = 400, EMPTY_TTL = 6 * 3600 * 1000;

class Cache {
  constructor(dir, log) { this.dir = dir; this.log = log; fs.mkdirSync(dir, { recursive: true }); this._prune(); }
  _file(key) { return path.join(this.dir, crypto.createHash('sha1').update(key).digest('hex') + '.json'); }

  get(key) {
    try {
      const v = JSON.parse(fs.readFileSync(this._file(key), 'utf8'));
      if (v.key !== key) return null;
      if (!v.lines?.length && Date.now() - (v.cachedAt || 0) > EMPTY_TTL) return null;   // "no lyrics" is only remembered for a while
      // Word timing saved before the alignment fix (no `wordSync` record) was shifted early onto the LRC: refetch it once.
      if (v.source === 'NetEase (word-timed)' && !v.wordSync) return null;
      return v;
    } catch { return null; }
  }
  set(key, track) {
    try { fs.writeFileSync(this._file(key), JSON.stringify({ ...track, key, loading: false, cachedAt: Date.now() })); }
    catch (e) { this.log(`cache: write failed: ${e.message}`); }
  }
  clear() { for (const f of fs.readdirSync(this.dir)) try { fs.unlinkSync(path.join(this.dir, f)); } catch {} }
  _prune() {
    try {
      const files = fs.readdirSync(this.dir).map(f => ({ f, t: fs.statSync(path.join(this.dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
      for (const { f } of files.slice(MAX_FILES)) fs.unlinkSync(path.join(this.dir, f));
    } catch {}
  }
}
module.exports = { Cache };
