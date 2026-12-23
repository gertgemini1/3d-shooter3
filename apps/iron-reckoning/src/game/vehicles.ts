import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { audio, type SfxName } from './audio';

/** Vehicle models are CC0 (public domain) from mint.gg, stored in /assets/vehicles. Each faces +Z. */
type Muzzle = [number, number, number]; // fractions of the model's half-width, height, half-length
interface VWeapon { name: string; kind: 'gun' | 'proj' | 'bomb'; dmg: number; rpm?: number; cd?: number; spread?: number; color: string; sfx: SfxName; rate?: number; vol?: number; muzzles: Muzzle[]; salvo?: boolean;
  proj?: { speed: number; grav?: number; splash?: number; rocket?: boolean; homing?: number; size?: number } }
interface VDef { id: string; name: string; length: number; hp: number; speed: number; accel: number; turn: number; air?: boolean; hover?: boolean; takeoff?: number; cam: [number, number]; rad: number; hgt: number; weapons: VWeapon[] }

export const VEHICLES: VDef[] = [
  { id: 'motorcycle', name: 'Strike Bike', length: 2.3, hp: 260, speed: 30, accel: 18, turn: 2.4, cam: [6, 2.2], rad: 0.7, hgt: 1.4, weapons: [
    { name: 'Dual Gatling', kind: 'gun', dmg: 10, rpm: 1400, spread: 0.025, color: '#ffcf6a', sfx: 'shot', rate: 1.25, vol: 0.45, muzzles: [[-0.55, 0.55, 0.8], [0.55, 0.55, 0.8]] }] },
  { id: 'jeep', name: 'Gun Jeep', length: 4.6, hp: 600, speed: 24, accel: 12, turn: 1.7, cam: [9, 3.2], rad: 1.4, hgt: 2, weapons: [
    { name: 'Side Gun', kind: 'gun', dmg: 18, rpm: 650, spread: 0.02, color: '#ffd27a', sfx: 'shot', rate: 0.85, vol: 0.6, muzzles: [[1.05, 0.85, 0.15]] },
    { name: 'Rocket Launcher', kind: 'proj', dmg: 120, cd: 0.9, color: '#ff9a3c', sfx: 'blaster', rate: 0.7, muzzles: [[-0.3, 1.05, -0.3]], proj: { speed: 55, splash: 5, rocket: true, size: 0.12 } }] },
  { id: 'tank', name: 'Juggernaut Hover Tank', length: 8, hp: 1800, speed: 13, accel: 7, turn: 1.1, hover: true, cam: [14, 5], rad: 2.6, hgt: 2.8, weapons: [
    { name: 'Plasma Cannon', kind: 'proj', dmg: 200, cd: 1.4, color: '#7dd3fc', sfx: 'lazer', rate: 0.5, muzzles: [[0, 0.8, 1.05]], proj: { speed: 110, splash: 6, size: 0.35 } },
    { name: 'Chaingun', kind: 'gun', dmg: 15, rpm: 900, spread: 0.02, color: '#ffe08a', sfx: 'shot', rate: 0.9, vol: 0.6, muzzles: [[0.35, 0.7, 0.95]] },
    { name: 'Heat-Seeking Missiles', kind: 'proj', dmg: 140, cd: 1.0, salvo: true, color: '#fb923c', sfx: 'blaster', rate: 0.6, muzzles: [[-0.6, 0.95, 0.3], [0.6, 0.95, 0.3]], proj: { speed: 40, splash: 5, rocket: true, homing: 3.5, size: 0.14 } },
    { name: 'Siege Mortar', kind: 'proj', dmg: 170, cd: 2, color: '#fde047', sfx: 'shotgun', rate: 0.5, muzzles: [[0, 1, -0.3]], proj: { speed: 45, grav: 18, splash: 9, size: 0.3 } }] },
  { id: 'aircraft', name: 'Hornet Ultralight', length: 6, hp: 320, speed: 46, accel: 14, turn: 1.5, air: true, takeoff: 16, cam: [10, 3], rad: 1.6, hgt: 2, weapons: [
    { name: 'Machine Gun', kind: 'gun', dmg: 13, rpm: 1000, spread: 0.02, color: '#ffe08a', sfx: 'shot', rate: 1.1, vol: 0.5, muzzles: [[-0.2, 0.35, 0.95], [0.2, 0.35, 0.95]] },
    { name: 'Rocket Pods', kind: 'proj', dmg: 95, cd: 0.4, color: '#ff9a3c', sfx: 'blaster', rate: 0.8, muzzles: [[-0.7, 0.45, 0.3], [0.7, 0.45, 0.3]], proj: { speed: 70, splash: 4, rocket: true, size: 0.1 } }] },
  { id: 'bomber', name: 'Thunderhead Bomber', length: 22, hp: 2600, speed: 40, accel: 8, turn: 0.6, air: true, takeoff: 18, cam: [34, 9], rad: 5, hgt: 4, weapons: [
    { name: 'Bomb Bay', kind: 'bomb', dmg: 260, cd: 0.35, color: '#fb923c', sfx: 'pickup', rate: 0.4, muzzles: [[0, 0.15, 0]], proj: { speed: 0, grav: 22, splash: 10, size: 0.45 } },
    { name: 'Nose Turret', kind: 'gun', dmg: 16, rpm: 800, spread: 0.02, color: '#ffe08a', sfx: 'shot', rate: 0.8, vol: 0.6, muzzles: [[0, 0.45, 1.02]] },
    { name: 'Wing Rockets', kind: 'proj', dmg: 120, cd: 0.5, color: '#ff9a3c', sfx: 'blaster', rate: 0.7, muzzles: [[-0.4, 0.4, 0.2], [0.4, 0.4, 0.2]], proj: { speed: 65, splash: 5, rocket: true, size: 0.14 } },
    { name: 'Blockbuster Bomb', kind: 'bomb', dmg: 600, cd: 4, color: '#ef4444', sfx: 'pickup', rate: 0.3, muzzles: [[0, 0.15, 0]], proj: { speed: 0, grav: 26, splash: 18, size: 0.9 } }] },
];

