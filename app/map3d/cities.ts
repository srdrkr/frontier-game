import type * as THREE from "three";
import { BLINK, BLUE, Builder, COOL, FIN, GOLD, GREEN, ngon, type P2, rect, RIBBON, type V3, WARM, WHITE } from "./builder";

const PI = Math.PI;
/** Turn that faces the player's view. */
const FRONT = PI / 4;
const DARK = "#2b2d38", STEEL = "#9aa1b0", LEAF = "#5fae4a", LEAF2 = "#3f8a48", LAWN = "#6f9d4a";

export const settlementTier = (size: number) => (size < 3 ? 1 : size < 6 ? 2 : size < 10 ? 3 : size < 15 ? 4 : 5);

// ------------------------------------------------------------------ street plans

/** One building lot. Local z points away from the center. */
interface Lot { x: number; z: number; rot: number; w: number; d: number; /** 0 at the center, 1 at the rim. */ t: number; outline: P2[] }
interface Plan { /** Room for the centerpiece, when the plan sets it. */ core?: number; lots: Lot[]; rim: P2[]; lamps: [number, number, number][] }
type Rand = () => number;

const rng = (seed: number): Rand => () => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 13), 0x297a2d39); t ^= t >>> 16; return (t >>> 0) / 4294967296; };

/** Ring roads and avenues around a plaza. */
function radial(R: number, core: number, avenues: number): Plan {
  const lots: Lot[] = [], lamps: Plan["lamps"] = [];
  const from = core + 0.03, to = R - 0.045, bands = Math.max(1, Math.round((to - from) / 0.128)), step = (to - from) / bands;
  for (let b = 0; b < bands; b++) {
    const r0 = from + b * step, r1 = r0 + step - 0.024, mid = (r0 + r1) / 2;
    for (let s = 0; s < avenues; s++) {
      const a0 = (s / avenues) * 2 * PI + 0.02 / mid, a1 = ((s + 1) / avenues) * 2 * PI - 0.02 / mid;
      const n = Math.max(1, Math.round(((a1 - a0) * mid) / 0.132)), gap = 0.016 / mid;
      for (let k = 0; k < n; k++) {
        const b0 = a0 + ((a1 - a0) * k) / n + (k ? gap / 2 : 0), b1 = a0 + ((a1 - a0) * (k + 1)) / n - (k < n - 1 ? gap / 2 : 0), a = (b0 + b1) / 2;
        const arc = (r: number, f: number): P2 => { const q = (b0 + (b1 - b0) * f) - a; return [-Math.sin(q) * r, Math.cos(q) * r - mid]; };
        lots.push({ x: Math.cos(a) * mid, z: Math.sin(a) * mid, rot: PI / 2 - a, w: Math.min((b1 - b0) * r0 * 1.05, 0.15), d: r1 - r0, t: bands === 1 ? 0.5 : b / (bands - 1), outline: [arc(r1, 0), arc(r1, 0.5), arc(r1, 1), arc(r0, 1), arc(r0, 0.5), arc(r0, 0)] });
      }
    }
    const m = Math.round(r1 * 60);
    for (let k = 0; k < m; k++) { const a = (k / m) * 2 * PI; lamps.push([Math.cos(a) * (r1 + 0.012), Math.sin(a) * (r1 + 0.012), -a]); }
  }
  return { lots, lamps, rim: ngon(40, R) };
}

/** Square blocks on a grid. */
function grid(R: number, core: number): Plan {
  const E = R * 0.9, n = Math.max(3, Math.round((E * 2) / 0.15)), p = ((E - 0.012) * 2) / n, w = p - 0.026;
  const lots: Lot[] = [], lamps: Plan["lamps"] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i - (n - 1) / 2) * p, z = (j - (n - 1) / 2) * p, far = Math.max(Math.abs(x), Math.abs(z));
    if (far < core * 0.95) continue;
    lots.push({ x, z, rot: Math.abs(x) > Math.abs(z) ? (x > 0 ? PI / 2 : -PI / 2) : z > 0 ? 0 : PI, w, d: w, t: Math.min(1, (far - core) / (E - core - p / 2)), outline: rect(w, w, 0.012) });
  }
  for (let i = 0; i <= n; i++) for (let k = 0; k < n * 3; k++) {
    const a = (i - n / 2) * p, c = ((k + 0.5) / (n * 3) - 0.5) * n * p;
    if (Math.max(Math.abs(a), Math.abs(c)) < core * 0.95) continue;
    lamps.push([a, c, PI / 2], [c, a, 0]);
  }
  return { lots, lamps, rim: rect(E * 2 + 0.05, E * 2 + 0.05, 0.07) };
}

/** Honeycomb of six-sided lots. */
function honeycomb(R: number, tier: number): Plan {
  const rows = [2, 2, 3, 3, 4][tier - 1]!, p = (0.918 * R - 0.015) / (rows * 0.866 + 0.5), lots: Lot[] = [], lamps: Plan["lamps"] = [];
  const core = rows > 2 ? p * 1.3 : p * 0.62;
  for (let q = -8; q <= 8; q++) for (let r = -rows; r <= rows; r++) {
    const x = p * (q + r / 2), z = p * r * 0.866, d = Math.hypot(x, z);
    if (d < core || Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > rows) continue;
    lots.push({ x, z, rot: 0, w: p - 0.03, d: p - 0.03, t: Math.min(1, (d - core) / Math.max(0.01, p * rows - core)), outline: ngon(6, (p - 0.024) / 1.732, PI / 6) });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * PI; lamps.push([x + (Math.cos(a) * p) / 2, z + (Math.sin(a) * p) / 2, PI / 2 - a]); }
  }
  return { core, lots, lamps, rim: ngon(6, R * 1.06) };
}

// ------------------------------------------------------------------ shared pieces

/** What a building gets to work with, in its lot's own frame. */
interface Site { w: number; d: number; h: number; t: number; i: number; r: Rand; color: string }

function tree(b: Builder, x: number, z: number, s: number, y = 0) {
  const k = Math.round((x * 7 + z * 13) * 100) & 3;
  b.cyl(0.0042 * s, 0.0026 * s, 0.024 * s, { at: [x, y, z], color: "#7a4c2e", surface: "matte" }, 5);
  if (k === 3) b.skirt(0.017 * s, 0.03 * s, 9, { at: [x, y + 0.014 * s, z], color: LEAF2 }).skirt(0.0135 * s, 0.028 * s, 8, { at: [x, y + 0.029 * s, z], rot: [0, 0.6, 0], color: LEAF });
  else b.bush(0.0195 * s, k, { at: [x, y + 0.035 * s, z], scale: [1, 1.1, 1], rot: [0, x * 90, 0], color: s > 1 ? LEAF : LEAF2 });
}
function park(b: Builder, l: Lot, r: Rand) {
  b.slab(l.outline.map(([x, z]): P2 => [x * 0.86, z * 0.86]), 0.011, { color: LAWN });
  const pond = r() < 0.4;
  if (pond) b.cyl(l.w * 0.24, l.w * 0.24, 0.0125, { at: [l.w * 0.12, 0, 0], color: "#3fb8dd", glow: 0.2, surface: "glass" }, 14);
  for (let k = 0; k < (b.fine ? 7 : 3); k++) { const x = (r() - 0.5) * l.w * 0.8, z = (r() - 0.5) * l.d * 0.7; if (!pond || Math.hypot(x - l.w * 0.12, z) > l.w * 0.28) tree(b, x, z, 0.8 + r() * 0.7, 0.01); }
}
function roofClutter(b: Builder, w: number, d: number, y: number, r: Rand) {
  b.detail(() => {
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) b.block(0.01 + r() * 0.012, 0.006 + r() * 0.01, 0.01 + r() * 0.008, { at: [(r() - 0.5) * w * 0.6, y - 0.0065, (r() - 0.5) * d * 0.6], color: k % 2 ? STEEL : "#6b7180" }, 0.002);
    if (r() < 0.4) mast(b, (r() - 0.5) * w * 0.5, y, (r() - 0.5) * d * 0.5, 0.05 + r() * 0.05);
  });
}
function mast(b: Builder, x: number, y: number, z: number, h: number, color = "#ff4a3d") {
  b.rod([x, y, z], [x, y + h, z], 0.0018, { color: "#dfe3ea" }, 4).gem(0.005, { at: [x, y + h, z], color, glow: BLINK + 3 });
}
function pad(b: Builder, l: Site) {
  const r = Math.min(l.w, l.d) * 0.5;
  b.cyl(r, r, 0.014, { color: "#444857" }, 20).hoop(r * 0.8, 0.0025, { at: [0, 0.0145, 0], color: l.color, glow: 1.2 }).block(r * 0.9, 0.0025, r * 0.2, { at: [0, 0.0135, 0], color: "#fff3d0", glow: 0.5 });
  shuttle(b, [0, 0.026, 0], 0.6, l.color);
  for (let k = 0; k < 4; k++) b.gem(0.004, { at: [Math.cos(k * PI / 2 + 0.8) * r, 0.018, Math.sin(k * PI / 2 + 0.8) * r], color: "#ffd27a", glow: BLINK + 3 });
}
function shuttle(b: Builder, at: V3, rot: number, color: string) {
  b.group(at, rot, () => {
    b.loft([{ z: -0.026, w: 0.006, h: 0.005 }, { z: -0.016, w: 0.011, h: 0.009 }, { z: 0.006, w: 0.0095, h: 0.0085 }, { z: 0.027, w: 0.002, h: 0.002, y: -0.002 }], { color: "#f4f6fa", surface: "smooth" }, 10);
    for (const x of [-1, 1]) b.limb([x * 0.006, -0.001, -0.004], [x * 0.027, 0.001, -0.018], [[0, 0.013, 0.002], [1, 0.005, 0.0008]], { color }, { n: 2, seg: 6 });
    b.gem(0.006, { at: [0, 0, -0.027], color: "#ffb347", glow: 2.5 }).ball(0.0065, { at: [0, 0.0055, 0.01], scale: [0.8, 0.6, 1.4], color: "#24506f", surface: "glass" }, 8);
  });
}

