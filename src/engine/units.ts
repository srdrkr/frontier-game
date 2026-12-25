import type { Frame, Payload, Shielding, Core, Module } from "../../spec/schema";
import { effectsOf, ratingEffects } from "./ratings";
import { Ctx, Design, FactionState, hasSpecial, rivalEdge, specialParam, Settlement, Unit } from "./state";
import { factionEffects, knows, settlementEffects } from "./yields";

export const available = (ctx: Ctx, f: FactionState, id: string) => {
  const req = ctx.data.requires.get(id);
  return !req || knows(f, req);
};

export function parts(ctx: Ctx, d: Design) {
  const rem = ctx.data.rules.remnant.units.find((r) => r.id === d.frame);
  const frame = (rem
    ? { id: rem.id, name: rem.name, domain: rem.domain, moves: Math.max(1, rem.moves), costFactor: 1, traits: rem.traits }
    : ctx.data.frames.find((x) => x.id === d.frame)) as Frame;
  const payload = ctx.data.payloads.find((x) => x.id === d.payload) as Payload;
  const shielding = ctx.data.shielding.find((x) => x.id === d.shielding) as Shielding;
  const core = ctx.data.cores.find((x) => x.id === d.core) as Core;
  const modules = d.modules.map((m) => ctx.data.modules.find((x) => x.id === m) as Module);
  if (!frame || !payload || !shielding || !core || modules.some((m) => !m)) throw new Error(`bad design ${d.id}`);
  return { frame, payload, shielding, core, modules };
}

export const isCombat = (ctx: Ctx, d: Design) => parts(ctx, d).payload.kind === "combat";

export function attackValue(ctx: Ctx, d: Design): number | "signal" {
  const a = parts(ctx, d).payload.attack;
  return a === null ? 0 : a;
}
export function defenseValue(ctx: Ctx, d: Design): number | "signal" {
  return parts(ctx, d).shielding.defense;
}

/** Design cost in rows, before Industry and prototype surcharge. Formula from spec section 9. */
export function designRows(ctx: Ctx, d: Design): number {
  const { frame, payload, shielding, core, modules } = parts(ctx, d);
  const R = ctx.data.rules.unitCost;
  const att = typeof payload.attack === "number" ? payload.attack : 10;
  const def = typeof shielding.defense === "number" ? shielding.defense : 6;
  const modCost = modules.reduce((sum, m) => {
    if (m.cost !== "ratio") return sum + m.cost;
    return sum + (att <= def ? 0 : att <= 2 * def ? 1 : 2);
  }, 0);
  const base = payload.kind === "combat" ? ((payload.cost + shielding.cost) * frame.costFactor) / 2 : payload.cost * Math.max(1, frame.costFactor / 2);
  const rows = Math.ceil((base * (1 + R.moduleCostStep * modCost)) / core.costDivisor) + 1;
  return Math.max(R.minRows, rows);
}

/** Industry rating multiplier on Materials costs (e.g. 0.9 for Industry +1). */
export function industryMult(ctx: Ctx, f: FactionState): number {
  const pct = effectsOf(ratingEffects(ctx.data, f, "industry"), "buildCostPercent").reduce((s, e) => s + e.percent, 0);
  return (1 + pct / 100) * (f.human ? 1 : rivalEdge(ctx)?.aiMaterialsCost ?? 1);
}

/** Discounts on one kind of build, from breakthroughs. */
export function categoryMult(ctx: Ctx, f: FactionState, kind: string): number {
  const pct = effectsOf(factionEffects(ctx, f), "buildCostPercent").filter((e) => !e.category || e.category === kind).reduce((s, e) => s + e.percent, 0);
  return Math.max(0.4, 1 + pct / 100);
}

