import type * as THREE from "three";
import { Builder, type P2, type V3 } from "./builder";
import { Clay, type Look } from "./sculpt";

/** Faction leaders as painted busts. Stylized on purpose: a few strong features each, in the same finish as the map's miniatures. */
export type Mood = "warm" | "calm" | "cold";

type HairStyle = "curls" | "tousled" | "crop" | "swept" | "long" | "fade" | "none";
interface Bust {
  skin: string; hair: string; eyes: string; style: HairStyle;
  /** Widths and lengths against the standard head, 1 being average. */
  wide?: number; long?: number; jaw?: number; chin?: number; nose?: number; noseWide?: number; brow?: number; cheeks?: number; lips?: number;
  /** 0 is smooth, 1 is deeply lined. */
  age?: number;
  /** How far the hairline has moved back. */
  back?: number;
  stubble?: number; beard?: boolean; lashes?: boolean;
  glasses?: "round" | "square" | "slim";
  frames?: string;
  wear: "jacket" | "crew" | "hoodie" | "suit" | "turtleneck" | "armor";
  cloth: string; under: string;
  extra?: "cyber" | "projection" | "bowtie";
}

const BUSTS: Record<string, Bust> = {
  portrait_dario_amodei: { skin: "#e3a888", hair: "#3a261c", eyes: "#5a3b26", style: "curls", wide: 1, long: 1.02, jaw: 0.98, nose: 1.1, brow: 1.1, age: 0.35, stubble: 0.12, glasses: "square", frames: "#23202a", wear: "jacket", cloth: "#5b4a4c", under: "#d97757" },
  portrait_daniela_amodei: { skin: "#eab695", hair: "#4e2f20", eyes: "#6b4a2e", style: "long", wide: 0.96, long: 0.94, jaw: 0.86, chin: 0.82, nose: 0.72, noseWide: 0.8, brow: 0.7, cheeks: 1.15, lips: 1.25, age: 0.1, lashes: true, wear: "suit", cloth: "#d97757", under: "#f4e4cf" },
  portrait_sam_altman: { skin: "#ecb898", hair: "#6b4a30", eyes: "#5f8f86", style: "tousled", wide: 0.94, long: 1.03, jaw: 0.9, chin: 1, nose: 0.98, brow: 0.9, age: 0.25, wear: "crew", cloth: "#10a37f", under: "#d5e6dc" },
  portrait_demis_hassabis: { skin: "#d99d7a", hair: "#2a211e", eyes: "#4a3222", style: "crop", back: 0.55, wide: 0.99, long: 1.02, jaw: 0.95, nose: 1.08, noseWide: 1.1, brow: 1.1, age: 0.35, stubble: 0.28, glasses: "round", frames: "#1f2b4a", wear: "turtleneck", cloth: "#24304f", under: "#4285f4" },
  portrait_mark_zuckerberg: { skin: "#eebfa4", hair: "#7a5334", eyes: "#6f93a8", style: "curls", wide: 0.94, long: 1.06, jaw: 0.94, chin: 0.95, nose: 1.02, brow: 0.6, age: 0.12, wear: "crew", cloth: "#2b3550", under: "#0866ff", extra: "projection" },
  portrait_yann_lecun: { skin: "#e5a88c", hair: "#c9c6c4", eyes: "#4d5f6e", style: "swept", back: 0.35, wide: 1.06, long: 0.98, jaw: 1.08, nose: 1.12, noseWide: 1.15, brow: 1, cheeks: 1.2, age: 0.8, glasses: "slim", frames: "#3a3f4c", wear: "suit", cloth: "#33415f", under: "#f3f6fd", extra: "bowtie" },
  portrait_satya_nadella: { skin: "#a96f4c", hair: "#54463f", eyes: "#2d1c12", style: "none", wide: 0.97, long: 1.05, jaw: 0.95, nose: 1.08, noseWide: 1.1, brow: 0.95, age: 0.55, stubble: 0.34, glasses: "square", frames: "#20242e", wear: "suit", cloth: "#27507a", under: "#eef4fa" },
  portrait_mustafa_suleyman: { skin: "#c08660", hair: "#1f1815", eyes: "#3a2517", style: "fade", wide: 0.97, long: 1.03, jaw: 1, nose: 1.1, noseWide: 1.05, brow: 1.2, age: 0.25, beard: true, wear: "jacket", cloth: "#2d3340", under: "#00a4ef" },
  portrait_clement_delangue: { skin: "#ebb291", hair: "#5c3b25", eyes: "#4e7391", style: "tousled", wide: 0.99, long: 1, jaw: 0.97, nose: 1.04, brow: 0.95, cheeks: 1.12, age: 0.2, stubble: 0.4, wear: "hoodie", cloth: "#ffd21e", under: "#ff7a4d" },
  portrait_elon_musk: { skin: "#e6ae90", hair: "#33241c", eyes: "#5d7a72", style: "swept", wide: 1.08, long: 1.02, jaw: 1.14, chin: 1.15, nose: 1.0, brow: 0.9, age: 0.45, wear: "armor", cloth: "#2b2e38", under: "#aeb3be", extra: "cyber" },
};
export const LEADERS = Object.keys(BUSTS);

/** Center and radius of an eye. */
export const EYE: V3 = [0.0705, 0.012, 0.1485];
const R = 0.0325;

/** Pieces that move on their own. */
export interface LeaderParts { body: THREE.BufferGeometry; head: THREE.BufferGeometry; hair: THREE.BufferGeometry; eyes: [THREE.BufferGeometry, THREE.BufferGeometry]; lid: THREE.BufferGeometry; eyeAt: V3; ghost: boolean; /** Which way they turn: 1 shows their right cheek. */ side: 1 | -1 }

const mix = (a: string, b: string, t: number) => { const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return "#" + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0")).join(""); };
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** A line through a few control points, softly curved. */
const curve = (p: V3[], n: number): V3[] => Array.from({ length: n + 1 }, (_, i) => {
  const q = (i / n) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(q)), t = q - k, a = p[Math.max(0, k - 1)]!, b = p[k]!, c = p[k + 1]!, d = p[Math.min(p.length - 1, k + 2)]!;
  return [0, 1, 2].map((j) => 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * t + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * t * t + (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * t * t * t)) as V3;
});
/** Thick in the middle, thin at both ends. */
const spindle = (r: number, end = 0.25) => (t: number) => r * (end + (1 - end) * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)));
/** Thins toward the tip. */
const taper = (r: number, tip = 0.3) => (t: number) => r * (tip + (1 - tip) * Math.pow(1 - t, 0.6)) * Math.min(1, 0.72 + t * 1.4);

