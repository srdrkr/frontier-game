import type * as THREE from "three";
import type { Design } from "../../src/engine/state";
import { YIELD_COLORS } from "../mapShared";
import { Builder } from "./builder";

const PI = Math.PI;
const HULL = "#e9e2d2", STEEL = "#8b8f9c", DARK = "#343743", GLASS = "#7fe9ff", AMBER = "#ffb347";

// ------------------------------------------------------------------ units

const WEAPON: Record<string, { color: string; barrels: number; len: number }> = {
  pay_sidearm: { color: "#ffd9a0", barrels: 1, len: 0.13 },
  pay_pulse_rifle: { color: "#ff5b5b", barrels: 1, len: 0.2 },
  pay_kinetic_driver: { color: "#ffb347", barrels: 1, len: 0.26 },
  pay_arc_cannon: { color: "#6db8ff", barrels: 2, len: 0.2 },
  pay_guided_rack: { color: "#ff8a3d", barrels: 4, len: 0.14 },
  pay_coil_cannon: { color: "#ffe14d", barrels: 1, len: 0.32 },
  pay_lance: { color: "#ff4fa3", barrels: 1, len: 0.36 },
  pay_ion_bolt: { color: "#4dffd2", barrels: 2, len: 0.26 },
  pay_shard_launcher: { color: "#b48cff", barrels: 3, len: 0.2 },
  pay_phase_lance: { color: "#8c6bff", barrels: 2, len: 0.34 },
  pay_grav_driver: { color: "#5dff9b", barrels: 1, len: 0.38 },
  pay_null_lance: { color: "#ff3d6e", barrels: 2, len: 0.4 },
  pay_harmonic_emitter: { color: "#ff9df0", barrels: 1, len: 0.2 },
  pay_signal_pulse: { color: "#9dfff5", barrels: 1, len: 0.2 },
};
const SHIELD_ORDER = ["sh_none", "sh_plate", "sh_composite", "sh_weave", "sh_field_wall", "sh_phase_sheath", "sh_dense_plate", "sh_inverse_plate", "sh_stasis_shell", "sh_harmonic_shell", "sh_signal_shield"];

/** Which designs look the same: the silhouette is the frame, the payload and the shielding. */
export const unitKey = (d: Design) => `${d.frame}|${d.payload}|${d.shielding}`;

