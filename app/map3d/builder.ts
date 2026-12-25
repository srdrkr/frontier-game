import * as THREE from "three";

export type V3 = [number, number, number];
export type P2 = [number, number];
export interface Part {
  at?: V3; rot?: V3; scale?: V3 | number;
  color: string;
  /** Light given off. Add BLINK to make it flash. */
  glow?: number;
  /** Windows on the upright faces: a light color, plus RIBBON or FIN for the shape. */
  win?: number;
  /** How much darker the foot of the part is than its top. */
  shade?: number;
  /** What it is made of. Left out, the color decides. */
  surface?: Surface;
}
export type Surface = "paint" | "metal" | "glass" | "matte" | "leaf" | "smooth" | "skin" | "hair" | "cloth";
/** Roughness, metalness and how strongly panel seams show. */
const SURFACES: Record<Surface, [number, number, number]> = { paint: [0.4, 0, 1], metal: [0.32, 0.72, 0.8], glass: [0.08, 0.25, 0], matte: [0.92, 0, 0], leaf: [0.85, 0, 0], smooth: [0.34, 0, 0], skin: [0.52, 0, 0], hair: [0.6, 0, 0], cloth: [0.88, 0, 0] };
/** One slice of a sculpted body: half width, half height and squareness (2 is an ellipse, 6 nearly a box). */
export interface Slice { z: number; w: number; h: number; x?: number; y?: number; n?: number }
export const WARM = 1, COOL = 2, GREEN = 3, WHITE = 4, BLUE = 5, GOLD = 6;
export const RIBBON = 8, FIN = 16;
export const BLINK = 10;
/** Width and height of one window, by shape. */
const CELL: P2[] = [[0.021, 0.029], [0.06, 0.034], [0.024, 0.13]];
const PI2 = Math.PI * 2;

/** One solid before it is placed. Side faces that may carry windows are quads (or rings) flagged in `side`. */
class Raw {
  pos: number[] = []; nor: number[] = []; idx: number[] = [];
  /** Per vertex: 0 for no windows, 1 for a flat quad's corner, 2 + turn for a round wall. */
  side: number[] = [];
  lo = Infinity; hi = -Infinity;
  /** Tone of the vertices made while this is set: edges are painted lighter, sunken roofs darker. */
  tone = 1;
  rim: number[] = [];
  /** Around-the-middle length of a round solid. */
  girth = 0;

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, side = 0): number {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.side.push(side); this.rim.push(this.tone);
    this.lo = Math.min(this.lo, y); this.hi = Math.max(this.hi, y);
    return this.side.length - 1;
  }
  /** Bottom left, bottom right, top right, top left, seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, side = 0, normals?: [V3, V3, V3, V3]) {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const l = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (l < 1e-12) return; // nothing to see
    const i = this.side.length;
    [a, b, c, d].forEach((p, k) => { const m = normals?.[k] ?? [n[0]! / l, n[1]! / l, n[2]! / l]; this.vert(p[0], p[1], p[2], m[0]!, m[1]!, m[2]!, side); });
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Flat lid over an outline. */
  cap(pts: P2[], y: number, up = true) {
    const i = this.side.length;
    for (const [x, z] of pts) this.vert(x, y, z, 0, up ? 1 : -1, 0);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []) as [number, number, number][]) {
      const [p, q, r] = [pts[a]!, pts[b]!, pts[c]!];
      const down = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
      if (down === up) this.idx.push(i + a, i + c, i + b); else this.idx.push(i + a, i + b, i + c);
    }
  }
}

