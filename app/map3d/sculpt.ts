import * as THREE from "three";
import type { V3 } from "./builder";

/**
 * Clay for faces. A model is a list of soft shapes that melt into each other, given as distances to their surfaces.
 * The mesher finds the skin of the whole, and shading for creases is worked out from the same distances.
 */
type Dist = ((x: number, y: number, z: number) => number) & { /** The same shape with only the pieces that come within `reach` of a point. */ near?: (x: number, y: number, z: number, reach: number) => Dist };
interface Shape {
  f: Dist;
  /** add melts in, cut carves away, tint only colors what is there. */
  op: "add" | "cut" | "tint";
  /** How softly it blends with what came before. */
  k: number;
  c: [number, number, number];
  /** Strength of a tint, from 0 to 1. For a cut, how much of its color it leaves behind. */
  a: number;
  mirror: boolean;
  /** A ball around the shape: center and radius. */
  b: [number, number, number, number];
}
export interface Look { k?: number; color: string; mirror?: boolean; rot?: V3; /** Ripples added to the surface. */ rough?: Dist; /** How much of its color a cut leaves behind. */ stain?: number }

const lin = (hex: string): [number, number, number] => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Clay {
  private shapes: Shape[] = [];

  private place(f: Dist, at: V3, o: Look): Dist {
    const m = o.rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)).invert().elements : null, [ax, ay, az] = at, rough = o.rough;
    let g: Dist = m
      ? (x, y, z) => { const a = x - ax, b = y - ay, c = z - az; return f(m[0]! * a + m[4]! * b + m[8]! * c, m[1]! * a + m[5]! * b + m[9]! * c, m[2]! * a + m[6]! * b + m[10]! * c); }
      : (x, y, z) => f(x - ax, y - ay, z - az);
    if (!m && !rough && f.near) g.near = (x, y, z, r) => { const h = f.near!(x - ax, y - ay, z - az, r); return (p, q, s) => h(p - ax, q - ay, s - az); };
    if (rough) { const h = g; g = (x, y, z) => { const d = h(x, y, z); return d > 0.05 ? d : d + rough(x, y, z); }; }
    return g;
  }
  private push(op: Shape["op"], f: Dist, at: V3, o: Look, r: number, a = o.stain ?? (op === "cut" ? 0 : 1)): this {
    this.shapes.push({ op, f: this.place(f, at, o), k: o.k ?? 0.02, c: lin(o.color), a, mirror: !!o.mirror, b: [at[0], at[1], at[2], r + (o.rough ? 0.02 : 0)] });
    return this;
  }
  private line(op: Shape["op"], p: V3[], r: number[], o: Look): this {
    const c = [0, 1, 2].map((i) => (Math.min(...p.map((q) => q[i]!)) + Math.max(...p.map((q) => q[i]!))) / 2) as V3;
    const f = path(p.map((q) => [q[0] - c[0], q[1] - c[1], q[2] - c[2]]), r);
    return this.push(op, f, c, { ...o, rot: undefined }, Math.max(...p.map((q, i) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) + r[i]!)));
  }

  /** How far a point is from the surface, below zero inside. */
  at(x: number, y: number, z: number): number { return distance(this.shapes, x, y, z); }
  /** The first point of the surface seen from `from` looking along `dir`, raised by `lift`. */
  cast(from: V3, dir: V3, lift = 0): V3 {
    let t = 0;
    for (let i = 0; i < 60; i++) { const d = this.at(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t); t += d * 0.8; if (Math.abs(d) < 1e-4 || t > 1) break; }
    t -= lift;
    return [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
  }
  /** The surface seen from the front at x, y. */
  on(x: number, y: number, lift = 0): V3 { return this.cast([x, y, 0.4], [0, 0, -1], lift); }

  /** Egg shape with three radii. */
  egg(at: V3, r: V3, o: Look): this { return this.push("add", egg(r), at, o, Math.max(...r)); }
  carve(at: V3, r: V3, o: Look): this { return this.push("cut", egg(r), at, o, Math.max(...r)); }
  /** Colors the surface inside an egg, fading over `k`. */
  tint(at: V3, r: V3, a: number, o: Look): this { return this.push("tint", egg(r), at, o, Math.max(...r), a); }
  /** Rounded stroke between two points, thick at one end if you like. */
  stroke(a: V3, b: V3, r0: number, r1: number, o: Look): this { return this.line("add", [a, b], [r0, r1], o); }
  groove(a: V3, b: V3, r0: number, r1: number, o: Look): this { return this.line("cut", [a, b], [r0, r1], o); }
  /** A stroke through many points. `r` gives its radius from start (0) to end (1). */
  path(p: V3[], r: (t: number) => number, o: Look): this { return this.line("add", p, p.map((_, i) => r(i / (p.length - 1))), o); }
  score(p: V3[], r: (t: number) => number, o: Look): this { return this.line("cut", p, p.map((_, i) => r(i / (p.length - 1))), o); }
  /** Rounded box, by half sizes. */
  slab(at: V3, h: V3, round: number, o: Look): this { return this.push("add", slab(h, round), at, o, Math.hypot(...h)); }
  ring(at: V3, r: number, tube: number, o: Look): this { return this.push("add", (x, y, z) => { const q = Math.hypot(x, z) - r; return Math.hypot(q, y) - tube; }, at, o, r + tube); }
  /** Any distance function. */
  form(f: Dist, o: Look): this { return this.push("add", f, [0, 0, 0], o, 9); }

  /** Colors the surface wherever `f` is below zero. */
  paint(f: Dist, o: Look): this { return this.push("tint", f, [0, 0, 0], o, 9); }

  /**
   * Skins the clay. `cell` is the size of the mesh. `hole` leaves out a box, to be filled by a finer mesh.
   * With `crisp`, triangles are cut where colors meet, so the line is clean even on a coarse mesh.
   */
  mesh(lo: V3, hi: V3, cell: number, { hole, crisp = false }: { hole?: [V3, V3]; crisp?: boolean } = {}): Sculpted {
    const B = 5, n = lo.map((l, i) => Math.ceil((hi[i]! - l) / cell / B) * B) as V3, [nx, ny, nz] = n;
    const sx = nx + 1, sy = ny + 1, sz = nz + 1, field = new Float32Array(sx * sy * sz).fill(1), half = (B * cell * Math.sqrt(3)) / 2;
    const lists: { list: Shape[]; i: number; j: number; k: number }[] = [], W = B * 4, wide = (W * cell * Math.sqrt(3)) / 2;
    // Only shapes close enough to matter are kept, first for big blocks, then for the small ones inside them.
    const close = (from: Shape[], x: number, y: number, z: number, reach: number): Shape[] => {
      const out: Shape[] = [];
      for (const s of from) { const X = s.mirror && x < 0 ? -x : x, keep = reach + 0.045 + s.k; if (Math.hypot(X - s.b[0], y - s.b[1], z - s.b[2]) - s.b[3] >= keep || s.f(X, y, z) >= keep) continue; out.push(s.f.near && (!s.mirror || Math.abs(x) > reach) ? { ...s, f: Object.assign(s.f.near(X, y, z, keep + reach), { near: s.f.near }) } : s); }
      return out;
    };
    for (let K = 0; K < nz; K += W) for (let J = 0; J < ny; J += W) for (let I = 0; I < nx; I += W) {
      const near = close(this.shapes, lo[0] + (I + W / 2) * cell, lo[1] + (J + W / 2) * cell, lo[2] + (K + W / 2) * cell, wide * 1.2);
      for (let k = K; k < Math.min(nz, K + W); k += B) for (let j = J; j < Math.min(ny, J + W); j += B) for (let i = I; i < Math.min(nx, I + W); i += B) {
        const x = lo[0] + (i + B / 2) * cell, y = lo[1] + (j + B / 2) * cell, z = lo[2] + (k + B / 2) * cell, d = distance(near, x, y, z), reach = half * 1.35;
        if (Math.abs(d) > reach + 0.03) { if (d < 0) for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) { const q = i + a + sx * (j + b + sy * (k + c)); if (field[q] === 1) field[q] = -1; } continue; }
        lists.push({ list: close(near, x, y, z, reach), i, j, k });
      }
    }
    for (const { list, i, j, k } of lists) for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) {
      field[i + a + sx * (j + b + sy * (k + c))] = distance(list, lo[0] + (i + a) * cell, lo[1] + (j + b) * cell, lo[2] + (k + c) * cell);
    }
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], own: Own[] = [], at = new Map<number, number>();
    const F = (i: number, j: number, k: number) => field[i + sx * (j + sy * k)]!;
    const out = { r: 0, g: 0, b: 0 }, e = cell * 0.4;
    for (const { list, i: bi, j: bj, k: bk } of lists) for (let k = bk; k < bk + B; k++) for (let j = bj; j < bj + B; j++) for (let i = bi; i < bi + B; i++) {
      let mask = 0, cx = 0, cy = 0, cz = 0, m = 0;
      const v: number[] = [];
      for (let q = 0; q < 8; q++) { const d = F(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)); v.push(d); if (d < 0) mask |= 1 << q; }
      if (mask === 0 || mask === 255) continue;
      for (const [p, q] of EDGES) { const a = v[p]!, b = v[q]!; if (a < 0 === b < 0) continue; const t = a / (a - b); cx += (p & 1) + ((q & 1) - (p & 1)) * t; cy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t; cz += (p >> 2) + ((q >> 2) - (p >> 2)) * t; m++; }
      let x = lo[0] + (i + cx / m) * cell, y = lo[1] + (j + cy / m) * cell, z = lo[2] + (k + cz / m) * cell, gx = 0, gy = 1, gz = 0, steep = 1;
      // Settle onto the true surface, then read the slope there.
      for (let step = 0; step < 2; step++) {
        gx = distance(list, x + e, y, z) - distance(list, x - e, y, z); gy = distance(list, x, y + e, z) - distance(list, x, y - e, z); gz = distance(list, x, y, z + e) - distance(list, x, y, z - e);
        const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; steep = Math.max(0.5, l / (2 * e));
        if (step === 0) { const d = Math.max(-cell, Math.min(cell, distance(list, x, y, z))) * 0.8; x -= gx * d; y -= gy * d; z -= gz * d; }
      }
      // Creases: how much clay stands in the way of light, close by and a little further out.
      let shut = 0;
      for (const [h, w] of [[0.008, 26], [0.02, 9], [0.042, 4]] as const) shut += Math.max(0, h * 0.94 - distance(list, x + gx * h, y + gy * h, z + gz * h) / steep) * w;
      const lit = 1 - 0.72 * clamp(shut);
      distance(list, x, y, z, out, crisp);
      if (crisp) own.push({ list, lit, r: out.r, g: out.g, b: out.b });
      at.set(i + sx * (j + sy * k), pos.length / 3);
      pos.push(x, y, z); nor.push(gx, gy, gz);
      // Shade leans warm, the way light does inside skin.
      col.push(out.r * Math.pow(lit, 0.8), out.g * lit, out.b * Math.pow(lit, 1.05));
    }
    const quad = (a?: number, b?: number, c?: number, d?: number) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; idx.push(a, b, c, a, c, d); };
    for (const { i: bi, j: bj, k: bk } of lists) for (let k = bk; k < bk + B; k++) for (let j = bj; j < bj + B; j++) for (let i = bi; i < bi + B; i++) {
      const a = F(i, j, k) < 0, g = (x: number, y: number, z: number) => at.get(x + sx * (y + sy * z)), px = lo[0] + i * cell, py = lo[1] + j * cell, pz = lo[2] + k * cell;
      if (hole && px > hole[0][0] && px < hole[1][0] && py > hole[0][1] && py < hole[1][1] && pz > hole[0][2] && pz < hole[1][2]) continue;
      if (j && k && a !== F(i + 1, j, k) < 0) { const q = [g(i, j - 1, k - 1), g(i, j, k - 1), g(i, j, k), g(i, j - 1, k)] as const; if (a) quad(q[0], q[1], q[2], q[3]); else quad(q[3], q[2], q[1], q[0]); }
      if (i && k && a !== F(i, j + 1, k) < 0) { const q = [g(i - 1, j, k - 1), g(i - 1, j, k), g(i, j, k), g(i, j, k - 1)] as const; if (a) quad(q[0], q[1], q[2], q[3]); else quad(q[3], q[2], q[1], q[0]); }
      if (i && j && a !== F(i, j, k + 1) < 0) { const q = [g(i - 1, j - 1, k), g(i, j - 1, k), g(i, j, k), g(i - 1, j, k)] as const; if (a) quad(q[0], q[1], q[2], q[3]); else quad(q[3], q[2], q[1], q[0]); }
    }
    const r: Sculpted = { pos, nor, col, idx };
    if (crisp) cutEdges(r, own);
    return r;
  }
}
export interface Sculpted { pos: number[]; nor: number[]; col: number[]; idx: number[] }