function head(b: Bust, mood: Mood): Clay {
  const w = b.wide ?? 1, l = b.long ?? 1, jaw = b.jaw ?? 1, age = b.age ?? 0.2, S = b.skin, blush = mix(S, "#d8503c", 0.36), deep = mix(S, "#6e2b20", 0.5);
  const smile = mood === "warm" ? 0.0125 : mood === "cold" ? -0.0075 : 0.0035, cold = mood === "cold", warm = mood === "warm";
  const c = new Clay(), M = (o: Partial<Look> = {}): Look => ({ color: S, mirror: true, k: 0.03, ...o }), O = (o: Partial<Look> = {}): Look => ({ color: S, k: 0.05, ...o });
  // skull, face, jaw, chin
  c.egg([0, 0.085 * l, -0.035], [0.176 * w, 0.19 * l, 0.212], O());
  c.egg([0, -0.02, 0.048], [0.142 * w, 0.18 * l, 0.142], O({ k: 0.08 }));
  c.egg([0, -0.142 * l, 0.04], [0.118 * w * jaw, 0.085, 0.112], O({ k: 0.06 }));
  c.stroke([0.112 * w * jaw, -0.115 * l, -0.012], [0.03, -0.215 * l, 0.112], 0.022, 0.026, M({ k: 0.05 }));
  c.egg([0, -0.21 * l, 0.128], [0.04 * (b.chin ?? 1), 0.029 * (b.chin ?? 1), 0.031], O({ k: 0.045 }));
  c.egg([0.094 * w, -0.034 + (warm ? 0.008 : 0), 0.118], [0.036, 0.026 * (b.cheeks ?? 1), 0.036 * (b.cheeks ?? 1)], M({ k: 0.05 }));
  c.egg([0, -0.125 * l, 0.135], [0.055, 0.047, 0.048], O({ k: 0.05 }));
  // temples and hollows under the cheekbones
  c.carve([0.205 * w, 0.07, 0.12], [0.045, 0.06, 0.05], M({ k: 0.05 }));
  if (!b.lashes) c.carve([0.18 * w, -0.115, 0.135], [0.045, 0.05, 0.05], M({ k: 0.06 }));
  // brow ridge and eye sockets
  c.stroke([0.028, 0.056, 0.174], [0.112 * w, 0.06, 0.134], 0.018 * (b.lashes ? 0.62 : 1), b.lashes ? 0.009 : 0.014, M({ k: 0.035 }));
  c.carve([0.07, 0.01, 0.203], [0.044, 0.027, 0.036], M({ k: 0.032 }));
  // nose: bridge, tip, wings, nostrils
  const n = b.nose ?? 1, nw = b.noseWide ?? 1, nz = 0.196 + 0.028 * n;
  c.path(curve([[0, 0.046, 0.174], [0, 0.0, 0.19 + 0.006 * n], [0, -0.058, nz - 0.001]], 6), (t) => (0.0125 + 0.0045 * t) * nw, O({ k: 0.026 }));
  c.egg([0, -0.066, nz], [0.0205 * nw, 0.0185, 0.0195], O({ k: 0.014, color: mix(S, blush, 0.3) }));
  c.egg([0.0245 * nw, -0.073, nz - 0.021], [0.0142, 0.0132, 0.0185], M({ k: 0.011, color: mix(S, blush, 0.25) }));
  c.carve([0.0125 * nw, -0.087, nz - 0.011], [0.0068, 0.0065, 0.0095], M({ k: 0.006, color: mix(deep, "#2a100c", 0.4), stain: 0.8 }));
  c.groove([0, -0.092, nz - 0.02], [0, -0.108 * l, 0.196], 0.0035, 0.0045, O({ k: 0.012 }));
  // lids: a shell over each eye, open between two slanted edges
  const E = EYE, L = R + 0.005, open = warm ? 0.0108 : cold ? 0.0082 : 0.0112, tilt = cold ? 0.14 : -0.04, low = warm ? -0.0108 : -0.0126;
  // Lids curve down to the corners, so the eye is almond shaped.
  const arc = (edge: number, lean: number, x: number) => edge + x * lean - (edge > 0 ? 9 : -6) * x * x;
  const shell = (edge: number, lean: number, up: boolean) => (x0: number, y0: number, z0: number) => { const x = (x0 < 0 ? -x0 : x0) - E[0], y = y0 - E[1], z = z0 - E[2], cut = (y - arc(edge, lean, x)) * (up ? -1 : 1) * 0.92; return Math.max(Math.hypot(x, y, z) - L, cut) - 0.0014; };
  c.form(shell(open, tilt, true), { color: mix(S, deep, 0.16), k: 0.009 });
  c.form(shell(low, 0.05, false), { color: mix(S, deep, 0.12), k: 0.009 });
  // the dark line where lashes meet the lid
  const rim = (edge: number, lean: number, from: number, to: number, up: number) => Array.from({ length: 9 }, (_, i): V3 => { const x = from + ((to - from) * i) / 8, y = arc(edge, lean, x); return [E[0] + x, E[1] + y + up, E[2] + Math.sqrt(Math.max(0, L * L - x * x - y * y))]; });
  const lash = b.lashes ? 1.75 : 1;
  c.path(rim(open, tilt, -0.026, 0.0275 + (b.lashes ? 0.003 : 0), b.lashes ? 0.0005 : 0.0008), (t) => (0.0011 + 0.0014 * t) * lash, M({ color: b.lashes ? "#1d100c" : mix(deep, "#24120e", 0.55), k: 0.003 }));
  if (b.lashes) c.path(rim(open + 0.0015, tilt, 0.016, 0.036, 0.0015), (t) => 0.0028 * (1 - t * 0.5), M({ color: "#1d100c", k: 0.004 }));
  // crease above the lid
  c.score(rim(open + 0.0115, tilt * 0.6, -0.02, 0.026, 0.002), spindle(0.0026), M({ color: deep, k: 0.006, stain: 0.35 }));
  // mouth: two lips and the line between them, laid on the face as it curves
  const Lp = b.lips ?? 1, lip = mix(S, b.lashes ? "#b5403d" : "#a5483d", b.lashes ? 0.62 : 0.4), my = -0.134 * l, mw = 0.0475 * (warm ? 1.14 : cold ? 0.95 : 1);
  const mouth = (up: number, wide: number, lift: number) => Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1, x = t * mw * wide, e = t * t; return c.on(x, my + smile * (e - 0.35) + up * (1 - e * 0.85) - (up > 0 ? up * 0.35 * Math.exp(-e * 90) : 0), lift); });
  const upper = mouth(0.0068 * Lp, 0.97, -0.0028), lower = mouth(-0.0098 * Lp, 0.86, -0.0035), line = mouth(0, 1.02, 0.0024);
  c.path(upper, spindle(0.0066 * Lp, 0.3), O({ color: lip, k: 0.007 })).path(lower, spindle(0.0088 * Lp, 0.3), O({ color: mix(lip, S, 0.12), k: 0.008 }));
  c.score(line, spindle(0.0032, 0.5), O({ color: "#4a1a16", k: 0.004, stain: 0.85 }));
  if (warm) c.score([c.on(mw + 0.004, my + smile * 0.9 - 0.004), c.on(mw + 0.009, my + smile + 0.01)], spindle(0.0032), M({ color: deep, k: 0.008, stain: 0.3 }));
  // laugh lines, forehead lines, crow's feet, a frown
  const mark = (p: P2[], r: number, stain = 0.4) => { if (r > 0.0004) c.score(curve(p.map(([x, y]) => c.on(x, y)), 8), spindle(r), M({ color: deep, k: 0.01, stain })); };
  if (warm || age > 0.15) mark([[0.034, -0.076], [0.053, -0.1 * l], [mw + 0.014, my + smile * 0.6]], 0.0008 + age * 0.0032 + (warm ? 0.0016 : 0), 0.12 + age * 0.24);
  if (age > 0.3) { mark([[0, 0.117], [0.03, 0.12], [0.062, 0.113]], 0.0026 * age); mark([[0, 0.141], [0.026, 0.144], [0.05, 0.138]], 0.0022 * age); mark([[0.05, -0.026], [0.076, -0.032], [0.1, -0.022]], 0.0032 * age, 0.3); }
  if ((warm && age > 0.15) || age > 0.5) { mark([[0.116, 0.012], [0.134, 0.018]], 0.0024); mark([[0.115, 0.002], [0.133, -0.003]], 0.0022); }
  if (cold) mark([[0.0115, 0.05], [0.0135, 0.079]], 0.0036, 0.5);
  // ears and neck
  c.egg([0.177 * w, -0.012, -0.018], [0.016, 0.048, 0.03], M({ k: 0.014, rot: [0.18, -0.3, 0.12], color: mix(S, blush, 0.3) }));
  c.carve([0.195 * w, -0.004, -0.008], [0.011, 0.03, 0.017], M({ k: 0.012, rot: [0.18, -0.3, 0.12], color: deep, stain: 0.4 }));
  const thick = b.lashes ? 0.8 : 0.93 + (jaw - 1) * 0.6;
  c.stroke([0, -0.15, -0.045], [0, -0.42, -0.07], 0.088 * thick, (b.lashes ? 0.08 : 0.1) * thick, O({ k: 0.045 }));
  if (!b.lashes) c.stroke([0.08 * thick, -0.14, -0.04], [0.024, -0.36, 0.014], 0.017, 0.013, M({ k: 0.045 }));
  if (!b.lashes) c.egg([0, -0.296, 0.026], [0.015, 0.02, 0.016], O({ k: 0.03 }));
  // paint: warmth in the cheeks, shade where a beard grows, a cooler scalp under thin hair
  c.tint([0.098 * w, -0.05, 0.14], [0.034, 0.024, 0.05], b.lashes ? 0.7 : 0.5, M({ color: blush, k: 0.05 }));
  if (b.lashes) c.tint([E[0], E[1] + 0.024, E[2] + 0.03], [0.034, 0.011, 0.03], 0.45, M({ color: "#8a4a3c", k: 0.02 }));
  const st = b.beard ? 0.85 : b.stubble ?? 0;
  if (st) {
    const shade = mix(S, mix(b.hair, "#5c5662", 0.3), 0.75), soft = O({ color: shade, k: 0.035 });
    c.tint([0, -0.19 * l, 0.06], [0.14 * w, 0.055, 0.16], st, soft).tint([0.132 * w, -0.1, 0.02], [0.022, 0.07, 0.05], st, { ...soft, mirror: true });
    c.tint([0, -0.109 * l, 0.19], [0.046, 0.009, 0.05], st, O({ color: shade, k: 0.012 })).tint([0.062, -0.145 * l, 0.17], [0.012, 0.035, 0.05], st, { ...soft, k: 0.018, mirror: true });
  }
  if (b.style === "none" || b.style === "crop" || b.style === "fade") c.tint([0, 0.12, -0.09], [0.2, 0.15, 0.2], b.style === "none" ? 0.2 : 0.7, O({ color: mix(S, b.hair, 0.75), k: 0.06 }));
  return c;
}