/** Drops repeated points and orders an outline so its side faces point outward. */
function wound(outline: P2[]): P2[] {
  const pts = outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; area += p[0] * q[1] - q[0] * p[1]; });
  return area > 0 ? [...pts].reverse() : pts;
}
/** Shrinks an outline by a fixed distance on every side. */
function inset(pts: P2[], d: number): P2[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n]!, b = pts[(i + 1) % n]!;
    const e0 = unit(p[0] - a[0], p[1] - a[1]), e1 = unit(b[0] - p[0], b[1] - p[1]);
    const n0: P2 = [e0[1], -e0[0]], n1: P2 = [e1[1], -e1[0]];
    const m = unit(n0[0] + n1[0], n0[1] + n1[1]);
    const k = d / Math.max(0.35, m[0] * n0[0] + m[1] * n0[1]);
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
}
/** Side normals at both ends of every edge of an outline. Shallow corners are smoothed, and long faces win, so chamfers read as rounded edges. */
function edgeNormals(pts: P2[]): [P2, P2][] {
  const n = pts.length, flat = pts.map((p, i) => { const q = pts[(i + 1) % n]!, e = unit(q[0] - p[0], q[1] - p[1]); return { x: -e[1], z: e[0], l: Math.hypot(q[0] - p[0], q[1] - p[1]) }; });
  const join = (i: number, j: number): P2 | null => { const a = flat[i]!, b = flat[j]!; if (a.x * b.x + a.z * b.z < 0.64) return null; const wa = a.l ** 3, wb = b.l ** 3; return unit(a.x * wa + b.x * wb, a.z * wa + b.z * wb); };
  return flat.map((f, i) => [join((i + n - 1) % n, i) ?? [f.x, f.z], join(i, (i + 1) % n) ?? [f.x, f.z]]);
}
const unit = (x: number, y: number): P2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

export const rect = (w: number, d: number, cut = 0): P2[] => {
  const x = w / 2, z = d / 2, c = Math.min(cut, x * 0.8, z * 0.8);
  return c <= 0 ? [[x, z], [x, -z], [-x, -z], [-x, z]] : [[x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c], [-x + c, z]];
};
export const ngon = (n: number, r: number, turn = 0): P2[] => Array.from({ length: n }, (_, i) => [Math.cos(turn - (i / n) * PI2) * r, Math.sin(turn - (i / n) * PI2) * r]);

const cache = new Map<string, Raw>();
const kept = (key: string, make: () => Raw) => { let r = cache.get(key); if (!r) { r = make(); cache.set(key, r); } return r; };

function fromThree(g: THREE.BufferGeometry): Raw {
  const r = new Raw(), p = g.getAttribute("position"), n = g.getAttribute("normal");
  for (let i = 0; i < p.count; i++) r.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
  r.idx = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
  g.dispose();
  return r;
}

function lathe(profile: P2[], seg: number, soft: boolean): Raw {
  const r = new Raw();
  const flat = profile.slice(1).map((q, i) => unit(q[1] - profile[i]![1], profile[i]![0] - q[0]));
  const long = profile.slice(1).map((q, i) => Math.hypot(q[0] - profile[i]![0], q[1] - profile[i]![1]));
  r.girth = PI2 * Math.max(...profile.map((p) => p[0]));
  flat.forEach((f, i) => {
    const [r0, y0] = profile[i]!, [r1, y1] = profile[i + 1]!;
    // A chamfer much shorter than its neighbor takes the neighbor's normal, so it reads as a rounded edge.
    const near = (j: number) => { const g = flat[j]; return !g ? f : soft ? unit(f[0] + g[0], f[1] + g[1]) : long[i]! < long[j]! * 0.4 ? g : f; };
    const n0 = near(i - 1), n1 = near(i + 1);
    const wall = Math.abs(f[1]) < 0.5, base = r.side.length;
    for (let k = 0; k <= seg; k++) {
      const a = -(k / seg) * PI2, c = Math.cos(a), s = Math.sin(a), side = wall ? 2 + k / seg : 0;
      r.vert(c * r0, y0, s * r0, c * n0[0], n0[1], s * n0[0], side);
      r.vert(c * r1, y1, s * r1, c * n1[0], n1[1], s * n1[0], side);
    }
    for (let k = 0; k < seg; k++) {
      const a = base + k * 2;
      if (r0 > 1e-6) r.idx.push(a, a + 2, a + 1);
      if (r1 > 1e-6) r.idx.push(a + 2, a + 3, a + 1);
    }
  });
  return r;
}

/** Assembles one vertex-colored model out of simple solids. `fine` is false for the plainer far-away version. */
export class Builder {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glo: number[] = [];
  private win: number[] = []; private surf: number[] = []; private spin: number[] = []; private idx: number[] = [];
  private m = new THREE.Matrix4();
  private turning: [number, number, number, number] | null = null;
  private drift = 0;
  private seed = 0;
  /** Size of the painted plates: 0 for buildings, 1 and up for larger ones. */
  plates = 0;
  /** Scales how many sides round parts get. */
  smooth = 1;

  constructor(readonly fine = true) {}

  get triangles() { return this.idx.length / 3; }

  /** Small parts that only the close-up version has. */
  detail(draw: () => void): this { if (this.fine) draw(); return this; }

