import type * as THREE from "three";
import type { Design } from "../../src/engine/state";
import { YIELD_COLORS } from "../mapShared";
import { BLINK, Builder, COOL, ngon, type P2, type V3, WARM } from "./builder";

const PI = Math.PI;
const HULL = "#ece6d8", STEEL = "#8d93a1", GUN = "#3c404c", DARK = "#262932", GLASS = "#7fe9ff", AMBER = "#ffb347", HAZARD = "#ffc21f";

type Shape = "rifle" | "cannon" | "twin" | "rack" | "coil" | "lance" | "prongs" | "emitter";
/** Each payload has its own weapon shape and its own light. */
const WEAPON: Record<string, { color: string; shape: Shape; len: number }> = {
  pay_sidearm: { color: "#ffd9a0", shape: "rifle", len: 0.17 },
  pay_pulse_rifle: { color: "#ff5b5b", shape: "rifle", len: 0.25 },
  pay_kinetic_driver: { color: "#ffb347", shape: "cannon", len: 0.28 },
  pay_arc_cannon: { color: "#6db8ff", shape: "prongs", len: 0.24 },
  pay_guided_rack: { color: "#ff8a3d", shape: "rack", len: 0.16 },
  pay_coil_cannon: { color: "#ffe14d", shape: "coil", len: 0.32 },
  pay_lance: { color: "#ff4fa3", shape: "lance", len: 0.36 },
  pay_ion_bolt: { color: "#4dffd2", shape: "twin", len: 0.28 },
  pay_shard_launcher: { color: "#b48cff", shape: "rack", len: 0.2 },
  pay_phase_lance: { color: "#8c6bff", shape: "prongs", len: 0.34 },
  pay_grav_driver: { color: "#5dff9b", shape: "coil", len: 0.36 },
  pay_null_lance: { color: "#ff3d6e", shape: "lance", len: 0.4 },
  pay_harmonic_emitter: { color: "#ff9df0", shape: "emitter", len: 0.2 },
  pay_signal_pulse: { color: "#9dfff5", shape: "emitter", len: 0.2 },
};
const SHIELD_ORDER = ["sh_none", "sh_plate", "sh_composite", "sh_weave", "sh_field_wall", "sh_phase_sheath", "sh_dense_plate", "sh_inverse_plate", "sh_stasis_shell", "sh_harmonic_shell", "sh_signal_shield"];

/** Which designs look the same: the silhouette is the frame, the payload and the shielding. */
export const unitKey = (d: Design) => `${d.frame}|${d.payload}|${d.shielding}`;

/** A weapon with its breech at the origin, pointing along +z. */
function weapon(b: Builder, payload: string, k = 1) {
  const w = WEAPON[payload] ?? WEAPON.pay_sidearm!, L = w.len, c = w.color;
  b.group([0, 0, 0], 0, () => {
    const barrel = (x: number, y: number, r: number, l: number) => { b.rod([x, y, 0], [x, y, l], r, { color: GUN }, 10).rod([x, y, l * 0.86], [x, y, l + 0.004], r * 1.35, { color: STEEL }, 10).ball(r * 0.95, { at: [x, y, l + 0.006], color: c, glow: 2.4 }, 8); };
    switch (w.shape) {
      case "rifle":
        b.block(0.042, 0.05, 0.11, { at: [0, -0.026, 0], color: HULL }).box(0.012, 0.05, 0.03, { at: [0, -0.045, 0.02], color: GUN }).box(0.046, 0.01, 0.07, { at: [0, 0.012, 0], color: c, glow: 0.8 }); barrel(0, 0, 0.0115, L); b.box(0.012, 0.018, 0.045, { at: [0, 0.036, 0.01], color: GUN }); break;
      case "cannon":
        b.block(0.075, 0.075, 0.12, { at: [0, -0.038, -0.01], color: HULL }); barrel(0, 0, 0.022, L); b.rod([0, 0, L * 0.3], [0, 0, L * 0.6], 0.029, { color: STEEL }, 10); break;
      case "twin":
        b.block(0.105, 0.06, 0.12, { at: [0, -0.03, -0.01], color: HULL }); barrel(-0.028, 0, 0.0135, L); barrel(0.028, 0, 0.0135, L); b.box(0.075, 0.012, 0.02, { at: [0, 0, L * 0.55], color: STEEL }); break;
      case "rack": {
        b.block(0.13, 0.09, L, { at: [0, -0.045, L * 0.3], color: HULL }).box(0.134, 0.012, L * 0.6, { at: [0, 0.03, L * 0.25], color: STEEL });
        for (const x of [-0.04, 0, 0.04]) for (const y of [-0.02, 0.02]) b.rod([x, y, L * 0.7], [x, y, L * 0.82], 0.0145, { color: DARK }, 8).ball(0.0105, { at: [x, y, L * 0.82], color: c, glow: 1.6 }, 8);
        break;
      }
      case "coil":
        b.block(0.085, 0.08, 0.13, { at: [0, -0.04, -0.02], color: HULL }); barrel(0, 0, 0.0145, L);
        for (let i = 0; i < 5; i++) b.hoop(0.031, 0.0065, { at: [0, 0, 0.07 + (i * (L - 0.09)) / 5], rot: [PI / 2, 0, 0], color: i % 2 ? STEEL : c, glow: i % 2 ? 0 : 1.1 }, PI * 2, 14); break;
      case "lance":
        b.block(0.07, 0.075, 0.15, { at: [0, -0.038, -0.03], color: HULL }).group([0, 0, 0.04], [PI / 2, 0, 0], () => b.prism(4, 0.026, 0.006, L - 0.04, { color: GUN }));
        b.rod([0, 0.018, 0.05], [0, 0.006, L], 0.0055, { color: c, glow: 2 }, 5).ball(0.016, { at: [0, 0, L], color: c, glow: 2.6 }, 10); break;
      case "prongs":
        b.block(0.09, 0.07, 0.12, { at: [0, -0.035, -0.01], color: HULL });
        for (const x of [-1, 1]) b.rod([x * 0.036, 0, 0.04], [x * 0.03, 0, L], 0.0095, { color: GUN }, 6).box(0.02, 0.02, 0.05, { at: [x * 0.036, 0, L * 0.6], color: STEEL });
        b.ball(0.019, { at: [0, 0, L * 0.92], color: c, glow: 2.6 }, 10).rod([0, 0, 0.05], [0, 0, L * 0.9], 0.0045, { color: c, glow: 1.6 }, 4); break;
      case "emitter":
        b.block(0.07, 0.07, 0.1, { at: [0, -0.035, -0.01], color: HULL }).group([0, 0, L * 0.45], [PI / 2, 0, 0], () => b.lathe([[0.012, 0], [0.03, 0.02], [0.07, 0.055], [0.066, 0.058], [0.02, 0.026], [0, 0.026]], { color: STEEL }, 18, true).ball(0.02, { at: [0, 0.05, 0], color: c, glow: 2.4 }, 10)); break;
    }
  }, k);
}