/** A unit as a painted miniature on a base in its faction's color. Faces +z. */
export function unitModel(d: Design, color: string): THREE.BufferGeometry {
  const b = new Builder();
  b.cyl(0.3, 0.31, 0.2, { at: [0, -0.155, 0], color: "#17181f" }, 28);
  b.ring(0.315, 0.022, { at: [0, 0.045, 0], rot: [PI / 2, 0, 0], color, glow: 0.9 });
  b.cyl(0.29, 0.29, 0.012, { at: [0, 0.045, 0], color: "#3d3b47" }, 28);

  let deck = 0.3; // height the payload sits at
  const armor = Math.max(0, SHIELD_ORDER.indexOf(d.shielding));
  switch (d.frame) {
    case "frame_crawler":
      for (const x of [-0.17, 0.17]) {
        b.box(0.1, 0.12, 0.46, { at: [x, 0.07, 0], color: DARK });
        for (const z of [-0.17, 0, 0.17]) b.cyl(0.05, 0.05, 0.115, { at: [x + 0.0575 * Math.sign(x) * -1, 0.13, z], rot: [0, 0, (PI / 2) * Math.sign(x)], color: STEEL }, 10);
      }
      b.box(0.25, 0.11, 0.42, { at: [0, 0.13, 0], color, glow: 0.14 }).box(0.29, 0.035, 0.44, { at: [0, 0.2, 0], color: HULL });
      deck = 0.235; break;
    case "frame_hover":
      b.ball(0.24, { at: [0, 0.2, 0], scale: [0.9, 0.28, 1.15], color, glow: 0.14 }).ring(0.2, 0.03, { at: [0, 0.16, 0], rot: [PI / 2, 0, 0], scale: [1, 1.2, 1], color: "#5fd8ff", glow: 1.1 });
      b.box(0.34, 0.03, 0.1, { at: [0, 0.22, -0.12], color: HULL });
      deck = 0.25; break;
    case "frame_skiff":
    case "frame_hull": {
      const L = d.frame === "frame_hull" ? 1.25 : 1;
      b.cyl(0.13, 0.17, 0.12, { at: [0, 0.05, 0], scale: [1, 1, 1.75 * L], color: DARK }, 16).cyl(0.17, 0.165, 0.04, { at: [0, 0.17, 0], scale: [1, 1, 1.75 * L], color: HULL }, 16);
      b.box(0.16, 0.12, 0.16, { at: [0, 0.2, -0.1], color, glow: 0.14 }).box(0.165, 0.03, 0.12, { at: [0, 0.27, -0.08], color: GLASS, glow: 0.7 });
      deck = 0.22; break;
    }
    case "frame_jet":
    case "frame_strike_drone":
      b.cyl(0.02, 0.012, 0.3, { at: [0, 0.05, 0], color: "#c9d4e6" }, 6);
      b.cyl(0.075, 0.015, 0.5, { at: [0, 0.42, -0.2], rot: [PI / 2, 0, 0], color, glow: 0.14 }, 10).box(0.56, 0.02, 0.15, { at: [0, 0.41, -0.06], color: HULL });
      b.box(0.24, 0.02, 0.09, { at: [0, 0.44, -0.19], color }).box(0.02, 0.12, 0.1, { at: [0, 0.44, -0.19], color, glow: 0.14 }).ball(0.05, { at: [0, 0.42, -0.21], color: AMBER, glow: 2 }, 8);
      deck = 0.44; break;
    case "frame_rotor":
      b.cyl(0.02, 0.012, 0.26, { at: [0, 0.05, 0], color: "#c9d4e6" }, 6);
      b.ball(0.13, { at: [0, 0.38, 0.04], scale: [0.85, 0.8, 1.3], color, glow: 0.14 }).box(0.04, 0.04, 0.28, { at: [0, 0.38, -0.24], color });
      b.ring(0.28, 0.01, { at: [0, 0.53, 0.02], rot: [PI / 2, 0, 0], color: HULL, glow: 0.3 }).box(0.56, 0.008, 0.05, { at: [0, 0.53, 0.02], rot: [0, 0.5, 0], color: HULL }).box(0.56, 0.008, 0.05, { at: [0, 0.53, 0.02], rot: [0, 0.5 + PI / 2, 0], color: HULL }).cyl(0.015, 0.015, 0.06, { at: [0, 0.47, 0.02], color: DARK }, 6);
      deck = 0.4; break;
    case "frame_grav":
      b.cyl(0.02, 0.012, 0.22, { at: [0, 0.05, 0], color: "#c9d4e6" }, 6);
      b.ball(0.2, { at: [0, 0.36, 0], scale: [1.25, 0.32, 1.25], color, glow: 0.14 }).ring(0.22, 0.026, { at: [0, 0.35, 0], rot: [PI / 2, 0, 0], color: "#5dffb0", glow: 1.5 }).dome(0.09, { at: [0, 0.41, 0], color, glow: 0.2 });
      deck = 0.44; break;
    default: // walker: a two-legged machine
      for (const x of [-0.09, 0.09]) {
        b.box(0.075, 0.03, 0.14, { at: [x, 0.055, 0.02], color: DARK }).box(0.05, 0.14, 0.055, { at: [x, 0.08, 0], rot: [-0.12, 0, 0], color: STEEL });
      }
      b.box(0.24, 0.16, 0.16, { at: [0, 0.2, 0], color, glow: 0.14 }).box(0.25, 0.045, 0.17, { at: [0, 0.255, 0], color: HULL });
      b.box(0.11, 0.08, 0.11, { at: [0, 0.36, 0.01], color, glow: 0.14 }).box(0.09, 0.025, 0.02, { at: [0, 0.39, 0.062], color: GLASS, glow: 1.6 });
      deck = 0.27;
  }

  const walker = d.frame === "frame_walker";
  if (armor > 0 && d.payload !== "pay_settler_module") {
    // Plates grow with the shielding tier; energy shields add a lit arc.
    const s = 0.12 + armor * 0.008, c = armor >= 4 ? "#b9c3d8" : STEEL;
    if (walker) for (const x of [-0.16, 0.16]) b.box(0.07, s, 0.18, { at: [x, 0.25, 0], rot: [0, 0, -Math.sign(x) * 0.25], color: x < 0 ? color : c });
    else b.box(0.3, 0.05, 0.06, { at: [0, deck - 0.06, 0.2], rot: [-0.5, 0, 0], color: c });
    if (armor >= 4) b.ring(0.27, 0.012, { at: [0, 0.2, 0], rot: [0, 0, 0], color: "#8fd8ff", glow: 1.3 }, PI);
  }

  switch (d.payload) {
    case "pay_settler_module": // a folded habitat with a planted flag
      b.dome(0.17, { at: [0, deck + 0.02, -0.03], color: "#fff4dc", glow: 0.1 }).ring(0.165, 0.02, { at: [0, deck + 0.03, -0.03], rot: [PI / 2, 0, 0], color, glow: 0.35 });
      b.box(0.07, 0.06, 0.02, { at: [0, deck + 0.05, 0.12], color: AMBER, glow: 1.4 });
      b.cyl(0.01, 0.01, 0.36, { at: [0.15, deck - 0.02, -0.1], color: "#fff" }, 6).box(0.15, 0.09, 0.012, { at: [0.225, deck + 0.24, -0.1], color, glow: 0.5 });
      break;
    case "pay_shapers_kit": // a dozer blade and a working arm
      b.box(0.4, 0.12, 0.03, { at: [0, 0.07, 0.27], rot: [-0.25, 0, 0], color: "#ffc21f", glow: 0.12 });
      b.box(0.045, 0.26, 0.045, { at: [0.09, deck, -0.06], rot: [0.5, 0, 0], color: "#ffc21f", glow: 0.12 }).box(0.04, 0.22, 0.04, { at: [0.09, deck + 0.21, 0.05], rot: [2.1, 0, 0], color: STEEL }).ball(0.04, { at: [0.09, deck + 0.1, 0.24], color: "#5dff6a", glow: 2 }, 8);
      break;
    case "pay_transport_bay":
      b.box(0.24, 0.13, 0.26, { at: [0, deck, -0.02], color: "#c6ccd8" }).box(0.25, 0.03, 0.27, { at: [0, deck + 0.06, -0.02], color, glow: 0.2 });
      break;
    case "pay_convoy_hold":
      b.box(0.11, 0.1, 0.12, { at: [-0.065, deck, 0.05], color: YIELD_COLORS.nutrients, glow: 0.12 }).box(0.11, 0.1, 0.12, { at: [0.065, deck, 0.05], color: YIELD_COLORS.materials, glow: 0.12 }).box(0.16, 0.1, 0.12, { at: [0, deck, -0.1], color: YIELD_COLORS.power, glow: 0.12 });
      break;
    case "pay_intrusion_kit":
      b.cyl(0.13, 0.03, 0.2, { at: [0, deck, 0], color: "#2a2338" }, 6).ball(0.035, { at: [0, deck + 0.14, 0.085], color: "#ff3df0", glow: 3 }, 8).cyl(0.006, 0.006, 0.22, { at: [0.09, deck, -0.08], color: "#ddd" }, 5);
      break;
    case "pay_orbital_strike":
    case "pay_lattice_warhead":
      b.cyl(0.07, 0.07, 0.3, { at: [0, deck, 0], color: HULL }, 10).cyl(0.07, 0.005, 0.14, { at: [0, deck + 0.3, 0], color: d.payload === "pay_lattice_warhead" ? "#b45cff" : "#ff4a3d", glow: 0.9 }, 10);
      break;
    default: {
      const w = WEAPON[d.payload] ?? WEAPON.pay_sidearm!;
      const x0 = walker ? 0.175 : 0, y = walker ? 0.25 : deck + 0.05;
      if (!walker) b.cyl(0.1, 0.075, 0.09, { at: [0, deck, -0.02], color: HULL }, 10).cyl(0.102, 0.102, 0.02, { at: [0, deck, -0.02], color }, 10);
      for (let i = 0; i < w.barrels; i++) {
        const x = x0 + (i - (w.barrels - 1) / 2) * 0.05;
        b.cyl(0.02, 0.017, w.len + 0.08, { at: [x, y, 0], rot: [PI / 2, 0, 0], color: DARK }, 8).ball(0.024, { at: [x, y, w.len + 0.09], color: w.color, glow: 2.2 }, 8);
      }
    }
  }
  return b.build();
}

