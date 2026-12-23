// @ts-nocheck — small studio renders for HUD icons (weapon pictures, player face)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** One tiny offscreen renderer that turns 3D objects into image URLs, so the HUD can show them as plain <img>s. */
export class Thumbs {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 2, 0.01, 50); env: THREE.Texture;
  constructor() {
    const canvas = document.createElement('canvas');
    this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.r.toneMapping = THREE.AgXToneMapping; this.r.toneMappingExposure = 1.15;
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.scene.environment = this.env;
    const key = new THREE.DirectionalLight(0xfff1e0, 2.4); key.position.set(2, 3, 3); const rim = new THREE.DirectionalLight(0xff8a3a, 2.5); rim.position.set(-3, 1, -2);
    this.scene.add(key, rim);
  }
  private shot(obj: THREE.Object3D, w: number, h: number, place: (cam: THREE.PerspectiveCamera) => void) {
    this.r.setSize(w, h, false); this.cam.aspect = w / h; place(this.cam); this.cam.updateProjectionMatrix();
    this.scene.add(obj); this.r.render(this.scene, this.cam); this.scene.remove(obj);
    return this.r.domElement.toDataURL('image/png');
  }
  /** Side view of a gun, filling a 2:1 tile. */
  gun(group: THREE.Object3D) {
    const obj = group.clone(); obj.rotation.y = Math.PI / 2; obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj); const c = box.getCenter(new THREE.Vector3()); obj.position.sub(c);
    const size = box.getSize(new THREE.Vector3());
    return this.shot(obj, 160, 80, cam => { cam.fov = 30; const d = Math.max(size.x / 2, size.y) / Math.tan(THREE.MathUtils.degToRad(15)) * 0.62; cam.position.set(0, size.y * 0.15, d); cam.lookAt(0, 0, 0); });
  }
  /** Head-and-shoulders portrait of a rigged character. */
  face(root: THREE.Object3D, head?: THREE.Object3D) {
    root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root); const hgt = box.max.y - box.min.y;
    const at = head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, box.max.y - hgt * 0.08, 0);
    at.y += hgt * 0.03;
    return this.shot(root, 128, 128, cam => { cam.fov = 26; cam.position.set(at.x + hgt * 0.06, at.y + hgt * 0.01, at.z + hgt * 0.42); cam.lookAt(at); });
  }
  dispose() { this.env.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
