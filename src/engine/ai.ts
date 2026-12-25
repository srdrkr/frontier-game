import type { CharterCategory, Rating } from "../../spec/schema";
import { canFoundAt, found, improvementOptions, moveToward, terraformTurns, workTerraform } from "./actions";
import { berth, isAttacker as goesOut, isPort, landId, planCampaign, threatsTo } from "./campaign";
import { runIntrusionAI } from "./intrusion";
import { attackTile } from "./combat";
import { siteScore } from "./map";
import { canStartComputeCorner, computeCornerPrice, startComputeCorner } from "./victory";
import { level, refreshRatings } from "./ratings";
import { charterChoiceAvailable, clampSliders, setCharter, sliderCap } from "./research";
import { buildCost, evaluate, isMilitary, rushBuy, rushCost } from "./settlement";
import { sparkWants } from "./sparks";
import { BuildItem, Ctx, Design, dist, FactionState, finalBid, isSea, log, neighbors, Settlement, tileAt, Unit, workRadius } from "./state";
import { available, bestAvailable, makeDesign, parts } from "./units";
import { factionEffects, settlementEffects, tileYield } from "./yields";

type Goal = "expand" | "discover" | "build" | "conquer";
const goalWeight = (f: FactionState, g: Goal) => f.def.aiWeights[g] ?? 1;

/**
 * Values a whole charter by projecting one turn of every settlement under it (economy, mood, waste),
 * plus weights for ratings a one-turn projection can't see (Growth, Resolve, Logistics, Security, Accord).
 */
function charterValue(ctx: Ctx, f: FactionState, mine: Settlement[]): number {
  refreshRatings(ctx, f);
  const disc = 1 + goalWeight(f, "discover") * 0.1, bld = 1 + goalWeight(f, "build") * 0.08;
  let v = 0;
  const fx = factionEffects(ctx, f);
  for (const s of mine) {
    const local = settlementEffects(ctx, f, s);
    const all = [...local, ...fx];
    let ev = evaluate(ctx, f, s, local, fx, all, 0);
    for (let k = 1; ev.unrest && k < s.size; k++) ev = evaluate(ctx, f, s, local, fx, all, k);
    v += ev.credits * bld + ev.labs * disc * 1.6 + ev.yields.materials * 1.6 * bld + Math.min(4, ev.yields.nutrients - 2 * s.size) * 1.2;
    v += ev.inspired * 0.6 - (ev.unrest ? 12 : 0) - s.specialists.length * 0.8;
  }
  const n = Math.max(1, mine.length);
  const lv = (r: Rating) => level(ctx.data, f, r);
  const units = ctx.state.units.filter((u) => u.owner === f.id && isMilitary(ctx, u.design)).length;
  v += lv("growth") * n * (0.5 + 0.25 * goalWeight(f, "expand"));
  v += lv("resolve") * (0.1 * units + (f.atWar.length ? n : 0));
  v += Math.min(lv("logistics"), 3) * Math.min(units / n, 3) * n * 0.3;
  v += lv("security") * n * 0.25;
  v += lv("accord") * n * (0.4 + mine.reduce((a, s) => a + s.stress, 0) / n / 60);
  v += lv("industry") * n * 0.9 * bld;
  if (lv("order") <= -3 && f.atWar.length) v -= 3 * n;
  // A one-turn projection undervalues lost research, so steer clear of deep waste.
  v -= Math.max(0, -2 - lv("coordination")) * 3 * n;
  for (const id of Object.values(f.charter)) if (id === f.def.favored) v += 2.5 + 0.6 * n;
  return v;
}

