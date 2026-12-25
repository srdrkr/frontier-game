import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { Faction } from "../spec/schema";
import { has3D } from "./mapShared";
import { leaderParts, LEADERS, type LeaderParts, type Mood } from "./map3d/leaders";
import type { Delivery, Order } from "./map3d/sculptor";
import Sculptor from "./map3d/sculptor?worker&inline";
import { leaderShot, type Pose } from "./map3d/studio";
import { Crest } from "./ui";

export type { Mood };
/** How a leader looks at you, from the step on the Mood scale. */
export const moodFace = (step: number, war = false): Mood => (war || step >= 5 ? "cold" : step <= 2 ? "warm" : "calm");

// ------------------------------------------------------------------ busts, sculpted in the background

const ready = new Map<string, LeaderParts>(), asked = new Set<string>(), queue: Order[] = [], shapes = new Map<number, THREE.BufferGeometry>(), waiting = new Set<() => void>();
let worker: Worker | null | undefined, busy: Order | null = null;

function done(key: string, p: LeaderParts) { ready.set(key, p); busy = null; for (const f of [...waiting]) f(); next(); }
function unpack(d: Delivery): LeaderParts {
  const get = (s: Delivery["shapes"]["body"]) => {
    let g = shapes.get(s.n);
    if (!g) {
      g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(s.data!)) g.setAttribute(k, new THREE.BufferAttribute(a, n));
      g.setIndex(new THREE.BufferAttribute(s.index!, 1)); g.computeBoundingSphere(); shapes.set(s.n, g);
    }
    return g;
  };
  const q = d.shapes;
  return { body: get(q.body), head: get(q.head), hair: get(q.hair), eyes: [get(q.eye0), get(q.eye1)], lid: get(q.lid), eyeAt: d.eyeAt, ghost: d.ghost, side: d.side };
}
function next() {
  if (busy || !queue.length) return;
  busy = queue.shift()!;
  if (worker === undefined) {
    try {
      worker = new Sculptor();
      worker.onmessage = (e: MessageEvent<Delivery>) => done(e.data.key, unpack(e.data));
      // No workers here: sculpt on the page itself, one leader at a time.
      worker.onerror = () => { worker = null; if (busy) { queue.unshift(busy); busy = null; } next(); };
    } catch { worker = null; }
  }
  if (worker) worker.postMessage(busy);
  else { const o = busy; window.setTimeout(() => { const p = leaderParts(o.id, o.color, o.mood); if (p) done(o.key, p); else { busy = null; next(); } }, 30); }
}
/** The bust if it is ready, or the same leader in another mood while the right one is being made. */
function bust(id: string, color: string, mood: Mood, urgent: boolean): { p: LeaderParts; exact: boolean } | null {
  const key = `${id}|${mood}`, p = ready.get(key);
  if (p) return { p, exact: true };
  if (!asked.has(key)) { asked.add(key); queue[urgent ? "unshift" : "push"]({ key, id, color, mood }); next(); }
  else if (urgent) { const i = queue.findIndex((o) => o.key === key); if (i > 0) queue.unshift(...queue.splice(i, 1)); }
  for (const m of ["calm", "warm", "cold"]) { const q = ready.get(`${id}|${m}`); if (q) return { p: q, exact: false }; }
  return null;
}

// ------------------------------------------------------------------ pictures