/** Upright fins standing off the faces of a square tower, for real depth on the walls. `taper` matches the tower's. */
function fins(b: Builder, w: number, d: number, h: number, y: number, n: number, color: string, taper = 1) {
  b.detail(() => {
    const T = 0.0032;
    for (let f = 0; f < 4; f++) {
      const across = f % 2 ? d : w, out = f % 2 ? w : d;
      b.group([0, y, 0], (f * PI) / 2, () => { for (let k = 0; k <= n; k++) { const x = (k / n - 0.5) * (across - 0.004); b.rod([x, 0, out / 2], [x * taper, h, (out / 2) * taper], k % n ? T * 0.6 : T, { color, surface: "smooth" }, 4); } });
    }
  });
}
/** Thin slabs that ring a tower between floors. */
function ledges(b: Builder, w: number, d: number, h: number, y: number, n: number, color: string, taper = 1) {
  b.detail(() => { for (let k = 1; k <= n; k++) { const t = k / (n + 1), q = 1 + (taper - 1) * t; b.box(w * q + 0.007, 0.0035, d * q + 0.007, { at: [0, y + h * t, 0], color, surface: "smooth" }); } });
}

// ------------------------------------------------------------------ faction kits

interface Kit {
  plan: "radial" | "grid" | "honeycomb";
  paving: string; street: string; lamp: string;
  /** Size of the central plaza at a given tier. */
  core: (tier: number) => number;
  center: (b: Builder, h: number, r: number, tier: number, color: string, rand: Rand) => void;
  /** Building types, picked by lot. Early ones favor the center. */
  tall: ((b: Builder, s: Site) => void)[];
  low: ((b: Builder, s: Site) => void)[];
}

const CREAM = "#f4e4cf", SAND = "#e6c39d", CLAY = "#d98a62";
/** Terracotta campus: domes, terraced gardens, a bell tower. */
const anthropic: Kit = {
  plan: "radial", paving: "#d3b797", street: "#8d7467", lamp: "#ffc27a", core: (t) => 0.1 + t * 0.007,
  center(b, h, r, tier, color) {
    b.cyl(r, r, 0.014, { color: "#e9d2b4" }, 28).hoop(r * 0.93, 0.004, { at: [0, 0.015, 0], color, glow: 0.8 });
    // cloister of arches
    const n = b.fine ? 14 : 7;
    for (let k = 0; k < n; k++) { const a = (k / n) * 2 * PI; b.cyl(0.006, 0.006, 0.04, { at: [Math.cos(a) * r * 0.78, 0.014, Math.sin(a) * r * 0.78], color: CREAM }, 6); }
    b.lathe([[r * 0.7, 0.052], [r * 0.86, 0.052], [r * 0.86, 0.06], [r * 0.7, 0.068], [r * 0.7, 0.052]], { color: CLAY }, 28);
    // campanile
    const w = 0.082 + tier * 0.004;
    b.block(w * 1.25, 0.05, w * 1.25, { at: [0, 0.01, 0], color: SAND }).block(w, h, w, { at: [0, 0.055, 0], color: CREAM, win: WARM + FIN }, 0.008, 0.86);
    fins(b, w, w, h, 0.055, 3, "#fff3e0", 0.86); ledges(b, w, w, h, 0.055, 2, CLAY, 0.86);
    const top = 0.055 + h;
    b.block(w * 1.08, 0.014, w * 1.08, { at: [0, top - 0.004, 0], color: CLAY });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) b.block(w * 0.2, 0.05, w * 0.2, { at: [x * w * 0.34, top + 0.01, z * w * 0.34], color: CREAM }, 0.002);
    b.gem(w * 0.2, { at: [0, top + 0.034, 0], color: "#ffd9a0", glow: 2 });
    b.block(w * 1.06, 0.012, w * 1.06, { at: [0, top + 0.06, 0], color: CLAY }).lathe([[w * 0.46, 0], [w * 0.46, 0.012], [w * 0.38, 0.045], [w * 0.2, 0.075], [0, 0.092]], { at: [0, top + 0.072, 0], color, glow: 0.1, surface: "smooth" }, 18, true);
    // a small sunburst on the finial
    b.group([0, top + 0.19, 0], FRONT, () => { for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2 + 0.2, l = k % 2 ? 0.024 : 0.034; b.rod([0, 0, 0], [Math.cos(a) * l, Math.sin(a) * l, 0], 0.0032, { color: "#ffb48a", glow: 1.3 }, 4); } });
    b.rod([0, top + 0.15, 0], [0, top + 0.19, 0], 0.003, { color: CLAY });
    if (tier >= 3) for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI + 0.3; tree(b, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 1.1, 0.014); }
  },
  tall: [
    (b, s) => { // stepped terraces with gardens on every level
      const n = 3 + Math.floor(s.r() * 2), h = s.h / n;
      for (let k = 0; k < n; k++) {
        const w = s.w * (0.9 - k * 0.17), d = s.d * (0.9 - k * 0.17), y = k * h;
        b.block(w, h, d, { at: [0, y, 0], color: k % 2 ? SAND : CREAM, win: WARM }).block(w * 1.03, 0.006, d * 1.03, { at: [0, y + h - 0.005, 0], color: CLAY }, 0.002); fins(b, w, d, h - 0.006, y, 2, "#fbeedd");
        if (k < n - 1) b.detail(() => { for (const [x, z] of [[0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [0, 0.44]] as const) b.ball(0.009, { at: [x * w, y + h + 0.005, z * d], color: LEAF, shade: 0.4 }, 7); });
      }
      b.dome(s.w * 0.17, { at: [0, s.h, 0], color: s.color, glow: 0.08 }, 14);
    },
    (b, s) => { // round tower with a lantern
      const r = Math.min(s.w, s.d) * 0.38;
      b.lathe([[r * 1.12, 0], [r * 1.12, 0.022], [r, 0.026], [r * 0.9, s.h], [r * 1.02, s.h + 0.004], [r * 1.02, s.h + 0.014], [r * 0.8, s.h + 0.014]], { color: s.i % 2 ? CREAM : SAND, win: WARM }, 18);
      b.detail(() => {
        const at = (t: number) => r * (1 - 0.1 * t);
        for (const t of [0.34, 0.68]) b.lathe([[at(t), -0.002], [at(t) + 0.0045, 0.001], [at(t) + 0.0045, 0.0045], [at(t), 0.007]], { at: [0, 0.026 + (s.h - 0.026) * t, 0], color: CLAY }, 18);
        for (let k = 0; k < 8; k++) b.group([0, s.h + 0.012, 0], (k / 8) * PI * 2, () => b.tube([[r * 0.9, 0, 0], [r * 0.65, r * 0.6, 0], [r * 0.2, r * 0.84, 0]], 0.0018, { color: "#f0b48f" }, false, 9));
      });
      b.dome(r * 0.9, { at: [0, s.h + 0.012, 0], scale: [1, 0.95, 1], color: CLAY, glow: 0.05, surface: "smooth" }, 18).cyl(r * 0.18, r * 0.18, 0.018, { at: [0, s.h + 0.01 + r * 0.8, 0], color: "#ffe0b0", glow: 1.2 }, 8).dome(r * 0.2, { at: [0, s.h + 0.028 + r * 0.8, 0], color: CLAY }, 8);
    },
  ],
  low: [
    (b, s) => { // dome hall
      const r = Math.min(s.w, s.d) * 0.4, h = s.h * 0.35 + 0.02;
      b.block(s.w * 0.88, h * 0.6, s.d * 0.86, { color: SAND, win: WARM }).cyl(r, r * 0.97, h, { color: CREAM, win: WARM + FIN }, 20).dome(r, { at: [0, h, 0], scale: [1, 0.85, 1], color: s.i % 2 ? CLAY : "#eab08a", surface: "smooth" }, 22).hoop(r * 1.01, 0.003, { at: [0, h, 0], color: "#ffdcae", glow: 0.7 });
    },
    (b, s) => { // vaulted studio
      const h = s.h * 0.4 + 0.02, w = s.w * 0.86, d = s.d * 0.66;
      b.block(w, h, d, { color: CREAM, win: WARM });
      b.group([-w / 2, h, 0], [0, 0, -PI / 2], () => b.slab(Array.from({ length: 9 }, (_, k): P2 => [-Math.sin((k / 8) * PI) * d * 0.42, Math.cos((k / 8) * PI) * d * 0.5]), w, { color: CLAY, shade: 0.08 }, 0.004));
      b.detail(() => { tree(b, w * 0.34, s.d * 0.4, 0.9); tree(b, -w * 0.3, s.d * 0.42, 1.1); });
    },
    (b, s) => { // courtyard house
      const h = s.h * 0.32 + 0.025, w = s.w * 0.9, d = s.d * 0.9, k = 0.24;
      for (const [x, z, a, c] of [[0, -1, w, d * k], [-1, 0, w * k, d], [1, 0, w * k, d]] as const) b.block(a, h * (z ? 1.35 : 1), c, { at: [x * (w - w * k) * 0.5, 0, z * (d - d * k) * 0.5], color: z ? CREAM : SAND, win: WARM }).block(a * 1.04, 0.006, c * 1.06, { at: [x * (w - w * k) * 0.5, h * (z ? 1.35 : 1), z * (d - d * k) * 0.5], color: CLAY }, 0.002);
      tree(b, 0, d * 0.1, 1.4); b.detail(() => tree(b, w * 0.12, d * 0.3, 0.9));
    },
  ],
};