function choosePolicies(ctx: Ctx, f: FactionState) {
  if (ctx.state.turn % 10 !== 1) return;
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  if (!mine.length) return;
  for (const cat of ["governance", "economy", "values", "horizon"] as CharterCategory[]) {
    const options = ctx.data.charter.filter((c) => c.category === cat && charterChoiceAvailable(ctx, f, c.id));
    if (options.length < 2) continue;
    const current = f.charter[cat];
    let best = current, bestV = -Infinity;
    for (const c of options) {
      f.charter[cat] = c.id;
      const val = charterValue(ctx, f, mine) * (c.id === current ? 1.04 : 1); // switching costs unrest
      if (val > bestV) { bestV = val; best = c.id; }
    }
    f.charter[cat] = current;
    refreshRatings(ctx, f);
    if (best !== current) setCharter(ctx, f, cat, best);
  }
}

/** Saving up for the Compute Corner (Market victory). */
function wantsMarket(ctx: Ctx, f: FactionState): boolean {
  if (ctx.state.market || f.seatId === null || !f.techs.includes("m_market") || goalWeight(f, "build") < 2) return false;
  const price = computeCornerPrice(ctx, f);
  return price <= f.credits + Math.max(0, f.lastIncome ?? 0) * (10 + 6 * goalWeight(f, "build"));
}

function setSliders(ctx: Ctx, f: FactionState) {
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  const unrest = mine.filter((s) => s.last.unrest || s.last.restless > s.last.inspired).length;
  const cap = sliderCap(ctx, f);
  let morale = unrest > mine.length / 3 ? 30 : unrest > 0 ? 20 : 10;
  let credits = wantsMarket(ctx, f) ? 100 : f.credits < 30 ? 50 : f.credits > 300 ? 20 : 35;
  morale = Math.min(cap, morale);
  credits = Math.min(cap, credits);
  f.sliders = { credits, morale, labs: Math.min(cap, 100 - credits - morale) };
  clampSliders(ctx, f);
}

export function updateDesigns(ctx: Ctx, f: FactionState) {
  const core = bestAvailable(ctx, f, ctx.data.cores, (c) => c.level)!;
  const weapon = bestAvailable(ctx, f, ctx.data.payloads.filter((p) => p.kind === "combat" && typeof p.attack === "number" && p.attack < 50), (p) => p.attack as number)!;
  const armor = bestAvailable(ctx, f, ctx.data.shielding.filter((s) => typeof s.defense === "number"), (s) => s.defense as number)!;
  const fast = bestAvailable(ctx, f, ctx.data.frames.filter((x) => x.domain === "land"), (x) => x.moves)!;
  const ship = ctx.data.frames.filter((x) => x.domain === "sea" && available(ctx, f, x.id)).sort((a, b) => b.moves - a.moves)[0];
  const shapersMod = available(ctx, f, "mod_heavy_shapers") ? ["mod_heavy_shapers"] : [];
  const add = (d: Design) => { if (!f.designs.some((x) => x.id === d.id) && !f.retiredDesigns?.includes(d.id)) f.designs.push(d); return d; };
  return {
    defender: add(makeDesign(ctx, "frame_walker", weakest(ctx, f), armor.id, core.id)),
    attacker: add(makeDesign(ctx, fast.id, weapon.id, armor.cost > 3 ? midArmor(ctx, f) : armor.id, core.id)),
    settler: f.designs.find((d) => d.payload === "pay_settler_module")!,
    shapers: add(makeDesign(ctx, "frame_walker", "pay_shapers_kit", "sh_none", "core_fission", shapersMod)),
    convoy: f.human && available(ctx, f, "pay_convoy_hold") ? add(makeDesign(ctx, fast.id, "pay_convoy_hold", "sh_none", core.id)) : null,
    ship: ship ? add(makeDesign(ctx, ship.id, weapon.id, armor.cost > 3 ? midArmor(ctx, f) : armor.id, core.id)) : null,
    transport: f.human && ship && available(ctx, f, "pay_transport_bay") ? add(makeDesign(ctx, ship.id, "pay_transport_bay", "sh_none", core.id)) : null,
    intrusion: available(ctx, f, "pay_intrusion_kit") ? add(makeDesign(ctx, fast.id, "pay_intrusion_kit", "sh_none", core.id)) : null,
  };
}
const weakest = (ctx: Ctx, f: FactionState) => {
  const combat = ctx.data.payloads.filter((p) => p.kind === "combat" && typeof p.attack === "number" && available(ctx, f, p.id)).sort((a, b) => (a.attack as number) - (b.attack as number));
  // defenders carry a mid-low weapon so they can still hit back
  return combat[Math.min(1, combat.length - 1)]!.id;
};
const midArmor = (ctx: Ctx, f: FactionState) => {
  const list = ctx.data.shielding.filter((s) => typeof s.defense === "number" && available(ctx, f, s.id)).sort((a, b) => (a.defense as number) - (b.defense as number));
  return list[Math.floor(list.length / 2)]!.id;
};