/** Remnant units: broken glass that holds formation. Uses the glass material. */
export function remnantModel(name: string): THREE.BufferGeometry {
  const b = new Builder();
  const n = /hive|warden|titan|spire/i.test(name) ? 11 : 7;
  b.gem(0.13, { at: [0, 0.36, 0], scale: [0.8, 1.5, 0.8], color: "#e9d8ff", glow: 0.6 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2, r = 0.2 + (i % 2) * 0.07;
    b.gem(0.075, { at: [Math.cos(a) * r, 0.3 + ((i * 7) % 5) * 0.055, Math.sin(a) * r], rot: [a, i, 0.6], scale: [0.45, 1.9, 0.45], color: "#8ad8ff" });
  }
  return b.build();
}

// ------------------------------------------------------------------ settlements

interface Style { wall: string; wall2: string; glass: string; form: (b: Builder, x: number, z: number, h: number, r: number, i: number, s: Style, color: string) => void }

const tower = (sides: number) => (b: Builder, x: number, z: number, h: number, r: number, i: number, s: Style, color: string) => {
  b.cyl(r, r * 0.86, h, { at: [x, 0.05, z], rot: [0, i, 0], color: i % 3 ? s.wall : s.wall2 }, sides);
  for (let k = 1; k * 0.1 < h - 0.03; k++) b.cyl(r * 1.02, r * 1.0, 0.022, { at: [x, 0.05 + k * 0.1, z], rot: [0, i, 0], color: s.glass, glow: 1.1 }, sides);
  b.cyl(r * 0.9, r * 0.5, 0.035, { at: [x, 0.05 + h, z], rot: [0, i, 0], color, glow: 0.25 }, sides);
};

const STYLES: Record<string, Style> = {
  // Soft terracotta domes around one tall quiet tower.
  anthropic: { wall: "#f6e6d2", wall2: "#e8b896", glass: "#ffd9a8", form: (b, x, z, h, r, i, s, color) => {
    if (i === 0) { b.cyl(r * 0.75, r * 0.55, h, { at: [x, 0.05, z], color: s.wall }, 16).dome(r * 0.62, { at: [x, 0.05 + h, z], scale: [1, 1.5, 1], color, glow: 0.25 }); for (let k = 1; k < 5; k++) b.cyl(r * 0.76, r * 0.74, 0.02, { at: [x, 0.05 + (h * k) / 5, z], color: s.glass, glow: 1.2 }, 16); return; }
    b.cyl(r, r, h * 0.45, { at: [x, 0.05, z], color: i % 2 ? s.wall : s.wall2 }, 16).dome(r, { at: [x, 0.05 + h * 0.45, z], scale: [1, 0.95, 1], color: i % 3 === 1 ? color : s.wall, glow: i % 3 === 1 ? 0.15 : 0 }).cyl(r * 1.02, r * 1.02, 0.025, { at: [x, 0.05 + h * 0.3, z], color: s.glass, glow: 1.2 }, 16);
  } },
  // White hexagonal spires banded in green light.
  openai: { wall: "#f4f7f5", wall2: "#cfe3da", glass: "#38ffc0", form: tower(6) },
  // Stacked discs and spheres, like pieces left on a board.
  deepmind: { wall: "#f2f6ff", wall2: "#26314f", glass: "#8fc2ff", form: (b, x, z, h, r, i, s, color) => {
    if (i && i % 3 === 0) { b.cyl(r * 0.5, r * 0.4, h * 0.4, { at: [x, 0.05, z], color: s.wall2 }, 12).ball(r, { at: [x, 0.05 + h * 0.4 + r * 0.8, z], color: i % 2 ? s.wall : color, glow: 0.12 }); return; }
    const n = Math.max(2, Math.round(h / 0.085));
    for (let k = 0; k < n; k++) b.cyl(r * (1 - k * 0.045), r * (1 - k * 0.045), 0.055, { at: [x, 0.05 + k * 0.085, z], color: k % 2 ? s.wall2 : s.wall }, 16).cyl(r * 0.8 * (1 - k * 0.045), r * 0.8 * (1 - k * 0.045), 0.03, { at: [x, 0.105 + k * 0.085, z], color: s.glass, glow: 1.3 }, 12);
    b.ball(r * 0.42, { at: [x, 0.08 + n * 0.085, z], color, glow: 0.8 }, 10);
  } },
  // Glass slabs threaded by a great blue loop.
  meta: { wall: "#eaf1ff", wall2: "#9fc0f5", glass: "#5fb4ff", form: (b, x, z, h, r, i, s, color) => {
    if (i === 0) { for (const d of [-0.115, 0.115]) b.ring(0.115, 0.032, { at: [x + d * 0.72, 0.42, z - d * 0.72], rot: [0, PI / 4, 0], color, glow: 0.75 }); b.cyl(0.05, 0.035, 0.27, { at: [x, 0.05, z], color: s.wall }, 10); return; }
    b.box(r * 1.5, h, r * 0.95, { at: [x, 0.05, z], rot: [0, (i % 2) * 0.5, 0], color: i % 2 ? s.wall : s.wall2 }).box(r * 1.52, h * 0.7, r * 0.5, { at: [x, 0.05 + h * 0.12, z], rot: [0, (i % 2) * 0.5, 0], color: s.glass, glow: 0.8 });
  } },
  // Four-square office blocks in four bright panes.
  microsoft: { wall: "#f3f6fa", wall2: "#c8d6e6", glass: "#7fdcff", form: (b, x, z, h, r, i, s) => {
    const pane = ["#ff5a36", "#86d11c", "#18b4ff", "#ffc31a"][i % 4]!;
    b.box(r * 1.6, h, r * 1.6, { at: [x, 0.05, z], color: i % 3 ? s.wall : s.wall2 }).box(r * 1.64, 0.05, r * 1.64, { at: [x, 0.05 + h * 0.86, z], color: pane, glow: 0.55 });
    for (let k = 1; k * 0.09 < h * 0.8; k++) b.box(r * 1.63, 0.025, r * 1.63, { at: [x, 0.04 + k * 0.09, z], color: s.glass, glow: 0.9 });
  } },
  // A cheerful cluster of round yellow huts.
  huggingface: { wall: "#ffd83d", wall2: "#ffb01f", glass: "#fff6c9", form: (b, x, z, h, r, i, s, color) => {
    b.ball(r * 1.12, { at: [x, 0.07 + h * 0.3, z], scale: [1, 0.55 + h, 1], color: i % 2 ? s.wall : s.wall2, glow: 0.3 }).cyl(r * 0.3, r * 0.3, r * 2.26, { at: [x, 0.08 + h * 0.3, z - r * 1.13], rot: [PI / 2, 0, 0], color: s.glass, glow: 1.3 }, 10);
    if (i % 3 === 0) b.cyl(0.012, 0.012, 0.14, { at: [x, 0.05 + h * 0.95 + r * 0.4, z], color: "#fff" }, 5).ball(0.032, { at: [x, 0.2 + h * 0.95 + r * 0.4, z], color: "#ff6b3d", glow: 0.7 }, 8);
    void color;
  } },
  // Black monoliths edged in white light, and a rocket.
  xai: { wall: "#262a33", wall2: "#454b58", glass: "#ffffff", form: (b, x, z, h, r, i, s, color) => {
    if (i === 0) { b.cyl(0.055, 0.055, 0.42, { at: [x, 0.1, z], color: "#f1f3f6" }, 14).cyl(0.055, 0.004, 0.15, { at: [x, 0.52, z], color: "#f1f3f6" }, 14).cyl(0.057, 0.057, 0.03, { at: [x, 0.4, z], color: "#ff4a26", glow: 0.7 }, 14); for (const a of [0, PI / 2, PI, PI * 1.5]) b.box(0.012, 0.14, 0.06, { at: [x + Math.cos(a) * 0.07, 0.07, z + Math.sin(a) * 0.07], rot: [0, -a + PI / 2, 0], color: "#262a33" }); b.box(0.03, 0.5, 0.03, { at: [x - 0.11, 0.05, z], color: "#ff4a26", glow: 0.15 }); return; }
    b.cyl(r, r * 0.8, h * 1.15, { at: [x, 0.05, z], rot: [0, PI / 4, 0], color: i % 2 ? s.wall : s.wall2 }, 4).box(0.018, h * 1.05, 0.018, { at: [x, 0.05, z + r * 0.68], rot: [-0.05, 0, 0], color: s.glass, glow: 1.5 }).cyl(r * 0.82, r * 0.82, 0.02, { at: [x, 0.05 + h * 1.15, z], rot: [0, PI / 4, 0], color, glow: 0.9 }, 4);
  } },
};
const PLAIN: Style = { wall: "#eef0f2", wall2: "#c3c9d2", glass: "#ffe9b0", form: tower(8) };

export const settlementTier = (size: number) => (size < 3 ? 1 : size < 6 ? 2 : size < 10 ? 3 : size < 15 ? 4 : 5);

/** A settlement: a lit plinth in the faction's color with buildings in that faction's style. */
export function settlementModel(faction: string, color: string, tier: number, walls: boolean): THREE.BufferGeometry {
  const b = new Builder();
  const s = STYLES[faction] ?? PLAIN;
  const R = 0.35 + tier * 0.03;
  b.cyl(R + 0.05, R + 0.02, 0.05, { color: "#3a3644" }, 32).cyl(R, R, 0.012, { at: [0, 0.05, 0], color: "#b3a797" }, 32);
  b.ring(R + 0.02, 0.022, { at: [0, 0.055, 0], rot: [PI / 2, 0, 0], color, glow: 1 });
  const n = [6, 10, 14, 19, 25][tier - 1]!;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const r = i === 0 ? 0 : 0.14 + (R - 0.205) * Math.sqrt(t);
    const a = i * 2.39996 + 0.6;
    const h = (0.25 + tier * 0.095) * (1 - t * 0.58) * (0.8 + ((i * 37) % 10) * 0.045);
    s.form(b, Math.cos(a) * r, Math.sin(a) * r, i === 0 ? h * 1.3 : h, i === 0 ? 0.11 : 0.09 - t * 0.022, i, s, color);
  }
  if (walls) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.box(0.045, 0.13, 0.045, { at: [Math.cos(a) * (R + 0.03), 0, Math.sin(a) * (R + 0.03)], color: "#cfd3dd" }).box(0.05, 0.02, 0.05, { at: [Math.cos(a) * (R + 0.03), 0.13, Math.sin(a) * (R + 0.03)], color, glow: 1 });
  }
  return b.build();
}