/** Eyebrows: a few overlapping tufts laid along the ridge. */
function brows(face: Clay, b: Bust, mood: Mood): Clay {
  const c = new Clay(), t = b.brow ?? 1, cold = mood === "cold", warm = mood === "warm", col = mix(b.hair, "#1c1210", b.style === "swept" ? 0.12 : 0.25);
  const at = (q: number, up: number): V3 => { const x = 0.0235 + q * 0.097 * (b.wide ?? 1), y = 0.056 + Math.sin(Math.min(1, q * 1.25) * Math.PI * 0.62) * (cold ? 0.012 : 0.0165) + (cold ? -0.0125 * (1 - q) ** 1.5 : warm ? 0.0055 + 0.007 * (1 - q) : 0.003 * (1 - q)) - Math.max(0, q - 0.7) * 0.03; return face.on(x, y + up, 0.0004); };
  c.path(Array.from({ length: 9 }, (_, i) => at(i / 8, 0)), (q) => 0.0058 * t * (0.78 + 0.5 * Math.sin(Math.min(1, q * 1.5) * Math.PI * 0.5) - q * 0.95 + 0.12), { color: col, k: 0.003, mirror: true });
  for (let i = 0; i < 13; i++) { const q = (i / 13) * 0.86, o = (rnd(i) - 0.5) * 0.0045 * t; c.path([at(q, o - 0.0015 * t), at(q + 0.07, o + 0.002), at(q + 0.15, o * 0.4 + 0.0005)], (u) => 0.0034 * t * (1 - u * 0.75) * (1 - q * 0.35), { color: i % 3 ? col : mix(col, "#ffd9a8", 0.14), k: 0.0018, mirror: true }); }
  return c;
}

