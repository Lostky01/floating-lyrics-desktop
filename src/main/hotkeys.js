'use strict';
// Global hotkeys (plan section 7). Failures (key already taken by another app) are reported, never thrown.
const { globalShortcut } = require('electron');

function register(keys, actions, log) {
  globalShortcut.unregisterAll();
  const failed = [];
  for (const [name, accel] of Object.entries(keys)) {
    if (!accel || !actions[name]) continue;
    try { if (!globalShortcut.register(accel, actions[name])) failed.push(`${name} (${accel})`); }
    catch (e) { failed.push(`${name} (${accel}: ${e.message})`); }
  }
  if (failed.length) log(`hotkeys: could not register ${failed.join(', ')}`);
  return failed;
}
module.exports = { register };