/** Slim ribs that climb the corners of a twisting tower. */
function ribs(b: Builder, sides: number, r0: number, r1: number, h: number, y: number, twist: number, color: string, w = 0.0032) {
  b.detail(() => { for (let k = 0; k < sides; k++) { const path = Array.from({ length: twist ? 6 : 2 }, (_, i, a = 0): V3 => { const t = i / (twist ? 5 : 1); a = twist * t - (k / sides) * PI * 2; const r = (r0 + (r1 - r0) * t) * 1.02; return [Math.cos(a) * r, y + h * t, Math.sin(a) * r]; }); for (let i = 1; i < path.length; i++) b.rod(path[i - 1]!, path[i]!, w, { color, surface: "smooth" }, 5); } });
}
const MINT = "#d9ebe3", CHALK = "#fbfcfb";
/** White hexagons around a green light. */
const openai: Kit = {
  plan: "honeycomb", paving: "#c9d6d0", street: "#5d736f", lamp: "#5dffc8", core: () => 0.15,
  center(b, h, r, tier, color) {
    b.slab(ngon(6, r * 1.02, PI / 6), 0.016, { color: CHALK });
    b.prism(6, 0.03, 0.02, h * 1.05, { at: [0, 0.016, 0], color: "#2dffb4", glow: 1.1 }, 0.8);
    for (let k = 0; k < 6; k++) b.group([0, 0.016, 0], (k / 6) * PI * 2, () => {
      // six blades wrap the core, each leaning on the next
      b.group([0.022, 0, 0.052], [-0.06, 0.32, 0], () => b.slab([[-0.036, -0.007], [0.04, -0.007], [0.046, 0], [0.04, 0.007], [-0.036, 0.007]], h * (1.18 - (k % 2) * 0.16), { color: k % 2 ? MINT : CHALK, win: GREEN + RIBBON }, 0.004, 0.42).detail(() => { for (const x of [-0.036, 0.046]) b.rod([x, 0, 0], [x * 0.42, h * (1.18 - (k % 2) * 0.16), 0], 0.0042, { color: CHALK, surface: "smooth" }, 6); }));
    });
    b.turn(0, 0, 0, 0.35, () => { b.hoop(r * 0.86, 0.006, { at: [0, h * 0.42, 0], color: CHALK }, PI * 2, 48); for (let k = 0; k < 6; k++) b.gem(0.012, { at: [Math.cos((k / 6) * PI * 2) * r * 0.86, h * 0.42, Math.sin((k / 6) * PI * 2) * r * 0.86], color: "#6dffd0", glow: 1.6 }); });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2 + PI / 6; b.rod([Math.cos(a) * r * 0.92, 0.01, Math.sin(a) * r * 0.92], [Math.cos(a) * r * 0.86, h * 0.42, Math.sin(a) * r * 0.86], 0.004, { color: "#b9cfc6" }); }
    if (tier >= 4) b.gem(0.022, { at: [0, h * 1.22, 0], scale: [0.7, 1.6, 0.7], color, glow: 2 });
  },
  tall: [
    (b, s) => { // twisting tower
      const r = s.w * 0.44;
      b.prism(6, r * 1.1, r * 1.1, 0.02, { color: MINT, win: GREEN }).prism(6, r, r * 0.66, s.h, { at: [0, 0.018, 0], color: s.i % 3 ? CHALK : MINT, win: GREEN + RIBBON }, 0.75 * (s.i % 2 ? 1 : -1));
      ribs(b, 6, r, r * 0.66, s.h, 0.018, 0.75 * (s.i % 2 ? 1 : -1), CHALK);
      b.prism(6, r * 0.72, r * 0.72, 0.005, { at: [0, s.h + 0.014, 0], rot: [0, -0.75 * (s.i % 2 ? 1 : -1), 0], color: CHALK });
      b.prism(6, r * 0.5, r * 0.3, 0.02, { at: [0, s.h + 0.018, 0], color: s.color, glow: 0.5 });
      if (s.i % 2) mast(b, 0, s.h + 0.03, 0, 0.06, "#5dffc8");
    },
    (b, s) => { // cluster of three shafts
      for (const [a, k] of [[0.3, 1], [2.4, 0.76], [4.5, 0.58]] as const) {
        const x = Math.cos(a) * s.w * 0.23, z = Math.sin(a) * s.w * 0.23, r = s.w * 0.25;
        b.prism(6, r, r, s.h * k, { at: [x, 0, z], rot: [0, PI / 6, 0], color: k === 1 ? CHALK : MINT, win: GREEN }).group([x, 0, z], PI / 6, () => ribs(b, 6, r, r, s.h * k, 0, 0, CHALK, 0.0026)).prism(6, r * 0.8, r * 0.55, 0.012, { at: [x, s.h * k, z], rot: [0, PI / 6, 0], color: k === 1 ? s.color : "#eafff6", glow: k === 1 ? 0.6 : 0.3 });
      }
    },
  ],
  low: [
    (b, s) => { // glasshouse
      const r = s.w * 0.48;
      b.prism(6, r, r, 0.022, { color: MINT, win: GREEN }).prism(6, r * 0.9, r * 0.42, s.h * 0.28 + 0.02, { at: [0, 0.022, 0], color: "#62d6ab", glow: 0.3, surface: "glass" });
      b.detail(() => { for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2, h = s.h * 0.28 + 0.042; b.rod([Math.cos(a) * r * 0.91, 0.02, Math.sin(a) * r * 0.91], [Math.cos(a) * r * 0.43, h, Math.sin(a) * r * 0.43], 0.0026, { color: CHALK }, 4); } });
      b.prism(6, r * 0.44, r * 0.44, 0.005, { at: [0, s.h * 0.28 + 0.042, 0], color: CHALK });
    },
    (b, s) => { // stacked cells
      const r = s.w * 0.25, up = (s.h * 0.4 + 0.02) / 2;
      for (let k = 0; k < 7; k++) { const a = (k / 6) * PI * 2 + PI / 6, x = k < 6 ? Math.cos(a) * r * 1.25 : 0, z = k < 6 ? Math.sin(a) * r * 1.25 : 0, h = up * (1 + ((k * 3 + s.i) % 3) * 0.55); b.prism(6, r * 0.7, r * 0.7, h, { at: [x, 0, z], color: k % 2 ? CHALK : MINT, win: GREEN }).prism(6, r * 0.45, r * 0.45, 0.004, { at: [x, h, z], color: (k + s.i) % 3 ? "#9fd8c4" : LEAF, glow: (k + s.i) % 3 ? 0.3 : 0 }); }
    },
  ],
};

const INK = "#24304f", IVORY = "#f3f6fd";
/** Stacked discs, glass spheres and board-game plazas. */
const deepmind: Kit = {
  plan: "radial", paving: "#c6cfe0", street: "#55617f", lamp: "#a9cdff", core: (t) => 0.105 + t * 0.007,
  center(b, h, r, tier, color) {
    b.cyl(r, r, 0.014, { color: IVORY }, 30).hoop(r * 0.9, 0.004, { at: [0, 0.015, 0], color, glow: 1 });
    const n = Math.max(5, Math.round(h / 0.042)), step = h / n;
    for (let k = 0; k < n; k++) {
      const t = k / n, w = r * (0.62 - 0.26 * Math.sin(t * PI * 0.9) - t * 0.12);
      b.cyl(w * 0.86, w * 0.86, step * 0.62, { at: [0, 0.014 + k * step, 0], color: INK, win: BLUE + (k % 3 ? 0 : RIBBON) }, 24);
      b.lathe([[w * 0.8, 0], [w * 1.04, 0.003], [w * 1.04, step * 0.3], [w * 0.8, step * 0.4], [0, step * 0.4]], { at: [0, 0.014 + k * step + step * 0.6, 0], color: IVORY, shade: 0.1 }, 26);
    }
    const y = h + 0.05;
    b.ball(0.038 + tier * 0.002, { at: [0, y, 0], color, glow: 0.55, surface: "glass" }, 22);
    b.turn(0, 0, 0, 0.5, () => b.hoop(0.075, 0.004, { at: [0, y, 0], rot: [0.45, 0, 0], color: IVORY, glow: 0.35 }, PI * 2, 44).ball(0.009, { at: [0, y + 0.0325, -0.0675], color: "#ffffff", glow: 1.4 }, 8));
    b.turn(0, 0, 0, -0.32, () => b.hoop(0.1, 0.003, { at: [0, y, 0], rot: [0, 0, 0.7], color: "#9cc4ff", glow: 0.9 }, PI * 2, 48));
  },
  tall: [
    (b, s) => { // stacked plates
      const n = Math.max(3, Math.round(s.h / 0.045)), st = s.h / n, r = Math.min(s.w, s.d) * 0.42;
      for (let k = 0; k < n; k++) { const w = r * (1 - k * 0.035), x = Math.sin(k * 0.9 + s.i) * 0.004; b.cyl(w * 0.86, w * 0.86, st * 0.66, { at: [x, k * st, 0], color: INK, win: COOL }, 20).cyl(w, w, st * 0.34, { at: [x, (k + 0.66) * st, 0], color: k % 4 === 3 ? s.color : IVORY, shade: 0.05 }, 22); }
      if (s.i % 2) b.ball(r * 0.42, { at: [0, s.h + r * 0.36, 0], color: "#b7d5ff", glow: 0.35, surface: "glass" }, 14); else roofClutter(b, r, r, s.h, s.r);
    },
    (b, s) => { // sphere on a stem
      const r = Math.min(s.w, s.d) * 0.43, y = s.h * 0.8;
      b.cyl(r * 0.8, r * 0.7, 0.02, { color: IVORY, win: COOL }, 18).cyl(r * 0.3, r * 0.24, y, { color: INK, win: BLUE + FIN }, 12).ball(r, { at: [0, y, 0], color: s.i % 2 ? IVORY : s.color, glow: 0.06, surface: "smooth" }, 26);
      b.hoop(r * 1.02, r * 0.09, { at: [0, y, 0], color: INK }).hoop(r * 1.1, 0.003, { at: [0, y, 0], color: "#a9cdff", glow: 1.4 });
    },
  ],
  low: [
    (b, s) => { // a board with a game in progress
      const w = Math.min(s.w, s.d) * 0.92;
      b.block(w, 0.022, w, { color: "#dcb57c" });
      b.detail(() => { for (let k = -2; k <= 2; k++) b.box(w * 0.86, 0.0012, 0.0014, { at: [0, 0.0225, k * w * 0.2], color: "#5b4326" }).box(0.0014, 0.0012, w * 0.86, { at: [k * w * 0.2, 0.0225, 0], color: "#5b4326" }); });
      for (let k = 0; k < 9; k++) { const x = Math.floor(s.r() * 5) - 2, z = Math.floor(s.r() * 5) - 2; b.ball(w * 0.085, { at: [x * w * 0.2, 0.027, z * w * 0.2], scale: [1, 0.5, 1], color: k % 2 ? "#ffffff" : "#1b2136" }, 10); }
    },
    (b, s) => { // domed lab
      const r = Math.min(s.w, s.d) * 0.42;
      b.cyl(r, r, 0.03, { color: IVORY, win: COOL }, 22).dome(r * 0.88, { at: [0, 0.03, 0], scale: [1, 0.75, 1], color: "#8db9f5", glow: 0.25, surface: "glass" }, 20);
      b.detail(() => { for (let k = 0; k < 4; k++) b.hoop(r * 0.89, 0.0022, { at: [0, 0.03, 0], rot: [-PI / 2, 0, 0], scale: [1, 1, 0.75], color: IVORY }, PI, 20).group([0, 0, 0], (k * PI) / 4, () => b.hoop(r * 0.89, 0.0022, { at: [0, 0.03, 0], rot: [-PI / 2, 0, 0], scale: [1, 1, 0.75], color: IVORY }, PI, 20)); });
    },
    (b, s) => { // three offset discs
      const r = Math.min(s.w, s.d) * 0.3, h = s.h * 0.22 + 0.016;
      for (const [x, z, k] of [[-0.18, -0.12, 1.5], [0.2, -0.04, 1], [-0.02, 0.22, 0.66]] as const) b.cyl(r, r, h * k, { at: [x * s.w, 0, z * s.d], color: IVORY, win: BLUE + RIBBON }, 20).cyl(r * 0.92, r * 0.92, 0.004, { at: [x * s.w, h * k, z * s.d], color: k === 1 ? s.color : LAWN }, 18);
    },
  ],
};