const facilityValue: Record<string, (ctx: Ctx, f: FactionState, s: Settlement) => number> = {
  fac_commons: (_c, _f, s) => (s.last.restless > 0 ? 6 : s.size >= 4 ? 2 : 0),
  fac_pantry: (_c, _f, s) => (s.size >= 2 ? 3 : 1),
  fac_data_node: (_c, f, s) => s.last.labs * 0.5 * (0.6 + goalWeight(f, "discover") * 0.15),
  fac_exchange: (_c, _f, s) => s.last.credits * 0.5,
  fac_perimeter_wall: (_c, f) => (f.atWar.length ? 5 : 0.5),
  fac_habitat_expansion: (_c, _f, s) => (s.size >= 6 ? 8 : 0),
  fac_habitat_tower: (_c, _f, s) => (s.size >= 13 ? 8 : 0),
  fac_immersion_theater: (_c, _f, s) => (s.last.restless > 1 ? 5 : 0),
  fac_med_center: (_c, _f, s) => s.last.labs * 0.4,
  fac_fusion_lab: (_c, _f, s) => (s.last.labs + s.last.credits) * 0.45,
  fac_quantum_lab: (_c, _f, s) => (s.last.labs + s.last.credits) * 0.45,
  fac_assembly_line: (_c, _f, s) => s.last.materials * 0.5,
  fac_nano_fab: (_c, _f, s) => s.last.materials * 0.5,
  fac_remnant_preserve: (_c, _f, s) => (s.stress > 20 ? 4 : 0.5),
  fac_remnant_study_lab: () => 1.5,
  fac_command_post: (_c, f) => (f.atWar.length ? 2 : 0),
  fac_garden_atrium: (_c, _f, s) => (s.size >= 8 ? 4 : 0),
  fac_relay_hub: (ctx, f, s) => {
    const seat = ctx.state.settlements.find((x) => x.id === f.seatId);
    return seat && dist(ctx.state.map, seat.x, seat.y, s.x, s.y) > 10 && s.size >= 4 ? 4 : 0;
  },
};