const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

interface Rgb { r: number; g: number; b: number }
interface Own extends Rgb { list: Shape[]; lit: number }
const same = (a: Rgb, b: Rgb) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.004;
/** Cuts every triangle whose corners differ in color along the line where the color changes. */
function cutEdges(m: Sculpted, own: Own[]) {
  const { pos, nor, col, idx } = m, out: number[] = [], cuts = new Map<number, [number, number]>(), n = own.length, probe: Rgb = { r: 0, g: 0, b: 0 };
  const add = (a: number, b: number, t: number, c: Rgb) => {
    for (const v of [pos, nor]) for (let k = 0; k < 3; k++) v.push(v[a * 3 + k]! + (v[b * 3 + k]! - v[a * 3 + k]!) * t);
    const lit = own[a]!.lit + (own[b]!.lit - own[a]!.lit) * t; own.push({ ...own[a]!, ...c, list: own[a]!.list, lit }); col.push(c.r * Math.pow(lit, 0.8), c.g * lit, c.b * Math.pow(lit, 1.05));
    return pos.length / 3 - 1;
  };
  /** Two points at the same place on an edge, one in each color. */
  const cut = (a: number, b: number): [number, number] => {
    if (a > b) { const [p, q] = cut(b, a); return [q, p]; }
    const key = a * n + b, had = cuts.get(key); if (had) return had;
    let lo = 0, hi = 1;
    for (let i = 0; i < 6; i++) { const t = (lo + hi) / 2; probe.r = probe.g = probe.b = 0; distance(own[a]!.list, pos[a * 3]! + (pos[b * 3]! - pos[a * 3]!) * t, pos[a * 3 + 1]! + (pos[b * 3 + 1]! - pos[a * 3 + 1]!) * t, pos[a * 3 + 2]! + (pos[b * 3 + 2]! - pos[a * 3 + 2]!) * t, probe, true); if (same(probe, own[a]!)) lo = t; else hi = t; }
    const t = (lo + hi) / 2, made: [number, number] = [add(a, b, t, own[a]!), add(a, b, t, own[b]!)]; cuts.set(key, made); return made;
  };
  for (let i = 0; i < idx.length; i += 3) {
    const v = [idx[i]!, idx[i + 1]!, idx[i + 2]!], eq = [0, 1, 2].map((k) => same(own[v[k]!]!, own[v[(k + 1) % 3]!]!));
    if (eq[0] && eq[1]) { out.push(...v); continue; }
    const lone = eq[1] ? 0 : eq[2] ? 1 : eq[0] ? 2 : -1;
    if (lone >= 0) { const a = v[lone]!, b = v[(lone + 1) % 3]!, c = v[(lone + 2) % 3]!, [ab, ba] = cut(a, b), [ac, ca] = cut(a, c); out.push(a, ab, ac, ba, b, c, ba, c, ca); continue; }
    // three colors at once: each corner keeps its own share
    const mid = v.map((a, k) => add(add(v[(k + 1) % 3]!, v[(k + 2) % 3]!, 0.5, own[a]!), a, 1 / 3, own[a]!));
    for (let k = 0; k < 3; k++) { const a = v[k]!, [ab] = cut(a, v[(k + 1) % 3]!), [ac] = cut(a, v[(k + 2) % 3]!); out.push(a, ab, mid[k]!, a, mid[k]!, ac); }
  }
  m.idx = out;
}