/** Where hair can grow, on a ball around the skull. Below zero means bare skin. */
const LINE: P2[] = [[-1, -0.62], [-0.35, -0.5], [0, -0.3], [0.22, -0.16], [0.36, 0.16], [0.52, 0.43], [0.8, 0.44], [1, 0.5]];
function rooted(u: V3, b: Bust): number {
  const z = u[2], back = b.back ?? 0; let y = 0.5;
  for (let i = 1; i < LINE.length; i++) if (z <= LINE[i]![0]) { const [z0, y0] = LINE[i - 1]!, [z1, y1] = LINE[i]!; y = y0 + ((y1 - y0) * (z - z0)) / (z1 - z0); break; }
  // a receding hairline moves back most at the temples
  const front = Math.max(0, Math.min(1, (z - 0.3) * 3)), side = Math.abs(u[0]);
  return u[1] - y - front * back * (0.22 + 0.5 * Math.sin(Math.min(1, side * 2.2) * Math.PI * 0.5) ** 2);
}

function hair(b: Bust, face: Clay): Clay | null {
  if (b.style === "none" && !b.beard) return null;
  const c = new Clay(), w = b.wide ?? 1, l = b.long ?? 1, C: V3 = [0, 0.085 * l, -0.035], Q: V3 = [0.178 * w, 0.192 * l, 0.214];
  const light = mix(b.hair, "#ffcf96", 0.2), dark = mix(b.hair, "#120a08", 0.32), tone = (i: number) => (rnd(i + 5) < 0.3 ? light : rnd(i + 9) < 0.3 ? dark : b.hair);
  const N = (v: V3): V3 => { const q = Math.hypot(...v) || 1; return [v[0] / q, v[1] / q, v[2] / q]; }, on = (u: V3, up: number): V3 => [C[0] + u[0] * (Q[0] + up), C[1] + u[1] * (Q[1] + up), C[2] + u[2] * (Q[2] + up)];
  const roots = (n: number, edge = 0) => { const out: V3[] = []; for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, u: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]; if (rooted(u, b) > edge) out.push(u); } return out; };
  /** A lock that follows the scalp and ends in a point. */
  const lock = (u: V3, flow: (u: V3) => V3, len: number, r: number, up: (t: number) => number, i: number, steps = 8, k = 0.009) => {
    const p: V3[] = []; let q = u;
    for (let s = 0; s <= steps; s++) { p.push(on(q, up(s / steps))); const f = N(flow(q)), h = len / steps; q = N([q[0] + f[0] * h, q[1] + f[1] * h, q[2] + f[2] * h]); }
    c.path(p, taper(r), { color: tone(i), k });
  };
  /** A layer over the whole scalp, thin at the hairline. */
  const cap = (up: number, bump: number, color = mix(b.hair, dark, 0.45), tuck = 0) => c.form((x, y, z) => {
    const a = (x - C[0]) / Q[0], d = (y - C[1]) / Q[1], e = (z - C[2]) / Q[2], q = Math.hypot(a, d, e) || 1, u: V3 = [a / q, d / q, e / q], edge = rooted(u, b) - tuck;
    return (q - 1) * 0.185 - up * Math.min(1, Math.max(-1.5, edge * 7)) + bump * Math.sin(x * 230 + y * 60) * Math.sin(z * 210) * Math.sin(y * 220);
  }, { color, k: 0.008 });
  const bun = (u: V3, i: number, r: number, stand: number, turn: number) => {
    // each curl is a short coil standing off the head
    const a0 = rnd(i + 2) * 6.3, t1 = N([u[2], 0.001, -u[0]]), t2: V3 = [u[1] * t1[2] - u[2] * t1[1], u[2] * t1[0] - u[0] * t1[2], u[0] * t1[1] - u[1] * t1[0]], p: V3[] = [];
    for (let s = 0; s <= 9; s++) { const t = s / 9, a = a0 + t * turn, o = on(u, stand * (0.25 + t * 0.75)), k = r * (1.1 - t * 0.45); p.push([0, 1, 2].map((j) => o[j]! + (t1[j]! * Math.cos(a) + t2[j]! * Math.sin(a)) * k) as V3); }
    c.path(p, (t) => r * 0.56 * (1 - t * 0.35), { color: tone(i), k: 0.003 });
  };
  switch (b.style) {
    case "curls": cap(0.016, 0); roots(330, -0.03).forEach((u, i) => bun(u, i, 0.0145 + rnd(i + 4) * 0.004, 0.017 + 0.028 * Math.max(0, u[1]) + rnd(i) * 0.012, 6.5)); break;
    case "tousled": {
      cap(0.016, 0);
      // from a crown at the back, forward and to one side
      const flow = (j: number) => (u: V3): V3 => { const top = Math.max(0, Math.min(1, (u[1] - 0.12) * 1.9)); return [top * (0.62 + j * 0.45), -(1 - top) * 0.9 - top * 0.05, top * (0.72 + j * 0.25) + (1 - top) * (-0.35 + j * 0.2)]; };
      for (const [n, r, k, out] of [[230, 0.0185, 0.011, 0], [330, 0.0072, 0.004, 0.0125]] as const) roots(n).sort((p, q) => p[1] - q[1]).forEach((u, i) => { const top = Math.max(0, u[1]), j = Math.sin(u[0] * 9 + u[2] * 7) * 0.5 + (rnd(i) - 0.5) * 0.7; lock(u, flow(j), 0.36 + top * 0.22 + rnd(i + 8) * 0.1, r * (0.85 + top * 0.35), (t) => 0.006 + out * Math.sin(Math.min(1, 0.2 + t) * Math.PI) + (0.008 + 0.03 * top + j * 0.007) * Math.sin((0.18 + t * 0.66) * Math.PI), i, 8, k); }); break;
    }
    case "swept": {
      cap(0.016, 0);
      const flow = (j: number) => (u: V3): V3 => { const top = Math.max(0, Math.min(1, (u[1] - 0.12) * 1.9)); return [top * (0.55 * Math.max(-0.6, Math.min(1, (u[0] + 0.3) * 6)) + j * 0.25), -(1 - top) * 0.8, -0.8 * top - (1 - top) * 0.62 + j * 0.12]; };
      for (const [n, r, k, out] of [[240, 0.0185, 0.011, 0], [340, 0.0068, 0.004, 0.0125]] as const) roots(n, -0.035).sort((p, q) => p[2] - q[2]).forEach((u, i) => { const top = Math.max(0, u[1]), front = Math.max(0, u[2]) * top, j = Math.sin(u[0] * 8 + u[2] * 6) * 0.5 + (rnd(i) - 0.5) * 0.6; lock(u, flow(j), 0.42 + top * 0.2 + rnd(i + 8) * 0.08, r * (0.85 + top * 0.35), (t) => 0.004 + out * Math.sin(Math.min(1, 0.2 + t) * Math.PI) + (0.007 + 0.022 * top + front * 0.036 + j * 0.005) * Math.sin((0.16 + t * 0.7) * Math.PI), i, 8, k); }); break;
    }
    case "crop": cap(0.0085, 0.0016, b.hair); roots(420).forEach((u, i) => lock(u, (q) => [rnd(i) - 0.5, -0.4, q[1] > 0.5 ? 0.9 : -0.2], 0.1, 0.0075, (t) => 0.0075 + 0.003 * Math.sin(t * 3), i, 3)); break;
    case "fade": cap(0.01, 0.0014, b.hair); roots(420).forEach((u, i) => { if (u[1] > 0.34) bun(u, i, 0.0095, 0.012 + Math.min(1, (u[1] - 0.34) * 3) * 0.014 + rnd(i) * 0.006, 5); }); break;
    case "long": {
      cap(0.014, 0, undefined, 0.07);
      // parted off-center, each tress falling in waves past the shoulder
      for (let i = 0; i < 190; i++) {
        const fine = i >= 76, s = i % 2 ? 1 : -1, n = fine ? 57 : 38, f = (Math.floor((fine ? i - 76 : i) / 2) + 0.5) / n, layer = fine ? 1.5 + rnd(i + 3) * 0.5 : rnd(i + 3), z = 0.84 - f * 1.72, u0 = N([0.16 + s * 0.03, Math.sqrt(Math.max(0.03, 1 - z * z)), z]), p: V3[] = [];
        const a = 0.5 - f * 1.85, X = Math.cos(a) * 0.196 * w, Z = Math.sin(a) * 0.17 - 0.035, wave = f * 6 + (s > 0 ? 0.8 : 0) + (fine ? rnd(i) * 0.5 : 0), end = -0.4 - 0.09 * Math.cos(a) - rnd(i + 1) * 0.06;
        for (let k = 0; k <= 5; k++) { const t = k / 5, g = N([u0[0] * (1 - t) + s * Math.cos(a) * t * 1.05, u0[1] * (1 - t * t) + 0.12 * t * t, u0[2] * (1 - t) + Math.sin(a) * t + 0.22 * Math.sin(t * Math.PI) * Math.max(0, 0.6 - f)]); p.push(on(g, 0.01 + 0.016 * Math.sin(t * Math.PI * 0.8) + layer * 0.008 + 0.008 * t)); }
        for (let k = 1; k <= 8; k++) { const t = k / 8, y = 0.06 + (end - 0.06) * t, sway = Math.sin(t * 8.5 + wave) * 0.016 * Math.min(1, t * 3), o = layer * 0.012 - 0.004; p.push([s * (X + o + 0.008 + sway + Math.sin(t * Math.PI * 0.62) * 0.018), y, Z + o * 0.6 + Math.cos(t * 8 + wave) * 0.009 + t * (a > -0.5 ? 0.075 : 0.02)]); }
        const r = fine ? 0.0068 : 0.0135; c.path(curve(p, 26), (t) => (r * Math.min(1, 0.8 + t * 3) + r * 0.6 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.8)) * (t > 0.78 ? 1 - ((t - 0.78) / 0.22) * 0.85 : 1), { color: tone(i), k: fine ? 0.0025 : 0.008 });
      }
    }
  }
  if (b.beard) {
    // a close layer over the jaw that thins out at its edges
    c.form((x, y, z) => {
      const d = face.at(x, y, z); if (d > 0.03) return d;
      const X = Math.abs(x), g = Math.max(y + 0.052 + (0.15 * w - X) * 0.95 - Math.max(0, 0.075 - X) * 0.55, -(y + 0.248), -(z + 0.03), (X - 0.152 * w) * 2, 1 - Math.hypot(X / 0.062, (y + 0.134 * l) / 0.034) > 0 ? 0.034 * (1 - Math.hypot(X / 0.062, (y + 0.134 * l) / 0.034)) : -1);
      return Math.max(d - 0.0052 * Math.min(1, Math.max(-1.5, -g * 70)) + 0.0011 * Math.sin(x * 260 + y * 90) * Math.sin(y * 240) * Math.sin(z * 230), g - 0.004);
    }, { color: mix(b.hair, dark, 0.4), k: 0.004 });
    for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1, t = Math.floor(i / 2) / 15, x = 0.004 + t * 0.052, y = -0.1055 * l - t * t * 0.024; c.path([face.on(s * x, y + 0.004, 0.0004), face.on(s * (x + 0.011), y - 0.0045 - t * 0.008, 0.0006)], (q) => 0.0042 * (1 - q * 0.5), { color: tone(i), k: 0.004 }); }
    // short tufts that follow the jaw, clear of the lips
    for (let i = 0; i < 900; i++) {
      const a = (rnd(i) - 0.5) * 3.3, y = -0.055 - rnd(i * 1.37 + 401) * 0.185, dir: V3 = [-Math.sin(a), 0, -Math.cos(a)], p = face.cast([Math.sin(a) * 0.4, y, 0.03 + Math.cos(a) * 0.4], dir, 0.002), x = Math.abs(p[0]);
      const line = x < 0.056 ? y > -0.162 * l : y > -0.05 - (0.155 * w - x) * 0.95; if (line || p[2] < -0.03) continue;
      const e = face.cast([Math.sin(a) * 0.4, y - 0.011, 0.03 + Math.cos(a) * 0.4], dir, 0.0058); c.path([p, e], (t) => 0.0046 * (1 - t * 0.5), { color: tone(i), k: 0.006 });
    }
  }
  return c;
}