const FROST = "#e9f0ff", PALE = "#a9c4ee";
/** Glass slabs and bridges around a great blue loop. */
const meta: Kit = {
  plan: "grid", paving: "#c3cee2", street: "#5a6784", lamp: "#7fb8ff", core: () => 0.15,
  center(b, h, r, _tier, color) {
    b.slab(rect(r * 1.75, r * 1.75, 0.03), 0.014, { color: FROST }).block(r * 1.3, 0.012, r * 1.3, { at: [0, 0.014, 0], color: "#4fb6e8", glow: 0.2, surface: "glass" });
    b.group([0, 0.03, 0], FRONT, () => {
      const a = r * 1.12, up = h * 0.42 + 0.05, path = Array.from({ length: 24 }, (_, k): V3 => { const t = (k / 24) * PI * 2; return [Math.cos(t) * a, up + Math.sin(2 * t) * h * 0.4, Math.sin(t) * 0.03]; });
      b.tube(path, 0.026, { color, glow: 0.3, surface: "smooth" }, true, 88);
      b.detail(() => b.tube(path.map(([x, y, z]): V3 => [x * 1.0, y, z + 0.027]), 0.004, { color: "#cfe4ff", glow: 1.5 }, true, 88));
      for (const x of [-0.62, 0.62]) b.rod([x * a, 0, 0], [x * a, up - h * 0.36, 0], 0.011, { color: FROST }, 10);
      b.rod([0, 0, 0], [0, up, 0], 0.013, { color: FROST }, 10).ball(0.03, { at: [0, up, 0], color: FROST }, 14);
    });
  },
  tall: [
    (b, s) => { // twin slabs joined by bridges
      const w = s.w * 0.34, d = s.d * 0.86, k = 0.72 + s.r() * 0.2;
      for (const [x, m] of [[-1, 1], [1, k]] as const) { b.block(w, s.h * m, d, { at: [x * s.w * 0.27, 0, 0], color: x < 0 ? FROST : PALE, win: BLUE + RIBBON }).group([x * s.w * 0.27, 0, 0], 0, () => fins(b, w, d, s.h * m, 0, 2, "#ffffff")).block(w * 0.8, 0.005, d * 0.9, { at: [x * s.w * 0.27, s.h * m, 0], color: x < 0 ? s.color : LAWN, glow: x < 0 ? 0.3 : 0 }, 0.002); }
      for (const y of [0.4, 0.66]) b.box(s.w * 0.24, 0.016, 0.018, { at: [0, s.h * y, y === 0.4 ? 0.02 : -0.02], color: "#6fc2ff", glow: 0.7 });
    },
    (b, s) => { // sail: a curved slab
      const n = 8, R = s.w * 0.62, out: P2[] = [];
      for (let k = 0; k <= n; k++) { const a = -0.85 + (k / n) * 1.7; out.push([Math.sin(a) * R, Math.cos(a) * R - R * 0.78]); }
      for (let k = n; k >= 0; k--) { const a = -0.8 + (k / n) * 1.6; out.push([Math.sin(a) * R * 0.66, Math.cos(a) * R * 0.66 - R * 0.78]); }
      b.detail(() => { for (let k = 0; k <= n; k += 2) b.rod([out[k]![0], 0, out[k]![1]], [out[k]![0], s.h + 0.008, out[k]![1]], 0.0026, { color: "#ffffff", surface: "smooth" }, 5); });
      b.slab(out, s.h, { color: FROST, win: BLUE }, 0.004).slab(out.map(([x, z]): P2 => [x * 0.94, z * 0.94]), 0.005, { at: [0, s.h, 0], color: s.color, glow: 0.25 });
      b.block(s.w * 0.5, s.h * 0.42, s.d * 0.32, { at: [0, 0, -s.d * 0.26], color: PALE, win: COOL });
    },
  ],
  low: [
    (b, s) => { // long hall under a roof garden
      const h = s.h * 0.28 + 0.026;
      b.block(s.w * 0.94, h, s.d * 0.8, { color: FROST, win: BLUE + RIBBON }).block(s.w * 0.88, 0.006, s.d * 0.72, { at: [0, h, 0], color: LAWN }, 0.002);
      for (let k = 0; k < (b.fine ? 5 : 2); k++) tree(b, (k / 4 - 0.5) * s.w * 0.7, ((k % 2) - 0.5) * s.d * 0.36, 0.8, h + 0.005);
      b.block(s.w * 0.2, 0.018, s.d * 0.2, { at: [s.w * 0.26, h, -s.d * 0.16], color: s.color, glow: 0.2 });
    },
    (b, s) => { // stepped boxes
      const h = s.h * 0.3 + 0.03;
      b.block(s.w * 0.9, h * 0.5, s.d * 0.9, { color: PALE, win: COOL }).block(s.w * 0.6, h * 0.55, s.d * 0.6, { at: [-s.w * 0.12, h * 0.5, -s.d * 0.12], color: FROST, win: BLUE }).block(s.w * 0.3, h * 0.45, s.d * 0.3, { at: [-s.w * 0.2, h * 1.05, -s.d * 0.2], color: s.color, glow: 0.12, win: WHITE });
      roofClutter(b, s.w * 0.5, s.d * 0.5, h * 1.05, s.r);
    },
  ],
};

