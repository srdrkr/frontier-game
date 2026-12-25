import type { Effect } from "../../spec/schema";
import { captureSettlement } from "./actions";
import { relState, remember, REL_NAMES } from "./diplomacy";
import { effectsOf, ratingEffects } from "./ratings";
import { grantTech } from "./research";
import { claimTerritory } from "./settlement";
import { Ctx, dist, FactionState, log, Settlement, Unit } from "./state";
import { parts } from "./units";
import { settlementPrice } from "./victory";
import { factionEffects, settlementEffects } from "./yields";

/** Intrusion teams (spec section 14). */

export const isIntrusionTeam = (ctx: Ctx, u: Unit) => parts(ctx, u.design).payload.kind === "intrusion";

const ACTION_TEXT: Record<string, string> = {
  int_datalink: "See this settlement and its surroundings for the rest of the game.",
  int_steal_tech: "Learn a random tech they know and you don't.",
  int_drain: "Take 25% of their Credits (at most 300).",
  int_sabotage: "Destroy a random facility (never the Seat).",
  int_incite: "Throw the settlement into Unrest for 3 turns.",
  int_virus: "Halve their Labs for 5 turns.",
  int_buy_settlement: "The settlement and the units in it defect to you.",
  int_buy_unit: "One unit next to the team defects to you.",
};

function levels(ctx: Ctx, f: FactionState, kind: "intrusionLevels"): number {
  const fx: Effect[] = [...factionEffects(ctx, f), ...ratingEffects(ctx.data, f, "security")];
  return effectsOf(fx, kind).reduce((a, e) => a + ((e as { levels?: number }).levels ?? 0), 0);
}

function costPercent(ctx: Ctx, target: FactionState): number {
  return effectsOf(ratingEffects(ctx.data, target, "security"), "intrusionCostPercent").reduce((a, e) => a + e.percent, 0);
}

export function successChance(ctx: Ctx, f: FactionState, u: Unit, target: FactionState): number {
  const R = ctx.data.rules.intrusion;
  if (factionEffects(ctx, target).some((e) => e.kind === "ruleHook" && e.hook === "immuneToIntrusion")) return 0;
  let bonus = 0;
  for (const m of parts(ctx, u.design).modules) for (const e of m.effects) if (e.kind === "ruleHook" && e.hook === "intrusionSuccess") bonus += Number(e.params?.percent ?? 0);
  for (const e of factionEffects(ctx, f)) if (e.kind === "ruleHook" && e.hook === "intrusionSuccess") bonus += Number(e.params?.percent ?? 0);
  const diff = levels(ctx, target, "intrusionLevels") - levels(ctx, f, "intrusionLevels");
  let p = R.baseSuccess - R.perSecurityLevel * diff + 0.05 * (u.experience - 1);
  p = p + (1 - p) * (bonus / 200);
  return Math.max(0.05, Math.min(0.95, p));
}

export interface IntrusionOption { id: string; name: string; text: string; cost: number; odds: number; ok: boolean; reason: string }

export function intrusionTargets(ctx: Ctx, f: FactionState, u: Unit): Settlement[] {
  return ctx.state.settlements.filter((s) => s.owner !== f.id && dist(ctx.state.map, s.x, s.y, u.x, u.y) <= 1);
}

