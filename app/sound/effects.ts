import { motif } from "./music";
import { bell, drum, hiss, horn, hz, pad, tone, type Rig } from "./synth";

/** One short sound per thing that happens. */
export const EFFECTS = {
  click: (r: Rig, t: number) => { tone(r, t, 1500, { to: 900, d: 0.035, gain: 0.05 }); hiss(r, t, 4200, { d: 0.012, gain: 0.05 }); },
  open: (r: Rig, t: number) => { hiss(r, t, 500, { to: 2600, q: 1.2, a: 0.05, d: 0.16, gain: 0.05, wet: 0.3 }); tone(r, t, hz(67), { type: "triangle", d: 0.22, gain: 0.05, wet: 0.5 }); tone(r, t + 0.06, hz(74), { type: "triangle", d: 0.3, gain: 0.055, wet: 0.6 }); },
  close: (r: Rig, t: number) => { hiss(r, t, 2200, { to: 420, q: 1.2, a: 0.02, d: 0.14, gain: 0.045, wet: 0.2 }); tone(r, t, hz(67), { type: "triangle", d: 0.18, gain: 0.04, wet: 0.4 }); },
  /** A unit wakes: a small servo and a chirp. */
  select: (r: Rig, t: number) => { tone(r, t, 190, { type: "sawtooth", to: 310, slide: 0.08, d: 0.09, gain: 0.035, cut: 1400 }); bell(r, t + 0.05, hz(81), { ratio: 2, bite: 0.5, d: 0.16, gain: 0.05, wet: 0.3 }); },
  move: (r: Rig, t: number) => { for (let i = 0; i < 3; i++) { hiss(r, t + i * 0.1, 260 + i * 30, { kind: "lowpass", d: 0.07, gain: 0.2 - i * 0.03, wet: 0.1 }); tone(r, t + i * 0.1, 74, { d: 0.07, gain: 0.12 }); } tone(r, t, 92, { type: "sawtooth", to: 128, slide: 0.2, a: 0.03, d: 0.3, gain: 0.045, cut: 520 }); },
  order: (r: Rig, t: number) => { bell(r, t, hz(74), { ratio: 2, bite: 0.6, d: 0.14, gain: 0.07, wet: 0.3 }); bell(r, t + 0.075, hz(79), { ratio: 2, bite: 0.6, d: 0.24, gain: 0.07, wet: 0.4 }); },
  error: (r: Rig, t: number) => { for (const i of [0, 0.11]) tone(r, t + i, 146, { type: "square", d: 0.08, gain: 0.05, cut: 700 }); },
  /** Machines digging in. */
  work: (r: Rig, t: number) => { for (let i = 0; i < 4; i++) { hiss(r, t + i * 0.085, 900 + (i % 2) * 500, { q: 3, d: 0.06, gain: 0.12, wet: 0.2 }); bell(r, t + i * 0.085, 210 + (i % 2) * 60, { ratio: 1.41, bite: 2.2, d: 0.09, gain: 0.05, wet: 0.3 }); } },
  build: (r: Rig, t: number) => { for (const [i, f] of [[0, 520], [0.13, 610]] as const) bell(r, t + i, f, { ratio: 1.41, bite: 2.6, d: 0.2, gain: 0.07, wet: 0.5 }); [67, 71, 74].forEach((n, i) => bell(r, t + 0.28 + i * 0.045, hz(n), { ratio: 2, bite: 0.6, d: 1, gain: 0.06, wet: 0.7, pan: (i - 1) * 0.3 })); },
  found: (r: Rig, t: number) => { drum(r, t, 42, 0.5, 0.9); hiss(r, t, 300, { to: 90, kind: "lowpass", d: 0.9, gain: 0.22, wet: 0.5 }); horn(r, t + 0.12, [50, 57, 62], 0.5, 0.032, 1500); horn(r, t + 0.62, [55, 62, 66], 0.7, 0.034, 2000); [86, 90, 93].forEach((n, i) => bell(r, t + 0.7 + i * 0.09, hz(n), { ratio: 3.5, bite: 0.7, d: 1.4, gain: 0.03, wet: 0.9, pan: (i - 1) * 0.5 })); },
  landmark: (r: Rig, t: number) => { drum(r, t, 44, 0.45, 1); ([[0, [50, 57, 62]], [0.32, [53, 60, 65]], [0.64, [57, 62, 66, 69]]] as const).forEach(([d, n]) => horn(r, t + d, [...n], d === 0.64 ? 1 : 0.18, 0.03, 2200)); drum(r, t + 0.64, 40, 0.5, 1.2); for (let i = 0; i < 9; i++) bell(r, t + 0.75 + i * 0.06, hz(74 + [0, 4, 7, 12, 16, 19, 24, 19, 28][i]!), { ratio: 3.5, bite: 0.6, d: 1.3, gain: 0.022, wet: 1, pan: Math.sin(i) * 0.7 }); },
  research: (r: Rig, t: number) => { [62, 66, 69, 73, 76, 81].forEach((n, i) => bell(r, t + i * 0.075, hz(n + 12), { ratio: 3.5, bite: 0.8, d: 1.3 - i * 0.08, gain: 0.05, wet: 0.9, pan: (i - 2.5) * 0.2 })); pad(r, t, [50, 57, 66, 73], 0.8, 0.03, 1800, 0.35, 1.6); },
  /** The research chime, with the whole orchestra under it. */
  breakthrough: (r: Rig, t: number) => { hiss(r, t, 260, { to: 3200, q: 0.8, a: 0.42, d: 0.12, gain: 0.09, wet: 0.7 }); [57, 62, 66, 69].forEach((n, i) => tone(r, t + i * 0.09, hz(n), { type: "triangle", a: 0.05, d: 0.5, gain: 0.05, wet: 0.7 })); drum(r, t + 0.5, 40, 0.6, 1.4); horn(r, t + 0.5, [50, 57, 62, 66], 0.42, 0.03, 2400); horn(r, t + 1, [55, 62, 67, 71], 0.42, 0.03, 2600); drum(r, t + 1.5, 38, 0.55, 1.6); horn(r, t + 1.5, [57, 64, 69, 73, 76], 1.5, 0.028, 3000); for (let i = 0; i < 14; i++) bell(r, t + 0.55 + i * 0.075, hz(74 + [0, 4, 7, 11, 12, 16, 19, 23, 24, 28, 24, 31, 28, 36][i]!), { ratio: 3.5, bite: 0.7, d: 1.6, gain: 0.026, wet: 1, pan: Math.sin(i * 1.3) * 0.8 }); },
  mastery: (r: Rig, t: number) => { ([[0, [50, 57, 62]], [0.3, [52, 59, 64]], [0.6, [54, 61, 66]], [0.95, [57, 64, 69, 73]], [1.6, [62, 69, 74, 78, 81]]] as const).forEach(([d, n], i) => { horn(r, t + d, [...n], i === 4 ? 2.4 : 0.24, 0.03, 2800); drum(r, t + d, i === 4 ? 36 : 46, 0.45, i === 4 ? 1.8 : 0.6); }); pad(r, t + 1.6, [50, 62, 69, 78], 2.2, 0.05, 2600, 0.3, 2); for (let i = 0; i < 20; i++) bell(r, t + 1.7 + i * 0.07, hz(74 + ((i * 7) % 31)), { ratio: 3.5, bite: 0.6, d: 1.6, gain: 0.02, wet: 1, pan: Math.cos(i * 2) * 0.85 }); },
  /** A charge, a held breath, then it lands. */
  power: (r: Rig, t: number) => { tone(r, t, hz(38), { type: "sawtooth", to: hz(62), slide: 0.42, a: 0.05, d: 0.5, gain: 0.07, cut: 1800, wet: 0.4 }); hiss(r, t, 200, { to: 5200, q: 1.4, a: 0.4, d: 0.1, gain: 0.13, wet: 0.4 }); drum(r, t + 0.55, 34, 0.75, 1.3); hiss(r, t + 0.55, 2600, { to: 70, kind: "lowpass", d: 1, gain: 0.32, wet: 0.6 }); [62, 69, 74, 81].forEach((n, i) => bell(r, t + 0.58 + i * 0.05, hz(n), { ratio: 2.76, bite: 1, d: 1.5, gain: 0.05, wet: 0.9, pan: (i - 1.5) * 0.4 })); },
  /** A light coming on. */
  spark: (r: Rig, t: number) => { tone(r, t, hz(88), { type: "triangle", to: hz(100), slide: 0.06, d: 0.1, gain: 0.05, wet: 0.4 }); [81, 88, 93].forEach((n, i) => bell(r, t + 0.07 + i * 0.05, hz(n), { ratio: 3.5, bite: 0.9, d: 0.9, gain: 0.05, wet: 0.8, pan: (i - 1) * 0.3 })); },
  /** Someone clears their throat and starts a story. */
  incident: (r: Rig, t: number) => { pad(r, t, [50, 57, 60, 65], 1, 0.045, 1300, 0.25, 1.6); [69, 72, 76, 74].forEach((n, i) => bell(r, t + 0.1 + i * 0.16, hz(n), { ratio: 2, bite: 0.5, d: 1, gain: 0.055, wet: 0.7, pan: (i - 1.5) * 0.2 })); },
  treaty: (r: Rig, t: number) => { pad(r, t, [48, 55, 64, 71], 0.9, 0.05, 1500, 0.2, 1.7); [72, 76, 79, 84].forEach((n, i) => bell(r, t + 0.1 + i * 0.12, hz(n), { ratio: 2, bite: 0.5, d: 1.4, gain: 0.055, wet: 0.8 })); },
  refuse: (r: Rig, t: number) => { [67, 63].forEach((n, i) => tone(r, t + i * 0.17, hz(n), { type: "triangle", d: 0.4, gain: 0.09, wet: 0.5 })); },
  war: (r: Rig, t: number) => { [0, 0.24, 0.48, 0.6, 0.72].forEach((d, i) => drum(r, t + d, i < 3 ? 46 : 60, i < 3 ? 0.55 : 0.3, 0.7)); horn(r, t + 0.05, [38, 45, 50, 51], 0.95, 0.034, 900); horn(r, t + 0.95, [37, 44, 49, 56], 0.8, 0.036, 1300); },
  peace: (r: Rig, t: number) => { horn(r, t, [48, 55, 60], 0.5, 0.024, 900); horn(r, t + 0.5, [53, 57, 60], 0.9, 0.026, 1200); bell(r, t + 0.6, hz(84), { ratio: 2, bite: 0.5, d: 1.8, gain: 0.05, wet: 0.9 }); },
  /** Beams, then a blast. */
  combat: (r: Rig, t: number) => { for (let i = 0; i < 3; i++) tone(r, t + i * 0.1, 1700 - i * 180, { type: "sawtooth", to: 190, d: 0.13, gain: 0.07, cut: 4200, wet: 0.35, pan: (i - 1) * 0.45 }); hiss(r, t + 0.3, 1900, { to: 80, kind: "lowpass", d: 0.8, gain: 0.36, wet: 0.45 }); tone(r, t + 0.3, 130, { to: 34, slide: 0.35, d: 0.6, gain: 0.28 }); for (let i = 0; i < 6; i++) hiss(r, t + 0.42 + Math.random() * 0.6, 2600 + Math.random() * 2600, { q: 6, d: 0.04, gain: 0.07, wet: 0.5, pan: Math.random() * 1.4 - 0.7 }); },
  win: (r: Rig, t: number) => { horn(r, t, [57, 62], 0.12, 0.03, 1700); horn(r, t + 0.18, [62, 66, 69], 0.4, 0.034, 2200); },
  lose: (r: Rig, t: number) => { horn(r, t, [57, 60], 0.18, 0.028, 900); horn(r, t + 0.28, [50, 56], 0.5, 0.03, 700); },
  alert: (r: Rig, t: number) => { for (const [d, n] of [[0, 76], [0.16, 72], [0.32, 76]] as const) bell(r, t + d, hz(n), { ratio: 1.5, bite: 0.9, d: 0.4, gain: 0.08, wet: 0.5 }); },
  endTurn: (r: Rig, t: number) => { tone(r, t, hz(45), { a: 0.01, d: 0.7, gain: 0.17, wet: 0.3 }); hiss(r, t, 320, { to: 1700, q: 0.9, a: 0.18, d: 0.4, gain: 0.05, wet: 0.5 }); bell(r, t + 0.02, hz(69), { ratio: 2, bite: 0.4, d: 0.7, gain: 0.05, wet: 0.6 }); },
  /** A gavel. */
  vote: (r: Rig, t: number) => { for (const d of [0, 0.2]) { tone(r, t + d, 420, { to: 190, slide: 0.04, d: 0.09, gain: 0.3, wet: 0.5 }); hiss(r, t + d, 1500, { q: 1.5, d: 0.03, gain: 0.25, wet: 0.5 }); } },
  credits: (r: Rig, t: number) => { [88, 93].forEach((n, i) => bell(r, t + i * 0.08, hz(n), { ratio: 2.76, bite: 0.6, d: 0.5, gain: 0.05, wet: 0.5 })); },
  victory: (r: Rig, t: number) => { ([[0, [50, 57, 62, 66]], [0.45, [55, 59, 62, 67]], [0.9, [57, 61, 64, 69]], [1.4, [50, 57, 62, 66, 74]]] as const).forEach(([d, n], i) => { horn(r, t + d, [...n], i === 3 ? 2.2 : 0.3, 0.028, 2400); drum(r, t + d, 44, 0.4, 0.9); }); for (let i = 0; i < 16; i++) bell(r, t + 1.5 + i * 0.09, hz(74 + [0, 4, 7, 12][i % 4]! + 12 * (Math.floor(i / 8) % 2)), { ratio: 3.5, bite: 0.6, d: 1.4, gain: 0.022, wet: 1, pan: Math.sin(i) * 0.8 }); },
  defeat: (r: Rig, t: number) => { ([[0, [50, 53, 57]], [0.8, [48, 51, 55]], [1.6, [45, 48, 52]]] as const).forEach(([d, n]) => horn(r, t + d, [...n], 0.6, 0.026, 700)); drum(r, t + 1.6, 38, 0.45, 1.6); },
} satisfies Record<string, (r: Rig, t: number) => void>;
export type Effect = keyof typeof EFFECTS;
export { motif };
