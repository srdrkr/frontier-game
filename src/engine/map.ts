import { Rng } from "./rng";
import { dist, GameMap, isSea, neighbors, Tile, tileAt, workRadius } from "./state";

export interface MapOptions {
  width: number;
  height: number;
  landFraction?: number; // 0..1, default 0.45
  /** Many small lands instead of a few big ones. */
  islands?: boolean;
  latticeFraction?: number; // share of land covered by lattice, default 0.15
}

/** Tileable-in-x value noise. */
function noiseField(rng: Rng, w: number, h: number, octaves: number, baseCell: number): Float64Array {
  const out = new Float64Array(w * h);
  let amp = 1, total = 0, cell = baseCell;
  for (let o = 0; o < octaves; o++) {
    const gw = Math.max(2, Math.round(w / cell)), gh = Math.max(2, Math.round(h / cell) + 1);
    const grid = Array.from({ length: gw * gh }, () => rng.next());
    const g = (gx: number, gy: number) => grid[(((gx % gw) + gw) % gw) + Math.min(gh - 1, gy) * gw] as number;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * gw, fy = (y / h) * (gh - 1);
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const sx = smooth(fx - x0), sy = smooth(fy - y0);
        const top = lerp(g(x0, y0), g(x0 + 1, y0), sx);
        const bot = lerp(g(x0, y0 + 1), g(x0 + 1, y0 + 1), sx);
        out[y * w + x]! += amp * lerp(top, bot, sy);
      }
    total += amp;
    amp *= 0.5;
    cell /= 2;
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total;
  return out;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function quantile(values: Float64Array, q: number): number {
  const s = Array.from(values).sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number;
}

export function generateMap(rng: Rng, opts: MapOptions): GameMap {
  const { width: w, height: h } = opts;
  const landFraction = opts.landFraction ?? (opts.islands ? 0.24 : 0.45);
  const latticeFraction = opts.latticeFraction ?? 0.15;
  const height = noiseField(rng, w, h, 5, Math.max(8, w / (opts.islands ? 8 : 6)));
  // push the poles toward sea a little so land sits in the middle latitudes
  for (let y = 0; y < h; y++) {
    const lat = Math.abs(y / (h - 1) - 0.5) * 2;
    for (let x = 0; x < w; x++) height[y * w + x]! -= Math.max(0, lat - 0.6) * 0.9;
  }
  const seaLine = quantile(height, 1 - landFraction);
  const landVals = Array.from(height).filter((v) => v >= seaLine).sort((a, b) => a - b);
  const landQ = (q: number) => landVals[Math.min(landVals.length - 1, Math.floor(q * landVals.length))] ?? seaLine;
  const l1 = landQ(0.45), l2 = landQ(0.78), l3 = landQ(0.94);
  const s2 = quantile(height, (1 - landFraction) * 0.55), s3 = quantile(height, (1 - landFraction) * 0.2);

  const rock = noiseField(rng, w, h, 4, Math.max(4, w / 10));
  const wet = noiseField(rng, w, h, 4, Math.max(6, w / 6));
  const lattice = noiseField(rng, w, h, 4, Math.max(4, w / 12));

  const tiles: Tile[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = height[y * w + x]!;
      let elevation: number;
      if (v < seaLine) elevation = v < s3 ? -3 : v < s2 ? -2 : -1;
      else elevation = v < l1 ? 0 : v < l2 ? 1 : v < l3 ? 2 : 3;
      tiles.push({
        x, y, elevation, rainfall: 1, rockiness: 0, cover: "none", resource: "none", river: false,
        feature: "none", improvements: [], owner: null, workedBy: null, settlement: null,
      });
    }
  const map: GameMap = { width: w, height: h, tiles };

  // Rainfall: wind blows east to west; moisture recharges over sea and is wrung out by high ground.
  for (let y = 0; y < h; y++) {
    let moisture = 1.0;
    for (let i = 0; i < w * 2; i++) {
      const x = w - 1 - (i % w);
      const t = tiles[y * w + x]!;
      if (isSea(t)) moisture = Math.min(1.2, moisture + 0.15);
      else {
        moisture -= 0.04 + t.elevation * 0.08;
        moisture = Math.max(0, moisture);
      }
      if (i >= w) {
        const lat = Math.abs(y / (h - 1) - 0.5) * 2; // 0 equator .. 1 pole
        const r = moisture * 0.6 + wet[y * w + x]! * 0.8 - lat * 0.25;
        t.rainfall = r < 0.45 ? 0 : r < 0.75 ? 1 : 2;
      }
    }
  }

  // Rockiness: noise plus height.
  for (const t of tiles) {
    if (isSea(t)) continue;
    const r = rock[t.y * w + t.x]! + t.elevation * 0.12;
    t.rockiness = r < 0.5 ? 0 : r < 0.68 ? 1 : 2;
  }

  // Lattice: land and sea patches.
  const landTiles = tiles.filter((t) => !isSea(t));
  const latVals = new Float64Array(landTiles.map((t) => lattice[t.y * w + t.x]!));
  const latLine = quantile(latVals, 1 - latticeFraction);
  for (const t of tiles) {
    const v = lattice[t.y * w + t.x]!;
    if (!isSea(t) && v >= latLine) t.cover = "lattice";
    else if (isSea(t) && t.elevation === -1 && v >= latLine + 0.04) t.cover = "lattice";
  }

  // Groves on wet, flat or rolling land.
  for (const t of landTiles) if (t.cover === "none" && t.rainfall >= 1 && t.rockiness < 2 && rng.chance(0.08)) t.cover = "grove";

  // Rivers: start on high wet ground and run downhill.
  const sources = landTiles.filter((t) => t.elevation >= 2 && t.rainfall >= 1);
  const riverCount = Math.round(landTiles.length / 120);
  for (let i = 0; i < riverCount && sources.length; i++) {
    let cur: Tile | null = rng.pick(sources);
    for (let steps = 0; cur && steps < 25 && !isSea(cur); steps++) {
      cur.river = true;
      const c: Tile = cur;
      const down = neighbors(map, c.x, c.y).filter((n) => !n.river && n.elevation <= c.elevation);
      if (!down.length) break;
      down.sort((a, b) => a.elevation - b.elevation);
      cur = down[0]!.elevation < c.elevation ? down[0]! : rng.pick(down);
    }
  }

  // Resources.
  for (const t of tiles) {
    if (rng.chance(isSea(t) ? 0.02 : 0.05)) t.resource = rng.pick(["nutrients", "materials", "power"] as const);
  }

  // Features.
  const obelisks = Math.max(2, Math.round(landTiles.length / 250));
  const caches = Math.max(6, Math.round(landTiles.length / 60));
  for (let i = 0; i < obelisks; i++) rng.pick(landTiles).feature = "obelisk";
  for (let i = 0; i < caches; i++) {
    const t = rng.pick(landTiles);
    if (t.feature === "none") t.feature = "cache";
  }
  const wreck = rng.pick(landTiles);
  if (wreck.feature === "none") wreck.feature = "arbiterWreck";
  return map;
}

/** Simple site score used for starting positions and AI settling. */
export function siteScore(map: GameMap, t: Tile): number {
  if (isSea(t) || t.cover === "lattice") return -Infinity;
  let s = 0;
  for (const n of workRadius(map, t.x, t.y)) {
    if (isSea(n)) s += 1.2;
    else {
      s += n.rainfall * 0.9 + (n.rockiness === 1 ? 0.6 : 0) + (n.elevation >= 1 ? 0.3 : 0);
      if (n.cover === "lattice") s -= 1;
      if (n.river) s += 0.5;
    }
    if (n.resource !== "none") s += 1.5;
  }
  if (t.river) s += 1;
  return s;
}

export function pickStarts(rng: Rng, map: GameMap, count: number, minDistance: number, spread = false): Tile[] {
  const mass = landmassSizes(map);
  const land = map.tiles.filter((t) => !isSea(t) && t.cover !== "lattice" && t.y > 2 && t.y < map.height - 3);
  const scored = land.map((t) => ({ t, s: siteScore(map, t) + rng.next() })).sort((a, b) => b.s - a.s);
  // On an island world nobody shares a small island, and the big ones don't take everyone.
  const rootOf = spread ? landmassSizes(map, true) : null, total = land.length;
  const full = (t: Tile, picks: Tile[]) => { if (!rootOf) return false; const k = rootOf.get(tileIndex(map, t)), cap = Math.max(1, Math.round((count * (mass.get(tileIndex(map, t)) ?? 0)) / total)); return picks.filter((p) => rootOf.get(tileIndex(map, p)) === k).length >= cap; };
  // Prefer landmasses with room for several settlements; relax if the map can't seat everyone.
  for (const minMass of [80, 40, 20, 0])
    for (let d = minDistance; d >= 4; d--) {
      const picks: Tile[] = [];
      for (const { t } of scored) {
        if ((mass.get(tileIndex(map, t)) ?? 0) < minMass) continue;
        if (full(t, picks)) continue;
        if (picks.every((p) => dist(map, p.x, p.y, t.x, t.y) >= d)) picks.push(t);
        if (picks.length === count) return picks;
      }
    }
  throw new Error("map too small for the number of factions");
}

/** Size of the connected land area (8-way, with wrap) that each land tile belongs to, keyed by tile index. With `byId`, the index of its first tile instead. */
function landmassSizes(map: GameMap, byId = false): Map<number, number> {
  const out = new Map<number, number>();
  for (const start of map.tiles) {
    const si = tileIndex(map, start);
    if (isSea(start) || out.has(si)) continue;
    const members: number[] = [si];
    out.set(si, 0);
    for (let i = 0; i < members.length; i++) {
      const t = map.tiles[members[i]!]!;
      for (const n of neighbors(map, t.x, t.y)) {
        const ni = tileIndex(map, n);
        if (!isSea(n) && !out.has(ni)) { out.set(ni, 0); members.push(ni); }
      }
    }
    for (const m of members) out.set(m, byId ? si : members.length);
  }
  return out;
}

export const tileIndex = (map: GameMap, t: { x: number; y: number }) => t.y * map.width + t.x;
export { tileAt };