// ------------------------------------------------------------------ things on tiles

const MODELS: Record<string, (b: Builder) => void> = {
  // resource markers: the brightest things on the ground
  res_nutrients: (b) => {
    const c = YIELD_COLORS.nutrients;
    for (const [x, z, h] of [[0, 0, 0.2], [0.09, 0.05, 0.13], [-0.08, 0.06, 0.15], [0.02, -0.1, 0.11]] as const) b.cyl(0.012, 0.008, h, { at: [x, 0, z], color: "#1f7a35" }, 6).ball(0.055, { at: [x, h + 0.02, z], scale: [1, 1.25, 1], color: c, glow: 0.75 }, 10);
  },
  res_materials: (b) => {
    const c = YIELD_COLORS.materials;
    for (const [x, z, h, r] of [[0, 0, 0.17, 0.1], [0.1, 0.04, 0.1, 0.8], [-0.09, 0.05, 0.12, -0.5], [0.01, -0.1, 0.09, 0.3]] as const) b.gem(0.075, { at: [x, h * 0.6, z], rot: [0.2 * r, r, 0.25 * r], scale: [0.8, 1 + h * 6, 0.8], color: c, glow: 0.55 });
  },
  res_power: (b) => {
    const c = YIELD_COLORS.power;
    b.cyl(0.09, 0.05, 0.06, { color: "#5b5140" }, 8).ball(0.085, { at: [0, 0.18, 0], color: c, glow: 1 }, 14).ring(0.13, 0.012, { at: [0, 0.18, 0], rot: [PI / 2.6, 0.3, 0], color: "#fff3a0", glow: 1.1 });
  },
  feat_obelisk: (b) => b.cyl(0.16, 0.13, 0.06, { color: "#2b2438" }, 6).cyl(0.085, 0.05, 0.62, { at: [0, 0.06, 0], color: "#1d1730" }, 4).cyl(0.052, 0.003, 0.12, { at: [0, 0.68, 0], color: "#c79bff", glow: 1.8 }, 4).cyl(0.088, 0.074, 0.03, { at: [0, 0.28, 0], color: "#c79bff", glow: 1.8 }, 4),
  feat_cache: (b) => b.box(0.2, 0.13, 0.15, { at: [0, 0, 0], rot: [0, 0.5, 0.1], color: "#f2ead8" }).box(0.21, 0.03, 0.16, { at: [0, 0.055, 0], rot: [0, 0.5, 0.1], color: "#ffcf3d", glow: 0.9 }).cyl(0.012, 0.035, 0.7, { at: [0, 0.13, 0], color: "#ffdf70", glow: 0.5 }, 8),
  feat_arbiterWreck: (b) => b.ring(0.3, 0.05, { at: [0, 0.12, 0], rot: [0.5, 0.4, 0], color: "#b9bfca" }, PI * 1.45).ring(0.3, 0.018, { at: [0, 0.17, 0.02], rot: [0.5, 0.4, 0], color: "#ffd27a", glow: 1 }, PI * 0.8).cyl(0.09, 0.05, 0.42, { at: [-0.1, 0.02, 0.05], rot: [0.9, 0, 0.7], color: "#8e95a3" }, 8),

  tree: (b) => b.cyl(0.013, 0.009, 0.1, { color: "#6b4229" }, 5).ball(0.07, { at: [0, 0.13, 0], scale: [1, 0.8, 1], color: "#3f8f4a" }, 7).ball(0.045, { at: [0.025, 0.185, 0.015], color: "#6dbb4d" }, 6),
  rock: (b) => b.gem(0.08, { at: [0, 0.02, 0], rot: [0.4, 0.7, 0.2], scale: [1.1, 0.9, 0.8], color: "#a48d7d" }),
  shard: (b) => b.cyl(0.035, 0.028, 0.2, { color: "#8ad8ff" }, 5).cyl(0.028, 0.001, 0.09, { at: [0, 0.2, 0], color: "#d9c2ff", glow: 0.2 }, 5),

  imp_farm: (b) => b.cyl(0.045, 0.045, 0.13, { at: [0.3, 0, -0.3], color: "#f3ead6" }, 12).dome(0.046, { at: [0.3, 0.13, -0.3], color: "#5dff6a", glow: 0.35 }, 10),
  imp_enricher: (b) => { for (const x of [-0.16, 0.02]) b.cyl(0.075, 0.075, 0.26, { at: [x, 0.02, -0.27], rot: [0, 0, 0], scale: [1, 0.25, 1], color: "#dff5e2" }, 12).dome(0.075, { at: [x, 0.08, -0.27], color: "#7dff8c", glow: 0.55 }, 12); },
  imp_mine: (b) => {
    b.cyl(0.17, 0.11, 0.05, { at: [0, 0, 0], color: "#3b2a24" }, 9);
    for (const a of [0.8, 2.37, 3.94, 5.5]) b.box(0.022, 0.36, 0.022, { at: [Math.cos(a) * 0.12, 0.02, Math.sin(a) * 0.12], rot: [-Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], color: "#ff7a2f", glow: 0.12 });
    b.box(0.07, 0.04, 0.07, { at: [0, 0.35, 0], color: "#ffd2a8" }).cyl(0.012, 0.012, 0.32, { at: [0, 0.03, 0], color: "#d7dbe4" }, 6).box(0.12, 0.07, 0.1, { at: [0.22, 0, 0.12], color: "#ff7a2f", glow: 0.15 });
  },
  imp_collector: (b) => { for (const [x, z] of [[-0.17, -0.12], [0.12, -0.12], [-0.17, 0.16], [0.12, 0.16]] as const) b.cyl(0.01, 0.01, 0.08, { at: [x, 0, z], color: "#ddd" }, 5).box(0.22, 0.014, 0.17, { at: [x, 0.09, z], rot: [0.5, 0, 0], color: "#24356e" }).box(0.2, 0.018, 0.022, { at: [x, 0.092, z], rot: [0.5, 0, 0], color: "#ffe234", glow: 1 }); },
  imp_condenser: (b) => b.cyl(0.13, 0.07, 0.24, { color: "#e6edf2" }, 14).cyl(0.07, 0.11, 0.09, { at: [0, 0.24, 0], color: "#e6edf2" }, 14).cyl(0.095, 0.095, 0.02, { at: [0, 0.325, 0], color: "#6fdcff", glow: 1.1 }, 14),
  imp_reflector: (b) => b.cyl(0.02, 0.02, 0.18, { color: "#ddd" }, 6).dome(0.17, { at: [0, 0.27, 0], rot: [2.4, 0, 0], scale: [1, 0.4, 1], color: "#fff5c4", glow: 0.3 }).ball(0.03, { at: [0, 0.33, 0.1], color: "#ffe234", glow: 2 }, 8),
  imp_deep_tap: (b) => b.cyl(0.22, 0.17, 0.08, { color: "#3a3340" }, 8).cyl(0.1, 0.05, 0.42, { at: [0, 0.08, 0], color: "#dcd3c6" }, 8).cyl(0.105, 0.095, 0.05, { at: [0, 0.16, 0], color: "#ff7a2f", glow: 1 }, 8).cyl(0.07, 0.062, 0.04, { at: [0, 0.38, 0], color: "#ffe234", glow: 1 }, 8),
  imp_bunker: (b) => b.cyl(0.24, 0.17, 0.1, { color: "#a29a90" }, 6).box(0.2, 0.025, 0.36, { at: [0, 0.045, 0], color: "#241f22" }).box(0.1, 0.05, 0.1, { at: [0, 0.1, 0], color: "#c9c1b6" }),
  imp_airstrip: (b) => { b.box(0.24, 0.02, 0.78, { color: "#3c404a" }); for (const z of [-0.3, -0.15, 0, 0.15, 0.3]) b.box(0.02, 0.006, 0.08, { at: [0, 0.02, z], color: "#ffffff", glow: 0.7 }); b.box(0.09, 0.16, 0.09, { at: [0.22, 0, -0.2], color: HULL }).box(0.1, 0.035, 0.1, { at: [0.22, 0.12, -0.2], color: GLASS, glow: 0.9 }); },
  imp_sensor: (b) => b.cyl(0.016, 0.01, 0.42, { color: "#e8e8ee" }, 6).dome(0.09, { at: [0, 0.34, 0.02], rot: [1.2, 0, 0], scale: [1, 0.45, 1], color: "#f5f5f8" }).ball(0.028, { at: [0, 0.44, 0], color: "#ff4a4a", glow: 2.2 }, 8),
  imp_spring: (b) => b.cyl(0.13, 0.13, 0.03, { color: "#9f8d78" }, 12).cyl(0.105, 0.105, 0.012, { at: [0, 0.03, 0], color: "#4fd0ff", glow: 0.7 }, 12),
  imp_tide_array: (b) => { for (const [x, z] of [[-0.18, -0.1], [0.16, -0.16], [0, 0.18]] as const) { b.cyl(0.06, 0.05, 0.05, { at: [x, -0.01, z], color: "#ffe234", glow: 0.5 }, 10).cyl(0.012, 0.012, 0.22, { at: [x, 0.04, z], color: "#fff" }, 6); for (const a of [0, 2.09, 4.19]) b.box(0.018, 0.12, 0.012, { at: [x, 0.26, z + 0.012], rot: [0, 0, a + x], color: "#fff" }); } },
  imp_kelp_bed: (b) => { for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]] as const) b.ball(0.035, { at: [x, 0.02, z], color: "#ff8a3d", glow: 0.6 }, 8); },
  imp_sea_platform: (b) => { for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) b.cyl(0.02, 0.02, 0.18, { at: [x, -0.05, z], color: "#c9ced8" }, 6); b.box(0.36, 0.04, 0.36, { at: [0, 0.12, 0], color: "#ff7a2f", glow: 0.12 }).box(0.12, 0.1, 0.14, { at: [-0.08, 0.16, 0.05], color: HULL }).cyl(0.04, 0.015, 0.24, { at: [0.09, 0.16, -0.05], color: "#ffd2a8" }, 5); },
  landmark: (b) => b.cyl(0.05, 0.012, 0.5, { at: [0, 0, 0], color: "#ffe9b8", glow: 0.25 }, 4).gem(0.055, { at: [0, 0.6, 0], scale: [1, 1.5, 1], color: "#ffd34d", glow: 1.8 }).ring(0.1, 0.01, { at: [0, 0.6, 0], rot: [PI / 2, 0, 0], color: "#fff0b0", glow: 1.4 }),
  // rail: a lit beam on pylons, unit length along +z from the origin
  rail: (b) => b.box(0.05, 0.03, 1, { at: [0, 0.11, 0.5], color: "#dfe6f2" }).box(0.018, 0.012, 1, { at: [0, 0.142, 0.5], color: "#7fe9ff", glow: 1.2 }),
  pylon: (b) => b.cyl(0.035, 0.022, 0.12, { color: "#aab1c0" }, 6),
};

const built = new Map<string, THREE.BufferGeometry>();
export function tileModel(id: string): THREE.BufferGeometry | null {
  const make = MODELS[id];
  if (!make) return null;
  let g = built.get(id);
  if (!g) { const b = new Builder(); make(b); g = b.build(); built.set(id, g); }
  return g;
}
export const TILE_IMPROVEMENTS = Object.keys(MODELS).filter((k) => k.startsWith("imp_"));
