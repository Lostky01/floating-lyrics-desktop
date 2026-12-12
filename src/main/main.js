'use strict';
// Floating Lyrics desktop: the "watcher" process (plan section 1).
// Tray + Windows media events + lyric fetching + cache + lifecycle. The overlay window is created and destroyed from here.
const { app, ipcMain, powerMonitor, shell, nativeImage, globalShortcut, screen, desktopCapturer, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { createLogger } = require('./log');
const { Store } = require('./store');
const { Cache } = require('./cache');
const { Media } = require('./media');
const { choose } = require('./select');
const { normalizeTrack } = require('./normalize');
const { Lifecycle } = require('./lifecycle');
const { lyrics, findWordTimed } = require('./lyrics');
const { processCover } = require('./cover');
const { pickCatalogCover, norm: normCoverText } = require('./cover-match');
const { createVisualizerGuard, autoState: visualizerAuto } = require('./visualizer-guard');
const { loadFont, SYSTEM_FONTS } = require('./fonts');
const { OverlayWindow } = require('./overlay-window');
const { openSettings, getSettingsWindow } = require('./settings-window');
const { createTray } = require('./tray');
const hotkeys = require('./hotkeys');
const { STYLES, DEFAULT_SETTINGS } = require('./constants');
const { resolveActiveSongKey } = require('../shared/active-song');

// Single instance: launching twice just brings up the existing app's settings window.
if (!app.requestSingleInstanceLock()) { app.quit(); return; }
app.setAppUserModelId('com.floatinglyrics.desktop');
app.on('window-all-closed', () => { /* tray app: keep running with no windows */ });

const startedHidden = process.argv.includes('--hidden');

app.whenReady().then(() => {
  // Supply a screen source plus Windows loopback audio to the settings renderer after the user enables the visualizer.
  if (process.platform === 'win32') {
    session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
        const primary = screen.getPrimaryDisplay();
        const source = sources.find(x => String(x.display_id) === String(primary.id)) || sources.find(x => x.id?.startsWith('screen:')) || sources[0];
        if (!source) { console.error('[visualizer] no screen source available for Windows loopback'); callback({}); return; }
        callback({ video: source, audio: 'loopback' });
      } catch (e) { console.error(`[visualizer] display capture request failed: ${e.message}`); callback({}); }
    }, { useSystemPicker: false });
  }
  const dir = app.getPath('userData');
  const log = createLogger(path.join(dir, 'logs'));
  log(`start v${app.getVersion()} electron ${process.versions.electron} platform ${process.platform} hidden=${startedHidden}`);
  let updater = null;
  let visualizerStatus = { state: 'off', message: 'Visualizer is off. Enable it from the Lyrics tab.' };
  if (app.isPackaged) {
    try {
      const { autoUpdater } = require('electron-updater'); updater = autoUpdater;
      updater.autoDownload = true; updater.autoInstallOnAppQuit = true;
      updater.on('error', e => log(`updater: ${e.message}`));
      updater.on('update-available', i => log(`updater: available ${i.version}`));
      updater.on('update-downloaded', i => log(`updater: downloaded ${i.version}; will install on quit`));
      if (process.env.FL_UPDATES_URL) updater.setFeedURL({ provider: 'generic', url: process.env.FL_UPDATES_URL });
      updater.checkForUpdates().catch(e => log(`updater: ${e.message}`));
    } catch (e) { log(`updater: unavailable: ${e.message}`); }
  }
  process.on('uncaughtException', e => log(`uncaught: ${e.stack || e}`));
  process.on('unhandledRejection', e => log(`unhandled rejection: ${e?.stack || e}`));

  const store = new Store(dir, log);
  const cache = new Cache(path.join(dir, 'cache'), log);
  const desktop = () => store.getDesktop();

  // ───────── overlay + lifecycle ─────────
  const nativeOrderFile = path.join(dir, 'overlay-order.json');
  const writeNativeOrder = state => {
    try {
      const tmp = `${nativeOrderFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state));
      fs.renameSync(tmp, nativeOrderFile);
    } catch (e) { log(`overlay: could not update native Z-order state: ${e.message}`); }
  };
  writeNativeOrder({ hwnd: '', mode: 'normal', enabled: false });
  const overlay = new OverlayWindow({ store, log, desktop, onNativeOrder: writeNativeOrder });
  let regionProc = null;
  if (process.platform === 'win32') {
    try {
      regionProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(app.getAppPath().replace('app.asar', 'app.asar.unpacked'), 'src/helper/region-watch.ps1'), nativeOrderFile], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let line = ''; regionProc.stdout.setEncoding('utf8');
      regionProc.stdout.on('data', chunk => {
        line += chunk; const rows = line.split(/\r?\n/); line = rows.pop();
        for (const row of rows) {
          if (!row.trim()) continue;
          try {
            const info = JSON.parse(row);
            overlay.updateForeground(info.ignore ? null : info.bounds, !!info.fullscreen);
          } catch (e) { log(`region watcher: invalid sample: ${e.message}`); }
        }
      });
      regionProc.stderr.setEncoding('utf8');
      regionProc.stderr.on('data', chunk => log(`region watcher stderr: ${String(chunk).trim().slice(0, 1000)}`));
      regionProc.on('error', e => log(`region watcher unavailable: ${e.message}`));
      regionProc.on('exit', code => log(`region watcher exited (${code})`));
    } catch (e) { log(`region watcher unavailable: ${e.message}`); }
  }
  let tray, vizGuard = null;
  const lifecycle = new Lifecycle(desktop, {
    show: () => overlay.show(),
    teardown: () => overlay.teardown(),
    setPaused: p => store.set({ showWhilePaused: !!p, pausedOpacity: p?.opacity ?? 1 }),
    onState: s => { log(`lifecycle: ${s}`); tray?.refresh(); if (s === 'playing') vizGuard?.onPlaying(); }
  });
  vizGuard = createVisualizerGuard({ store, log, isPlaying: () => lifecycle.playing, getWindow: getSettingsWindow, openHidden: () => openSettings(store, log, { show: false }) });
  powerMonitor.on('resume', () => vizGuard.onResume());
  overlay.onRestart = () => { if (lifecycle.state === 'playing' || lifecycle.state === 'paused') overlay.show(); };
  lifecycle.setEnabled(store.get('enabled') !== false);

  // ───────── current track ─────────
  let curKey = '', loadToken = 0, lastList = [], trackInfo = {}, lastPick = null;
  const covers = new Map();                           // key -> Buffer (SMTC artwork or verified catalog fallback)
  const coverFallbackTried = new Set();
  // Some SMTC providers expose a Thumbnail object whose stream is genuinely empty.
  // Give SMTC time to populate first, then use a strict catalog match on title + artist + ALBUM: the same song is
  // on several releases with different covers, so the album decides which one is meant.
  async function fallbackCover(key, sessionInfo) {
    if (covers.has(key) || coverFallbackTried.has(key)) return;
    coverFallbackTried.add(key);
    try {
      const search = async params => {
        const response = await fetch(`https://itunes.apple.com/search?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(6500) });
        if (!response.ok) throw new Error(`catalog returned HTTP ${response.status}`);
        return (await response.json()).results || [];
      };
      const want = { title: sessionInfo.title, artist: sessionInfo.artist, album: sessionInfo.album };
      let match = null;
      if (normCoverText(want.album)) match = pickCatalogCover({ ...want, results: await search({ term: `${want.album} ${want.artist}`, entity: 'album', limit: '15' }) });
      if (!match) match = pickCatalogCover({ ...want, results: await search({ term: `${want.title} ${want.artist}`, entity: 'song', limit: '25' }) });
      if (!match?.artworkUrl100 || covers.has(key)) {
        if (!match) log(`cover: no catalog release matches "${key}" on album "${want.album || '?'}"; showing no cover instead of a wrong one`);
        return;
      }
      const imageUrl = match.artworkUrl100.replace(/\d+x\d+bb\./, '600x600bb.');
      const imageResponse = await fetch(imageUrl, { signal: AbortSignal.timeout(6500) });
      if (!imageResponse.ok) throw new Error(`artwork returned HTTP ${imageResponse.status}`);
      const bytes = Buffer.from(await imageResponse.arrayBuffer());
      if (!bytes.length || bytes.length > 20 * 1024 * 1024 || covers.has(key)) return;
      covers.set(key, bytes);
      log(`cover: catalog fallback received ${bytes.length} bytes for "${key}" from release "${match.collectionName || '?'}"`);
      lateCover(key);
    } catch (e) { log(`cover: catalog fallback unavailable for "${key}": ${e.message}`); }
  }

  // The helper normally sends the thumbnail with the first sample of a track, i.e. before the lyric lookup finishes.
  // If it arrives later, lateCover() adds it. Never wait for it: a song without artwork must not delay its lyrics.
  function makeArt(key) {
    const buf = covers.get(key);
    if (!buf) return {};
    try { return processCover(buf, nativeImage); } catch (e) { log(`cover: ${e.message}`); return {}; }
  }

  async function loadTrack(key, s, skip) {
    const token = ++loadToken;
    trackInfo = { key, status: 'loading' };
    if (skip) {                                       // ads / podcasts: no lyrics, overlay stays hidden (track.key never matches clock.key)
      trackInfo.status = `skipped: ${skip}`; log(`track: skipped "${key}" (${skip})`);
      return store.set({ track: { key: '', lines: [] } });
    }
    const cached = cache.get(key);
    if (cached) {
      const hydrated = { ...cached, ...makeArt(key) }; // enrich older cache entries with the extracted cover palette
      cache.set(key, hydrated);
      log(`track: cache hit "${key}" (${cached.lines?.length || 0} lines)`);
      trackInfo = { key, status: 'cached', source: cached.source, why: cached.why, wordSync: cached.wordSync, lines: cached.lines?.length || 0 };
      return store.set({ track: hydrated });
    }
    store.set({ track: { key, loading: true, lines: [] } });
    const m = { title: s.title, artist: s.artist || '', duration: s.dur > 0 ? s.dur : 0 };
    const t0 = Date.now();
    const found = await lyrics(m).catch(e => { log(`lyrics: ${e.message}`); return { lines: [] }; });
    if (token !== loadToken) return;                  // song changed while we were fetching
    const art = makeArt(key);
    let track = { key, ...found, ...art };
    store.set({ track }); cache.set(key, track);
    trackInfo = { key, status: found.lines.length ? 'ready' : 'no lyrics', source: found.source, why: found.why, lines: found.lines.length };
    log(`track: "${key}" -> ${found.lines.length ? found.source : 'no lyrics'} in ${Date.now() - t0}ms`, found.why || '');
    if (!found.lines.length) return;
    const words = await findWordTimed(m, found.lines, found.wordId).catch(() => null);
    if (token === loadToken && words) {
      track = { key, ...art, lines: words, source: 'NetEase (word-timed)', why: found.why, wordSync: words.info };
      store.set({ track }); cache.set(key, track);
      trackInfo.source = track.source; trackInfo.word = true; trackInfo.wordSync = words.info;
      log(`track: word timing found for "${key}"`, words.info || '');
    }
  }

  // Cover arrived after the lyrics were already shown.
  function lateCover(key) {
    const t = store.get('track');
    if (!t || t.key !== key || (t.image && t.palette?.length) || !covers.has(key)) return;
    try {
      const art = processCover(covers.get(key), nativeImage);
      if (art.image) {
        const next = { ...t, ...art };
        store.set({ track: next }); cache.set(key, next);
        log(`cover: processed late artwork for "${key}" (${art.palette?.length || 0} palette colors)`);
      }
    } catch (e) { log(`cover: late processing failed for "${key}": ${e.message}`); }
  }

  function onSessions(list, sampleAt) {
    lastList = list;
    const pick = choose(list, desktop()); lastPick = pick;
    if (!pick) {
      const c = store.get('clock'); if (c?.playing) store.set({ clock: { ...c, playing: false, seen: Date.now() } });
      return lifecycle.update({ present: false, playing: false });
    }
    const norm = normalizeTrack(pick.session), s = { ...pick.session, title: norm.title, artist: norm.artist }, key = `${s.title}|${s.artist}`;
    if (s.cover) {
      const bytes = Buffer.from(s.cover, 'base64');
      covers.set(key, bytes);
      log(`cover: received ${bytes.length} bytes for "${key}"`);
      if (covers.size > 8) covers.delete(covers.keys().next().value);
    }
    if (key !== curKey) {
      curKey = key; loadTrack(key, s, pick.skip);
      if (!s.cover && !pick.skip) setTimeout(() => { if (curKey === key && !covers.has(key)) fallbackCover(key, s); }, 2200);
    } else if (s.cover) lateCover(key);
    // Same clock record the extension produced; the overlay's phase-locked clock extrapolates between samples.
    // The helper stamps the position when it sampled the Windows media session. Preserve that
    // timestamp instead of stamping on IPC receipt; this removes pipe/JSON scheduling latency
    // from the phase-locked lyric clock (the browser extension does the same with media-session `at`).
    const receivedAt = Date.now();
    const sampledAt = Number.isFinite(Number(sampleAt)) && Number(sampleAt) > 0 ? Number(sampleAt) : receivedAt;
    store.set({ clock: { key, pos: s.pos, at: sampledAt, rate: s.rate || 1, off: 0, votes: 0, playing: pick.playing, seen: receivedAt, duration: s.dur > 0 ? s.dur : undefined } });
    lifecycle.update({ present: true, playing: pick.playing });
  }

  // The overlay hides itself if the clock is >4 s stale; keep it fresh while the helper is alive (paused sessions only report every 5 s).
  setInterval(() => {
    const c = store.get('clock');
    if (c && overlay.exists() && media.alive()) store.set({ clock: { ...c, seen: Date.now() } });
  }, 1000);

  // ───────── media ─────────
  const helperDir = path.join(app.getAppPath().replace('app.asar', 'app.asar.unpacked'), 'src/helper');
  const media = new Media(log, helperDir);
  media.on('state', onSessions);
  media.on('failed', () => log('media: helper unavailable'));
  if (process.platform === 'win32') media.start(); else log('media: not Windows, no media session available');
  powerMonitor.on('resume', () => { log('power: resume'); setTimeout(() => media.refresh(), 1500); });

  // ───────── settings side effects ─────────
  async function ensureFont() {
    const font = store.get('font') || 'Poppins', cur = store.get('fontData');
    if (SYSTEM_FONTS.includes(font)) { if (cur) store.set({ fontData: null }); return; }
    if (cur?.family === font && cur.faces?.length) return;
    if (cur) store.set({ fontData: null });
    try { const fd = await loadFont(font); if (fd) { store.set({ fontData: fd }); log(`font: loaded ${font} (${fd.faces.length} faces)`); } } catch (e) { log(`font: ${font} failed: ${e.message}`); }
  }
  let hotkeyFailures = [];
  const toggle = () => store.set({ enabled: store.get('enabled') === false });
  const nudge = step => {
    const c = store.get('clock'); if (!c?.key) return;
    const o = { ...(store.get('songOffsets') || {}) };
    o[c.key] = Math.round(((o[c.key] || 0) + step) * 10) / 10; store.set({ songOffsets: o });
  };
  const registerKeys = () => { hotkeyFailures = hotkeys.register(desktop().hotkeys, {
    toggle, earlier: () => nudge(0.3), later: () => nudge(-0.3),
    style: () => store.set({ style: STYLES[(STYLES.indexOf(store.get('style')) + 1) % STYLES.length] })
  }, log); };
  const applyAutostart = () => { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!desktop().autostart, args: ['--hidden'] }); };

  store.onChange(c => {
    if (c.enabled) { lifecycle.setEnabled(c.enabled.newValue !== false); }
    if (c.font) ensureFont();
    if (c.enabled || c.track || c.style) tray?.refresh();
    if (c.__desktop) {
      const p = c.__desktop;
      lifecycle.reconfigure(); tray?.refresh();
      if ('autostart' in p) applyAutostart();
      if (p.hotkeys) registerKeys();
      if ('alwaysOnTopLevel' in p) overlay.setPriority(p.alwaysOnTopLevel);
      if ('dynamicOverlay' in p) overlay.setDynamicEnabled(p.dynamicOverlay !== false);
      if ('allowApps' in p || 'blockApps' in p || 'preferApps' in p) onSessions(lastList);
    }
  });

  // ───────── tray + windows ─────────
  tray = createTray({ store, lifecycle, openSettings: () => openSettings(store, log), openLogs: () => shell.openPath(log.dir), quit: () => app.quit(), toggle });
  app.on('second-instance', () => openSettings(store, log));
  app.on('before-quit', () => { media.stop(); try { regionProc?.kill(); } catch {} store.flush(); globalShortcut.unregisterAll(); });
  registerKeys(); applyAutostart(); ensureFont();

  // ───────── IPC (settings window + chrome.storage shim) ─────────
  // IPC uses structured cloning; keep the bridge payloads plain JSON data even if a renderer
  // accidentally hands the store a browser-only object.
  const ipcSafe = value => JSON.parse(JSON.stringify(value ?? null));
  ipcMain.handle('state:all', () => ipcSafe(store.all()));
  ipcMain.handle('state:set', (_e, obj) => { store.set(ipcSafe(obj || {})); return true; });
  ipcMain.handle('desktop:get', () => ipcSafe({ ...desktop(), hotkeyFailures, displays: screen.getAllDisplays().map((d, i) => ({ id: String(d.id), label: `${i + 1}: ${d.label || `Display ${i + 1}`} (${d.bounds.width}×${d.bounds.height})`, primary: d.id === screen.getPrimaryDisplay().id })) }));
  ipcMain.handle('desktop:set', (_e, patch) => { store.setDesktop(ipcSafe(patch || {})); return true; });
  ipcMain.handle('desktop:status', () => ipcSafe({
    version: app.getVersion(), platform: process.platform, lifecycle: lifecycle.state,
    media: { ...media.status, alive: media.alive() }, visualizer: visualizerStatus, visualizerAuto: { ...visualizerAuto, saved: !!store.get('visualizer') },
    session: lastPick ? { app: lastPick.session.app, status: lastPick.session.status, title: lastPick.session.title, artist: lastPick.session.artist, skip: lastPick.skip } : null,
    players: lastList.map(s => `${s.app} (${s.status})`),
    track: trackInfo, overlay: overlay.info(), hotkeyFailures, logFile: log.file
  }));
  // The overlay applies per-song offsets with songOffsets[clock.key], so the Sync tab must use that same key.
  // A fresh clock (kept alive every second while the helper runs, even when paused) is the best proof of an active song;
  // the session picker is only a fallback, so a transient "no session" sample can never leave the tab waiting forever.
  let syncDiagAt = 0;
  const activeSongKey = () => {
    const clock = store.get('clock');
    const clockFresh = !!clock?.key && Date.now() - (clock.seen || 0) < 15000;
    const sessionKey = lastPick && !lastPick.skip
      ? (() => { const n = normalizeTrack(lastPick.session); return `${n.title}|${n.artist}`; })()
      : '';
    const key = resolveActiveSongKey({
      hasActiveSession: clockFresh || (!!lastPick && !lastPick.skip),
      currentKey: clockFresh && clock.key ? clock.key : (curKey || sessionKey),
      clockKey: clock?.key,
      trackInfoKey: trackInfo?.key,
      trackKey: store.get('track')?.key
    });
    if (!key && Date.now() - syncDiagAt > 10000) {
      syncDiagAt = Date.now();
      log(`sync: no active song (pick=${lastPick ? (lastPick.skip ? 'skipped:' + lastPick.skip : 'ok') : 'none'}, curKey="${curKey}", clock=${clock ? `"${clock.key}" ${Date.now() - (clock.seen || 0)}ms old` : 'none'}, players=${lastList.length})`);
    }
    return key;
  };

  ipcMain.handle('desktop:action', (_e, name, arg) => {
    if (name === 'visualizerData') { overlay.sendVisualizerFrame(arg); return true; }
    if (name === 'getSongOffset') {
      // Prefer the authoritative playback clock; fall back to the active track
      // metadata so the Sync page can still render while the first clock sample arrives.
      const key = activeSongKey();
      const offsets = store.get('songOffsets') || {};
      return { ok: true, key, offset: key ? Math.round((Number(offsets[key]) || 0) * 10) / 10 : 0 };
    }
    if (name === 'adjustSongOffset') {
      const step = Number(arg);
      if (!Number.isFinite(step) || ![-0.3, 0.3].includes(step)) return { ok: false, error: 'Invalid sync adjustment.' };
      const key = activeSongKey();
      if (!key) return { ok: false, error: 'No active song is available yet. Wait for the player track to be detected.' };
      const offsets = { ...(store.get('songOffsets') || {}) };
      offsets[key] = Math.round(((Number(offsets[key]) || 0) + step) * 10) / 10;
      store.set({ songOffsets: offsets });
      log(`sync: per-song offset "${key}" ${step > 0 ? '+' : ''}${step.toFixed(1)}s => ${offsets[key].toFixed(1)}s`);
      return { ok: true, key, offset: offsets[key] };
    }
    if (name === 'overlayRegions') { overlay.updateRegions(arg); return true; }
    if (name === 'toggleProtectedEdit') return overlay.setProtectedEdit(!overlay.protectedEditMode);
    if (name === 'setProtectedEdit') return overlay.setProtectedEdit(!!arg);
    if (name === 'saveProtectedAreas') { const areas = Array.isArray(arg) ? arg.slice(0, 24).map(r => ({ x: Math.max(0, Math.min(1, Number(r.x) || 0)), y: Math.max(0, Math.min(1, Number(r.y) || 0)), width: Math.max(0, Math.min(1, Number(r.width) || 0)), height: Math.max(0, Math.min(1, Number(r.height) || 0)) })).filter(r => r.width > 0.005 && r.height > 0.005) : []; store.set({ protectedAreas: areas }); return true; }
    if (name === 'visualizerStatus') { visualizerStatus = { state: String(arg?.state || 'unknown'), message: String(arg?.message || '').slice(0, 240) }; log(`visualizer: ${visualizerStatus.state} ${visualizerStatus.message}`); return true; }
    if (name === 'openLog') return shell.openPath(log.dir);
    if (name === 'clearCache') { cache.clear(); covers.clear(); curKey = ''; return true; }
    if (name === 'resetOverlay') { overlay.resetWatchdog(); if (lifecycle.state !== 'idle') overlay.show(); return true; }
    if (name === 'checkUpdates') { if (!updater) return { ok: false, error: 'Auto-update is available in packaged builds with FL_UPDATES_URL configured.' }; return updater.checkForUpdates().then(() => ({ ok: true })).catch(e => ({ ok: false, error: e.message })); }
    if (name === 'toggleEditMode') return overlay.setEditMode(!overlay.editMode);
    if (name === 'setEditMode') return overlay.setEditMode(!!arg);
    if (name === 'import') {                          // one-time import of the extension's chrome.storage.local dump
      try {
        const data = JSON.parse(arg), keep = {};
        for (const k of Object.keys(DEFAULT_SETTINGS)) if (k !== 'enabled' && k in data) keep[k] = data[k];
        if (!Object.keys(keep).length) return { ok: false, error: 'No Floating Lyrics settings found in that JSON.' };
        store.set(keep); store.setDesktop({ importedExtension: true });
        log(`import: ${Object.keys(keep).length} settings`);
        return { ok: true, count: Object.keys(keep).length };
      } catch (e) { return { ok: false, error: `Not valid JSON: ${e.message}` }; }
    }
    if (name === 'quit') return app.quit();
    return false;
  });

  // Open the settings window only after every IPC handler above exists.
  if (!startedHidden) openSettings(store, log);
  else if (store.get('visualizer')) openSettings(store, log, { show: false });   // hosts the audio capture, so it must exist even when the app starts in the tray
});