/** A swept outline mirrored left to right, for wings and hulls. */
const mirrored = (half: P2[]): P2[] => [...half, ...half.map(([x, z]): P2 => [-x, z]).reverse()];

function tracks(b: Builder, x: number) {
  // track belt: a long rounded loop on its side, with grips
  const H = 0.055, L = 0.17, loop: P2[] = [];
  for (let k = 0; k <= 6; k++) { const a = -PI / 2 + (k / 6) * PI; loop.push([Math.sin(a) * H, L + Math.cos(a) * H]); }
  for (let k = 0; k <= 6; k++) { const a = PI / 2 + (k / 6) * PI; loop.push([Math.sin(a) * H, -L + Math.cos(a) * H]); }
  b.group([x - 0.045, 0.115, 0], [0, 0, -PI / 2], () => b.slab(loop.map(([y, z]): P2 => [-y, z]), 0.09, { color: DARK, shade: 0.05 }, 0.01));
  const s = Math.sign(x);
  for (const z of [-0.17, -0.085, 0, 0.085, 0.17]) b.rod([x + s * 0.044, 0.112, z], [x + s * 0.054, 0.112, z], z % 0.17 ? 0.032 : 0.04, { color: STEEL }, 12).rod([x + s * 0.053, 0.112, z], [x + s * 0.058, 0.112, z], 0.013, { color: HULL }, 8);
  b.detail(() => { for (let k = 0; k < 11; k++) for (const y of [0.062, 0.171]) b.box(0.096, 0.01, 0.016, { at: [x, y, -0.19 + k * 0.038], color: "#474b57" }); });
}