export function chooseBuild(ctx: Ctx, f: FactionState, s: Settlement, d: ReturnType<typeof updateDesigns>): BuildItem {
  const mine = ctx.state.settlements.filter((x) => x.owner === f.id);
  const myUnits = ctx.state.units.filter((u) => u.owner === f.id);
  const garrison = myUnits.filter((u) => u.x === s.x && u.y === s.y && isMilitary(ctx, u.design)).length;
  if (garrison === 0 && !myUnits.some((u) => u.task?.kind === "garrison" && u.task && u.home === s.id)) return { kind: "unit", design: d.defender };
  const settlersOut = myUnits.filter((u) => u.design.payload === "pay_settler_module").length + mine.filter((x) => x.build.kind === "unit" && x.build.design.payload === "pay_settler_module").length;
  const targetCount = 4 + goalWeight(f, "expand") * 3 + Math.floor(ctx.state.turn / 40);
  if (s.size >= 2 && mine.length + settlersOut < targetCount && settlersOut < 2 + Math.floor(mine.length / 3) && hasRoomToExpand(ctx, f, s)) return { kind: "unit", design: d.settler };
  const shapers = myUnits.filter((u) => u.design.payload === "pay_shapers_kit").length;
  if (shapers < Math.min(10, Math.ceil(mine.length * 0.7)) && (s.size >= 2 || shapers === 0)) return { kind: "unit", design: d.shapers };
  if (f.atWar.length && garrison < 2) return { kind: "unit", design: d.defender };
  // A governor sees an invasion coming and mans the walls.
  const coming = f.human ? threatsTo(ctx, f).filter((t) => t.at === s).reduce((a, t) => a + t.left, 0) : 0;
  if (coming && garrison < Math.min(6, coming + 1)) return { kind: "unit", design: d.defender };
  // Landmarks
  const lms = ctx.data.landmarks.filter((l) => typeof l.rows === "number" && available(ctx, f, l.id) && !ctx.state.landmarkOwners[l.id] && !mine.some((x) => x.build.kind === "landmark" && x.build.id === l.id));
  const best = mine.slice().sort((a, b) => b.last.materials - a.last.materials)[0];
  if (lms.length && best === s && s.last.materials >= 6) {
    const lm = lms.sort((a, b) => lmScore(f, b) - lmScore(f, a))[0]!;
    if (lmScore(f, lm) > 2 || lm.id.startsWith("lm_keystone")) return { kind: "landmark", id: lm.id };
  }
  // Intrusion teams: now and then, against rivals who know more.
  if (d.intrusion && s.size >= 4 && !myUnits.some((u) => u.design.payload === "pay_intrusion_kit") && ctx.state.rng.chance(0.05 + 0.02 * goalWeight(f, "conquer"))) {
    const ahead = f.contacts.some((c) => (ctx.state.factions.find((x) => x.id === c)?.techs.length ?? 0) > f.techs.length);
    if (ahead || f.atWar.length) return { kind: "unit", design: d.intrusion };
  }
  // Military if aggressive and at war
  const bid = finalBid(ctx);
  if (bid?.faction === f.id && s.id === bid.settlement && s.build.kind !== "landmark" && garrison < 8) return { kind: "unit", design: d.defender };
  if (bid && f.atWar.includes(bid.faction) && ctx.state.rng.chance(0.6)) return { kind: "unit", design: d.attacker };
  // A campaign wants troops from the best workshops, and a ship or two if it goes by sea.
  const drive = f.campaign?.stage === "gather" && mine.slice().sort((a, b) => b.last.materials - a.last.materials).indexOf(s) < 2 + mine.length / 4 ? 0.35 : 0;
  if (d.ship && f.atWar.length && isPort(ctx, s) && ctx.state.rng.chance(f.campaign?.bySea ? 0.25 : 0.06) && myUnits.filter((u) => u.design.frame === d.ship!.frame).length < 1 + mine.length / 6) return { kind: "unit", design: d.ship };
  if (f.atWar.length && ctx.state.rng.chance(0.15 + 0.08 * goalWeight(f, "conquer") + drive)) return { kind: "unit", design: d.attacker };
  // Facilities by value per cost
  const opts = ctx.data.facilities.filter((x) => !s.facilities.includes(x.id) && available(ctx, f, x.id) && facilityValue[x.id]);
  const scored = opts.map((x) => ({ x, v: (facilityValue[x.id]!(ctx, f, s) + (sparkWants(ctx, f).includes(x.id) ? 1.5 : 0)) / Math.max(1, buildCost(ctx, f, s, { kind: "facility", id: x.id }) / 40) - x.upkeep * 0.4 })).filter((o) => o.v > 0.5).sort((a, b) => b.v - a.v);
  if (scored.length && (f.credits > 0 || scored[0]!.x.upkeep === 0)) return { kind: "facility", id: scored[0]!.x.id };
  // orbitals late
  const orb = ctx.data.orbitals.find((o) => available(ctx, f, o.id) && (f.orbitals[o.id] ?? 0) < mine.length);
  if (orb && s.last.materials >= 10) return { kind: "orbital", id: orb.id };
  if (garrison < 2 && ctx.state.rng.chance(0.3)) return { kind: "unit", design: d.defender };
  return { kind: "stockpile" };
}
const lmScore = (f: FactionState, l: { aiWeights?: Partial<Record<Goal, number>> }) =>
  Object.entries(l.aiWeights ?? {}).reduce((s, [g, w]) => s + (w ?? 0) * goalWeight(f, g as Goal) * 0.3, 0);

