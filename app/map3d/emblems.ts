import type * as THREE from "three";
import { Builder, type P2, type V3 } from "./builder";

/** The emblem of each research path. It gains parts as breakthroughs land: level 0 is a bare stand, 4 is the whole thing. */
const PI = Math.PI, STONE = "#3a4152", BRASS = "#d9b36a", STEEL = "#aab2c2";

const around = (n: number, r: number, f: (a: number, x: number, z: number, i: number) => void, off = 0) => { for (let i = 0; i < n; i++) { const a = off + (i / n) * PI * 2; f(a, Math.cos(a) * r, Math.sin(a) * r, i); } };

function stand(b: Builder, color: string, level: number) {
  b.lathe([[0, 0], [0.3, 0], [0.31, 0.012], [0.31, 0.03], [0.27, 0.045], [0.265, 0.06], [0, 0.06]], { color: STONE, surface: "smooth" }, 48);
  b.hoop(0.283, 0.005, { at: [0, 0.047, 0], color, glow: level ? 1.3 : 0.15 });
  // one lamp for each breakthrough
  for (let i = 0; i < 4; i++) { const a = PI * 0.25 + (i - 1.5) * 0.2; b.ball(0.0115, { at: [Math.sin(a) * 0.31, 0.022, Math.cos(a) * 0.31], color: i < level ? color : "#20242e", glow: i < level ? 2 : 0 }, 12); }
}

function crystal(b: Builder, at: V3, h: number, r: number, lean: number, turn: number, color: string, glow: number) {
  b.group(at, [Math.cos(turn) * lean, turn, Math.sin(turn) * lean], () => { b.prism(6, r, r * 0.78, h * 0.72, { color, glow, surface: "glass" }).prism(6, r * 0.78, 0.002, h * 0.28, { at: [0, h * 0.72, 0], color: "#efe2ff", glow: glow * 1.3, surface: "glass" }); });
}

function gear(b: Builder, r: number, h: number, teeth: number, color: string) {
  b.lathe([[r * 0.3, 0], [r * 0.86, 0], [r * 0.9, h * 0.12], [r * 0.9, h * 0.88], [r * 0.86, h], [r * 0.3, h], [r * 0.3, 0]], { color, surface: "metal" }, 40);
  around(teeth, r * 0.93, (a, x, z) => b.group([x, h / 2 - h * 0.42, z], -a, () => b.block(r * 0.2, h * 0.84, (r * 2.6) / teeth, { color, surface: "metal" }, 0.004, 0.86)));
  b.hoop(r * 0.62, h * 0.12, { at: [0, h, 0], color: "#ffb347", glow: 0.7 });
}

