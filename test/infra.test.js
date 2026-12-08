const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Media } = require('../src/main/media');
const { Store } = require('../src/main/store');
const { Cache } = require('../src/main/cache');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fl-'));
const nolog = () => {};

test('media: parses helper lines, normalises a single session object, ignores garbage', async () => {
  const code = `console.log(JSON.stringify({t:'state',now:5,sessions:{app:'Spotify.exe',status:'Playing',title:'x',artist:'y',pos:1,dur:2,rate:1}}));console.log('garbage');setInterval(()=>{},1000)`;
  const m = new Media(nolog, '', { cmd: process.execPath, args: ['-e', code] });
  const got = await new Promise(res => { m.on('state', (s, now) => res({ s, now })); m.start(); });
  m.stop();
  assert.equal(got.s.length, 1); assert.equal(got.s[0].title, 'x'); assert.equal(got.now, 5);
});

test('media: watchdog restarts a crashing helper, then gives up instead of looping forever', async () => {
  const m = new Media(nolog, '', { cmd: process.execPath, args: ['-e', 'process.exit(1)'], backoff: 1 });
  const failed = new Promise(res => m.on('failed', res));
  m.start(); await failed; m.stop();
  assert.ok(m.status.restarts >= 1 && m.status.restarts <= 5, `restarts=${m.status.restarts}`);
});

test('store: persists settings, keeps volatile keys out of the file, notifies targets', async () => {
  const dir = tmp(); const sent = [];
  const s = new Store(dir, nolog);
  s.attach({ isDestroyed: () => false, send: (c, p) => sent.push([c, p]), once() {} });
  s.set({ style: 'neon', clock: { pos: 1 } });
  s.flush();
  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
  assert.equal(onDisk.style, 'neon'); assert.ok(!('clock' in onDisk));
  assert.equal(sent[0][0], 'state:changed'); assert.deepEqual(sent[0][1].style, { newValue: 'neon' });
  assert.equal(s.all().clock.pos, 1);
  const again = new Store(dir, nolog); assert.equal(again.get('style'), 'neon'); assert.equal(again.get('clock'), undefined);
});

test('store: corrupt settings file falls back to defaults instead of crashing', () => {
  const dir = tmp(); fs.writeFileSync(path.join(dir, 'settings.json'), '{not json');
  assert.equal(new Store(dir, nolog).get('style'), 'float');
});

test('store: desktop settings merge hotkeys instead of replacing them', () => {
  const s = new Store(tmp(), nolog); s.setDesktop({ hotkeys: { toggle: 'Control+Alt+K' } });
  assert.equal(s.getDesktop().hotkeys.toggle, 'Control+Alt+K'); assert.ok(s.getDesktop().hotkeys.later);
});

test('cache: round-trips, expires empty results, clears', () => {
  const c = new Cache(tmp(), nolog);
  c.set('Song|Band', { lines: [{ t: 1, text: 'hi' }], image: 'data:x' });
  assert.equal(c.get('Song|Band').lines[0].text, 'hi'); assert.equal(c.get('Other|Band'), null);
  c.set('Nothing|Band', { lines: [] }); assert.ok(c.get('Nothing|Band'));
  const f = fs.readdirSync(c.dir).map(x => path.join(c.dir, x));
  for (const p of f) { const v = JSON.parse(fs.readFileSync(p)); if (!v.lines.length) { v.cachedAt = 0; fs.writeFileSync(p, JSON.stringify(v)); } }
  assert.equal(c.get('Nothing|Band'), null);
  c.clear(); assert.equal(c.get('Song|Band'), null);
});

test('store: v2 settings migrate to combined dynamic + fullscreen region awareness', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'desktop.json'), JSON.stringify({ v: 2, fullscreenAutoHide: false, display: 'primary' }));
  const s = new Store(dir, nolog);
  assert.equal(s.getDesktop().dynamicOverlay, true);
  assert.equal(s.getDesktop().fullscreenAutoHide, true);
  assert.equal(s.getDesktop().restorePositions, 'remember');
  assert.equal(s.getDesktop().v, 4);
});


test('store: v3 legacy screen-saver default migrates to Normal priority', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'desktop.json'), JSON.stringify({ v: 3, alwaysOnTopLevel: 'screen-saver' }));
  const s = new Store(dir, nolog);
  assert.equal(s.getDesktop().alwaysOnTopLevel, 'normal');
  assert.equal(s.getDesktop().v, 4);
});

test('store: explicit Floating priority survives the v4 migration', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'desktop.json'), JSON.stringify({ v: 3, alwaysOnTopLevel: 'floating' }));
  const s = new Store(dir, nolog);
  assert.equal(s.getDesktop().alwaysOnTopLevel, 'floating');
  assert.equal(s.getDesktop().v, 4);
});
