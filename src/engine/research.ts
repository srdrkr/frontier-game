import type { AiGoal, CharterCategory, Tech } from "../../spec/schema";
import { refreshRatings } from "./ratings";
import { Ctx, FactionState, hasSpecial, log, specialParam } from "./state";
import { factionEffects, knows } from "./yields";
import { effectsOf } from "./ratings";

export function techCost(ctx: Ctx, f: FactionState, techId: string): number {
  const R = ctx.data.rules.research;
  const n = f.techsLearned + 1;
  const k = ctx.data.rules.mapSizes.find((m) => m.width === ctx.state.map.width)?.techCostK ?? 1;
  let cost = k * (R.costLinear * n + R.costQuadratic * n * n + R.costCubic * n * n * n);
  const knownBy = f.contacts.filter((c) => ctx.state.factions.find((x) => x.id === c)?.techs.includes(techId)).length;
  cost *= 1 - Math.min(R.contactDiscountMax, knownBy * R.contactDiscountPerFaction);
  for (const e of factionEffects(ctx, f)) if (e.kind === "ruleHook" && e.hook === "techCostPercent") cost *= 1 + Number(e.params?.percent ?? 0) / 100;
  if (f.sparks?.includes(techId)) cost *= 1 - R.sparkDiscount;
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
    if (ctx.data.breakthroughOf.has(t.id)) s *= 1.5; // everyone wants the famous result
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
  reachBreakthrough(ctx, f, id);
  if (firstEver && hasSpecial(f, "firstToMarket")) f.credits += specialParam(f, "firstToMarket", "credits", 10);
  // Open Weights: Meta publishes what it researches to its Treaty and Pact partners.
  if (how === "research" && hasSpecial(f, "openWeights")) {
    for (const r of ctx.state.relations) {
      if ((r.a !== f.id && r.b !== f.id) || (r.state !== "treaty" && r.state !== "pact")) continue;
      const o = ctx.state.factions.find((x) => x.id === (r.a === f.id ? r.b : r.a));
      if (!o?.alive || knows(o, id) || !t?.prereqs.every((p) => o.techs.includes(p))) continue;
      grantTech(ctx, o, id, `open weights from ${f.def.name}`);
      o.memory.push({ turn: ctx.state.turn, about: f.id, text: "Shares its research openly", delta: 0.5, until: ctx.state.turn + 30 });
    }
  }
}

/** A breakthrough landed: the first in the world gets a prize, then the faction picks what to make of it. */
function reachBreakthrough(ctx: Ctx, f: FactionState, id: string) {
  const b = ctx.data.breakthroughOf.get(id);
  if (!b) return;
  const pioneers = (ctx.state.pioneers ??= {}), P = ctx.data.breakthroughs.pioneer, tier = ctx.data.techById.get(id)?.tier ?? 1;
  if (!pioneers[id]) {
    pioneers[id] = f.id;
    f.credits += P.creditsPerTier * tier;
    f.labsBox += Math.round(techCost(ctx, f, id) * P.labsShare);
    log(ctx, "breakthrough", `${f.def.name} was first in the world to ${b.step.name}`, f.id);
  } else log(ctx, "breakthrough", `${f.def.name} reached ${b.step.name}`, f.id);
  if (f.human) (f.pendingBreakthroughs ??= []).push(id);
  else {
    const w = (o: { ai: Partial<Record<AiGoal, number>> }) => Object.entries(o.ai).reduce((s, [g, v]) => s + (v ?? 0) * (f.def.aiWeights[g as AiGoal] ?? 1), 0) * (0.8 + ctx.state.rng.next() * 0.4);
    const [x, y] = b.step.options;
    chooseBreakthrough(ctx, f, id, w(x) >= w(y) ? 0 : 1);
  }
}