/** Distance to the whole, blending each shape in turn. Also mixes the colors when asked. */
function distance(shapes: Shape[], x: number, y: number, z: number, out?: Rgb, crisp = false): number {
  let d = 1;
  const x0 = x;
  for (const s of shapes) {
    const k = s.k, b = s.b;
    x = s.mirror && x0 < 0 ? -x0 : x0;
    // Too far off to change anything.
    if (d !== 1) { const u = x - b[0], v = y - b[1], w = z - b[2], reach = b[3] + k + (s.op === "add" ? d : s.op === "cut" ? -d : 0); if (reach <= 0 || u * u + v * v + w * w > reach * reach) continue; }
    const q = s.f(x, y, z);
    if (s.op === "add") {
      const h = d === 1 ? 1 : clamp(0.5 + (0.5 * (d - q)) / k), was = d;
      d = d === 1 ? q : d + (q - d) * h - k * h * (1 - h);
      // Colors change over a much shorter distance than shapes.
      if (out && crisp) { if (q < was) { out.r = s.c[0]; out.g = s.c[1]; out.b = s.c[2]; } }
      else if (out) { const w = h === 1 && k > 0.01 ? 1 : clamp(0.5 + (was - q) / 0.011); out.r += (s.c[0] - out.r) * w; out.g += (s.c[1] - out.g) * w; out.b += (s.c[2] - out.b) * w; }
    } else if (s.op === "cut") {
      const h = clamp(0.5 - (0.5 * (d + q)) / k);
      d = d + (-q - d) * h + k * h * (1 - h);
      if (out && s.a) { const w = s.a * clamp(h * 1.6); out.r += (s.c[0] - out.r) * w; out.g += (s.c[1] - out.g) * w; out.b += (s.c[2] - out.b) * w; }
    } else if (out && crisp && s.a === 1) { if (q < 0) { out.r = s.c[0]; out.g = s.c[1]; out.b = s.c[2]; } }
    else if (out) { const w = s.a * clamp(0.5 - q / k); if (w > 0) { out.r += (s.c[0] - out.r) * w; out.g += (s.c[1] - out.g) * w; out.b += (s.c[2] - out.b) * w; } }
  }
  return d;
}
function egg([a, b, c]: V3): Dist {
  return (x, y, z) => { const p = x / a, q = y / b, r = z / c, k0 = Math.sqrt(p * p + q * q + r * r), u = p / a, v = q / b, w = r / c, k1 = Math.sqrt(u * u + v * v + w * w); return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; };
}
function path(p: V3[], r: number[]): Dist {
  const n = p.length - 1, seg = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) { const a = p[i]!, b = p[i + 1]!, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; seg.set([a[0], a[1], a[2], d[0]!, d[1]!, d[2]!, 1 / (d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2 || 1e-9), r[i]!, r[i + 1]! - r[i]!], i * 9); }
  const over = (seg: Float64Array): Dist => (x, y, z) => {
    let best = 9;
    for (let i = 0; i < seg.length; i += 9) {
      const px = x - seg[i]!, py = y - seg[i + 1]!, pz = z - seg[i + 2]!, dx = seg[i + 3]!, dy = seg[i + 4]!, dz = seg[i + 5]!, t = clamp((px * dx + py * dy + pz * dz) * seg[i + 6]!), u = px - dx * t, v = py - dy * t, w = pz - dz * t;
      const d = Math.sqrt(u * u + v * v + w * w) - seg[i + 7]! - seg[i + 8]! * t; if (d < best) best = d;
    }
    return best;
  };
  const whole = over(seg);
  if (n > 3) whole.near = (x, y, z, reach) => { const keep: number[] = []; for (let i = 0; i < n * 9; i += 9) { const one = seg.subarray(i, i + 9); if (over(one)(x, y, z) < reach) keep.push(...one); } return over(Float64Array.from(keep)); };
  return whole;
}
function slab([a, b, c]: V3, r: number): Dist {
  return (x, y, z) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(0, Math.max(p, q, s)) - r; };
}
