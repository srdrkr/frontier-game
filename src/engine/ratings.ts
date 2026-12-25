import { RATINGS, type Effect, type Rating } from "../../spec/schema";
import type { GameData } from "../data";
import type { Ctx, FactionState } from "./state";

/** Everything the faction's picks give it: breakthroughs, masteries and powers in use. */
export function breakthroughEffects(data: GameData, f: FactionState): Effect[] {
  const out: Effect[] = [];
  for (const [tech, pick] of Object.entries(f.breakthroughs ?? {})) out.push(...(data.breakthroughOf.get(tech)?.step.options[pick].effects ?? []));
  for (const id of f.masteries ?? []) out.push(...(data.breakthroughs.paths.find((p) => p.id === id)?.mastery.effects ?? []));
  for (const b of f.boosts ?? []) out.push(...b.effects);
  return out;
}

/** Raw (unclamped) ratings: faction offsets + charter + favored bonus + Landmark rating hooks. */
export function computeRatings(data: GameData, f: FactionState): Record<Rating, number> {
  const r = Object.fromEntries(RATINGS.map((k) => [k, f.def.ratings[k] ?? 0])) as Record<Rating, number>;
  for (const choiceId of Object.values(f.charter)) {
    const c = data.charter.find((c) => c.id === choiceId);
    if (!c) continue;
    for (const [k, v] of Object.entries(c.ratings)) r[k as Rating] += v ?? 0;
    if (choiceId === f.def.favored) {
      const first = Object.entries(c.ratings).find(([, v]) => (v ?? 0) > 0);
      if (first) r[first[0] as Rating] += 1;
    }
  }
  for (const lmId of f.landmarks) {
    const lm = data.landmarks.find((l) => l.id === lmId);
    for (const e of lm?.effects ?? []) {
      if (e.kind === "ruleHook" && e.hook === "ratingDelta") {
        const k = e.params?.rating as Rating;
        r[k] += Number(e.params?.amount ?? 0);
      }
    }
  }
  for (const e of breakthroughEffects(data, f)) if (e.kind === "ruleHook" && e.hook === "ratingDelta") r[e.params?.rating as Rating] += Number(e.params?.amount ?? 0);
  return r;
}

export function clampRating(data: GameData, rating: Rating, value: number): number {
  const t = data.ratings.find((t) => t.rating === rating)!;
  return Math.max(t.min, Math.min(t.max, value));
}

/** Effects of a faction's current level in one rating. */
export function ratingEffects(data: GameData, f: FactionState, rating: Rating): Effect[] {
  const t = data.ratings.find((t) => t.rating === rating)!;
  const lvl = clampRating(data, rating, f.ratings[rating]);
  return t.rows.find((row) => row.level === lvl)?.effects ?? [];
}

export function refreshRatings(ctx: Ctx, f: FactionState) {
  f.ratings = computeRatings(ctx.data, f);
}

export const effectsOf = <K extends Effect["kind"]>(effects: Effect[], kind: K) =>
  effects.filter((e): e is Extract<Effect, { kind: K }> => e.kind === kind);

/** Convenience: the clamped level. */
export const level = (data: GameData, f: FactionState, rating: Rating) => clampRating(data, rating, f.ratings[rating]);