/** Takes one of a breakthrough's two options, for good. */
export function chooseBreakthrough(ctx: Ctx, f: FactionState, id: string, pick: 0 | 1): boolean {
  const b = ctx.data.breakthroughOf.get(id);
  if (!b || !knows(f, id) || f.breakthroughs?.[id] !== undefined) return false;
  (f.breakthroughs ??= {})[id] = pick;
  f.pendingBreakthroughs = f.pendingBreakthroughs?.filter((x) => x !== id);
  f.fxVersion = (f.fxVersion ?? 0) + 1;
  const o = b.step.options[pick];
  for (const e of o.effects) {
    if (e.kind === "freeTechs") grantFreeTechs(ctx, f, e.count, b.step.name);
    else if (e.kind === "ruleHook" && e.hook === "orbitalGift") for (const orb of ["orb_sky_farm", "orb_solar_mirror", "orb_asteroid_rig"]) f.orbitals[orb] = (f.orbitals[orb] ?? 0) + Number(e.params?.count ?? 1);
    else if (e.kind === "ruleHook" && e.hook === "revealMap" && f.human) f.explored = new Array(ctx.state.map.tiles.length).fill(1);
  }
  if (!f.masteries?.includes(b.path.id) && b.path.steps.every((s) => f.breakthroughs![s.tech] !== undefined)) {
    (f.masteries ??= []).push(b.path.id);
    f.fxVersion++;
    log(ctx, "mastery", `${f.def.name} mastered the way of ${b.path.name.replace(/^The/, "the")}: ${b.path.mastery.name}`, f.id);
  }
  refreshRatings(ctx, f);
  return true;
}

/** Techs handed over at once, best first. */
export function grantFreeTechs(ctx: Ctx, f: FactionState, n: number, from: string) {
  for (let i = 0; i < n; i++) {
    const t = availableTechs(ctx, f).sort((a, b) => Number(ctx.data.breakthroughOf.has(b.id)) - Number(ctx.data.breakthroughOf.has(a.id)) || (b.tier ?? 0) - (a.tier ?? 0))[0];
    if (t) grantTech(ctx, f, t.id, from);
  }
}

/** Adds this turn's Labs. Returns techs learned. */
export function addLabs(ctx: Ctx, f: FactionState, labs: number): string[] {
  const learned: string[] = [];
  const blind = !f.human || !!f.blind;
  if (!f.researching && blind) f.researching = pickBlind(ctx, f);
  if (!f.researching) { f.labsBox += labs; return learned; }
  let bonus = blind ? ctx.data.rules.research.blindBonus : 0;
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
    f.researching = blind ? pickBlind(ctx, f) : nextTowardGoal(ctx, f);
  }
  return learned;
}

/** Every tech still missing on the way to `goal`, the goal included, in an order that can be researched. */
export function routeTo(ctx: Ctx, f: FactionState, goal: string): string[] {
  const out: string[] = [], seen = new Set<string>();
  const walk = (id: string) => {
    if (knows(f, id) || seen.has(id)) return;
    seen.add(id);
    for (const p of ctx.data.techById.get(id)?.prereqs ?? []) walk(p);
    out.push(id);
  };
  walk(goal);
  return out.sort((a, b) => (ctx.data.techById.get(a)?.tier ?? 0) - (ctx.data.techById.get(b)?.tier ?? 0));
}

/** Labs needed for a list of techs taken one after another. Costs rise with each one learned. */
export function routeCost(ctx: Ctx, f: FactionState, route: string[]): number {
  let sum = 0;
  const had = f.techsLearned;
  for (const id of route) { sum += techCost(ctx, f, id); f.techsLearned++; }
  f.techsLearned = had;
  return sum;
}

/** The cheapest available step toward the faction's research goal, if it has one. */
export function nextTowardGoal(ctx: Ctx, f: FactionState): string | null {
  if (!f.goal || knows(f, f.goal)) { f.goal = undefined; return null; }
  const need = new Set(routeTo(ctx, f, f.goal));
  const avail = availableTechs(ctx, f).filter((t) => need.has(t.id)).sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  return avail[0]?.id ?? null;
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
