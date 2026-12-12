const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const { STYLES, REMOVED_STYLES } = require('../src/main/constants');
const NEW = ['stamp', 'slot', 'decode', 'rubber', 'slice', 'flicker', 'longshadow', 'tracking'];

test('the four removed styles are gone everywhere and the new typography styles are registered', () => {
  const html = read('src/renderer/settings.html'), popup = read('src/renderer/popup.js'), overlay = read('src/renderer/overlay.js');
  for (const k of REMOVED_STYLES) {
    assert.ok(!STYLES.includes(k), `${k} still in STYLES`);
    assert.doesNotMatch(html, new RegExp(`value="${k}"`));
    assert.doesNotMatch(popup, new RegExp(`'${k}'`.replace(/'/g, "'")), `${k} still in popup schema`);
    assert.doesNotMatch(overlay, new RegExp(`\\.${k} \\.line`));
  }
  for (const k of NEW) {
    assert.ok(STYLES.includes(k), `${k} missing from STYLES`);
    assert.match(html, new RegExp(`value="${k}"`));
    assert.match(popup, new RegExp(`SCHEMA\\.${k}\\b|'${k}'`), `${k} has no settings schema`);
  }
});

test('settings dropdown lists exactly the styles the app knows, in the same order', () => {
  const html = read('src/renderer/settings.html');
  const select = html.match(/<select id="style">([\s\S]*?)<\/select>/)[1];
  const values = [...select.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(values, STYLES);
});

test('every style has a settings schema entry so the options panel never throws', () => {
  const popup = read('src/renderer/popup.js');
  assert.match(popup, /\(SCHEMA\[style\] \|\| \[\]\)\.map/);
  const schemaKeys = new Set([...popup.matchAll(/SCHEMA\.(\w+)\s*=/g)].map(m => m[1]));
  for (const m of popup.matchAll(/for \(const k of \[([^\]]+)\]\) SCHEMA\[k\]/g)) for (const k of m[1].match(/'(\w+)'/g)) schemaKeys.add(k.slice(1, -1));
  for (const m of popup.matchAll(/^\s{2}(\w+): \[/gm)) schemaKeys.add(m[1]);
  for (const k of STYLES) assert.ok(schemaKeys.has(k), `no SCHEMA entry for ${k}`);
});

test('saved settings that name a removed style fall back to a valid one', () => {
  const Store = require('../src/main/store').Store || require('../src/main/store');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-store-'));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ style: 'emboss', styleOpts: { emboss: { case: 'UPPER' }, ransom: { paper: 'noir' } } }));
  const store = new Store(dir, () => {});
  assert.ok(STYLES.includes(store.get('style')));
  assert.equal(store.get('styleOpts').emboss, undefined);
  assert.equal(store.get('styleOpts').ransom.paper, 'noir');
});

test('ransom note exposes variety and animation settings, each with a "none" choice for animation', () => {
  const popup = read('src/renderer/popup.js'), overlay = read('src/renderer/overlay.js');
  for (const key of ['paper', 'cut', 'fonts', 'tilt', 'variety', 'shadow', 'enter', 'timing', 'alive', 'speed']) assert.match(popup, new RegExp(`SCHEMA\\.ransom = [\\s\\S]*\\['${key}'`));
  assert.match(popup, /\['enter', 'Enter animation', \['none',/);
  assert.match(popup, /\['alive', 'Idle motion', \['none',/);
  assert.match(overlay, /function dressRansom/);
  // Enter animations must not touch the properties that idle motion owns, or fill:both would freeze the idle motion.
  const enter = overlay.match(/const RANSOM_ENTER = \{([\s\S]*?)\n  \};/)[1];
  assert.doesNotMatch(enter, /\brotate:|\btop:|\bleft:/);
});

test('new letter and word styles are driven by the playback clock, not wall time', () => {
  const overlay = read('src/renderer/overlay.js');
  assert.match(overlay, /plan\.scr/);
  assert.equal((overlay.match(/scr: \[\] \}/g) || []).length, 2, 'plan must be initialised with scr in both places');
  for (const k of ['stamp', 'rubber', 'flicker', 'tracking', 'longshadow']) assert.match(overlay, new RegExp(`${k}:\\s+\\{ d:`));
});

test('second batch of lyric styles and covers is registered, styled and offered in settings', () => {
  const html = read('src/renderer/settings.html'), overlay = read('src/renderer/overlay.js');
  for (const k of ['redact', 'swing', 'echo', 'underline', 'focus', 'hop']) {
    assert.ok(STYLES.includes(k), `${k} missing from STYLES`);
    assert.match(overlay, new RegExp(`\\.${k}\\b`), `${k} has no overlay CSS`);
  }
  for (const k of ['film', 'coin', 'hover', 'spot', 'tape', 'blob']) {
    assert.match(html, new RegExp(`<option value="${k}">`), `${k} not offered as a cover style`);
    assert.match(overlay, new RegExp(`\\.${k} \\.(art|spin)`), `${k} has no cover CSS`);
  }
  // The underline animates a custom property, which only interpolates when it is registered.
  assert.match(overlay, /@property --p \{ syntax: '<number>'/);
});
