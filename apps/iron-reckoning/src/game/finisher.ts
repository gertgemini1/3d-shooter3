// @ts-nocheck — cinematic 3-hit execution (leap, spin cut, kick)
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { audio } from './audio';
import { fitClip, rigMeta, stopMove } from './moves';

export const FIN_LEN = 5;
const T_LEAP = 1.3, T_CUT = 2.2, T_KICK_START = 3.0, T_KICK = 3.5, T_RETURN = 4.3;
let clipsP: Promise<Record<string, THREE.AnimationClip>> | null = null;

/** Mixamo clips, rotations only: root motion is driven by the game so the moves fit any map. */
export function loadFinisherClips() {
  clipsP ??= (async () => {
    const loader = new FBXLoader(); const out: Record<string, THREE.AnimationClip> = {};
    await Promise.all(['leap_attack', 'spin_attack', 'kick'].map(async n => {
      const g = await loader.loadAsync(`/assets/anims/${n}.fbx`); const c = g.animations[0];
      c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion')); c.name = 'fin_' + n; c.userData = { rig: rigMeta(g) }; out[n] = c;
    }));
    return out;
  })();
  return clipsP;
}

const ease = (u: number) => u * u * (3 - 2 * u);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Freeze a copy of the victim and cut it in two halves with clipping planes. */
function makeHalf(src: THREE.Object3D, cutY: number, upper: boolean) {
  const pivot = new THREE.Group(); const body = skClone(src); body.position.set(0, -cutY, 0); body.rotation.set(0, 0, 0); pivot.add(body);
  const local = new THREE.Plane(new THREE.Vector3(0, upper ? 1 : -1, 0), 0); const world = new THREE.Plane();
  body.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; o.material = o.material.clone(); o.material.clippingPlanes = [world]; o.material.clipShadows = true; o.material.side = THREE.DoubleSide; });
  return { pivot, local, world, vel: new THREE.Vector3(), spin: new THREE.Vector3(), age: 0, rest: false, bleed: 0 };
}

export class Finisher {
  t = 0; phase = 0; halves: any[] = []; gibs: any[] = []; dir = new THREE.Vector3(); side = new THREE.Vector3(); start = new THREE.Vector3(); end = new THREE.Vector3();
  camFrom = new THREE.Vector3(); quatFrom = new THREE.Quaternion(); actions: Record<string, THREE.AnimationAction> = {}; cut = false; kicked = false; done = false;

  constructor(public arena: any, public me: any, public victim: any, clips: Record<string, THREE.AnimationClip>) {
    const p = arena.player, v = victim;
    this.start.copy(p.pos); this.dir.copy(v.pos).sub(p.pos).setY(0).normalize(); this.side.set(this.dir.z, 0, -this.dir.x);
    this.end.copy(v.pos).addScaledVector(this.dir, -1.05); this.end.y = v.pos.y;
    v.yaw = Math.atan2(this.dir.x, this.dir.z); // face the attacker
    // The execution is the victim's death: no kick, jump or daze playing underneath it.
    v.stun = 0; v.vel.set(0, 0, 0); if (v.char) { stopMove(v.char); v.char.root.rotation.set(0, v.yaw + Math.PI, 0); }
    me.mixer.stopAllAction(); if (me.root.parent !== arena.scene) arena.scene.add(me.root); me.root.visible = true; me.root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    const speed = { leap_attack: clips.leap_attack.duration / T_LEAP, spin_attack: clips.spin_attack.duration / (T_KICK_START - T_LEAP), kick: clips.kick.duration / (T_RETURN - T_KICK_START) };
    for (const [n, c] of Object.entries(clips)) { const a = me.mixer.clipAction(fitClip(me, c)); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = speed[n]; this.actions[n] = a; }
    this.actions.leap_attack.reset().play();
    audio.play('sword', { volume: 0.6, rate: 0.8 });
  }
  /** World time runs slow from the cut-in to the end of the kick. */
  timeScale() { return this.t > T_LEAP && this.t < T_RETURN ? 0.3 : 1; }
  go(from: string, to: string) { this.actions[from].fadeOut(0.12); this.actions[to].reset().fadeIn(0.12).play(); }