const PANES = ["#f25022", "#7fba00", "#00a4ef", "#ffb900"], PLASTER = "#f1f4f8", SILVER = "#c5d1de";
/** Tidy office blocks and data halls around a four-color tower. */
const microsoft: Kit = {
  plan: "grid", paving: "#cbd2da", street: "#656d80", lamp: "#ffe6b0", core: () => 0.15,
  center(b, h, r) {
    b.slab(rect(r * 1.75, r * 1.75, 0.02), 0.016, { color: PLASTER });
    const w = r * 0.66;
    [[-1, -1, 1], [1, -1, 0.84], [-1, 1, 0.7], [1, 1, 0.54]].forEach(([x, z, k], i) => {
      const c = PANES[i]!, y = h * k! * 1.12, X = x! * (w / 2 + 0.006), Z = z! * (w / 2 + 0.006);
      b.block(w, y, w, { at: [X, 0.016, Z], color: PLASTER, win: COOL + RIBBON }, 0.012);
      b.group([X, 0, Z], 0, () => { fins(b, w, w, y - w * 0.4, 0.016, 3, "#ffffff"); b.block(w * 1.12, 0.022, w * 1.12, { at: [0, 0.014, 0], color: SILVER, win: WARM }, 0.004); });
      // each tower wears its pane as a crown
      b.block(w * 1.03, w * 0.86, w * 1.03, { at: [X, 0.016 + y - w * 0.4, Z], color: c, glow: 0.3, surface: "glass" }, 0.012).detail(() => {
        // muntins, so every face reads as a window
        const cy = 0.016 + y + w * 0.03; for (let f = 0; f < 4; f++) b.group([X, cy, Z], (f * PI) / 2, () => b.box(0.0036, w * 0.8, 0.004, { at: [0, 0, w * 0.516], color: "#ffffff" }).box(w * 0.98, 0.0036, 0.004, { at: [0, 0, w * 0.516], color: "#ffffff" }));
        b.block(w * 1.07, 0.007, w * 1.07, { at: [X, cy - w * 0.45, Z], color: "#ffffff" }, 0.003);
      }).block(w * 0.7, 0.006, w * 0.7, { at: [X, 0.016 + y + w * 0.46, Z], color: "#ffffff" }, 0.002);
      if (!i) mast(b, X, 0.02 + y + w * 0.46, Z, 0.08);
    });
  },
  tall: [
    (b, s) => { // office tower
      const w = s.w * 0.7, c = PANES[s.i % 4]!;
      b.block(s.w * 0.92, 0.026, s.d * 0.92, { color: SILVER, win: WARM }).block(w, s.h, w, { at: [0, 0.024, 0], color: s.i % 3 ? PLASTER : SILVER, win: COOL + RIBBON }, 0.01).group([0, 0, 0], 0, () => fins(b, w, w, s.h, 0.024, 3, s.i % 3 ? "#ffffff" : "#dfe7ef")).block(w * 1.04, 0.016, w * 1.04, { at: [0, 0.024 + s.h * 0.86, 0], color: c, glow: 0.5 }, 0.002);
      roofClutter(b, w, w, 0.024 + s.h, s.r);
    },
    (b, s) => { // two-part tower with setback
      const w = s.w * 0.8, c = PANES[(s.i + 1) % 4]!;
      ledges(b, w, w, s.h * 0.6, 0, 3, PLASTER);
      b.block(w, s.h * 0.6, w, { color: SILVER, win: COOL }).block(w * 0.68, s.h * 0.42, w * 0.68, { at: [-w * 0.1, s.h * 0.6, -w * 0.1], color: PLASTER, win: COOL }).block(w * 0.1, s.h * 0.98, w * 0.3, { at: [w * 0.5, 0, 0], color: c, glow: 0.35 }, 0.002);
      roofClutter(b, w * 0.6, w * 0.6, s.h * 1.02, s.r);
    },
  ],
  low: [
    (b, s) => { // data hall: cooling fans on the roof
      const h = s.h * 0.24 + 0.03, w = s.w * 0.94, d = s.d * 0.86;
      b.block(w, h, d, { color: SILVER, win: WHITE + FIN }).block(w * 1.01, 0.005, d * 1.01, { at: [0, h * 0.62, 0], color: PANES[2]!, glow: 0.7 }, 0);
      for (const [x, z] of [[-0.3, -0.24], [0, -0.24], [0.3, -0.24], [-0.3, 0.24], [0, 0.24], [0.3, 0.24]] as const) {
        const X = x * w, Z = z * d;
        b.cyl(0.013, 0.013, 0.008, { at: [X, h, Z], color: "#59606f" }, 12);
        b.detail(() => b.turn(X, 0, Z, 5, () => { b.box(0.022, 0.0015, 0.005, { at: [X, h + 0.0085, Z], color: PLASTER }).box(0.005, 0.0015, 0.022, { at: [X, h + 0.0085, Z], color: PLASTER }); }));
      }
    },
    (b, s) => { // campus quad
      const h = s.h * 0.34 + 0.02, w = s.w * 0.92;
      b.block(w, h, w * 0.32, { at: [0, 0, -w * 0.33], color: PLASTER, win: WARM + RIBBON }).block(w * 0.32, h * 0.7, w * 0.62, { at: [-w * 0.33, 0, w * 0.17], color: SILVER, win: COOL + RIBBON });
      b.block(w * 0.56, 0.008, w * 0.58, { at: [w * 0.16, 0, w * 0.16], color: LAWN }, 0.002);
      for (const [x, z] of [[0.05, 0.05], [0.3, 0.1], [0.14, 0.34]] as const) tree(b, x * w, z * w, 1.1, 0.007);
      b.block(0.018, 0.012, 0.018, { at: [w * 0.33, 0.007, w * 0.34], color: PANES[s.i % 4]!, glow: 0.4 }, 0.002);
    },
  ],
};

const SUNNY = "#ffd21e", HONEY = "#ffab1f", MILK = "#fff4cf", CORAL = "#ff7a4d";
/** Round, bright and a bit silly. */
const huggingface: Kit = {
  plan: "radial", paving: "#e4c58e", street: "#94795f", lamp: "#ffe58a", core: (t) => 0.13 + t * 0.008,
  center(b, _h, r) {
    b.cyl(r, r, 0.014, { color: MILK }, 30);
    b.group([0, 0.014, 0], FRONT, () => {
      const R = r * 0.84, flat = 0.98;
      b.ball(R, { at: [0, R * 0.72, 0], scale: [1, flat, 1], color: SUNNY, glow: 0.2, surface: "smooth" }, 34);
      const on = (az: number, el: number, out = 1): V3 => [Math.sin(az) * Math.cos(el) * R * out, R * 0.72 + Math.sin(el) * R * flat * out, Math.cos(az) * Math.cos(el) * R * out];
      for (const x of [-0.42, 0.42]) { b.ball(R * 0.13, { at: on(x, 0.34, 0.96), scale: [0.8, 1.15, 0.7], color: "#3a2a1c" }, 14).ball(R * 0.035, { at: on(x + 0.03, 0.42, 1.06), color: "#ffffff", glow: 1.2 }, 8); }
      for (const x of [-0.8, 0.8]) b.ball(R * 0.12, { at: on(x, 0.12, 0.93), color: "#ff8a5c", glow: 0.15 }, 12);
      const smile = Array.from({ length: 11 }, (_, k): V3 => { const t = k / 10 - 0.5; return on(t * 1.0, -0.02 - 0.26 * Math.cos(t * PI), 1.0); });
      b.tube(smile, R * 0.045, { color: "#3a2a1c" }, false, 24);
      // two hands held out in front
      for (const x of [-1, 1]) b.group([x * R * 0.72, R * 0.16, R * 0.78], [0, x * 0.35, -x * 0.35], () => {
        b.ball(R * 0.24, { scale: [1, 0.8, 0.6], color: HONEY, glow: 0.12, surface: "smooth" }, 14);
        for (let k = 0; k < 4; k++) b.ball(R * 0.085, { at: [(k - 1.5) * R * 0.115, R * 0.2, 0], scale: [0.8, 1.5, 0.8], color: HONEY, glow: 0.12, surface: "smooth" }, 9);
      });
      b.rod([0, R * 1.68, 0], [0, R * 2.0, 0], 0.004, { color: "#ffffff" }).ball(0.013, { at: [0, R * 2.05, 0], color: CORAL, glow: BLINK + 2 }, 10);
    });
  },
  tall: [
    (b, s) => { // stack of pods
      const r = Math.min(s.w, s.d) * 0.42, n = Math.max(2, Math.min(5, Math.round(s.h / (r * 1.25))));
      b.cyl(r * 0.5, r * 0.4, r * (0.75 + (n - 1) * 1.28), { color: MILK }, 10);
      for (let k = 0; k < n; k++) {
        const q = r * (1 - k * 0.09), y = r * 0.75 + k * r * 1.28;
        b.ball(q, { at: [0, y, 0], scale: [1, 0.74, 1], color: [SUNNY, HONEY, MILK, CORAL][(k + s.i) % 4]!, glow: 0.1, surface: "smooth" }, 22).lathe([[q * 1.005, -0.007], [q * 1.02, 0], [q * 1.005, 0.007]], { at: [0, y, 0], color: MILK, win: GOLD }, 20);
      }
      const y = r * (0.75 + (n - 1) * 1.28 + 0.7);
      b.rod([0, y - 0.03, 0], [0, y + 0.05, 0], 0.0025, { color: "#fff" }).ball(0.011, { at: [0, y + 0.055, 0], color: CORAL, glow: 0.8 }, 8);
    },
    (b, s) => { // tall jar
      const r = Math.min(s.w, s.d) * 0.38;
      b.lathe([[r * 0.8, 0], [r, s.h * 0.12], [r, s.h * 0.72], [r * 0.7, s.h * 0.92], [0, s.h]], { color: s.i % 2 ? SUNNY : HONEY, win: GOLD }, 20, true).hoop(r * 1.0, 0.005, { at: [0, s.h * 0.72, 0], color: MILK, glow: 0.4 });
      b.dome(r * 0.35, { at: [0, s.h * 0.97, 0], color: CORAL, glow: 0.3 }, 10);
    },
  ],
  low: [
    (b, s) => { // hut with a porthole
      const r = Math.min(s.w, s.d) * 0.44, c = [SUNNY, HONEY, CORAL, MILK][s.i % 4]!;
      b.dome(r, { scale: [1, 0.95, 1], color: c, glow: 0.08, surface: "smooth" }, 22).hoop(r * 1.0, 0.004, { at: [0, 0.004, 0], color: MILK });
      b.group([0, 0, 0], FRONT - 0.3 + s.r() * 0.6, () => b.cyl(r * 0.26, r * 0.26, 0.012, { at: [0, r * 0.42, r * 0.84], rot: [PI / 2 - 0.45, 0, 0], color: "#fff" }, 14).cyl(r * 0.19, r * 0.19, 0.014, { at: [0, r * 0.42, r * 0.84], rot: [PI / 2 - 0.45, 0, 0], color: "#ffd98a", glow: 1.2 }, 12));
    },
    (b, s) => { // mushrooms
      for (const [x, z, k] of [[-0.2, -0.16, 1.2], [0.22, 0, 0.85], [-0.06, 0.26, 0.6]] as const) { const h = (s.h * 0.3 + 0.03) * k, r = s.w * 0.26 * (0.6 + k * 0.4); b.cyl(r * 0.42, r * 0.34, h, { at: [x * s.w, 0, z * s.d], color: MILK, win: GOLD }, 12).dome(r, { at: [x * s.w, h - 0.004, z * s.d], scale: [1, 0.7, 1], color: k > 1 ? CORAL : k > 0.7 ? SUNNY : HONEY, glow: 0.08, surface: "smooth" }, 18); }
    },
    (b, s) => { // balloon over a stage
      const r = Math.min(s.w, s.d) * 0.3, y = 0.13 + s.h * 0.4;
      b.cyl(r * 1.3, r * 1.3, 0.014, { color: HONEY }, 20).cyl(r * 0.9, r * 0.9, 0.018, { color: MILK }, 18);
      b.ball(r, { at: [0, y, 0], scale: [1, 1.12, 1], color: s.i % 2 ? CORAL : SUNNY, glow: 0.18, surface: "smooth" }, 18).hoop(r * 1.0, 0.003, { at: [0, y, 0], color: MILK, glow: 0.6 });
      for (const a of [0.8, 2.9, 5]) b.rod([Math.cos(a) * r, 0.014, Math.sin(a) * r], [Math.cos(a) * r * 0.4, y - r, Math.sin(a) * r * 0.4], 0.0014, { color: "#fff" }, 3);
      b.block(0.018, 0.012, 0.018, { at: [0, y - r * 1.12 - 0.014, 0], color: "#a9713a" }, 0.002);
    },
  ],
};

