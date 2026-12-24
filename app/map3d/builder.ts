import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type V3 = [number, number, number];
export interface Part { at?: V3; rot?: V3; scale?: V3 | number; color: string; glow?: number }

const cache = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) { g = make(); cache.set(key, g); }
  return g;
};

/** Assembles one vertex-colored model out of simple solids. */
export class Builder {
  private parts: THREE.BufferGeometry[] = [];

  add(src: THREE.BufferGeometry, p: Part): this {
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.deleteAttribute("uv");
    const s = p.scale ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(p.at ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
      typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    );
    g.applyMatrix4(m);
    const n = g.getAttribute("position").count;
    const c = new THREE.Color(p.color);
    const col = new Float32Array(n * 3), glow = new Float32Array(n).fill(p.glow ?? 0);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("glow", new THREE.BufferAttribute(glow, 1));
    this.parts.push(g);
    return this;
  }

  /** Box standing on `at`. */
  box(w: number, h: number, d: number, p: Part): this {
    return this.add(shape("box", () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), { ...p, scale: [w, h, d] });
  }
  /** Cylinder, cone or prism standing on `at`. */
  cyl(r0: number, r1: number, h: number, p: Part, sides = 14): this {
    return this.add(shape(`cyl${r0}/${r1}/${h}/${sides}`, () => {
      const g = new THREE.CylinderGeometry(r1, r0, h, sides).translate(0, h / 2, 0);
      if (sides > 8) return g;
      const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
    }), p);
  }
  ball(r: number, p: Part, detail = 14): this {
    return this.add(shape(`ball${detail}`, () => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7))), { ...p, scale: mul(p.scale, r) });
  }
  dome(r: number, p: Part, detail = 14): this {
    return this.add(shape(`dome${detail}`, () => new THREE.SphereGeometry(1, detail, Math.ceil(detail / 2.4), 0, Math.PI * 2, 0, Math.PI / 2)), { ...p, scale: mul(p.scale, r) });
  }
  ring(r: number, tube: number, p: Part, arc = Math.PI * 2): this {
    return this.add(shape(`ring${r}/${tube}/${arc}`, () => new THREE.TorusGeometry(r, tube, 8, 28, arc)), p);
  }
  gem(r: number, p: Part): this {
    return this.add(shape("gem", () => new THREE.OctahedronGeometry(1)), { ...p, scale: mul(p.scale, r) });
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)!;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}
const mul = (s: V3 | number | undefined, r: number): V3 => (s === undefined ? [r, r, r] : typeof s === "number" ? [s * r, s * r, s * r] : [s[0] * r, s[1] * r, s[2] * r]);