/** Shoulders and clothes. The neck goes down into the collar. */
function clothes(b: Bust): Clay {
  const c = new Clay(), A = b.cloth, U = b.under, trim = mix(A, "#ffffff", 0.22), low = mix(A, "#000000", 0.4), slim = b.lashes ? 0.86 : 1;
  const T = (k = 0.05, col = A, o: Partial<Look> = {}): Look => ({ color: col, k, ...o }), M = (k = 0.05, col = A, o: Partial<Look> = {}): Look => ({ color: col, k, mirror: true, ...o });
  const fold = (x: number, y: number, z: number) => 0.0035 * Math.sin(Math.abs(x) * 34 + y * 52 + z * 20) * Math.sin(y * 21 - Math.abs(x) * 9);
  c.egg([0, -0.66, -0.06], [0.33 * slim, 0.24, 0.17], T(0.05, A, { rough: fold }));
  c.stroke([0.07, -0.415, -0.075], [0.29 * slim, -0.52, -0.07], 0.078, 0.092, M(0.07, A, { rough: fold }));
  c.stroke([0.31 * slim, -0.54, -0.06], [0.36 * slim, -0.85, -0.03], 0.09, 0.08, M(0.04, A, { rough: fold }));
  c.egg([0.105 * slim, -0.62, 0.055], [0.115 * slim, 0.12, 0.07], M(0.06));
  /** A band standing around the neck: radius, height, half its height, thickness, slope, and a gap at the front. */
  const band = (rad: number, y: number, tall: number, thick: number, lean: number, gap: number, look: Look) => c.form((x, py, z) => {
    const Z = z + 0.05, q = Math.abs(Math.hypot(x * 0.98, Z) - rad - (py - y) * 0.12) - thick, h = Math.abs(py - y + Z * lean) - tall, g = Z > 0 ? gap - Math.abs(x) : -1, a = Math.max(q, 0), e = Math.max(h, 0), i = Math.max(g, 0);
    return Math.hypot(a, e, i) + Math.min(0, Math.max(q, h, g)) - 0.0065;
  }, look);
  const seam = (p: P2[], r: number, look: Look) => c.score(curve(p.map(([x, y]) => c.on(x, y)), 12), () => r, look), piping = (p: P2[], r: number, look: Look) => c.path(curve(p.map(([x, y]) => c.on(x, y)), 14), () => r, look);
  const chest = () => c.egg([0, -0.475, -0.02], [0.15, 0.085, 0.105], T(0.05, A));
  switch (b.wear) {
    case "crew":
      chest(); c.ring([0, -0.383, -0.045], 0.11, 0.0155, T(0.005, trim)).ring([0, -0.366, -0.045], 0.101, 0.0075, T(0.003, U));
      c.tint([0, -0.6, 0.12], [0.6, 0.012, 0.4], 1, T(0.004, U)); c.tint([0, -0.63, 0.12], [0.6, 0.004, 0.4], 1, T(0.004, trim)); break;
    case "turtleneck":
      chest(); band(0.1, -0.352, 0.04, 0.006, 0.1, 0, T(0.012, mix(A, "#ffffff", 0.06), { rough: (x, _y, z) => 0.0016 * Math.sin(Math.atan2(x, z + 0.05) * 44) }));
      // a stole with a lit edge
      c.path(curve([[0.128, -0.395, -0.03], c.on(0.125, -0.47), c.on(0.128, -0.6), c.on(0.13, -0.79)], 10), () => 0.034, M(0.006, mix(A, U, 0.28)));
      piping([[0.093, -0.455], [0.096, -0.6], [0.098, -0.79]], 0.0048, M(0.002, U)); break;
    case "hoodie":
      chest();
      c.form((x, y, z) => { const q = Math.hypot(x * 0.92, (z + 0.075) * 1.02) - 0.158, h = y + 0.375 + (z + 0.075) * 0.32; return (Math.hypot(q * 0.95, h) - 0.049) * 0.9; }, T(0.02, A, { rough: fold }));
      c.ring([0, -0.372, -0.05], 0.108, 0.013, T(0.005, U)); seam([[0, -0.47], [0, -0.79]], 0.0035, T(0.005, low, { stain: 0.5 }));
      piping([[0.05, -0.43], [0.056, -0.52], [0.058, -0.63]], 0.006, M(0.002, "#fff7e2")); break;
    case "jacket":
      chest(); c.tint([0, -0.6, 0.16], [0.058, 0.3, 0.2], 1, T(0.004, U)); c.ring([0, -0.375, -0.045], 0.106, 0.0165, T(0.005, U));
      band(0.142, -0.378, 0.036, 0.0075, 0.22, 0.062, T(0.01, mix(A, "#ffffff", 0.08)));
      c.path(curve([[0.068, -0.4, 0.09], c.on(0.062, -0.47), c.on(0.062, -0.6), c.on(0.064, -0.79)], 12), () => 0.0115, M(0.004, trim)); seam([[0.1, -0.47], [0.2, -0.505], [0.32, -0.52]], 0.0035, M(0.006, low, { stain: 0.5 })); break;
    case "suit": {
      const V = b.lashes ? 0.075 : 0.06;
      c.egg([0, -0.5, -0.0], [0.11, 0.1, 0.1], T(0.05, A)); if (b.lashes) c.stroke([0, -0.355, -0.08], [0, -0.52, -0.01], 0.06, 0.1, T(0.03, b.skin)).stroke([0.02, -0.452, 0.066], [0.13, -0.425, 0.0], 0.007, 0.009, M(0.03, b.skin)); c.paint((x, y, z) => Math.max(Math.abs(x) - (y + 0.71) * V * 4.9, -z), T(0.008, U));
      if (b.lashes) c.paint((x, y, z) => Math.min(Math.max(Math.abs(x) - (y + 0.52) * 0.62, -z), Math.hypot(x, z + 0.05) - 0.122), T(0.008, b.skin)); break;
    }
    case "armor":
      chest(); band(0.118, -0.368, 0.026, 0.013, 0.12, 0, T(0.008, mix(A, "#ffffff", 0.1))); c.ring([0, -0.34, -0.05], 0.118, 0.0055, T(0.002, "#ff5a26"));
      c.egg([0.3, -0.49, -0.06], [0.118, 0.082, 0.125], M(0.005, U)); c.slab([0.085, -0.64, 0.075], [0.075, 0.12, 0.05], 0.03, M(0.006, U, { rot: [-0.12, 0.3, 0] }));
      seam([[0.21, -0.5], [0.3, -0.52], [0.39, -0.5]], 0.0035, M(0.004, low, { stain: 0.7 })); break;
  }
  return c;
}