const COAL = "#23262f", SLATE = "#444a58", BONE = "#eef0f3", FLAME = "#ff5a26";
/** Black monoliths edged in white light, and a rocket on its pad. */
const xai: Kit = {
  plan: "grid", paving: "#70757f", street: "#343843", lamp: "#ffffff", core: () => 0.15,
  center(b, h, r) {
    b.slab(rect(r * 1.75, r * 1.75, 0.05), 0.02, { color: "#5a5f6b" }).cyl(0.07, 0.07, 0.022, { color: COAL }, 20).hoop(0.075, 0.004, { at: [0, 0.022, 0], color: FLAME, glow: 1.4 });
    const H = h * 0.86, q = 0.04;
    b.lathe([[q * 0.8, 0], [q, 0.012], [q, H * 0.72], [q * 0.94, H * 0.78], [q * 0.74, H * 0.88], [q * 0.4, H * 0.96], [0, H]], { at: [0, 0.05, 0], color: BONE, shade: 0.1, surface: "smooth" }, 28, true);
    b.detail(() => { for (const y of [0.2, 0.38, 0.52]) b.hoop(q * 1.0, 0.0014, { at: [0, 0.05 + H * y, 0], color: "#a8adb8" }); });
    b.cyl(q * 1.02, q * 1.02, H * 0.06, { at: [0, 0.05 + H * 0.5, 0], color: COAL }, 22).hoop(q * 1.02, 0.003, { at: [0, 0.05 + H * 0.57, 0], color: FLAME, glow: 1 });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * PI * 2; b.group([0, 0, 0], a, () => { b.group([q * 0.95, 0.05, 0], [PI / 2, 0, 0], () => b.slab([[0, 0], [0.034, 0.01], [0.034, -0.02], [0, -0.09]], 0.006, { color: COAL }, 0.001)); if (k < 3) b.group([q * 0.9, 0.05 + H * 0.74, 0], [PI / 2, 0, 0], () => b.slab([[0, 0.02], [0.02, 0.014], [0.012, -0.02], [0, -0.03]], 0.004, { color: COAL }, 0.001)); }); }
    b.cyl(0.018, 0.03, 0.03, { at: [0, 0.022, 0], color: "#ffb060", glow: 1.8 }, 12);
    // launch tower with cross-bracing and a swing arm
    const T = H * 1.06, w = 0.034, X = -0.088, Z = -0.02;
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.rod([X + (x * w) / 2, 0.02, Z + (z * w) / 2], [X + (x * w) / 2, T, Z + (z * w) / 2], 0.0032, { color: "#c33d1c" }, 4);
    const n = b.fine ? Math.round(T / 0.045) : 4;
    for (let k = 0; k < n; k++) { const y0 = 0.02 + ((T - 0.02) * k) / n, y1 = 0.02 + ((T - 0.02) * (k + 1)) / n, s = k % 2 ? 1 : -1; b.rod([X - (s * w) / 2, y0, Z + w / 2], [X + (s * w) / 2, y1, Z + w / 2], 0.0018, { color: "#e0623c" }, 3).rod([X + w / 2, y0, Z - (s * w) / 2], [X + w / 2, y1, Z + (s * w) / 2], 0.0018, { color: "#e0623c" }, 3); if (k % 2) b.box(w * 1.1, 0.003, w * 1.1, { at: [X, y1, Z], color: "#c33d1c" }); }
    for (const y of [0.62, 0.88]) b.box(0.062, 0.008, 0.01, { at: [X + 0.045, 0.05 + H * y * 0.92, Z + 0.01], color: "#e0623c" });
    mast(b, X, T, Z, 0.05);
    for (const [x, z] of [[0.095, -0.075], [0.095, -0.03]] as const) b.ball(0.021, { at: [x, 0.044, z], color: BONE }, 14);
  },
  tall: [
    (b, s) => { // angled monolith with a white seam
      const w = s.w * 0.72, d = s.d * 0.6;
      b.group([0, 0, 0], 0.12 * (s.i % 2 ? 1 : -1), () => {
        b.slab([[w / 2, d / 2], [w / 2, -d * 0.28], [w * 0.2, -d / 2], [-w / 2, -d / 2], [-w / 2, d * 0.2], [-w * 0.22, d / 2]], s.h, { color: s.i % 2 ? COAL : "#30343f", win: WHITE + FIN }, 0.006, 0.8);
        b.rod([-w * 0.36, 0, d * 0.36], [-w * 0.29, s.h, d * 0.29], 0.0045, { color: "#ffffff", glow: 1.7 }, 4);
      });
      b.block(s.w * 0.9, 0.018, s.d * 0.86, { color: SLATE, win: WHITE });
    },
    (b, s) => { // crossed blades
      const w = s.w * 0.24, L = s.w * 0.62;
      b.block(s.w * 0.84, 0.03, s.d * 0.7, { color: SLATE, win: WHITE });
      b.group([0, 0.026, 0], FRONT - Math.round((FRONT) / (PI / 2)) * (PI / 2), () => { for (const k of [-1, 1]) b.group([-k * L * 0.42, 0, k * 0.008], [0, 0, -k * Math.atan2(L * 0.84, s.h)], () => b.block(w * 0.72, Math.hypot(L * 0.84, s.h), w * 0.6, { color: k > 0 ? COAL : BONE, win: k > 0 ? WHITE : 0 }, 0.004)); });
    },
  ],
  low: [
    (b, s) => { // server hall
      const h = s.h * 0.24 + 0.03, w = s.w * 0.94;
      for (const z of [-0.3, 0, 0.3]) b.block(w, h, s.d * 0.24, { at: [0, 0, z * s.d], color: COAL }).box(w * 0.9, 0.003, 0.004, { at: [0, h + 0.0015, z * s.d], color: "#ffffff", glow: 1.3 }).box(0.003, h * 0.5, s.d * 0.16, { at: [w / 2, h * 0.5, z * s.d], color: z ? "#7fd4ff" : FLAME, glow: 1.2 });
    },
    (b, s) => { // tank farm
      const h = s.h * 0.2 + 0.04;
      for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24]] as const) b.lathe([[s.w * 0.2, 0], [s.w * 0.2, h], [s.w * 0.12, h + 0.012], [0, h + 0.014]], { at: [x * s.w, 0, z * s.d], color: BONE }, 16).hoop(s.w * 0.202, 0.0024, { at: [x * s.w, h * 0.7, z * s.d], color: FLAME, glow: 0.8 });
      b.block(s.w * 0.36, h * 0.7, s.d * 0.36, { at: [s.w * 0.24, 0, s.d * 0.24], color: SLATE, win: WHITE });
      b.rod([-s.w * 0.24, h * 0.5, 0], [s.w * 0.24, h * 0.5, 0], 0.004, { color: STEEL });
    },
    (b, s) => { // wedge bunker with a dish
      const h = s.h * 0.3 + 0.03;
      b.slab(rect(s.w * 0.9, s.d * 0.9, 0.02), h, { color: "#30343f", win: WHITE }, 0.006, 0.72).block(s.w * 0.5, 0.004, s.d * 0.08, { at: [0, h, 0.01], color: "#fff", glow: 1.4 }, 0);
      dish(b, [-s.w * 0.14, h, -s.d * 0.14], 0.024, BONE);
    },
  ],
};

function dish(b: Builder, at: V3, r: number, color: string) {
  b.group(at, 0, () => { b.cyl(r * 0.2, r * 0.14, r * 0.7, { color: STEEL }, 6); b.turn(0, 0, 0, 0.6, () => b.group([0, r * 0.95, 0], [0.9, 0, 0], () => { b.lathe([[0, 0], [r * 0.6, r * 0.12], [r, r * 0.38], [r * 0.95, r * 0.4], [r * 0.55, r * 0.16], [0, r * 0.05]], { color }, 16, true).rod([0, 0, 0], [0, r * 0.6, 0], r * 0.05, { color: STEEL }, 4).gem(r * 0.12, { at: [0, r * 0.62, 0], color: "#ff6a4d", glow: 2 }); })); });
}

/** Colony-modern, for factions with no kit of their own yet. */
const plain: Kit = {
  plan: "honeycomb", paving: "#c9c6c0", street: "#666873", lamp: "#ffe0a0", core: () => 0.14,
  center(b, h, r, _t, color) {
    b.cyl(r * 0.95, r * 0.95, 0.014, { color: "#e6e4de" }, 28).prism(8, r * 0.5, r * 0.34, h, { at: [0, 0.014, 0], color: "#f0f0ee", win: WARM + FIN }, 0.4).lathe([[r * 0.3, 0], [r * 0.56, 0.02], [r * 0.56, 0.03], [r * 0.3, 0.05], [0, 0.05]], { at: [0, h, 0], color, glow: 0.3 }, 20);
    mast(b, 0, h + 0.05, 0, 0.1);
  },
  tall: [(b, s) => { const r = s.w * 0.42; b.prism(8, r, r * 0.84, s.h, { color: s.i % 2 ? "#eceef0" : "#c9ced6", win: WARM + RIBBON }).prism(8, r * 0.7, r * 0.5, 0.012, { at: [0, s.h, 0], color: s.color, glow: 0.3 }); roofClutter(b, r, r, s.h + 0.012, s.r); }],
  low: [(b, s) => { const h = s.h * 0.35 + 0.02; b.block(s.w * 0.9, h, s.d * 0.7, { color: "#dfe2e6", win: WARM }).block(s.w * 0.92, 0.005, s.d * 0.72, { at: [0, h, 0], color: s.color, glow: 0.12 }, 0.002); }, (b, s) => { const r = s.w * 0.4; b.cyl(r, r, 0.03, { color: "#dfe2e6", win: WARM }, 18).dome(r * 0.9, { at: [0, 0.03, 0], scale: [1, 0.7, 1], color: "#f3f3f0" }, 18); }],
};

