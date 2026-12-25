import type * as THREE from "three";
import type { Design } from "../../src/engine/state";
import { YIELD_COLORS } from "../mapShared";
import { BLINK, Builder, type P2, type Slice, type V3, WARM } from "./builder";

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
  const barrel = (x: number, y: number, r: number, l: number) => b.group([x, y, 0], [PI / 2, 0, 0], () => {
    // jacket, tube, then a slotted muzzle
    b.lathe([[r * 1.55, 0], [r * 1.55, l * 0.24], [r * 1.05, l * 0.29], [r, l * 0.8], [r * 1.5, l * 0.82], [r * 1.5, l * 0.87], [r * 1.15, l * 0.885], [r * 1.15, l * 0.9], [r * 1.5, l * 0.915], [r * 1.5, l * 0.97], [r * 1.2, l], [0, l]], { color: GUN, shade: 0 }, 12).ball(r * 0.85, { at: [0, l, 0], scale: [1, 0.5, 1], color: c, glow: 2.4 }, 8);
  });
  // receiver: a rounded casing with a colored spine
  const casing = (W: number, H: number, l: number, z = -0.05) => {
    const body = [{ z, w: W * 0.36, h: H * 0.32 }, { z: z + l * 0.16, w: W * 0.5, h: H * 0.5 }, { z: z + l * 0.7, w: W * 0.5, h: H * 0.47 }, { z: z + l, w: W * 0.34, h: H * 0.36 }].map((q) => ({ ...q, n: 4 }));
    b.loft(body, { color: HULL }, 14).loft(body, { color: STEEL }, 14, [0.3, 0.42], 0.0018).block(W * 0.24, 0.008, l * 0.5, { at: [0, H * 0.46, z + l * 0.45], color: c, glow: 0.8 }, 0.003);
  };
  b.group([0, 0, 0], 0, () => {
    switch (w.shape) {
      case "rifle":
        casing(0.044, 0.054, 0.13); barrel(0, 0, 0.0105, L);
        b.limb([0, -0.02, 0.01], [0, -0.07, 0.026], [[0, 0.008, 0.014], [1, 0.007, 0.011]], { color: GUN }, { n: 4 }).block(0.012, 0.014, 0.05, { at: [0, 0.03, 0.01], color: GUN }, 0.004).ball(0.006, { at: [0, 0.038, 0.035], color: c, glow: 1.6 }, 6); break;
      case "cannon":
        casing(0.08, 0.08, 0.14, -0.07); barrel(0, 0, 0.02, L); b.lathe([[0.021, 0], [0.031, 0.008], [0.031, L * 0.2], [0.021, L * 0.24]], { at: [0, 0, L * 0.34], rot: [PI / 2, 0, 0], color: STEEL }, 14); break;
      case "twin":
        casing(0.11, 0.064, 0.14, -0.07); barrel(-0.028, 0, 0.0125, L); barrel(0.028, 0, 0.0125, L); b.block(0.08, 0.014, 0.02, { at: [0, -0.007, L * 0.52], color: STEEL }, 0.004); break;
      case "rack": {
        b.block(0.136, 0.094, L, { at: [0, -0.047, L * 0.3], color: HULL }, 0.016).block(0.14, 0.014, L * 0.6, { at: [0, 0.022, L * 0.25], color: STEEL }, 0.004).block(0.05, 0.006, L * 0.5, { at: [0, 0.046, L * 0.3], color: c, glow: 0.7 }, 0.002);
        for (const x of [-0.04, 0, 0.04]) for (const y of [-0.02, 0.02]) b.group([x, y, L * 0.76], [PI / 2, 0, 0], () => b.lathe([[0.016, 0], [0.0175, 0.018], [0.0125, 0.02], [0.012, 0.006], [0, 0.006]], { color: DARK }, 12).lathe([[0.011, 0], [0.009, 0.012], [0, 0.026]], { color: c, glow: 1.5 }, 8, true));
        break;
      }
      case "coil":
        casing(0.09, 0.084, 0.15, -0.08); barrel(0, 0, 0.0135, L);
        for (let i = 0; i < 5; i++) b.hoop(0.031, 0.0068, { at: [0, 0, 0.085 + (i * (L - 0.12)) / 5], rot: [PI / 2, 0, 0], color: i % 2 ? STEEL : c, glow: i % 2 ? 0 : 1.1 }, PI * 2, 16);
        for (const x of [-1, 1]) b.rod([x * 0.031, 0, 0.05], [x * 0.031, 0, L * 0.78], 0.0045, { color: STEEL }, 6); break;
      case "lance":
        casing(0.074, 0.08, 0.17, -0.1);
        b.limb([0, 0, 0.04], [0, 0, L], [[0, 0.028, 0.026], [0.2, 0.02, 0.03], [0.7, 0.011, 0.018], [1, 0.004, 0.005]], { color: GUN }, { n: 2 }).rod([0, 0.028, 0.06], [0, 0.007, L], 0.005, { color: c, glow: 2 }, 6).ball(0.015, { at: [0, 0, L], color: c, glow: 2.6 }, 10).hoop(0.026, 0.005, { at: [0, 0, 0.1], rot: [PI / 2, 0, 0], color: c, glow: 1 }, PI * 2, 14); break;
      case "prongs":
        casing(0.094, 0.074, 0.14, -0.07);
        for (const x of [-1, 1]) b.limb([x * 0.036, 0, 0.03], [x * 0.026, 0, L], [[0, 0.013, 0.016], [0.35, 0.011, 0.021], [0.75, 0.009, 0.014], [1, 0.002, 0.004]], { color: GUN }, { n: 3 }).limb([x * 0.039, 0, L * 0.4], [x * 0.034, 0, L * 0.7], [[0, 0.01, 0.014], [0.5, 0.013, 0.02], [1, 0.01, 0.012]], { color: STEEL }, { n: 4 });
        b.ball(0.018, { at: [0, 0, L * 0.92], color: c, glow: 2.6 }, 10).rod([0, 0, 0.05], [0, 0, L * 0.9], 0.0045, { color: c, glow: 1.6 }, 5); break;
      case "emitter":
        casing(0.074, 0.074, 0.12, -0.06);
        b.group([0, 0, L * 0.45], [PI / 2, 0, 0], () => { b.lathe([[0.012, 0], [0.024, 0.01], [0.034, 0.022], [0.07, 0.055], [0.066, 0.058], [0.03, 0.028], [0, 0.024]], { color: STEEL }, 22, true).ball(0.018, { at: [0, 0.052, 0], color: c, glow: 2.4 }, 10); for (let i = 0; i < 3; i++) { const q = (i / 3) * PI * 2; b.rod([Math.cos(q) * 0.05, 0.044, Math.sin(q) * 0.05], [0, 0.052, 0], 0.003, { color: HULL }, 5); } }); break;
    }
  }, k);
}

