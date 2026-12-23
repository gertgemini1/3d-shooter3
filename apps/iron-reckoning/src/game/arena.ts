// @ts-nocheck — game runtime (three.js + DOM input)
import * as THREE from 'three';
import { Thumbs } from './thumbs';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { WEAPONS, SIDEARM, type Weapon } from './weapons';
import { mapById } from './maps';
import { Level, rayBox, STEP } from './level';
import { Assets } from './assets';
import { HEROES, makeCharacter } from './characters';
import { buildGun } from './gunModels';
import { Effects } from './fx';
import { audio } from './audio';
import { Finisher, loadFinisherClips } from './finisher';
import { loadMoves, playMove, stopMove } from './moves';
import { Vehicles, VEHICLE_WEAPON_NAMES } from './vehicles';

const KICK_T = 0.5, DAZE_T = 3;
export type Quality = 'ultra' | 'high' | 'medium' | 'low';
export interface BotConfig { name: string; hero: number; skill: number }
export interface MatchConfig { mapId: string; bots: BotConfig[]; fragLimit: number; timeLimit: number; hero: number; callsign: string; primary: number; quality: Quality; sens: number; fov: number; botSpeed?: number; net?: { link: any; peer: { name: string; hero: number } } }
export interface ScoreRow { name: string; frags: number; deaths: number; you: boolean; color: string; skill: number }
export interface Hud {
  hp: number; armor: number; weapon: string; cls: string; color: string; mag: number; reserve: number; reload: number; slots: { id: number; name: string; active: boolean; mag: number; reserve: number; thumb: string }[]; face: string; god: boolean; invis: number; dbl: number; visor: boolean; speedMul: number; infAmmo: boolean;
  vehicle: { name: string; hp: number; max: number; weapons: string[]; idx: number; speed: number; alt: number | null } | null; vehiclePrompt: string;
  frags: number; place: number; players: number; leader: string; leaderFrags: number; fragLimit: number; timeLeft: number; quad: number; haste: number;
  dead: number; killer: string; hurt: number; hurtDir: number | null; hitAt: number; killAt: number; head: boolean; zoom: boolean; scoped: boolean; countdown: number; spread: number; dash: number; streak: number; sprint: boolean;
}
export interface FeedItem { id: number; killer: string; victim: string; weapon: string; you: 'killer' | 'victim' | null; head: boolean }
export type ArenaEvent =
  | { type: 'loading'; progress: number; label: string } | { type: 'ready' } | { type: 'hud'; hud: Hud } | { type: 'feed'; item: FeedItem }
  | { type: 'toast'; text: string; tone: 'good' | 'bad' | 'info' } | { type: 'lock'; locked: boolean } | { type: 'score'; rows: ScoreRow[] }
  | { type: 'end'; rows: ScoreRow[]; place: number; players: number; you: ScoreRow; bestStreak: number; skill: number; map: string };