function hasRoomToExpand(ctx: Ctx, f: FactionState, s: Settlement): boolean {
  return !!findSite(ctx, f, s.x, s.y, 12);
}

function findSite(ctx: Ctx, f: FactionState, x: number, y: number, radius: number): { x: number; y: number } | null {
  const { map } = ctx.state;
  let best: { x: number; y: number } | null = null, bestScore = -Infinity;
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      const t = tileAt(map, x + dx, y + dy);
      if (!t || !canFoundAt(ctx, f, t) || t.cover === "lattice") continue;
      const near = ctx.state.settlements.some((s) => dist(map, s.x, s.y, t.x, t.y) < 3);
      if (near) continue;
      const claimed = ctx.state.units.some((u) => u.owner === f.id && u.task?.kind === "goto" && u.task.then === "found" && dist(map, u.task.x, u.task.y, t.x, t.y) < 3);
      if (claimed) continue;
      const sc = siteScore(map, t) - dist(map, x, y, t.x, t.y) * 1.2 + (ctx.state.settlements.some((s) => s.owner === f.id && dist(map, s.x, s.y, t.x, t.y) <= 4) ? 3 : 0);
      if (sc > bestScore) { bestScore = sc; best = { x: t.x, y: t.y }; }
    }
  return best;
}

export function runSettler(ctx: Ctx, f: FactionState, u: Unit) {
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  if (!mine.length) {
    // first landing: found where we stand if possible
    if (found(ctx, f, u)) return;
  }
  const { map } = ctx.state;
  const open = (x: number, y: number) => {
    const t = tileAt(map, x, y);
    return !!t && canFoundAt(ctx, f, t) && t.cover !== "lattice" && !ctx.state.settlements.some((s) => dist(map, s.x, s.y, x, y) < 3);
  };
  // Someone settled near our target: look close first rather than wandering across the map.
  if (u.task?.kind === "goto" && u.task.then === "found" && !open(u.task.x, u.task.y)) u.task = null;
  if (u.task?.kind !== "goto" || u.task.then !== "found") {
    const site = findSite(ctx, f, u.x, u.y, 5) ?? findSite(ctx, f, u.x, u.y, 12);
    if (!site) { u.task = null; return; }
    u.task = { kind: "goto", x: site.x, y: site.y, then: "found" };
  }
  const r = moveToward(ctx, u, u.task.x, u.task.y);
  if (r === "arrived") {
    if (!found(ctx, f, u)) u.task = null;
  } else if (r === "blocked") {
    u.task = null;
    if (open(u.x, u.y)) found(ctx, f, u);
  }
}