/** A suit is cut from its own cloth over a shirt. */
function lapels(b: Bust, under: Clay): Clay {
  const c = new Clay(), A = b.cloth, L = mix(A, "#ffffff", 0.09), deepV = b.lashes ? 0.085 : 0.072, M = (k: number, col: string): Look => ({ color: col, k, mirror: true });
  const at = (x: number, y: number, up: number) => under.on(x, y, up);
  // three overlapping folds from the collar to the button
  for (let i = 0; i < 9; i++) { const o = i * 0.0056; c.path(curve([[0.098 + o * 0.6, -0.36 - o * 0.35, -0.055], [0.1 + o * 0.75, -0.398 - o * 0.2, 0.018], at(deepV + 0.012 + o * 1.25, -0.48, 0.002), at(0.047 + o * 0.95, -0.6, 0.002), at(0.012 + o * 0.35, -0.71, 0.001)], 14), (t) => (i === 8 ? 0.0085 : 0.0062) * (1 - t * 0.25), M(0.007, L)); }
  if (!b.lashes) { // shirt collar
    for (let i = 0; i < 8; i++) { const o = i / 7; c.path(curve([[0.045 + o * 0.012, -0.325 - o * 0.034, -0.125], [0.096 + o * 0.008, -0.33 - o * 0.036, -0.045], [0.07 + o * 0.016, -0.35 - o * 0.042, 0.046], [0.018 + o * 0.036, -0.372 - o * 0.062, 0.08 + o * 0.016]], 12), () => (i === 7 ? 0.0068 : 0.0055), M(0.007, b.under)); }
  }
  return c;
}