/** Painted chevrons lying on a surface: the marking every faction puts on its machines. */
function chevrons(b: Builder, at: V3, rot: V3, size: number, n = 2, color = HULL) {
  b.detail(() => b.group(at, rot, () => { for (let k = 0; k < n; k++) b.slab([[0, size * 0.5 - k * size * 0.42], [size * 0.5, -k * size * 0.42], [size * 0.5, -size * 0.2 - k * size * 0.42], [0, size * 0.3 - k * size * 0.42], [-size * 0.5, -size * 0.2 - k * size * 0.42], [-size * 0.5, -k * size * 0.42]], 0.002, { color, shade: 0 }, 0); }));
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
  for (const z of [-0.17, -0.085, 0, 0.085, 0.17]) { const r = z % 0.17 ? 0.034 : 0.042; b.lathe([[r, 0], [r, 0.01], [r * 0.78, 0.013], [r * 0.7, 0.006], [r * 0.4, 0.008], [r * 0.36, 0.016], [0, 0.018]], { at: [x + s * 0.042, 0.112, z], rot: [0, 0, -s * PI / 2], color: STEEL }, 16); }
  b.detail(() => { for (let k = 0; k < 11; k++) for (const y of [0.062, 0.171]) b.block(0.098, 0.011, 0.024, { at: [x, y - 0.0055, -0.19 + k * 0.038], color: "#474b57" }, 0.004); });
}