const KITS: Record<string, Kit> = { anthropic, openai, deepmind, meta, microsoft, huggingface, xai };

// ------------------------------------------------------------------ facilities you can spot from the map

const FACILITY: Record<string, (b: Builder, s: Site) => void> = {
  fac_aerospace_yard: (b, s) => {
    b.block(s.w * 0.96, 0.008, s.d * 0.94, { color: "#3c404c" }, 0.002);
    for (let k = -2; k <= 2; k++) b.box(s.w * 0.09, 0.002, 0.004, { at: [k * s.w * 0.18, 0.009, s.d * 0.18], color: "#fff", glow: 0.8 });
    b.group([-s.w * 0.24, 0.008, -s.d * 0.26], [0, 0, 0], () => b.group([-s.w * 0.2, 0, 0], [0, 0, -PI / 2], () => b.slab(Array.from({ length: 9 }, (_, k): P2 => [-Math.sin((k / 8) * PI) * s.d * 0.26, Math.cos((k / 8) * PI) * s.d * 0.2]), s.w * 0.4, { color: "#dfe4ec", shade: 0.1 })));
    shuttle(b, [s.w * 0.18, 0.02, s.d * 0.18], PI / 2, s.color); shuttle(b, [s.w * 0.3, 0.02, -s.d * 0.24], 0.4, s.color);
  },
  fac_command_post: (b, s) => {
    b.block(s.w * 0.86, 0.036, s.d * 0.5, { at: [0, 0, -s.d * 0.18], color: "#7d8070", win: WARM }, 0.006, 0.92).block(s.w * 0.3, 0.05, s.d * 0.3, { at: [-s.w * 0.2, 0.034, -s.d * 0.18], color: "#949786", win: WARM });
    dish(b, [s.w * 0.2, 0.036, -s.d * 0.18], 0.022, "#e6e8ee");
    b.rod([s.w * 0.36, 0, s.d * 0.3], [s.w * 0.36, 0.12, s.d * 0.3], 0.0022, { color: "#fff" }).box(0.036, 0.022, 0.0016, { at: [s.w * 0.36 - 0.019, 0.106, s.d * 0.3], color: s.color, glow: 0.6 });
    for (const x of [-0.3, -0.05]) b.block(0.018, 0.012, 0.024, { at: [x * s.w, 0, s.d * 0.3], color: "#5f6354" }, 0.003);
  },
  fac_fusion_lab: (b, s) => {
    const r = Math.min(s.w, s.d) * 0.34;
    b.cyl(r * 1.25, r * 1.2, 0.02, { color: "#d5dbe6" }, 20).ball(r * 0.62, { at: [0, 0.03 + r * 0.7, 0], color: "#ffe45c", glow: 1.5 }, 18);
    b.turn(0, 0, 0, 0.9, () => { for (const k of [0, 1, 2]) b.hoop(r, 0.004, { at: [0, 0.03 + r * 0.7, 0], rot: [PI / 2, 0, (k * PI) / 3], color: "#8b93a6" }, PI * 2, 30); });
    b.hoop(r * 1.02, 0.006, { at: [0, 0.03 + r * 0.7, 0], color: "#e8ecf4" });
  },
  fac_garden_atrium: (b, s) => {
    const r = Math.min(s.w, s.d) * 0.46;
    b.cyl(r, r, 0.012, { color: LAWN }, 22); for (let k = 0; k < 6; k++) tree(b, Math.cos(k * 1.05) * r * 0.5, Math.sin(k * 1.05) * r * 0.5, 1.4 + (k % 3) * 0.3, 0.012); tree(b, 0, 0, 2.2, 0.012);
    for (let k = 0; k < 4; k++) b.group([0, 0, 0], (k * PI) / 4, () => b.hoop(r * 0.98, 0.0028, { at: [0, 0.01, 0], rot: [-PI / 2, 0, 0], color: "#eafff0", glow: 0.25 }, PI, 24));
    b.hoop(r * 0.7, 0.0024, { at: [0, 0.01 + r * 0.7, 0], color: "#eafff0", glow: 0.25 });
  },
  fac_gate: (b, s) => {
    const r = Math.min(s.w, s.d) * 0.5;
    b.block(s.w * 0.7, 0.014, s.d * 0.5, { color: "#5a4c78" }).group([0, r + 0.008, 0], [PI / 2, 0, 0], () => { b.hoop(r, 0.009, { color: "#40325e" }, PI * 2, 34).hoop(r * 0.88, 0.004, { color: "#c08bff", glow: 1.8 }, PI * 2, 34); });
  },
  fac_accord_temple: (b, s) => {
    const r = Math.min(s.w, s.d) * 0.42;
    b.cyl(r * 1.1, r * 1.06, 0.012, { color: "#d9d2ea" }, 22).cyl(r * 0.9, r * 0.9, 0.018, { color: "#e9e4f4" }, 22);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2; b.group([Math.cos(a) * r * 0.74, 0.016, Math.sin(a) * r * 0.74], [Math.sin(a) * 0.14, 0, -Math.cos(a) * -0.14], () => b.prism(4, 0.009, 0.004, 0.08, { color: "#f4f0ff" })); }
    b.gem(0.018, { at: [0, 0.06, 0], scale: [0.8, 1.7, 0.8], color: "#8fe9ff", glow: 1.6 });
  },
  fac_drydock: (b, s) => {
    b.block(s.w * 0.9, 0.012, s.d * 0.86, { color: "#555b68" }, 0.003).group([0, 0.014, 0], PI / 2, () => b.slab([[-0.018, 0.03], [-0.02, -0.036], [0.02, -0.036], [0.018, 0.03], [0, 0.05]], 0.022, { color: s.color }));
    for (const x of [-0.36, 0.36]) b.rod([x * s.w, 0, -s.d * 0.32], [x * s.w, 0.09, -s.d * 0.32], 0.004, { color: "#ffb21f" }).rod([x * s.w, 0, s.d * 0.32], [x * s.w, 0.09, s.d * 0.32], 0.004, { color: "#ffb21f" }).rod([x * s.w, 0.09, -s.d * 0.4], [x * s.w, 0.09, s.d * 0.4], 0.004, { color: "#ffb21f" });
    b.box(s.w * 0.76, 0.008, 0.012, { at: [0, 0.092, 0], color: "#ffc94a" }).rod([0.01, 0.09, 0], [0.01, 0.045, 0], 0.0014, { color: "#333" }, 3);
  },
  fac_immersion_theater: (b, s) => {
    const r = Math.min(s.w, s.d) * 0.46;
    b.lathe([[r * 0.4, 0.006], [r * 0.95, 0.05], [r, 0.05], [r * 0.92, 0]], { color: "#e7dcf0" }, 24).cyl(r * 0.42, r * 0.42, 0.008, { color: "#ff4fb8", glow: 1.1 }, 18).gem(0.016, { at: [0, 0.05, 0], color: "#ff9ddc", glow: 1.4 });
  },
  fac_nano_fab: (b, s) => factory(b, s, "#ff9a3d"),
  fac_assembly_line: (b, s) => factory(b, s, "#ff7a2f"),
  fac_med_center: (b, s) => {
    b.block(s.w * 0.86, 0.046, s.d * 0.62, { color: "#fafcff", win: COOL }).block(s.w * 0.4, 0.05, s.d * 0.36, { at: [0, 0.046, 0], color: "#ffffff", win: COOL });
    b.block(0.032, 0.004, 0.01, { at: [0, 0.096, 0], color: "#ff4a5c", glow: 1.1 }, 0).block(0.01, 0.004, 0.032, { at: [0, 0.096, 0], color: "#ff4a5c", glow: 1.1 }, 0);
  },
  fac_point_defense: (b, s) => guns(b, s), fac_shoreline_battery: (b, s) => guns(b, s), fac_air_screen: (b, s) => guns(b, s),
  fac_exchange: (b, s) => {
    b.block(s.w * 0.9, 0.012, s.d * 0.8, { color: "#e9e1cc" }, 0.003).block(s.w * 0.66, 0.05, s.d * 0.5, { at: [0, 0.012, 0], color: "#8c7a4e", win: GOLD + FIN });
    for (let k = 0; k < 5; k++) for (const z of [-1, 1]) b.cyl(0.005, 0.0045, 0.05, { at: [(k / 4 - 0.5) * s.w * 0.76, 0.012, z * s.d * 0.32], color: "#fff8e6" }, 7);
    b.block(s.w * 0.88, 0.01, s.d * 0.76, { at: [0, 0.062, 0], color: "#fff4d6" }, 0.003).ball(0.014, { at: [0, 0.084, 0], color: "#ffd34d", glow: 0.9 }, 12);
  },
};
function factory(b: Builder, s: Site, c: string) {
  const w = s.w * 0.9, d = s.d * 0.7;
  b.block(w, 0.034, d, { color: "#b4a89c", win: WARM + RIBBON }, 0.002);
  for (let k = 0; k < 4; k++) b.group([(k / 4 - 0.5) * w, 0.034, d / 2], [-PI / 2, 0, 0], () => b.slab([[0, 0], [0, -0.024], [w / 4, 0]], d, { color: k % 2 ? "#8d837a" : "#a0958a", shade: 0 }, 0));
  for (const z of [-0.1, 0.16]) b.cyl(0.009, 0.007, 0.13, { at: [w * 0.36, 0, z * d], color: "#d9d0c6" }, 10).cyl(0.0085, 0.0085, 0.01, { at: [w * 0.36, 0.105, z * d], color: c, glow: 0.9 }, 10);
}
function guns(b: Builder, s: Site) {
  b.prism(6, s.w * 0.44, s.w * 0.36, 0.026, { color: "#8f949f" }).cyl(0.02, 0.016, 0.018, { at: [0, 0.026, 0], color: "#5b616e" }, 12);
  for (const x of [-0.009, 0.009]) b.rod([x, 0.04, 0], [x, 0.075, 0.056], 0.0038, { color: "#dfe3ea" }).gem(0.005, { at: [x, 0.077, 0.059], color: "#ff5b4d", glow: 1.8 });
}
/** Facilities that change how a settlement looks, in the order they claim lots. */
export const VISIBLE_FACILITIES = Object.keys(FACILITY);