export function intrusionOptions(ctx: Ctx, f: FactionState, u: Unit, s: Settlement): IntrusionOption[] {
  const target = ctx.state.factions.find((x) => x.id === s.owner)!;
  const odds = successChance(ctx, f, u, target);
  const local = settlementEffects(ctx, target, s).reduce((m, e) => (e.kind === "ruleHook" && e.hook === "localIntrusionCost" ? m * Number(e.params?.mult ?? 1) : m), 1);
  const pct = (1 + costPercent(ctx, target) / 100) * local;
  const immune = effectsOf(ratingEffects(ctx.data, target, "security"), "immuneToBuyout").length > 0;
  const st = relState(ctx, f.id, target.id);
  const treachery = st === "treaty" || st === "pact" ? ` Exposure would break your ${REL_NAMES[st]}.` : "";
  return ctx.data.rules.intrusion.actions.map((a) => {
    let cost = 0, ok = true, reason = "";
    if (a.baseCost === "perSize") cost = Math.round((a.perSize ?? 25) * s.size * pct);
    else if (a.baseCost === "value") cost = Math.round((a.id === "int_buy_settlement" ? settlementPrice(ctx, s) * 3 : 60) * pct);
    if (a.id === "int_steal_tech" && !target.techs.some((t) => !f.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => f.techs.includes(p)))) { ok = false; reason = "They know nothing you can use."; }
    if (a.id === "int_datalink" && f.datalinks.includes(s.id)) { ok = false; reason = "You already have a datalink here."; }
    if (a.id === "int_sabotage" && !s.facilities.some((x) => x !== "fac_seat")) { ok = false; reason = "No facilities to sabotage."; }
    if (a.id === "int_buy_settlement" && (immune || s.id === target.seatId)) { ok = false; reason = s.id === target.seatId ? "A Seat cannot be bought." : "Their Security makes them immune."; }
    if (a.id === "int_buy_unit" && (immune || !ctx.state.units.some((v) => v.owner === target.id && dist(ctx.state.map, v.x, v.y, u.x, u.y) <= 1))) { ok = false; reason = immune ? "Their Security makes them immune." : "No unit next to the team."; }
    if (ok && odds === 0) { ok = false; reason = `${target.def.name} is immune to intrusion.`; }
    if (ok && cost > f.credits) { ok = false; reason = `Costs ${cost} Credits.`; }
    return { id: a.id, name: a.name, text: ACTION_TEXT[a.id] ?? "", cost, odds: a.id === "int_datalink" ? odds ? Math.min(0.95, odds + 0.2) : 0 : odds, ok, reason: reason || treachery.trim() };
  });
}

export interface IntrusionResult { success: boolean; text: string }

export function performIntrusion(ctx: Ctx, f: FactionState, u: Unit, sid: number, actionId: string): IntrusionResult {
  const s = ctx.state.settlements.find((x) => x.id === sid);
  if (!s || !isIntrusionTeam(ctx, u) || u.owner !== f.id || u.movesLeft <= 0) return { success: false, text: "The team can't act now." };
  if (dist(ctx.state.map, s.x, s.y, u.x, u.y) > 1) return { success: false, text: "The team must be next to the settlement." };
  const opt = intrusionOptions(ctx, f, u, s).find((o) => o.id === actionId);
  if (!opt?.ok) return { success: false, text: opt?.reason ?? "Unknown action." };
  const target = ctx.state.factions.find((x) => x.id === s.owner)!;
  const { rng } = ctx.state;
  const R = ctx.data.rules.intrusion;
  f.credits -= opt.cost;
  u.movesLeft = 0;
  if (!rng.chance(opt.odds)) {
    ctx.state.units = ctx.state.units.filter((x) => x !== u);
    let text = `The ${opt.name.toLowerCase()} mission at ${s.name} failed and the team was lost.`;
    if (rng.chance(R.exposeChance)) {
      text += ` ${target.def.name} knows who sent it.`;
      exposed(ctx, f, target);
    }
    log(ctx, "intrusion", text, f.id);
    return { success: false, text };
  }
  let text = "";
  switch (actionId) {
    case "int_datalink": f.datalinks.push(s.id); text = `Datalink established in ${s.name}.`; break;
    case "int_steal_tech": {
      const pool = target.techs.filter((t) => !f.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => f.techs.includes(p)));
      const t = rng.pick(pool);
      grantTech(ctx, f, t, `intrusion in ${s.name}`);
      text = `Stole ${ctx.data.techById.get(t)!.name} from ${s.name}.`;
      break;
    }
    case "int_drain": {
      const amt = Math.min(300, Math.floor(target.credits * 0.25));
      target.credits -= amt; f.credits += amt;
      text = `Drained ${amt} Credits from ${target.def.name}.`;
      break;
    }
    case "int_sabotage": {
      const fac = rng.pick(s.facilities.filter((x) => x !== "fac_seat"));
      s.facilities = s.facilities.filter((x) => x !== fac);
      text = `Sabotaged the ${ctx.data.facilities.find((x) => x.id === fac)?.name ?? fac} in ${s.name}.`;
      break;
    }
    case "int_incite": s.inciteTurns = 3; text = `${s.name} is in Unrest for 3 turns.`; break;
    case "int_virus": target.virusUntil = ctx.state.turn + 5; text = `${target.def.name}'s Labs are halved for 5 turns.`; break;
    case "int_buy_settlement": {
      const units = ctx.state.units.filter((v) => v.x === s.x && v.y === s.y && v.owner === target.id);
      for (const v of units) v.owner = f.id;
      const size = s.size;
      // captureSettlement shrinks the settlement; a purchase keeps it whole.
      s.size = size + 1;
      captureSettlement(ctx, f, s.id);
      for (const v of units) v.home = s.id;
      claimTerritory(ctx);
      text = `${s.name} defected to ${f.def.name}.`;
      break;
    }
    case "int_buy_unit": {
      const v = ctx.state.units.find((x) => x.owner === target.id && dist(ctx.state.map, x.x, x.y, u.x, u.y) <= 1)!;
      v.owner = f.id; v.home = null; v.task = null;
      text = `A ${v.design.name} defected to ${f.def.name}.`;
      break;
    }
  }
  if (rng.chance(R.returnChance)) {
    const home = ctx.state.settlements.find((x) => x.id === u.home && x.owner === f.id) ?? ctx.state.settlements.find((x) => x.owner === f.id);
    if (home) { u.x = home.x; u.y = home.y; u.experience = Math.min(6, u.experience + 1); text += " The team made it home."; }
    else ctx.state.units = ctx.state.units.filter((x) => x !== u);
  } else ctx.state.units = ctx.state.units.filter((x) => x !== u);
  remember(ctx, target, f.id, "Suspected of intrusion", -0.5, 20);
  log(ctx, "intrusion", text, f.id);
  return { success: true, text };
}