const GRAV = 24, JUMP = 8.4, JUMP2 = 7.8, RESPAWN = 3, EYE = 1.62, R = 0.4, HGT = 1.8;
const SKILL = {
  react: [0.8, 0.52, 0.36, 0.24, 0.15], err: [0.13, 0.085, 0.055, 0.032, 0.018], turn: [3, 4.6, 6.5, 9, 12], lead: [0.15, 0.45, 0.75, 0.92, 1],
  jump: [0.03, 0.08, 0.15, 0.25, 0.32], dodge: [0.2, 0.5, 0.9, 1.3, 1.7], speed: [0.85, 0.93, 1, 1.04, 1.08], dmg: [0.65, 0.85, 1, 1.05, 1.12], tier: [1, 2, 3, 4, 5],
};
type Kind = 'health' | 'mega' | 'armor' | 'ammo' | 'weapon' | 'quad' | 'haste';
const PICK: Record<Kind, { model: string; size: number; color: number; respawn: number; label: string }> = {
  health: { model: 'medical_box', size: 0.6, color: 0x4ade80, respawn: 20, label: '+25 Health' }, mega: { model: 'medical_box', size: 0.95, color: 0x38bdf8, respawn: 45, label: 'MEGA HEALTH' },
  armor: { model: 'old_gas_mask', size: 0.55, color: 0xfacc15, respawn: 25, label: '+50 Armor' }, ammo: { model: 'ammo_box', size: 0.5, color: 0xf59e0b, respawn: 18, label: 'Ammo' },
  weapon: { model: 'wooden_military_crate', size: 1.1, color: 0xffffff, respawn: 25, label: 'Weapon' }, quad: { model: 'vintage_spacecraft_instrument', size: 0.6, color: 0xc084fc, respawn: 70, label: 'QUAD DAMAGE' },
  haste: { model: 'signal_flashlight', size: 0.45, color: 0x22d3ee, respawn: 45, label: 'ADRENALINE' },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const wrap = (a: number) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

/** Must run inside a click or key press: browsers only allow fullscreen from a user action. */
export function enterFullscreen() {
  const el: any = document.documentElement; if (document.fullscreenElement || (document as any).webkitFullscreenElement) return;
  try { const r = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.(); r?.then?.(() => (navigator as any).keyboard?.lock?.(['Escape']).catch(() => {}), () => {}); } catch { /* not allowed right now */ }
}

export class Arena {
  renderer; scene = new THREE.Scene(); camera; vmScene = new THREE.Scene(); vmCam; composer; bloom; sun; hemi; level; map; assets: Assets; fx: Effects;
  bodies: any[] = []; player: any; shots: any[] = []; pickups: any[] = []; guns = new Map<number, Promise<any>>(); vm: any = null; vmId = -1;
  keys: Record<string, boolean> = {}; firing = false; fireEdge = false; active = false; fallback = false; ended = false; started = false; raf = 0; clock = new THREE.Timer();
  time = 0; countdown = 3; timeLeft: number; hudT = 0; scoreT = 0; mapT = 0; lightT = 0; hurt = 0; hurtDir = null; hitAt = 0; killAt = 0; headHit = false; shake = 0; recoil = 0; bob = 0; sway = new THREE.Vector2();
  zoom = false; switchT = 0; cleanup: (() => void)[] = []; lightPool: THREE.PointLight[] = []; shadowEvery = 1; frameN = 0; lastSnap = ''; fpsT = 0; fpsN = 0; perf: any = { fps: 0, calls: 0, tris: 0, scale: 1, lean: false, gpu: '' }; lean = false; igpu = false; gpu = ''; scale = 1; maxScale = 1; thumbs: Thumbs | null = null; thumbUrls: Record<number, string> = {}; thumbPending = new Set<number>(); faceUrl = ''; applyNet = false; netEnd = false; netT = 0; scoreT = 0; peerGone = false; weather: any = null; minimap: any = null; mapCanvas: HTMLCanvasElement | null = null;
  veh: Vehicles | null = null; fin: Finisher | null = null; gore: Finisher[] = []; meChar: any = null; finClips: any = null;
  feedId = 0; scoreboard = false; projGeo = new THREE.SphereGeometry(1, 12, 10); projMats = new Map<string, THREE.Material>(); pickupGroups = new Map<string, any>();

  constructor(public canvas: HTMLCanvasElement, public cfg: MatchConfig, public emit: (e: ArenaEvent) => void) {
    this.map = mapById(cfg.mapId); this.timeLeft = cfg.timeLimit;
    let q = cfg.quality; const L = this.map.light;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    const gl = r.getContext(); const dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    this.igpu = /intel|uhd|iris|hd graphics|mali|adreno|powervr|swiftshader|llvmpipe|basic render/i.test(this.gpu) && !/\barc\b/i.test(this.gpu);
    if (this.igpu && (q === 'ultra' || q === 'high')) q = 'medium'; this.lean = this.igpu || q === 'low';
    this.scale = this.maxScale = Math.min(devicePixelRatio, this.lean ? 0.85 : q === 'ultra' ? 1.25 : q === 'high' ? 1 : q === 'medium' ? 0.9 : 0.75); r.setPixelRatio(this.scale); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = q !== 'low' || !this.map.indoor; r.shadowMap.type = q === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    r.info.autoReset = false; r.localClippingEnabled = true; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = L.exposure; this.assets = new Assets(r.capabilities.getMaxAnisotropy());
    this.camera = new THREE.PerspectiveCamera(cfg.fov, innerWidth / innerHeight, 0.05, 900); this.camera.rotation.order = 'YXZ';
    this.vmCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10); this.vmScene.add(this.vmCam);
    this.hemi = new THREE.HemisphereLight(L.sky, L.groundCol, L.hemi); this.scene.add(this.hemi, this.camera);
    this.vmScene.add(new THREE.HemisphereLight(L.sky, L.groundCol, 0.9));
    const vmKey = new THREE.DirectionalLight(this.map.indoor ? L.lamp : L.sun, this.map.indoor ? 1.6 : 1.4 + L.sunI * 0.3); vmKey.position.set(0.6, 1, 0.4); this.vmCam.add(vmKey);
    if (!this.map.indoor) {
      this.sun = new THREE.DirectionalLight(L.sun, L.sunI); this.sun.castShadow = true; const sz = q === 'ultra' || q === 'high' ? 2048 : 1024;
      this.sun.shadow.mapSize.set(sz, sz); Object.assign(this.sun.shadow.camera, { near: 1, far: 260, left: -45, right: 45, top: 45, bottom: -45 }); this.sun.shadow.autoUpdate = false; this.shadowEvery = q === 'ultra' ? 1 : q === 'high' ? 2 : this.lean ? 4 : 3;
      this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05; this.scene.add(this.sun, this.sun.target);
    }
    for (let k = 0; k < (this.lean ? (this.map.indoor ? 2 : 1) : this.map.indoor ? ({ ultra: 6, high: 4, medium: 3, low: 2 } as any)[q] : ({ ultra: 4, high: 3, medium: 2, low: 1 } as any)[q]); k++) { const l = new THREE.PointLight(L.lamp, 0, this.map.indoor ? 30 : 20, 1.6); this.lightPool.push(l); this.scene.add(l); }
    this.scene.fog = new THREE.FogExp2(L.fog, L.fogD);
    this.fx = new Effects(this.scene);
    if (!this.lean) {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: q === 'ultra' ? 4 : q === 'high' ? 2 : 0 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const vmPass = new RenderPass(this.vmScene, this.vmCam); vmPass.clear = false; vmPass.clearDepth = true; this.composer.addPass(vmPass);
    if (q !== 'low') { this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 4, innerHeight / 4), 0.32, 0.45, 0.92); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
    if (q === 'medium' || q === 'low') this.composer.addPass(new SMAAPass());
    }
    this.bind();
  }

  // ================================================================ loading
  async load() {
    const step = (p: number, label: string) => this.emit({ type: 'loading', progress: p, label });
    step(0.03, 'Generating battlefield');
    await new Promise(r => setTimeout(r, 30));
    this.level = new Level(this.map);
    step(0.15, 'Streaming textures and models');
    const env = this.map.light.bg > 0 || !this.map.indoor ? new HDRLoader().loadAsync(`/assets/hdr/${this.map.hdr}.hdr`) : null;
    await this.level.build(this.assets, this.cfg.quality);
    this.scene.add(this.level.group);
    step(0.55, 'Lighting the sky');
    const hdr = await env;
    if (hdr) {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(this.renderer); const envMap = pm.fromEquirectangular(hdr).texture; pm.dispose();
      this.scene.environment = envMap; this.scene.environmentIntensity = this.map.light.env; this.vmScene.environment = envMap; this.vmScene.environmentIntensity = 0.8;
      if (!this.map.indoor) { this.scene.background = hdr; this.scene.backgroundIntensity = this.map.light.bg; this.scene.backgroundBlurriness = 0.02; }
      else hdr.dispose();
    }
    if (this.map.indoor) this.scene.background = new THREE.Color(this.map.light.fog);
    try {
      const me = await makeCharacter(this.assets, HEROES[this.cfg.hero % HEROES.length]); me.mixer.update(0); this.meChar = me; loadMoves(); loadFinisherClips().then(c => { this.finClips = c; }).catch(e => console.warn('finisher clips failed', e));
      this.faceUrl = (this.thumbs ??= new Thumbs()).face(me.root, me.root.getObjectByName('mixamorigHead') ?? me.root.getObjectByName('mixamorig:Head'));
      // The portrait borrows the model, so place it in the world only afterwards.
      me.root.visible = false; this.scene.add(me.root);
    } catch (e) { console.warn('portrait failed', e); }
    step(0.65, 'Deploying combatants');
    const net = this.cfg.net; const meId = net?.link.role === 'guest' ? 'g' : 'h';
    const roster: any[] = [{ name: this.cfg.callsign || 'You', hero: this.cfg.hero, skill: 2, isBot: false, nid: meId }, ...(net ? [{ name: net.peer.name, hero: net.peer.hero, skill: 2, isBot: false, remote: true, nid: meId === 'h' ? 'g' : 'h' }] : []), ...this.cfg.bots.map((b, i) => ({ ...b, isBot: true, nid: 'b' + i }))];
    for (let i = 0; i < roster.length; i++) {
      const c = roster[i]; const b = this.makeBody(c.name, c.isBot, c.hero, c.skill); b.nid = c.nid; b.remote = !!c.remote; b.netGhost = !!c.remote || (c.isBot && net?.link.role === 'guest'); this.bodies.push(b);
      if (c.isBot || c.remote) { b.char = await makeCharacter(this.assets, HEROES[c.hero % HEROES.length]); this.scene.add(b.char.root); }
      step(0.65 + 0.15 * (i / roster.length), 'Deploying combatants');
    }
    this.player = this.bodies[0];
    step(0.82, 'Arming everyone');
    await Promise.all(WEAPONS.map(w => this.gun(w.id)).slice(0, 0));
    await this.buildPickups();
    if (!this.map.indoor && !net) { step(0.86, 'Fuelling vehicles'); this.veh = new Vehicles(this); await this.veh.load().catch(e => console.warn('vehicles failed', e)); }
    for (const b of this.bodies) { this.loadout(b); this.respawn(b, true); }
    await this.setViewWeapon(true);
    if (net) this.netInit();
    this.weather = this.makeWeather();
    const mm = this.level.minimap(512); this.mapCanvas = mm.canvas; this.minimap = mm;
    step(0.92, 'Compiling shaders');
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
    step(1, 'Ready'); this.emit({ type: 'ready' });
    audio.setMusic('battle');
    this.clock.update(); this.loop();
  }
  gun(id: number) { let p = this.guns.get(id); if (!p) { p = buildGun(this.assets, WEAPONS[id]); this.guns.set(id, p); } return p; }
  makeBody(name: string, isBot: boolean, hero: number, skill: number) {
    const h = HEROES[hero % HEROES.length];
    return { name, isBot, hero, skill, color: h.accent, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, hp: 100, armor: 0, inv: [], cur: 0, ammo: {},
      cool: 0, burst: 0, reloadT: 0, quad: 0, haste: 0, dead: 0, frags: 0, deaths: 0, streak: 0, bestStreak: 0, jumps: 0, ground: false, dashCd: 0, dashT: 0, slow: 0, burn: 0, burnBy: null,
      lastShot: -9, portCd: 0, padCd: 0, killer: '', char: null, gunObj: null, gunId: -1,
      ai: { think: 0, path: [], target: null, seenAt: -99, reactAt: 0, lastSeen: new THREE.Vector3(), strafe: 1, noise: new THREE.Vector2(), stuck: 0, lastPos: new THREE.Vector3(), goal: null, mode: 'roam', roam: null } };
  }
  loadout(b: any) {
    b.inv = []; b.ammo = {};
    if (b.isBot) {
      const tier = SKILL.tier[b.skill]; const pool = WEAPONS.filter(w => w.tier <= tier && w.tier >= Math.max(0, tier - 3) && w.fire !== 'beam' && w.id !== SIDEARM);
      this.give(b, pool[Math.floor(Math.random() * pool.length)].id); this.give(b, SIDEARM); b.cur = 0;
    } else { const p = this.cfg.primary; if (p !== SIDEARM) this.give(b, p); this.give(b, SIDEARM); b.cur = 0; }
  }
  give(b: any, id: number) {
    const w = WEAPONS[id];
    if (b.inv.includes(id)) { const a = b.ammo[id]; a.reserve = Math.min(w.reserve * 2, a.reserve + w.mag * 2); return false; }
    if (b.inv.length >= (b.maxInv || 6)) { const drop = b.inv[b.cur] === SIDEARM ? (b.cur + 1) % b.inv.length : b.cur; const gone = b.inv[drop]; b.inv.splice(drop, 1); delete b.ammo[gone]; b.cur = Math.min(b.cur, b.inv.length - 1); }
    b.inv.push(id); b.ammo[id] = { mag: w.mag, reserve: w.reserve }; return true;
  }
  cw(b: any): Weapon { return WEAPONS[b.inv[b.cur] ?? SIDEARM]; }

  async buildPickups() {
    const L = this.level; const kinds: Kind[] = []; const special = L.spots.filter(s => s.special); const rest = L.spots.filter(s => !s.special);
    const cycle: Kind[] = ['weapon', 'health', 'ammo', 'armor', 'weapon', 'health', 'ammo', 'weapon', 'haste', 'health', 'armor', 'weapon', 'ammo'];
    const spots = [...special.slice(0, 14), ...rest.sort(() => Math.random() - 0.5).slice(0, 30)];
    spots.forEach((s, i) => { kinds.push(s.special === 'mega' ? 'mega' : s.special === 'quad' ? 'quad' : s.special ? (['weapon', 'armor', 'mega', 'weapon', 'ammo'] as Kind[])[i % 5] : cycle[i % cycle.length]); });
    const models = new Map<string, any>();
    await Promise.all([...new Set(kinds.map(k => PICK[k].model))].map(async m => models.set(m, await this.assets.group(m).catch(() => null))));
    const ring = new THREE.RingGeometry(0.55, 0.68, 40).rotateX(-Math.PI / 2);
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i], kind = kinds[i], def = PICK[kind]; const g = new THREE.Group(); g.position.copy(s.pos);
      const src = models.get(def.model); const icon = new THREE.Group();
      if (src) { const m = src.clone(); const size = src.userData.size; const k = def.size / Math.max(size.x, size.y, size.z); m.scale.setScalar(k); m.position.y = 0; icon.add(m); }
      const halo = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color).multiplyScalar(2), toneMapped: false, transparent: true, opacity: 0.7, depthWrite: false })); halo.position.y = 0.03;
      g.add(icon, halo); this.scene.add(g);
      const pk = { kind, pos: s.pos.clone(), reach: s.reach, g, icon, halo, active: true, timer: 0, weapon: -1, phase: i, wgun: null, special: !!s.special };
      if (kind === 'weapon') await this.rollWeapon(pk);
      this.pickups.push(pk);
    }
  }
  async rollWeapon(pk: any) {
    const r = Math.random(); const tier = pk.special ? 3 + Math.floor(r * 4) : Math.floor(Math.pow(r, 1.4) * 6);
    const pool = WEAPONS.filter(w => w.tier === tier && w.id !== SIDEARM); const w = pool[Math.floor(Math.random() * pool.length)] ?? WEAPONS[1];
    pk.weapon = w.id; if (pk.wgun) pk.icon.remove(pk.wgun);
    const gun = await this.gun(w.id); const c = gun.group.clone(); c.rotation.y = Math.PI / 2; c.position.y = 0.95; c.scale.setScalar(1.25); pk.wgun = c; pk.icon.add(c);
    pk.halo.material.color.set(w.color).multiplyScalar(2);
  }

  // ================================================================ input
  bind() {
    const on = (t: any, ev: string, fn: any, o?: any) => { t.addEventListener(ev, fn, o); this.cleanup.push(() => t.removeEventListener(ev, fn, o)); };
    on(document, 'pointerlockchange', () => { const locked = document.pointerLockElement === this.canvas; if (locked) { this.fallback = false; this.setActive(true); } else if (this.active && !this.fallback) this.setActive(false); });
    on(document, 'pointerlockerror', () => this.useFallback());
    on(window, 'mousemove', (e: MouseEvent) => {
      if (!this.active) return; const k = this.cfg.sens * (this.zoom ? this.cw(this.player).zoom : 1);
      this.player.yaw -= e.movementX * k; this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - e.movementY * k, -1.5, 1.5);
      this.sway.x += e.movementX * 0.00006; this.sway.y += e.movementY * 0.00006;
    });
    on(window, 'mousedown', (e: MouseEvent) => {
      if (!this.active) return;
      if (e.button === 0) { this.firing = true; this.fireEdge = true; }
      if (e.button === 1) { e.preventDefault(); this.toggleZoom(); }
      if (e.button === 2) { e.preventDefault(); this.jump(this.player); }
    });
    on(window, 'mouseup', (e: MouseEvent) => { if (e.button === 0) this.firing = false; });
    on(window, 'auxclick', (e: Event) => e.preventDefault());
    on(window, 'contextmenu', (e: Event) => e.preventDefault());
    on(window, 'wheel', (e: WheelEvent) => { if (!this.active) return; if (this.player.vehicle) { this.veh?.cycle(this.player); return; } this.cycle(this.player, e.deltaY > 0 ? 1 : -1); }, { passive: true });
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (e.code === 'Tab') { e.preventDefault(); if (!this.scoreboard) { this.scoreboard = true; this.emitScore(); } return; }
      if (!this.active) return;
      if (e.code === 'Escape') { e.preventDefault(); this.pause(); return; }
      if (this.veh && this.countdown <= 0 && !this.player.dead && !this.fin) {
        if (e.code === 'KeyV' && !e.repeat) { this.veh.toggle(this.player); return; }
        if (this.player.vehicle) { if (e.code === 'KeyX' && !e.repeat) this.veh.cycle(this.player); this.keys[e.code] = true; return; }
      }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.jump(this.player); }
      if (e.code === 'KeyQ' && !e.repeat) this.dash(this.player);
      if (e.code === 'KeyE' && !e.repeat) this.tryFinisher();
      if (e.code === 'KeyF' && !e.repeat) this.kick(this.player);
      if (e.code === 'KeyR') this.reload(this.player);
      if (e.code.startsWith('Digit')) { const n = Number(e.code.slice(5)) - 1; if (n >= 0 && n < this.player.inv.length) this.select(this.player, n); }
      this.keys[e.code] = true;
    });
    on(window, 'keyup', (e: KeyboardEvent) => { this.keys[e.code] = false; if (e.code === 'Tab') { this.scoreboard = false; this.emit({ type: 'score', rows: [] }); } });
    on(window, 'blur', () => { this.keys = {}; this.firing = false; });
    on(window, 'resize', () => {
      for (const c of [this.camera, this.vmCam]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
      this.renderer.setSize(innerWidth, innerHeight, false); this.composer?.setSize(innerWidth, innerHeight);
    });
  }
  lock() {
    if (this.ended) return;
    enterFullscreen();
    audio.resume();
    try { const p: any = this.canvas.requestPointerLock?.({ unadjustedMovement: true }); if (!this.canvas.requestPointerLock) this.useFallback(); else if (p?.catch) p.catch(() => { try { const q: any = this.canvas.requestPointerLock(); q?.catch?.(() => this.useFallback()); } catch { this.useFallback(); } }); } catch { this.useFallback(); }
    setTimeout(() => { if (!this.active && !this.ended && document.pointerLockElement !== this.canvas) this.useFallback(); }, 700);
  }
  pause() { if (document.pointerLockElement === this.canvas) document.exitPointerLock(); this.setActive(false); }
  useFallback() { if (this.ended) return; this.fallback = true; this.setActive(true); }
  setActive(a: boolean) {
    if (this.active === a) return; this.active = a; this.keys = {}; this.firing = false; if (a) { this.started = true; this.clock.update(); }
    audio.suspend(!a); this.emit({ type: 'lock', locked: a });
  }
  setOptions(o: { sens?: number; fov?: number; botSpeed?: number }) { if (o.sens) this.cfg.sens = o.sens; if (o.fov) this.cfg.fov = o.fov; if (o.botSpeed) this.cfg.botSpeed = o.botSpeed; }
  toggleZoom() { this.zoom = !this.zoom; audio.play('pickup', { volume: 0.15, rate: this.zoom ? 1.6 : 1.3 }); }
  cycle(b: any, dir: number) { if (b.inv.length < 2) return; this.select(b, (b.cur + dir + b.inv.length) % b.inv.length); }
  select(b: any, i: number) {
    if (i === b.cur || b.dead) return; b.cur = i; b.reloadT = 0; b.burst = 0; b.cool = Math.max(b.cool, 0.35);
    if (b === this.player) { this.zoom = false; this.switchT = 1; this.setViewWeapon(); audio.play('pickup', { volume: 0.2, rate: 0.8 }); } else this.botGun(b);
  }

  // ================================================================ physics
  resolve(b: any, axis: number, wasGround: boolean) {
    const R = b.rad || 0.4, HGT = b.hgt || 1.8; const p = b.pos; const near = this.level.query(p.x - R - 0.1, p.x + R + 0.1, p.z - R - 0.1, p.z + R + 0.1);
    for (const x of near) {
      if (!(p.x + R > x.minX && p.x - R < x.maxX && p.z + R > x.minZ && p.z - R < x.maxZ && p.y + HGT > x.minY && p.y < x.maxY)) continue;
      if (axis === 1) {
        if (b.vel.y <= 0 || p.y > x.maxY - 0.4) { p.y = x.maxY; if (b.vel.y < 0) b.vel.y = 0; b.ground = true; }
        else { p.y = x.minY - HGT - 0.001; b.vel.y = Math.min(0, b.vel.y); }
        continue;
      }
      if (x.maxY - p.y <= STEP && (wasGround || b.vel.y <= 0)) { p.y = x.maxY; continue; }
      const k = axis === 0 ? 'x' : 'z'; const mn = axis === 0 ? x.minX : x.minZ, mx = axis === 0 ? x.maxX : x.maxZ;
      p[k] = p[k] < (mn + mx) / 2 ? mn - R - 0.001 : mx + R + 0.001; b.vel[k] = 0;
    }
  }
  move(b: any, dt: number) {
    const was = b.ground; const n = Math.max(1, Math.ceil(b.vel.length() * dt / 0.3)); const s = dt / n;
    for (let i = 0; i < n; i++) {
      b.pos.x += b.vel.x * s; this.resolve(b, 0, was); b.pos.z += b.vel.z * s; this.resolve(b, 2, was);
      b.pos.y += b.vel.y * s; b.ground = false; this.resolve(b, 1, was);
      if (b.pos.y <= 0) { b.pos.y = 0; if (b.vel.y < 0) b.vel.y = 0; b.ground = true; }
    }
    if (b.ground) b.jumps = 0;
    const H = this.level.H - 0.5; b.pos.x = THREE.MathUtils.clamp(b.pos.x, -H, H); b.pos.z = THREE.MathUtils.clamp(b.pos.z, -H, H);
  }
  steer(b: any, wish: THREE.Vector3, dt: number, speed: number) {
    if (b.dashT > 0) b.dashT -= dt;
    else { const accel = b.ground ? 11 : 3; const k = Math.min(1, accel * dt); b.vel.x += (wish.x * speed - b.vel.x) * k; b.vel.z += (wish.z * speed - b.vel.z) * k; }
    b.vel.y -= GRAV * dt; b.dashCd = Math.max(0, b.dashCd - dt); this.move(b, dt);
    // Jump pads, teleporters, lava
    if (b.padCd > 0) b.padCd -= dt; if (b.portCd > 0) b.portCd -= dt;
    for (const pd of this.level.pads) if (b.padCd <= 0 && Math.abs(b.pos.y - pd.pos.y) < 1 && Math.hypot(b.pos.x - pd.pos.x, b.pos.z - pd.pos.z) < 1.3) {
      b.vel.copy(pd.vel); b.ground = false; b.jumps = 1; b.padCd = 0.6; b.pos.y += 0.1;
      if (this.near(b, 40)) audio.play('blaster', { volume: 0.5 * this.vol(b), rate: 0.6 });
    }
    for (const pt of this.level.ports) for (const [from, to] of [[pt.a, pt.b], [pt.b, pt.a]]) if (b.portCd <= 0 && Math.abs(b.pos.y - from.y) < 2 && Math.hypot(b.pos.x - from.x, b.pos.z - from.z) < 1.1) {
      this.fx.puff(_a.copy(b.pos).setY(b.pos.y + 1), pt.color, 3, 0.4, { grow: 1.5 });
      const dir = _b.set(-to.x, 0, -to.z).normalize(); b.pos.copy(to).addScaledVector(dir, 2.2); b.vel.set(dir.x * 5, 1, dir.z * 5); b.portCd = 1.2; b.yaw = Math.atan2(-dir.x, -dir.z);
      this.fx.puff(_a.copy(b.pos).setY(b.pos.y + 1), pt.color, 3, 0.4, { grow: 1.5 }); if (this.near(b, 40)) audio.play('lazer', { volume: 0.6 * this.vol(b), rate: 0.5 });
      if (b.isBot) b.ai.path = [];
    }
    if (b.pos.y < 0.3 && this.level.hazards.length && this.level.inHazard(b.pos.x, b.pos.z)) { this.damage(b, 45 * dt, b.burnBy ?? b, -1, b.pos, false, true); b.burn = Math.max(b.burn, 1.5); }
  }
  jump(b: any) {
    if (b.dead || (b === this.player && (!this.active || this.countdown > 0))) return;
    if (b.moon && !b.ground) { b.vel.y = Math.max(b.vel.y, 0) + JUMP; b.jumps = 2; this.fx.puff(_a.copy(b.pos), 0xcfd8e0, 0.8, 0.35, { smoke: true, additive: false, grow: 2, alpha: 0.5 }); return; }
    if (b.ground) { b.vel.y = JUMP; b.ground = false; b.jumps = 1; if (b.char && !b.char.move) playMove(b.char, 'jump', { speed: 1.4 }); }
    else if (b.jumps < 2) { b.vel.y = JUMP2; b.jumps = 2; const w = this.wishDir(b); if (b === this.player && w.lengthSq() > 0) { b.vel.x += w.x * 2; b.vel.z += w.z * 2; } this.fx.puff(_a.copy(b.pos), 0xcfd8e0, 0.8, 0.35, { smoke: true, additive: false, grow: 2, alpha: 0.5 }); if (b === this.player) audio.play('sword', { volume: 0.3, rate: 1.6 }); }
  }
  dash(b: any, dir?: THREE.Vector3) {
    if (b.dead || b.dashCd > 0 || (b === this.player && (!this.active || this.countdown > 0))) return;
    const d = dir ?? this.wishDir(b); if (d.lengthSq() < 0.01) d.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
    b.vel.x = d.x * 22; b.vel.z = d.z * 22; b.vel.y = Math.max(b.vel.y, 2); b.dashT = 0.18; b.dashCd = 1.4;
    if (b === this.player) { audio.play('sword', { volume: 0.5, rate: 1.2 }); this.shake = Math.max(this.shake, 0.08); }
  }
  wishDir(b: any) {
    const k = this.keys; const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw); return new THREE.Vector3(-s * f + c * r, 0, -c * f - s * r).normalize();
  }
  near(b: any, d: number) { return b === this.player || b.pos.distanceTo(this.player.pos) < d; }
  vol(b: any) { return b === this.player ? 1 : THREE.MathUtils.clamp(1 - b.pos.distanceTo(this.player.pos) / 110, 0.05, 1); }

  // ================================================================ weapons
  eye(b: any, out = new THREE.Vector3()) { return out.set(b.pos.x, b.pos.y + EYE, b.pos.z); }
  chest(b: any, out = new THREE.Vector3()) { return out.set(b.pos.x, b.pos.y + 1.15, b.pos.z); }
  box(b: any) { if (b.vehicle && this.veh) return this.veh.box(b.vehicle); return { minX: b.pos.x - R, maxX: b.pos.x + R, minY: b.pos.y, maxY: b.pos.y + HGT, minZ: b.pos.z - R, maxZ: b.pos.z + R }; }
  aimDir(b: any, out = new THREE.Vector3()) { return out.set(-Math.sin(b.yaw) * Math.cos(b.pitch), Math.sin(b.pitch), -Math.cos(b.yaw) * Math.cos(b.pitch)); }
  muzzle(b: any, out = new THREE.Vector3()) {
    if (b === this.player && this.vm?.gun) { this.vm.gun.group.updateWorldMatrix(true, false); return this.vm.gun.group.localToWorld(out.copy(this.vm.gun.muzzle)); }
    this.eye(b, out); const d = this.aimDir(b, _d); out.addScaledVector(d, 0.7); out.x += Math.cos(b.yaw) * 0.22; out.z -= Math.sin(b.yaw) * 0.22; out.y -= 0.25; return out;
  }
  spreadOf(b: any, w: Weapon) {
    const moving = Math.hypot(b.vel.x, b.vel.z) / 8; const air = b.ground ? 0 : 0.6; const zoom = b === this.player && this.zoom ? (w.scope ? 0.05 : 0.45) : 1;
    return w.spread * (1 + moving * 0.8 + air) * zoom + (b === this.player && this.keys.ShiftLeft && moving > 0.5 ? 0.03 : 0);
  }
  tryFire(b: any, dt: number, held: boolean, edge: boolean) {
    const w = this.cw(b); const a = b.ammo[w.id]; const fk = b.fireMul || 1; b.cool -= dt * fk;
    if (b.reloadT > 0) { b.reloadT -= dt * fk; if (b.reloadT <= 0) { const take = Math.min(w.mag - a.mag, b.isBot ? w.mag : a.reserve); a.mag += take; if (!b.isBot) a.reserve -= take; } return; }
    if (b.cool > 0) return;
    if (b.burst > 0) { this.fire(b, w); b.burst--; b.cool = b.burst > 0 ? 60 / w.rpm : Math.max(0.18, 60 / w.rpm * w.burst * 0.9); return; }
    const want = w.auto ? held : edge;
    if (!want) return;
    if (a.mag <= 0) { this.reload(b); if (b === this.player) audio.play('pickup', { volume: 0.25, rate: 0.5 }); return; }
    if (w.burst) { b.burst = w.burst - 1; this.fire(b, w); b.cool = 60 / w.rpm; return; }
    this.fire(b, w); b.cool = 60 / w.rpm;
  }
  reload(b: any) {
    const w = this.cw(b), a = b.ammo[w.id]; if (!a || b.reloadT > 0 || a.mag >= w.mag || (!b.isBot && a.reserve <= 0)) return;
    b.reloadT = w.reload; b.burst = 0; if (b === this.player) { this.zoom = false; audio.play('sword', { volume: 0.25, rate: 0.7 }); }
  }
  fire(b: any, w: Weapon) {
    if (b.netGhost) { const g = b.ammo[w.id] ??= { mag: 0, reserve: 0 }; g.mag = Math.max(g.mag, 1); } else this.cfg.net?.link.send({ t: 'fire', id: b.nid, w: w.id, y: b.yaw, p: b.pitch });
    const a = b.ammo[w.id]; if (a.mag <= 0) return; a.mag--; b.lastShot = this.time;
    const eye = this.eye(b); const dir = this.aimDir(b); const muzzle = this.muzzle(b);
    const quad = (b.quad > 0 ? 4 : 1) * (b.dbl > 0 ? 2 : 1) * (b.dmg8 ? 8 : 1); const dmgK = quad * (b.isBot ? SKILL.dmg[b.skill] : 1); const spread = this.spreadOf(b, w);
    const n = w.fire === 'pellet' || (w.fire === 'proj' && w.pellets > 1) ? w.pellets : 1;
    for (let k = 0; k < n; k++) {
      const d = dir.clone(); if (spread > 0) { d.x += (Math.random() - 0.5) * spread * 2; d.y += (Math.random() - 0.5) * spread * 2; d.z += (Math.random() - 0.5) * spread * 2; d.normalize(); }
      if (w.fire === 'proj') this.spawnProj(b, w, muzzle, eye, d, dmgK);
      else this.hitscan(b, w, eye, muzzle, d, dmgK, w.fire === 'beam' ? w.range : Math.max(w.range * 2.5, 300));
    }
    // Feedback
    if (b === this.player) {
      this.recoil = Math.min(1.6, this.recoil + 0.35 + w.recoil * 0.12); b.pitch = Math.min(1.5, b.pitch + w.recoil * 0.0035 * (this.zoom ? 0.6 : 1)); b.yaw += (Math.random() - 0.5) * w.recoil * 0.0015;
      this.shake = Math.max(this.shake, Math.min(0.25, w.recoil * 0.02)); if (this.vm) this.vm.flash = 1;
    } else if (b.gunObj) b.gunObj.flash = 1;
    const v = this.vol(b);
    if (w.fire !== 'beam' || Math.random() < 0.25) audio.play(w.sfx, { volume: w.vol * v * (b === this.player ? 1 : 0.8), rate: w.pitch, throttle: w.rpm > 900 ? 0.035 : 0.01 });
    if (w.recoil >= 4 && v > 0.3) audio.thump(Math.min(1, w.recoil / 8) * v);
    if (w.model.muzzle !== 'suppressor' && w.fire !== 'beam') this.fx.puff(muzzle, w.fire === 'proj' ? w.color : 0xffc880, 0.25 + Math.min(0.5, w.dmg / 200), 0.05, { grow: 1.2 });
  }
  hitscan(b: any, w: Weapon, eye: THREE.Vector3, muzzle: THREE.Vector3, d: THREE.Vector3, dmgK: number, range: number) {
    let t = this.level.ray(eye, d, range); const hits: { b: any; t: number }[] = [];
    for (const o of this.bodies) { if (o === b || o.dead) continue; const tb = rayBox(eye.x, eye.y, eye.z, d.x, d.y, d.z, t, this.box(o), 0.05); if (tb >= 0 && tb <= t) hits.push({ b: o, t: tb }); }
    hits.sort((p, q) => p.t - q.t); const pierce = w.name === 'Gauss Rail' || w.name === 'Anzio 20mm';
    const struck = pierce ? hits : hits.slice(0, 1); if (!pierce && struck[0]) t = struck[0].t;
    const end = eye.clone().addScaledVector(d, t);
    for (const h of struck) {
      const at = eye.clone().addScaledVector(d, h.t); const head = at.y > h.b.pos.y + HGT - 0.32;
      const falloff = w.fire === 'beam' ? 1 : THREE.MathUtils.clamp(1.15 - h.t / (w.range * 1.6), w.cls === 'Shotgun' ? 0.25 : 0.55, 1);
      this.damage(h.b, w.dmg * dmgK * falloff * (head ? w.head : 1), b, w.id, at, head);
      if (w.name === 'Tesla Arc Caster') this.chain(b, h.b, w, dmgK);
      if (w.name === "Dragon's Breath" || w.name === 'Inferno Napalm Thrower') { h.b.burn = 3; h.b.burnBy = b; }
    }
    const wide = w.fire === 'beam' ? 0.04 : w.cls === 'Sniper' ? 0.02 : 0.01;
    if (w.fire === 'beam' || w.cls === 'Sniper' || w.cls === 'Energy' || Math.random() < 0.6) this.fx.tracer(muzzle, end, w.color, wide, w.fire === 'beam' ? 0.05 : w.cls === 'Sniper' ? 0.35 : 0.06);
    if (w.name === 'Inferno Napalm Thrower') for (let k = 0; k < 2; k++) this.fx.puff(muzzle.clone().lerp(end, Math.random()), 0xff6a1a, 0.8 + Math.random(), 0.35, { grow: 1.6, vy: 1 });
    if (!struck.length && t < range - 0.01) this.fx.impact(end, this.normalAt(end, d), w.color, w.cls === 'Sniper' ? 1.6 : 1);
    else if (struck.length) this.fx.blood(end, 1);
  }
  chain(b: any, first: any, w: Weapon, k: number) {
    let from = first; const done = new Set([b, first]);
    for (let j = 0; j < 2; j++) {
      const next = this.bodies.find(o => !done.has(o) && !o.dead && o.pos.distanceTo(from.pos) < 9); if (!next) break; done.add(next);
      this.fx.tracer(this.chest(from), this.chest(next, _c).clone(), w.color, 0.03, 0.08); this.damage(next, w.dmg * k * 0.6, b, w.id, next.pos, false); from = next;
    }
  }
  normalAt(p: THREE.Vector3, d: THREE.Vector3) {
    if (p.y < 0.05) return new THREE.Vector3(0, 1, 0);
    const near = this.level.query(p.x - 0.1, p.x + 0.1, p.z - 0.1, p.z + 0.1); let best = null, bd = 0.08;
    for (const b of near) for (const [dist, n] of [[Math.abs(p.x - b.minX), [-1, 0, 0]], [Math.abs(p.x - b.maxX), [1, 0, 0]], [Math.abs(p.z - b.minZ), [0, 0, -1]], [Math.abs(p.z - b.maxZ), [0, 0, 1]], [Math.abs(p.y - b.maxY), [0, 1, 0]], [Math.abs(p.y - b.minY), [0, -1, 0]]] as const)
      if (dist < bd && p.x > b.minX - 0.1 && p.x < b.maxX + 0.1 && p.z > b.minZ - 0.1 && p.z < b.maxZ + 0.1 && p.y > b.minY - 0.1 && p.y < b.maxY + 0.1) { bd = dist; best = new THREE.Vector3(...n); }
    return best ?? d.clone().negate();
  }
  projMat(color: string, kind: string) {
    const key = color + kind; let m = this.projMats.get(key);
    if (!m) { m = kind === 'shell' ? new THREE.MeshStandardMaterial({ color: 0x2a2e26, metalness: 0.6, roughness: 0.4, emissive: new THREE.Color(color), emissiveIntensity: 0.4 }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), toneMapped: false }); this.projMats.set(key, m); }
    return m;
  }
  spawnProj(b: any, w: Weapon, muzzle: THREE.Vector3, eye: THREE.Vector3, d: THREE.Vector3, k: number) {
    const p = w.proj!; const shell = p.grav > 10 && p.splash > 0;
    // Aim from the muzzle at whatever the crosshair is on
    const t = this.level.ray(eye, d, 300); const target = eye.clone().addScaledVector(d, Math.max(4, t)); const v = target.sub(muzzle).normalize().multiplyScalar(p.speed);
    const mesh = new THREE.Mesh(this.projGeo, this.projMat(w.color, shell ? 'shell' : 'glow')); const s = p.size; mesh.scale.set(s, s, p.rocket ? s * 3.5 : shell ? s * 1.4 : s * (p.speed > 80 ? 5 : 1.8));
    mesh.position.copy(muzzle); this.scene.add(mesh);
    this.shots.push({ mesh, pos: muzzle.clone(), vel: v, w, owner: b, dmg: w.dmg * k, age: 0, trail: 0, stuck: false, bounces: 0 });
  }
  updateShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; const p = s.w.proj; s.age += dt;
      const fuseOut = p.fuse && s.age > p.fuse;
      if (fuseOut || s.age > 6) { this.detonate(s, null); this.removeShot(i); continue; }
      if (p.pull) for (const o of this.bodies) { if (o.dead || o === s.owner) continue; const dd = o.pos.distanceTo(s.pos); if (dd < 10) { _a.copy(s.pos).sub(o.pos).normalize(); o.vel.addScaledVector(_a, (1 - dd / 10) * 40 * dt); } }
      if (s.stuck) { s.mesh.scale.multiplyScalar(1 + Math.sin(s.age * 30) * 0.02); continue; }
      s.vel.y -= p.grav * dt;
      if (p.rocket && s.vel.length() < p.speed * 1.8) s.vel.multiplyScalar(1 + 1.5 * dt);
      if (p.homing && s.age > 0.12) {
        let best = null, bd = 60; for (const o of this.bodies) { if (o === s.owner || o.dead) continue; const dd = o.pos.distanceTo(s.pos); const toward = _a.copy(this.chest(o, _b)).sub(s.pos).normalize().dot(_c.copy(s.vel).normalize()); if (dd < bd && toward > 0.2) { bd = dd; best = o; } }
        if (best) { const sp = s.vel.length(); this.chest(best, _a).sub(s.pos).normalize().multiplyScalar(sp); s.vel.lerp(_a, Math.min(1, p.homing * dt)).setLength(sp); }
      }
      const L = s.vel.length() * dt; _b.copy(s.vel).normalize();
      let t = this.level.ray(s.pos, _b, L); let hit = null;
      for (const o of this.bodies) { if (o === s.owner && s.age < 0.25 || o.dead) continue; const tb = rayBox(s.pos.x, s.pos.y, s.pos.z, _b.x, _b.y, _b.z, t, this.box(o), p.size); if (tb >= 0 && tb <= t) { t = tb; hit = o; } }
      if (t < L) {
        const at = s.pos.clone().addScaledVector(_b, t);
        if (hit) { const head = at.y > hit.pos.y + HGT - 0.32; this.damage(hit, s.dmg * (head ? s.w.head : 1), s.owner, s.w.id, at, head); if (p.burn) { hit.burn = 3; hit.burnBy = s.owner; } if (s.w.name === 'Cryo Lance') hit.slow = 2.5; if (p.splash) this.detonate(s, hit, at); else this.fx.blood(at); this.removeShot(i); continue; }
        const n = this.normalAt(at, _b);
        if (p.bounce && s.bounces < 6) { s.pos.copy(at).addScaledVector(n, 0.05); s.vel.reflect(n).multiplyScalar(0.6); s.bounces++; if (s.w.cls === 'Shotgun') s.dmg *= 0.8; continue; }
        if (p.fuse && p.splash && !p.bounce) { s.stuck = true; s.pos.copy(at).addScaledVector(n, 0.05); s.mesh.position.copy(s.pos); continue; }
        if (p.splash) this.detonate(s, null, at); else this.fx.impact(at, n, s.w.color);
        this.removeShot(i); continue;
      }
      s.pos.addScaledVector(s.vel, dt); s.mesh.position.copy(s.pos); s.mesh.lookAt(_c.copy(s.pos).add(s.vel));
      if ((p.rocket || p.homing || p.grav > 10 || p.pull) && (s.trail -= dt) <= 0) { s.trail = 0.03; this.fx.puff(s.pos, p.rocket ? 0x8a8580 : s.w.color, p.rocket ? 0.6 : 0.3, p.rocket ? 0.9 : 0.25, { smoke: p.rocket, additive: !p.rocket, grow: 2.2, alpha: 0.55 }); if (p.rocket) this.fx.puff(s.pos, 0xffa040, 0.35, 0.06); }
    }
  }
  removeShot(i: number) { this.scene.remove(this.shots[i].mesh); this.shots.splice(i, 1); }
  detonate(s: any, direct: any, at = s.pos) {
    const p = s.w.proj; if (!p.splash) return; const r = p.splash;
    this.fx.explosion(at, r * 0.7, p.pull ? 0xc084fc : p.burn ? 0xff5a1a : 0xffa040);
    const dd = at.distanceTo(this.player.pos); this.shake = Math.max(this.shake, THREE.MathUtils.clamp(1 - dd / (r * 6), 0, 0.7));
    audio.play(dd < 35 ? 'explosion' : 'explode', { volume: THREE.MathUtils.clamp(1 - dd / 120, 0.1, 1) * 0.9, throttle: 0.02, rate: p.pull ? 0.5 : 1 }); if (dd < 40) audio.thump(1 - dd / 40);
    for (const o of this.bodies) {
      if (o.dead) continue; const c = this.chest(o, _a); const dist = o === direct ? 0 : c.distanceTo(at); if (dist > r) continue;
      if (o !== direct && !this.level.los(at.clone().setY(at.y + 0.2), c)) continue;
      const f = 1 - dist / r; const push = _c.copy(c).sub(at).setY(0); if (push.lengthSq() > 0.01) push.normalize();
      o.vel.addScaledVector(push, f * 14); o.vel.y += f * (o === s.owner ? 10 : 6); o.ground = false;
      this.damage(o, s.dmg * (0.3 + 0.7 * f) * (o === s.owner ? 0.4 : 1), s.owner, s.w.id, at, false);
    }
  }
  damage(b: any, amount: number, from: any, wid: number, at: THREE.Vector3, head: boolean, env = false) {
    if (b.dead || this.ended || this.countdown > 0 || b.god || b.finVictim || (this.fin && b === this.player)) return;
    if (this.cfg.net && !this.applyNet) {
      if (from?.netGhost) return;
      if (b.netGhost) { if (!env && from) { this.cfg.net.link.send({ t: 'hit', to: b.nid, from: from.nid, amt: amount, wid, head }); this.hitAt = from === this.player ? performance.now() : this.hitAt; this.headHit = head; } return; }
    }
    if (b.vehicle && this.veh && !env) { this.veh.hurt(b.vehicle, amount, from, wid, at); return; }
    if (b.dashT > 0 && from !== b) amount *= 0.5;
    const soak = Math.min(b.armor, amount * 0.66); b.armor -= soak; b.hp -= amount - soak;
    if (b === this.player && !env) { this.hurt = Math.min(1, this.hurt + amount / 45); if (from !== b) this.hurtDir = Math.atan2(at.x - b.pos.x, at.z - b.pos.z) + b.yaw + Math.PI; if (Math.random() < 0.5) audio.play('hit', { volume: 0.3, rate: 1.3, throttle: 0.12 }); }
    if (b === this.player && env) this.hurt = Math.min(1, this.hurt + amount / 30);
    if (from === this.player && b !== this.player) { this.hitAt = performance.now(); this.headHit = head; audio.play('pickup', { volume: head ? 0.4 : 0.22, rate: head ? 2.4 : 2, throttle: 0.04, jitter: 0 }); }
    if (b.isBot && from && from !== b) { b.ai.target = from; b.ai.seenAt = this.time; b.ai.lastSeen.copy(from.pos); }
    if (b.hp <= 0) this.kill(b, from ?? b, wid, head);
  }
  kill(b: any, by: any, wid: number, head: boolean) {
    if (this.cfg.net && b === this.player) this.cfg.net.link.send({ t: 'died', by: by?.nid, wid, head });
    if (this.cfg.net?.link.role === 'guest') { b.dead = RESPAWN; b.hp = 0; b.killer = by === b ? 'yourself' : by.name; b.burn = 0; this.fx.blood(this.chest(b), 4); this.dieAnim(b, wid); if (b === this.player) audio.play('playerDeath', { volume: 0.7 }); return; }
    b.dead = RESPAWN; b.hp = 0; b.deaths++; b.streak = 0; b.killer = by === b ? 'yourself' : by.name; b.burn = 0;
    if (by === b) b.frags -= 1; else { by.frags += 1; by.streak++; by.bestStreak = Math.max(by.bestStreak, by.streak); }
    this.fx.blood(this.chest(b), 4); this.fx.puff(this.chest(b), 0x5a0808, 1.6, 0.8, { additive: false, grow: 1.5, alpha: 0.8 });
    this.dieAnim(b, wid);
    audio.play(b === this.player ? 'playerDeath' : 'death', { volume: 0.7 * this.vol(b) });
    const you = by === this.player && b !== this.player ? 'killer' : b === this.player ? 'victim' : null;
    const item = { id: ++this.feedId, killer: by === b ? '' : by.name, victim: b.name, weapon: wid >= 1000 ? VEHICLE_WEAPON_NAMES[wid] ?? 'Vehicle' : wid >= 0 ? WEAPONS[wid].name : wid === -2 ? 'Execution' : 'Lava', you, head };
    this.emit({ type: 'feed', item }); this.cfg.net?.link.send({ t: 'feed', item, killer: by?.nid, victim: b.nid });
    if (by === this.player && b !== this.player) { this.killAt = performance.now(); const st = by.streak; if (st >= 3) this.emit({ type: 'toast', text: ['', '', '', 'KILLING SPREE', 'RAMPAGE', 'DOMINATING', 'UNSTOPPABLE', 'GODLIKE'][Math.min(7, st)] || 'GODLIKE', tone: 'good' }); }
    if (by.frags >= this.cfg.fragLimit) this.finish();
  }
  /** A random death animation; executions and missing clips just remove the body. */
  dieAnim(b: any, wid: number) {
    b.stun = 0; if (!b.char) return;
    // An execution already plays its own scripted death (the cut halves), so no regular death on top.
    if (wid === -2) { stopMove(b.char); b.char.root.visible = false; return; }
    if (!playMove(b.char, 'death')) b.char.root.visible = false;
  }
  /** F: a close-range kick that leaves the target (never the kicker) dizzy for 3 seconds. */
  kick(b: any) {
    if (b.dead || b.stun > 0 || (b.kickCd ?? 0) > 0 || this.fin || this.ended || this.countdown > 0) return;
    if (b === this.player && !this.active) return;
    b.kickCd = 0.9; if (b.char) playMove(b.char, 'kick', { speed: 1.3 });
    audio.play('sword', { volume: 0.35 * this.vol(b), rate: 1.3 });
    if (b === this.player) this.kickT = KICK_T;
    const fwd = this.aimDir(b, new THREE.Vector3()).setY(0).normalize();
    const hit = () => {
      if (b.dead || b.stun > 0) return; let best = null, bd = 2.6;
      for (const o of this.bodies) {
        if (o === b || o.dead || o.netGhost || o.remote || o.finVictim) continue; const d = o.pos.distanceTo(b.pos); const to = _a.copy(o.pos).sub(b.pos).setY(0).normalize();
        if (d < bd && to.dot(fwd) > 0.35 && Math.abs(o.pos.y - b.pos.y) < 1.4) { bd = d; best = o; }
      }
      if (!best) return;
      best.vel.addScaledVector(fwd, 9).setY(Math.max(best.vel.y, 3.5)); best.ground = false; best.stun = DAZE_T; best.kickCd = Math.max(best.kickCd ?? 0, DAZE_T + 0.8);
      this.fx.puff(this.chest(best, new THREE.Vector3()), 0xfff2a8, 0.7, 0.3, { grow: 1.6 }); audio.play('hit', { volume: 0.8 * this.vol(best), rate: 0.7 }); audio.thump?.(0.5);
      if (best === this.player) { this.shake = Math.max(this.shake, 0.4); this.emit({ type: 'toast', text: `${b.name} kicked you, you're dazed!`, tone: 'bad' }); }
      else if (b === this.player) this.emit({ type: 'toast', text: `${best.name} is dazed`, tone: 'good' });
      this.damage(best, 12, b, -1, best.pos, false);
    };
    setTimeout(hit, b === this.player ? 120 : 320);
  }
  /** Stars over a dazed head. */
  dizzyFx(b: any, dt: number) { if (Math.random() < dt * 10) { const a = this.time * 7 + Math.random(); this.fx.puff(_a.set(b.pos.x + Math.sin(a) * 0.35, b.pos.y + 2.05, b.pos.z + Math.cos(a) * 0.35), 0xffe066, 0.18, 0.35, { vy: 0.2 }); } }
  /** Ends a finished jump or kick so walking takes over again. */
  tickMove(c: any) { if (c?.move && c.moveKind !== 'death' && !c.move.isRunning()) { c.move.fadeOut(0.2); c.move = null; c.moveKind = null; } return c?.move ? 0.1 : 1; }
  respawn(b: any, first = false) {
    const others = this.bodies.filter(o => o !== b && !o.dead); let best = this.level.spawns[0], bd = -1;
    for (const s of this.level.spawns) { const d = others.length ? Math.min(...others.map(o => o.pos.distanceTo(s))) : 999; const sc = d + Math.random() * 12; if (sc > bd) { bd = sc; best = s; } }
    b.pos.copy(best ?? new THREE.Vector3()); b.vel.set(0, 0, 0); b.hp = 100; b.armor = 0; b.quad = 0; b.haste = 0; b.dead = 0; b.dashT = 0; b.cool = 0.4; b.burn = 0; b.slow = 0; b.reloadT = 0; b.burst = 0; b.stun = 0;
    if (b.char) stopMove(b.char);
    if (!first) this.loadout(b);
    b.yaw = Math.atan2(best.x, best.z); b.pitch = 0;
    if (b === this.player) { this.zoom = false; this.setViewWeapon(); }
    else { b.char.root.visible = true; b.ai.path = []; b.ai.target = null; this.botGun(b); }
  }

  // ================================================================ pickups
  updatePickups(dt: number) {
    for (const pk of this.pickups) {
      pk.icon.rotation.y += dt * 1.2; pk.icon.position.y = 0.35 + Math.sin(this.time * 2 + pk.phase) * 0.1;
      if (!pk.active) { if ((pk.timer -= dt) <= 0) { pk.active = true; pk.icon.visible = true; pk.halo.material.opacity = 0.7; if (pk.kind === 'weapon') this.rollWeapon(pk); } continue; }
      for (const b of this.bodies) {
        if (b.netGhost) continue;
        if (b.dead || Math.hypot(b.pos.x - pk.pos.x, b.pos.z - pk.pos.z) > 1.3 || Math.abs(b.pos.y - pk.pos.y) > 1.6) continue;
        if (!this.grab(b, pk)) continue;
        pk.active = false; pk.timer = PICK[pk.kind].respawn; pk.icon.visible = false; pk.halo.material.opacity = 0.12; this.cfg.net?.link.send({ t: 'pick', i: this.pickups.indexOf(pk) }); break;
      }
    }
  }
  grab(b: any, pk: any) {
    const k = pk.kind as Kind; let msg = PICK[k].label;
    if (k === 'health') { if (b.hp >= 100) return false; b.hp = Math.min(100, b.hp + 25); }
    else if (k === 'mega') { if (b.hp >= 200) return false; b.hp = Math.min(200, b.hp + 100); }
    else if (k === 'armor') { if (b.armor >= 150) return false; b.armor = Math.min(150, b.armor + 50); }
    else if (k === 'ammo') { let need = false; for (const id of b.inv) { const w = WEAPONS[id], a = b.ammo[id]; if (a.reserve < w.reserve) { need = true; a.reserve = Math.min(w.reserve * 2, a.reserve + Math.ceil(w.reserve * 0.5)); } } if (!need) return false; }
    else if (k === 'quad') b.quad = 20;
    else if (k === 'haste') b.haste = 15;
    else if (k === 'weapon') { const isNew = this.give(b, pk.weapon); msg = (isNew ? '' : 'Ammo: ') + WEAPONS[pk.weapon].name; if (isNew) { this.select(b, b.inv.length - 1); } }
    if (b === this.player) { audio.play('pickup', { volume: 0.7, throttle: 0 }); this.emit({ type: 'toast', text: msg, tone: k === 'quad' || k === 'mega' ? 'good' : 'info' }); }
    else if (k === 'quad' || k === 'mega') this.emit({ type: 'toast', text: `${b.name} took ${PICK[k].label}`, tone: 'bad' });
    return true;
  }

  // ================================================================ player
  sprinting = false;
  updatePlayer(dt: number) {
    const p = this.player;
    if (p.dead) { if ((p.dead -= dt) <= 0) this.respawn(p); return; }
    if (this.fin) return;
    if (p.vehicle && this.veh) { p.quad = Math.max(0, p.quad - dt); p.haste = Math.max(0, p.haste - dt); p.invis = Math.max(0, (p.invis || 0) - dt); p.dbl = Math.max(0, (p.dbl || 0) - dt); this.veh.drive(p, dt); this.fireEdge = false; return; }
    const k = this.keys; const sprint = !!(k.ShiftLeft || k.ShiftRight) && (k.KeyW || k.ArrowUp) && !this.zoom && !this.firing;
    this.sprinting = !!sprint;
    const w = this.cw(p);
    p.kickCd = Math.max(0, (p.kickCd ?? 0) - dt); this.kickT = Math.max(0, (this.kickT ?? 0) - dt);
    const dazed = p.stun > 0; if (dazed) { p.stun -= dt; p.yaw += Math.sin(this.time * 2.3) * dt * 0.9; p.pitch += Math.cos(this.time * 1.7) * dt * 0.4; }
    const speed = (dazed ? 0.35 : 1) * 7.2 * w.move * (sprint ? 1.5 : 1) * (p.haste > 0 ? 1.35 : 1) * (p.speedMul || 1) * (p.slow > 0 ? 0.55 : 1) * (this.zoom ? 0.7 : 1);
    this.steer(p, this.wishDir(p), dt, speed);
    p.quad = Math.max(0, p.quad - dt); p.haste = Math.max(0, p.haste - dt); p.slow = Math.max(0, p.slow - dt); p.invis = Math.max(0, (p.invis || 0) - dt); p.dbl = Math.max(0, (p.dbl || 0) - dt);
    if (p.noReload) { const wi = this.cw(p), a = p.ammo[wi.id]; if (a && a.mag < wi.mag && a.reserve > 0) { const take = Math.min(wi.mag - a.mag, a.reserve); a.mag += take; a.reserve -= take; p.reloadT = 0; } }
    if (p.infAmmo) for (const id of p.inv) { const wi = WEAPONS[id], a = p.ammo[id]; a.reserve = wi.reserve * 2; if (p.reloadT <= 0) a.mag = wi.mag; }
    this.burnTick(p, dt);
    if (this.switchT > 0) { this.switchT = Math.max(0, this.switchT - dt * 3); this.fireEdge = false; return; }
    if (dazed) { this.fireEdge = false; return; }
    this.tryFire(p, dt, this.firing, this.fireEdge); this.fireEdge = false;
    if (this.zoom && p.reloadT > 0) this.zoom = false;
  }
  burnTick(b: any, dt: number) { if (b.burn > 0) { b.burn -= dt; this.damage(b, 9 * dt, b.burnBy ?? b, -1, b.pos, false, true); if (Math.random() < dt * 12) this.fx.puff(_a.copy(b.pos).setY(b.pos.y + 0.5 + Math.random()), 0xff6a1a, 0.6, 0.35, { grow: 1.5, vy: 1.5 }); } }

  // ================================================================ bots
  botGun(b: any) {
    const id = b.inv[b.cur]; if (b.gunId === id || !b.char) return; b.gunId = id;
    this.gun(id).then(g => {
      if (b.gunId !== id) return; if (b.gunObj) b.char.root.remove(b.gunObj.obj);
      const obj = g.group.clone(); obj.position.set(-0.2, 1.28, 0.3); obj.scale.setScalar(1 / b.char.root.scale.x);
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fx.fire, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
      flash.material.color.setScalar(3); flash.position.copy(g.muzzle); flash.scale.setScalar(0.45); obj.add(flash);
      b.char.root.add(obj); b.gunObj = { obj, spr: flash, flashV: 0, set flash(v) { this.flashV = v; } };
    });
  }
  visibleEnemies(b: any) {
    const eye = this.eye(b); const out = [];
    for (const o of this.bodies) { if (o === b || o.dead || o.invis > 0) continue; const d = o.pos.distanceTo(b.pos); if (d > 140) continue;
      const ang = Math.abs(wrap(Math.atan2(-(o.pos.x - b.pos.x), -(o.pos.z - b.pos.z)) - b.yaw)); if (ang > 1.6 && d > 12 && b.ai.target !== o) continue;
      if (this.level.los(eye, this.chest(o, _c))) out.push({ o, d }); }
    return out.sort((p, q) => p.d - q.d);
  }
  bestWeapon(b: any, dist: number) {
    let best = b.cur, bs = -1;
    b.inv.forEach((id, i) => { const w = WEAPONS[id], a = b.ammo[id]; if (a.mag <= 0 && a.reserve <= 0) return; const fit = dist < 15 ? (w.cls === 'Shotgun' || w.fire === 'beam' ? 2 : 1) : dist > 50 ? (w.cls === 'Sniper' || w.cls === 'Marksman' ? 2 : w.cls === 'Shotgun' ? 0.2 : 1) : 1; const sc = fit * (1 + w.tier * 0.3) * (w.proj?.splash && dist < 6 ? 0.3 : 1); if (sc > bs) { bs = sc; best = i; } });
    return best;
  }
  updateBot(b: any, dt: number) {
    const ai = b.ai, S = b.skill, lv = this.level;
    if (b.dead) { b.char?.mixer.update(dt); if ((b.dead -= dt) <= 0) this.respawn(b); return; }
    b.kickCd = Math.max(0, (b.kickCd ?? 0) - dt);
    if (b.stun > 0) { b.stun -= dt; this.dizzyFx(b, dt); this.steer(b, _a.set(0, 0, 0), dt, 0); b.yaw += Math.sin(this.time * 5) * dt * 2.5; const c = b.char; c.root.position.copy(b.pos); c.root.rotation.set(Math.sin(this.time * 6) * 0.12, b.yaw + Math.PI, Math.cos(this.time * 4.5) * 0.12); const m = this.tickMove(c); c.run?.setEffectiveWeight(0); c.walk?.setEffectiveWeight(0); c.idle?.setEffectiveWeight(m); c.mixer.update(dt * 0.6); if (b.stun <= 0) c.root.rotation.set(0, b.yaw + Math.PI, 0); return; }
    if (b.finVictim) { b.vel.set(0, 0, 0); b.char.root.position.copy(b.pos); b.char.root.rotation.y = b.yaw + Math.PI; b.char.mixer.update(dt); return; }
    b.quad = Math.max(0, b.quad - dt); b.haste = Math.max(0, b.haste - dt); b.slow = Math.max(0, b.slow - dt); this.burnTick(b, dt);
    if ((ai.think -= dt) <= 0) {
      ai.think = 0.22 + Math.random() * 0.12;
      const vis = this.visibleEnemies(b); const t = vis[0]?.o ?? null;
      if (t) { if (ai.target !== t || this.time - ai.seenAt > 1) ai.reactAt = this.time + SKILL.react[S] * (0.7 + Math.random() * 0.6); ai.target = t; ai.seenAt = this.time; ai.lastSeen.copy(t.pos); }
      else if (ai.target && (ai.target.dead || this.time - ai.seenAt > 6)) ai.target = null;
      ai.visible = !!t;
      const err = SKILL.err[S]; ai.noise.set((Math.random() - 0.5) * err * 2, (Math.random() - 0.5) * err);
      if (Math.random() < 0.3) ai.strafe *= -1;
      const dist = ai.target ? ai.target.pos.distanceTo(b.pos) : 50; const bw = this.bestWeapon(b, dist); if (bw !== b.cur && Math.random() < 0.5) this.select(b, bw);
      const w = this.cw(b);
      // Items worth a detour
      let best = null, bs = 0;
      for (const pk of this.pickups) {
        if (!pk.active || !pk.reach) continue;
        const v = pk.kind === 'health' ? (b.hp < 100 ? (100 - b.hp) / 35 : 0) : pk.kind === 'mega' ? 2.6 : pk.kind === 'armor' ? (b.armor < 100 ? 1.2 : 0) : pk.kind === 'quad' ? 3 : pk.kind === 'haste' ? 0.8 : pk.kind === 'ammo' ? 0.4 : WEAPONS[pk.weapon]?.tier > w.tier ? 1.6 : 0.2;
        const sc = (v / (1 + pk.pos.distanceTo(b.pos) / 18)) * (ai.visible && b.hp > 50 ? 0.3 : 1); if (sc > bs) { bs = sc; best = pk; }
      }
      let goal;
      if (ai.visible && b.hp > 40 && bs < 0.7) {
        ai.mode = 'fight'; const want = w.cls === 'Shotgun' || w.fire === 'beam' ? 6 : w.cls === 'Sniper' || w.cls === 'Marksman' ? 35 : w.proj?.splash ? 16 : 14;
        const a = Math.atan2(b.pos.x - ai.target.pos.x, b.pos.z - ai.target.pos.z) + ai.strafe * 0.8; goal = new THREE.Vector3(ai.target.pos.x + Math.sin(a) * want, 0, ai.target.pos.z + Math.cos(a) * want);
      } else if (best && bs > 0.15) { ai.mode = 'item'; goal = best.pos; }
      else if (ai.target) { ai.mode = 'hunt'; goal = ai.lastSeen.clone(); }
      else { ai.mode = 'roam'; if (!ai.roam || ai.roam.distanceTo(b.pos) < 4 || Math.random() < 0.02) { const enemy = this.bodies.filter(o => o !== b && !o.dead); ai.roam = Math.random() < 0.6 && enemy.length ? enemy[Math.floor(Math.random() * enemy.length)].pos.clone() : lv.spots[Math.floor(Math.random() * lv.spots.length)]?.pos.clone() ?? new THREE.Vector3(); } goal = ai.roam; }
      if (!ai.goal || goal.distanceTo(ai.goal) > 3 || !ai.path.length) { ai.path = lv.path(b.pos, goal); ai.goal = goal.clone(); }
      if (b.pos.distanceTo(ai.lastPos) < 0.5 && ai.mode !== 'fight') { ai.stuck += 0.3; if (ai.stuck > 0.9) { this.jump(b); ai.strafe *= -1; ai.path = lv.path(b.pos, lv.randomFree()); ai.stuck = 0; } } else ai.stuck = 0;
      ai.lastPos.copy(b.pos);
      if (ai.visible && ai.target && !ai.target.netGhost && !ai.target.remote && ai.target.pos.distanceTo(b.pos) < 2.2 && Math.random() < 0.35 + S * 0.1) this.kick(b);
      if (ai.visible && b.ground && Math.random() < SKILL.jump[S]) { this.jump(b); if (S >= 3 && Math.random() < 0.5) setTimeout(() => this.jump(b), 250); }
    }
    while (ai.path.length && Math.hypot(ai.path[0].x - b.pos.x, ai.path[0].z - b.pos.z) < 1) ai.path.shift();
    const wish = ai.path.length ? _a.set(ai.path[0].x - b.pos.x, 0, ai.path[0].z - b.pos.z).normalize() : _a.set(0, 0, 0);
    if (ai.mode === 'fight' && ai.path.length < 2) wish.set(Math.cos(b.yaw) * ai.strafe, 0, -Math.sin(b.yaw) * ai.strafe);
    const w = this.cw(b);
    this.steer(b, wish.clone(), dt, 7 * 0.8 * (this.cfg.botSpeed || 1) * SKILL.speed[S] * w.move * (b.haste > 0 ? 1.3 : 1) * (b.slow > 0 ? 0.55 : 1));
    // Dodge when shot at
    if (ai.visible && ai.target && this.time - ai.target.lastShot < 0.25 && Math.random() < SKILL.dodge[S] * dt * 2.5) this.dash(b, new THREE.Vector3(Math.cos(b.yaw) * ai.strafe, 0, -Math.sin(b.yaw) * ai.strafe));
    // Aim with lead and drop compensation
    let ty = b.yaw, tp = 0; const eye = this.eye(b);
    if (ai.visible && ai.target) {
      const tc = this.chest(ai.target, _c); if (S >= 3 && Math.random() < 0.3) tc.y += 0.45;
      const dist = eye.distanceTo(tc); const spd = w.fire === 'proj' ? w.proj.speed : 1e4; const tt = dist / spd;
      const tgt = tc.clone().addScaledVector(ai.target.vel, tt * SKILL.lead[S]);
      if (w.fire === 'proj' && w.proj.grav) tgt.y += 0.5 * w.proj.grav * tt * tt;
      if (w.proj?.splash && !w.proj.homing) tgt.y -= 0.9;
      const d = tgt.sub(eye); ty = Math.atan2(-d.x, -d.z) + ai.noise.x; tp = Math.atan2(d.y, Math.hypot(d.x, d.z)) + ai.noise.y;
    } else { const v = b.vel; if (Math.hypot(v.x, v.z) > 0.5) ty = Math.atan2(-v.x, -v.z); }
    const turn = SKILL.turn[S] * dt; const dy = wrap(ty - b.yaw);
    b.yaw += THREE.MathUtils.clamp(dy, -turn, turn); b.pitch += THREE.MathUtils.clamp(tp - b.pitch, -turn, turn);
    const canShoot = ai.visible && ai.target && this.time > ai.reactAt && Math.abs(dy) < 0.15 && (w.fire !== 'beam' || ai.target.pos.distanceTo(b.pos) < w.range);
    const a = b.ammo[w.id]; if (a.mag <= 0 || (!ai.visible && a.mag < w.mag * 0.5)) this.reload(b);
    this.tryFire(b, dt, !!canShoot, !!canShoot && Math.random() < 0.5);
    // Model
    const c = b.char; c.root.position.copy(b.pos); c.root.rotation.y = b.yaw + Math.PI;
    const sp = Math.min(1, Math.hypot(b.vel.x, b.vel.z) / 7);
    const m = this.tickMove(c);
    c.run?.setEffectiveWeight((sp > 0.5 ? sp : 0) * m); c.walk?.setEffectiveWeight((sp <= 0.5 ? sp * 2 : 0) * m); c.idle?.setEffectiveWeight((1 - sp) * m);
    c.mixer.update(c.move ? dt : dt * (0.7 + sp * 0.6));
    if (b.gunObj) { b.gunObj.obj.rotation.set(-b.pitch, Math.PI, 0); b.gunObj.flashV *= Math.pow(0.00001, dt); b.gunObj.spr.material.opacity = b.gunObj.flashV; }
  }

  /** E near an enemy: leap, spin cut, kick. */
  tryFinisher() {
    const p = this.player; if (this.fin || p.dead || this.countdown > 0 || !this.active || this.ended) return;
    if (this.cfg.net) { this.emit({ type: 'toast', text: 'Executions are single-player only', tone: 'info' }); return; }
    if (!this.finClips || !this.meChar) { this.emit({ type: 'toast', text: 'Executions still loading…', tone: 'info' }); return; }
    const eye = this.eye(p), fwd = this.aimDir(p).setY(0).normalize(); let best = null, bd = 6.5;
    for (const o of this.bodies) { if (o === p || o.dead || !o.char || o.netGhost) continue; const d = o.pos.distanceTo(p.pos); const to = _a.copy(o.pos).sub(p.pos).setY(0).normalize();
      if (d < bd && to.dot(fwd) > 0.45 && Math.abs(o.pos.y - p.pos.y) < 2 && this.level.los(eye, this.chest(o, _c))) { bd = d; best = o; } }
    if (!best) { this.emit({ type: 'toast', text: 'Get closer to an enemy to execute', tone: 'info' }); return; }
    best.finVictim = true; this.zoom = false; this.firing = false;
    this.fin = new Finisher(this, this.meChar, best, this.finClips); this.gore.push(this.fin);
  }
  endFinisher() { this.fin = null; this.recoil = 0; this.switchT = 0.6; }

  // ================================================================ view
  async setViewWeapon(first = false) {
    const id = this.player.inv[this.player.cur]; if (id === this.vmId && !first) return; this.vmId = id;
    const g = await this.gun(id); if (this.vmId !== id) return;
    if (this.vm) this.vmCam.remove(this.vm.root);
    const root = new THREE.Group(); const obj = g.group.clone(); root.add(obj);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fx.fire, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    flash.material.color.setScalar(3.5); flash.position.copy(g.muzzle); flash.scale.setScalar(0.22); obj.add(flash);
    const w = WEAPONS[id]; const pistol = w.cls === 'Pistol';
    const base = new THREE.Vector3(pistol ? 0.16 : 0.17, pistol ? -0.17 : -0.19, pistol ? -0.36 : -0.3 - Math.max(0, g.length - 0.9) * 0.2);
    const ads = new THREE.Vector3(0, -(w.model.h * 0.5 + (w.model.optic && w.model.optic !== 'iron' ? 0.07 : 0.035)), pistol ? -0.3 : -0.26);
    root.position.copy(base); this.vmCam.add(root);
    this.vm = { root, obj, flash, base, ads, gun: { group: obj, muzzle: g.muzzle }, flash: 0 };
    Object.defineProperty(this.vm, 'flash', { set: v => { flash.material.opacity = v; }, get: () => flash.material.opacity, configurable: true });
  }
  /** The player's own right leg, built hip → knee → boot and posed in body space (yaw only), so a front kick reads
   *  as it would from your own eyes: the knee chambers up out of sight below, then the shin snaps out and the boot
   *  sole drives forward into the lower part of the view before retracting. */
  leg: THREE.Group | null = null; legKnee: THREE.Group | null = null; legThigh: THREE.Group | null = null;
  updateLeg() {
    if (!this.leg) {
      const hero = HEROES[this.cfg.hero % HEROES.length]; const root = new THREE.Group(); const thigh = new THREE.Group(); const knee = new THREE.Group();
      const cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(hero.tint).lerp(new THREE.Color(0x3a3f2a), 0.55), roughness: 0.88 });
      const leather = new THREE.MeshStandardMaterial({ color: 0x1f1b17, roughness: 0.5, metalness: 0.08 });
      const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.95 });
      const plate = new THREE.MeshStandardMaterial({ color: 0x2b2d27, roughness: 0.45, metalness: 0.35 });
      const th = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.46, 14), cloth); th.position.y = -0.23; thigh.add(th);
      knee.position.y = -0.46; thigh.add(knee);
      const kp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), plate); kp.position.set(0, 0, -0.06); kp.scale.set(1, 1.1, 0.6); knee.add(kp);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.42, 14), cloth); sh.position.y = -0.21; knee.add(sh);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.14, 14), leather); cuff.position.y = -0.38; knee.add(cuff);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.27), leather); foot.position.set(0, -0.47, -0.07); knee.add(foot);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 8), leather); toe.position.set(0, -0.475, -0.2); toe.scale.set(1, 0.85, 1.1); knee.add(toe);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.035, 0.33), rubber); sole.position.set(0, -0.535, -0.09); knee.add(sole);
      for (let i = 0; i < 4; i++) { const lace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.008, 0.012), rubber); lace.position.set(0, -0.41 + i * 0.035, -0.072); knee.add(lace); }
      root.add(thigh); thigh.position.set(0.13, -0.82, 0.04); root.visible = false; this.vmScene.add(root);
      this.leg = root; this.legThigh = thigh; this.legKnee = knee;
    }
    const u = this.kickT > 0 && !this.player.dead && !this.fin && !this.player.vehicle ? 1 - this.kickT / KICK_T : 0;
    const ease = (x: number) => x * x * (3 - 2 * x); let hip = 0, bend = 0;
    if (u <= 0) { hip = 0; bend = 0; }
    else if (u < 0.3) { const t = ease(u / 0.3); hip = 1.9 * t; bend = -2.1 * t; }            // chamber: knee up, shin folded
    else if (u < 0.5) { const t = ease((u - 0.3) / 0.2); hip = 1.9 - 0.05 * t; bend = -2.1 * (1 - t); } // snap: shin extends, sole forward
    else if (u < 0.65) { hip = 1.85; bend = 0; }                                               // impact hold
    else { const t = ease((u - 0.65) / 0.35); hip = 1.85 * (1 - t); bend = -1.4 * Math.sin(t * Math.PI); } // retract
    this.leg.visible = u > 0; this.leg.position.copy(this.vmCam.position); this.leg.rotation.set(0, this.player.yaw, 0);
    this.legThigh!.rotation.set(hip, 0, -0.06 * hip); this.legKnee!.rotation.set(bend, 0, 0);
  }
  updateCamera(dt: number) {
    if (this.fin) { if (this.vm) this.vm.root.visible = false; if (this.leg) this.leg.visible = false; return; }
    const p = this.player, cam = this.camera, w = this.cw(p);
    if (p.vehicle && this.veh) {
      this.veh.camera(cam, p); this.shake = Math.max(0, this.shake - dt * 2); cam.fov += (this.cfg.fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix();
      this.vmCam.position.copy(cam.position); this.vmCam.quaternion.copy(cam.quaternion); if (this.vm) this.vm.root.visible = false; if (this.leg) this.leg.visible = false; return;
    }
    this.eye(p, cam.position); const spd = Math.hypot(p.vel.x, p.vel.z); const moving = p.ground && spd > 1;
    if (moving && this.active) this.bob += dt * spd * 1.25;
    cam.position.y += moving ? Math.sin(this.bob) * 0.03 * Math.min(1.5, spd / 7) : 0;
    if (p.dead) cam.position.y = p.pos.y + 0.4;
    const daze = !p.dead && p.stun > 0 ? Math.min(1, p.stun) : 0;
    cam.rotation.set(p.pitch - (this.kickT > 0 ? Math.sin(this.kickT / KICK_T * Math.PI) * 0.2 : 0), p.yaw, p.dead ? 0.6 : -this.sway.x * 1.5 + Math.sin(this.time * 3.1) * 0.18 * daze);
    if (daze) cam.position.y += Math.sin(this.time * 4.3) * 0.06 * daze;
    if (this.shake > 0) { cam.position.x += (Math.random() - 0.5) * this.shake * 0.25; cam.position.y += (Math.random() - 0.5) * this.shake * 0.25; this.shake = Math.max(0, this.shake - dt * 2); }
    const scoped = this.zoom && w.scope; const targetFov = this.zoom ? this.cfg.fov * w.zoom : this.cfg.fov * (this.keys.ShiftLeft && spd > 9 ? 1.06 : 1);
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix();
    this.vmCam.position.copy(cam.position); this.vmCam.quaternion.copy(cam.quaternion);
    this.updateLeg();
    const vm = this.vm; if (!vm) return;
    vm.root.visible = !p.dead && !scoped;
    this.recoil = Math.max(0, this.recoil - dt * 7); this.sway.multiplyScalar(Math.pow(0.002, dt));
    const adsK = this.zoom && !scoped ? 1 : 0; const target = _a.copy(vm.base).lerp(vm.ads, adsK);
    const reload = p.reloadT > 0 ? Math.sin(Math.min(1, 1 - p.reloadT / w.reload) * Math.PI) : 0;
    target.x += Math.cos(this.bob * 0.5) * 0.012 * (1 - adsK) - this.sway.x * 0.6; target.y += Math.abs(Math.sin(this.bob * 0.5)) * 0.012 * (1 - adsK) + this.sway.y * 0.6 - reload * 0.12 - this.switchT * 0.25;
    target.z += this.recoil * 0.05;
    vm.root.position.lerp(target, Math.min(1, dt * 18));
    vm.root.rotation.set(this.recoil * 0.1 + reload * 0.6 - this.switchT * 0.8, this.sway.x * 2, -reload * 0.4 + this.sway.x * 2);
    vm.flash = vm.flash * Math.pow(0.00001, dt);
  }

  // ================================================================ world updates
  byNid(id: string) { return this.bodies.find(b => b.nid === id); }
  netInit() {
    const link = this.cfg.net.link;
    link.onClose = () => { if (this.ended) return; this.peerGone = true; const r = this.bodies.find(b => b.remote); if (r) { r.dead = 1e9; if (r.char) r.char.root.visible = false; } this.emit({ type: 'toast', text: 'Your friend disconnected', tone: 'bad' }); };
    this.cleanup.push(link.on((m: any) => this.onNet(m)));
  }
  onNet(m: any) {
    const host = this.cfg.net.link.role === 'host';
    if (m.t === 'me') { const b = this.bodies.find(x => x.remote); if (b) this.applyState(b, m); }
    else if (m.t === 'bots' && !host) { for (const st of m.s) { const b = this.byNid(st.id); if (b) this.applyState(b, st); } }
    else if (m.t === 'score' && !host) {
      for (const [id, f, d] of m.s) { const b = this.byNid(id); if (b) { b.frags = f; b.deaths = d; } }
      this.timeLeft = m.time; m.pk?.forEach((on: number, i: number) => { const pk = this.pickups[i]; if (pk && pk.active !== !!on) { pk.active = !!on; pk.icon.visible = !!on; pk.halo.material.opacity = on ? 0.7 : 0.12; pk.timer = 99; } });
    }
    else if (m.t === 'hit') { const to = this.byNid(m.to), from = this.byNid(m.from); if (to && (to === this.player || (host && to.isBot))) { this.applyNet = true; this.damage(to, m.amt, from ?? to, m.wid, to.pos, m.head); this.applyNet = false; } }
    else if (m.t === 'died' && host) { const b = this.bodies.find(x => x.remote), by = this.byNid(m.by) ?? b; if (b && !b.dead) { b.hp = 0; this.kill(b, by, m.wid, m.head); } }
    else if (m.t === 'feed' && !host) { const you = m.killer === this.player.nid && m.victim !== this.player.nid ? 'killer' : m.victim === this.player.nid ? 'victim' : null; this.emit({ type: 'feed', item: { ...m.item, you } }); if (you === 'killer') this.killAt = performance.now(); }
    else if (m.t === 'fire') { const b = this.byNid(m.id); if (b?.netGhost && !b.dead) { b.yaw = m.y; b.pitch = m.p; if (b.inv[b.cur] !== m.w) { b.inv = [m.w]; b.cur = 0; b.ammo[m.w] = { mag: 1, reserve: 0 }; this.botGun(b); } this.fire(b, WEAPONS[m.w]); if (b.gunObj) b.gunObj.flashV = 1; } }
    else if (m.t === 'pick' && host) { const pk = this.pickups[m.i]; if (pk?.active) { pk.active = false; pk.timer = PICK[pk.kind].respawn; pk.icon.visible = false; pk.halo.material.opacity = 0.12; } }
    else if (m.t === 'end' && !host) { this.netEnd = true; this.finish(); }
  }
  stateOf(b: any) { return { id: b.nid, x: +b.pos.x.toFixed(2), y: +b.pos.y.toFixed(2), z: +b.pos.z.toFixed(2), yw: +b.yaw.toFixed(3), pt: +b.pitch.toFixed(3), w: b.inv[b.cur] ?? 0, hp: Math.ceil(b.hp), d: b.dead > 0 ? 1 : 0, iv: b.invis > 0 ? 1 : 0 }; }
  applyState(b: any, st: any) {
    b.netPos ??= new THREE.Vector3(); b.netPos.set(st.x, st.y, st.z); b.netYaw = st.yw; b.pitch = st.pt; b.hp = st.hp; b.invis = st.iv ? 1 : 0;
    if (st.d && !b.dead) { b.dead = 1; this.dieAnim(b, -1); }
    else if (!st.d && b.dead) { b.dead = 0; b.pos.copy(b.netPos); if (b.char) { stopMove(b.char); b.char.root.visible = true; } }
    if (b.inv[b.cur] !== st.w) { b.inv = [st.w]; b.cur = 0; b.ammo[st.w] = { mag: 1, reserve: 0 }; this.botGun(b); }
  }
  updateGhost(b: any, dt: number) {
    if (b.dead) { b.char?.mixer.update(dt); return; }
    if (!b.char) return;
    const prev = _d.copy(b.pos); if (b.netPos) b.pos.lerp(b.netPos, Math.min(1, dt * 14));
    if (b.netYaw !== undefined) b.yaw += wrap(b.netYaw - b.yaw) * Math.min(1, dt * 14);
    b.vel.set((b.pos.x - prev.x) / Math.max(dt, 1e-3), 0, (b.pos.z - prev.z) / Math.max(dt, 1e-3));
    const c = b.char; c.root.position.copy(b.pos); c.root.rotation.y = b.yaw + Math.PI; c.root.visible = !(b.invis > 0 && b.remote);
    const sp = Math.min(1, Math.hypot(b.vel.x, b.vel.z) / 7);
    c.run?.setEffectiveWeight(sp > 0.5 ? sp : 0); c.walk?.setEffectiveWeight(sp <= 0.5 ? sp * 2 : 0); c.idle?.setEffectiveWeight(1 - sp); c.mixer.update(dt * (0.7 + sp * 0.6));
    if (b.gunObj) { b.gunObj.obj.rotation.set(-b.pitch, Math.PI, 0); b.gunObj.flashV *= Math.pow(0.00001, dt); b.gunObj.spr.material.opacity = b.gunObj.flashV; }
  }
  netTick(dt: number) {
    const link = this.cfg.net.link; if (this.peerGone) return;
    if ((this.netT -= dt) <= 0) {
      this.netT = 0.05; link.send({ t: 'me', ...this.stateOf(this.player) });
      if (link.role === 'host') link.send({ t: 'bots', s: this.bodies.filter(b => b.isBot).map(b => this.stateOf(b)) });
    }
    if (link.role === 'host' && (this.scoreT -= dt) <= 0) {
      this.scoreT = 0.5; link.send({ t: 'score', time: this.timeLeft, s: this.bodies.map(b => [b.nid, b.frags, b.deaths]), pk: this.pickups.map(pk => (pk.active ? 1 : 0)) });
    }
  }
  thumbFor(id: number) {
    const u = this.thumbUrls[id]; if (u || this.thumbPending.has(id)) return u ?? ''; this.thumbPending.add(id);
    this.gun(id).then(g => { this.thumbUrls[id] = (this.thumbs ??= new Thumbs()).gun(g.group); }).catch(() => {});
    return '';
  }
  cheat(id: string) {
    const p = this.player; if (!p || this.ended) return; let msg = '';
    if (id === 'god') { p.god = !p.god; msg = p.god ? 'God mode on' : 'God mode off'; }
    else if (id === 'weapons') { p.maxInv = WEAPONS.length; for (const w of WEAPONS) this.give(p, w.id); msg = 'All weapons'; }
    else if (id === 'ammo') { p.infAmmo = !p.infAmmo; msg = p.infAmmo ? 'Full ammo' : 'Full ammo off'; }
    else if (id === 'armor') { p.armor = 200; msg = 'Mega armor 200%'; }
    else if (id === 'kit') { p.maxInv = WEAPONS.length; for (const w of WEAPONS) this.give(p, w.id); p.infAmmo = true; p.armor = 200; msg = 'Weapons, ammo and armor'; }
    else if (id === 'invis') { p.invis = (p.invis || 0) + 60; for (const b of this.bodies) if (b.ai?.target === p) b.ai.target = null; msg = `Invisible for ${Math.ceil(p.invis)}s`; }
    else if (id === 'visor') { p.visor = !p.visor; const L = this.map.light; this.renderer.toneMappingExposure = L.exposure * (p.visor ? 3 : 1); if (this.scene.fog) this.scene.fog.density = L.fogD * (p.visor ? 0.3 : 1); msg = p.visor ? 'Light amplification visor' : 'Visor off'; }
    else if (id === 'dbl') { p.dbl = (p.dbl || 0) + 60; msg = `Double damage ${Math.ceil(p.dbl)}s`; }
    else if (id === 'speed') { p.speedMul = (p.speedMul || 1) * 1.25; msg = `Speed x${p.speedMul.toFixed(2)}`; }
    else if (id === 'moon') { p.moon = !p.moon; msg = p.moon ? 'Moon jump: keep jumping to climb higher' : 'Moon jump off'; }
    else if (id === 'quad') { p.quad += 30; msg = 'Quad damage'; }
    else if (id === 'noreload') { p.noReload = !p.noReload; msg = p.noReload ? 'Never reload' : 'Never reload off'; }
    else if (id === 'fast' || id === 'fast4' || id === 'fast8') { const m = id === 'fast' ? 2 : id === 'fast4' ? 4 : 8; p.fireMul = p.fireMul === m ? 1 : m; msg = p.fireMul > 1 ? `${p.fireMul}x weapon speed` : 'Weapon speed normal'; }
    else if (id === 'dmg8') { p.dmg8 = !p.dmg8; msg = p.dmg8 ? '8x weapon damage' : 'Weapon damage normal'; }
    else if (id === 'all') {
      p.god = true; p.maxInv = WEAPONS.length; for (const w of WEAPONS) this.give(p, w.id); p.infAmmo = true; p.armor = 200; p.invis = Math.max(p.invis || 0, 60); for (const b of this.bodies) if (b.ai?.target === p) b.ai.target = null;
      if (!p.visor) { p.visor = true; const L = this.map.light; this.renderer.toneMappingExposure = L.exposure * 3; if (this.scene.fog) this.scene.fog.density = L.fogD * 0.3; }
      p.dbl = Math.max(p.dbl || 0, 60); p.speedMul = Math.max(p.speedMul || 1, 1.25); p.moon = true; p.quad = Math.max(p.quad, 30); p.noReload = true; p.fireMul = 8; p.dmg8 = true; msg = 'All cheats active';
    }
    audio.play('pickup', { volume: 0.7, throttle: 0 }); this.emit({ type: 'toast', text: msg, tone: 'good' });
  }
  updateLights() {
    const cam = this.camera.position; const lamps = this.level.lamps; if (!lamps.length) return;
    const sorted = lamps.map(l => ({ l, d: l.pos.distanceToSquared(cam) })).sort((a, b) => a.d - b.d);
    this.lightPool.forEach((pl, i) => { const s = sorted[i]; if (!s) { pl.intensity = 0; return; } pl.position.copy(s.l.pos); pl.color.set(s.l.color); pl.intensity = s.l.i * (this.map.indoor ? 60 : 30); });
  }
  makeWeather() {
    const kind = this.map.weather; if (kind === 'none') return null; const n = kind === 'rain' ? 4000 : kind === 'snow' ? 3000 : 900;
    const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 70, Math.random() * 30, (Math.random() - 0.5) * 70], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const col = kind === 'embers' ? 0xff7a2a : kind === 'fireflies' ? 0xd9f99d : kind === 'dust' ? 0xd8c4a0 : kind === 'rain' ? 0xa0b4c8 : 0xffffff;
    const m = new THREE.PointsMaterial({ color: new THREE.Color(col).multiplyScalar(kind === 'embers' || kind === 'fireflies' ? 3 : 1), size: kind === 'rain' ? 0.05 : kind === 'snow' ? 0.09 : 0.07, transparent: true, opacity: kind === 'dust' ? 0.35 : 0.85, depthWrite: false, toneMapped: !(kind === 'embers' || kind === 'fireflies'), blending: kind === 'embers' || kind === 'fireflies' ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; this.scene.add(pts);
    return { pts, kind, fall: kind === 'rain' ? 22 : kind === 'snow' ? 1.6 : kind === 'embers' ? -1.2 : 0.2 };
  }
  updateWeather(dt: number) {
    const w = this.weather; if (!w) return; const p = w.pts.geometry.attributes.position; const c = this.camera.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i) - w.fall * dt, z = p.getZ(i);
      if (w.kind !== 'rain') { x += Math.sin(this.time * 0.7 + i) * dt * 0.4; z += Math.cos(this.time * 0.5 + i * 1.3) * dt * 0.4; }
      if (y < 0) y += 30; if (y > 30) y -= 30;
      if (x - c.x > 35) x -= 70; if (c.x - x > 35) x += 70; if (z - c.z > 35) z -= 70; if (c.z - z > 35) z += 70;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true; w.pts.position.y = Math.floor(c.y / 30) * 30;
  }
  drawMinimap(canvas: HTMLCanvasElement | null) {
    if (!canvas || !this.mapCanvas || !this.player) return; const ctx = canvas.getContext('2d'); if (!ctx) return;
    const W = canvas.width, view = 90; const k = W / view; const p = this.player.pos; const mm = this.minimap;
    ctx.save(); ctx.clearRect(0, 0, W, W); ctx.fillStyle = 'rgba(8,9,11,0.85)'; ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2); ctx.rotate(this.player.yaw); ctx.scale(k / mm.scale, k / mm.scale);
    ctx.translate(-(p.x + mm.offset) * mm.scale, -(p.z + mm.offset) * mm.scale); ctx.globalAlpha = 0.95; ctx.drawImage(this.mapCanvas, 0, 0); ctx.globalAlpha = 1;
    const dot = (x: number, z: number, r: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc((x + mm.offset) * mm.scale, (z + mm.offset) * mm.scale, r * mm.scale / k, 0, 6.28); ctx.fill(); };
    for (const pk of this.pickups) if (pk.active && (pk.kind === 'mega' || pk.kind === 'quad' || pk.kind === 'armor')) dot(pk.pos.x, pk.pos.z, 3, pk.kind === 'quad' ? '#c084fc' : pk.kind === 'mega' ? '#38bdf8' : '#facc15');
    for (const b of this.bodies) { if (b === this.player || b.dead) continue; const recent = this.time - b.lastShot < 2.5; const d = b.pos.distanceTo(p); if (d > 60 && !recent) continue; dot(b.pos.x, b.pos.z, 4.5, '#0b0b0c'); dot(b.pos.x, b.pos.z, 3.5, recent ? '#ef4444' : b.color); }
    ctx.restore();
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0b0b0c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '600 12px Oswald, sans-serif'; ctx.textAlign = 'center'; ctx.rotate(this.player.yaw); ctx.fillText('N', 0, -W / 2 + 14); ctx.restore();
  }

  // ================================================================ loop
  minimapCanvas: HTMLCanvasElement | null = null;
  loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.clock.update(); const real = Math.min(0.05, this.clock.getDelta()); const fin = this.fin;
    const dt = fin && this.active ? real * fin.timeScale() : real;
    if (fin && this.active) { fin.update(real); if (fin.done) this.endFinisher(); }
    if (this.active && !this.ended) this.tick(dt);
    this.gore = this.gore.filter(g => g.updateGibs(dt));
    if (this.sun) { const c = this.player.pos; const d = this.map.light.sunDir; const snap = 4; const sx = Math.round(c.x / snap) * snap, sz = Math.round(c.z / snap) * snap; this.sun.position.set(sx + d[0] * 2, d[1] * 2, sz + d[2] * 2); this.sun.target.position.set(sx, 0, sz); const key = sx + ',' + sz; if (key !== this.lastSnap || ++this.frameN % this.shadowEvery === 0) { this.sun.shadow.needsUpdate = true; this.lastSnap = key; } }
    for (const m of this.level.lavaMats) { m.emissiveIntensity = 2 + Math.sin(this.time * 2) * 0.4; if (m.emissiveMap) m.emissiveMap.offset.set(this.time * 0.01, this.time * 0.006); }
    for (const a of this.level.animated) a.obj.rotation.z += dt * (a.spin || 1);
    this.updateCamera(dt); this.fx.update(dt); this.updateWeather(dt);
    if ((this.lightT -= dt) <= 0) { this.lightT = 0.25; this.updateLights(); }
    if ((this.mapT -= dt) <= 0) { this.mapT = 0.06; this.drawMinimap(this.minimapCanvas); }
    this.renderer.info.reset();
    if (this.lean) { const g = this.renderer; g.render(this.scene, this.camera); g.autoClear = false; g.clearDepth(); g.render(this.vmScene, this.vmCam); g.autoClear = true; } else this.composer.render();
    const now = performance.now(); if (!this.fpsT) this.fpsT = now; this.fpsN++; if (now - this.fpsT >= 500) { const i = this.renderer.info.render; const fps = Math.round(this.fpsN * 1000 / (now - this.fpsT)); this.perf = { fps, calls: i.calls, tris: i.triangles, scale: this.scale, lean: this.lean, gpu: this.gpu };
      const prev = this.scale; if (fps < 50 && this.scale > 0.5) this.scale = Math.max(0.5, this.scale - 0.1); else if (fps > 62 && this.scale < this.maxScale) this.scale = Math.min(this.maxScale, this.scale + 0.05);
      if (prev !== this.scale) { this.renderer.setPixelRatio(this.scale); this.composer?.setPixelRatio(this.scale); } this.fpsN = 0; this.fpsT = now; }
  };
  tick(dt: number) {
    this.time += dt;
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown); this.countdown -= dt;
      if (Math.ceil(this.countdown) !== before && this.countdown > 0) audio.play('pickup', { volume: 0.5, rate: 0.7, throttle: 0 });
      if (this.countdown <= 0) { this.emit({ type: 'toast', text: 'FIGHT!', tone: 'good' }); audio.play('roar', { volume: 0.6 }); }
      for (const b of this.bodies) if (b.char) { b.char.root.position.copy(b.pos); b.char.root.rotation.y = b.yaw + Math.PI; b.char.mixer.update(dt); }
      this.emitHud(dt); return;
    }
    this.timeLeft -= dt; if (this.timeLeft <= 0) { this.finish(); return; }
    this.updatePlayer(dt); for (const b of this.bodies) { if (b.netGhost) this.updateGhost(b, dt); else if (b.isBot) this.updateBot(b, dt); }
    if (this.cfg.net) this.netTick(dt);
    for (let i = 0; i < this.bodies.length; i++) for (let j = i + 1; j < this.bodies.length; j++) {
      const p = this.bodies[i], q = this.bodies[j]; if (p.dead || q.dead) continue;
      const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.8 && d > 0.001 && Math.abs(q.pos.y - p.pos.y) < 1.7) { const k = (0.8 - d) / 2 / d; p.pos.x -= dx * k; p.pos.z -= dz * k; q.pos.x += dx * k; q.pos.z += dz * k; }
    }
    this.updateShots(dt); this.updatePickups(dt); this.veh?.update(dt);
    this.hurt = Math.max(0, this.hurt - dt * 1.1); if (this.hurt === 0) this.hurtDir = null;
    this.emitHud(dt);
    if (this.scoreboard && (this.scoreT -= dt) <= 0) { this.scoreT = 0.5; this.emitScore(); }
  }
  rows(): ScoreRow[] { return this.bodies.map(b => ({ name: b.name, frags: b.frags, deaths: b.deaths, you: b === this.player, color: b.color, skill: b.skill })).sort((a, b) => b.frags - a.frags || a.deaths - b.deaths); }
  emitScore() { this.emit({ type: 'score', rows: this.rows() }); }
  emitHud(dt: number) {
    if ((this.hudT -= dt) > 0) return; this.hudT = 0.07;
    const p = this.player, w = this.cw(p), a = p.ammo[w.id] ?? { mag: 0, reserve: 0 }; const rows = this.rows(); const place = rows.findIndex(r => r.you) + 1;
    const leader = rows[0].you ? rows[1] : rows[0];
    this.emit({ type: 'hud', hud: {
      hp: Math.max(0, Math.ceil(p.hp)), armor: Math.ceil(p.armor), weapon: w.name, cls: w.cls, color: w.color, mag: a.mag, reserve: a.reserve, reload: p.reloadT > 0 ? 1 - p.reloadT / w.reload : 0,
      slots: p.inv.map((id, i) => ({ id, name: WEAPONS[id].name, active: i === p.cur, mag: p.ammo[id]?.mag ?? 0, reserve: p.ammo[id]?.reserve ?? 0, thumb: this.thumbFor(id) })), face: this.faceUrl, god: !!p.god, invis: p.invis || 0, dbl: p.dbl || 0, visor: !!p.visor, speedMul: p.speedMul || 1, infAmmo: !!p.infAmmo, frags: p.frags, place, players: rows.length, leader: leader?.name ?? '', leaderFrags: leader?.frags ?? 0,
      fragLimit: this.cfg.fragLimit, timeLeft: Math.max(0, this.timeLeft), quad: p.quad, haste: p.haste, dead: p.dead, killer: p.killer, hurt: this.hurt, hurtDir: this.hurtDir, hitAt: this.hitAt, killAt: this.killAt, head: this.headHit,
      zoom: this.zoom, scoped: this.zoom && w.scope, countdown: Math.max(0, this.countdown), spread: this.spreadOf(p, w), dash: p.dashCd <= 0 ? 1 : 1 - p.dashCd / 1.4, streak: p.streak, sprint: !!this.sprinting, ...(this.veh ? this.veh.hud(p) : { vehicle: null, vehiclePrompt: '' }),
    } });
  }
  finish() {
    if (this.ended || (this.cfg.net?.link.role === 'guest' && !this.netEnd)) return; this.ended = true; if (this.cfg.net?.link.role === 'host') this.cfg.net.link.send({ t: 'end' });
    const rows = this.rows(); const place = rows.findIndex(r => r.you) + 1; const you = rows[place - 1];
    audio.play(place === 1 ? 'bigBoom' : 'playerDeath', { volume: 0.7 });
    if (document.pointerLockElement) document.exitPointerLock(); this.active = false; audio.suspend(false);
    const skill = this.cfg.bots.length ? this.cfg.bots.reduce((s, b) => s + b.skill, 0) / this.cfg.bots.length : 0;
    this.emit({ type: 'end', rows, place, players: rows.length, you, bestStreak: this.player.bestStreak, skill, map: this.map.name });
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.cleanup.forEach(f => f());
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.scene.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose?.(); });
    this.scene.environment?.dispose?.(); (this.scene.background as any)?.dispose?.();
    this.renderer.dispose(); this.composer?.dispose?.(); this.thumbs?.dispose();
  }
}