/** A unit as a painted miniature on a base in its faction's color. Faces +z. */
export function unitModel(d: Design, color: string, fine = true): THREE.BufferGeometry {
  const b = new Builder(fine);
  b.plates = 1;
  // base: dark rim, lit ring, scenic top
  b.lathe([[0.3, -0.155], [0.322, -0.01], [0.328, 0], [0.328, 0.028], [0.322, 0.038], [0.3, 0.05], [0, 0.05]], { color: "#1b1d25", shade: 0 }, 34);
  b.hoop(0.316, 0.017, { at: [0, 0.045, 0], color, glow: 0.95 }, PI * 2, 44).cyl(0.292, 0.288, 0.012, { at: [0, 0.045, 0], color: "#8a7355", shade: 0, surface: "matte" }, 30);
  const G = 0.057, sea = /skiff|hull/.test(d.frame);
  if (!sea) b.detail(() => {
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
      const hull: Slice[] = [{ z: -0.235, w: 0.095, h: 0.036, y: 0.15 }, { z: -0.215, w: 0.118, h: 0.058, y: 0.146 }, { z: -0.05, w: 0.12, h: 0.064, y: 0.144 }, { z: 0.09, w: 0.12, h: 0.06, y: 0.14 }, { z: 0.19, w: 0.116, h: 0.036, y: 0.122 }, { z: 0.245, w: 0.1, h: 0.014, y: 0.104 }].map((q) => ({ ...q, n: 5 }));
      b.loft(hull, { color, glow: 0.06 }, 24).loft(hull, { color: HULL }, 24, [0.74, 0.82], 0.0015);
      // mudguards that curl down over each end of the tracks
      for (const x of [-0.166, 0.166]) {
        const guard: Slice[] = [{ z: -0.24, w: 0.05, h: 0.005, y: 0.138 }, { z: -0.205, w: 0.06, h: 0.011, y: 0.174 }, { z: -0.1, w: 0.062, h: 0.013, y: 0.186 }, { z: 0.1, w: 0.062, h: 0.013, y: 0.186 }, { z: 0.205, w: 0.06, h: 0.011, y: 0.172 }, { z: 0.243, w: 0.05, h: 0.005, y: 0.132 }].map((q) => ({ ...q, n: 5 }));
        b.group([x, 0, 0], 0, () => { b.loft(guard, { color, glow: 0.06 }, 14).loft(guard, { color: HULL }, 14, [0.66, 0.73], 0.0012); });
        b.block(0.062, 0.026, 0.11, { at: [x, 0.196, -0.12], color: HULL }, 0.008).detail(() => { for (const z of [-0.15, -0.09]) b.block(0.066, 0.028, 0.008, { at: [x, 0.196, z], color: GUN }, 0.002); });
        b.group([x * 0.52, 0.146, 0.196], [-0.2, 0, 0], () => b.lathe([[0.012, -0.01], [0.021, 0.012], [0.017, 0.016], [0, 0.012]], { rot: [PI / 2, 0, 0], color: GUN }, 14).ball(0.0145, { at: [0, 0, 0.012], scale: [1, 1, 0.5], color: "#fff2c8", glow: 2 }, 10));
      }
      chevrons(b, [0.166, 0.199, 0.04], [0, 0, 0], 0.05); chevrons(b, [-0.166, 0.199, 0.04], [0, 0, 0], 0.05);
      b.detail(() => {
        // engine deck: louvers, exhausts, a rolled tarp, a tow line
        for (const x of [-0.05, 0.05]) { b.block(0.076, 0.012, 0.09, { at: [x, 0.202, -0.165], color: GUN }, 0.004); for (let k = 0; k < 5; k++) b.box(0.062, 0.005, 0.007, { at: [x, 0.216, -0.197 + k * 0.016], rot: [0.5, 0, 0], color: STEEL }); }
        for (const x of [-0.08, 0.08]) b.tube([[x, 0.17, -0.21], [x, 0.19, -0.25], [x, 0.235, -0.255]], 0.012, { color: GUN }, false, 10).cyl(0.0135, 0.0135, 0.012, { at: [x, 0.23, -0.255], color: STEEL }, 10);
        b.rod([-0.06, 0.13, -0.25], [0.06, 0.13, -0.25], 0.019, { color: "#9a8560", surface: "matte" }, 10); for (const x of [-0.035, 0.035]) b.rod([x - 0.005, 0.13, -0.25], [x + 0.005, 0.13, -0.25], 0.0205, { color: DARK }, 10);
        b.tube([[-0.09, 0.118, 0.236], [-0.05, 0.1, 0.258], [0.05, 0.1, 0.258], [0.09, 0.118, 0.236]], 0.005, { color: STEEL }, false, 14);
        b.rod([0.1, 0.2, -0.2], [0.115, 0.42, -0.23], 0.0032, { color: "#dfe3ea" }, 4).gem(0.009, { at: [0.115, 0.42, -0.23], color: "#ff5b4d", glow: BLINK + 3 });
      });
      deck = 0.206; break;
    }
    case "frame_hover": {
      // an inflated skirt under a teardrop body
      b.hoop(0.155, 0.044, { at: [0, 0.092, 0], scale: [0.98, 0.9, 1.3], color: DARK, surface: "matte" }, PI * 2, 32).hoop(0.186, 0.009, { at: [0, 0.066, 0], scale: [0.94, 1, 1.26], color: "#5fd8ff", glow: 1.7 }, PI * 2, 32);
      b.float(0.006, () => {
        const body: Slice[] = [{ z: -0.255, w: 0.07, h: 0.022, y: 0.158 }, { z: -0.215, w: 0.14, h: 0.042, y: 0.155 }, { z: -0.08, w: 0.186, h: 0.05, y: 0.15 }, { z: 0.08, w: 0.17, h: 0.046, y: 0.146 }, { z: 0.21, w: 0.1, h: 0.03, y: 0.136 }, { z: 0.285, w: 0.02, h: 0.008, y: 0.126 }].map((q) => ({ ...q, n: 2.9 }));
        b.loft(body, { color, glow: 0.06 }, 28).loft(body, { color: HULL }, 28, [0.8, 0.87], 0.0015).loft(body, { color: GUN }, 28, [0.02, 0.12], 0.0015);
        b.loft([{ z: -0.02, w: 0.02, h: 0.012, y: 0.188 }, { z: 0.03, w: 0.058, h: 0.04, y: 0.187 }, { z: 0.1, w: 0.062, h: 0.042, y: 0.178 }, { z: 0.16, w: 0.045, h: 0.026, y: 0.166 }, { z: 0.195, w: 0.012, h: 0.006, y: 0.158 }], { color: "#2b8fb5", glow: 0.35, surface: "glass" }, 20).tube([[0, 0.202, -0.018], [0, 0.23, 0.05], [0, 0.219, 0.11], [0, 0.17, 0.18]], 0.0045, { color: HULL }, false, 12);
        for (const x of [-0.14, 0.14]) {
          b.lathe([[0, -0.045], [0.022, -0.035], [0.042, 0], [0.045, 0.05], [0.036, 0.115], [0.03, 0.125], [0.026, 0.11], [0, 0.1]], { at: [x, 0.196, -0.12], rot: [-PI / 2, 0, 0], color: HULL }, 18, true).ball(0.024, { at: [x, 0.196, -0.232], scale: [1, 1, 0.7], color: "#5fd8ff", glow: 2.2 }, 10).hoop(0.0455, 0.004, { at: [x, 0.196, -0.165], rot: [PI / 2, 0, 0], color, glow: 0.3 }, PI * 2, 16);
          b.limb([x, 0.225, -0.16], [x * 1.2, 0.31, -0.225], [[0, 0.04, 0.006], [1, 0.018, 0.003]], { color, glow: 0.06 }, { up: [1, 0, 0], n: 2 });
        }
        chevrons(b, [0.105, 0.1955, 0.06], [0.02, 0.1, -0.22], 0.045); chevrons(b, [-0.105, 0.1955, 0.06], [0.02, -0.1, 0.22], 0.045);
      });
      deck = 0.2; seat = -0.09; break;
    }
    case "frame_skiff":
    case "frame_hull": {
      const big = d.frame === "frame_hull", L = big ? 1.22 : 1;
      b.cyl(0.29, 0.29, 0.006, { at: [0, 0.056, 0], color: "#2f9fb0", glow: 0.12, surface: "smooth" }, 30);
      const at = (w: number, y: number, h: number): Slice[] => [{ z: -0.285 * L, w: 0.07 + w, h: h * 0.9, y, n: 4 }, { z: -0.24 * L, w: 0.1 + w, h, y, n: 5 }, { z: -0.05 * L, w: 0.112 + w, h, y, n: 5 }, { z: 0.12 * L, w: 0.092 + w, h, y: y + 0.004, n: 3.6 }, { z: 0.24 * L, w: 0.045 + w, h: h * 1.02, y: y + 0.014, n: 2.6 }, { z: 0.335 * L, w: 0.004, h: h * 0.8, y: y + 0.036, n: 2 }];
      const hull = at(0, 0.108, 0.056);
      b.loft(hull, { color, glow: 0.06, shade: 0.3 }, 24).loft(at(0.0025, 0.066, 0.016), { color: "#a63c2e" }, 20);
      b.slab(mirrored([[0, 0.24 * L], [0.034, 0.2 * L], [0.076, 0.1 * L], [0.098, -0.05 * L], [0.09, -0.24 * L]]), 0.008, { at: [0, 0.16, 0], color: "#cdb48c", surface: "matte" }, 0.002);
      for (const s of [-1, 1]) {
        b.tube([[s * 0.066, 0.166, -0.28 * L], [s * 0.1, 0.168, -0.22 * L], [s * 0.106, 0.168, -0.05 * L], [s * 0.084, 0.172, 0.12 * L], [s * 0.038, 0.184, 0.24 * L], [0, 0.198, 0.328 * L]], 0.0055, { color: HULL }, false, 22);
        b.tube([[s * 0.02, 0.07, 0.3 * L], [s * 0.085, 0.064, 0.18 * L], [s * 0.14, 0.062, -0.05 * L], [s * 0.15, 0.06, -0.2 * L]], 0.008, { color: "#f4fbff", surface: "matte" }, false, 14);
        b.detail(() => { for (let k = 0; k < 5; k++) b.rod([s * 0.1, 0.166, (-0.2 + k * 0.045) * L], [s * 0.1, 0.194, (-0.2 + k * 0.045) * L], 0.0022, { color: STEEL }, 4); b.rod([s * 0.1, 0.194, -0.2 * L], [s * 0.1, 0.194, -0.02 * L], 0.0022, { color: STEEL }, 4); });
      }
      // wheelhouse with a wraparound window
      const house: Slice[] = [{ z: -0.17 * L, w: 0.046, h: 0.03, y: 0.196 }, { z: -0.15 * L, w: 0.058, h: 0.034, y: 0.198 }, { z: -0.04 * L, w: 0.056, h: 0.034, y: 0.198 }, { z: 0.005 * L, w: 0.034, h: 0.024, y: 0.188 }].map((q) => ({ ...q, n: 4.5 }));
      b.loft(house, { color: HULL }, 20);
      b.group([0, 0.034, -0.02 * L], 0, () => { b.loft(house.map((q) => ({ ...q, w: q.w * 0.86, h: q.h * 0.92, z: q.z * 0.72 - 0.02 })), { color, glow: 0.06 }, 20).loft([{ z: -0.05 * L, w: 0.0505, h: 0.01, y: 0.21, n: 4 }, { z: -0.03 * L, w: 0.05, h: 0.0115, y: 0.21, n: 4 }, { z: -0.006 * L, w: 0.036, h: 0.0105, y: 0.206, n: 3 }], { color: GLASS, glow: 1.1 }, 18); });
      b.rod([0, 0.25, -0.1 * L], [0, 0.4, -0.115 * L], 0.006, { color: STEEL }, 6).rod([-0.035, 0.325, -0.108 * L], [0.035, 0.325, -0.108 * L], 0.0035, { color: STEEL }, 5).gem(0.01, { at: [0, 0.405, -0.115 * L], color: "#ff5b4d", glow: BLINK + 3 }).turn(0, 0, -0.112 * L, 2.4, () => b.limb([-0.055, 0.355, -0.112 * L], [0.055, 0.355, -0.112 * L], [[0, 0.004, 0.009], [0.5, 0.008, 0.013], [1, 0.004, 0.009]], { color: HULL }));
      b.limb([0, 0.165, -0.2 * L], [0, 0.26, -0.225 * L], [[0, 0.03, 0.034], [0.3, 0.024, 0.029], [1, 0.02, 0.025]], { color, glow: 0.06 }).limb([0, 0.165, -0.2 * L], [0, 0.26, -0.225 * L], [[0, 0.03, 0.034], [0.3, 0.024, 0.029], [1, 0.02, 0.025]], { color: GUN }, { span: [0.72, 1], grow: 0.002 });
      deck = 0.17; seat = 0.09 * L; break;
    }
    case "frame_jet":
    case "frame_strike_drone": {
      const drone = d.frame === "frame_strike_drone";
      b.rod([0, G, -0.05], [0, 0.4, -0.02], 0.009, { color: "#b9c6da" }, 8);
      b.group([0, 0.42, 0], [-0.1, 0, 0.12], () => b.float(0.007, () => {
        const body: Slice[] = [{ z: -0.235, w: 0.03, h: 0.024, y: 0 }, { z: -0.15, w: 0.052, h: 0.038, y: 0.002 }, { z: -0.02, w: 0.056, h: 0.044, y: 0.004 }, { z: 0.09, w: 0.042, h: 0.042, y: 0.004 }, { z: 0.2, w: 0.027, h: 0.028, y: -0.002 }, { z: 0.275, w: 0.012, h: 0.012, y: -0.008 }, { z: 0.32, w: 0.001, h: 0.001, y: -0.012 }].map((q) => ({ ...q, n: 2.3 }));
        b.loft(body, { color: HULL }, 22).loft(body, { color, glow: 0.06 }, 22, [0.8, 1], 0.0012).loft(body, { color, glow: 0.06 }, 22, [0.3, 0.36], 0.0012);
        for (const s of [-1, 1]) {
          // wings swept back from the root, thin at the tip
          const root: V3 = [s * 0.035, -0.006, -0.03], tip: V3 = drone ? [s * 0.31, 0.004, -0.13] : [s * 0.31, -0.012, -0.165], cut: [number, number, number][] = drone ? [[0, 0.1, 0.013], [0.35, 0.06, 0.009], [1, 0.022, 0.003]] : [[0, 0.135, 0.014], [0.3, 0.085, 0.01], [1, 0.026, 0.003]];
          b.limb(root, tip, cut, { color, glow: 0.06 }, { n: 1.8, seg: 14 }).limb(root, tip, cut, { color: HULL }, { n: 1.8, seg: 14, span: [0.62, 0.72], grow: 0.0012 }).limb(root, tip, cut, { color: GUN }, { n: 1.8, seg: 14, span: [0.93, 1], grow: 0.0012 });
          b.limb([s * 0.03, 0.002, -0.19], [s * 0.13, 0.004, -0.25], [[0, 0.036, 0.007], [1, 0.014, 0.002]], { color: HULL }, { n: 1.8 });
          b.limb([s * 0.036, 0.03, -0.165], [s * 0.075, 0.13, -0.235], [[0, 0.045, 0.007], [0.6, 0.03, 0.005], [1, 0.018, 0.002]], { color, glow: 0.06 }, { n: 1.8, up: [1, 0, 0] }).limb([s * 0.036, 0.03, -0.165], [s * 0.075, 0.13, -0.235], [[0, 0.045, 0.007], [0.6, 0.03, 0.005], [1, 0.018, 0.002]], { color: HULL }, { n: 1.8, up: [1, 0, 0], span: [0.7, 0.82], grow: 0.001 });
          // engines: scooped intake to glowing nozzle
          b.loft([{ z: -0.235, w: 0.021, h: 0.021 }, { z: -0.19, w: 0.028, h: 0.027 }, { z: -0.05, w: 0.03, h: 0.032 }, { z: 0.045, w: 0.024, h: 0.03 }].map((q) => ({ ...q, x: s * 0.055, y: -0.02, n: 3.2 })), { color: HULL }, 16).block(0.034, 0.044, 0.004, { at: [s * 0.055, -0.042, 0.046], color: DARK }, 0.001);
          b.lathe([[0.023, 0], [0.025, 0.02], [0.019, 0.04], [0.016, 0.038], [0, 0.02]], { at: [s * 0.055, -0.02, -0.228], rot: [-PI / 2, 0, 0], color: GUN }, 16).ball(0.0165, { at: [s * 0.055, -0.02, -0.252], scale: [1, 1, 2.1], color: "#ff9a3d", glow: 2.6 }, 10);
        }
        if (drone) b.ball(0.022, { at: [0, 0.03, 0.19], color: "#ff4a3d", glow: 2 }, 12).hoop(0.022, 0.004, { at: [0, 0.03, 0.19], color: GUN });
        else b.loft([{ z: 0.0, w: 0.012, h: 0.008, y: 0.044 }, { z: 0.05, w: 0.026, h: 0.026, y: 0.044 }, { z: 0.12, w: 0.026, h: 0.028, y: 0.034 }, { z: 0.19, w: 0.014, h: 0.012, y: 0.022 }, { z: 0.215, w: 0.002, h: 0.002, y: 0.016 }], { color: "#2b8fb5", glow: 0.35, surface: "glass" }, 16).tube([[-0.024, 0.044, 0.085], [-0.014, 0.066, 0.085], [0.014, 0.066, 0.085], [0.024, 0.044, 0.085]], 0.003, { color: HULL }, false, 10);
        chevrons(b, [0.15, 0.0055, -0.075], [0, 0.35, 0.03], 0.05); chevrons(b, [-0.15, 0.0055, -0.075], [0, -0.35, -0.03], 0.05);
        if (armed) for (const x of [-0.17, 0.17]) b.block(0.01, 0.03, 0.06, { at: [x, -0.028, -0.06], color: GUN }, 0.003).group([x, -0.036, -0.03], 0, () => weapon(b, d.payload, 0.5));
        else cargo(b, d.payload, color, -0.075, 0);
        b.detail(() => { for (const x of [-0.31, 0.31]) b.gem(0.008, { at: [x, 0, -0.15], color: x < 0 ? "#ff5b4d" : "#5dff9b", glow: BLINK + 3 }); });
      }));
      break;
    }
    case "frame_rotor": {
      b.rod([0, G, 0], [0, 0.34, 0], 0.009, { color: "#b9c6da" }, 8);
      b.group([0, 0.38, 0.02], [0.08, 0, 0], () => b.float(0.007, () => {
        // cabin and tail boom are one body
        const body: Slice[] = [{ z: -0.37, w: 0.009, h: 0.011, y: 0.05 }, { z: -0.25, w: 0.016, h: 0.02, y: 0.04 }, { z: -0.13, w: 0.044, h: 0.046, y: 0.026 }, { z: -0.03, w: 0.082, h: 0.082, y: 0.004 }, { z: 0.07, w: 0.08, h: 0.08, y: 0 }, { z: 0.145, w: 0.052, h: 0.05, y: -0.012 }, { z: 0.185, w: 0.006, h: 0.006, y: -0.024 }].map((q) => ({ ...q, n: 2.4 }));
        b.loft(body, { color, glow: 0.06 }, 26).loft(body, { color: "#2b8fb5", glow: 0.35, surface: "glass" }, 26, [0.72, 1], 0.0015).loft(body, { color: HULL }, 26, [0.24, 0.31], 0.0015).loft(body, { color: HULL }, 26, [0.69, 0.725], 0.003);
        b.tube([[0, 0.085, 0.052], [0, 0.066, 0.11], [0, 0.02, 0.166], [0, -0.024, 0.187]], 0.0045, { color: HULL }, false, 12);
        for (const s of [-1, 1]) {
          b.limb([s * 0.05, -0.012, -0.02], [s * 0.15, -0.02, -0.03], [[0, 0.036, 0.009], [1, 0.024, 0.005]], { color: HULL }, { n: 2 });
          b.loft([{ z: -0.13, w: 0.014, h: 0.014 }, { z: -0.1, w: 0.024, h: 0.024 }, { z: 0, w: 0.026, h: 0.026 }, { z: 0.04, w: 0.018, h: 0.02 }].map((q) => ({ ...q, x: s * 0.042, y: 0.09 })), { color: HULL }, 14).ball(0.0135, { at: [s * 0.042, 0.09, -0.13], color: "#ff9a3d", glow: 1.6 }, 8).cyl(0.014, 0.013, 0.004, { at: [s * 0.042, 0.09, 0.039], rot: [PI / 2, 0, 0], color: DARK }, 10);
          b.tube([[s * 0.075, -0.125, -0.13], [s * 0.075, -0.13, -0.08], [s * 0.075, -0.13, 0.1], [s * 0.075, -0.115, 0.15]], 0.0068, { color: STEEL }, false, 14).tube([[s * 0.075, -0.13, 0.06], [s * 0.066, -0.09, 0.05], [s * 0.04, -0.06, 0.04]], 0.005, { color: STEEL }, false, 6).tube([[s * 0.075, -0.13, -0.06], [s * 0.066, -0.09, -0.05], [s * 0.04, -0.06, -0.04]], 0.005, { color: STEEL }, false, 6);
          b.limb([0, 0.055, -0.32], [s * 0.075, 0.06, -0.335], [[0, 0.02, 0.005], [1, 0.013, 0.002]], { color: HULL }, { n: 2 });
        }
        b.limb([0, 0.05, -0.335], [0, 0.15, -0.395], [[0, 0.032, 0.007], [1, 0.016, 0.003]], { color, glow: 0.06 }, { n: 2, up: [1, 0, 0] });
        b.limb([0, 0.07, -0.02], [0, 0.155, -0.01], [[0, 0.034, 0.055], [0.45, 0.022, 0.034], [0.7, 0.011, 0.012], [1, 0.01, 0.01]], { color: GUN });
        b.turn(0, 0, -0.01, 9, () => { for (let k = 0; k < 4; k++) b.group([0, 0.155, -0.01], (k / 4) * PI * 2, () => b.limb([0.02, 0, 0], [0.295, -0.008, 0], [[0, 0.007, 0.005], [0.2, 0.016, 0.004], [0.9, 0.016, 0.0025], [1, 0.01, 0.002]], { color: "#e4ded0" }, { n: 2, seg: 8 }).limb([0.02, 0, 0], [0.295, -0.008, 0], [[0, 0.007, 0.005], [0.2, 0.016, 0.004], [0.9, 0.016, 0.0025], [1, 0.01, 0.002]], { color, glow: 0.8 }, { n: 2, seg: 8, span: [0.86, 1], grow: 0.0008 })); b.lathe([[0.024, -0.008], [0.026, 0.004], [0.014, 0.018], [0, 0.022]], { at: [0, 0.155, -0.01], color: STEEL }, 14, true); });
        b.turn(0.014, 0.05, -0.36, 12, () => b.box(0.01, 0.1, 0.012, { at: [0.014, 0.05, -0.36], color: HULL }).box(0.1, 0.01, 0.012, { at: [0.014, 0.05, -0.36], color: HULL }), true);
        if (armed) for (const x of [-0.13, 0.13]) b.group([x, -0.036, -0.01], 0, () => weapon(b, d.payload, 0.52)); else cargo(b, d.payload, color, -0.14, 0);
      }));
      break;
    }
    case "frame_grav":
      b.rod([0, G, 0], [0, 0.3, 0], 0.009, { color: "#b9c6da" }, 8).cyl(0.02, 0.1, 0.2, { at: [0, 0.1, 0], color: "#5dffb0", glow: 0.22 }, 18);
      b.float(0.008, () => {
        b.lathe([[0.05, -0.012], [0.09, 0], [0.18, 0.02], [0.25, 0.05], [0.266, 0.066], [0.25, 0.08], [0.17, 0.104], [0.11, 0.122], [0, 0.126]], { at: [0, 0.31, 0], color, glow: 0.05, shade: 0.2 }, 40, true);
        b.hoop(0.263, 0.0085, { at: [0, 0.376, 0], color: "#5dffb0", glow: 1.7 }, PI * 2, 44).lathe([[0.2, 0.0935], [0.2, 0.099], [0.176, 0.1055], [0.176, 0.1]], { at: [0, 0.311, 0], color: HULL }, 40);
        // three drive pods faired into the rim
        for (let k = 0; k < 3; k++) b.group([0, 0.376, 0], (k / 3) * PI * 2 + PI / 3, () => b.loft([{ z: 0.13, w: 0.016, h: 0.01, y: 0.028 }, { z: 0.18, w: 0.034, h: 0.026, y: 0.016 }, { z: 0.25, w: 0.036, h: 0.03, y: 0 }, { z: 0.295, w: 0.022, h: 0.018, y: -0.006 }].map((q) => ({ ...q, n: 3 })), { color: HULL }, 16).ball(0.015, { at: [0, -0.006, 0.294], scale: [1, 0.8, 0.5], color: "#5dffb0", glow: 2.2 }, 10));
        b.turn(0, 0, 0, 0.9, () => { for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; b.block(0.04, 0.008, 0.02, { at: [Math.cos(a) * 0.145, 0.424, Math.sin(a) * 0.145], rot: [0, -a, 0], color: GUN }, 0.003); } });
        b.dome(0.072, { at: [0, 0.428, -0.02], color: "#2b8fb5", glow: 0.35, surface: "glass" }, 22).hoop(0.076, 0.009, { at: [0, 0.43, -0.02], color: HULL }, PI * 2, 24).hoop(0.0725, 0.0035, { at: [0, 0.428, -0.02], rot: [-PI / 2, 0, 0], color: HULL }, PI, 16);
      });
      deck = 0.424; seat = 0.03; break;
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
        const shell: Slice[] = [{ z: -0.125, w: 0.045, h: 0.022, y: 0.052 }, { z: -0.085, w: 0.076, h: 0.034, y: 0.048 }, { z: 0, w: 0.09, h: 0.04, y: 0.046 }, { z: 0.07, w: 0.066, h: 0.03, y: 0.044 }, { z: 0.105, w: 0.034, h: 0.018, y: 0.044 }].map((q) => ({ ...q, n: 3.2 }));
        b.lathe([[0.088, 0], [0.09, 0.008], [0.08, 0.016], [0, 0.016]], { color: GUN }, 24).loft(shell, { color, glow: 0.06 }, 22).loft(shell, { color: HULL }, 22, [0.1, 0.2], 0.0015);
        b.lathe([[0.03, 0], [0.031, 0.012], [0.024, 0.02], [0, 0.022]], { at: [0.032, 0.078, -0.035], color: HULL }, 16).ball(0.009, { at: [0.032, 0.1, -0.02], color: GLASS, glow: 1.2 }, 8);
        b.group([0, 0.05, 0.06], [-0.06, 0, 0], () => { b.ball(0.034, { at: [0, -0.002, 0.024], scale: [1.25, 0.8, 0.9], color: GUN }, 14); weapon(b, d.payload, k); });
        chevrons(b, [-0.035, 0.0855, 0.01], [0.05, 0, 0.06], 0.034, 1);
        b.detail(() => { b.rod([-0.05, 0.08, -0.07], [-0.055, 0.2, -0.085], 0.0026, { color: "#dfe3ea" }, 4); for (const x of [-1, 1]) for (let q = 0; q < 3; q++) b.rod([x * 0.078, 0.05, -0.03 + q * 0.02], [x * 0.105, 0.066, -0.022 + q * 0.02], 0.0075, { color: GUN }, 8); });
      }, d.frame === "frame_grav" ? 0.8 : 1);
    } else cargo(b, d.payload, color, deck, seat);
  }
  return b.build();
}