/** Fake weapon records the arena's hitscan / projectile code understands. Ids from 1000 up. */
export const VEHICLE_WEAPON_NAMES: Record<number, string> = {};
const fakes = new Map<VWeapon, any>(); let nextId = 1000;
function fake(w: VWeapon) {
  let f = fakes.get(w); if (f) return f;
  const id = nextId++; VEHICLE_WEAPON_NAMES[id] = w.name;
  f = { id, name: w.name, cls: 'Vehicle', fire: w.kind === 'gun' ? 'hitscan' : 'proj', dmg: w.dmg, head: 1.3, range: 220, color: w.color, pellets: 1, model: { muzzle: '' },
    proj: w.proj ? { speed: w.proj.speed, grav: w.proj.grav ?? 0, splash: w.proj.splash ?? 0, rocket: !!w.proj.rocket, homing: w.proj.homing ?? 0, size: w.proj.size ?? 0.15 } : undefined };
  fakes.set(w, f); return f;
}
const GRAV = 24; const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const wrap = (a: number) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const fwd = (h: number, p = 0, out = new THREE.Vector3()) => out.set(-Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p));

export class Vehicles {
  list: any[] = [];
  constructor(public A: any) {}

  async load() {
    const loader = new GLTFLoader(); const L = this.A.level;
    await Promise.all(VEHICLES.map(async def => {
      const gltf = await loader.loadAsync(`/assets/vehicles/${def.id}.glb`).catch(() => null); if (!gltf) return;
      const model = gltf.scene; const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
      const k = def.length / size.z; model.scale.setScalar(k); model.position.set(-c.x * k, -box.min.y * k, -c.z * k);
      model.traverse((o: any) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const half = new THREE.Vector3(size.x * k / 2, size.y * k, size.z * k / 2);
      const obj = new THREE.Group(); obj.rotation.order = 'YXZ'; obj.add(model);
      const steel = new THREE.MeshStandardMaterial({ color: 0x23262a, metalness: 0.8, roughness: 0.35 });
      const blen = THREE.MathUtils.clamp(def.length * 0.12, 0.35, 1.8), brad = THREE.MathUtils.clamp(def.length * 0.012, 0.03, 0.14);
      for (const w of def.weapons) for (const m of w.muzzles) {
        if (w.kind === 'bomb') continue; const at = new THREE.Vector3(m[0] * half.x, m[1] * half.y, m[2] * half.z);
        const mesh = w.kind === 'gun' ? new THREE.Mesh(new THREE.CylinderGeometry(brad, brad * 1.2, blen, 10).rotateX(Math.PI / 2), steel) : new THREE.Mesh(new THREE.BoxGeometry(brad * 4, brad * 4, blen * 0.9), steel);
        mesh.position.copy(at).z -= blen * 0.4; mesh.castShadow = true; obj.add(mesh);
      }
      const spawn = this.findSpot(def.rad + 2); const h = Math.random() * Math.PI * 2;
      this.A.scene.add(obj);
      this.list.push({ def, obj, half, spawn, spawnH: h, pos: spawn.clone(), heading: h, pitch: 0, roll: 0, speed: 0, hp: def.hp, dead: false, respawnT: 0, driver: null, wi: 0, mi: 0, cool: 0,
        body: { pos: spawn.clone(), vel: new THREE.Vector3(), ground: true, jumps: 0, rad: def.rad, hgt: def.hgt } });
    }));
    void L;
  }
  findSpot(r: number) {
    const L = this.A.level;
    for (let t = 0; t < 60; t++) { const p = L.randomFree(); if (!L.query(p.x - r, p.x + r, p.z - r, p.z + r).some((b: any) => b.maxY > 0.3 && b.minY < 4)) return p.setY(0); }
    return L.randomFree();
  }
  box(v: any) { const p = v.pos, r = v.def.rad; return { minX: p.x - r, maxX: p.x + r, minY: p.y, maxY: p.y + v.def.hgt, minZ: p.z - r, maxZ: p.z + r }; }
  nearest(p: any) {
    let best: any = null, bd = Infinity;
    for (const v of this.list) { if (v.dead || v.driver) continue; const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); const reach = v.def.length * 0.55 + 2.5; if (d < reach && Math.abs(v.pos.y - p.pos.y) < 4 && d < bd) { bd = d; best = v; } }
    return best;
  }
  toggle(p: any) { if (p.vehicle) this.exit(p); else { const v = this.nearest(p); if (v) this.enter(p, v); } }
  enter(p: any, v: any) {
    p.vehicle = v; v.driver = p; p.yaw = v.heading; p.pitch = -0.12; p.stun = 0; this.A.zoom = false; this.A.firing = false;
    audio.play('pickup', { volume: 0.5, rate: 0.6 }); this.A.emit({ type: 'toast', text: `${v.def.name}: X to switch weapons, V to get out`, tone: 'info' });
  }
  exit(p: any) {
    const v = p.vehicle; if (!v) return; p.vehicle = null; v.driver = null; v.speed = v.def.air && v.pos.y > 1 ? v.speed : 0;
    const side = _v.set(Math.cos(v.heading), 0, -Math.sin(v.heading)); p.pos.copy(v.pos).addScaledVector(side, v.def.rad + 1); p.pos.y = v.pos.y + 0.2; p.vel.set(0, 0, 0); p.ground = false;
  }
  cycle(p: any) { const v = p.vehicle; if (!v) return; v.wi = (v.wi + 1) % v.def.weapons.length; v.cool = Math.max(v.cool, 0.2); audio.play('pickup', { volume: 0.3, rate: 0.9 }); }

