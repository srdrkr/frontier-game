import type * as THREE from "three";
import { leaderParts, type Mood } from "./leaders";

/** Sculpts leaders off the main thread, so menus never stall. Each shape is sent once and named by number after that. */
export interface Order { key: string; id: string; color: string; mood: Mood }
export interface Shape { n: number; index?: Uint32Array | Uint16Array; data?: Record<string, [Float32Array, number]> }
export interface Delivery { key: string; shapes: Record<"body" | "head" | "hair" | "eye0" | "eye1" | "lid", Shape>; eyeAt: [number, number, number]; ghost: boolean; side: 1 | -1 }

const sent = new Map<THREE.BufferGeometry, number>();
self.onmessage = (e: MessageEvent<Order>) => {
  const { key, id, color, mood } = e.data, p = leaderParts(id, color, mood);
  if (!p) return;
  const pack = (g: THREE.BufferGeometry): Shape => {
    const had = sent.get(g);
    if (had !== undefined) return { n: had };
    sent.set(g, sent.size);
    return { n: sent.size - 1, index: g.index!.array as Uint32Array, data: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array as Float32Array, a.itemSize]])) };
  };
  const out: Delivery = { key, shapes: { body: pack(p.body), head: pack(p.head), hair: pack(p.hair), eye0: pack(p.eyes[0]), eye1: pack(p.eyes[1]), lid: pack(p.lid) }, eyeAt: p.eyeAt, ghost: p.ghost, side: p.side };
  (self as unknown as Worker).postMessage(out);
};
