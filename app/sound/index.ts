import { EFFECTS, motif, type Effect } from "./effects";
import { Composer, type Score } from "./music";
import { buildRig, type Rig } from "./synth";

/** What the rest of the game calls. Silent until the first click or key press, as browsers require. */
export interface Levels { music: number; effects: number; muted: boolean }
const KEY = "frontier-intelligence-sound";
const levels: Levels = { music: 0.6, effects: 0.8, muted: false };
try { Object.assign(levels, JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { /* storage unavailable */ }

let ac: AudioContext | null = null, rigs: { music: Rig; fx: Rig; musicGain: GainNode; fxGain: GainNode } | null = null;
const composer = new Composer();
let score: Score = { scene: "menu", faction: "anthropic" }, nextBar = 0, lastFx = -1, lastMade = 0;

function apply() {
  if (!ac || !rigs) return;
  const now = ac.currentTime;
  // Squared, so the slider feels even to the ear.
  rigs.musicGain.gain.setTargetAtTime(levels.muted ? 0 : 1.6 * levels.music ** 2, now, 0.12);
  rigs.fxGain.gain.setTargetAtTime(levels.muted ? 0 : 1.1 * levels.effects ** 2, now, 0.03);
}
function tick() {
  if (!ac || !rigs || ac.state !== "running") return;
  if (levels.muted || levels.music <= 0) { nextBar = 0; return; }
  if (nextBar < ac.currentTime) nextBar = ac.currentTime + 0.15;
  while (nextBar < ac.currentTime + 1) nextBar += composer.write(rigs.music, nextBar, score);
}
function wake() {
  if (!ac) {
    try { ac = new AudioContext(); } catch { return; }
    rigs = buildRig(ac); rigs.musicGain.gain.value = 0; rigs.fxGain.gain.value = 0; apply();
    window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", () => { if (document.hidden) void ac!.suspend(); else void ac!.resume(); });
  }
  if (ac.state === "suspended" && !document.hidden) void ac.resume();
}
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", wake, true); window.addEventListener("keydown", wake, true);
  // Any button clicks softly, unless what it did made a sound of its own.
  document.addEventListener("click", (e) => { if ((e.target as Element | null)?.closest?.("button:not(:disabled), .selectable, .stat[style*=pointer]")) window.setTimeout(() => { if (performance.now() - lastMade > 60) play("click"); }, 0); });
}

/** Plays an effect, `delay` seconds from now. */
export function play(name: Effect, delay = 0) {
  lastMade = performance.now();
  if (!ac || !rigs || levels.muted || levels.effects <= 0 || ac.state !== "running") return;
  // Two at the same instant would only be louder.
  const t = Math.max(ac.currentTime + 0.005 + delay, lastFx + (name === "click" ? 0 : 0.03)); lastFx = t;
  EFFECTS[name](rigs.fx, t);
}
/** A faction's own few notes, when its leader calls. */
export function callSign(faction: string, grim = false, delay = 0) { lastMade = performance.now(); if (ac && rigs && !levels.muted && ac.state === "running") motif(rigs.fx, ac.currentTime + 0.02 + delay, faction, grim); }
export function setScore(s: Score) { score = s; }
export const getScore = () => score;
export const getLevels = (): Levels => ({ ...levels });
export function setLevels(l: Partial<Levels>) { Object.assign(levels, l); try { localStorage.setItem(KEY, JSON.stringify(levels)); } catch { /* storage unavailable */ } apply(); }
export type { Effect };
