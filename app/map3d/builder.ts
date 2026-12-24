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
}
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
  /** Around-the-middle length of a round solid. */
  girth = 0;

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, side = 0): number {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.side.push(side);
    this.lo = Math.min(this.lo, y); this.hi = Math.max(this.hi, y);
    return this.side.length - 1;
  }
  /** Bottom left, bottom right, top right, top left, seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, side = 0) {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const l = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (l < 1e-12) return; // nothing to see
    const i = this.side.length;
    for (const p of [a, b, c, d]) this.vert(p[0], p[1], p[2], n[0]! / l, n[1]! / l, n[2]! / l, side);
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
  r.girth = PI2 * Math.max(...profile.map((p) => p[0]));
  flat.forEach((f, i) => {
    const [r0, y0] = profile[i]!, [r1, y1] = profile[i + 1]!;
    const n0 = soft && i > 0 ? unit(f[0] + flat[i - 1]![0], f[1] + flat[i - 1]![1]) : f;
    const n1 = soft && i + 1 < flat.length ? unit(f[0] + flat[i + 1]![0], f[1] + flat[i + 1]![1]) : f;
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
  private win: number[] = []; private spin: number[] = []; private idx: number[] = [];
  private m = new THREE.Matrix4();
  private turning: [number, number, number, number] | null = null;
  private seed = 0;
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
    this.turning = [speed + (wheel ? 100 : 0), p.x, p.y, p.z];
    draw();
    this.turning = keep;
    return this;
  }

  private put(r: Raw, p: Part): this {
    const m = this.m.clone().multiply(place(p.at ?? [0, 0, 0], p.rot ?? [0, 0, 0], p.scale ?? 1));
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), c = new THREE.Color(p.color);
    const n = r.side.length, base = this.glo.length, tall = Math.max(1e-6, r.hi - r.lo);
    const size = tall * Math.hypot(m.elements[4]!, m.elements[5]!, m.elements[6]!);
    const shade = p.shade ?? (p.glow ? 0 : Math.min(0.38, size * 1.6));
    const cell = p.win ? CELL[p.win >> 3]! : null;
    const floors = cell ? Math.max(1, Math.round(size / cell[1])) : 0;
    const girth = r.girth * Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!);
    this.seed = (this.seed + 0.137) % 0.9;
    for (let i = 0; i < n; i++) {
      v.set(r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!);
      const t = (v.y - r.lo) / tall, k = 1 - shade * (1 - t);
      v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.set(r.nor[i * 3]!, r.nor[i * 3 + 1]!, r.nor[i * 3 + 2]!).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(c.r * k, c.g * k, c.b * k);
      this.glo.push(p.glow ?? 0);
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
    const top = pts.map(([x, z]): P2 => [x * taper, z * taper]);
    pts.forEach((a, i) => {
      const j = (i + 1) % pts.length, q = pts[j]!, ta = top[i]!, tq = top[j]!;
      r.quad([a[0], 0, a[1]], [q[0], 0, q[1]], [tq[0], h - b, tq[1]], [ta[0], h - b, ta[1]], 1);
    });
    if (b > 0) {
      const lid = inset(top, b);
      top.forEach((a, i) => { const j = (i + 1) % top.length, q = top[j]!, la = lid[i]!, lq = lid[j]!; r.quad([a[0], h - b, a[1]], [q[0], h - b, q[1]], [lq[0], h, lq[1]], [la[0], h, la[1]]); });
      r.cap(lid, h);
    } else r.cap(top, h);
    return this.put(r, p);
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
    return this.put(kept(`cyl${r0.toFixed(4)}/${r1.toFixed(4)}/${h.toFixed(4)}/${s}`, () => lathe(r1 > 1e-4 ? [[r0, 0], [r1, h], [0, h]] : [[r0, 0], [0, h]], s, false)), p);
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
      const g = new THREE.IcosahedronGeometry(1, this.fine ? 1 : 0), a = g.getAttribute("position"), v = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i);
        const k = 0.86 + 0.16 * Math.sin(v.x * 5.1 + kind * 2.3) * Math.cos(v.y * 4.3 + kind) + 0.12 * Math.sin(v.z * 6.7 + kind * 1.7);
        a.setXYZ(i, v.x * k, Math.round(v.y * k * 4) / 4 * 0.4 + v.y * k * 0.6, v.z * k);
      }
      g.computeVertexNormals();
      return fromThree(g);
    }), { shade: 0.35, ...p, scale: mul(p.scale, r) });
  }

  private segs(n: number) { return this.fine ? Math.max(6, Math.round(n * this.smooth)) : Math.max(5, Math.round(n * 0.45 * this.smooth)); }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), size));
    set("position", this.pos, 3); set("normal", this.nor, 3); set("color", this.col, 3); set("glow", this.glo, 1);
    // Unset attributes read as zero in the shader, so only models that use these carry them.
    if (this.win.some((v) => v)) set("win", this.win, 3);
    if (this.spin.some((v) => v)) set("spin", this.spin, 4);
    const n = this.glo.length;
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}
const place = (at: V3, rot: V3, s: V3 | number) => new THREE.Matrix4().compose(
  new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
const mul = (s: V3 | number | undefined, r: number): V3 => (s === undefined ? [r, r, r] : typeof s === "number" ? [s * r, s * r, s * r] : [s[0] * r, s[1] * r, s[2] * r]);