export function runShapers(ctx: Ctx, f: FactionState, u: Unit) {
  if (u.task?.kind === "terraform") return workTerraform(ctx, u);
  const pickJob = () => {
    const mine = ctx.state.settlements.filter((s) => s.owner === f.id && dist(ctx.state.map, s.x, s.y, u.x, u.y) <= 10);
    let best: { x: number; y: number; imp: string; score: number } | null = null;
    const W = ctx.state.map.width;
    const reserved = new Set<number>();
    for (const o of ctx.state.units) {
      if (o === u || o.owner !== f.id) continue;
      if (o.task?.kind === "goto" && o.task.then === "terraform") reserved.add(o.task.y * W + o.task.x);
      if (o.task?.kind === "terraform") reserved.add(o.y * W + o.x);
    }
    for (const s of mine) {
      for (const t of workRadius(ctx.state.map, s.x, s.y)) {
        if (t.owner !== f.id || t.settlement !== null) continue;
        if (reserved.has(t.y * W + t.x)) continue;
        const opts = improvementOptions(ctx, f, t);
        for (const imp of opts) {
          const gain = improvementGain(ctx, f, t, imp, s);
          if (gain <= 0) continue;
          const sc = gain * (t.workedBy === s.id ? 1.5 : 1) - dist(ctx.state.map, u.x, u.y, t.x, t.y) * 0.3;
          if (!best || sc > best.score) best = { x: t.x, y: t.y, imp, score: sc };
        }
      }
    }
    return best;
  };
  if (u.task?.kind !== "goto") {
    const job = pickJob();
    if (!job) return;
    u.task = { kind: "goto", x: job.x, y: job.y, then: "terraform", improvement: job.imp };
  }
  const r = moveToward(ctx, u, u.task.x, u.task.y);
  if (r === "arrived") {
    const imp = u.task.improvement;
    const t = tileAt(ctx.state.map, u.x, u.y)!;
    if (imp && improvementOptions(ctx, f, t).includes(imp)) u.task = { kind: "terraform", improvement: imp, turnsLeft: terraformTurns(ctx, f, u, imp) };
    else u.task = null;
  } else if (r === "blocked") u.task = null;
}

function improvementGain(ctx: Ctx, f: FactionState, t: ReturnType<typeof tileAt> & {}, imp: string, s: Settlement): number {
  const before = tileYield(ctx, f, t, s);
  const saved = { imps: [...t.improvements], cover: t.cover, rock: t.rockiness };
  const def = ctx.data.improvements.find((x) => x.id === imp)!;
  if (imp === "imp_clear_lattice") return 3;
  if (["imp_road", "imp_rail", "imp_sensor", "imp_bunker", "imp_airstrip", "imp_plant_lattice", "imp_raise_land", "imp_lower_land", "imp_spring", "imp_grove", "imp_reflector", "imp_condenser"].includes(imp)) return imp === "imp_condenser" && t.rainfall < 2 ? 1.5 : 0;
  t.improvements = t.improvements.filter((x) => !def.excludes.includes(x)).concat(imp);
  if (imp === "imp_level") t.rockiness = Math.max(0, t.rockiness - 1);
  const after = tileYield(ctx, f, t, s);
  t.improvements = saved.imps; t.cover = saved.cover; t.rockiness = saved.rock;
  const v = (y: typeof before) => y.nutrients * 1.3 + y.materials * 1.4 + y.power * 1.0;
  return (v(after) - v(before)) / Math.max(1, def.turns / 4) - def.stressWeight * 2 + (sparkWants(ctx, f).includes(imp) ? 0.8 : 0);
}

