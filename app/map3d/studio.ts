import * as THREE from "three";
import { has3D } from "../mapShared";
import type { LeaderParts } from "./leaders";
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

// ------------------------------------------------------------------ leaders

/** How a leader holds themselves in one frame. Angles in radians; blink runs from 0 to 1. */
export interface Pose { yaw: number; pitch: number; tilt: number; breath: number; look: [number, number]; blink: number }
interface Stage { draw: (p: LeaderParts, w: number, h: number, color: string, time: number, pose: Pose, half: number, y: number) => HTMLCanvasElement }
let stage: Stage | null | undefined;

function openStage(): Stage | null {
  if (!has3D()) return null;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const u = sharedUniforms(64, 64), seen = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  seen.needsUpdate = true; u.uFog.value = seen;
  const mat = toyMaterial(u), scene = new THREE.Scene(), root = new THREE.Group(), neck = new THREE.Group();
  mat.envMap = skyMap(renderer);
  const add = (to: THREE.Object3D) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const body = add(root), head = add(neck), hair = add(neck), eyes = [add(neck), add(neck)], lids = [add(neck), add(neck)];
  root.position.set(32, 0, 32); root.add(neck); scene.add(root);
  // A warm key from the upper left, soft fill, and a rim in the faction's color from behind.
  const light = (c: string, k: number, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(c, k); l.position.set(32 + x, y, 32 + z); l.target = root; scene.add(l); return l; };
  const key = light("#ffe6cc", 2.5, -2.6, 2.6, 4.6), rim = light("#ffffff", 2.7, 3.4, 1.6, -3.2), rim2 = light("#bcd4ff", 1.5, -3.6, 1.2, -2.6);
  void rim2;
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.006; key.shadow.bias = -0.0006; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -0.75, right: 0.75, top: 0.6, bottom: -0.9, near: 3, far: 9 });
  scene.add(new THREE.HemisphereLight("#e6e9ff", "#b98a78", 2.1));
  const cam = new THREE.PerspectiveCamera(20, 1, 0.5, 12);
  return {
    draw(p, w, h, color, time, pose, half, y) {
      renderer.setSize(w, h, false); u.uTime.value = time; rim.color.set(color).lerp(new THREE.Color("#ffffff"), 0.35);
      body.geometry = p.body; head.geometry = p.head; hair.geometry = p.hair;
      body.scale.setScalar(1 + pose.breath * 0.006); body.position.y = pose.breath * 0.003;
      neck.position.set(0, -0.34 + pose.breath * 0.004, -0.05); neck.rotation.set(pose.pitch, pose.yaw, pose.tilt, "YXZ"); neck.scale.set(1.07, 1, 1.02);
      head.position.set(0, 0.3, 0.05); hair.position.copy(head.position);
      for (const [i, s] of [-1, 1].entries()) {
        const at = new THREE.Vector3(s * p.eyeAt[0], p.eyeAt[1] + 0.3, p.eyeAt[2] + 0.05);
        eyes[i]!.geometry = p.eyes[i]!; eyes[i]!.position.copy(at); eyes[i]!.rotation.set(-pose.look[1], pose.look[0], 0);
        lids[i]!.geometry = p.lid; lids[i]!.position.copy(at); lids[i]!.rotation.set(-0.75 + pose.blink * 1.45, 0, 0); lids[i]!.visible = pose.blink > 0.02;
      }
      const d = half / Math.tan((10 * Math.PI) / 180);
      cam.aspect = w / h; cam.position.set(32 + d * 0.13, y + d * 0.045, 32 + d); cam.lookAt(32, y, 32); cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      return renderer.domElement;
    },
  };
}

/** Paints a leader over whatever the canvas already holds. */
export function leaderShot(c: CanvasRenderingContext2D, p: LeaderParts, color: string, time: number, pose: Pose, half: number, y: number): boolean {
  if (stage === undefined) { try { stage = openStage(); } catch { stage = null; } }
  const { width: w, height: h } = c.canvas;
  if (!stage || !w || !h) return false;
  const shot = stage.draw(p, w, h, color, time, pose, half, y);
  if (!p.ghost) { c.drawImage(shot, 0, 0); return true; }
  // This one is a projection: fine scan lines, a blue cast, and now and then a slice that slips.
  veil ??= document.createElement("canvas"); veil.width = w; veil.height = h;
  const v = veil.getContext("2d")!, step = Math.max(2, Math.round(h / 170));
  v.drawImage(shot, 0, 0); v.globalCompositeOperation = "source-atop";
  v.fillStyle = "rgba(70,150,255,0.10)"; v.fillRect(0, 0, w, h); v.fillStyle = "rgba(6,20,60,0.20)";
  if (h > 220) for (let i = Math.floor((time * 12) % (step * 2)) - step * 2; i < h; i += step * 2) v.fillRect(0, i, w, step);
  const band = ((time * 0.16) % 1.4) * h; const g = v.createLinearGradient(0, band - h * 0.09, 0, band + h * 0.02); g.addColorStop(0, "rgba(140,200,255,0)"); g.addColorStop(1, "rgba(160,215,255,0.28)"); v.fillStyle = g; v.fillRect(0, band - h * 0.09, w, h * 0.11);
  v.globalCompositeOperation = "source-over";
  c.globalAlpha = 0.95; c.drawImage(veil, 0, 0); c.globalAlpha = 1;
  const slip = Math.sin(time * 0.9) * Math.sin(time * 2.3); if (slip > 0.86) { const y0 = Math.floor(h * (0.25 + 0.4 * Math.abs(Math.sin(Math.floor(time * 9))))), th = Math.floor(h * 0.045); c.drawImage(veil, 0, y0, w, th, w * 0.02, y0, w, th); }
  return true;
}
let veil: HTMLCanvasElement | undefined;
