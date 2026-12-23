import { bakeEnabled, bakeFile, unbakeFile } from './install';
import type { Sfx } from './weapons';

export type Category = 'master' | 'music' | 'weapons' | 'impacts' | 'voice' | 'interface';
export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'master', label: 'Master' }, { id: 'music', label: 'Music' }, { id: 'weapons', label: 'Weapons' },
  { id: 'impacts', label: 'Explosions & impacts' }, { id: 'voice', label: 'Deaths & pain' }, { id: 'interface', label: 'Pickups & UI' },
];
const DEFAULT_VOL: Record<Category, number> = { master: 0.9, music: 0.45, weapons: 0.7, impacts: 0.85, voice: 0.7, interface: 0.8 };
const SFX = {
  pistol: ['pistol.wav', 'weapons'], shot: ['shot1.wav', 'weapons'], shotgun: ['shotgun.wav', 'weapons'], lazer: ['lazer.wav', 'weapons'], blaster: ['blaster.mp3', 'weapons'], sword: ['sword.mp3', 'weapons'],
  explosion: ['explosion.mp3', 'impacts'], explode: ['explode1.wav', 'impacts'], hit: ['boss_hit.wav', 'impacts'], bigBoom: ['sentry_explode.wav', 'impacts'],
  death: ['alien_death1.wav', 'voice'], roar: ['growl10.mp3', 'voice'], playerDeath: ['player_death.wav', 'voice'], pickup: ['pickup.wav', 'interface'],
} as const;
export type SfxName = keyof typeof SFX;
export const SFX_LABELS: Record<SfxName, string> = {
  pistol: 'Pistol shot', shot: 'Rifle shot', shotgun: 'Shotgun blast', lazer: 'Laser', blaster: 'Energy blaster', sword: 'Blade swing',
  explosion: 'Explosion', explode: 'Small explosion', hit: 'Bullet impact', bigBoom: 'Heavy detonation',
  death: 'Enemy death', roar: 'Roar / taunt', playerDeath: 'Your death', pickup: 'Pickup',
};
export const SFX_GROUPS: { id: Category; label: string; items: SfxName[] }[] = (['weapons', 'impacts', 'voice', 'interface'] as Category[]).map(c => ({
  id: c, label: CATEGORIES.find(x => x.id === c)!.label, items: (Object.keys(SFX) as SfxName[]).filter(k => SFX[k][1] === c),
}));

// Replacement sounds live in IndexedDB so they survive reloads and work offline.
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((res, rej) => {
    const o = indexedDB.open('ir-sounds', 1); o.onupgradeneeded = () => o.result.createObjectStore('sfx');
    o.onsuccess = () => { const r = fn(o.result.transaction('sfx', mode).objectStore('sfx')); r.onsuccess = () => res(r.result as T); r.onerror = () => rej(r.error); };
    o.onerror = () => rej(o.error);
  });
}
type Custom = { name: string; data: ArrayBuffer };

/** Music by Carl Gardiner. */
export const TRACKS = [
  { file: 'track1', title: 'Hellbound March' },
  { file: 'track2', title: "Iron Tyrant's Roar" },
  { file: 'track3', title: 'Iron Hellbound' },
  { file: 'track4', title: 'Concrete Quake' },
  { file: 'track5', title: 'Infernal Ascent' },
  { file: 'track6', title: 'Pocket Full of Matches' },
  { file: 'track7', title: 'Hellbound Crown' },
  { file: 'track8', title: 'Hellstrike Gate' },
  { file: 'track9', title: 'Ashes of the Gate' },
];
const DEFAULT_MENU = 'track1';

function loadVolumes(): Record<Category, number> {
  try { return { ...DEFAULT_VOL, ...JSON.parse(localStorage.getItem('as-volumes') ?? '{}') }; } catch { return { ...DEFAULT_VOL }; }
}