/** An eye looking along +z: white, iris with a dark rim, pupil. */
function eyeball(b: Builder, iris: string, lit = false) {
  const at = (x: number): P2 => [Math.sin(x) * R, Math.cos(x) * R], band = (a0: number, a1: number, n: number, color: string, glow = 0) => b.lathe(Array.from({ length: n + 1 }, (_, i): P2 => at(a0 + ((a1 - a0) * i) / n)), { rot: [Math.PI / 2, 0, 0], color, shade: 0, glow, surface: "glass" }, 28, true);
  band(Math.PI * 0.62, 1, 5, "#c4aca0"); band(1, 0.75, 3, "#d8c9bf"); band(0.75, 0.535, 3, "#e0d5cc"); band(0.535, 0.455, 1, mix(iris, "#0c0a0c", 0.6)); band(0.455, 0.31, 2, iris, lit ? 0.75 : 0.12); band(0.31, 0.205, 1, mix(iris, "#ffd9a0", 0.16), lit ? 0.9 : 0.12); band(0.205, 0.0, 2, lit ? "#ffd9a0" : "#08070a", lit ? 0.9 : 0);
}

function spectacles(b: Builder, x: Bust) {
  const f = x.frames ?? "#222", y = EYE[1] + 0.001, w = x.wide ?? 1, thick = x.glasses === "slim" ? 0.0026 : 0.0044;
  const n = x.glasses === "round" ? 2 : 3.6, W = x.glasses === "round" ? 0.044 : 0.049, H = x.glasses === "round" ? 0.042 : x.glasses === "slim" ? 0.027 : 0.035;
  for (const s of [-1, 1]) {
    const rim = Array.from({ length: 26 }, (_, i): V3 => { const a = (i / 26) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); const px = Math.sign(c) * Math.abs(c) ** (2 / n) * W, py = Math.sign(d) * Math.abs(d) ** (2 / n) * H; return [s * (0.074 + px), y + py, 0.2175 - (px + 0.02) ** 2 * 2.2 - Math.max(0, px) * 0.12]; });
    b.tube(rim, thick, { color: f, surface: "smooth" }, true, 60);
    b.tube([[s * (0.074 + W), y + H * 0.42, 0.196], [s * 0.152 * w, y + 0.012, 0.15], [s * 0.19 * w, y + 0.01, 0.0], [s * 0.183 * w, y - 0.016, -0.045]], thick, { color: f, surface: "smooth" }, false, 24);
    // a sliver of light on each lens
    b.tube([[s * 0.074 - 0.022, y + H * 0.62, 0.2185], [s * 0.074 - 0.03, y + H * 0.2, 0.2175]], 0.0014, { color: "#ffffff", glow: 0.9 }, false, 5);
  }
  b.tube([[-(0.074 - W), y + 0.008, 0.218], [0, y + 0.014, 0.2235], [0.074 - W, y + 0.008, 0.218]], thick, { color: f, surface: "smooth" }, false, 10);
}

const kept = new Map<string, unknown>(), once = <T>(key: string, f: () => T): T => { if (!kept.has(key)) kept.set(key, f()); return kept.get(key) as T; };
/** The front of the face gets a finer mesh than the rest of the head. The two overlap a little. */
const FRONT: [V3, V3] = [[-0.138, -0.19, 0.085], [0.138, 0.165, 0.272]], FRONT_IN: [V3, V3] = [[-0.122, -0.174, 0.101], [0.122, 0.149, 0.4]];
const CELL = 0.0062, HEAD: [V3, V3] = [[-0.25, -0.46, -0.29], [0.25, 0.3, 0.27]], HAIR: [V3, V3] = [[-0.32, -0.56, -0.33], [0.32, 0.38, 0.31]], BODY: [V3, V3] = [[-0.5, -0.8, -0.3], [0.5, -0.26, 0.25]];

