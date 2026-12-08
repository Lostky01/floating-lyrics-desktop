// Gives the overlay and settings pages a `chrome.storage.local` look-alike, so overlay.js and popup.js
// (copied from the extension) keep working with only tiny patches. State lives in the watcher (main process).
const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();
const jsonSafe = value => value === undefined ? null : JSON.parse(JSON.stringify(value));
const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args.map(jsonSafe));
ipcRenderer.on('state:changed', (_e, changes) => { for (const fn of listeners) { try { fn(changes); } catch (e) { console.error(e); } } });

// Click-through overlay can't see the mouse, so the watcher polls the cursor and we replay it as mousemove.
ipcRenderer.on('overlay:mouse', (_e, p) => window.dispatchEvent(new MouseEvent('mousemove', { clientX: p.x, clientY: p.y })));
ipcRenderer.on('overlay:edit-mode', (_e, enabled) => window.dispatchEvent(new CustomEvent('fl-edit-mode', { detail: !!enabled }))); 
ipcRenderer.on('visualizer:frame', (_e, data) => window.dispatchEvent(new CustomEvent('fl-visualizer-frame', { detail: data && typeof data === 'object' ? data : [] })));
ipcRenderer.on('overlay:occlusion', (_e, data) => window.dispatchEvent(new CustomEvent('fl-overlay-occlusion', { detail: data || {} })));
ipcRenderer.on('overlay:report-regions', () => window.dispatchEvent(new Event('fl-overlay-report-regions')));
ipcRenderer.on('overlay:protected-edit', (_e, enabled) => window.dispatchEvent(new CustomEvent('fl-protected-edit', { detail: !!enabled })));  

// chrome.storage.local.get semantics: null = everything, string/array = those keys, object = keys with defaults.
async function get(q) {
  const all = await invoke('state:all');
  if (q == null) return all;
  if (typeof q === 'string') q = [q];
  if (Array.isArray(q)) return Object.fromEntries(q.filter(k => k in all).map(k => [k, all[k]]));
  return Object.fromEntries(Object.entries(q).map(([k, d]) => [k, k in all ? all[k] : d]));
}

const storage = {
  local: { get, set: obj => invoke('state:set', obj) },
  onChanged: { addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn) }
};
const desktop = {
  get: () => invoke('desktop:get'),
  set: patch => invoke('desktop:set', patch),
  status: () => invoke('desktop:status'),
  action: (name, arg) => invoke('desktop:action', name, arg)
};

// The pages use `chrome.storage` and `desktop`. They are also exposed under one private name (`fl`) so the pages can
// read the bridge from there and never depend on a global called `chrome` being free in Electron's main world.
const expose = (key, value) => { try { contextBridge.exposeInMainWorld(key, value); } catch (e) { console.error(`preload: cannot expose ${key}: ${e.message}`); } };
expose('fl', { chrome: { runtime: { id: 'floating-lyrics-desktop' }, storage }, desktop });
