import type * as THREE from "three";
import { YIELD_COLORS } from "../mapShared";
import { BLINK, Builder, COOL, FIN, GREEN, type P2, type V3, WARM, WHITE } from "./builder";

const PI = Math.PI;
const HULL = "#ece6d8", STEEL = "#8d93a1", GUN = "#3c404c", DARK = "#262932", ORANGE = "#ff7a2f", YELLOW = "#ffe234", GREENLIT = "#5dff6a";

/** A tapering frame of four legs with cross-bracing. */
function derrick(b: Builder, w0: number, w1: number, h: number, color: string, steps = 4) {
  const at = (t: number, x: number, z: number): V3 => { const w = (w0 + (w1 - w0) * t) / 2; return [x * w, h * t, z * w]; };
  const c: P2[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  c.forEach(([x, z], i) => {
    b.rod(at(0, x, z), at(1, x, z), 0.0075, { color, glow: 0.08 }, 5);
    const [u, v] = c[(i + 1) % 4]!;
    for (let k = 0; k < (b.fine ? steps : 1); k++) { const p = k % 2 ? [x, z] : [u, v], q = k % 2 ? [u, v] : [x, z]; b.rod(at(k / steps, p[0]!, p[1]!), at((k + 1) / steps, q[0]!, q[1]!), 0.004, { color, glow: 0.08 }, 4).rod(at((k + 1) / steps, x, z), at((k + 1) / steps, u, v), 0.004, { color, glow: 0.08 }, 4); }
  });
}
function truck(b: Builder, at: V3, rot: number, color: string, load: string) {
  b.group(at, rot, () => {
    b.block(0.036, 0.012, 0.09, { at: [0, 0.012, 0], color: GUN }, 0.003);
    const cab = [{ z: 0.017, w: 0.018, h: 0.016 }, { z: 0.026, w: 0.02, h: 0.019 }, { z: 0.04, w: 0.0195, h: 0.016, y: -0.002 }, { z: 0.05, w: 0.016, h: 0.009, y: -0.008 }].map((q) => ({ ...q, y: 0.04 + (q.y ?? 0), n: 4 }));
    b.loft(cab, { color }, 14).loft(cab.map((q) => ({ ...q, w: q.w + 0.0008, h: 0.0055, y: q.y + 0.006 })), { color: "#8fd8f0", glow: 0.5 }, 12, [0.4, 0.92], 0.0006);
    // tipper with ribs and a heaped load
    b.slab([[0.017, 0.012], [0.017, -0.045], [-0.017, -0.045], [-0.017, 0.012]], 0.025, { at: [0, 0.024, 0], color }, 0.002, 1.18).stone(0.0215, 1, { at: [0, 0.046, -0.019], scale: [0.95, 0.6, 1.4], color: load }).detail(() => { for (const x of [-1, 1]) for (const z of [-0.036, -0.018, 0]) b.box(0.003, 0.022, 0.004, { at: [x * 0.0198, 0.037, z], color: HULL }); for (const x of [-0.011, 0.011]) b.ball(0.003, { at: [x, 0.03, 0.051], color: "#fff2c8", glow: 2 }, 6); });
    for (const x of [-0.021, 0.021]) for (const z of [-0.026, 0.026]) b.rod([x - 0.004, 0.011, z], [x + 0.004, 0.011, z], 0.0125, { color: DARK, surface: "matte" }, 12).rod([x - 0.005, 0.011, z], [x + 0.005, 0.011, z], 0.006, { color: STEEL }, 8);
  });
}
const lamp = (b: Builder, x: number, y: number, z: number, color = "#ff4a3d") => b.gem(0.009, { at: [x, y, z], color, glow: BLINK + 3 });

const PROPS: Record<string, (b: Builder) => void> = {
  // ---- resource markers: the brightest things on the ground
  res_nutrients: (b) => {
    const c = YIELD_COLORS.nutrients;
    for (const [x, z, h, s] of [[0, 0, 0.21, 1], [0.1, 0.05, 0.13, 0.8], [-0.085, 0.07, 0.155, 0.86], [0.03, -0.11, 0.11, 0.72], [-0.09, -0.07, 0.09, 0.6]] as const) {
      b.tube([[x, 0, z], [x * 1.1, h * 0.5, z], [x * 1.25, h, z * 1.1]], 0.008 * s, { color: "#1f7a35" }, false, 8);
      for (let k = 0; k < 3; k++) b.group([x, 0.004, z], (k / 3) * PI * 2 + x * 20, () => b.group([0, 0, 0.012], [0.7, 0, 0], () => b.slab([[0, 0], [0.018 * s, 0.045 * s], [0, 0.095 * s], [-0.018 * s, 0.045 * s]], 0.004, { color: "#2e9e44" }, 0.001)));
      b.ball(0.046 * s, { at: [x * 1.25, h + 0.02, z * 1.1], scale: [1, 1.25, 1], color: c, glow: 0.7 }, 14);
      b.detail(() => { for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; b.ball(0.0085 * s, { at: [x * 1.25 + Math.cos(a) * 0.045 * s, h + 0.02 + (k % 2 ? 0.02 : -0.012), z * 1.1 + Math.sin(a) * 0.045 * s], color: "#eaffc0", glow: 0.9 }, 6); } });
    }
  },
  res_materials: (b) => {
    const c = YIELD_COLORS.materials;
    b.stone(0.12, 1, { at: [0, -0.02, 0], scale: [1.1, 0.5, 1], color: "#5a4338" });
    for (const [x, z, h, t] of [[0, 0, 0.25, 0.05], [0.075, 0.035, 0.17, 0.4], [-0.07, 0.045, 0.19, -0.35], [0.015, -0.085, 0.15, 0.25], [0.05, 0.095, 0.11, 0.5], [-0.1, -0.03, 0.12, -0.6]] as const)
      b.group([x, 0, z], [z * 4, t * 3, -t], () => b.prism(6, 0.028, 0.032, h * 0.72, { color: c, glow: 0.42 }).prism(6, 0.032, 0.004, h * 0.28, { at: [0, h * 0.72, 0], color: "#ffc08a", glow: 0.75 }));
  },
  res_power: (b) => {
    const c = YIELD_COLORS.power;
    b.lathe([[0.11, 0], [0.1, 0.02], [0.065, 0.05], [0.05, 0.05], [0.03, 0.03], [0, 0.03]], { color: "#5b5140" }, 14).cyl(0.045, 0.045, 0.004, { at: [0, 0.036, 0], color: "#ffb52e", glow: 1.4 }, 12);
    b.ball(0.07, { at: [0, 0.19, 0], color: c, glow: 1 }, 18);
    b.turn(0, 0, 0, 1.4, () => b.hoop(0.115, 0.007, { at: [0, 0.19, 0], rot: [0.5, 0, 0], color: "#fff3a0", glow: 1.3 }).ball(0.014, { at: [0, 0.245, -0.101], color: "#fff", glow: 1.6 }, 8));
    b.turn(0, 0, 0, -1, () => b.hoop(0.135, 0.004, { at: [0, 0.19, 0], rot: [0, 0, 0.7], color: "#ffd84a", glow: 1.1 }));
    for (let k = 0; k < 4; k++) { const a = k * 1.7; b.gem(0.018, { at: [Math.cos(a) * 0.12, 0.012, Math.sin(a) * 0.12], scale: [0.7, 1.6, 0.7], color: c, glow: 0.7 }); }
  },

  // ---- features
  feat_obelisk: (b) => {
    b.prism(4, 0.25, 0.24, 0.025, { color: "#3a3248" }).prism(4, 0.2, 0.19, 0.03, { at: [0, 0.025, 0], color: "#2b2438" }).prism(4, 0.15, 0.14, 0.03, { at: [0, 0.055, 0], color: "#3a3248" });
    b.prism(4, 0.095, 0.052, 0.58, { at: [0, 0.085, 0], color: "#1d1730" }).prism(4, 0.054, 0.002, 0.11, { at: [0, 0.665, 0], color: "#c79bff", glow: 1.7 });
    // glyph bands on every face
    for (const [y, k] of [[0.18, 1], [0.3, 0.84], [0.42, 0.71], [0.54, 0.58]] as const) b.prism(4, 0.09 * k + 0.004, 0.09 * k + 0.002, 0.012, { at: [0, y, 0], color: "#c79bff", glow: 1.5 });
    b.detail(() => { for (let f = 0; f < 4; f++) b.group([0, 0, 0], PI / 4 + (f * PI) / 2, () => { for (let k = 0; k < 6; k++) b.box(0.012 + (k % 3) * 0.01, 0.01, 0.003, { at: [((k % 2) - 0.5) * 0.02, 0.215 + k * 0.06, 0.064 - k * 0.0042], rot: [-0.05, 0, 0], color: "#e6d0ff", glow: 1.2 }); }); });
    b.turn(0, 0, 0, 0.5, () => { for (let k = 0; k < 4; k++) { const a = (k / 4) * PI * 2; b.gem(0.02, { at: [Math.cos(a) * 0.15, 0.7 + (k % 2) * 0.05, Math.sin(a) * 0.15], scale: [0.7, 1.5, 0.7], color: "#c79bff", glow: 1.4 }); } });
  },
  feat_cache: (b) => {
    b.group([0, 0, 0], [0, 0.5, 0.09], () => {
      b.block(0.21, 0.1, 0.15, { color: "#f2ead8" }, 0.014).block(0.215, 0.045, 0.155, { at: [0, 0.102, 0], color: "#fff7e4" }, 0.02).box(0.217, 0.014, 0.157, { at: [0, 0.099, 0], color: "#ffcf3d", glow: 1.1 });
      for (const x of [-0.07, 0.07]) b.box(0.018, 0.13, 0.16, { at: [x, 0.066, 0], color: STEEL }); b.box(0.036, 0.036, 0.01, { at: [0, 0.095, 0.08], color: "#ffcf3d", glow: 1.4 });
    });
    b.box(0.12, 0.07, 0.09, { at: [-0.17, 0.03, 0.11], rot: [0.2, 1.1, 0.3], color: "#c9bfa9" }).tube([[0.12, 0.0, -0.1], [0.2, 0.02, -0.02], [0.22, 0.005, 0.1]], 0.007, { color: GUN }, false, 12);
    b.cyl(0.01, 0.034, 0.7, { at: [0, 0.14, 0], color: "#ffdf70", glow: 0.5 }, 12);
  },
  feat_arbiterWreck: (b) => {
    // a downed ring ship, ribs showing
    b.hoop(0.3, 0.048, { at: [0, 0.12, 0], rot: [0.5, 0.4, 0], color: "#b9bfca" }, PI * 1.45, 40).hoop(0.302, 0.02, { at: [0, 0.166, 0.02], rot: [0.5, 0.4, 0], color: "#ffd27a", glow: 1 }, PI * 0.8, 30);
    b.detail(() => { for (let k = 0; k < 11; k++) { const a = (k / 11) * PI * 1.45; b.group([0, 0.12, 0], [0.5, 0.4, 0], () => b.group([Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], -a, () => b.hoop(0.052, 0.007, { rot: [PI / 2, 0, 0], color: "#747c8c" }, PI * 2, 12))); } });
    b.group([-0.08, 0.05, 0.03], [0.9, 0, 0.7], () => b.lathe([[0.09, 0], [0.085, 0.16], [0.05, 0.4], [0.03, 0.42], [0, 0.4]], { color: "#8e95a3", win: COOL + FIN }, 14).hoop(0.088, 0.008, { at: [0, 0.1, 0], color: "#ffd27a", glow: 0.9 }));
    for (const [x, z, k] of [[0.28, 0.24, 0], [-0.3, 0.2, 1], [0.12, 0.34, 2], [0.32, -0.12, 1]] as const) b.stone(0.035, k, { at: [x, 0.01, z], scale: [1.4, 0.5, 1], color: "#7d8492" });
    lamp(b, 0.02, 0.36, 0.2, "#ff6a3d");
  },

  // ---- plants, rock and glass, in a few shapes each
  tree0: (b) => {
    b.tube([[0, -0.01, 0], [0.006, 0.05, 0.003], [0.002, 0.11, 0]], 0.011, { color: "#7a4c2e", surface: "matte" }, false, 5).detail(() => b.rod([0.004, 0.06, 0], [0.03, 0.1, 0.012], 0.005, { color: "#7a4c2e", surface: "matte" }, 5).rod([0.004, 0.065, 0], [-0.026, 0.105, -0.012], 0.005, { color: "#7a4c2e", surface: "matte" }, 5));
    for (const [x, y, z, r, c] of [[0, 0.14, 0, 0.062, "#418f49"], [0.042, 0.122, 0.02, 0.042, "#4d9f4c"], [-0.038, 0.128, -0.018, 0.044, "#3a8044"], [0.008, 0.186, 0.006, 0.043, "#79bd52"]] as const) b.bush(r, Math.round(r * 1000), { at: [x, y, z], scale: [1, 0.88, 1], rot: [0, x * 60, 0], color: c });
  },
  tree1: (b) => { b.cyl(0.0105, 0.006, 0.07, { at: [0, -0.01, 0], color: "#6b4229", surface: "matte" }, 6); const n = b.fine ? 6 : 4; for (let k = 0; k < n; k++) { const t = k / (n - 1); b.skirt(0.074 - t * 0.05, 0.07 - t * 0.012, 13 - k, { at: [0, 0.04 + t * 0.135, 0], rot: [0, k * 0.8, 0], color: t > 0.75 ? "#5fae5b" : k % 2 ? "#2f7a4b" : "#38894f" }); } },
  tree2: (b) => { for (const [x, z, h, c] of [[0, 0, 0.17, "#5da343"], [0.045, 0.02, 0.115, "#86bf4c"], [-0.03, 0.036, 0.09, "#4b9147"]] as const) b.tube([[x * 0.3, -0.01, z * 0.3], [x * 0.7, h * 0.5, z * 0.7], [x, h, z]], 0.0065, { color: "#8a6a45", surface: "matte" }, false, 5).bush(h * 0.3, Math.round(h * 100), { at: [x, h, z], scale: [1.15, 0.55, 1.15], color: c }); },
  rock0: (b) => b.stone(0.085, 0, { at: [0, 0.012, 0], scale: [1.15, 0.85, 0.9], color: "#a48d7d" }).stone(0.04, 1, { at: [0.09, 0.004, 0.035], color: "#927b6e" }).stone(0.026, 2, { at: [-0.07, 0.002, 0.07], color: "#b39d8b" }),
  rock1: (b) => b.stone(0.07, 2, { at: [0, 0.03, 0], scale: [0.85, 1.5, 0.8], color: "#9a8274" }).stone(0.05, 0, { at: [-0.065, 0.008, 0.02], color: "#ab9484" }).stone(0.022, 1, { at: [0.07, 0, -0.04], color: "#8a7467" }),
  shard0: (b) => b.prism(6, 0.034, 0.029, 0.2, { color: "#8ad8ff" }).prism(6, 0.029, 0.0005, 0.09, { at: [0, 0.2, 0], color: "#d9c2ff", glow: 0.2 }).detail(() => b.group([0.03, 0, 0.012], [0.2, 0.4, -0.5], () => b.prism(5, 0.018, 0.015, 0.09, { color: "#9fc8ff" }).prism(5, 0.015, 0.0005, 0.045, { at: [0, 0.09, 0], color: "#d9c2ff", glow: 0.2 })).group([-0.024, 0, 0.02], [0.45, 0, 0.42], () => b.prism(5, 0.015, 0.012, 0.065, { color: "#7ae0ff" }).prism(5, 0.012, 0.0005, 0.035, { at: [0, 0.065, 0], color: "#d9c2ff", glow: 0.2 }))),
  shard1: (b) => { const n = b.fine ? 6 : 3; for (let k = 0; k < n; k++) { const a = (k / n) * PI * 2, h = 0.08 + ((k * 7) % 5) * 0.022; b.group([Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02], [Math.sin(a) * 0.75, a, -Math.cos(a) * 0.75], () => b.prism(5, 0.015, 0.012, h, { color: k % 2 ? "#8ad8ff" : "#b49cff" }).prism(5, 0.012, 0.0005, h * 0.45, { at: [0, h, 0], color: "#e6d8ff", glow: 0.2 })); } },

  // ---- improvements
  imp_farm: (b) => b.group([0.27, 0, -0.27], 0, () => {
    // glasshouse, silos and a harvester at the head of the rows
    b.group([-0.115, 0.004, -0.045], [0, 0, 0], () => { b.block(0.2, 0.02, 0.1, { color: HULL }, 0.003).group([-0.095, 0.02, 0], [0, 0, -PI / 2], () => b.slab(Array.from({ length: 9 }, (_, k): P2 => [-Math.sin((k / 8) * PI) * 0.05, Math.cos((k / 8) * PI) * 0.045]), 0.19, { color: "#7dff9c", glow: 0.35, shade: 0, surface: "glass" }, 0.001)); for (let k = 0; k <= 5; k++) b.hoop(0.0475, 0.0035, { at: [-0.095 + k * 0.038, 0.02, 0], rot: [-PI / 2, 0, PI / 2], color: "#fbfffb" }, PI, 14); });
    for (const [x, z, h] of [[0.055, -0.06, 0.13], [0.115, -0.03, 0.1]] as const) b.cyl(0.031, 0.031, h, { at: [x, 0, z], color: "#f6eeda", surface: "smooth" }, 18).dome(0.032, { at: [x, h, z], scale: [1, 0.75, 1], color: GREENLIT, glow: 0.3 }, 14).detail(() => { for (const y of [0.3, 0.6, 0.9]) b.hoop(0.0315, 0.002, { at: [x, h * y, z], color: "#b9ad93" }, PI * 2, 16); b.rod([x + 0.033, 0, z], [x + 0.033, h, z], 0.0024, { color: STEEL }, 4); });
    b.rod([0.055, 0.12, -0.06], [0.115, 0.105, -0.03], 0.005, { color: STEEL }, 5);
    b.group([-0.03, 0, 0.09], 0.9, () => { b.loft([{ z: -0.04, w: 0.017, h: 0.011, y: 0.031 }, { z: -0.028, w: 0.023, h: 0.016, y: 0.033 }, { z: 0.02, w: 0.022, h: 0.013, y: 0.031 }, { z: 0.04, w: 0.015, h: 0.008, y: 0.026 }].map((q) => ({ ...q, n: 4 })), { color: "#ff5a36" }, 14).loft([{ z: -0.03, w: 0.012, h: 0.01 }, { z: -0.018, w: 0.017, h: 0.015 }, { z: 0.004, w: 0.016, h: 0.014 }, { z: 0.014, w: 0.009, h: 0.007 }].map((q) => ({ ...q, y: 0.054, n: 3 })), { color: "#8fd8f0", glow: 0.35, surface: "glass" }, 12).block(0.034, 0.004, 0.036, { at: [0, 0.067, -0.01], color: HULL }, 0.0015).block(0.085, 0.018, 0.02, { at: [0, 0.006, 0.05], color: YELLOW }, 0.003); for (const x of [-0.026, 0.026]) b.rod([x - 0.007, 0.017, -0.018], [x + 0.007, 0.017, -0.018], 0.018, { color: DARK }, 11).rod([x - 0.005, 0.012, 0.024], [x + 0.005, 0.012, 0.024], 0.012, { color: DARK }, 9); });
  }),
  imp_enricher: (b) => { for (const [x, r] of [[-0.2, 0.1], [0.03, 0.082]] as const) { b.group([x, 0.01, -0.26], 0, () => { b.cyl(r, r, 0.022, { color: "#e6f7e8", win: GREEN }, 20).dome(r * 0.97, { at: [0, 0.022, 0], scale: [1, 0.8, 1], color: "#7dff8c", glow: 0.36, surface: "glass" }, 20); for (let k = 0; k < 3; k++) b.group([0, 0.022, 0], (k * PI) / 3, () => b.hoop(r * 0.98, 0.0035, { rot: [-PI / 2, 0, 0], scale: [1, 1, 0.8], color: "#f4fff4" }, PI, 18)); b.cyl(0.012, 0.012, 0.012, { at: [0, r * 0.8 + 0.018, 0], color: "#eafff0", glow: 0.8 }, 8); }); } b.rod([-0.12, 0.018, -0.26], [-0.04, 0.018, -0.26], 0.009, { color: STEEL }, 6); },
  imp_mine: (b) => {
    // open pit, headframe, conveyor to a spoil heap, trucks
    b.lathe([[0.25, -0.02], [0.225, 0.03], [0.19, 0.035], [0.165, 0.005], [0.14, 0.005], [0.12, -0.02], [0, -0.02]], { at: [-0.05, 0.015, -0.05], color: "#7a5140", shade: 0.3 }, 13);
    b.group([-0.05, 0.02, -0.05], 0.3, () => {
      derrick(b, 0.22, 0.09, 0.38, ORANGE);
      b.block(0.115, 0.018, 0.115, { at: [0, 0.38, 0], color: "#ffd2a8" }, 0.003).block(0.07, 0.045, 0.07, { at: [0, 0.396, 0], color: HULL, win: WARM });
      b.turn(0, 0.36, 0.055, 1.7, () => { b.hoop(0.042, 0.006, { at: [0, 0.36, 0.055], rot: [PI / 2, 0, 0], color: "#fff2dc" }, PI * 2, 18); for (let k = 0; k < 3; k++) b.box(0.078, 0.005, 0.005, { at: [0, 0.36, 0.055], rot: [0, 0, (k * PI) / 3], color: "#fff2dc" }); }, true);
      b.rod([0, -0.02, 0], [0, 0.36, 0], 0.0045, { color: "#d7dbe4" }, 4).box(0.05, 0.05, 0.05, { at: [0, 0.1, 0], color: STEEL }); lamp(b, 0, 0.45, 0);
    });
    b.rod([0.05, 0.05, 0.0], [0.27, 0.17, 0.12], 0.0125, { color: STEEL }, 4).rod([0.2, 0, 0.082], [0.2, 0.13, 0.082], 0.006, { color: ORANGE }, 4);
    b.cyl(0.085, 0.006, 0.09, { at: [0.29, 0, 0.13], color: "#c8713a" }, 11).cyl(0.05, 0.004, 0.05, { at: [0.22, 0, 0.21], color: "#e0884a" }, 9);
    b.block(0.13, 0.055, 0.08, { at: [-0.2, 0, 0.22], rot: [0, 0.4, 0], color: HULL, win: WARM }).block(0.134, 0.01, 0.084, { at: [-0.2, 0.055, 0.22], rot: [0, 0.4, 0], color: ORANGE, glow: 0.12 }, 0.002);
    truck(b, [0.02, 0, 0.27], 1.9, YELLOW, "#c8713a"); b.detail(() => truck(b, [0.17, 0, -0.2], 0.4, YELLOW, "#c8713a"));
  },
  imp_collector: (b) => {
    // tracking panels around a storage tower
    for (const [x, z] of [[-0.21, -0.17], [0.05, -0.22], [0.24, -0.02], [-0.22, 0.08], [0.1, 0.21]] as const) {
      b.rod([x, 0, z], [x, 0.05, z], 0.0085, { color: "#d8dce4" }, 6).cyl(0.02, 0.016, 0.01, { at: [x, 0, z], color: GUN }, 8);
      b.group([x, 0.06, z], [0.5, 0.35, 0], () => { b.box(0.19, 0.007, 0.13, { color: "#e8ebf2" }).box(0.18, 0.005, 0.12, { at: [0, 0.0042, 0], color: "#1c3f9e", glow: 0.12, surface: "glass" }); b.detail(() => { for (const k of [-1, 0, 1]) b.box(0.0024, 0.006, 0.12, { at: [k * 0.045, 0.0046, 0], color: "#a9c4ff" }); b.box(0.18, 0.006, 0.0024, { at: [0, 0.0046, 0], color: "#a9c4ff" }); }); b.box(0.19, 0.009, 0.01, { at: [0, 0.003, 0.064], color: YELLOW, glow: 0.7 }); });
    }
    b.cyl(0.055, 0.05, 0.03, { color: HULL }, 14).cyl(0.03, 0.026, 0.13, { at: [0, 0.03, 0], color: HULL, win: WHITE }, 12).ball(0.036, { at: [0, 0.185, 0], color: YELLOW, glow: 1.3 }, 14).hoop(0.04, 0.005, { at: [0, 0.185, 0], color: STEEL });
  },
  imp_condenser: (b) => {
    for (const [x, z, k] of [[-0.09, -0.06, 1], [0.13, 0.09, 0.72]] as const) b.group([x, 0, z], 0, () => {
      b.lathe([[0.135, 0], [0.115, 0.06], [0.088, 0.16], [0.084, 0.21], [0.1, 0.285], [0.092, 0.285], [0.076, 0.21], [0, 0.2]], { color: "#edf2f6", surface: "smooth" }, 28, true).hoop(0.1, 0.006, { at: [0, 0.285, 0], color: "#6fdcff", glow: 1.3 }).cyl(0.082, 0.082, 0.004, { at: [0, 0.255, 0], color: "#b9f0ff", glow: 0.8 }, 16);
      b.detail(() => { for (let q = 0; q < 14; q++) { const a = (q / 14) * PI * 2; b.rod([Math.cos(a) * 0.137, 0, Math.sin(a) * 0.137], [Math.cos(a) * 0.116, 0.06, Math.sin(a) * 0.116], 0.004, { color: "#b6c3cf" }, 4); } });
    }, k);
    b.tube([[-0.02, 0.03, -0.02], [0.05, 0.03, 0.12], [-0.12, 0.03, 0.2]], 0.014, { color: "#6fb8d8" }, false, 14).cyl(0.075, 0.075, 0.02, { at: [-0.17, 0, 0.2], color: "#cfd8df" }, 16).cyl(0.064, 0.064, 0.0215, { at: [-0.17, 0, 0.2], color: "#4fd0ff", glow: 0.55 }, 16);
  },
  imp_reflector: (b) => {
    for (let k = 0; k < 7; k++) { const a = 0.5 + (k / 7) * PI * 2, x = Math.cos(a) * 0.27, z = Math.sin(a) * 0.27; b.rod([x, 0, z], [x, 0.07, z], 0.006, { color: STEEL }, 5).group([x, 0.085, z], [0, -a - PI / 2, 0], () => b.group([0, 0, 0], [0.95, 0, 0], () => b.box(0.115, 0.006, 0.085, { color: "#fffbe6", glow: 0.35 }).box(0.12, 0.004, 0.09, { at: [0, -0.004, 0], color: "#c9a53d" }))); }
    derrick(b, 0.1, 0.05, 0.3, "#e8e2cf", 4); b.cyl(0.045, 0.04, 0.035, { at: [0, 0.3, 0], color: GUN }, 12).ball(0.045, { at: [0, 0.365, 0], color: YELLOW, glow: 2 }, 16).hoop(0.052, 0.005, { at: [0, 0.365, 0], color: HULL });
  },
  imp_deep_tap: (b) => {
    b.prism(8, 0.25, 0.22, 0.05, { color: "#4a4250" }).prism(8, 0.17, 0.15, 0.05, { at: [0, 0.05, 0], color: "#dcd3c6", win: WARM });
    b.lathe([[0.1, 0], [0.085, 0.05], [0.07, 0.25], [0.085, 0.29], [0.085, 0.33], [0.05, 0.36], [0.045, 0.44], [0, 0.44]], { at: [0, 0.1, 0], color: "#e4dccf" }, 24).hoop(0.084, 0.01, { at: [0, 0.17, 0], color: ORANGE, glow: 1.4 }).hoop(0.074, 0.008, { at: [0, 0.27, 0], color: YELLOW, glow: 1.2 }).hoop(0.088, 0.008, { at: [0, 0.41, 0], color: "#6fdcff", glow: 1.2 });
    for (let k = 0; k < 4; k++) { const a = PI / 4 + (k * PI) / 2, x = Math.cos(a), z = Math.sin(a); b.tube([[x * 0.08, 0.36, z * 0.08], [x * 0.19, 0.3, z * 0.19], [x * 0.21, 0.05, z * 0.21]], 0.014, { color: k % 2 ? "#b35a2c" : STEEL }, false, 14).cyl(0.04, 0.04, 0.09, { at: [x * 0.285, 0, z * 0.285], color: HULL }, 12).dome(0.04, { at: [x * 0.285, 0.09, z * 0.285], scale: [1, 0.6, 1], color: ORANGE, glow: 0.2 }, 12); }
    lamp(b, 0, 0.55, 0);
  },
  imp_bunker: (b) => {
    b.prism(8, 0.33, 0.25, 0.055, { color: "#8f7b62" }).prism(8, 0.22, 0.18, 0.085, { at: [0, 0.03, 0], color: "#a8a198" }).prism(8, 0.19, 0.165, 0.014, { at: [0, 0.112, 0], color: "#c4bdb2" });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2 + PI / 8; b.box(0.09, 0.02, 0.012, { at: [Math.cos(a) * 0.188, 0.087, Math.sin(a) * 0.188], rot: [0, PI / 2 - a, 0], color: DARK }); }
    b.cyl(0.05, 0.045, 0.03, { at: [0, 0.124, 0], color: STEEL }, 14); for (const x of [-0.016, 0.016]) b.rod([x, 0.142, 0.02], [x, 0.158, 0.16], 0.008, { color: GUN }, 8);
    b.detail(() => { for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; if (k % 4 !== 1) b.ball(0.024, { at: [Math.cos(a) * 0.31, 0.03, Math.sin(a) * 0.31], rot: [0, -a, 0], scale: [0.6, 0.55, 1.2], color: k % 2 ? "#c2ab7c" : "#b39c6e" }, 7); } });
    b.rod([-0.12, 0.12, -0.08], [-0.12, 0.3, -0.08], 0.004, { color: "#fff" }, 4); lamp(b, -0.12, 0.3, -0.08);
  },
  imp_airstrip: (b) => {
    b.block(0.27, 0.09, 0.88, { at: [0, -0.075, 0], color: "#a08a6c" }, 0.004).block(0.25, 0.018, 0.86, { color: "#41454f" }, 0.004); for (const z of [-0.32, -0.2, -0.08, 0.04, 0.16, 0.28]) b.box(0.014, 0.003, 0.065, { at: [0, 0.019, z], color: "#ffffff", glow: 0.6 }); for (const x of [-0.05, 0, 0.05]) for (const z of [-0.4, 0.4]) b.box(0.02, 0.003, 0.05, { at: [x, 0.019, z], color: "#fff" });
    for (let k = 0; k < 8; k++) for (const x of [-0.118, 0.118]) b.gem(0.007, { at: [x, 0.022, -0.39 + k * 0.111], color: k % 2 ? "#6fdcff" : "#ffd27a", glow: 2 });
    b.group([0.27, 0, -0.2], 0, () => b.block(0.075, 0.13, 0.075, { color: HULL, win: COOL }, 0.006, 0.8).slab([[0.05, 0.03], [0.03, 0.05], [-0.03, 0.05], [-0.05, 0.03], [-0.05, -0.03], [-0.03, -0.05], [0.03, -0.05], [0.05, -0.03]], 0.035, { at: [0, 0.13, 0], color: "#7fe9ff", glow: 0.7 }, 0.002, 1.15).cyl(0.06, 0.055, 0.01, { at: [0, 0.165, 0], color: HULL }, 12)); lamp(b, 0.27, 0.2, -0.2);
    b.group([-0.27, 0, 0.14], 0, () => b.group([-0.075, 0, 0], [0, 0, -PI / 2], () => b.slab(Array.from({ length: 11 }, (_, k): P2 => [-Math.sin((k / 10) * PI) * 0.09, Math.cos((k / 10) * PI) * 0.1]), 0.15, { color: "#d7dce6", shade: 0.05 }, 0.004)));
    b.group([-0.02, 0.045, 0.2], PI, () => { b.loft([{ z: -0.07, w: 0.004, h: 0.005, y: 0.005 }, { z: -0.04, w: 0.012, h: 0.012, y: 0.002 }, { z: 0.02, w: 0.017, h: 0.017 }, { z: 0.055, w: 0.011, h: 0.011, y: -0.003 }, { z: 0.072, w: 0.001, h: 0.001, y: -0.006 }], { color: HULL, surface: "smooth" }, 14).ball(0.012, { at: [0, 0.012, 0.034], scale: [0.7, 0.6, 1.4], color: "#2b8fb5", surface: "glass" }, 10).limb([0, 0.005, -0.045], [0, 0.044, -0.066], [[0, 0.02, 0.003], [1, 0.009, 0.0012]], { color: ORANGE }, { up: [1, 0, 0], n: 2 }); for (const x of [-1, 1]) b.limb([x * 0.01, -0.002, 0.014], [x * 0.1, 0.002, -0.012], [[0, 0.026, 0.004], [1, 0.009, 0.0012]], { color: ORANGE }, { n: 2 }).limb([x * 0.004, 0.006, -0.055], [x * 0.036, 0.008, -0.066], [[0, 0.012, 0.0025], [1, 0.006, 0.001]], { color: ORANGE }, { n: 2 }); });
  },
  imp_sensor: (b) => {
    b.prism(6, 0.14, 0.12, 0.045, { color: HULL, win: COOL }); b.group([0, 0.045, 0], 0, () => derrick(b, 0.1, 0.035, 0.32, "#eef0f6", 5));
    b.turn(0, 0, 0, 0.7, () => b.group([0, 0.39, 0], [1.05, 0, 0], () => b.lathe([[0, 0], [0.05, 0.01], [0.105, 0.045], [0.1, 0.05], [0.045, 0.016], [0, 0.008]], { color: "#fafafe" }, 22, true).rod([0, 0, 0], [0, 0.075, 0], 0.004, { color: GUN }, 4).gem(0.014, { at: [0, 0.08, 0], color: "#ff6a4a", glow: 2 })));
    lamp(b, 0, 0.44, 0); for (const [x, z] of [[0.19, 0.12], [-0.2, 0.08], [0.02, -0.21]] as const) b.rod([x, 0, z], [x, 0.12, z], 0.0045, { color: "#dfe3ea" }, 4).gem(0.012, { at: [x, 0.125, z], color: "#6fdcff", glow: 1.8 });
  },
  imp_spring: (b) => {
    b.lathe([[0.16, 0], [0.15, 0.03], [0.125, 0.035], [0.12, 0.02], [0, 0.02]], { color: "#b5a288" }, 18).cyl(0.12, 0.12, 0.024, { color: "#4fd0ff", glow: 0.6 }, 18).cyl(0.018, 0.008, 0.07, { at: [0, 0.02, 0], color: "#d9f6ff", glow: 0.8 }, 8);
    for (let k = 0; k < 9; k++) { const a = k * 0.7; b.stone(0.026 + (k % 3) * 0.008, k % 3, { at: [Math.cos(a) * 0.17, 0.004, Math.sin(a) * 0.17], color: k % 2 ? "#a48d7d" : "#8f7d70" }); }
    for (const [x, z] of [[0.21, 0.07], [-0.19, 0.11], [-0.05, -0.21]] as const) for (let k = 0; k < 4; k++) b.cyl(0.006, 0, 0.075, { at: [x + Math.cos(k * 1.6) * 0.014, 0, z + Math.sin(k * 1.6) * 0.014], rot: [Math.sin(k * 1.6) * 0.3, 0, -Math.cos(k * 1.6) * 0.3], color: "#6fc04a" }, 4);
  },
  imp_tide_array: (b) => {
    for (const [x, z, s] of [[-0.2, -0.12, 1], [0.18, -0.17, 0.85], [0.02, 0.19, 1.1]] as const) b.group([x, 0, z], 0.5, () => {
      b.lathe([[0.05, -0.03], [0.075, 0], [0.075, 0.022], [0.045, 0.034], [0, 0.034]], { color: YELLOW, glow: 0.25 }, 14).cyl(0.016, 0.009, 0.27, { at: [0, 0.03, 0], color: "#ffffff" }, 10).block(0.022, 0.022, 0.05, { at: [0, 0.295, -0.005], color: HULL }, 0.005);
      b.turn(0, 0.306, 0.026, 1.5 + x, () => { b.ball(0.013, { at: [0, 0.306, 0.026], color: YELLOW, glow: 0.6 }, 8); for (let k = 0; k < 3; k++) b.group([0, 0.306, 0.028], [0, 0, (k / 3) * PI * 2 + z * 9], () => b.group([0, 0, 0], [PI / 2, 0, 0], () => b.slab([[-0.006, 0], [0.01, -0.02], [0.004, -0.145], [-0.004, -0.145]], 0.004, { color: "#fbfdff" }, 0.001))); }, true);
    }, s);
  },
  imp_kelp_bed: (b) => { for (const [x, z] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32], [0, -0.32], [0, 0.32]] as const) b.lathe([[0, -0.02], [0.032, -0.005], [0.034, 0.015], [0.014, 0.03], [0.008, 0.055], [0, 0.055]], { at: [x, 0, z], color: "#ff8a3d", glow: 0.35 }, 10, true); for (let k = 0; k < 14; k++) { const x = -0.24 + (k % 5) * 0.12, z = -0.2 + Math.floor(k / 5) * 0.2 + (k % 2) * 0.05; for (let j = 0; j < 3; j++) b.cyl(0.013, 0.001, 0.055, { at: [x + j * 0.012, -0.01, z], rot: [0.5 * (j - 1), j, 0.45 * (j - 1)], color: j % 2 ? "#4fae3f" : "#7ccc4a" }, 4); } },
  imp_sea_platform: (b) => {
    for (const x of [-0.15, 0.15]) for (const z of [-0.15, 0.15]) b.cyl(0.028, 0.024, 0.2, { at: [x, -0.07, z], color: "#d6dae2" }, 10).hoop(0.029, 0.006, { at: [x, 0.01, z], color: YELLOW, glow: 0.4 });
    b.rod([-0.15, 0.03, 0.15], [0.15, 0.1, 0.15], 0.006, { color: STEEL }, 4).rod([0.15, 0.03, 0.15], [0.15, 0.1, -0.15], 0.006, { color: STEEL }, 4);
    b.block(0.4, 0.035, 0.4, { at: [0, 0.12, 0], color: ORANGE, glow: 0.08 }, 0.008).block(0.15, 0.08, 0.13, { at: [-0.1, 0.155, 0.09], color: HULL, win: WARM }).block(0.09, 0.05, 0.09, { at: [-0.12, 0.235, 0.09], color: HULL, win: COOL });
    b.group([0.09, 0.155, -0.07], 0, () => { derrick(b, 0.12, 0.04, 0.28, "#ffd2a8", 4); b.gem(0.02, { at: [0, 0.3, 0], color: "#ff9a3d", glow: 2 }); });
    b.cyl(0.065, 0.065, 0.006, { at: [0.11, 0.156, 0.11], color: "#4a4f5b" }, 18).hoop(0.05, 0.004, { at: [0.11, 0.163, 0.11], color: YELLOW, glow: 1 }); b.rod([-0.14, 0.155, -0.12], [-0.14, 0.27, -0.12], 0.009, { color: YELLOW }, 6).rod([-0.14, 0.27, -0.12], [-0.3, 0.31, -0.2], 0.0065, { color: YELLOW }, 5).rod([-0.3, 0.31, -0.2], [-0.3, 0.16, -0.2], 0.002, { color: DARK }, 3);
  },
  landmark: (b) => {
    b.prism(8, 0.09, 0.08, 0.02, { color: "#f4e8c8" }).prism(8, 0.065, 0.055, 0.02, { at: [0, 0.02, 0], color: "#fff6dc" }).prism(4, 0.045, 0.016, 0.44, { at: [0, 0.04, 0], color: "#ffe9b8", glow: 0.15 }, 0.8);
    b.gem(0.045, { at: [0, 0.57, 0], scale: [1, 1.5, 1], color: "#ffd34d", glow: 1.8 }).turn(0, 0, 0, 0.8, () => b.hoop(0.085, 0.006, { at: [0, 0.57, 0], rot: [0.4, 0, 0], color: "#fff0b0", glow: 1.4 }));
  },
  // rail: twin beams on a deck, unit length along +z from the origin
  rail: (b) => { b.box(0.06, 0.016, 1, { at: [0, 0.112, 0.5], color: "#c3cbd9" }); for (const x of [-0.02, 0.02]) b.box(0.007, 0.014, 1, { at: [x, 0.127, 0.5], color: "#7fe9ff", glow: 0.75 }); b.detail(() => { for (let k = 0; k < 14; k++) b.box(0.074, 0.007, 0.018, { at: [0, 0.105, (k + 0.5) / 14], color: "#6b7383" }); }); },
  pylon: (b) => b.prism(6, 0.045, 0.03, 0.03, { color: "#7c8494" }).prism(6, 0.026, 0.02, 0.08, { at: [0, 0.028, 0], color: "#b3bac8" }).block(0.085, 0.014, 0.085, { at: [0, 0.1, 0], color: "#dfe6f2" }, 0.004),
};

const built = new Map<string, THREE.BufferGeometry>();
/** Model for a prop id, or null. The plain version is for zoomed-out views. */
export function propModel(id: string, fine = true): THREE.BufferGeometry | null {
  const make = PROPS[id];
  if (!make) return null;
  const key = `${id}|${fine}`;
  let g = built.get(key);
  if (!g) { const b = new Builder(fine); make(b); g = b.build(); built.set(key, g); }
  return g;
}
export const PROP_IDS = Object.keys(PROPS);
export const TILE_IMPROVEMENTS = PROP_IDS.filter((k) => k.startsWith("imp_"));
