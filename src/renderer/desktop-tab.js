// Desktop-only settings tab + the status panel. Everything else in the window is the extension's popup.js, unchanged.
(async () => {
  const desktop = window.fl?.desktop || window.desktop;
  const $ = id => document.getElementById(id), msg = $('msg');
  const say = t => { msg.textContent = t; if (t) setTimeout(() => { if (msg.textContent === t) msg.textContent = ''; }, 6000); };
  let cfg;
  try { cfg = await desktop.get(); } catch (e) { $('status').textContent = `Cannot reach the app core (IPC): ${e.message}\nOpen the log folder from the tray and look at watcher.log.`; return; }

  // [element id, settings key, kind]
  const fields = [['d-pauseMode', 'pauseMode', 'text'], ['d-pauseFadeSec', 'pauseFadeSec', 'num'], ['d-pauseDim', 'pauseDim', 'num'],
    ['d-idleTimeoutSec', 'idleTimeoutSec', 'num'], ['d-teardown', 'teardown', 'text'], ['d-allowApps', 'allowApps', 'text'], ['d-preferApps', 'preferApps', 'text'],
    ['d-blockApps', 'blockApps', 'text'], ['d-dynamicOverlay', 'dynamicOverlay', 'bool'], ['d-display', 'display', 'text'], ['d-alwaysOnTopLevel', 'alwaysOnTopLevel', 'text'], ['d-fullscreenAutoHide', 'fullscreenAutoHide', 'bool'], ['d-autostart', 'autostart', 'bool']];
  for (const [id, key, kind] of fields) {
    const el = $(id);
    if (kind === 'bool') el.checked = !!cfg[key]; else el.value = cfg[key];
    el.addEventListener(kind === 'bool' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
      const v = kind === 'bool' ? el.checked : kind === 'num' ? Number(el.value) : el.value;
      if (key === 'pauseFadeSec') $('d-pauseFadeSec-v').textContent = v;
      desktop.set({ [key]: v });
    });
  }
  $('d-pauseFadeSec-v').textContent = cfg.pauseFadeSec;

  for (const k of ['toggle', 'earlier', 'later', 'style']) {
    const el = $(`d-hk-${k}`); el.value = cfg.hotkeys[k] || '';
    el.addEventListener('change', async () => {
      await desktop.set({ hotkeys: { [k]: el.value.trim() } });
      const fail = (await desktop.get()).hotkeyFailures;
      say(fail?.length ? `Could not register: ${fail.join(', ')} (already used by another app, or invalid)` : 'Hotkey saved.');
    });
  }
  if (cfg.hotkeyFailures?.length) say(`Could not register: ${cfg.hotkeyFailures.join(', ')}`);

  const monitor = $('d-monitor');
  for (const d of (cfg.displays || [])) { const o = document.createElement('option'); o.value = `display:${d.id}`; o.textContent = d.label + (d.primary ? ' — primary' : ''); monitor.append(o); }
  monitor.value = (cfg.display || '').startsWith('display:') ? cfg.display : '';
  monitor.addEventListener('change', () => { if (monitor.value) { $('d-display').value = 'primary'; desktop.set({ display: monitor.value }); } });
  $('d-display').addEventListener('change', () => { monitor.value = ''; });
  $('d-editmode').onclick = async () => { const on = await desktop.action('toggleEditMode'); say(`Edit / drag mode ${on ? 'enabled' : 'disabled'}.`); };
  $('d-protected-edit').onclick = async () => { const on = await desktop.action('toggleProtectedEdit'); say(on ? 'Protected-area editor enabled. Drag rectangles over wallpaper areas, then click Done.' : 'Protected-area editor disabled.'); };
  $('d-protected-clear').onclick = async () => { await desktop.action('saveProtectedAreas', []); say('Protected wallpaper areas cleared.'); };
  $('d-updates').onclick = async () => { const r = await desktop.action('checkUpdates'); say(r?.error || 'Update check started.'); };
  $('d-openlog').onclick = () => desktop.action('openLog');
  $('d-clear').onclick = async () => { await desktop.action('clearCache'); say('Lyrics cache cleared.'); };
  $('d-restart').onclick = async () => { await desktop.action('resetOverlay'); say('Overlay restarted.'); };
  $('d-import').onclick = () => $('d-file').click();
  $('d-file').onchange = async () => {
    const f = $('d-file').files[0]; if (!f) return;
    const r = await desktop.action('import', await f.text());
    say(r.ok ? `Imported ${r.count} settings. Reopen this window to see them.` : r.error);
    $('d-file').value = '';
  };

  // ── status panel: what the watcher sees, which lyric source matched and why ──
  const lifeText = { idle: 'idle', playing: 'playing', paused: 'paused', closing: 'closing' };
  async function status() {
    let s; try { s = await desktop.status(); } catch (e) { $('status').textContent = `Status unavailable: ${e.message}`; return; }
    const lines = [];
    if (s.platform !== 'win32') lines.push('Not running on Windows: no media session available.');
    else if (!s.media.running && !s.media.alive) lines.push(`Media helper not running${s.media.lastError ? ': ' + s.media.lastError : ''}`);
    if (s.session) lines.push(`Player: ${s.session.app} (${s.session.status}) - ${s.session.title} / ${s.session.artist}${s.session.skip ? ` [skipped: ${s.session.skip}]` : ''}`);
    else lines.push(s.players.length ? `No allowed player. Seen: ${s.players.join(', ')}` : 'No media player detected.');
    const t = s.track || {};
    if (t.status === 'ready' || t.status === 'cached') {
      const w = t.why ? ` | tier ${t.why.tier}, "${t.why.matched}", ${t.why.gap}s off in length${t.why.sameArtist ? '' : ', artist differs'}` : '';
      lines.push(`Lyrics: ${t.source}${t.word ? ' (word-timed)' : ''}, ${t.lines} lines${t.status === 'cached' ? ' [cache]' : ''}${w}`);
      if (t.wordSync) lines.push(`Word timing: ${t.wordSync.native ? `kept NetEase's own times (the LRC differed by ${t.wordSync.refOffset}s)` : t.wordSync.shift ? `shifted ${t.wordSync.shift}s to match the LRC` : 'matches the LRC'}`);
    } else if (t.status) lines.push(`Lyrics: ${t.status}${t.why ? ` (${t.why.candidates} candidates, none fit)` : ''}`);
    lines.push(`Visualizer: ${s.visualizer?.state || 'off'}${s.visualizer?.message ? ' — ' + s.visualizer.message : ''}`);
    if (s.visualizerAuto) lines.push(s.visualizerAuto.saved ? `Visualizer auto-start: saved ON · ${s.visualizerAuto.last}${s.visualizerAuto.attempts ? ` (${s.visualizerAuto.attempts} attempt${s.visualizerAuto.attempts > 1 ? 's' : ''})` : ''}` : 'Visualizer auto-start: saved OFF');
    lines.push(`Dynamic regions: ${s.overlay.dynamicEnabled ? 'on' : 'off'} · cover ${s.overlay.occlusion?.cover ? 'hidden' : 'visible'} · lyrics ${s.overlay.occlusion?.lyrics ? 'hidden' : 'visible'} · visualizer ${s.overlay.occlusion?.visualizer ? 'hidden' : 'visible'}`);
    lines.push(`Overlay: ${s.overlay.visible ? 'visible' : s.overlay.exists ? 'hidden' : 'not running'}${s.overlay.gaveUp ? ' (stopped after repeated crashes)' : ''}  |  state: ${lifeText[s.lifecycle] || s.lifecycle}`);
    $('status').textContent = lines.join('\n');
  }
  status(); setInterval(status, 1000);
})();