/** A unit as a painted miniature on a base in its faction's color. Faces +z. */
export function unitModel(d: Design, color: string, fine = true): THREE.BufferGeometry {
  const b = new Builder(fine);
  // base: dark rim, lit ring, scenic top
  b.lathe([[0.3, -0.155], [0.325, 0], [0.325, 0.03], [0.3, 0.05], [0, 0.05]], { color: "#1b1d25", shade: 0 }, 34);
  b.hoop(0.316, 0.017, { at: [0, 0.045, 0], color, glow: 0.95 }, PI * 2, 44).cyl(0.292, 0.288, 0.012, { at: [0, 0.045, 0], color: "#8a7355", shade: 0 }, 30);
  const G = 0.057;
  b.detail(() => {
    for (const [x, z, s, k] of [[-0.2, 0.15, 0.03, 0], [-0.235, 0.105, 0.019, 1], [0.21, -0.16, 0.034, 2], [0.12, -0.24, 0.02, 1], [0.24, 0.09, 0.017, 0]] as const) b.stone(s, k, { at: [x, G, z], color: "#9b8f86" });
    for (const [x, z] of [[-0.16, 0.2], [0.25, -0.1], [0.19, 0.17], [-0.24, -0.06], [-0.08, -0.25]] as const) for (let k = 0; k < 4; k++) b.cyl(0.006, 0, 0.034, { at: [x + Math.cos(k * 1.7) * 0.012, G - 0.002, z + Math.sin(k * 1.7) * 0.012], rot: [Math.sin(k * 1.7) * 0.35, 0, -Math.cos(k * 1.7) * 0.35], color: "#8fb04c" }, 4);
  });

  const armor = Math.max(0, SHIELD_ORDER.indexOf(d.shielding)), plate = armor >= 4 ? "#c3cde0" : STEEL;
  const armed = d.payload in WEAPON;
  let deck = 0.3; // height cargo sits at
  let seat = -0.02; // and how far forward
  switch (d.frame) {
    case "frame_crawler": {
      tracks(b, -0.165); tracks(b, 0.165);
      // sloped hull, seen from the side and pushed across
      const side: P2[] = [[0.1, 0.235], [0.155, 0.19], [0.205, 0.08], [0.205, -0.2], [0.17, -0.225], [0.09, -0.225], [0.075, 0.2]];
      b.group([-0.12, 0, 0], [0, 0, -PI / 2], () => b.slab(side.map(([y, z]): P2 => [-y, z]), 0.24, { color, glow: 0.1, shade: 0 }, 0.008));
      for (const x of [-0.165, 0.165]) b.block(0.115, 0.016, 0.44, { at: [x, 0.177, 0], color }, 0.005).block(0.06, 0.012, 0.13, { at: [x, 0.193, -0.13], color: HULL }, 0.003);
      b.block(0.22, 0.012, 0.24, { at: [0, 0.203, -0.075], color: HULL }, 0.004);
      for (const x of [-0.075, 0.075]) b.ball(0.014, { at: [x, 0.135, 0.216], color: "#fff2c8", glow: 2 }, 8);
      b.detail(() => { for (const x of [-0.06, 0, 0.06]) b.box(0.036, 0.006, 0.07, { at: [x, 0.217, -0.17], color: DARK }); b.rod([0.1, 0.2, -0.2], [0.115, 0.42, -0.23], 0.0032, { color: "#dfe3ea" }, 4).gem(0.009, { at: [0.115, 0.42, -0.23], color: "#ff5b4d", glow: BLINK + 3 }); for (const x of [-0.07, 0.07]) b.rod([x, 0.13, -0.225], [x, 0.15, -0.25], 0.015, { color: GUN }, 8); });
      deck = 0.215; break;
    }
    case "frame_hover": {
      b.slab(ngon(16, 0.2).map(([x, z]): P2 => [x * 0.86, z * 1.18]), 0.05, { at: [0, 0.075, 0], color: DARK }, 0.012, 0.9).hoop(0.192, 0.012, { at: [0, 0.085, 0], scale: [0.86, 1, 1.18], color: "#5fd8ff", glow: 1.5 }, PI * 2, 32);
      b.slab(mirrored([[0, 0.26], [0.085, 0.225], [0.17, 0.05], [0.18, -0.18], [0.11, -0.23]]), 0.075, { at: [0, 0.122, 0], color, glow: 0.1 }, 0.02, 0.88);
      b.group([0, 0.19, 0.09], [0.12, 0, 0], () => b.ball(0.075, { scale: [0.85, 0.62, 1.15], color: "#1d3a55" }, 16).ball(0.05, { at: [0.0, 0.018, 0.03], scale: [0.7, 0.55, 0.9], color: GLASS, glow: 0.7 }, 12));
      for (const x of [-0.15, 0.15]) b.lathe([[0.03, 0], [0.044, 0.03], [0.044, 0.1], [0.03, 0.12], [0.02, 0.1], [0, 0.09]], { at: [x, 0.17, -0.12], rot: [-PI / 2, 0, 0], color: HULL }, 14).ball(0.022, { at: [x, 0.17, -0.235], color: "#5fd8ff", glow: 2 }, 8);
      b.block(0.16, 0.012, 0.13, { at: [0, 0.196, -0.09], color: HULL }, 0.004);
      deck = 0.208; seat = -0.09; break;
    }
    case "frame_skiff":
    case "frame_hull": {
      const big = d.frame === "frame_hull", L = big ? 1.22 : 1;
      const hull = mirrored([[0, 0.3 * L], [0.055, 0.21 * L], [0.1, 0.08 * L], [0.108, -0.14 * L], [0.085, -0.27 * L]]);
      b.cyl(0.29, 0.29, 0.006, { at: [0, 0.056, 0], color: "#2f9fb0", glow: 0.12 }, 30);
      b.slab(hull.map(([x, z]): P2 => [x * 0.8, z * 0.9]), 0.05, { at: [0, 0.055, 0], color: "#a63c2e" }, 0, 1.18).slab(hull, 0.065, { at: [0, 0.1, 0], color, glow: 0.08 }, 0.006, 1.06).slab(hull.map(([x, z]): P2 => [x * 0.94, z * 0.95]), 0.008, { at: [0, 0.163, 0], color: HULL }, 0.002);
      for (let k = 0; k < 2; k++) b.tube([[(k ? 1 : -1) * 0.02, 0.07, 0.29 * L], [(k ? 1 : -1) * 0.085, 0.064, 0.16 * L], [(k ? 1 : -1) * 0.135, 0.062, -0.05 * L]], 0.008, { color: "#f4fbff" }, false, 10);
      b.block(0.12, 0.05, 0.15 * L, { at: [0, 0.17, -0.1 * L], color: HULL, win: COOL }).block(0.105, 0.04, 0.075, { at: [0, 0.22, -0.075 * L], color, glow: 0.08 }).box(0.108, 0.014, 0.05, { at: [0, 0.243, -0.058 * L], color: GLASS, glow: 0.9 });
      b.rod([0, 0.26, -0.1 * L], [0, 0.4, -0.115 * L], 0.006, { color: STEEL }, 6).gem(0.01, { at: [0, 0.405, -0.115 * L], color: "#ff5b4d", glow: BLINK + 3 }).turn(0, 0, -0.112 * L, 2.4, () => b.box(0.1, 0.022, 0.008, { at: [0, 0.35, -0.112 * L], color: HULL }));
      b.cyl(0.026, 0.021, 0.075, { at: [0, 0.18, -0.2 * L], color: GUN }, 10).cyl(0.0225, 0.0225, 0.014, { at: [0, 0.236, -0.2 * L], color }, 10);
      deck = 0.172; seat = 0.09 * L; break;
    }
    case "frame_jet":
    case "frame_strike_drone": {
      const drone = d.frame === "frame_strike_drone";
      b.rod([0, G, -0.05], [0, 0.4, -0.02], 0.009, { color: "#b9c6da" }, 6);
      b.group([0, 0.42, 0], [-0.1, 0, 0.12], () => {
        b.lathe([[0, -0.3], [0.018, -0.25], [0.045, -0.13], [0.058, 0.02], [0.052, 0.16], [0.036, 0.225], [0.03, 0.225], [0, 0.2]], { rot: [-PI / 2, 0, 0], scale: [1, 1, 0.82], color: HULL, shade: 0 }, 18, true);
        b.slab(mirrored(drone ? [[0.02, 0.12], [0.3, -0.12], [0.3, -0.17], [0.03, -0.12]] : [[0.03, 0.13], [0.09, 0.05], [0.3, -0.14], [0.3, -0.18], [0.05, -0.17]]), 0.014, { at: [0, -0.012, 0], color, glow: 0.12 }, 0.005, 1);
        b.slab(mirrored([[0.02, -0.15], [0.12, -0.23], [0.12, -0.255], [0.02, -0.23]]), 0.01, { at: [0, 0.0, 0], color: HULL }, 0.003);
        for (const x of [-0.045, 0.045]) b.group([x, 0.02, -0.17], [0, 0, -PI / 2 - Math.sign(x) * 0.32], () => b.slab([[0, 0.055], [-0.09, -0.03], [-0.09, -0.06], [0, -0.05]], 0.008, { color, glow: 0.1 }, 0.003));
        if (drone) b.ball(0.022, { at: [0, 0.03, 0.2], color: "#ff4a3d", glow: 2 }, 10); else b.ball(0.036, { at: [0, 0.034, 0.1], scale: [0.72, 0.62, 1.9], color: "#22486b" }, 14).ball(0.026, { at: [0, 0.045, 0.12], scale: [0.6, 0.5, 1.6], color: GLASS, glow: 0.9 }, 10);
        for (const x of [-0.055, 0.055]) b.lathe([[0.024, 0], [0.03, 0.04], [0.027, 0.17], [0.018, 0.175], [0, 0.16]], { at: [x, -0.022, -0.05], rot: [-PI / 2, 0, 0], color: GUN }, 12).ball(0.02, { at: [x, -0.022, -0.225], scale: [1, 1, 1.7], color: "#ff9a3d", glow: 2.6 }, 8);
        if (armed) for (const x of [-0.17, 0.17]) b.group([x, -0.03, 0.0], 0, () => weapon(b, d.payload, 0.5));
        else cargo(b, d.payload, color, -0.075, 0);
        b.detail(() => { for (const x of [-0.29, 0.29]) b.gem(0.008, { at: [x, 0, -0.15], color: x < 0 ? "#ff5b4d" : "#5dff9b", glow: BLINK + 3 }); b.box(0.42, 0.003, 0.014, { at: [0, 0.0035, -0.13], color: HULL }); });
      });
      break;
    }
    case "frame_rotor": {
      b.rod([0, G, 0], [0, 0.34, 0], 0.009, { color: "#b9c6da" }, 6);
      b.group([0, 0.38, 0.02], [0.08, 0, 0], () => {
        b.ball(0.1, { scale: [0.82, 0.86, 1.35], color, glow: 0.1 }, 20).ball(0.075, { at: [0, 0.018, 0.075], scale: [0.84, 0.8, 0.95], color: "#22486b" }, 16).ball(0.05, { at: [0, 0.04, 0.1], scale: [0.8, 0.7, 0.8], color: GLASS, glow: 0.8 }, 12);
        b.rod([0, 0.02, -0.1], [0, 0.045, -0.34], 0.017, { color: HULL }, 8).group([0, 0.045, -0.33], [0, 0, -PI / 2], () => b.slab([[0.01, 0.03], [-0.09, -0.03], [-0.09, -0.055], [0.03, -0.03]], 0.01, { at: [0, -0.005, 0], color, glow: 0.1 }, 0.003));
        b.box(0.2, 0.01, 0.05, { at: [0, -0.01, -0.02], color: HULL });
        for (const x of [-0.07, 0.07]) b.rod([x, -0.12, -0.1], [x, -0.12, 0.13], 0.007, { color: STEEL }, 6).rod([x, -0.12, 0.05], [x * 0.7, -0.06, 0.04], 0.005, { color: STEEL }, 5).rod([x, -0.12, -0.05], [x * 0.7, -0.06, -0.04], 0.005, { color: STEEL }, 5);
        b.block(0.07, 0.045, 0.13, { at: [0, 0.07, -0.03], color: HULL }).cyl(0.013, 0.01, 0.05, { at: [0, 0.11, -0.01], color: GUN }, 8);
        b.turn(0, 0, -0.01, 9, () => { for (let k = 0; k < 4; k++) b.group([0, 0.155, -0.01], (k / 4) * PI * 2, () => b.box(0.27, 0.005, 0.03, { at: [0.15, 0, 0], color: k % 2 ? HULL : "#d8d2c4" }).box(0.03, 0.006, 0.031, { at: [0.275, 0, 0], color, glow: 0.8 })); b.ball(0.02, { at: [0, 0.155, -0.01], color: GUN }, 8); });
        b.turn(0.014, 0.05, -0.34, 12, () => b.box(0.01, 0.1, 0.012, { at: [0.014, 0.05, -0.34], color: HULL }), true);
        if (armed) for (const x of [-0.105, 0.105]) b.group([x, -0.03, 0.0], 0, () => weapon(b, d.payload, 0.52)); else cargo(b, d.payload, color, -0.14, 0);
      });
      break;
    }
    case "frame_grav":
      b.rod([0, G, 0], [0, 0.3, 0], 0.009, { color: "#b9c6da" }, 6).cyl(0.02, 0.1, 0.2, { at: [0, 0.1, 0], color: "#5dffb0", glow: 0.22 }, 16);
      b.lathe([[0.06, 0], [0.16, 0.022], [0.25, 0.052], [0.262, 0.066], [0.24, 0.08], [0.14, 0.108], [0.1, 0.112], [0, 0.112]], { at: [0, 0.31, 0], color, glow: 0.08, shade: 0.2 }, 32, true);
      b.hoop(0.258, 0.01, { at: [0, 0.376, 0], color: "#5dffb0", glow: 1.7 }, PI * 2, 40);
      b.turn(0, 0, 0, 0.9, () => { for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; b.block(0.05, 0.018, 0.03, { at: [Math.cos(a) * 0.185, 0.392, Math.sin(a) * 0.185], rot: [0, -a, 0], color: HULL }, 0.004); } });
      b.dome(0.075, { at: [0, 0.418, -0.02], color: "#22486b" }, 18).dome(0.05, { at: [0, 0.44, 0.0], color: GLASS, glow: 0.8 }, 14).hoop(0.08, 0.008, { at: [0, 0.42, -0.02], color: HULL });
      deck = 0.41; seat = 0.03; break;
    default: walker(b, d, color, armor, plate); break;
  }

  const legs = !/crawler|hover|skiff|hull|jet|drone|rotor|grav/.test(d.frame);
  if (!legs && armor > 0 && d.payload !== "pay_settler_module") {
    if (d.frame === "frame_crawler") for (const x of [-0.225, 0.225]) b.block(0.018, 0.075 + armor * 0.002, 0.36, { at: [x, 0.1, 0], color: plate }, 0.005).detail(() => { for (const z of [-0.09, 0, 0.09]) b.box(0.02, 0.07, 0.004, { at: [x, 0.14, z], color: GUN }); });
    if (d.frame === "frame_hover") for (const x of [-0.17, 0.17]) b.block(0.02, 0.055, 0.2, { at: [x, 0.13, 0.03], rot: [0, 0, Math.sign(x) * 0.2], color: plate }, 0.005);
  }
  // energy shields hang a lit arc of cells in front
  if (armor >= 4) b.group([0, 0.13, 0], 0, () => { for (let r = 0; r < 2; r++) for (let k = -2; k <= 2; k++) { const a = k * 0.27 + (r % 2) * 0.135; b.group([Math.sin(a) * 0.31, r * 0.075 + 0.02, Math.cos(a) * 0.31], [PI / 2, 0, -a], () => b.hoop(0.034, 0.0036, { color: "#8fd8ff", glow: 1.5 }, PI * 2, 6)); } });

  if (!legs && !/jet|drone|rotor/.test(d.frame)) {
    if (armed) {
      const k = d.frame === "frame_crawler" ? 1.05 : 0.85;
      // turret
      b.group([0, deck, seat], 0, () => {
        b.cyl(0.085, 0.085, 0.014, { color: GUN }, 20).slab(mirrored([[0, 0.095], [0.06, 0.08], [0.088, 0], [0.075, -0.08], [0.04, -0.11]]), 0.07, { at: [0, 0.012, 0], color, glow: 0.1 }, 0.012, 0.86).cyl(0.026, 0.024, 0.016, { at: [0.03, 0.08, -0.04], color: HULL }, 12);
        b.group([0, 0.05, 0.06], [-0.06, 0, 0], () => weapon(b, d.payload, k));
        b.detail(() => b.rod([-0.05, 0.08, -0.07], [-0.055, 0.2, -0.085], 0.0026, { color: "#dfe3ea" }, 4));
      }, d.frame === "frame_grav" ? 0.8 : 1);
    } else cargo(b, d.payload, color, deck, seat);
  }
  return b.build();
}

