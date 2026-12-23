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
        c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion')); c.name = n;
        // Deaths keep the hips' travel (relative to the first frame) so the body reaches the floor.
        if (hips && kind === 'death') c.userData = { hips: { times: hips.times, values: hips.values } };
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
  char._moves ??= {}; let clip = char._moves[src.name];
  if (!clip) {
    clip = src;
    const h = src.userData?.hips; const bone = char.root.getObjectByName('mixamorigHips') ?? char.root.getObjectByName('mixamorig:Hips');
    if (h && bone) {
      const rest = bone.position, v = h.values, s = rest.y / (v[1] || 1), out = new Float32Array(v.length);
      for (let i = 0; i < v.length; i += 3) { out[i] = rest.x + (v[i] - v[0]) * s; out[i + 1] = v[i + 1] * s; out[i + 2] = rest.z + (v[i + 2] - v[2]) * s; }
      clip = src.clone(); clip.tracks.push(new THREE.VectorKeyframeTrack(`${bone.name}.position`, h.times, out));
    }
    char._moves[src.name] = clip;
  }
  if (char.move) char.move.fadeOut(0.1);
  const a = char.mixer.clipAction(clip); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = opts.speed ?? 1;
  a.reset().setEffectiveWeight(1).fadeIn(0.1).play();
  char.move = a; char.moveKind = kind; char.moveEnd = clip.duration / (opts.speed ?? 1);
  return a;
}

/** Ends the current move (e.g. on respawn). */
export function stopMove(char: any) { if (char?.move) { char.move.stop(); char.move = null; char.moveKind = null; } }
