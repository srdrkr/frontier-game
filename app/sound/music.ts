import { bell, drum, hiss, horn, hz, pad, tone, type Rig } from "./synth";

/**
 * Music written as it plays. Each bar asks what the situation is, then adds the layers that fit:
 * a pad always, a slow tune on the faction's own instrument, bass and drums as things get tense.
 * Tunes are short phrases that come back changed, so a session has themes without a fixed score.
 */
export type Scene = "menu" | "calm" | "tense" | "war";
export interface Score { scene: Scene; faction: string }

interface Voice { root: number; play: (r: Rig, t: number, midi: number, gain: number, pan: number) => void }
/** A key and an instrument for each faction. */
export const VOICES: Record<string, Voice> = {
  anthropic: { root: 50, play: (r, t, n, g, pan) => { tone(r, t, hz(n), { type: "triangle", d: 1.9, gain: g, cut: 2600, cutTo: 500, wet: 0.8, pan }); tone(r, t, hz(n + 12), { d: 0.7, gain: g * 0.22, wet: 0.6, pan }); } },
  openai: { root: 52, play: (r, t, n, g, pan) => bell(r, t, hz(n), { ratio: 3.5, bite: 1.1, d: 2.2, gain: g * 0.75, wet: 0.9, pan }) },
  deepmind: { root: 48, play: (r, t, n, g, pan) => { tone(r, t, hz(n), { d: 0.95, gain: g * 1.15, wet: 0.6, pan }); tone(r, t, hz(n) * 3.98, { d: 0.12, gain: g * 0.35, wet: 0.4, pan }); } },
  meta: { root: 55, play: (r, t, n, g, pan) => tone(r, t, hz(n), { type: "sawtooth", d: 1.1, gain: g * 0.5, cut: 3200, cutTo: 260, q: 2.5, wet: 0.8, pan }) },
  microsoft: { root: 53, play: (r, t, n, g, pan) => bell(r, t, hz(n), { ratio: 2, bite: 0.7, d: 2, gain: g * 0.8, wet: 0.8, pan }) },
  huggingface: { root: 57, play: (r, t, n, g, pan) => { tone(r, t, hz(n), { d: 1.3, gain: g, wet: 0.6, pan }); bell(r, t, hz(n + 12), { ratio: 5.4, bite: 0.5, d: 0.35, gain: g * 0.22, wet: 0.4, pan }); } },
  xai: { root: 45, play: (r, t, n, g, pan) => { tone(r, t, hz(n), { type: "square", d: 1.5, gain: g * 0.34, cut: 1500, cutTo: 300, q: 3, wet: 0.9, pan }); tone(r, t, hz(n), { type: "sawtooth", detune: 9, d: 1.2, gain: g * 0.2, cut: 900, wet: 0.7, pan }); } },
};
const MODES: Record<Scene, { scale: number[]; walks: number[][]; bpm: number; tune: number[] }> = {
  menu: { scale: [0, 2, 4, 6, 7, 9, 11], walks: [[0, 4, 5, 1], [0, 1, 5, 4]], bpm: 60, tune: [0, 1, 2, 4, 5] },
  calm: { scale: [0, 2, 4, 5, 7, 9, 11], walks: [[0, 4, 5, 3], [0, 2, 3, 3], [5, 3, 0, 4], [0, 5, 1, 4]], bpm: 66, tune: [0, 1, 2, 4, 5] },
  tense: { scale: [0, 2, 3, 5, 7, 9, 10], walks: [[0, 3, 0, 6], [0, 6, 3, 0], [0, 2, 3, 3]], bpm: 76, tune: [0, 2, 3, 4, 6] },
  war: { scale: [0, 1, 3, 5, 7, 8, 10], walks: [[0, 5, 1, 0], [0, 0, 5, 1], [0, 6, 5, 1]], bpm: 96, tune: [0, 1, 2, 4, 5] },
};
/** Where notes fall in a bar, in eighths. */
const RHYTHMS = [[0, 3, 4], [0, 2, 3, 6], [1, 2, 4], [0, 4, 5, 6], [0, 6], [2, 3, 4, 7]];

