/** Install prompt capture + offline caching of every game file. */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
export const onInstallChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const OFFLINE_CACHE = 'ir-offline-v1';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as PromptEvent; listeners.forEach(f => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach(f => f()); });
  if ('serviceWorker' in navigator) { const reg = () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); }; if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg); }
}

export const canPrompt = () => !!deferred;
export async function promptInstall() {
  if (!deferred) return false;
  await deferred.prompt(); const { outcome } = await deferred.userChoice; deferred = null; listeners.forEach(f => f());
  return outcome === 'accepted';
}
export function isInstalled() {
  return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function platformHint() {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'On iPhone/iPad: tap Share, then “Add to Home Screen”.';
  if (/android/.test(ua)) return 'On Android: open the browser menu (⋮) and tap “Install app” or “Add to Home screen”.';
  return 'On desktop: click the install icon at the right of the address bar, or the browser menu → “Install Iron Reckoning”.';
}

export interface OfflineFile { url: string; size: number }
export async function offlineStatus() {
  if (!('caches' in window)) return { supported: false, done: 0, total: 0, bytes: 0 };
  const m: { files: OfflineFile[] } = await (await fetch('/offline-manifest.json')).json();
  const c = await caches.open(OFFLINE_CACHE); let done = 0;
  for (const f of m.files) if (await c.match(f.url)) done++;
  return { supported: true, done, total: m.files.length, bytes: m.files.reduce((a, f) => a + f.size, 0) };
}
/** Downloads every asset plus the app shell into the offline cache, reporting byte progress. */
export async function downloadOffline(onProgress: (loaded: number, total: number) => void) {
  const m: { files: OfflineFile[] } = await (await fetch('/offline-manifest.json')).json();
  const c = await caches.open(OFFLINE_CACHE);
  await c.add('/offline-manifest.json');
  await c.add('/').catch(() => {});
  // App code and styles the page already loaded.
  const shell = performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(location.origin) && /\.(js|css|woff2?)(\?|$)/.test(u));
  await Promise.all(shell.map(u => c.add(u).catch(() => {})));
  const total = m.files.reduce((a, f) => a + f.size, 0); let loaded = 0;
  const queue = [...m.files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      if (!(await c.match(f.url))) { const r = await fetch(f.url); if (!r.ok) throw new Error(`Couldn't download ${f.url}`); await c.put(f.url, r); }
      loaded += f.size; onProgress(loaded, total);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  if (navigator.storage?.persist) await navigator.storage.persist().catch(() => false);
}
export const clearOffline = () => caches.delete(OFFLINE_CACHE);

/** 'local' plays from the saved offline copy, 'web' streams files from the server. */
export async function setSource(mode: 'local' | 'web') {
  if (!('caches' in window)) return;
  await (await caches.open(OFFLINE_CACHE)).put('/__ir-source', new Response(mode));
  localStorage.setItem('ir-source', mode);
}
export const lastSource = () => (localStorage.getItem('ir-source') as 'local' | 'web' | null) ?? 'local';
export async function offlineReady() { try { const s = await offlineStatus(); return s.supported && s.total > 0 && s.done === s.total; } catch { return false; } }

const BAKE = 'as-bake-offline';
export const bakeEnabled = () => localStorage.getItem(BAKE) === '1';
export const setBake = (on: boolean) => localStorage.setItem(BAKE, on ? '1' : '0');
/** Overwrite a saved game file in the offline copy (e.g. a custom pistol sound becomes the standard one). */
export async function bakeFile(url: string, data: ArrayBuffer, type: string) {
  if (!('caches' in window) || !(await caches.has(OFFLINE_CACHE))) return false;
  await (await caches.open(OFFLINE_CACHE)).put(url, new Response(data, { headers: { 'content-type': type || 'audio/mpeg' } }));
  return true;
}
/** Put the original file back into the offline copy. */
export async function unbakeFile(url: string) {
  if (!('caches' in window) || !(await caches.has(OFFLINE_CACHE))) return;
  const r = await fetch(url, { cache: 'reload', headers: { 'x-ir-bypass': '1' } }); if (r.ok) await (await caches.open(OFFLINE_CACHE)).put(url, r);
}
