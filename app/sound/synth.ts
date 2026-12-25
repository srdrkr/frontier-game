/** Small instruments made of oscillators and noise. No recordings: every sound in the game is worked out here. */
export type Ac = BaseAudioContext;
export interface Rig { ac: Ac; /** Dry output. */ out: AudioNode; /** Send to the room. */ room: AudioNode }

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const noises = new WeakMap<Ac, AudioBuffer>();
function noise(ac: Ac): AudioBuffer {
  let b = noises.get(ac);
  if (!b) { b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noises.set(ac, b); }
  return b;
}

/** Two buses into a gentle limiter, with a hall made of fading noise. */
export function buildRig(ac: Ac, seconds = 3.4): { music: Rig; fx: Rig; musicGain: GainNode; fxGain: GainNode } {
  const limit = ac.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.22; limit.connect(ac.destination);
  const n = Math.floor(ac.sampleRate * seconds), hall = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / n, soft = 0.55 - 0.45 * t; low += (Math.random() * 2 - 1 - low) * soft; d[i] = low * (1 - t) ** 2.6 * Math.min(1, i / 500); } }
  const bus = (wet: number, boost: number) => {
    const g = ac.createGain(), send = ac.createGain(), conv = ac.createConvolver(); conv.buffer = hall; send.gain.value = wet; send.connect(conv); conv.connect(g); g.connect(limit);
    const out = ac.createGain(), up = ac.createGain(); up.gain.value = boost; out.connect(up); up.connect(g); conv.disconnect(); conv.connect(up);
    return { g, rig: { ac, out, room: send } as Rig };
  };
  const m = bus(0.6, 4.4), f = bus(0.35, 2.3);
  return { music: m.rig, fx: f.rig, musicGain: m.g, fxGain: f.g };
}

interface Env { a?: number; /** Time until silent. */ d: number; /** Holds at full level this long first. */ hold?: number; gain: number; wet?: number; pan?: number }
function shape(r: Rig, t: number, e: Env): GainNode {
  const { ac } = r, g = ac.createGain(), a = e.a ?? 0.004, hold = e.hold ?? 0;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(e.gain, t + a); if (hold) g.gain.setValueAtTime(e.gain, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + e.d);
  let last: AudioNode = g;
  if (e.pan) { const p = ac.createStereoPanner(); p.pan.value = e.pan; g.connect(p); last = p; }
  last.connect(r.out); if (e.wet) { const w = ac.createGain(); w.gain.value = e.wet; last.connect(w); w.connect(r.room); }
  return g;
}
const span = (e: Env) => (e.a ?? 0.004) + (e.hold ?? 0) + e.d + 0.05;

/** One oscillator, sliding in pitch if `to` is given, through a low-pass if `cut` is. */
export function tone(r: Rig, t: number, f: number, e: Env & { type?: OscillatorType; to?: number; slide?: number; cut?: number; cutTo?: number; q?: number; detune?: number }) {
  const o = r.ac.createOscillator(), g = shape(r, t, e); o.type = e.type ?? "sine"; o.frequency.setValueAtTime(f, t); if (e.detune) o.detune.value = e.detune;
  if (e.to) o.frequency.exponentialRampToValueAtTime(e.to, t + (e.slide ?? e.d));
  if (e.cut) { const l = r.ac.createBiquadFilter(); l.type = "lowpass"; l.frequency.automationRate = "k-rate"; l.Q.value = e.q ?? 0.7; l.frequency.setValueAtTime(e.cut, t); if (e.cutTo) l.frequency.exponentialRampToValueAtTime(e.cutTo, t + (e.a ?? 0) + (e.hold ?? 0) + e.d * 0.8); o.connect(l); l.connect(g); } else o.connect(g);
  o.start(t); o.stop(t + span(e));
}
/** Filtered noise: wind, steps, blasts. */
export function hiss(r: Rig, t: number, f: number, e: Env & { to?: number; q?: number; kind?: BiquadFilterType }) {
  const s = r.ac.createBufferSource(), l = r.ac.createBiquadFilter(), g = shape(r, t, e); s.buffer = noise(r.ac); s.loop = true;
  l.type = e.kind ?? "bandpass"; l.frequency.automationRate = "k-rate"; l.Q.value = e.q ?? 1; l.frequency.setValueAtTime(f, t); if (e.to) l.frequency.exponentialRampToValueAtTime(e.to, t + span(e) * 0.8);
  s.connect(l); l.connect(g); s.start(t, Math.random() * 1.5); s.stop(t + span(e));
}
/** Bell: one tone bending another. `ratio` sets how glassy or metallic it is. */
export function bell(r: Rig, t: number, f: number, e: Env & { ratio?: number; bite?: number }) {
  const c = r.ac.createOscillator(), m = r.ac.createOscillator(), k = r.ac.createGain(), g = shape(r, t, e), ratio = e.ratio ?? 3.5, bite = e.bite ?? 1.2;
  c.frequency.value = f; m.frequency.value = f * ratio; k.gain.setValueAtTime(f * bite, t); k.gain.exponentialRampToValueAtTime(f * 0.01, t + e.d * 0.6);
  m.connect(k); k.connect(c.frequency); c.connect(g); c.start(t); m.start(t); c.stop(t + span(e)); m.stop(t + span(e));
}
/** A soft chord held for `hold` seconds, wide and a little out of tune with itself. */
export function pad(r: Rig, t: number, notes: number[], hold: number, gain: number, cut: number, a = 1.6, d = 2.4) {
  notes.forEach((n, i) => { for (const s of [-1, 1]) tone(r, t, hz(n), { type: i ? "sawtooth" : "triangle", detune: s * (5 + i), gain: gain * (i ? 0.55 : 0.6), a, hold: Math.max(0.05, hold - a), d, cut: cut * 0.6, cutTo: cut, wet: 0.7, pan: s * (0.25 + i * 0.12) }); });
}
export function drum(r: Rig, t: number, f: number, gain: number, d = 0.5) {
  gain *= 0.62;
  tone(r, t, f * 2.4, { to: f, slide: 0.07, d, gain, wet: 0.35 }); hiss(r, t, f * 11, { kind: "lowpass", d: 0.06, gain: gain * 0.6 });
}
/** Brass-like swell. */
export function horn(r: Rig, t: number, notes: number[], hold: number, gain: number, bright = 1500) {
  for (const n of notes) for (const s of [-6, 6]) tone(r, t, hz(n), { type: "sawtooth", detune: s, a: 0.07, hold, d: 0.7, gain, cut: 320, cutTo: bright, q: 0.9, wet: 0.5, pan: s / 30 });
}