export function runMilitary(ctx: Ctx, f: FactionState, u: Unit) {
  const map = ctx.state.map;
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  const p = parts(ctx, u.design);
  if (p.frame.domain === "sea") return runShip(ctx, f, u);
  if (p.frame.domain !== "land") return;
  const here = mine.find((s) => s.x === u.x && s.y === u.y);
  const garrisonHere = here ? ctx.state.units.filter((v) => v.owner === f.id && v.x === u.x && v.y === u.y && isMilitary(ctx, v.design)).length : 0;
  // hunt Remnant units near our settlements
  const dry = (v: Unit) => !isSea(tileAt(map, v.x, v.y)!) || dist(map, v.x, v.y, u.x, u.y) <= 1; // don't wade out after things at sea
  const camp = f.campaign, onCampaign = camp?.stage === "go" && camp.force.includes(u.id);
  const threats = onCampaign ? [] : ctx.state.units.filter((v) => dry(v) && (v.owner === "remnant" || f.atWar.includes(v.owner)) && mine.some((s) => dist(map, s.x, s.y, v.x, v.y) <= 4));
  const isAttacker = goesOut(ctx, u);
  if (threats.length && (isAttacker || (here && garrisonHere > 1) || !here)) {
    const t = threats.sort((a, b) => dist(map, a.x, a.y, u.x, u.y) - dist(map, b.x, b.y, u.x, u.y))[0]!;
    if (dist(map, t.x, t.y, u.x, u.y) <= 6) { moveToward(ctx, u, t.x, t.y); return; }
  }
  if (onCampaign) {
    const goal = ctx.state.settlements.find((s) => s.id === camp.target);
    if (goal) { moveToward(ctx, u, goal.x, goal.y); return; }
  }
  // Gathering: attackers meet at the settlement the campaign sets out from, but nobody leaves a town empty.
  if (camp?.stage === "gather" && isAttacker && (!here || garrisonHere > 1)) {
    const hub = ctx.state.settlements.find((s) => s.id === camp.from);
    if (hub && dist(map, hub.x, hub.y, u.x, u.y) <= 30) { if (hub !== here) moveToward(ctx, u, hub.x, hub.y); return; }
  }
  // war: attackers march on the nearest enemy settlement
  const bid = finalBid(ctx);
  if (isAttacker && bid && f.atWar.includes(bid.faction)) {
    const seat = ctx.state.settlements.find((s) => s.id === bid.settlement);
    if (seat && dist(map, seat.x, seat.y, u.x, u.y) <= 45) { moveToward(ctx, u, seat.x, seat.y); return; }
  }
  if (isAttacker && f.atWar.length) {
    const home = landId(ctx, u.x, u.y), targets = ctx.state.settlements.filter((s) => f.atWar.includes(s.owner) && landId(ctx, s.x, s.y) === home);
    const t = targets.sort((a, b) => dist(map, a.x, a.y, u.x, u.y) - dist(map, b.x, b.y, u.x, u.y))[0];
    if (t && dist(map, t.x, t.y, u.x, u.y) <= 25) { moveToward(ctx, u, t.x, t.y); return; }
  }
  if (here && garrisonHere <= 2) { u.task = { kind: "garrison" }; return; }
  // otherwise go garrison the least defended settlement
  const needy = mine
    .map((s) => ({ s, g: ctx.state.units.filter((v) => v.owner === f.id && v.x === s.x && v.y === s.y && isMilitary(ctx, v.design)).length }))
    .sort((a, b) => a.g - b.g || dist(map, a.s.x, a.s.y, u.x, u.y) - dist(map, b.s.x, b.s.y, u.x, u.y))[0];
  if (needy && needy.g < 2) moveToward(ctx, u, needy.s.x, needy.s.y);
}

/** Warships guard the coast, sail with a landing, and shell what it's aimed at. */
function runShip(ctx: Ctx, f: FactionState, u: Unit) {
  const map = ctx.state.map, ports = ctx.state.settlements.filter((s) => s.owner === f.id && isPort(ctx, s));
  const foes = ctx.state.units.filter((v) => (v.owner === "remnant" || f.atWar.includes(v.owner)) && isSea(tileAt(map, v.x, v.y)!) && (dist(map, v.x, v.y, u.x, u.y) <= 6 || ports.some((s) => dist(map, s.x, s.y, v.x, v.y) <= 5)));
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => dist(map, a.x, a.y, u.x, u.y) - dist(map, b.x, b.y, u.x, u.y);
  const port = ports.slice().sort(near)[0];
  if (u.health < u.maxHealth / 2 && port) { moveToward(ctx, u, port.x, port.y); return; }
  const foe = foes.sort(near)[0];
  if (foe && dist(map, foe.x, foe.y, u.x, u.y) <= 10) { moveToward(ctx, u, foe.x, foe.y); return; }
  const c = f.campaign, goal = c?.stage === "go" && c.bySea ? ctx.state.settlements.find((s) => s.id === c.target) : undefined;
  if (goal && isPort(ctx, goal)) {
    if (dist(map, goal.x, goal.y, u.x, u.y) <= 1) {
      if (ctx.state.units.some((v) => v.x === goal.x && v.y === goal.y && v.owner === goal.owner) && u.movesLeft > 0) { attackTile(ctx, u, goal.x, goal.y); u.movesLeft = 0; }
      return;
    }
    const b = berth(ctx, u, goal);
    if (b) { moveToward(ctx, u, b.x, b.y); return; }
  }
  if (port && dist(map, port.x, port.y, u.x, u.y) > 2) moveToward(ctx, u, port.x, port.y);
}