export class AudioManager {
  ctx: AudioContext | null = null; master!: GainNode; buses = new Map<Category, GainNode>(); buffers = new Map<SfxName, AudioBuffer>();
  last = new Map<string, number>(); voices = 0; volumes = loadVolumes(); el: HTMLAudioElement | null = null; mode: 'menu' | 'battle' | null = null;
  queue: string[] = []; nowPlaying = ''; nowFile = ''; onTrack?: (t: string) => void; private loading: Promise<void> | null = null;
  muted = new Set<SfxName>(JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem('as-muted')) || '[]') as SfxName[]);
  custom = new Map<SfxName, string>(); menuTrack = (typeof localStorage !== 'undefined' && localStorage.getItem('as-menu-track')) || DEFAULT_MENU;

  init() { return (this.loading ??= this.setup()); }
  private async setup() {
    this.ctx = new AudioContext(); this.master = this.ctx.createGain();
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5;
    this.master.connect(comp).connect(this.ctx.destination);
    for (const c of ['weapons', 'impacts', 'voice', 'interface'] as Category[]) { const g = this.ctx.createGain(); g.connect(this.master); this.buses.set(c, g); }
    this.el = new Audio(); this.el.preload = 'auto'; this.el.addEventListener('ended', () => this.next());
    this.apply();
    await Promise.all((Object.entries(SFX) as [SfxName, readonly [string, Category]][]).map(async ([k, [f]]) => {
      try {
        const c = await idb<Custom | undefined>('readonly', st => st.get(k)).catch(() => undefined);
        if (c) { this.buffers.set(k, await this.ctx!.decodeAudioData(c.data.slice(0))); this.custom.set(k, c.name); return; }
      } catch { /* bad custom file: fall back to default */ }
      await this.loadDefault(k, f);
    }));
  }
  private async loadDefault(k: SfxName, f: string = SFX[k][0]) {
    try { const r = await fetch(`/assets/sfx/${f}`); this.buffers.set(k, await this.ctx!.decodeAudioData(await r.arrayBuffer())); } catch { /* missing sample stays silent */ }
  }
  setMuted(k: SfxName, m: boolean) { if (m) this.muted.add(k); else this.muted.delete(k); localStorage.setItem('as-muted', JSON.stringify([...this.muted])); }
  async replace(k: SfxName, file: File) {
    await this.init(); const data = await file.arrayBuffer();
    const buf = await this.ctx!.decodeAudioData(data.slice(0));
    await idb('readwrite', st => st.put({ name: file.name, data } satisfies Custom, k));
    this.buffers.set(k, buf); this.custom.set(k, file.name);
    if (bakeEnabled()) await bakeFile(`/assets/sfx/${SFX[k][0]}`, data, file.type).catch(() => false);
  }
  /** Writes every custom sound into the offline copy as the game's standard file. */
  async bakeAll() {
    let n = 0;
    for (const k of this.custom.keys()) { const c = await idb<Custom | undefined>('readonly', st => st.get(k)); if (c && await bakeFile(`/assets/sfx/${SFX[k][0]}`, c.data, '')) n++; }
    return n;
  }
  async restore(k: SfxName) { await this.init(); await idb('readwrite', st => st.delete(k)); this.custom.delete(k); await unbakeFile(`/assets/sfx/${SFX[k][0]}`).catch(() => {}); await this.loadDefault(k); }
  preview(k: SfxName) { void this.resume().then(() => { const m = this.muted.has(k); this.muted.delete(k); this.play(k, { throttle: 0, jitter: 0 }); if (m) this.muted.add(k); }); }
  /** Jukebox: play a chosen track now; it also becomes the menu theme. */
  async playTrack(file: string) {
    await this.resume(); this.menuTrack = file; localStorage.setItem('as-menu-track', file);
    if (this.mode !== 'battle') this.mode = 'menu'; this.start(file);
  }
  togglePause() { if (!this.el) return; if (this.el.paused) void this.el.play().catch(() => {}); else this.el.pause(); }
  get paused() { return !this.el || this.el.paused; }
  async resume() { await this.init(); if (this.ctx?.state === 'suspended') await this.ctx.resume(); }
  setVolume(c: Category, v: number) { this.volumes[c] = v; localStorage.setItem('as-volumes', JSON.stringify(this.volumes)); this.apply(); }
  apply() {
    if (!this.ctx) return; this.master.gain.value = this.volumes.master;
    for (const [c, g] of this.buses) g.gain.value = this.volumes[c];
    if (this.el) this.el.volume = Math.min(1, this.volumes.master * this.volumes.music);
  }
  play(name: SfxName | Sfx, { volume = 1, rate = 1, jitter = 0.06, throttle = 0.03 } = {}) {
    if (!this.ctx || this.muted.has(name as SfxName)) return; const buf = this.buffers.get(name as SfxName); if (!buf) return;
    const now = this.ctx.currentTime; if (now - (this.last.get(name) ?? -1) < throttle || this.voices > 32) return;
    this.last.set(name, now);
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * jitter);
    const g = this.ctx.createGain(); g.gain.value = volume; src.connect(g).connect(this.buses.get(SFX[name as SfxName][1])!);
    this.voices++; src.onended = () => { this.voices--; }; src.start();
  }
  /** Low thump layered under heavy shots so big guns feel big. */
  thump(power: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime; const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    g.gain.setValueAtTime(0.5 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.buses.get('weapons')!); o.start(t); o.stop(t + 0.25);
  }
  setMusic(mode: 'menu' | 'battle' | null) {
    if (!this.el || mode === this.mode) return; this.mode = mode;
    if (!mode) { this.el.pause(); return; }
    if (mode === 'menu') this.start(this.menuTrack);
    else { this.queue = TRACKS.map(t => t.file).filter(f => f !== this.menuTrack).sort(() => Math.random() - 0.5); this.next(); }
  }
  next() {
    if (this.mode === 'menu') { this.start(this.menuTrack); return; }
    if (!this.queue.length) this.queue = TRACKS.map(t => t.file).sort(() => Math.random() - 0.5);
    this.start(this.queue.shift()!);
  }
  private start(file: string) {
    if (!this.el) return; this.el.src = `/assets/music/${file}.mp3`; this.nowFile = file; this.nowPlaying = TRACKS.find(t => t.file === file)?.title ?? '';
    this.onTrack?.(this.nowPlaying); void this.el.play().catch(() => {}); this.onChange?.();
  }
  onChange?: () => void;
  suspend(paused: boolean) {
    if (!this.ctx) return; void (paused ? this.ctx.suspend() : this.ctx.resume());
    if (this.el && this.mode === 'battle') void (paused ? this.el.pause() : this.el.play().catch(() => {}));
  }
}
export const audio = new AudioManager();