const DRAW: Record<string, (b: Builder, n: number, c: string) => void> = {
  // singing crystals, with the sound made visible
  listeners(b, n, c) {
    crystal(b, [0, 0.055, 0], 0.4, 0.055, 0, 0.3, c, 0.5);
    if (n > 0) around(3, 0.1, (a, x, z, i) => crystal(b, [x, 0.05, z], 0.2 + i * 0.035, 0.034, 0.2, a, "#9a7bff", 0.55), 0.5);
    if (n > 1) around(6, 0.175, (a, x, z, i) => crystal(b, [x, 0.05, z], 0.1 + (i % 3) * 0.03, 0.024, 0.34, a, i % 2 ? "#e08bff" : "#7f9bff", 0.7));
    for (let i = 0; i < n; i++) b.turn(0, 0, 0, i % 2 ? 0.5 : -0.4, () => { b.group([0, 0.2 + i * 0.085, 0], [0.12 * (i % 2 ? 1 : -1), 0, 0.1], () => { b.hoop(0.15 + i * 0.03, 0.0045, { color: "#f3dcff", glow: 1.8 }, PI * 1.55); b.ball(0.012, { at: [0.15 + i * 0.03, 0, 0], color: "#ffffff", glow: 2.2 }, 12); }); });
    if (n > 3) b.float(0.02, () => { b.gem(0.05, { at: [0, 0.56, 0], scale: [1, 1.5, 1], color: "#ffffff", glow: 1.6 }); });
  },
  // a clockwork of gears around a hot core
  makers(b, n, c) {
    b.lathe([[0, 0.055], [0.12, 0.055], [0.1, 0.09], [0.075, 0.1], [0.075, 0.13], [0, 0.13]], { color: STEEL, surface: "metal" }, 40);
    b.turn(0, 0, 0, 0.5, () => b.group([0, 0.13, 0], 0, () => gear(b, 0.155, 0.05, 14, BRASS)));
    if (n > 0) b.turn(0, 0, 0, -0.8, () => b.group([0, 0.2, 0], 0, () => gear(b, 0.11, 0.045, 10, STEEL)));
    if (n > 1) around(3, 0.215, (_a, x, z) => b.turn(x, 0, z, -1.4, () => b.group([x, 0.07, z], 0, () => gear(b, 0.062, 0.03, 9, "#e8864a"))), 0.4);
    b.cyl(0.028, 0.028, 0.2, { at: [0, 0.13, 0], color: STEEL }, 20);
    if (n > 2) b.turn(0, 0, 0, 0.6, () => { b.group([0, 0.36, 0], [PI / 2, 0, 0], () => { gear(b, 0.13, 0.035, 12, BRASS); }); });
    b.float(n > 3 ? 0.012 : 0.004, () => { b.ball(n > 3 ? 0.065 : 0.036, { at: [0, n > 2 ? 0.375 : 0.33, 0], color: n ? "#ffd08a" : "#6b5a48", glow: n ? 1.4 + n * 0.25 : 0 }, 28); });
    if (n > 3) around(8, 0.2, (_a, x, z) => b.ball(0.01, { at: [x, 0.375, z], color: c, glow: 2.2 }, 10));
  },
  // a thought with more and more in orbit around it
  thinkers(b, n, c) {
    b.lathe([[0, 0.055], [0.07, 0.055], [0.03, 0.1], [0.018, 0.16], [0.03, 0.2], [0, 0.2]], { color: STEEL, surface: "metal" }, 32);
    b.float(0.01, () => {
      b.ball(0.075 + n * 0.006, { at: [0, 0.33, 0], color: c, glow: 0.25 + n * 0.3, surface: "glass" }, 36);
      around(6, 0.082 + n * 0.006, (_a, x, z, i) => b.ball(0.016, { at: [x, 0.33 + (i % 2 ? 0.03 : -0.03), z], color: "#e9fbff", glow: 0.6 + n * 0.3 }, 14));
    });
    for (let i = 0; i < n; i++) {
      const r = 0.15 + i * 0.032, tilt: V3 = [(i % 2 ? 1 : -1) * (0.5 + i * 0.13), i * 0.8, 0.2];
      b.turn(0, 0, 0, (i % 2 ? -1 : 1) * (1.1 - i * 0.18), () => b.group([0, 0.33, 0], tilt, () => { b.hoop(r, 0.0035, { color: "#bff3ff", glow: 0.9 }); for (let k = 0; k <= i; k++) { const a = (k / (i + 1)) * PI * 2; b.ball(0.0165, { at: [Math.cos(a) * r, 0, Math.sin(a) * r], color: i % 2 ? "#ffd34d" : "#ffffff", glow: 1.9 }, 16); } }));
    }
    if (n > 3) around(12, 0.05, (_a, x, z, i) => b.gem(0.013, { at: [x * 1.2, 0.5 + (i % 3) * 0.02, z * 1.2], color: "#ffffff", glow: 2 }));
  },
  // a small world, and what your people have put above it
  wayfinders(b, n, c) {
    b.lathe([[0, 0.055], [0.08, 0.055], [0.05, 0.075], [0.03, 0.12], [0, 0.12]], { color: STEEL, surface: "metal" }, 32);
    b.turn(0, 0, 0, 0.25, () => {
      b.ball(0.125, { at: [0, 0.27, 0], color: "#2f6fc4", surface: "smooth" }, 40);
      ([[0.3, 0.5, 0.075], [1.9, 0.1, 0.09], [3.4, -0.4, 0.07], [4.6, 0.6, 0.06], [5.4, -0.1, 0.08]] as const).forEach(([a, h, r]) => { const k = Math.cos(h); b.ball(r, { at: [Math.cos(a) * k * 0.072, 0.27 + Math.sin(h) * 0.072, Math.sin(a) * k * 0.072], color: "#63c069", surface: "matte" }, 22); });
      b.ball(0.05, { at: [0, 0.355, 0], scale: [1, 0.5, 1], color: "#f3f8ff" }, 20);
    });
    if (n > 0) b.group([0, 0.27, 0], [0.3, 0, 0.18], () => { b.hoop(0.185, 0.0045, { color: c, glow: 1.2 }); });
    const ship = (r: number, y: number, speed: number, s: number) => b.turn(0, 0, 0, speed, () => b.group([r, y, 0], [speed > 0 ? -PI / 2 : PI / 2, 0, 0], () => {
      b.lathe([[0, 0.075], [0.008, 0.062], [0.0165, 0.035], [0.018, 0], [0.012, -0.03], [0, -0.03]], { color: "#f4efe4", surface: "smooth" }, 20);
      around(3, 0.017, (a, x, z) => b.group([x, -0.022, z], -a, () => b.block(0.024, 0.028, 0.005, { color: "#ff6b5e" }, 0.002, 0.5)));
      b.lathe([[0, -0.03], [0.01, -0.032], [0, -0.085]], { color: "#ffcf70", glow: 2.4 }, 14);
    }, s));
    if (n > 1) ship(0.205, 0.33, 0.9, 1.1);
    if (n > 2) { ship(0.23, 0.2, -0.7, 0.85); b.turn(0, 0, 0, 0.45, () => b.group([-0.2, 0.4, 0.05], 0.4, () => { b.ball(0.02, { color: "#dfe5ef" }, 14); for (const s of [-1, 1]) b.block(0.055, 0.004, 0.028, { at: [s * 0.05, 0, 0], color: "#3f6fd8", surface: "glass" }, 0.001); })); }
    if (n > 3) { b.group([0, 0.27, 0], [-0.35, 0.4, 0.1], () => { b.hoop(0.265, 0.0085, { color: STEEL, surface: "metal" }); around(10, 0.265, (_a, x, z) => b.ball(0.011, { at: [x, 0, z], color: "#ffffff", glow: 2 }, 10)); }); b.gem(0.025, { at: [0, 0.52, 0], color: "#ffffff", glow: 2 }); }
  },
  // towers, then a wall between them, then a dome over it all
  wardens(b, n, c) {
    const tower = (x: number, z: number, h: number, r: number) => { b.prism(8, r * 1.15, r, h, { at: [x, 0.055, z], color: "#cfc6b8", surface: "matte" }).prism(8, r * 1.3, r * 1.3, 0.022, { at: [x, 0.055 + h, z], color: "#8a3f45" }); around(8, r * 1.18, (_a, u, v) => b.box(0.012, 0.018, 0.012, { at: [x + u, 0.077 + h, z + v], color: "#cfc6b8" }), 0.39); b.ball(0.011, { at: [x, 0.1 + h, z], color: c, glow: n ? 1.8 : 0 }, 10); };
    tower(0, 0, 0.2, 0.052);
    if (n > 0) around(4, 0.17, (_a, x, z) => tower(x, z, 0.1, 0.034), PI / 4);
    if (n > 1) around(4, 0.12, (a, x, z) => b.group([x, 0.055, z], -a + PI / 2, () => b.block(0.19, 0.075, 0.022, { color: "#b9ae9f", surface: "matte" }, 0.004)));
    if (n > 1) b.group([0, 0.055, 0], 0, () => {
      b.hoop(0.245, 0.006, { color: "#ffd0c9", glow: 1.7 });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * PI; b.tube(Array.from({ length: 17 }, (_, k): V3 => { const q = (k / 16) * PI; return [Math.cos(q) * Math.cos(a) * 0.245, Math.sin(q) * 0.31, Math.cos(q) * Math.sin(a) * 0.245]; }), 0.0028, { color: c, glow: 1.4 }, false, 40); }
      b.hoop(0.207, 0.0025, { at: [0, 0.165, 0], color: c, glow: 1.2 });
    });
    if (n > 2) around(3, 0.29, (a, x, z) => b.turn(0, 0, 0, 0.35, () => b.group([x, 0.25, z], [0, -a, 0.25], () => { b.gem(0.026, { scale: [0.5, 2.6, 0.9], color: "#ffe2dd", glow: 1.1 }); })));
    if (n > 3) b.float(0.012, () => { const s: P2[] = [[0, 0.075], [0.06, 0.055], [0.055, -0.01], [0, -0.075], [-0.055, -0.01], [-0.06, 0.055]]; b.group([0, 0.45, 0], [PI / 2, 0, 0], () => { b.slab(s, 0.024, { color: "#e84f5d", surface: "smooth" }, 0.008); b.gem(0.024, { at: [0, 0.03, 0], color: "#ffffff", glow: 1.9 }); }); });
  },
  // a tree that keeps finding room for one more branch
  growers(b, n, c) {
    b.lathe([[0, 0.055], [0.2, 0.055], [0.17, 0.085], [0, 0.095]], { color: "#6a4a32", surface: "matte" }, 36);
    const bark = { color: "#8a5e3c", surface: "matte" as const };
    b.limb([0, 0.07, 0], [0.012, 0.3, 0], [[0, 0.05, 0.05], [0.3, 0.03, 0.03], [1, 0.02, 0.02]], bark);
    const crown = (at: V3, r: number, k: number) => { b.limb([0.008, 0.19, 0], [at[0] * 0.85, at[1] - r * 0.35, at[2] * 0.85], [[0, 0.013, 0.013], [1, 0.007, 0.007]], bark, { n: 2, seg: 8 }); b.bush(r, k, { at, color: k % 2 ? "#4fb85a" : "#6fd06a" }); };
    b.bush(0.075 + n * 0.012, 0, { at: [0.012, 0.35 + n * 0.02, 0], color: n ? "#5cc864" : "#7d8f5a" });
    if (n > 0) around(3, 0.12, (_a, x, z, i) => crown([x, 0.29 + i * 0.012, z], 0.066, i + 1), 0.6);
    if (n > 1) around(5, 0.165, (_a, x, z, i) => crown([x, 0.36 + (i % 2) * 0.035, z], 0.062, i), 0.2);
    if (n > 2) around(9, 0.19, (_a, x, z, i) => { b.ball(0.0165, { at: [x, 0.27 + (i % 3) * 0.06, z], color: i % 2 ? "#ffb347" : "#ff6f7d", glow: 0.45 }, 14); }, 0.35);
    if (n > 0) around(7, 0.21, (_a, x, z, i) => { b.skirt(0.02, 0.045, 5, { at: [x, 0.065, z], color: i % 2 ? c : "#a8e07a" }); });
    if (n > 3) { b.turn(0, 0, 0, 0.3, () => around(10, 0.25, (_a, x, z, i) => b.gem(0.0115, { at: [x, 0.34 + Math.sin(i * 1.7) * 0.13, z], color: "#fff3b0", glow: 2 }))); b.bush(0.085, 2, { at: [0, 0.5, 0], color: "#8be37c" }); }
  },
};

export function emblemModel(path: string, level: number, color: string): THREE.BufferGeometry {
  const b = new Builder(true); b.smooth = 1.4;
  stand(b, color, level);
  DRAW[path]?.(b, level, color);
  return b.build();
}
