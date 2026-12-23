import type { GameMap, Tile } from "../../src/engine/state";

/** Height samples per tile edge. */
export const SUB = 6;

const LEVELS = [-0.95, -0.55, -0.2, 0.15, 0.4, 0.74, 1.15]; // elevation -3..3

function hash(x: number, y: number, k: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const tileHash = hash;

/** Value noise that repeats every `per` cells in x, so the world has no seam. */
function noise(x: number, y: number, per: number, k: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = ((x0 % per) + per) % per, b = (a + 1) % per;
  const top = hash(a, y0, k) * (1 - sx) + hash(b, y0, k) * sx;
  const bot = hash(a, y0 + 1, k) * (1 - sx) + hash(b, y0 + 1, k) * sx;
  return top * (1 - sy) + bot * sy;
}
const step = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The sculpted ground: tile elevations become soft terraces with wandering edges, and rugged tiles grow ridges.
 * World x and z are tile coordinates; a tile's center is (x + 0.5, y + 0.5).
 */
export class Heightfield {
  readonly cols: number;
  readonly rows: number;
  readonly data: Float32Array;

  constructor(readonly map: GameMap) {
    this.cols = map.width * SUB;
    this.rows = map.height * SUB + 1;
    this.data = new Float32Array(this.cols * this.rows);
    this.compute(0, 0, this.cols - 1, this.rows - 1);
  }

  /** Recomputes a sample range (columns wrap). */
  compute(c0: number, r0: number, c1: number, r1: number) {
    for (let r = Math.max(0, r0); r <= Math.min(this.rows - 1, r1); r++)
      for (let c = c0; c <= c1; c++) {
        const cc = ((c % this.cols) + this.cols) % this.cols;
        this.data[r * this.cols + cc] = this.sculpt(cc / SUB, r / SUB);
      }
  }

  private tile(x: number, y: number): Tile {
    const { map } = this;
    const yy = Math.max(0, Math.min(map.height - 1, y));
    return map.tiles[yy * map.width + (((x % map.width) + map.width) % map.width)]!;
  }

  private sculpt(x: number, z: number): number {
    const W = this.map.width;
    const wx = x + (noise(x * 1.5, z * 1.5, W * 1.5, 1) - 0.5) * 0.5 + (noise(x * 4, z * 4, W * 4, 2) - 0.5) * 0.16;
    const wz = z + (noise(x * 1.5, z * 1.5, W * 1.5, 3) - 0.5) * 0.5 + (noise(x * 4, z * 4, W * 4, 4) - 0.5) * 0.16;
    const fx = wx - 0.5, fz = wz - 0.5;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const sx = step(0.2, 0.8, fx - ix), sz = step(0.2, 0.8, fz - iz);
    let h = 0, rough = 0, flat = 0;
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const t = this.tile(ix + i, iz + j);
        const w = (i ? sx : 1 - sx) * (j ? sz : 1 - sz);
        h += LEVELS[t.elevation + 3]! * w;
        if (t.elevation >= 0) rough += (t.rockiness / 2) * w;
        if (t.settlement !== null) flat += w;
      }
    const n = noise(x * 2, z * 2, W * 2, 5);
    const ridge = 1 - Math.abs(noise(x * 2.5, z * 2.5, W * 2.5, 6) * 2 - 1);
    const fine = 1 - Math.abs(noise(x * 5, z * 5, W * 5, 7) * 2 - 1);
    const land = step(-0.02, 0.14, h);
    const amp = land * (1 - flat);
    h += amp * ((n - 0.5) * 0.07 + rough * rough * (ridge * ridge * 0.42 + fine * 0.12) + rough * 0.05 * fine);
    return h;
  }

  /** Smooth ground height at a world position. */
  at(x: number, z: number): number {
    const gx = x * SUB, gz = Math.max(0, Math.min(this.rows - 1.001, z * SUB));
    const c = Math.floor(gx), r = Math.floor(gz);
    const fx = gx - c, fz = gz - r;
    const c0 = ((c % this.cols) + this.cols) % this.cols, c1 = (c0 + 1) % this.cols;
    const d = this.data, o = r * this.cols, p = (r + 1) * this.cols;
    return (d[o + c0]! * (1 - fx) + d[o + c1]! * fx) * (1 - fz) + (d[p + c0]! * (1 - fx) + d[p + c1]! * fx) * fz;
  }

  /** Height something should stand at: the highest ground (or water) under a small footprint. */
  stand(x: number, z: number, r = 0.2): number {
    return Math.max(0, this.at(x, z), this.at(x - r, z), this.at(x + r, z), this.at(x, z - r), this.at(x, z + r));
  }
}