/** The parts of a leader's bust. Sculpting takes a moment, so each part is kept and only the face changes with mood. */
export function leaderParts(id: string, color: string, mood: Mood): LeaderParts | null {
  const x = BUSTS[id];
  if (!x) return null;
  const make = (f: (b: Builder) => void) => { const b = new Builder(true); f(b); return b.build(); };
  const face = once(`${id}|${mood}|clay`, () => head(x, mood));
  return {
    head: once(`${id}|${mood}`, () => make((b) => {
      b.mesh(face.mesh(...HEAD, 0.0064, { hole: FRONT_IN }), "skin").mesh(face.mesh(...FRONT, 0.0034), "skin").mesh(brows(face, x, mood).mesh([-0.16, 0.01, 0.08], [0.16, 0.12, 0.24], CELL * 0.5), "hair");
      // a catchlight on each eye
      for (const s of [-1, 1]) b.ball(0.0042, { at: [s * EYE[0] - 0.0085, EYE[1] + 0.0062, EYE[2] + R * 0.94], color: "#ffffff", glow: 0.9 }, 10);
      if (x.extra === "cyber") cyber(b, face);
    })),
    hair: once(`${id}|hair`, () => make((b) => { const h = hair(x, once(`${id}|calm|clay`, () => head(x, "calm"))); if (h) b.mesh(h.mesh(...HAIR, 0.0049), "hair"); if (x.glasses) spectacles(b, x); })),
    body: once(`${id}|${color}|body`, () => make((b) => {
      const c = clothes(x); b.mesh(c.mesh(...BODY, CELL, { crisp: true }), x.wear === "armor" ? "smooth" : "cloth");
      if (x.wear === "suit") b.mesh(lapels(x, c).mesh([-0.2, -0.8, -0.2], [0.2, -0.28, 0.25], CELL * 0.8, { crisp: true }), "cloth");
      badge(b, x, color, c);
    })),
    eyes: [once(`${id}|eye`, () => make((b) => eyeball(b, x.eyes))), once(`${id}|eye2`, () => make((b) => eyeball(b, x.extra === "cyber" ? "#ff2e08" : x.eyes, x.extra === "cyber")))],
    lid: once(`${id}|lid`, () => make((b) => b.dome(R + 0.0022, { color: mix(x.skin, "#7a3526", 0.14), surface: "skin", shade: 0 }, 26))),
    eyeAt: EYE, ghost: x.extra === "projection", side: x.extra === "cyber" ? -1 : 1,
  };
}

/** A pin in the faction's color, and small things that finish an outfit. */
function badge(b: Builder, x: Bust, color: string, c: Clay) {
  const on = (px: number, py: number) => c.on(px, py, 0.001);
  if (x.wear !== "armor" && x.wear !== "hoodie") b.group(on(0.155, -0.56), [-0.12, 0.35, 0], () => b.lathe([[0.02, -0.006], [0.02, 0.003], [0.016, 0.006], [0, 0.006]], { rot: [Math.PI / 2, 0, 0], color: "#d9dde6" }, 22).ball(0.011, { at: [0, 0, 0.005], scale: [1, 1, 0.5], color, glow: 1.2 }, 14));
  if (x.wear === "armor") { b.ball(0.024, { at: on(0, -0.585), scale: [1, 1, 0.5], color: "#ff5a26", glow: 1.6 }, 18).hoop(0.03, 0.005, { at: on(0, -0.585), rot: [Math.PI / 2, 0, 0], color: "#2b2e38" }); for (const s of [-1, 1]) b.box(0.05, 0.005, 0.006, { at: on(s * 0.075, -0.64), color: "#ffffff", glow: 1.2 }); }
  if (x.extra === "bowtie") b.group([0, -0.408, 0.095], [-0.2, 0, 0], () => { for (const s of [-1, 1]) b.limb([s * 0.004, 0, 0], [s * 0.056, 0, -0.012], [[0, 0.007, 0.007], [0.35, 0.013, 0.014], [0.85, 0.015, 0.025], [1, 0.01, 0.022]], { color, surface: "cloth" }, { n: 3 }); b.ball(0.0115, { color, surface: "cloth" }, 12); });
  if (x.wear === "hoodie") b.lathe([[0.03, -0.005], [0.03, 0.003], [0.025, 0.006], [0, 0.006]], { at: on(0.13, -0.6), rot: [Math.PI / 2 - 0.1, 0, -0.3], color: "#ff9d1f", surface: "smooth" }, 24);
}

/** Plates fitted to one side of the face, with a lit seam between them. */
function cyber(b: Builder, face: Clay) {
  const plate = (inside: (x: number, y: number, z: number) => number, up: number, color: string) => {
    const c = new Clay(); c.form((x, y, z) => { const d = face.at(x, y, z), a = Math.max(Math.abs(d - up * 0.5) - up * 0.5, 0), e = Math.max(inside(x, y, z), 0); return Math.hypot(a, e) - 0.0034; }, { color, k: 0.01 });
    b.mesh(c.mesh([0.03, -0.22, -0.03], [0.22, 0.17, 0.2], 0.0028), "metal");
  };
  const cut = (nx: number, ny: number, nz: number, d: number) => { const q = Math.hypot(nx, ny, nz); return (x: number, y: number, z: number) => (x * nx + y * ny + z * nz) / q - d; }, all = (...f: ((x: number, y: number, z: number) => number)[]) => (x: number, y: number, z: number) => Math.max(...f.map((g) => g(x, y, z)));
  // temple and cheekbone, then the hinge of the jaw
  plate(all(cut(0, 1, 0, 0.135), cut(0, -1, 0, -0.028), cut(-1, 0, 0.35, -0.045), cut(0, 0, -1, 0.0)), 0.006, "#8d94a3");
  plate(all(cut(0, 1, 0, -0.004), cut(0, -1, 0, 0.05), cut(-1, 0, 0.35, -0.072), cut(0, 0, -1, -0.012)), 0.0045, "#767d8c");
  plate(all(cut(0, 1, 0, -0.062), cut(-0.3, -1, 0, 0.13), cut(-1, 0, 0.35, -0.052), cut(0, 0, -1, -0.012)), 0.005, "#4a505f");
  const side = (y: number, z: number, up: number) => face.cast([0.4, y, z], [-1, 0, 0], up);
  b.tube([0.13, 0.09, 0.05, 0.02].map((y) => side(y, 0.018, 0.009)), 0.0024, { color: "#ff5a26", glow: 2.2 }, false, 16);
  b.tube([side(0.021, 0.02, 0.006), side(0.02, 0.07, 0.006), side(0.021, 0.11, 0.006)], 0.0024, { color: "#ff5a26", glow: 2.2 }, false, 14);
  for (const [y, z] of [[0.118, 0.035], [0.118, 0.085], [0.045, 0.035], [-0.045, 0.03], [-0.075, 0.025]] as P2[]) b.ball(0.0038, { at: side(y, z, 0.0075), color: "#3a3f4c" }, 8);
  b.group([0.186, -0.012, -0.018], [0, 0, 0], () => b.lathe([[0.034, 0], [0.036, 0.012], [0.026, 0.017], [0.022, 0.01], [0, 0.01]], { rot: [0, 0, -Math.PI / 2], color: "#c9ced8" }, 26).ball(0.012, { at: [0.012, 0, 0], color: "#ff5a26", glow: 1.8 }, 12));
  b.tube([[0.183, -0.05, -0.02], side(-0.13, -0.005, 0.004), [0.112, -0.24, -0.03], [0.108, -0.36, -0.04]], 0.0055, { color: "#c9ced8" }, false, 26);
}