export function unitCostMaterials(ctx: Ctx, f: FactionState, s: Settlement, d: Design): number {
  const p = parts(ctx, d);
  let rows = designRows(ctx, d);
  const prototypeFree =
    f.builtDesigns.includes(d.id) ||
    hasSpecial(f, "iterativeDeployment") ||
    settlementEffects(ctx, f, s).some((e) => e.kind === "ruleHook" && e.hook === "noPrototypeCost");
  if (!prototypeFree && p.payload.kind === "combat") rows *= ctx.data.rules.unitCost.prototypeMultiplier;
  if (hasSpecial(f, "launchCadence") && p.frame.domain === "air") rows *= specialParam(f, "launchCadence", "airCostMult", 0.75);
  if (hasSpecial(f, "scalingPolicy") && p.payload.kind === "combat") {
    // Force-tier payloads cost more until a same-or-higher tier safety (Insight) tech is known.
    const tech = ctx.data.requires.get(p.payload.id);
    const tier = tech ? ctx.data.techById.get(tech)?.tier ?? 0 : 0;
    const safe = f.techs.some((t) => {
      const tt = ctx.data.techById.get(t);
      return tt && tt.flavor.insight >= 4 && (tt.tier ?? 0) >= tier;
    });
    if (!safe) rows *= 1 + specialParam(f, "scalingPolicy", "forceUnitCostPenalty", 0.1);
  }
  if (hasSpecial(f, "leanBuild")) rows *= specialParam(f, "leanBuild", "costMult", 0.8);
  return Math.round(rows * ctx.data.rules.settlement.rowMaterials * industryMult(ctx, f) * categoryMult(ctx, f, "unit"));
}

export function makeDesign(ctx: Ctx, frame: string, payload: string, shielding: string, core: string, modules: string[] = []): Design {
  const nm = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? id;
  const pl = ctx.data.payloads.find((p) => p.id === payload);
  // e.g. "Pulse Rifle Walker (Plate)", "Settler Module", "Shapers Kit Hover, Fusion"
  const fr = frame === "frame_walker" ? "" : ` ${nm(ctx.data.frames, frame)}`;
  const base = pl?.kind === "combat" ? `${nm(ctx.data.payloads, payload)}${fr || " Walker"}` : `${nm(ctx.data.payloads, payload)}${fr}`;
  const extras = [shielding !== "sh_none" ? nm(ctx.data.shielding, shielding) : "", core !== "core_fission" ? nm(ctx.data.cores, core) : "", ...modules.map((m) => nm(ctx.data.modules, m))].filter(Boolean);
  const name = extras.length ? `${base} (${extras.join(", ")})` : base;
  return { id: [frame, payload, shielding, core, ...modules].join("|"), name, frame, payload, shielding, core, modules };
}

export function bestAvailable<T extends { id: string }>(ctx: Ctx, f: FactionState, list: T[], score: (t: T) => number): T | undefined {
  return list.filter((x) => available(ctx, f, x.id)).sort((a, b) => score(b) - score(a))[0];
}

export function createUnit(ctx: Ctx, owner: string, d: Design, x: number, y: number, home: number | null, experience = 1): Unit {
  const core = ctx.data.cores.find((c) => c.id === d.core)!;
  const u: Unit = {
    id: ctx.state.nextId++,
    owner,
    design: d,
    x, y,
    health: core.health,
    maxHealth: core.health,
    experience,
    movesLeft: 0,
    home,
    carried: {},
    task: null,
    obeliskUsed: false,
    coOptTurns: 0,
  };
  ctx.state.units.push(u);
  return u;
}

export const unitMoves = (ctx: Ctx, u: Unit): number => {
  if (u.owner === "remnant") return 0; // handled by remnant module
  const p = parts(ctx, u.design), f = ctx.state.factions.find((x) => x.id === u.owner);
  const extra = effectsOf([...(f ? factionEffects(ctx, f) : []), ...p.modules.flatMap((m) => m.effects)], "movementBonus").filter((e) => e.domain === p.frame.domain).reduce((s, e) => s + e.amount, 0);
  return (p.frame.moves + (p.frame.moves > 0 ? extra : 0)) * ctx.data.rules.movement.thirds;
};