  drive(p: any, dt: number) {
    const v = p.vehicle, d = v.def, k = this.A.keys; p.stun = 0;
    const throttle = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), steer = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const max = d.speed * (p.speedMul || 1) * (p.haste > 0 ? 1.2 : 1);
    if (d.air) this.fly(v, p, dt, throttle, steer, max); else this.roll(v, dt, throttle, steer, max);
    p.pos.copy(v.pos); p.vel.copy(v.body.vel); p.ground = true;
    const w = d.weapons[v.wi]; v.cool -= dt * (p.fireMul || 1);
    if (this.A.firing && v.cool <= 0 && this.A.countdown <= 0) { this.fire(v, p, w); v.cool = w.kind === 'gun' ? 60 / (w.rpm ?? 600) : w.cd ?? 1; }
  }
  roll(v: any, dt: number, throttle: number, steer: number, max: number) {
    const d = v.def, b = v.body;
    v.speed += throttle * d.accel * dt; if (!throttle) v.speed *= Math.pow(0.35, dt); v.speed = THREE.MathUtils.clamp(v.speed, -max * 0.4, max);
    const grip = d.hover ? 1 : Math.min(1, Math.abs(v.speed) / 4) * Math.sign(v.speed || 1);
    v.heading -= steer * d.turn * dt * grip;
    const f = fwd(v.heading, 0, _v); b.pos.copy(v.pos); const before = b.pos.clone();
    b.vel.x = f.x * v.speed; b.vel.z = f.z * v.speed; b.vel.y -= GRAV * dt; this.A.move(b, dt);
    const moved = Math.hypot(b.pos.x - before.x, b.pos.z - before.z); if (Math.abs(v.speed) > 3 && moved < Math.abs(v.speed) * dt * 0.4) v.speed *= 0.5;
    v.pos.copy(b.pos); v.pitch += (0 - v.pitch) * Math.min(1, dt * 4); v.roll += (steer * Math.min(1, Math.abs(v.speed) / max) * (d.id === 'motorcycle' ? 0.35 : 0.05) - v.roll) * Math.min(1, dt * 5);
  }
  fly(v: any, p: any, dt: number, throttle: number, steer: number, max: number) {
    const d = v.def, b = v.body; v.speed = THREE.MathUtils.clamp(v.speed + throttle * d.accel * dt, 0, max);
    const airborne = v.pos.y > 0.6;
    if (v.speed < d.takeoff! && !airborne) { this.roll(v, dt, throttle, steer, max); return; }
    v.heading += wrap(p.yaw - v.heading) * Math.min(1, d.turn * dt * 1.5) - steer * d.turn * dt * 0.6;
    let want = THREE.MathUtils.clamp(p.pitch, -0.8, 0.8); if (!airborne) want = Math.max(want, 0); if (v.speed < d.takeoff!) want = -0.5;
    v.pitch += (want - v.pitch) * Math.min(1, dt * 2);
    const dir = fwd(v.heading, v.pitch, _v); const step = v.speed * dt;
    const t = this.A.level.ray(_w.copy(v.pos).setY(v.pos.y + d.hgt * 0.4), dir, step + d.rad);
    if (t < step + d.rad) { if (v.speed > 15) this.hurt(v, d.hp * 0.3, p, -1, v.pos); v.speed *= 0.2; }
    else v.pos.addScaledVector(dir, step);
    if (v.speed < d.takeoff!) v.pos.y -= 6 * dt;
    if (v.pos.y < 0) { if (v.pitch < -0.35 && v.speed > 20) this.hurt(v, d.hp * 0.4, p, -1, v.pos); v.pos.y = 0; v.pitch = Math.max(0, v.pitch); }
    v.pos.y = Math.min(v.pos.y, 150); const H = this.A.level.H - 2; v.pos.x = THREE.MathUtils.clamp(v.pos.x, -H, H); v.pos.z = THREE.MathUtils.clamp(v.pos.z, -H, H);
    b.vel.copy(dir).multiplyScalar(v.speed); b.pos.copy(v.pos);
    v.roll += (THREE.MathUtils.clamp(wrap(p.yaw - v.heading) * 1.4 + steer * 0.5, -0.9, 0.9) - v.roll) * Math.min(1, dt * 3);
  }
  fire(v: any, p: any, w: VWeapon) {
    const A = this.A, f = fake(w); const k = (p.quad > 0 ? 4 : 1) * (p.dbl > 0 ? 2 : 1) * (p.dmg8 ? 8 : 1);
    const cam = A.camera.position.clone(); const dir = A.camera.getWorldDirection(new THREE.Vector3());
    const muzzles = w.salvo ? w.muzzles : [w.muzzles[v.mi++ % w.muzzles.length]];
    v.obj.updateWorldMatrix(true, false);
    for (const m of muzzles) {
      const mz = v.obj.localToWorld(new THREE.Vector3(m[0] * v.half.x, m[1] * v.half.y, m[2] * v.half.z));
      if (w.kind === 'gun') {
        const t = A.level.ray(cam, dir, 500); const d = cam.clone().addScaledVector(dir, t).sub(mz).normalize(); const s = w.spread ?? 0;
        d.x += (Math.random() - 0.5) * s; d.y += (Math.random() - 0.5) * s; d.z += (Math.random() - 0.5) * s; d.normalize();
        A.hitscan(p, f, mz, mz, d, k, 500); A.fx.puff(mz, 0xffc880, 0.35, 0.05, { grow: 1.2 });
      } else if (w.kind === 'proj') { A.spawnProj(p, f, mz, cam, dir, k); A.fx.puff(mz, 0xffa040, 0.6, 0.08, { grow: 1.4 }); }
      else {
        const mesh = new THREE.Mesh(A.projGeo, A.projMat(w.color, 'shell')); const s = w.proj!.size ?? 0.4; mesh.scale.set(s, s, s * 2); mesh.position.copy(mz); A.scene.add(mesh);
        A.shots.push({ mesh, pos: mz.clone(), vel: v.body.vel.clone().add(_u.set(0, -2, 0)), w: f, owner: p, dmg: w.dmg * k, age: 0, trail: 0, stuck: false, bounces: 0 });
      }
    }
    audio.play(w.sfx, { volume: w.vol ?? 0.8, rate: w.rate ?? 1, throttle: 0.03 }); A.shake = Math.max(A.shake, w.kind === 'gun' ? 0.03 : 0.12);
  }
  hurt(v: any, amount: number, from: any, wid: number, at: THREE.Vector3) {
    if (v.dead || v.driver?.god) return; v.hp -= amount;
    if (v.driver === this.A.player) { this.A.hurt = Math.min(1, this.A.hurt + amount / 200); if (from && from !== v.driver) this.A.hurtDir = Math.atan2(at.x - v.pos.x, at.z - v.pos.z) + this.A.player.yaw + Math.PI; }
    if (from === this.A.player && v.driver !== from) this.A.hitAt = performance.now();
    if (v.hp <= 0) this.destroy(v, from, wid);
  }
  destroy(v: any, from: any, wid: number) {
    const A = this.A; v.dead = true; v.respawnT = 30; v.obj.visible = false; const at = v.pos.clone().setY(v.pos.y + v.def.hgt * 0.5);
    A.fx.explosion(at, Math.max(4, v.def.rad * 2.5), 0xff7a2a); audio.play('bigBoom', { volume: 0.9 }); audio.play('explosion', { volume: 0.9 });
    A.shake = Math.max(A.shake, THREE.MathUtils.clamp(1 - at.distanceTo(A.player.pos) / 60, 0, 0.8));
    const drv = v.driver; if (drv) { this.exit(drv); A.damage(drv, 9999, from ?? drv, wid, at, false); }
  }
  update(dt: number) {
    for (const v of this.list) {
      if (v.dead) { if ((v.respawnT -= dt) <= 0) { Object.assign(v, { dead: false, hp: v.def.hp, speed: 0, pitch: 0, roll: 0, heading: v.spawnH }); v.pos.copy(v.spawn); v.obj.visible = true; } continue; }
      if (v.driver?.dead) this.exit(v.driver);
      if (!v.driver) {
        if (v.def.air && v.pos.y > 0) { v.pos.addScaledVector(fwd(v.heading, -0.4, _v), v.speed * dt); v.pos.y -= 12 * dt; if (v.pos.y <= 0) { v.pos.y = 0; if (v.speed > 15) this.hurt(v, v.def.hp, null, -1, v.pos); v.speed = 0; } }
        else if (Math.abs(v.speed) > 0.1) this.roll(v, dt, 0, 0, v.def.speed);
      }
      const bob = v.def.hover ? 0.45 + Math.sin(this.A.time * 2 + v.spawnH) * 0.08 : 0;
      v.obj.position.set(v.pos.x, v.pos.y + bob, v.pos.z); v.obj.rotation.set(-v.pitch, v.heading + Math.PI, -v.roll);
    }
  }
  /** Third-person chase camera aimed by the mouse; the crosshair is where vehicle weapons land. */
  camera(cam: THREE.PerspectiveCamera, p: any) {
    const v = p.vehicle, [dist, h] = v.def.cam; cam.rotation.set(p.pitch, p.yaw, 0);
    const target = _w.copy(v.pos).setY(v.pos.y + v.def.hgt * 0.8 + h * 0.4); const back = fwd(p.yaw, p.pitch, _v);
    cam.position.copy(target).addScaledVector(back, -dist); cam.position.y = Math.max(cam.position.y + h * 0.3, 0.6);
    if (this.A.shake > 0) { cam.position.x += (Math.random() - 0.5) * this.A.shake * 0.4; cam.position.y += (Math.random() - 0.5) * this.A.shake * 0.4; }
  }
  hud(p: any) {
    const v = p.vehicle;
    if (v) return { vehicle: { name: v.def.name, hp: Math.max(0, Math.ceil(v.hp)), max: v.def.hp, weapons: v.def.weapons.map((w: VWeapon) => w.name), idx: v.wi, speed: Math.round(Math.abs(v.speed) * 3.6), alt: v.def.air ? Math.round(v.pos.y) : null }, vehiclePrompt: '' };
    const n = !p.dead ? this.nearest(p) : null; return { vehicle: null, vehiclePrompt: n ? `Press V to take the ${n.def.name}` : '' };
  }
}
