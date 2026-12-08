'use strict';
// Sends everything a window's page says (errors, failed loads, crashed preload) to watcher.log.
// Uses the Electron 35+ `console-message` event object, and still understands the old (event, level, message) form.
const LEVELS = ['verbose', 'info', 'warning', 'error'];

function watch(wc, name, log) {
  if (!wc || typeof wc.on !== 'function') return;
  wc.on('console-message', (...a) => {
    const e = a[0] || {};
    const legacy = typeof e.message !== 'string' && a.length > 2;     // old signature: (event, level, message, line, sourceId)
    const message = legacy ? a[2] : e.message;
    const level = legacy ? (LEVELS[a[1]] || a[1]) : e.level;
    if (level === 'error' || level === 'warning' || level === 3 || level === 2) log(`${name}: [${level}] ${message}`);
  });
  wc.on('preload-error', (_e, file, err) => log(`${name}: PRELOAD FAILED ${file}: ${err?.stack || err}`));
  wc.on('did-fail-load', (_e, code, desc, url) => log(`${name}: load failed ${code} ${desc} ${url}`));
  wc.on('did-finish-load', () => log(`${name}: page loaded`));
  wc.on('render-process-gone', (_e, d) => log(`${name}: renderer gone: ${d?.reason}`));
}
module.exports = { watch };