  update(dt: number) {
    const a = this.arena, me = this.me, prev = this.t; this.t += dt; const t = this.t;
    if (prev < T_LEAP && t >= T_LEAP) { this.go('leap_attack', 'spin_attack'); audio.play('sword', { volume: 0.7, rate: 0.55 }); }
    if (prev < T_KICK_START && t >= T_KICK_START) this.go('spin_attack', 'kick');
    if (!this.cut && t >= T_CUT) this.doCut();
    if (this.cut && !this.kicked && t >= T_KICK) this.doKick();
    // Attacker body
    const yaw = Math.atan2(-this.dir.x, -this.dir.z);
    if (t < T_LEAP) { const u = ease(t / T_LEAP); _v.copy(this.start).lerp(this.end, u); _v.y = this.end.y; me.root.position.copy(_v); } else me.root.position.copy(this.end);
    me.root.position.y = this.end.y; me.root.rotation.set(0, Math.atan2(this.dir.x, this.dir.z), 0); me.mixer.update(dt);
    if (!this.cut && this.victim.char) { const c = this.victim.char; c.root.position.copy(this.victim.pos); c.root.rotation.y = this.victim.yaw + Math.PI; }
    this.camera(dt, yaw);
    if (t >= FIN_LEN) this.finish(yaw);
  }
  doCut() {
    this.cut = true; const v = this.victim, a = this.arena; const src = v.char.root; const k = src.scale.y || 1;
    const cutY = 1.05; src.updateMatrixWorld(true);
    for (const upper of [true, false]) {
      const h = makeHalf(src, cutY / k, upper); h.pivot.position.copy(v.pos).setY(v.pos.y + cutY); h.pivot.rotation.y = src.rotation.y; h.pivot.scale.copy(src.scale);
      if (upper) { h.vel.copy(this.side).multiplyScalar(1.2).addScaledVector(this.dir, 0.6).setY(2.5); h.spin.set(1.5, 0, 2.5); }
      else { h.vel.set(0, 0, 0); h.spin.set(0, 0, 0); h.hold = true; }
      a.scene.add(h.pivot); this.halves.push(h); this.gibs.push(h);
    }
    a.fx.blood(_v.copy(v.pos).setY(v.pos.y + cutY), 10); for (let i = 0; i < 6; i++) a.fx.puff(_v.copy(v.pos).setY(v.pos.y + cutY).addScaledVector(this.side, (Math.random() - 0.5) * 0.8), 0x6a0606, 0.6 + Math.random() * 0.8, 1.2, { additive: false, grow: 1.6, alpha: 0.85, vy: 1 });
    audio.play('hit', { volume: 0.9, rate: 0.6 }); audio.play('death', { volume: 0.7, rate: 0.8 }); a.shake = Math.max(a.shake, 0.35);
    v.finVictim = false; a.kill(v, a.player, -2, false);
  }
  doKick() {
    this.kicked = true; const low = this.halves[1]; if (!low) return; low.hold = false;
    low.vel.copy(this.dir).multiplyScalar(13).setY(6); low.spin.set(-9, 0, 3);
    this.arena.fx.blood(low.pivot.position, 6); audio.play('hit', { volume: 1, rate: 0.45 }); audio.thump?.(0.9); this.arena.shake = Math.max(this.arena.shake, 0.5);
  }
  camera(dt: number, yaw: number) {
    const a = this.arena, cam = a.camera, t = this.t, me = this.me.root.position, vic = _w.copy(this.victim.pos).setY(this.victim.pos.y + 1.1);
    const back = _v.copy(this.dir).negate();
    if (t < T_LEAP) {
      const u = ease(t / T_LEAP); cam.position.copy(me).addScaledVector(back, 2 + 2.5 * u).addScaledVector(this.side, 1.3).setY(me.y + 1.6 + 0.9 * u);
      cam.lookAt(me.x * 0.5 + vic.x * 0.5, me.y + 1.1, me.z * 0.5 + vic.z * 0.5);
    } else if (t < T_KICK_START) {
      const u = (t - T_LEAP) / (T_KICK_START - T_LEAP); const ang = Math.atan2(this.side.x, this.side.z) + u * 2.4;
      cam.position.set(vic.x + Math.sin(ang) * 2.1, vic.y + 0.3 - u * 0.2, vic.z + Math.cos(ang) * 2.1); cam.lookAt(vic.x, vic.y - 0.05, vic.z);
    } else if (t < T_RETURN) {
      const low = this.halves[1]?.pivot.position ?? vic; const u = (t - T_KICK_START) / (T_RETURN - T_KICK_START);
      cam.position.copy(me).addScaledVector(this.side, -3.4).addScaledVector(back, 0.8).setY(me.y + 1.2);
      cam.lookAt(vic.x + (low.x - vic.x) * u * 0.7, me.y + 0.8 + (low.y - me.y) * u * 0.4, vic.z + (low.z - vic.z) * u * 0.7);
      this.camFrom.copy(cam.position); this.quatFrom.copy(cam.quaternion);
    } else {
      const u = ease(Math.min(1, (t - T_RETURN) / (FIN_LEN - T_RETURN)));
      const eye = _v.set(this.end.x, this.end.y + 1.62, this.end.z); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, yaw, 0, 'YXZ'));
      cam.position.copy(this.camFrom).lerp(eye, u); cam.quaternion.copy(this.quatFrom).slerp(q, u);
      if (u > 0.85) this.me.root.visible = false;
    }
    a.vmCam.position.copy(cam.position); a.vmCam.quaternion.copy(cam.quaternion);
  }
  finish(yaw: number) {
    if (this.done) return; this.done = true; const p = this.arena.player;
    p.pos.copy(this.end); p.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = -0.12; this.me.root.visible = false; this.me.mixer.stopAllAction();
  }
  /** Gore keeps flying (in world time) after the camera returns. Returns false once it's all gone. */
  updateGibs(dt: number) {
    const a = this.arena;
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const h = this.gibs[i]; h.age += dt; const P = h.pivot;
      if (!h.hold && !h.rest) {
        h.vel.y -= 24 * dt; P.position.addScaledVector(h.vel, dt); P.rotation.x += h.spin.x * dt; P.rotation.z += h.spin.z * dt;
        if (P.position.y < this.end.y + 0.15) { P.position.y = this.end.y + 0.15; if (Math.abs(h.vel.y) < 3) { h.rest = true; P.rotation.x = Math.round(P.rotation.x / Math.PI * 2) * Math.PI / 2 || Math.PI / 2; } else { h.vel.y *= -0.3; h.vel.x *= 0.6; h.vel.z *= 0.6; h.spin.multiplyScalar(0.5); a.fx.blood(P.position, 2); } }
      }
      if ((h.bleed -= dt) <= 0 && h.age < 3) { h.bleed = 0.06; a.fx.blood(P.position, 1); }
      P.updateMatrixWorld(true); h.world.copy(h.local).applyMatrix4(P.matrixWorld);
      if (h.age > 10) { a.scene.remove(P); this.gibs.splice(i, 1); }
    }
    return this.gibs.length > 0 || !this.cut;
  }
}