const hash = (n: number) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x); };
/** A dim room in the faction's color, with city lights out of focus behind. */
function backdrop(c: CanvasRenderingContext2D, color: string, lights: boolean) {
  const { width: w, height: h } = c.canvas, col = new THREE.Color(color), rgba = (k: number, a: number) => { const q = col.clone().multiplyScalar(k), v = q.convertLinearToSRGB(); return `rgba(${Math.round(Math.min(1, v.r) * 255)},${Math.round(Math.min(1, v.g) * 255)},${Math.round(Math.min(1, v.b) * 255)},${a})`; };
  c.fillStyle = "#0d111b"; c.fillRect(0, 0, w, h);
  const g = c.createRadialGradient(w * 0.42, h * 0.42, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
  g.addColorStop(0, rgba(0.32, 1)); g.addColorStop(0.55, rgba(0.1, 1)); g.addColorStop(1, rgba(0.02, 1));
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (!lights) return;
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 26; i++) {
    const x = hash(i) * w, y = h * (0.12 + hash(i + 40) * 0.6), r = h * (0.018 + hash(i + 80) * 0.045), a = 0.05 + hash(i + 120) * 0.13;
    c.fillStyle = hash(i + 160) < 0.4 ? `rgba(255,190,120,${a})` : rgba(0.8, a); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  c.globalCompositeOperation = "source-over";
}
const STILL: Pose = { yaw: 0.2, pitch: 0.02, tilt: 0.02, breath: 0, look: [-0.12, 0], blink: 0 };
const stills = new Map<string, HTMLCanvasElement>();

/**
 * A leader's portrait. Live ones breathe, blink and watch the cursor. Small ones are drawn once.
 * `bare` leaves out the backdrop. A change of `cue` makes them nod, as if they had just spoken.
 */
export function LeaderPortrait({ id, color, mood = "calm", live, bare, cue, turn = 1, fallback, className }: { id: string; color: string; mood?: Mood; live?: boolean; bare?: boolean; cue?: string; /** 1 faces right, -1 left. */ turn?: 1 | -1; fallback?: ReactNode; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), [shown, setShown] = useState(false), nod = useRef(-9);
  useEffect(() => { nod.current = performance.now(); }, [cue]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !has3D() || !LEADERS.includes(id)) return;
    let raf = 0, last = 0, back: HTMLCanvasElement | null = null;
    const size = () => { const k = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; back = null; } };
    const paint = (p: LeaderParts, now: number, pose: Pose): boolean => {
      const c = canvas.getContext("2d")!; if (!canvas.width || !canvas.height) return false;
      c.clearRect(0, 0, canvas.width, canvas.height);
      if (!bare) { if (!back) { back = document.createElement("canvas"); back.width = canvas.width; back.height = canvas.height; backdrop(back.getContext("2d")!, color, !!live); } c.drawImage(back, 0, 0); }
      return leaderShot(c, p, color, now / 1000, pose, bare ? 0.44 : live ? 0.415 : 0.3, bare ? -0.115 : live ? -0.12 : 0.012);
    };
    if (!live) {
      const draw = () => {
        size();
        const key = `${id}|${mood}|${color}|${canvas.width}x${canvas.height}|${turn}|${bare}`, had = stills.get(key);
        if (had) { canvas.getContext("2d")!.drawImage(had, 0, 0); setShown(true); waiting.delete(draw); return; }
        const b = bust(id, color, mood, false); if (!b) return;
        if (paint(b.p, 0, { ...STILL, yaw: STILL.yaw * b.p.side * turn, look: [STILL.look[0] * b.p.side * turn, 0] })) setShown(true);
        if (b.exact) { const keep = document.createElement("canvas"); keep.width = canvas.width; keep.height = canvas.height; if (keep.width) { keep.getContext("2d")!.drawImage(canvas, 0, 0); stills.set(key, keep); } waiting.delete(draw); }
      };
      waiting.add(draw); draw();
      return () => { waiting.delete(draw); };
    }
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, aim = [0, 0], at = [0, 0], t0 = performance.now();
    const move = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); aim[0] = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 520)); aim[1] = Math.max(-1, Math.min(1, -(e.clientY - r.top - r.height * 0.36) / 420)); };
    let blinkAt = t0 + 1500;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 32 || document.hidden) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      size();
      const b = bust(id, color, mood, true); if (!b) return;
      const t = calm ? 0 : (now - t0) / 1000, ease = 1 - Math.exp(-dt * 5);
      at[0] = at[0]! + (aim[0]! - at[0]!) * ease; at[1] = at[1]! + (aim[1]! - at[1]!) * ease;
      if (now > blinkAt + 190) blinkAt = now + 1600 + Math.random() * 4200;
      const q = (now - blinkAt) / 190, blink = q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0, n = (now - nod.current) / 900, dip = n > 0 && n < 1 ? Math.sin(n * Math.PI * 2) * (1 - n) * 0.07 : 0;
      const yaw = 0.17 * b.p.side * turn + Math.sin(t * 0.43) * 0.035 + at[0]! * 0.2;
      const pose: Pose = { yaw, pitch: (mood === "cold" ? 0.055 : 0.01) + Math.sin(t * 0.61 + 1) * 0.012 - at[1]! * 0.07 + dip, tilt: (mood === "warm" ? 0.045 : 0.01) * turn + Math.sin(t * 0.37 + 2) * 0.012, breath: Math.sin(t * 1.5), look: [at[0]! * 0.42 - yaw * 0.55, at[1]! * 0.24], blink };
      if (paint(b.p, now, pose)) setShown(true);
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener("pointermove", move);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); };
  }, [id, color, mood, live, bare, turn]);
  return <span className={`leader ${live ? "live" : ""} ${shown ? "on" : ""} ${className ?? ""}`} style={{ "--fc": color } as React.CSSProperties}>{!shown && fallback}<canvas ref={ref} /></span>;
}

/** A faction's face in a list: its first leader, or `who`. */
export function Face({ def, mood, size = 40, who = 0 }: { def: Pick<Faction, "id" | "color" | "leaders">; mood?: Mood; size?: number; who?: number }) {
  const l = def.leaders[who] ?? def.leaders[0]!;
  return <span className="face" style={{ width: size, height: size, "--fc": def.color } as React.CSSProperties} title={l.name}><LeaderPortrait id={l.portrait} color={def.color} mood={mood} fallback={<Crest faction={def.id} color={def.color} size={size - 3} />} /></span>;
}