/** A two-legged machine, built up joint by joint. */
function walker(b: Builder, d: Design, color: string, armor: number, plate: string) {
  const G = 0.055, armed = d.payload in WEAPON;
  for (const s of [-1, 1]) {
    // a stride: left foot forward
    const f = s < 0 ? 0.07 : -0.05, hip: V3 = [s * 0.07, 0.265, 0], knee: V3 = [s * 0.092, 0.17, f + 0.045], heel: V3 = [s * 0.094, 0.082, f];
    b.rod(hip, knee, 0.026, { color: STEEL }, 8).ball(0.026, { at: knee, color: GUN }, 10).rod(knee, heel, 0.02, { color: GUN }, 8);
    b.group([knee[0], knee[1], knee[2]], [0.42, 0, 0], () => b.block(0.056, 0.082, 0.026, { at: [0, -0.07, 0.014], color }, 0.007).block(0.044, 0.034, 0.022, { at: [0, -0.008, 0.02], color: HULL }, 0.006));
    b.block(0.07, 0.026, 0.085, { at: [heel[0], G, f + 0.01], color: HULL }, 0.007).block(0.062, 0.02, 0.05, { at: [heel[0], G, f + 0.065], color }, 0.007).block(0.044, 0.018, 0.034, { at: [heel[0], G, f - 0.045], color: GUN }, 0.004);
    b.ball(0.034, { at: hip, color: GUN }, 10);
  }
  b.block(0.12, 0.05, 0.1, { at: [0, 0.25, 0], color: STEEL }).block(0.085, 0.026, 0.115, { at: [0, 0.245, 0], color: HULL }, 0.005);
  b.group([0, 0.295, 0], [0.04, 0.12, 0], () => {
    // torso: waist, chest, collar
    b.cyl(0.045, 0.05, 0.03, { color: GUN }, 12);
    b.slab(mirrored([[0, 0.092], [0.066, 0.078], [0.112, 0.02], [0.106, -0.06], [0.06, -0.078]]), 0.125, { at: [0, 0.022, 0], color, glow: 0.1 }, 0.018, 1.02);
    b.block(0.1, 0.055, 0.024, { at: [0, 0.052, 0.078], color: HULL }, 0.008).gem(0.016, { at: [0, 0.082, 0.104], scale: [1, 1, 0.5], color: AMBER, glow: 2 });
    b.detail(() => { for (const x of [-0.062, 0.062]) for (const y of [0, 1, 2]) b.box(0.024, 0.005, 0.012, { at: [x, 0.048 + y * 0.013, 0.074], color: DARK }); });
    // head
    b.block(0.074, 0.05, 0.08, { at: [0, 0.148, 0.014], color: HULL }, 0.014, 0.88).box(0.064, 0.017, 0.012, { at: [0, 0.174, 0.054], color: GLASS, glow: 2 }).block(0.028, 0.018, 0.09, { at: [0, 0.192, 0.008], color, glow: 0.12 }, 0.005);
    b.detail(() => b.rod([0.036, 0.17, -0.01], [0.044, 0.27, -0.03], 0.0028, { color: "#dfe3ea" }, 4).gem(0.007, { at: [0.044, 0.272, -0.03], color, glow: BLINK + 3 }));
    // power pack
    b.block(0.13, 0.1, 0.05, { at: [0, 0.04, -0.1], color: STEEL }, 0.01);
    for (const x of [-0.04, 0.04]) b.lathe([[0.018, 0], [0.024, 0.012], [0.02, 0.07], [0, 0.075]], { at: [x, 0.03, -0.128], color: GUN }, 10).ball(0.015, { at: [x, 0.028, -0.128], color: "#6fd8ff", glow: 1.8 }, 8);
    const pack = !armed && d.payload !== "pay_shapers_kit";
    for (const s of [-1, 1]) {
      const heavy = armor > 0 ? 1.1 + armor * 0.03 : 1;
      b.ball(0.034, { at: [s * 0.122, 0.112, 0], color: GUN }, 10);
      b.group([s * 0.142, 0.095, 0], [0, 0, -s * 0.22], () => b.block(0.066 * heavy, 0.062 * heavy, 0.108 * heavy, { color: s < 0 && armor > 0 ? plate : color, glow: s < 0 && armor > 0 ? 0 : 0.1 }, 0.016).box(0.068 * heavy, 0.012, 0.11 * heavy, { at: [0, 0.02, 0], color: HULL }));
      const elbow: V3 = [s * 0.158, 0.035, 0.015], wrist: V3 = [s * 0.15, 0.01, 0.1];
      b.rod([s * 0.14, 0.1, 0], elbow, 0.018, { color: STEEL }, 8).ball(0.021, { at: elbow, color: GUN }, 8).rod(elbow, wrist, 0.023, { color: HULL }, 8).ball(0.02, { at: wrist, color: GUN }, 8);
      if (s > 0 && armed) b.group([0.15, 0.012, 0.1], [0, -0.12, 0], () => weapon(b, d.payload, 0.92));
    }
    // shields are carried on the left arm
    if (armor > 0 && armed) b.group([-0.172, 0.045, 0.1], [PI / 2, 0, 0.35], () => b.slab(mirrored([[0, 0.12], [0.05, 0.09], [0.058, -0.03], [0, -0.13]]), 0.016, { color: plate }, 0.005).slab(mirrored([[0, 0.07], [0.026, 0.05], [0.03, -0.02], [0, -0.07]]), 0.006, { at: [0, 0.015, 0], color, glow: 0.3 }, 0.002));
    if (pack) cargo(b, d.payload, color, 0.05, -0.17);
    if (d.payload === "pay_shapers_kit") b.group([0.15, 0.01, 0.12], 0, () => b.cyl(0.03, 0.03, 0.05, { rot: [PI / 2, 0, 0], color: HAZARD }, 10).cyl(0.026, 0.002, 0.09, { at: [0, 0, 0.05], rot: [PI / 2, 0, 0], color: STEEL }, 8));
  });
}