export class Composer {
  private bar = 0;
  private walk: number[] = [0];
  private phrase: { at: number; step: number }[][] = [];
  private last: number[] = [];
  private spot = 2;
  private was: Scene | null = null;
  constructor(private rnd: () => number = Math.random) {}
  private pick<T>(a: readonly T[]): T { return a[Math.floor(this.rnd() * a.length)]!; }

  /** Writes one bar starting at `t`, and returns how long it lasts. */
  write(r: Rig, t: number, s: Score): number {
    const m = MODES[s.scene], v = VOICES[s.faction] ?? VOICES.anthropic!, beat = 60 / m.bpm, len = beat * 4, war = s.scene === "war", tense = s.scene === "tense";
    if (this.was !== s.scene) { this.was = s.scene; this.bar = 0; this.last = []; }
    const q = this.bar % 16, c = this.bar % 4;
    if (q === 0) { this.walk = this.pick(m.walks); this.phrase = this.invent(m.tune); }
    const at = (deg: number) => { const o = Math.floor(deg / 7); return v.root + 12 * o + m.scale[deg - o * 7]!; }, deg = this.walk[c]!;
    // the pad: each voice moves to the nearest note of the next chord
    const names = [deg, deg + 2, deg + 4, deg + 6].map(at), low = at(deg) - (at(deg) > v.root + 5 ? 24 : 12);
    const near = (n: number, to: number) => { let k = n; while (k < to - 6) k += 12; while (k > to + 6) k -= 12; return k; };
    const prev = this.last.length ? this.last : [55, 60, 64, 67];
    this.last = names.map((n, i) => near(n, Math.max(52, Math.min(72, prev[i]!))));
    if (war) { if (c % 2 === 0) pad(r, t, [low, ...this.last.slice(0, 2)], len * 2, 0.036, 700, 0.5, 1.6); }
    else pad(r, t, [low, ...this.last.slice(0, tense ? 3 : 4)], len, s.scene === "menu" ? 0.03 : 0.026, tense ? 1000 : 1500 + 500 * Math.sin(this.bar * 0.5));
    // the tune rests every fourth line, and stays out of the way in the first bars
    const line = Math.floor(q / 4), silent = this.bar < 2 || line === 3 || (tense && c % 2 === 1);
    if (!silent) for (const n of this.phrase[line === 1 ? (c + 2) % 4 : c]!) {
      let d = this.step(m.tune, n.step + (line === 2 ? 1 : 0));
      if (n.at === 0) d = this.toChord(d, deg);
      const swing = (this.rnd() - 0.5) * 0.02, when = t + n.at * beat * 0.5 + 0.02 + swing, loud = (war ? 0.12 : 0.14) * (n.at === 0 ? 1 : 0.72 + this.rnd() * 0.2);
      v.play(r, when, at(d) + 12, loud, (this.rnd() - 0.5) * 0.5);
      if (!war && this.rnd() < 0.3) v.play(r, when + beat * 1.5, at(d) + 24, loud * 0.28, this.rnd() - 0.5); // a far echo
    }
    // slow broken chord under the calm music
    if (s.scene !== "war" && line !== 0) for (let i = 0; i < 8; i++) if ((i + this.bar) % 3 !== 1) tone(r, t + i * beat * 0.5, hz(this.last[[0, 2, 1, 3][i % 4]!]!), { type: "triangle", d: 0.5, gain: 0.032 + 0.01 * (i % 4 === 0 ? 1 : 0), cut: 2200, wet: 0.7, pan: Math.sin(i * 1.7) * 0.6 });
    if (s.scene === "calm" && this.rnd() < 0.3) hiss(r, t, 500, { to: 1100, q: 2, a: len * 0.5, d: len * 0.8, gain: 0.012, wet: 0.6, pan: this.rnd() - 0.5 }); // wind
    if (tense) { for (const [b, g] of [[0, 1], [0.35, 0.6]] as const) drum(r, t + b * beat, 62, 0.13 * g, 0.4); for (let i = 0; i < 8; i++) hiss(r, t + i * beat * 0.5, 6500, { q: 3, d: 0.03, gain: i % 4 === 2 ? 0.022 : 0.01, pan: 0.3 }); }
    if (war) {
      const sixteenth = beat / 4, hits = c === 3 ? [0, 3, 6, 8, 10, 12, 13, 14, 15] : [0, 3, 6, 8, 11, 14];
      for (const h of hits) drum(r, t + h * sixteenth, h % 8 === 0 ? 58 : 82, (h % 8 === 0 ? 0.26 : 0.17) * (0.9 + this.rnd() * 0.2), h % 8 === 0 ? 0.6 : 0.3);
      for (let i = 0; i < 16; i++) hiss(r, t + i * sixteenth, 7800, { q: 1.4, d: 0.035, gain: i % 4 === 0 ? 0.026 : 0.012, pan: -0.25 });
      // low strings on a driving figure
      for (let i = 0; i < 8; i++) tone(r, t + i * beat * 0.5, hz(low + ([0, 0, 12, 0, 7, 0, 12, 7][i] ?? 0)), { type: "sawtooth", d: 0.24, gain: 0.055, cut: 1100, cutTo: 260, q: 1.6 });
      if (line >= 1 && c === 0) horn(r, t, [at(deg), at(deg + 4)], len * 0.6, 0.026, 1500);
      if (line >= 2 && c === 2) horn(r, t, [at(deg), at(deg + 2), at(deg + 4)], len * 0.5, 0.024, 1900);
    } else if (c === 0 || tense) tone(r, t, hz(low), { type: "triangle", a: 0.05, hold: beat, d: beat * 2.4, gain: 0.034, wet: 0.1 });
    this.bar++;
    return len;
  }
  /** Four bars: a phrase, its answer, the phrase again, and an ending. */
  private invent(tune: number[]) {
    const line = () => this.pick(RHYTHMS).map((at) => { this.spot = Math.max(-1, Math.min(tune.length + 2, this.spot + this.pick([-2, -1, -1, 1, 1, 2]))); return { at, step: this.spot }; });
    const a = line(), b = line();
    return [a, b, a.map((n, i) => (i === a.length - 1 ? { ...n, step: n.step + 1 } : n)), [{ at: 0, step: 2 }, { at: 4, step: 0 }]];
  }
  private step(tune: number[], n: number) { const o = Math.floor(n / tune.length); return tune[n - o * tune.length]! + 7 * o; }
  private toChord(d: number, root: number) { for (const o of [0, -1, 1]) if ([0, 2, 4].includes((((d + o - root) % 7) + 7) % 7)) return d + o; return d; }
}

/** The first notes a faction plays when it calls. */
export function motif(r: Rig, t: number, faction: string, grim = false) {
  const v = VOICES[faction] ?? VOICES.anthropic!, notes = grim ? [0, 1, 0, -5] : ({ anthropic: [0, 7, 4, 9], openai: [0, 4, 7, 12], deepmind: [0, 2, 7, 5], meta: [7, 0, 7, 9], microsoft: [0, 5, 7, 12], huggingface: [4, 7, 4, 12], xai: [0, 0, 7, 10] } as Record<string, number[]>)[faction] ?? [0, 4, 7, 12];
  notes.forEach((n, i) => v.play(r, t + i * 0.19, v.root + 12 + n, 0.16, (i - 1.5) * 0.2));
  pad(r, t, [v.root, v.root + (grim ? 3 : 7), v.root + 12], 0.9, 0.035, 900, 0.3, 1.6);
}