// ------------------------------------------------------------------ the settlement

export interface CityLook { faction: string; color: string; tier: number; walls: boolean; /** Ids from VISIBLE_FACILITIES. */ facilities?: string[]; seat?: boolean }

/** A whole settlement on its plinth: streets, lots, buildings, parks and a centerpiece. */
export function settlementModel(look: CityLook, fine = true): THREE.BufferGeometry {
  const { faction, color, tier, walls } = look;
  const b = new Builder(fine), kit = KITS[faction] ?? plain, r = rng(tier * 977 + faction.length * 131 + faction.charCodeAt(0));
  const R = [0.4, 0.44, 0.48, 0.51, 0.54][tier - 1]!;
  const plan = kit.plan === "grid" ? grid(R, kit.core(tier)) : kit.plan === "honeycomb" ? honeycomb(R, tier) : radial(R, kit.core(tier), [3, 4, 5, 6, 6][tier - 1]!);
  const core = plan.core ?? kit.core(tier);
  const grow = (k: number) => plan.rim.map(([x, z]): P2 => [x * k, z * k]);

  /** Steps, planters and a lit doorway on the street side of a building. */
  const forecourt = (l: Lot) => b.detail(() => {
    const z = l.d * 0.47, w = Math.min(0.03, l.w * 0.3);
    b.block(w, 0.0035, 0.014, { at: [0, 0, z - 0.002], color: kit.paving }, 0.001).pool(0.02, kit.paving, { at: [0, 0.0042, z - 0.003], color: kit.lamp, glow: 0.5 }, 8);
    for (const x of [-1, 1]) if (l.w > 0.075) b.block(0.013, 0.006, 0.008, { at: [x * l.w * 0.33, 0, z], color: "#8a8791" }, 0.0015).ball(0.0062, { at: [x * l.w * 0.33, 0.008, z], scale: [1.1, 0.8, 0.8], color: LEAF, shade: 0.4 }, 7);
  });

  // plinth with a skirt that reaches down into uneven ground
  b.slab(grow(1.13), 0.1, { at: [0, -0.1, 0], color: "#4a4350", surface: "matte" }, 0.006, 0.97);
  b.slab(grow(1.07), 0.036, { color: "#7c7480", surface: "matte" }, 0.008).slab(grow(1.0), 0.05, { color: kit.street, shade: 0, surface: "matte" }, 0.004);
  // lit portholes and braces around the skirt
  b.detail(() => plan.rim.forEach((p, i) => {
    const q = plan.rim[(i + 1) % plan.rim.length]!, len = Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.13, n = Math.max(1, Math.round(len / 0.1)), a = Math.atan2(q[0] - p[0], q[1] - p[1]) - PI / 2;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; b.block(0.024, 0.05, 0.02, { at: [x * 1.11, -0.062, z * 1.11], rot: [0, a, 0], color: "#5d5665" }, 0.003); if (k % 2 === i % 2) b.box(0.012, 0.006, 0.0225, { at: [x * 1.11, -0.03, z * 1.11], rot: [0, a, 0], color: kit.lamp, glow: 1.2 }); }
  }));
  const edge = plan.rim.map(([x, z]): V3 => [x * 1.045, 0.038, z * 1.045]);
  edge.forEach((p, i) => b.rod(p, edge[(i + 1) % edge.length]!, 0.0075, { color, glow: 0.95 }, 5));

  b.group([0, 0.05, 0], 0, () => {
    b.detail(() => { for (const [x, z, a] of plan.lamps) if (Math.hypot(x, z) > core) b.box(0.012, 0.0022, 0.0034, { at: [x, 0.0012, z], rot: [0, a + PI / 2, 0], color: kit.lamp, glow: 1.1 }); });
    // every few lamps, a post with a pool of light under it
    b.detail(() => plan.lamps.forEach(([x, z], i) => { if (i % 5 !== 2 || Math.hypot(x, z) <= core) return; b.pool(0.032, kit.street, { at: [x, 0.0006 + (i % 3) * 0.0002, z], color: kit.lamp, glow: 0.55 }).rod([x, 0, z], [x, 0.026, z], 0.0013, { color: DARK }, 4).gem(0.0042, { at: [x, 0.027, z], color: kit.lamp, glow: 2.2 }); }));
    // parked and passing cars where streets are straight
    if (kit.plan !== "radial") b.detail(() => plan.lamps.forEach(([x, z, a], i) => { if (i % 6 !== 4 || Math.hypot(x, z) <= core * 1.1) return; b.group([x, 0, z], a + PI / 2, () => b.block(0.0165, 0.0055, 0.0085, { at: [0, 0.0015, 0.0052], color: ["#ffffff", color, "#d7dbe4", "#f0b64a"][(i / 6 | 0) % 4]! }, 0.0015).block(0.009, 0.004, 0.0072, { at: [-0.0005, 0.0068, 0.0052], color: "#24364f" }, 0.0014)); }));
    const H = [0.17, 0.26, 0.35, 0.43, 0.5][tier - 1]!;
    kit.center(b, H * 1.18, core * 0.92, tier, color, r);

    // Facilities take the lots nearest the viewer, then a landing pad, parks and buildings fill the rest.
    const front = plan.lots.map((_, i) => i).filter((i) => plan.lots[i]!.t > 0.4).sort((p, q) => plan.lots[q]!.x + plan.lots[q]!.z - plan.lots[p]!.x - plan.lots[p]!.z);
    const special = new Map<number, (s: Site) => void>();
    (look.facilities ?? []).slice(0, Math.floor(plan.lots.length * 0.4)).forEach((id, k) => { const i = front[k * 2 < front.length ? k * 2 : (k * 2) % front.length + 1]; if (i !== undefined) special.set(i, (s) => FACILITY[id]!(b, s)); });
    const free = front.find((i, k) => k > 0 && !special.has(i));
    if (tier >= 2 && free !== undefined) special.set(free, (s) => pad(b, s));

    b.smooth = 0.66;
    plan.lots.forEach((l, i) => {
      // Buildings step down toward the rim and toward the viewer, so the centerpiece stays in sight.
      const near = Math.max(0, (l.x + l.z) / (R * 1.2)), s: Site = { w: l.w, d: l.d, t: l.t, i, r, color, h: H * (1 - 0.55 * l.t) * (1 - 0.6 * near) * (0.72 + r() * 0.5) };
      b.group([l.x, 0, l.z], l.rot, () => {
        b.slab(l.outline, 0.006, { color: kit.paving, shade: 0, surface: "matte" }, 0.002);
        b.group([0, 0.006, 0], 0, () => {
          const own = special.get(i), pick = r();
          if (own) own(s);
          else if (l.t > 0.3 && pick < 0.17) park(b, l, r);
          else { const set = pick < 0.9 - 0.7 * l.t - 0.45 * near ? kit.tall : kit.low; set[Math.floor(r() * set.length)]!(b, s); forecourt(l); }
        });
      });
    });

    b.smooth = 1;
    // traffic on the ring road, and shuttles over larger settlements
    if (kit.plan === "radial") for (let k = 0; k < tier * 2 + 2; k++) { const way = k % 2 ? 1 : -1, q = R - 0.033 + way * 0.006, a = r() * PI * 2; b.turn(0, 0, 0, way * (0.13 + r() * 0.05), () => b.box(0.008, 0.007, 0.016, { at: [Math.cos(a) * q, 0.005, Math.sin(a) * q], rot: [0, -a, 0], color: k % 3 ? "#ffffff" : color, glow: 0.35 })); }
    if (tier >= 3) for (let k = 0; k < tier - 1; k++) { const a = r() * PI * 2, q = R * (0.5 + r() * 0.5), way = k % 2 ? 1 : -1; b.turn(0, 0, 0, way * (0.22 + r() * 0.14), () => shuttle(b, [Math.cos(a) * q, 0.3 + H * 0.5 + r() * 0.12, Math.sin(a) * q], way > 0 ? -a + PI : -a, color)); }
    if (look.seat) { const x = core * 0.8, z = core * 0.8; b.rod([x, 0, z], [x, 0.24, z], 0.004, { color: "#fff" }).box(0.07, 0.044, 0.003, { at: [x + 0.036, 0.214, z], color, glow: 0.7 }).gem(0.01, { at: [x, 0.25, z], color: "#ffe08a", glow: 2 }); }
  });

  if (walls) {
    const w = plan.rim.length > 12 ? ngon(12, R * 1.1) : grow(1.1);
    w.forEach((p, i) => {
      const q = w[(i + 1) % w.length]!, dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz), a = Math.atan2(-dz, dx);
      b.group([(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2], a, () => {
        b.block(len, 0.085, 0.022, { color: "#c4c8d2" }, 0.004).block(len * 0.94, 0.005, 0.008, { at: [0, 0.085, 0], color, glow: 0.9 }, 0);
        b.detail(() => { for (let k = 0; k < Math.floor(len / 0.045); k++) b.block(0.008, 0.07, 0.028, { at: [(k + 0.5) * 0.045 - len / 2, 0, 0], color: "#a5aab6" }, 0.002); });
      });
      if (len > 0.09) b.group([p[0], 0, p[1]], a, () => b.prism(8, 0.026, 0.022, 0.12, { color: "#d6dae2", win: WHITE }).prism(8, 0.029, 0.029, 0.012, { at: [0, 0.118, 0], color: "#8d93a1" }).gem(0.009, { at: [0, 0.142, 0], color, glow: 2 }));
    });
  }
  return b.build();
}