/** What unarmed units haul, sitting at height `y`. */
function cargo(b: Builder, payload: string, color: string, y: number, z: number) {
  switch (payload) {
    case "pay_settler_module": // a folded habitat, solar wings and a flag ready to plant
      b.group([0, y, z - 0.01], 0, () => {
        b.cyl(0.115, 0.115, 0.05, { color: "#fff4dc", win: WARM }, 20).dome(0.112, { at: [0, 0.05, 0], scale: [1, 0.9, 1], color: "#fffaf0", glow: 0.06 }, 22).hoop(0.117, 0.008, { at: [0, 0.052, 0], color, glow: 0.5 });
        for (let k = 0; k < 3; k++) b.group([0, 0.05, 0], (k * PI) / 3 + 0.3, () => b.hoop(0.113, 0.0045, { rot: [-PI / 2, 0, 0], scale: [1, 1, 0.9], color }, PI, 18));
        b.group([0, 0.02, 0.1], 0, () => b.block(0.05, 0.055, 0.03, { at: [0, -0.02, 0], color: HULL }).box(0.03, 0.036, 0.004, { at: [0, 0.004, 0.017], color: AMBER, glow: 1.6 }));
        b.cyl(0.02, 0.02, 0.014, { at: [0, 0.148, 0], color: "#9fe8ff", glow: 1.2 }, 10);
        b.rod([0.13, -0.05, -0.05], [0.13, 0.3, -0.05], 0.0055, { color: "#ffffff" }, 6).block(0.13, 0.078, 0.006, { at: [0.197, 0.215, -0.05], color, glow: 0.55 }, 0.001).gem(0.011, { at: [0.13, 0.305, -0.05], color: "#ffe08a", glow: 1.6 });
      });
      break;
    case "pay_shapers_kit": // dozer blade in front, digging arm above
      b.group([0, 0.115, 0.265], 0, () => { b.group([-0.2, 0, 0], [0, 0, -PI / 2], () => b.slab([[0.055, 0.01], [0.02, -0.012], [-0.03, -0.012], [-0.055, 0.02], [-0.05, 0.03], [-0.03, 0], [0.02, 0], [0.05, 0.022]], 0.4, { color: HAZARD, glow: 0.08, shade: 0 }, 0.002)); for (const x of [-0.12, 0.12]) b.rod([x, 0, 0], [x, -0.005, -0.09], 0.011, { color: STEEL }, 6); });
      b.group([0.055, y, z - 0.05], 0, () => {
        b.cyl(0.05, 0.045, 0.03, { color: GUN }, 14).block(0.05, 0.05, 0.07, { at: [0, 0.028, 0], color: HAZARD, glow: 0.08 });
        const e: V3 = [0, 0.235, 0.08], w: V3 = [0, 0.16, 0.24];
        b.rod([0, 0.06, 0], e, 0.017, { color: HAZARD, glow: 0.08 }, 6).ball(0.022, { at: e, color: GUN }, 10).rod(e, w, 0.013, { color: HAZARD, glow: 0.08 }, 6).rod([0, 0.1, -0.025], [0, 0.2, 0.045], 0.007, { color: "#dfe3ea" }, 6);
        b.group(w, [0.5, 0, 0], () => b.lathe([[0.012, 0], [0.034, -0.02], [0.04, -0.05]], { color: STEEL }, 10).ball(0.02, { at: [0, -0.03, 0], color: "#5dff6a", glow: 2.4 }, 10));
      });
      b.block(0.1, 0.075, 0.09, { at: [-0.055, y, z + 0.06], color: HULL }, 0.01).box(0.082, 0.034, 0.094, { at: [-0.055, y + 0.047, z + 0.062], color: GLASS, glow: 0.7 }).cyl(0.012, 0.012, 0.014, { at: [-0.055, y + 0.074, z + 0.06], color: AMBER, glow: BLINK + 2.5 }, 8);
      break;
    case "pay_transport_bay":
      b.group([0, y, z], 0, () => { b.block(0.2, 0.11, 0.27, { color: "#d3d8e2" }, 0.02).box(0.204, 0.022, 0.24, { at: [0, 0.055, 0], color, glow: 0.2 }).box(0.1, 0.07, 0.006, { at: [0, 0.045, 0.136], color: DARK }).box(0.08, 0.05, 0.008, { at: [0, 0.045, 0.136], color: AMBER, glow: 1.1 }); for (const z1 of [-0.08, 0, 0.08]) for (const x of [-1, 1]) b.box(0.006, 0.03, 0.04, { at: [x * 0.101, 0.086, z1], color: GLASS, glow: 0.7 }); });
      break;
    case "pay_convoy_hold":
      b.group([0, y, z], 0, () => {
        b.block(0.23, 0.014, 0.3, { color: GUN }, 0.004);
        for (const [x, zz, c] of [[-0.058, 0.07, YIELD_COLORS.nutrients], [0.058, 0.07, YIELD_COLORS.materials], [-0.058, -0.07, YIELD_COLORS.power], [0.058, -0.07, HULL]] as const) { b.block(0.1, 0.09, 0.12, { at: [x, 0.013, zz], color: c, glow: 0.12 }, 0.006).detail(() => { for (const k of [-0.035, 0, 0.035]) b.box(0.102, 0.078, 0.006, { at: [x, 0.058, zz + k], color: DARK }); }); }
      });
      break;
    case "pay_intrusion_kit":
      b.group([0, y, z], 0, () => { b.prism(6, 0.085, 0.06, 0.12, { color: "#2a2338" }).prism(6, 0.05, 0.02, 0.07, { at: [0, 0.12, 0], color: "#3a3150" }).hoop(0.075, 0.005, { at: [0, 0.07, 0], color: "#ff3df0", glow: 2 }).ball(0.02, { at: [0, 0.2, 0], color: "#ff3df0", glow: 3 }, 10); b.turn(0, 0, 0, 1.6, () => { for (const k of [0, 1, 2]) { const a = (k / 3) * PI * 2; b.gem(0.014, { at: [Math.cos(a) * 0.11, 0.17, Math.sin(a) * 0.11], color: "#ff8df6", glow: 2 }); } }); });
      break;
    case "pay_orbital_strike":
    case "pay_lattice_warhead": {
      const c = payload === "pay_lattice_warhead" ? "#b45cff" : "#ff4a3d";
      b.group([0, y, z - 0.02], [-0.22, 0, 0], () => {
        b.lathe([[0.045, 0], [0.055, 0.03], [0.055, 0.25], [0.04, 0.32], [0, 0.4]], { color: HULL, shade: 0.15 }, 18, true).hoop(0.056, 0.007, { at: [0, 0.23, 0], color: c, glow: 1.4 }).ball(0.026, { at: [0, 0.375, 0], scale: [0.8, 1.5, 0.8], color: c, glow: 1.4 }, 10);
        for (let k = 0; k < 4; k++) b.group([0, 0, 0], (k / 4) * PI * 2, () => b.box(0.05, 0.07, 0.006, { at: [0.07, 0.035, 0], color }));
        b.rod([-0.07, 0, -0.06], [-0.07, 0.3, -0.06], 0.008, { color: GUN }, 5).rod([0.07, 0, -0.06], [0.07, 0.3, -0.06], 0.008, { color: GUN }, 5);
      });
      break;
    }
    default: b.block(0.14, 0.09, 0.14, { at: [0, y, z], color: HULL });
  }
}