/** A two-legged machine, sculpted joint by joint. */
function walker(b: Builder, d: Design, color: string, armor: number, plate: string) {
  const G = 0.057, armed = d.payload in WEAPON, paint = { color, glow: 0.06 };
  const disc = (at: V3, r: number, w: number) => b.rod([at[0] - w, at[1], at[2]], [at[0] + w, at[1], at[2]], r, { color: GUN }, 14).rod([at[0] - w - 0.003, at[1], at[2]], [at[0] + w + 0.003, at[1], at[2]], r * 0.52, { color: HULL }, 10);
  for (const s of [-1, 1]) {
    // a stride: left foot forward
    const f = s < 0 ? 0.075 : -0.055, hip: V3 = [s * 0.066, 0.268, 0], knee: V3 = [s * 0.09, 0.178, f * 0.9 + 0.042], heel: V3 = [s * 0.094, 0.092, f];
    b.ball(0.034, { at: hip, color: GUN }, 14);
    b.limb(hip, knee, [[0, 0.02, 0.022], [0.28, 0.034, 0.036, 0.004], [0.7, 0.028, 0.03], [1, 0.016, 0.018]], paint, { n: 3, seg: 14 }).limb(hip, knee, [[0, 0.02, 0.022], [0.28, 0.034, 0.036, 0.004], [0.7, 0.028, 0.03], [1, 0.016, 0.018]], { color: HULL }, { n: 3, seg: 14, span: [0.62, 0.74], grow: 0.0014 });
    disc(knee, 0.024, 0.021);
    const shin: [number, number, number, number?][] = [[0, 0.017, 0.018], [0.2, 0.03, 0.034, 0.006], [0.55, 0.031, 0.038, 0.004], [0.85, 0.024, 0.028], [1, 0.018, 0.02]];
    b.limb(knee, heel, shin, { color: HULL }, { n: 3, seg: 14 }).limb(knee, heel, shin, paint, { n: 3, seg: 14, span: [0.16, 0.66], grow: 0.0025 });
    // knee guard and calf ram
    b.group(knee, [0.35, 0, 0], () => b.ball(0.026, { at: [0, 0.004, 0.018], scale: [0.95, 1.15, 0.6], color: HULL }, 14)).detail(() => b.rod([knee[0], knee[1] - 0.008, knee[2] - 0.026], [heel[0], heel[1] + 0.012, heel[2] - 0.034], 0.0065, { color: "#dfe3ea" }, 8).rod([knee[0], knee[1] - 0.03, knee[2] - 0.03], [heel[0], heel[1] + 0.01, heel[2] - 0.034], 0.0095, { color: GUN }, 8));
    disc([heel[0], heel[1] - 0.004, heel[2]], 0.017, 0.022);
    const foot: Slice[] = [{ z: -0.056, w: 0.016, h: 0.01 }, { z: -0.03, w: 0.029, h: 0.018 }, { z: 0.02, w: 0.035, h: 0.02 }, { z: 0.065, w: 0.036, h: 0.014 }, { z: 0.098, w: 0.022, h: 0.007 }].map((q) => ({ ...q, y: q.h, n: 3.4 }));
    b.group([heel[0], G - 0.002, f], 0, () => b.loft(foot, { color: HULL }, 16).loft(foot, paint, 16, [0.68, 1], 0.0014).loft(foot, { color: DARK }, 16, [0.62, 0.67], 0.001));
  }
  b.float(0.0035, () => {
    b.limb([0, 0.235, 0], [0, 0.3, 0], [[0, 0.03, 0.03], [0.4, 0.062, 0.05], [1, 0.046, 0.042]], { color: STEEL }, { n: 3, seg: 16 }).limb([0, 0.292, 0.05], [0, 0.23, 0.046], [[0, 0.034, 0.012], [0.5, 0.026, 0.014], [1, 0.01, 0.008]], { color: HULL }, { n: 3 });
    b.group([0, 0.295, 0], [0.04, 0.12, 0], () => {
      // a waist bellows, then a chest that swells and closes in at the collar
      for (let k = 0; k < 3; k++) b.hoop(0.043, 0.0085, { at: [0, 0.006 + k * 0.012, 0], scale: [1.05, 1, 0.95], color: GUN }, PI * 2, 18);
      const chest: [number, number, number, number?][] = [[0, 0.048, 0.046], [0.2, 0.074, 0.066, 0.004], [0.55, 0.112, 0.088, 0.01], [0.82, 0.106, 0.076, 0.002], [1, 0.05, 0.044, -0.004]], base: V3 = [0, 0.028, 0], top: V3 = [0, 0.158, 0];
      b.limb(base, top, chest, paint, { n: 3, seg: 26 }).limb(base, top, chest, { color: HULL }, { n: 3, seg: 26, span: [0.3, 0.37], grow: 0.0016 });
      b.limb([0, 0.05, 0.075], [0, 0.132, 0.084], [[0, 0.02, 0.008], [0.4, 0.052, 0.016], [0.85, 0.044, 0.014], [1, 0.024, 0.006]], { color: HULL }, { n: 3.4, seg: 18 });
      b.lathe([[0.022, 0], [0.022, 0.006], [0.016, 0.009], [0.014, 0.004], [0, 0.004]], { at: [0, 0.095, 0.094], rot: [PI / 2, 0, 0], color: STEEL }, 18).ball(0.0135, { at: [0, 0.095, 0.098], scale: [1, 1, 0.5], color: AMBER, glow: 2.2 }, 12);
      b.detail(() => { for (const x of [-0.07, 0.07]) b.group([x, 0.1, 0.082], [0, x * 6, 0], () => { for (let k = 0; k < 3; k++) b.block(0.026, 0.005, 0.008, { at: [0, k * 0.0125 - 0.012, 0], color: DARK }, 0.002); }); });
      b.hoop(0.04, 0.01, { at: [0, 0.158, -0.002], color: GUN }, PI * 2, 20);
      // head: a smooth helmet with a wraparound visor and a painted crest
      const helm: Slice[] = [{ z: -0.05, w: 0.016, h: 0.018, y: 0.194 }, { z: -0.03, w: 0.034, h: 0.034, y: 0.196 }, { z: 0.015, w: 0.039, h: 0.036, y: 0.194 }, { z: 0.045, w: 0.031, h: 0.026, y: 0.19 }, { z: 0.062, w: 0.016, h: 0.014, y: 0.186 }].map((q) => ({ ...q, n: 2.8 }));
      b.loft(helm, { color: HULL }, 20);
      b.loft([{ z: 0.012, w: 0.0405, h: 0.0095 }, { z: 0.042, w: 0.0345, h: 0.0105 }, { z: 0.064, w: 0.02, h: 0.0095 }, { z: 0.07, w: 0.008, h: 0.006 }].map((q) => ({ ...q, y: 0.197, n: 3 })), { color: GLASS, glow: 2 }, 16);
      b.limb([0, 0.2, -0.048], [0, 0.214, 0.05], [[0, 0.006, 0.012], [0.3, 0.009, 0.026], [0.65, 0.009, 0.021], [1, 0.005, 0.006]], paint, { n: 2.4 });
      disc([0, 0.192, -0.008], 0.014, 0.041);
      b.detail(() => b.rod([0.043, 0.196, -0.012], [0.05, 0.285, -0.034], 0.0026, { color: "#dfe3ea" }, 5).gem(0.007, { at: [0.05, 0.287, -0.034], color, glow: BLINK + 3 }));
      // power pack
      b.limb([0, 0.03, -0.094], [0, 0.15, -0.088], [[0, 0.046, 0.022], [0.2, 0.066, 0.034], [0.8, 0.062, 0.034], [1, 0.044, 0.02]], { color: STEEL }, { n: 4, seg: 18 });
      for (const x of [-0.04, 0.04]) b.lathe([[0.014, 0], [0.024, 0.01], [0.022, 0.05], [0.026, 0.062], [0.02, 0.084], [0, 0.092]], { at: [x, 0.03, -0.13], color: GUN }, 14, true).ball(0.015, { at: [x, 0.03, -0.13], color: "#6fd8ff", glow: 1.8 }, 10);
      const pack = !armed && d.payload !== "pay_shapers_kit";
      for (const s of [-1, 1]) {
        const heavy = armor > 0 ? 1.1 + armor * 0.03 : 1, metal = s < 0 && armor > 0;
        b.ball(0.034, { at: [s * 0.12, 0.112, 0], color: GUN }, 12);
        // pauldron: a flared shell with a light rim and a painted stripe
        b.group([s * 0.146, 0.128, 0], [0, 0, -s * 0.3], () => {
          const shell: Slice[] = [{ z: -0.062, w: 0.022, h: 0.016, y: -0.012 }, { z: -0.04, w: 0.036, h: 0.032, y: -0.002 }, { z: 0, w: 0.041, h: 0.038, y: 0.002 }, { z: 0.04, w: 0.036, h: 0.032, y: -0.002 }, { z: 0.062, w: 0.022, h: 0.016, y: -0.012 }].map((q) => ({ ...q, n: 2.8 }));
          b.loft(shell, metal ? { color: plate } : paint, 18).loft(shell, { color: metal ? color : HULL }, 18, [0.44, 0.56], 0.0016);
          b.block(0.08, 0.012, 0.112, { at: [s * 0.002, -0.036, 0], color: HULL }, 0.005);
        }, heavy);
        const elbow: V3 = [s * 0.164, 0.036, 0.01], wrist: V3 = [s * 0.152, 0.012, 0.1];
        b.limb([s * 0.142, 0.106, 0], elbow, [[0, 0.018, 0.018], [0.4, 0.022, 0.023], [1, 0.016, 0.016]], { color: STEEL }); disc(elbow, 0.02, 0.02);
        const fore: [number, number, number, number?][] = [[0, 0.016, 0.017], [0.25, 0.027, 0.029], [0.75, 0.025, 0.027], [1, 0.018, 0.018]];
        b.limb(elbow, wrist, fore, { color: HULL }, { n: 3, seg: 14 }).limb(elbow, wrist, fore, paint, { n: 3, seg: 14, span: [0.5, 0.86], grow: 0.0016 });
        b.ball(0.019, { at: [wrist[0], wrist[1], wrist[2] + 0.008], color: GUN }, 10).detail(() => { if (s < 0 || !armed) for (const k of [-1, 0, 1]) b.limb([wrist[0] + k * 0.011, wrist[1] + 0.004, wrist[2] + 0.018], [wrist[0] + k * 0.013, wrist[1] - 0.012, wrist[2] + 0.042], [[0, 0.005, 0.006], [1, 0.0035, 0.004]], { color: GUN }, { seg: 6 }); });
        if (s > 0 && armed) b.group([0.15, 0.012, 0.11], [0, -0.12, 0], () => weapon(b, d.payload, 0.92));
      }
      // shields are carried on the left arm
      if (armor > 0 && armed) b.group([-0.176, 0.045, 0.11], [PI / 2, 0, 0.35], () => b.slab(mirrored([[0, 0.13], [0.032, 0.12], [0.056, 0.085], [0.062, 0.02], [0.054, -0.06], [0.03, -0.11], [0, -0.135]]), 0.017, { color: plate }, 0.007).slab(mirrored([[0, 0.085], [0.034, 0.055], [0.038, -0.02], [0, -0.085]]), 0.007, { at: [0, 0.0155, 0], color, glow: 0.3 }, 0.003).lathe([[0.016, 0], [0.014, 0.007], [0, 0.01]], { at: [0, 0.022, 0], color: HULL }, 14, true));
      if (pack) cargo(b, d.payload, color, 0.05, -0.17);
      if (d.payload === "pay_shapers_kit") b.group([0.15, 0.01, 0.12], 0, () => b.cyl(0.03, 0.03, 0.05, { rot: [PI / 2, 0, 0], color: HAZARD }, 14).lathe([[0.027, 0], [0.018, 0.03], [0.019, 0.034], [0.01, 0.06], [0.011, 0.064], [0, 0.09]], { at: [0, 0, 0.05], rot: [PI / 2, 0, 0], color: STEEL }, 12));
    });
  });
}

