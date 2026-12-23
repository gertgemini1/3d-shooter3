// @ts-nocheck — extra Mixamo moves (deaths, jumps, kicks). Several files of one kind are picked at random.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const FILES: Record<string, string[]> = { death: ['death1', 'death2', 'death3'], jump: ['jump1'], kick: ['kick_f'] };
export type MoveKind = keyof typeof FILES;
let movesP: Promise<Record<string, THREE.AnimationClip[]>> | null = null;
let loaded: Record<string, THREE.AnimationClip[]> | null = null;

export function loadMoves() {
  movesP ??= (async () => {
    const loader = new FBXLoader(); const out: Record<string, THREE.AnimationClip[]> = {};
    await Promise.all(Object.entries(FILES).flatMap(([kind, names]) => names.map(async n => {
      try {
        const g = await loader.loadAsync(`/assets/anims/${n}.fbx`); const c = g.animations[0]; if (!c) return;
        const hips = c.tracks.find(t => /Hips\.position$/.test(t.name));
        c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion')); c.name = n; c.userData = { rig: rigMeta(g) };
        // Deaths keep the hips' travel (relative to the first frame) so the body reaches the floor.
        if (hips && kind === 'death') c.userData.hips = { times: hips.times, values: hips.values };
        (out[kind] ??= []).push(c);
      } catch (e) { console.warn('move failed to load', n, e); }
    })));
    loaded = out; return out;
  })();
  return movesP;
}

/** Plays a random move of this kind on a character. Returns the action, or null if not loaded yet. */
export function playMove(char: any, kind: MoveKind, opts: { speed?: number } = {}) {
  const list = loaded?.[kind]; if (!char || !list?.length) return null;
  const src = list[Math.floor(Math.random() * list.length)];
  const clip = fitClip(char, src);
  if (char.move) char.move.fadeOut(0.1);
  const a = char.mixer.clipAction(clip); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = opts.speed ?? 1;
  a.reset().setEffectiveWeight(1).fadeIn(0.1).play();
  char.move = a; char.moveKind = kind; char.moveEnd = clip.duration / (opts.speed ?? 1);
  return a;
}

/** Ends the current move (e.g. on respawn). */
export function stopMove(char: any) { if (char?.move) { char.move.stop(); char.move = null; char.moveKind = null; } }

/** The FBX hips' rest rotation in its own (y-up) space. */
export function rigMeta(g: THREE.Object3D) {
  const hb = g.getObjectByName('mixamorigHips') ?? g.getObjectByName('mixamorig:Hips'); if (!hb) return null;
  g.updateMatrixWorld(true);
  return { hy: hb.position.y, pf: hb.parent.getWorldQuaternion(new THREE.Quaternion()).toArray(), rest: hb.getWorldQuaternion(new THREE.Quaternion()).toArray() };
}

/**
 * Retargets a Mixamo FBX clip onto a character. The FBX hips live in a y-up frame while the
 * GLB rig's hips sit under a z-up armature, so the hips rotation (and, for deaths, the hips travel)
 * is converted into the rig's frame. Without this bodies tip over sideways and float at hip height.
 */
export function fitClip(char: any, src: THREE.AnimationClip) {
  char._fit ??= {}; if (char._fit[src.name]) return char._fit[src.name];
  const rig = char.rig, meta = src.userData?.rig; let clip = src;
  if (rig && meta) {
    clip = src.clone(); const name = rig.hips.name;
    const Pf = new THREE.Quaternion().fromArray(meta.pf), PgInv = rig.pq.clone().invert();
    const O = new THREE.Quaternion().fromArray(meta.rest).invert().multiply(rig.restW);
    clip.tracks = clip.tracks.map(t => {
      if (!/Hips\.quaternion$/.test(t.name)) return t;
      const v = Float32Array.from(t.values), q = new THREE.Quaternion();
      for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i).premultiply(Pf).multiply(O).premultiply(PgInv); q.toArray(v, i); }
      return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, t.times, v);
    });
    const h = src.userData?.hips;
    if (h) {
      const v = h.values, k = rig.restPos.y / (meta.hy || v[1] || 1), out = new Float32Array(v.length), p = new THREE.Vector3();
      for (let i = 0; i < v.length; i += 3) { p.set(rig.restPos.x + (v[i] - v[0]) * k, v[i + 1] * k, rig.restPos.z + (v[i + 2] - v[2]) * k).applyMatrix4(rig.parentInv); p.toArray(out, i); }
      clip.tracks.push(new THREE.VectorKeyframeTrack(`${name}.position`, h.times, out));
    }
  }
  char._fit[src.name] = clip; return clip;
}