function exposed(ctx: Ctx, f: FactionState, target: FactionState) {
  remember(ctx, target, f.id, "Sent intrusion teams against us", -3, 50);
  const st = relState(ctx, f.id, target.id);
  if (st === "treaty" || st === "pact") {
    const drop = ctx.data.rules.diplomacy.treacheryStandingDrop;
    f.standing = Math.min(7, f.standing + drop);
    log(ctx, "treachery", `${f.def.name} was caught running intrusion against its ${REL_NAMES[st]} partner ${target.def.name}`, f.id);
  }
}

/** AI: move toward a rival settlement and act when adjacent. */
export function runIntrusionAI(ctx: Ctx, f: FactionState, u: Unit, moveToward: (u: Unit, x: number, y: number) => string, depth = 0) {
  const map = ctx.state.map;
  const adj = intrusionTargets(ctx, f, u).filter((s) => { const st = relState(ctx, f.id, s.owner); return st === "war" || st === "contact" || st === "truce"; });
  const useless = new Set<number>();
  for (const s of adj) {
    const opts = intrusionOptions(ctx, f, u, s).filter((o) => o.ok && o.cost <= f.credits * 0.5);
    const pick = opts.find((o) => o.id === "int_steal_tech") ?? opts.find((o) => o.id === "int_drain") ?? opts.find((o) => o.id === "int_sabotage");
    if (pick) { performIntrusion(ctx, f, u, s.id, pick.id); return; }
    useless.add(s.id);
  }
  if (depth > 0) return;
  const targets = ctx.state.settlements
    .filter((s) => { const st = relState(ctx, f.id, s.owner); return s.owner !== f.id && !useless.has(s.id) && (st === "war" || st === "contact" || st === "truce"); })
    .sort((a, b) => dist(map, a.x, a.y, u.x, u.y) - dist(map, b.x, b.y, u.x, u.y));
  const t = targets[0];
  if (!t || dist(map, t.x, t.y, u.x, u.y) > 25) return;
  moveToward(u, t.x, t.y);
  const again = intrusionTargets(ctx, f, u).find((s) => s.id === t.id);
  if (again && u.movesLeft > 0) runIntrusionAI(ctx, f, u, moveToward, 1);
}