export function runScout(ctx: Ctx, f: FactionState, u: Unit) {
  const map = ctx.state.map;
  if (u.task?.kind !== "goto") {
    const features = map.tiles.filter((t) => (t.feature === "cache" || t.feature === "arbiterWreck" || (t.feature === "obelisk" && !u.obeliskUsed)) && dist(map, t.x, t.y, u.x, u.y) <= 15 && !isSea(t));
    const t = features.sort((a, b) => dist(map, a.x, a.y, u.x, u.y) - dist(map, b.x, b.y, u.x, u.y))[0];
    if (!t) return runMilitary(ctx, f, u);
    u.task = { kind: "goto", x: t.x, y: t.y };
  }
  const r = moveToward(ctx, u, u.task.x, u.task.y);
  if (r !== "moving" && r !== "fought") u.task = null;
}

export function aiTurn(ctx: Ctx, f: FactionState) {
  choosePolicies(ctx, f);
  setSliders(ctx, f);
  const designs = updateDesigns(ctx, f);
  for (const s of ctx.state.settlements.filter((x) => x.owner === f.id)) {
    if (s.build.kind === "stockpile" || (s.build.kind === "landmark" && ctx.state.landmarkOwners[s.build.id])) {
      const next = chooseBuild(ctx, f, s, designs);
      // retool: keep progress within a category, lose half across
      if (next.kind !== s.build.kind && s.materialBox > ctx.data.rules.settlement.retool.exemptMaterials && s.build.kind !== "stockpile")
        s.materialBox = Math.round(ctx.data.rules.settlement.retool.exemptMaterials + (s.materialBox - ctx.data.rules.settlement.retool.exemptMaterials) * (1 - ctx.data.rules.settlement.retool.crossCategoryLoss));
      s.build = next;
    }
  }
  if (canStartComputeCorner(ctx, f).ok && wantsMarket(ctx, f)) startComputeCorner(ctx, f);
  // Spend surplus Credits finishing the cheapest builds (never Landmarks unless rich).
  const reserve = wantsMarket(ctx, f) ? Infinity : 60 + 15 * ctx.state.settlements.filter((x) => x.owner === f.id).length;
  const rushable = ctx.state.settlements
    .filter((x) => x.owner === f.id && x.build.kind !== "stockpile" && x.materialBox > 0 && (x.build.kind !== "landmark" || f.credits > reserve * 3))
    .sort((a, b) => rushCost(ctx, f, a) - rushCost(ctx, f, b));
  for (const s of rushable) {
    if (f.credits - rushCost(ctx, f, s) < reserve) break;
    rushBuy(ctx, f, s);
  }
  planCampaign(ctx, f);
  for (const u of ctx.state.units.filter((x) => x.owner === f.id)) {
    if (!ctx.state.units.includes(u)) continue;
    const kind = ctx.data.payloads.find((p) => p.id === u.design.payload)?.kind;
    if (kind === "settler") runSettler(ctx, f, u);
    else if (kind === "shapers") runShapers(ctx, f, u);
    else if (u.role === "scout" && ctx.state.turn < 80) runScout(ctx, f, u);
    else if (kind === "combat") runMilitary(ctx, f, u);
    else if (kind === "intrusion") runIntrusionAI(ctx, f, u, (v, x, y) => moveToward(ctx, v, x, y));
  }
}

export { neighbors };