/** Remnant units: broken glass that holds formation. Uses the glass material. */
export function remnantModel(name: string, fine = true): THREE.BufferGeometry {
  const b = new Builder(fine), big = /hive|warden|titan|spire/i.test(name), n = big ? 12 : 8;
  const seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), r = (k: number) => { const x = Math.sin(seed * 0.013 + k * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const shard = (h: number, w: number) => b.prism(5, w, w * 0.8, h * 0.45, { color: "#8ad8ff" }).prism(5, w * 0.8, 0.0005, h * 0.55, { at: [0, h * 0.45, 0], color: "#d9c2ff" }).prism(5, 0.0005, w, h * 0.3, { at: [0, -h * 0.3, 0], color: "#6fb6ff" });
  // a lit heart inside a cage of splinters
  b.gem(0.085, { at: [0, 0.34, 0], scale: [0.8, 1.6, 0.8], color: "#fff0ff", glow: 1.3 });
  b.turn(0, 0, 0, 0.8, () => { for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; b.group([Math.cos(a) * (0.17 + r(i) * 0.09), 0.26 + r(i + 40) * 0.16, Math.sin(a) * (0.17 + r(i) * 0.09)], [(r(i + 9) - 0.5) * 0.7 + Math.sin(a) * 0.45, a, (r(i + 19) - 0.5) * 0.7 - Math.cos(a) * 0.45], () => shard(0.13 + r(i + 60) * 0.13, 0.026 + r(i + 80) * 0.016)); } });
  b.turn(0, 0, 0, -1.3, () => { for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.gem(0.02, { at: [Math.cos(a) * 0.33, 0.33 + Math.sin(a * 2) * 0.07, Math.sin(a) * 0.33], scale: [0.6, 1.8, 0.6], color: "#b7f4ff" }); } });
  if (big) for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + 0.4; b.group([Math.cos(a) * 0.1, 0.45, Math.sin(a) * 0.1], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], () => shard(0.3, 0.03)); }
  // glass left on the ground beneath it
  for (let i = 0; i < 5; i++) { const a = r(i + 100) * 6.3, q = 0.12 + r(i + 110) * 0.16; b.group([Math.cos(a) * q, 0, Math.sin(a) * q], [Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5], () => shard(0.07 + r(i + 120) * 0.05, 0.016)); }
  return b.build();
}