/** What a land unit crosses water on: two floats, a plank deck and a motor. The figure's base sits on it. */
export function raftModel(color: string, fine = true): THREE.BufferGeometry {
  const b = new Builder(fine);
  b.plates = 1;
  for (const s of [-1, 1]) {
    const float: Slice[] = [{ z: -0.43, w: 0.034, h: 0.03, y: 0 }, { z: -0.38, w: 0.066, h: 0.058, y: -0.004 }, { z: 0.22, w: 0.068, h: 0.06, y: -0.004 }, { z: 0.4, w: 0.05, h: 0.046, y: 0.018 }, { z: 0.52, w: 0.008, h: 0.008, y: 0.062 }].map((q) => ({ ...q, n: 2.4 }));
    b.group([s * 0.27, 0, 0], 0, () => {
      b.loft(float, { color, glow: 0.05 }, 20).loft(float, { color: HULL }, 20, [0.66, 0.84], 0.002);
      for (const z of [-0.26, -0.02, 0.2]) b.hoop(0.066, 0.006, { at: [0, -0.004, z], rot: [PI / 2, 0, 0], color: GUN }, PI * 2, 18);
    });
    b.tube([[s * 0.1, -0.012, 0.5], [s * 0.27, -0.014, 0.58], [s * 0.4, -0.016, 0.3], [s * 0.44, -0.02, -0.2]], 0.011, { color: "#f4fbff", surface: "matte" }, false, 18);
  }
  for (let k = 0; k < 9; k++) b.block(0.56, 0.018, 0.074, { at: [0, 0.03, -0.34 + k * 0.083], color: k % 2 ? "#c9ad7f" : "#b99a6b", surface: "matte" }, 0.005);
  for (const s of [-1, 1]) b.rod([s * 0.2, 0.05, -0.36], [s * 0.2, 0.05, 0.35], 0.012, { color: GUN }, 8);
  b.group([0, 0.05, -0.4], 0, () => b.block(0.1, 0.1, 0.09, { color: GUN }, 0.014).block(0.086, 0.03, 0.08, { at: [0, 0.1, 0], color, glow: 0.1 }, 0.01).rod([0, 0.02, -0.04], [0, -0.12, -0.1], 0.014, { color: STEEL }, 8).ball(0.022, { at: [0, 0.06, -0.05], color: "#5fd8ff", glow: 2 }, 10));
  b.rod([0.25, 0.04, -0.32], [0.25, 0.42, -0.34], 0.007, { color: "#ffffff" }, 6).block(0.006, 0.09, 0.15, { at: [0.25, 0.32, -0.425], color, glow: 0.4 }, 0.001).gem(0.012, { at: [0.25, 0.43, -0.34], color: "#ffe08a", glow: BLINK + 2 });
  return b.build();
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
