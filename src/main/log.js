'use strict';
// Tiny rotating file logger. Every build step ships with this so Windows-side problems can be diagnosed from a file.
const fs = require('node:fs'), path = require('node:path');

function createLogger(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'watcher.log');
  try { if (fs.statSync(file).size > 1_000_000) fs.renameSync(file, file + '.old'); } catch {}
  const log = (...a) => {
    const line = `${new Date().toISOString()} ${a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')}\n`;
    try { fs.appendFileSync(file, line); } catch {}
    if (process.env.FL_DEBUG) process.stdout.write(line);
  };
  log.file = file; log.dir = dir;
  return log;
}
module.exports = { createLogger };
