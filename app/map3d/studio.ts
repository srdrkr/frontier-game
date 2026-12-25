import * as THREE from "three";
import { has3D } from "../mapShared";
import { sharedUniforms, skyMap, SUN, toyMaterial } from "./shaders";

/** Draws single models for the menus: one hidden renderer shared by every portrait. */
interface Studio { draw: (g: THREE.BufferGeometry, w: number, h: number, turn: number, time: number, fit: Fit) => HTMLCanvasElement }
/** What the picture frames: half its height in model units, and the height it looks at. */
export interface Fit { half: number; y: number }

let studio: Studio | null | undefined;

function open(): Studio | null {
  if (!has3D()) return null;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The map materials read fog of war: give them a small, fully seen world.
  const u = sharedUniforms(64, 64), seen = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  seen.needsUpdate = true;
  u.uFog.value = seen;
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), toyMaterial(u));
  mesh.material.envMap = skyMap(renderer);
  mesh.position.set(32, 0, 32); mesh.castShadow = mesh.receiveShadow = true;
  const sun = new THREE.DirectionalLight("#ffe2bd", 3.2);
  sun.position.copy(mesh.position).addScaledVector(SUN, 10); sun.target = mesh; sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.01; sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 5, far: 15 });
  const fill = new THREE.DirectionalLight("#86a8ff", 0.9); fill.position.set(22, 4, 26); fill.target = mesh;
  scene.add(mesh, sun, fill, new THREE.HemisphereLight("#c4d8ff", "#8a6a58", 1.9));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40), eye = new THREE.Vector3(Math.sin(Math.PI / 4), 0.72, Math.cos(Math.PI / 4)).normalize();
  return {
    draw(g, w, h, turn, time, fit) {
      renderer.setSize(w, h, false);
      mesh.geometry = g; mesh.rotation.y = turn; u.uTime.value = time;
      cam.top = fit.half; cam.bottom = -fit.half; cam.right = (fit.half * w) / h; cam.left = -cam.right;
      cam.position.copy(mesh.position).addScaledVector(eye, 12).setY(eye.y * 12 + fit.y);
      cam.lookAt(32, fit.y, 32); cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      return renderer.domElement;
    },
  };
}

/** Paints a model into a 2D canvas at its own pixel size. False when there is no WebGL. */
export function portrait(canvas: HTMLCanvasElement, g: THREE.BufferGeometry, turn: number, time: number, fit: Fit): boolean {
  if (studio === undefined) { try { studio = open(); } catch { studio = null; } }
  if (!studio || !canvas.width || !canvas.height) return false;
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(studio.draw(g, canvas.width, canvas.height, turn, time, fit), 0, 0);
  return true;
}
