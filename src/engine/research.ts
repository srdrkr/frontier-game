import type { CharterCategory, Tech } from "../../spec/schema";
import { refreshRatings } from "./ratings";
import { Ctx, FactionState, hasSpecial, log, specialParam } from "./state";
import { factionEffects, knows } from "./yields";
import { effectsOf } from "./ratings";

export function techCost(ctx: Ctx, f: FactionState, techId: string): number {
  const R = ctx.data.rules.research;
  const n = f.techsLearned + 1;
  const k = ctx.data.rules.mapSizes.find((m) => m.width === ctx.state.map.width)?.techCostK ?? 1;
  let cost = k * (R.costLinear * n + R.costQuadratic * n * n);
  const knownBy = f.contacts.filter((c) => ctx.state.factions.find((x) => x.id === c)?.techs.includes(techId)).length;
  cost *= 1 - Math.min(R.contactDiscountMax, knownBy * R.contactDiscountPerFaction);
  return Math.max(1, Math.round(cost));
}

export function availableTechs(ctx: Ctx, f: FactionState): Tech[] {
  return ctx.data.techs.filter((t) => !knows(f, t.id) && t.prereqs.every((p) => knows(f, p)));
}

const goalToFlavor = { expand: "reach", discover: "insight", build: "make", conquer: "force" } as const;

/** Blind research: weighted by the faction's goal weights crossed with each tech's flavor vector. */
export function pickBlind(ctx: Ctx, f: FactionState): string | null {
  const avail = availableTechs(ctx, f);
  if (!avail.length) return null;
  const w = f.def.aiWeights;
  return ctx.state.rng.weighted(avail, (t) => {
    let s = 0.5;
    for (const [goal, flav] of Object.entries(goalToFlavor)) s += (w[goal as keyof typeof w] ?? 1) * t.flavor[flav];
    // prefer lower tiers a little so the tree fills in
    return s / Math.sqrt(t.tier ?? 1);
  }).id;
}

export function grantTech(ctx: Ctx, f: FactionState, id: string, how = "research") {
  if (knows(f, id)) return;
  const firstEver = !ctx.state.factions.some((x) => x.techs.includes(id));
  f.techs.push(id);
  f.techsLearned++;
  if (f.researching === id) f.researching = null;
  const t = ctx.data.techById.get(id);
  log(ctx, "tech", `${f.def.name} learned ${t?.name ?? id} (${how})`, f.id);
  if (firstEver && hasSpecial(f, "firstToMarket")) f.credits += specialParam(f, "firstToMarket", "credits", 10);
}

/** Adds this turn's Labs. Returns techs learned. */
export function addLabs(ctx: Ctx, f: FactionState, labs: number): string[] {
  const learned: string[] = [];
  if (!f.researching) f.researching = pickBlind(ctx, f);
  if (!f.researching) return learned;
  let bonus = ctx.data.rules.research.blindBonus; // all AI research is blind for now
  const cur = ctx.data.techById.get(f.researching);
  if (hasSpecial(f, "scalingPolicy") && cur && cur.flavor.insight >= 4) bonus += specialParam(f, "scalingPolicy", "insightResearchBonus", 0.25);
  f.labsBox += Math.round(labs * (1 + bonus));
  for (let guard = 0; guard < 5 && f.researching; guard++) {
    const cost = techCost(ctx, f, f.researching);
    if (f.labsBox < cost) break;
    f.labsBox -= cost;
    const id = f.researching;
    grantTech(ctx, f, id);
    learned.push(id);
    f.researching = pickBlind(ctx, f);
  }
  return learned;
}

/** Free techs from Landmarks (Open Corpus) and specials (Meta's Open Weights). */
export function spreadTech(ctx: Ctx, f: FactionState) {
  const thresholds: number[] = [];
  for (const e of effectsOf(factionEffects(ctx, f), "techFromContacts")) thresholds.push(e.minKnownBy);
  if (hasSpecial(f, "openWeights")) thresholds.push(specialParam(f, "openWeights", "minKnownBy", 2));
  if (!thresholds.length) return;
  const need = Math.min(...thresholds);
  for (const t of availableTechs(ctx, f)) {
    const knownBy = f.contacts.filter((c) => ctx.state.factions.find((x) => x.id === c)?.techs.includes(t.id)).length;
    if (knownBy >= need) grantTech(ctx, f, t.id, "shared");
  }
}

export function charterChoiceAvailable(ctx: Ctx, f: FactionState, choiceId: string): boolean {
  const c = ctx.data.charter.find((x) => x.id === choiceId);
  if (!c) return false;
  if (choiceId === f.def.hated) return false;
  return !c.requires || knows(f, c.requires);
}

export function setCharter(ctx: Ctx, f: FactionState, category: CharterCategory, choiceId: string): boolean {
  if (f.charter[category] === choiceId) return false;
  if (!charterChoiceAvailable(ctx, f, choiceId)) return false;
  f.charter[category] = choiceId;
  f.charterSwitchTurns = ctx.data.rules.charterSwitch.turns;
  refreshRatings(ctx, f);
  clampSliders(ctx, f);
  log(ctx, "charter", `${f.def.name} adopted ${ctx.data.charter.find((c) => c.id === choiceId)?.name}`, f.id);
  return true;
}

export function sliderCap(ctx: Ctx, f: FactionState): number {
  let cap = ctx.data.rules.power.defaultSliderCap;
  for (const id of Object.values(f.charter)) {
    const c = ctx.data.charter.find((x) => x.id === id);
    for (const e of c?.extra ?? []) if (e.kind === "sliderCap") cap = e.percent;
  }
  return cap;
}

export function clampSliders(ctx: Ctx, f: FactionState) {
  const cap = sliderCap(ctx, f);
  const s = f.sliders;
  for (const k of ["credits", "labs", "morale"] as const) s[k] = Math.min(cap, s[k]);
  const total = s.credits + s.labs + s.morale;
  if (total < 100) {
    // give the remainder to whichever slider has room, labs first
    let rem = 100 - total;
    for (const k of ["labs", "credits", "morale"] as const) {
      const add = Math.min(rem, cap - s[k]);
      s[k] += add; rem -= add;
    }
  }
}