  /** Everything drawn inside is moved, turned and scaled together. */
  group(at: V3, rot: number | V3, draw: () => void, scale: number | V3 = 1): this {
    const keep = this.m;
    this.m = keep.clone().multiply(place(at, typeof rot === "number" ? [0, rot, 0] : rot, scale));
    draw();
    this.m = keep;
    return this;
  }

  /** Everything drawn inside keeps turning about an upright axis at (x, z), or about the z axis when `wheel`. */
  turn(x: number, y: number, z: number, speed: number, draw: () => void, wheel = false): this {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.m), keep = this.turning;
    // The coordinate along the axis is not needed, so it carries the drift instead.
    this.turning = [speed + (wheel ? 100 : 0), p.x, wheel ? p.y : this.drift, wheel ? this.drift : p.z];
    draw();
    this.turning = keep;
    return this;
  }

  /** Everything drawn inside drifts up and down by `amount`. */
  float(amount: number, draw: () => void): this {
    this.turning = [200, 0, this.drift = amount, 0];
    draw();
    this.turning = null; this.drift = 0;
    return this;
  }

  private put(r: Raw, p: Part): this {
    const m = this.m.clone().multiply(place(p.at ?? [0, 0, 0], p.rot ?? [0, 0, 0], p.scale ?? 1));
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), c = new THREE.Color(p.color);
    const n = r.side.length, base = this.glo.length, tall = Math.max(1e-6, r.hi - r.lo);
    const size = tall * Math.hypot(m.elements[4]!, m.elements[5]!, m.elements[6]!);
    const shade = p.shade ?? (p.glow ? 0 : Math.min(0.38, size * 1.6));
    const [rough, metal, seams] = SURFACES[p.surface ?? surfaceOf(c, p.glow ?? 0)], made = [rough, metal, seams && this.plates + seams * 0.9];
    const cell = p.win ? CELL[p.win >> 3]! : null;
    const floors = cell ? Math.max(1, Math.round(size / cell[1])) : 0;
    const girth = r.girth * Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!);
    this.seed = (this.seed + 0.137) % 0.9;
    for (let i = 0; i < n; i++) {
      v.set(r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!);
      const t = (v.y - r.lo) / tall, k = (1 - shade * (1 - t)) * r.rim[i]!;
      v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.set(r.nor[i * 3]!, r.nor[i * 3 + 1]!, r.nor[i * 3 + 2]!).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(c.r * k, c.g * k, c.b * k);
      this.glo.push(p.glow ?? 0); this.surf.push(...made);
      const side = cell ? r.side[i]! : 0;
      if (!side) this.win.push(0, 0, 0);
      else if (side >= 2) this.win.push((side - 2) * Math.max(3, Math.round(girth / cell![0])), t * floors, p.win! + 0.05 + this.seed);
      else {
        const q = i & 3, first = (base + i - q) * 3;
        let u = 0;
        if (q === 1 || q === 2) {
          const a = this.pos, e = (base + i - q + 1) * 3;
          u = Math.max(1, Math.round(Math.hypot(a[e]! - a[first]!, a[e + 1]! - a[first + 1]!, a[e + 2]! - a[first + 2]!) / cell![0]));
        }
        this.win.push(u, t * floors, p.win! + 0.05 + this.seed);
      }
      this.spin.push(...(this.turning ?? [0, 0, 0, 0]));
    }
    const flip = m.determinant() < 0;
    for (let i = 0; i < r.idx.length; i += 3) this.idx.push(base + r.idx[i]!, base + r.idx[i + (flip ? 2 : 1)]!, base + r.idx[i + (flip ? 1 : 2)]!);
    return this;
  }

  /** An outline on the ground raised to height `h`, with its top edge beveled. `taper` scales the top. */
  slab(outline: P2[], h: number, p: Part, bevel = 0.008, taper = 1): this {
    const r = new Raw(), pts = wound(outline), b = this.fine ? Math.min(bevel, h * 0.45) : 0;
    const top = pts.map(([x, z]): P2 => [x * taper, z * taper]), side = edgeNormals(pts), up: V3 = [0, 1, 0];
    const lid = b > 0 ? inset(top, b) : top;
    pts.forEach((a, i) => {
      const j = (i + 1) % pts.length, q = pts[j]!, ta = top[i]!, tq = top[j]!, [m, k] = side[i]!, na: V3 = [m[0], 0, m[1]], nq: V3 = [k[0], 0, k[1]];
      r.quad([a[0], 0, a[1]], [q[0], 0, q[1]], [tq[0], h - b, tq[1]], [ta[0], h - b, ta[1]], 1, [na, nq, nq, na]);
      // The bevel carries the light around the edge.
      if (b > 0) { const la = lid[i]!, lq = lid[j]!; r.tone = 1.22; r.quad([ta[0], h - b, ta[1]], [tq[0], h - b, tq[1]], [lq[0], h, lq[1]], [la[0], h, la[1]], 0, [na, nq, up, up]); r.tone = 1; }
    });
    // Buildings get a parapet around a sunken roof.
    const across = Math.min(...[0, 1].map((k) => Math.max(...lid.map((q) => q[k]!)) - Math.min(...lid.map((q) => q[k]!))));
    if (p.win && this.fine && h > 0.02 && across > 0.032) {
      const inner = inset(lid, 0.0035), y = h - 0.0065;
      lid.forEach((a, i) => { const j = (i + 1) % lid.length, q = lid[j]!, c = inner[i]!, e = inner[j]!; r.tone = 1.15; r.quad([a[0], h, a[1]], [q[0], h, q[1]], [e[0], h, e[1]], [c[0], h, c[1]]); r.tone = 0.8; r.quad([c[0], h, c[1]], [e[0], h, e[1]], [e[0], y, e[1]], [c[0], y, c[1]]); });
      r.tone = 0.72; r.cap(inner, y);
    } else r.cap(lid, h);
    return this.put(r, p);
  }
  /** A pool of light on the ground, bright in the middle and gone at the edge. */
  pool(r: number, ground: string, p: Part, seg = 10): this {
    const first = this.glo.length;
    this.put(kept(`pool${seg}`, () => { const o = new Raw(); o.vert(0, 0, 0, 0, 1, 0); for (let k = 0; k <= seg; k++) o.vert(Math.cos((k / seg) * PI2), 0, -Math.sin((k / seg) * PI2), 0, 1, 0); for (let k = 1; k <= seg; k++) o.idx.push(0, k, k + 1); return o; }), { shade: 0, surface: "matte", ...p, scale: r });
    const c = new THREE.Color(ground);
    for (let i = first + 1; i < this.glo.length; i++) { this.glo[i] = 0; this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b; }
    return this;
  }
  /** Beveled box standing on `at`. */
  block(w: number, h: number, d: number, p: Part, bevel = 0.007, taper = 1): this {
    return this.slab(rect(w, d, this.fine ? bevel : 0), h, p, bevel, taper);
  }
  /** Closed box centered on `at`: for parts that show their underside. */
  box(w: number, h: number, d: number, p: Part): this {
    return this.put(kept("box", () => fromThree(new THREE.BoxGeometry(1, 1, 1))), { shade: 0.12, ...p, scale: [w, h, d] });
  }
  /** Flat-sided column that can taper and twist on the way up. */
  prism(sides: number, r0: number, r1: number, h: number, p: Part, twist = 0, steps = twist ? 7 : 1): this {
    const r = new Raw(), n = this.fine ? steps : Math.min(2, steps);
    for (let k = 0; k < n; k++) {
      const ring = (t: number) => ngon(sides, r0 + (r1 - r0) * t, twist * t).map(([x, z]): V3 => [x, h * t, z]);
      const lo = ring(k / n), hi = ring((k + 1) / n);
      lo.forEach((a, i) => { const j = (i + 1) % sides; r.quad(a, lo[j]!, hi[j]!, hi[i]!, 1); });
    }
    if (r1 > 1e-4) r.cap(ngon(sides, r1, twist), h);
    return this.put(r, p);
  }
  /** A profile of [radius, height] points spun into a solid. `soft` rounds the joins. */
  lathe(profile: P2[], p: Part, seg = 20, soft = false): this { return this.put(lathe(profile, this.segs(seg), soft), p); }
  /** Cylinder or cone standing on `at`. */
  cyl(r0: number, r1: number, h: number, p: Part, seg = 14): this {
    const s = this.segs(seg);
    const b = this.fine && r1 > 0.013 && h > 0.012 ? Math.min(0.006, r1 * 0.16, h * 0.3) : 0;
    return this.put(kept(`cyl${r0.toFixed(4)}/${r1.toFixed(4)}/${h.toFixed(4)}/${s}/${b > 0}`, () => lathe(r1 <= 1e-4 ? [[r0, 0], [0, h]] : b ? [[r0, 0], [r1, h - b], [r1 - b, h], [0, h]] : [[r0, 0], [r1, h], [0, h]], s, false)), p);
  }
  /** Rod between two points. */
  rod(a: V3, b: V3, r: number, p: Part, seg = 6): this {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const s = Math.max(3, this.fine ? seg : Math.min(4, seg));
    return this.put(kept(`rod${s}`, () => lathe([[1, 0], [1, 1], [0, 1]], s, false)), { shade: 0, ...p, at: a, rot: [e.x, e.y, e.z], scale: [r, len, r] });
  }
  ball(r: number, p: Part, seg = 16): this {
    const s = this.segs(seg), n = Math.max(4, Math.round(s * 0.6));
    return this.put(kept(`ball${s}`, () => lathe(Array.from({ length: n + 1 }, (_, i): P2 => [Math.max(0, Math.sin((i / n) * Math.PI)), -Math.cos((i / n) * Math.PI)]), s, true)), { shade: p.glow ? 0 : 0.25, ...p, scale: mul(p.scale, r) });
  }
  dome(r: number, p: Part, seg = 18): this {
    const s = this.segs(seg), n = Math.max(3, Math.round(s * 0.34));
    return this.put(kept(`dome${s}`, () => lathe(Array.from({ length: n + 1 }, (_, i): P2 => [Math.max(0, Math.cos((i / n) * Math.PI / 2)), Math.sin((i / n) * Math.PI / 2)]), s, true)), { shade: p.glow ? 0 : 0.2, ...p, scale: mul(p.scale, r) });
  }
  /** A smooth body through a row of slices along z, like the fuselage of a plane. `span` draws only part of its length. */
  loft(slices: Slice[], p: Part, seg = 20, span: P2 = [0, 1], grow = 0): this {
    const r = new Raw(), n = this.segs(seg), k = slices.length - 1, steps = Math.max(1, Math.round(k * (this.fine ? 2 : 1) * (span[1] - span[0])));
    const at = (t: number, f: (s: Slice) => number) => {
      const x = Math.min(k - 1e-9, Math.max(0, t * k)), i = Math.floor(x), u = x - i, g = (j: number) => f(slices[Math.max(0, Math.min(k, j))]!);
      const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
      // Half-strength spline: smooth without bulging past the slices.
      const m0 = (c - a) * 0.4, m1 = (d - b) * 0.4, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c + (u3 - u2) * m1;
    };
    const point = (t: number, q: number): V3 => {
      const e = 2 / Math.max(1.4, at(t, (s) => s.n ?? 2.6)), a = q * PI2, c = Math.cos(a), s = Math.sin(a);
      const w = Math.max(0, at(t, (o) => o.w)) + grow, h = Math.max(0, at(t, (o) => o.h)) + grow;
      return [at(t, (o) => o.x ?? 0) + Math.sign(c) * Math.abs(c) ** e * w, at(t, (o) => o.y ?? 0) + Math.sign(s) * Math.abs(s) ** e * h, at(t, (o) => o.z)];
    };
    const rows = Array.from({ length: steps + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => point(span[0] + ((span[1] - span[0]) * i) / steps, (j % n) / n)));
    const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    rows.forEach((row, i) => row.forEach((v, j) => {
      const u = sub(row[(j + 1) % n]!, row[(j + n - 1) % n]!), w = sub(rows[Math.min(steps, i + 1)]![j]!, rows[Math.max(0, i - 1)]![j]!);
      const m: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m);
      const end: V3 = [0, 0, i < steps / 2 ? -Math.sign(w[2]) || -1 : Math.sign(w[2]) || 1];
      const o = l > 1e-12 ? ([m[0] / l, m[1] / l, m[2] / l] as V3) : end;
      r.vert(...v, ...o);
      if (i < steps && j < n) { const a = i * (n + 1) + j, b = a + n + 1; r.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }));
    // flat ends, where the body stops short of a point
    for (const [i, z] of [[0, -1], [steps, 1]] as const) {
      const row = rows[i]!; if (Math.hypot(...sub(row[0]!, row[Math.floor(n / 2)]!)) < 1e-3) continue;
      const c = r.vert((row[0]![0] + row[Math.floor(n / 2)]![0]) / 2, (row[0]![1] + row[Math.floor(n / 2)]![1]) / 2, row[0]![2], 0, 0, z), first = r.side.length;
      for (const v of row) r.vert(...v, 0, 0, z);
      for (let j = 0; j < n; j++) if (z > 0) r.idx.push(c, first + j, first + j + 1); else r.idx.push(c, first + j + 1, first + j);
    }
    return this.put(r, p);
  }
  /** A sculpted part from one joint to another. Slices are [t from 0 to 1 along it, half width, half depth, shift in depth]. `up` is the way its depth faces. */
  limb(a: V3, b: V3, slices: [number, number, number, number?][], p: Part, o: { n?: number; seg?: number; up?: V3; span?: P2; grow?: number } = {}): this {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), steep = Math.abs(d.y) > len * 0.9;
    const m = new THREE.Matrix4().lookAt(d, new THREE.Vector3(), new THREE.Vector3(...(o.up ?? (steep ? [0, 0, 1] : [0, 1, 0]))));
    const e = new THREE.Euler().setFromRotationMatrix(m);
    return this.group(a, [e.x, e.y, e.z], () => this.loft(slices.map(([t, w, h, y = 0]) => ({ z: t * len, w, h, y, n: o.n ?? 2.6 })), { shade: 0.12, ...p }, o.seg ?? 12, o.span, o.grow));
  }
  /** A leafy clump: a ball broken up into lobes, lit from above. */
  bush(r: number, kind: number, p: Part): this {
    const cuts = !this.fine ? 0 : r < 0.03 ? 2 : 3;
    return this.put(kept(`bush${kind % 4}/${cuts}`, () => {
      const g = new THREE.IcosahedronGeometry(1, cuts), a = g.getAttribute("position"), v = new THREE.Vector3(), out = new Raw(), k = kind % 4;
      const lobe = (q: THREE.Vector3) => 0.8 + 0.2 * Math.abs(Math.sin(q.x * 3.3 + k * 1.9) + Math.sin(q.y * 3.7 + k) + Math.sin(q.z * 3.5 + k * 2.7)) * 0.62 + 0.05 * Math.sin(q.x * 13 + k) * Math.sin(q.y * 11) * Math.sin(q.z * 12);
      const push = (q: THREE.Vector3) => q.clone().multiplyScalar(lobe(q)), t = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).normalize();
        t.set(-v.z, 0.001, v.x).normalize(); b.crossVectors(v, t);
        const o = push(v), u = push(t.clone().multiplyScalar(0.06).add(v).normalize()).sub(o), w = push(b.clone().multiplyScalar(0.06).add(v).normalize()).sub(o);
        n.crossVectors(u, w).normalize(); if (n.dot(v) < 0) n.negate();
        n.addScaledVector(v, 0.35).normalize();
        out.vert(o.x, o.y, o.z, n.x, n.y, n.z);
      }
      out.idx = Array.from({ length: a.count }, (_, i) => i);
      g.dispose();
      return out;
    }), { shade: 0.55, surface: "leaf", ...p, scale: mul(p.scale, r) });
  }
  /** One skirt of a conifer: a cone whose hem is cut into boughs. */
  skirt(r: number, h: number, boughs: number, p: Part): this {
    const n = this.fine ? boughs : Math.ceil(boughs / 2);
    return this.put(kept(`skirt${r.toFixed(4)}/${h.toFixed(4)}/${n}`, () => {
      const o = new Raw(), tip: V3 = [0, h, 0];
      for (let i = 0; i < n; i++) {
        const at = (k: number, q: number, y: number): V3 => { const a = -((i + k) / n) * PI2; return [Math.cos(a) * r * q, y, Math.sin(a) * r * q]; };
        const l = at(0, 0.62, h * 0.2), m = at(0.5, 1, -h * 0.06), e = at(1, 0.62, h * 0.2);
        for (const [a, b] of [[l, m], [m, e]] as const) { const j = o.side.length; for (const v of [a, b, tip]) { const q = Math.hypot(v[0], v[2]) || 1; const s = v === tip ? 0 : 0.8; o.vert(...v, ...(norm([(v[0] / q) * s, 0.65, (v[2] / q) * s]))); } o.idx.push(j, j + 1, j + 2); }
      }
      return o;
    }), { shade: 0.6, surface: "leaf", ...p });
  }
  /** Hoop lying flat, or part of one. */
  hoop(r: number, tube: number, p: Part, arc = PI2, seg = 36): this {
    const s = Math.max(6, Math.round(this.segs(seg) * Math.max(0.3, arc / PI2))), t = this.fine ? 7 : 4;
    return this.put(kept(`hoop${r.toFixed(4)}/${tube.toFixed(4)}/${arc.toFixed(3)}/${s}`, () => fromThree(new THREE.TorusGeometry(r, tube, t, s, arc).rotateX(Math.PI / 2))), { shade: 0, ...p });
  }
  /** Pipe along a smooth path. */
  tube(path: V3[], r: number, p: Part, closed = false, seg = 40): this {
    return this.put(fromThree(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q)), closed), this.segs(seg), r, this.fine ? 8 : 4, closed)), { shade: 0, ...p });
  }
  gem(r: number, p: Part): this {
    return this.put(kept("gem", () => fromThree(new THREE.OctahedronGeometry(1))), { shade: 0, ...p, scale: mul(p.scale, r) });
  }
  /** Lumpy boulder; `kind` picks one of a few shapes. */
  stone(r: number, kind: number, p: Part): this {
    return this.put(kept(`stone${kind}/${this.fine}`, () => {
      const g = new THREE.IcosahedronGeometry(1, this.fine ? 2 : 0), a = g.getAttribute("position"), v = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i);
        // Cut by a few planes, so it breaks into broad worn facets.
        let k = 1.05 + 0.05 * Math.sin(v.x * 7 + kind) * Math.sin(v.z * 6 + kind * 2);
        for (let j = 0; j < 9; j++) { const q = j * 2.4 + kind * 1.3, y = 1 - ((j + 0.5) / 9) * 1.7, w = Math.sqrt(Math.max(0, 1 - y * y)), d = v.x * Math.cos(q) * w + v.y * y + v.z * Math.sin(q) * w; if (d > 0.2) k = Math.min(k, (0.74 + 0.13 * Math.sin(j * 5.1 + kind * 2.9)) / d); }
        a.setXYZ(i, v.x * k, v.y * k, v.z * k);
      }
      g.computeVertexNormals();
      return fromThree(g);
    }), { shade: 0.4, surface: "matte", ...p, scale: mul(p.scale, r) });
  }

  /** Adds a mesh made elsewhere, with its own colors. */
  mesh(r: { pos: number[]; nor: number[]; col: number[]; idx: number[] }, surface: Surface): this {
    const base = this.glo.length, n = r.pos.length / 3, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(this.m), made = SURFACES[surface];
    for (let i = 0; i < n; i++) {
      v.fromArray(r.pos, i * 3).applyMatrix4(this.m); this.pos.push(v.x, v.y, v.z);
      v.fromArray(r.nor, i * 3).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(r.col[i * 3]!, r.col[i * 3 + 1]!, r.col[i * 3 + 2]!); this.glo.push(0); this.surf.push(...made); this.win.push(0, 0, 0); this.spin.push(0, 0, 0, 0);
    }
    for (const i of r.idx) this.idx.push(base + i);
    return this;
  }

  private segs(n: number) { return this.fine ? Math.max(6, Math.round(n * this.smooth)) : Math.max(5, Math.round(n * 0.45 * this.smooth)); }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), size));
    set("position", this.pos, 3); set("normal", this.nor, 3); set("color", this.col, 3); set("glow", this.glo, 1); set("surf", this.surf, 3);
    // Unset attributes read as zero in the shader, so only models that use these carry them.
    if (this.win.some((v) => v)) set("win", this.win, 3);
    if (this.spin.some((v) => v)) set("spin", this.spin, 4);
    const n = this.glo.length;
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}
const norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** Grays are metal, leaf greens are matte, the rest is paint. */
function surfaceOf(c: THREE.Color, glow: number): Surface {
  const q = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  if (glow > 0.3) return "glass";
  if (q.h > 0.18 && q.h < 0.42 && q.s > 0.2 && q.l < 0.62) return "leaf";
  return q.s < 0.2 && q.l < 0.74 ? "metal" : "paint";
}
const place = (at: V3, rot: V3, s: V3 | number) => new THREE.Matrix4().compose(
  new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
const mul = (s: V3 | number | undefined, r: number): V3 => (s === undefined ? [r, r, r] : typeof s === "number" ? [s * r, s * r, s * r] : [s[0] * r, s[1] * r, s[2] * r]);
