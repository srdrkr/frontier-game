import passagesJson from "../src/data/passages.json";
import voicesJson from "../src/data/voices.json";
import type { Ctx } from "../src/engine/state";

/** In-voice writing: tech and charter passages, leader dialogue and special-rule descriptions. */

interface Passage { faction: string; leader: number; text: string }
const passages = passagesJson as Record<string, Passage>;
const voices = voicesJson as { lines: Record<string, Record<string, string[]>>; specials: Record<string, string> };

export function passage(ctx: Ctx, id: string): { text: string; by: string; color: string; portrait?: string } | null {
  const p = passages[id];
  if (!p) return null;
  const def = [...ctx.data.factions, ...ctx.data.expansionFactions].find((f) => f.id === p.faction);
  const leader = def?.leaders[p.leader] ?? def?.leaders[0];
  return { text: p.text, by: leader ? `${leader.name}, ${def!.name}` : def?.name ?? "", color: def?.color ?? "#ccc", portrait: leader?.portrait };
}

export type VoiceKey = "greetWarm" | "greetNeutral" | "greetCold" | "accept" | "refuse" | "treaty" | "pact" | "demand" | "war" | "truce";

export function voice(factionId: string, key: VoiceKey, turn = 0): string {
  const list = voices.lines[factionId]?.[key];
  return list?.length ? list[turn % list.length]! : "";
}

export const greetingKey = (moodStep: number): VoiceKey => (moodStep <= 2 ? "greetWarm" : moodStep <= 4 ? "greetNeutral" : "greetCold");

export const specialText = (hook: string) => voices.specials[hook] ?? "";
