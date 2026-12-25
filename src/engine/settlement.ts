import type { Effect } from "../../spec/schema";
import { tradeIncome } from "./diplomacy";
import { effectsOf, level, ratingEffects } from "./ratings";
import {
  BuildItem, Ctx, dist, FactionState, hasSpecial, log, Settlement, SettlementReport, specialParam, Tile, tileAt, workRadius,
} from "./state";
import { grantFreeTechs } from "./research";
import { categoryMult, createUnit, industryMult, unitCostMaterials } from "./units";
import { factionEffects, settlementEffects, tileYield, Yields } from "./yields";

const emptyReport = (): SettlementReport => ({
  nutrients: 0, materials: 0, power: 0, waste: 0, credits: 0, labs: 0, morale: 0,
  steady: 0, restless: 0, inspired: 0, unrest: false, surge: false, upkeepUnits: 0,
});

export function foundSettlement(ctx: Ctx, f: FactionState, x: number, y: number): Settlement {
  const t = tileAt(ctx.state.map, x, y)!;
  const names = f.def.settlementNames;
  const name = names[f.nameIndex % names.length]! + (f.nameIndex >= names.length ? ` ${Math.floor(f.nameIndex / names.length) + 1}` : "");
  f.nameIndex++;
  const transit = factionEffects(ctx, f).find((e) => e.kind === "ruleHook" && e.hook === "newSettlementSize");
  const startSize = transit && transit.kind === "ruleHook" ? Number(transit.params?.size ?? 1) : 1;
  const logistics = ratingEffects(ctx.data, f, "logistics");
  const s: Settlement = {
    id: ctx.state.nextId++,
    name,
    owner: f.id,
    x, y,
    size: startSize,
    nutrientBox: 0,
    materialBox: effectsOf(logistics, "noStartingMaterials").length ? 0 : 10,
    build: { kind: "stockpile" },
    facilities: [],
    landmarksHere: [],
    specialists: [],
    stress: 0,
    unrestTurns: 0,
    founded: ctx.state.turn,
    last: emptyReport(),
  };
  if (f.seatId === null) {
    s.facilities.push("fac_seat");
    if (!ctx.state.settlements.some((x) => x.firstSeatOf === f.id) && f.nameIndex === 1) s.firstSeatOf = f.id;
    f.seatId = s.id;
  }
  t.settlement = s.id;
  t.owner = f.id;
  t.cover = t.cover === "lattice" ? "none" : t.cover;
  t.improvements = t.improvements.filter((i) => i === "imp_road");
  if (!t.improvements.includes("imp_road")) t.improvements.push("imp_road");
  ctx.state.settlements.push(s);
  claimTerritory(ctx);
  log(ctx, "found", `${f.def.name} founded ${name}`, f.id);
  return s;
}

/** Each tile within 8 steps goes to the nearest settlement; ties go to the older one. */
export function claimTerritory(ctx: Ctx) {
  const { map, settlements } = ctx.state;
  for (const t of map.tiles) {
    let best: Settlement | null = null, bestD = 9;
    for (const s of settlements) {
      const d = dist(map, s.x, s.y, t.x, t.y);
      if (d <= 8 && (d < bestD || (d === bestD && best && s.id < best.id))) { best = s; bestD = d; }
    }
    t.owner = best ? best.owner : null;
  }
}

export function buildRows(ctx: Ctx, f: FactionState, item: BuildItem): number | null {
  switch (item.kind) {
    case "facility": return ctx.data.facilities.find((x) => x.id === item.id)?.rows ?? null;
    case "landmark": {
      const r = ctx.data.landmarks.find((x) => x.id === item.id)?.rows;
      return typeof r === "number" ? r : null;
    }
    case "orbital": {
      const r = ctx.data.orbitals.find((x) => x.id === item.id)?.rows ?? null;
      const half = factionEffects(ctx, f).some((e) => e.kind === "ruleHook" && e.hook === "orbitalHalfCost");
      const cadence = hasSpecial(f, "launchCadence") ? specialParam(f, "launchCadence", "airCostMult", 0.75) : 1;
      return r === null ? null : (half ? r / 2 : r) * cadence;
    }
    default: return null;
  }
}

export function buildCost(ctx: Ctx, f: FactionState, s: Settlement, item: BuildItem): number {
  if (item.kind === "stockpile") return Infinity;
  if (item.kind === "unit") return unitCostMaterials(ctx, f, s, item.design);
  const rows = buildRows(ctx, f, item) ?? 0;
  let mult = industryMult(ctx, f) * categoryMult(ctx, f, item.kind);
  if (hasSpecial(f, "leanBuild")) mult *= specialParam(f, "leanBuild", "costMult", 0.8);
  return Math.round(rows * ctx.data.rules.settlement.rowMaterials * mult);
}

export function sizeCap(ctx: Ctx, f: FactionState, s: Settlement): number {
  const R = ctx.data.rules.settlement.sizeCaps;
  const fx = [...settlementEffects(ctx, f, s), ...factionEffects(ctx, f)];
  const tier = Math.max(0, ...fx.filter((e) => e.kind === "ruleHook" && e.hook === "sizeCapTier").map((e) => (e.kind === "ruleHook" ? Number(e.params?.tier ?? 0) : 0)));
  const delta = effectsOf(fx, "sizeCapDelta").reduce((a, e) => a + e.amount, 0);
  if (tier >= 2) return Infinity;
  return (tier === 1 ? R.second : R.first) + delta;
}

/** Tiles this settlement may work: in radius, not owned by someone else, not worked by another settlement. */
function workableTiles(ctx: Ctx, s: Settlement): Tile[] {
  return workRadius(ctx.state.map, s.x, s.y).filter(
    (t) =>
      (t.owner === null || t.owner === s.owner) &&
      (t.workedBy === null || t.workedBy === s.id) &&
      (t.settlement === null || t.settlement === s.id) &&
      !ctx.state.units.some((u) => u.x === t.x && u.y === t.y && u.owner !== s.owner && (u.owner === "remnant" || isEnemy(ctx, s.owner, u.owner))),
  );
}

export const isEnemy = (ctx: Ctx, a: string, b: string) => {
  if (a === b) return false;
  if (a === "remnant" || b === "remnant") return true;
  const fa = ctx.state.factions.find((f) => f.id === a);
  return !!fa?.atWar.includes(b);
};

/** Governor: feed the settlement first, then weigh Materials and Power. Center tile is always worked. */
export function assignWorkers(ctx: Ctx, f: FactionState, s: Settlement, local: Effect[]): { tiles: Tile[]; yields: Yields } {
  for (const t of ctx.state.map.tiles) if (t.workedBy === s.id) t.workedBy = null;
  const tiles = workableTiles(ctx, s);
  const center = tileAt(ctx.state.map, s.x, s.y)!;
  const ys = new Map(tiles.map((t) => [t, tileYield(ctx, f, t, s, local)]));
  // The center is always worked, even with a hostile unit standing on it.
  if (!ys.has(center)) ys.set(center, tileYield(ctx, f, center, s, local));
  const chosen: Tile[] = [center];
  center.workedBy = s.id;
  const total = { ...ys.get(center)! };
  const workers = Math.max(0, s.size - s.specialists.length);
  const pool = tiles.filter((t) => t !== center);
  for (let i = 0; i < workers && pool.length; i++) {
    const need = 2 * s.size - total.nutrients;
    const wn = need > 0 ? 3 : 1.2;
    let best = 0, bestScore = -Infinity;
    pool.forEach((t, idx) => {
      const y = ys.get(t)!;
      const sc = y.nutrients * wn + y.materials * 1.6 + y.power * 1.1;
      if (sc > bestScore) { bestScore = sc; best = idx; }
    });
    const t = pool.splice(best, 1)[0]!;
    chosen.push(t);
    t.workedBy = s.id;
    const y = ys.get(t)!;
    total.nutrients += y.nutrients; total.materials += y.materials; total.power += y.power;
  }
  // Citizens with no tile become specialists.
  const workingCitizens = chosen.length - 1;
  while (workingCitizens + s.specialists.length < s.size) s.specialists.push(defaultSpecialist(ctx, f));
  return { tiles: chosen, yields: total };
}

export function defaultSpecialist(ctx: Ctx, f: FactionState): string {
  const avail = ctx.data.specialists.filter((sp) => !sp.requires || f.techs.includes(sp.requires));
  const replaced = new Set(avail.map((a) => a.replaces).filter(Boolean));
  const best = avail.filter((a) => !replaced.has(a.id)).sort((a, b) => b.labs * 1.1 + b.credits - (a.labs * 1.1 + a.credits))[0];
  return best?.id ?? "spec_operator";
}

export interface SettlementOutcome {
  credits: number;
  labs: number;
  upkeep: number;
}

const diffContent = (ctx: Ctx, f: FactionState) => {
  const id = f.human ? ctx.state.difficulty : "practitioner";
  return ctx.data.difficulties.find((d) => d.id === id)?.contentCitizens ?? 4;
};

/** Works tiles and computes mood and Power for a given number of Counselor specialists. No lasting side effects beyond tile assignment. */
export function evaluate(ctx: Ctx, f: FactionState, s: Settlement, local: Effect[], fx: Effect[], all: Effect[], counselors: number) {
  const D = ctx.data, R = D.rules;
  s.specialists = Array.from({ length: counselors }, () => counselorId(ctx, f));
  const { yields } = assignWorkers(ctx, f, s, local);
  const workers = s.size - s.specialists.length;

  // ---- Mood ----
  const empireCount = ctx.state.settlements.filter((x) => x.owner === f.id).length;
  const mapComfort = (R.mapSizes.find((m) => m.width === ctx.state.map.width)?.comfortSettlements) ?? 6;
  let empireExtra = Math.max(0, Math.floor((empireCount - mapComfort) / R.citizens.empireRestlessStep) + (empireCount > mapComfort ? 1 : 0));
  if (hasSpecial(f, "modelHub")) empireExtra = Math.floor(empireExtra * specialParam(f, "modelHub", "empireRestlessMult", 0.5));
  const nearSeatFree = ratingEffects(D, f, "coordination").some((e) => e.kind === "ruleHook" && e.hook === "noEmpireRestlessNearSeat");
  const seat = ctx.state.settlements.find((x) => x.id === f.seatId);
  if (nearSeatFree && seat && dist(ctx.state.map, seat.x, seat.y, s.x, s.y) <= 8) empireExtra = 0;
  let restless = Math.max(0, workers - diffContent(ctx, f)) + empireExtra;
  restless += effectsOf(all, "restlessDelta").filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
  if (f.charterSwitchTurns > 0 && !hasSpecial(f, "constitution")) restless += R.charterSwitch.restless;
  // units abroad
  const abroad = effectsOf(ratingEffects(D, f, "order"), "abroadRestless")[0];
  if (abroad) {
    const away = ctx.state.units.filter((u) => u.home === s.id && isMilitary(ctx, u.design) && tileAt(ctx.state.map, u.x, u.y)?.owner !== f.id).length;
    restless += Math.max(0, away - abroad.freeUnits - (hasSpecial(f, "hardcore") ? 1 : 0)) * abroad.perUnit;
  }
  restless = Math.min(workers, restless);
  let inspired = 0;
  // facilities and Landmarks that calm
  let calm = -effectsOf(all, "restlessDelta").filter((e) => e.amount < 0).reduce((a, e) => a + e.amount, 0);
  if (s.facilities.includes("fac_data_node") && fx.some((e) => e.kind === "ruleHook" && e.hook === "dataNodesCalm")) calm += 1;
  if (hasSpecial(f, "network") && s.size >= specialParam(f, "network", "minSize", 6)) calm += 1;
  const c1 = Math.min(calm, restless); restless -= c1;
  // order units
  const ord = effectsOf(ratingEffects(D, f, "order"), "orderUnits")[0];
  const extraOrder = fx.filter((e) => e.kind === "ruleHook" && e.hook === "extraOrderUnit").length;
  const garrison = ctx.state.units.filter((u) => u.owner === f.id && u.x === s.x && u.y === s.y && isMilitary(ctx, u.design)).length;
  const policing = Math.min(garrison, (ord?.count ?? 1) + extraOrder) * (ord?.doubled ? 2 : 1);
  restless -= Math.min(policing, restless);
  inspired += effectsOf(all, "inspiredDelta").reduce((a, e) => a + e.amount, 0);
  if (local.some((e) => e.kind === "ruleHook" && e.hook === "noRestless")) restless = 0;

  // ---- Power (needs mood morale) ----
  let gross = yields.power;
  for (const e of effectsOf([...ratingEffects(D, f, "revenue"), ...all], "yieldPerSettlement")) if (e.yield === "power") gross += e.amount;
  if (s.id === f.seatId) for (const e of ratingEffects(D, f, "revenue")) if (e.kind === "ruleHook" && e.hook === "seatPowerDelta") gross += Number(e.params?.amount ?? 0);
  gross += orbitalBonus(f, "power", s.size);
  const trade = tradeIncome(ctx, f, s);
  gross = Math.max(0, gross + trade);
  const waste = Math.round(gross * wasteFraction(ctx, f, s));
  const net = gross - waste;
  let credits = Math.round((net * f.sliders.credits) / 100);
  let labs = Math.round((net * f.sliders.labs) / 100);
  let morale = net - credits - labs;
  for (const sp of s.specialists) {
    const d = D.specialists.find((x) => x.id === sp);
    if (d) { credits += d.credits; labs += d.labs; morale += d.morale; }
  }
  const pct = (target: string) => effectsOf(all, "yieldPercent").filter((e) => e.target === target).reduce((a, e) => a + e.percent, 0);
  credits = Math.round(credits * (1 + pct("credits") / 100));
  labs = Math.round(labs * (1 + pct("labs") / 100));
  morale = Math.round(morale * (1 + pct("morale") / 100));
  // research rating
  const rp = effectsOf(ratingEffects(D, f, "research"), "yieldPercent").reduce((a, e) => a + e.percent, 0);
  labs = Math.round(labs * (1 + rp / 100));
  labs += 2 * local.filter((e) => e.kind === "ruleHook" && e.hook === "flatLabs").length;
  for (const e of all) if (e.kind === "ruleHook" && e.hook === "labsPerSettlement") labs += Number(e.params?.amount ?? 0);
  if (s.facilities.includes("fac_data_node") && fx.some((e) => e.kind === "ruleHook" && e.hook === "backbone")) labs += 3;
  if ((f.virusUntil ?? 0) > ctx.state.turn) labs = Math.floor(labs / 2);

  // morale: 2 per step
  let steps = Math.floor(morale / R.citizens.moralePerStep);
  const fix = Math.min(steps, restless); restless -= fix; steps -= fix;
  const steady0 = workers - restless - inspired;
  inspired += Math.min(steps, Math.max(0, steady0));
  inspired = Math.min(inspired, workers - restless);
  const steady = workers - restless - inspired;
  const unrest = (s.inciteTurns ?? 0) > 0 || (restless > inspired && !fx.some((e) => e.kind === "ruleHook" && e.hook === "noUnrest"));
  const surge = !unrest && restless === 0 && s.size >= R.citizens.surge.minSize && inspired >= Math.ceil(workers * R.citizens.surge.inspiredFraction);
  if (surge) credits += Math.max(1, Math.round(net * 0.1)); // Revenue counts +1 here (approximated as +10% of net Power)
  return { yields, workers, gross, waste, net, credits, labs, morale, restless, inspired, steady, unrest, surge, trade };
}

function counselorId(ctx: Ctx, f: FactionState): string {
  const avail = ctx.data.specialists.filter((sp) => sp.morale > 0 && (!sp.requires || f.techs.includes(sp.requires)));
  return avail.sort((a, b) => b.morale + b.credits * 0.5 - (a.morale + a.credits * 0.5))[0]?.id ?? "spec_counselor";
}

/** Nutrients needed for the next citizen. */
export function growthBoxSize(ctx: Ctx, f: FactionState, s: Settlement): number {
  const R = ctx.data.rules;
  const gp = effectsOf([...ratingEffects(ctx.data, f, "growth"), ...factionEffects(ctx, f)], "growthPercent").reduce((a, e) => a + e.percent, 0);
  return Math.max(
    Math.round((s.size + 1) * R.settlement.growthBoxPerSize * R.settlement.growthMinFraction),
    Math.round((s.size + 1) * R.settlement.growthBoxPerSize * (1 - gp / 100)),
  );
}

/** One turn of a settlement: work tiles, mood, growth, production, power split. */
export function processSettlement(ctx: Ctx, f: FactionState, s: Settlement): SettlementOutcome {
  const D = ctx.data, R = D.rules;
  const local = settlementEffects(ctx, f, s);
  const fx = factionEffects(ctx, f);
  const all = [...local, ...fx];
  // Governor: add Counselors one at a time until the settlement is calm (citizens without a tile also become specialists).
  let ev = evaluate(ctx, f, s, local, fx, all, 0);
  for (let k = 1; ev.unrest && k < s.size; k++) ev = evaluate(ctx, f, s, local, fx, all, k);
  const { yields, workers, gross, waste, net, labs, morale, restless, inspired, steady, unrest, surge } = ev;
  let credits = ev.credits;
  const rep = emptyReport();
  const pct = (target: string) => effectsOf(all, "yieldPercent").filter((e) => e.target === target).reduce((a, e) => a + e.percent, 0);
  s.unrestTurns = unrest ? s.unrestTurns + 1 : 0;
  if (s.inciteTurns) s.inciteTurns--;

  // ---- Nutrients and growth ----
  let nutrients = yields.nutrients + orbitalBonus(f, "nutrients", s.size);
  for (const e of effectsOf(all, "yieldPerSettlement")) if (e.yield === "nutrients") nutrients += e.amount;
  const surplus = nutrients - R.citizens.nutrientsPerCitizen * s.size;
  const boxSize = growthBoxSize(ctx, f, s);
  const boom =
    surplus > 0 &&
    (effectsOf([...ratingEffects(D, f, "growth"), ...fx], "populationBoom").length > 0 || (surge && level(D, f, "growth") >= 3));
  const cap = sizeCap(ctx, f, s);
  if (!unrest || surplus < 0) s.nutrientBox += surplus;
  if ((s.nutrientBox >= boxSize || boom) && s.size < cap) {
    s.size += 1;
    s.nutrientBox = s.facilities.includes("fac_pantry") ? Math.floor(boxSize / 2) : 0;
  } else if (s.nutrientBox >= boxSize) {
    s.nutrientBox = boxSize;
  } else if (s.nutrientBox < 0) {
    if (s.size > 1) {
      s.size -= 1;
      if (s.specialists.length) s.specialists.pop();
      log(ctx, "starve", `${s.name} lost a citizen to starvation`, f.id);
    }
    s.nutrientBox = 0;
  }

  // ---- Materials and production ----
  let materials = yields.materials + orbitalBonus(f, "materials", s.size);
  for (const e of effectsOf([...local, ...fx], "yieldPerSettlement")) if (e.yield === "materials") materials += e.amount;
  materials = Math.round(materials * (1 + pct("materials") / 100));
  const upkeep = unitUpkeep(ctx, f, s);
  materials -= upkeep;
  while (materials < 0) {
    const victim = ctx.state.units.filter((u) => u.home === s.id).sort((a, b) => b.id - a.id)[0];
    if (!victim) { materials = 0; break; }
    ctx.state.units = ctx.state.units.filter((u) => u !== victim);
    log(ctx, "disband", `${s.name} could not support ${victim.design.name}`, f.id);
    materials += 1;
  }
  if (!unrest) progressBuild(ctx, f, s, materials);

  // ---- Stress (for the Remnant) ----
  s.stress += stressThisTurn(ctx, f, s, yields.materials, all);

  rep.nutrients = nutrients; rep.materials = materials; rep.power = gross; rep.waste = waste;
  rep.credits = credits; rep.labs = labs; rep.morale = morale; rep.steady = steady; rep.restless = restless;
  rep.inspired = inspired; rep.unrest = unrest; rep.surge = surge; rep.upkeepUnits = upkeep; rep.trade = ev.trade;
  s.last = rep;
  const facUpkeep = s.facilities.reduce((a, id) => a + (D.facilities.find((x) => x.id === id)?.upkeep ?? 0), 0);
  const halved = fx.some((e) => e.kind === "ruleHook" && e.hook === "halveUpkeep");
  return { credits: unrest ? 0 : credits, labs: unrest ? 0 : labs, upkeep: halved ? Math.floor(facUpkeep / 2) : facUpkeep };
}

/** Fills s.last with what this turn would produce, without changing any stores. For the UI after a change. */
export function previewReport(ctx: Ctx, f: FactionState, s: Settlement) {
  const D = ctx.data;
  const local = settlementEffects(ctx, f, s);
  const fx = factionEffects(ctx, f);
  const all = [...local, ...fx];
  let ev = evaluate(ctx, f, s, local, fx, all, 0);
  for (let k = 1; ev.unrest && k < s.size; k++) ev = evaluate(ctx, f, s, local, fx, all, k);
  const pct = (target: string) => effectsOf(all, "yieldPercent").filter((e) => e.target === target).reduce((a, e) => a + e.percent, 0);
  let nutrients = ev.yields.nutrients + orbitalBonus(f, "nutrients", s.size);
  for (const e of effectsOf(all, "yieldPerSettlement")) if (e.yield === "nutrients") nutrients += e.amount;
  let materials = ev.yields.materials + orbitalBonus(f, "materials", s.size);
  for (const e of effectsOf(all, "yieldPerSettlement")) if (e.yield === "materials") materials += e.amount;
  materials = Math.round(materials * (1 + pct("materials") / 100)) - unitUpkeep(ctx, f, s);
  s.last = {
    ...emptyReport(), nutrients, materials, power: ev.gross, waste: ev.waste, credits: ev.credits, labs: ev.labs, morale: ev.morale,
    steady: ev.steady, restless: ev.restless, inspired: ev.inspired, unrest: ev.unrest, surge: ev.surge, upkeepUnits: unitUpkeep(ctx, f, s), trade: ev.trade,
  };
  void D;
}

export function isMilitary(ctx: Ctx, d: { payload: string }) {
  const kind = ctx.data.payloads.find((p) => p.id === d.payload)?.kind;
  return kind === "combat" || kind === "warhead";
}

function orbitalBonus(f: FactionState, y: "nutrients" | "materials" | "power", size: number): number {
  const key = y === "nutrients" ? "orb_sky_farm" : y === "materials" ? "orb_asteroid_rig" : "orb_solar_mirror";
  return Math.min(size, f.orbitals[key] ?? 0);
}

export function wasteFraction(ctx: Ctx, f: FactionState, s: Settlement): number {
  const P = ctx.data.rules.power;
  if (ratingEffects(ctx.data, f, "coordination").some((e) => e.kind === "paralysis")) return s.id === f.seatId ? 0 : 1;
  const origins = ctx.state.settlements.filter((x) => x.owner === f.id && (x.id === f.seatId || x.facilities.includes("fac_relay_hub")));
  if (!origins.length) return 0.5;
  const d = Math.min(...origins.map((o) => dist(ctx.state.map, o.x, o.y, s.x, s.y)));
  const coord = level(ctx.data, f, "coordination");
  return Math.min(1, (Math.min(d, P.wasteDistanceCap) * P.wasteFactor) / Math.max(0.5, (P.wasteRatingOffset + coord) / 4));
}

export function freeUnits(ctx: Ctx, f: FactionState, s: Settlement): number {
  const fu = effectsOf(ratingEffects(ctx.data, f, "logistics"), "freeUnitsPerSettlement")[0];
  if (!fu) return 2;
  return fu.orUpToSize ? Math.max(fu.amount, s.size) : fu.amount;
}

function unitUpkeep(ctx: Ctx, f: FactionState, s: Settlement): number {
  const per = effectsOf(ratingEffects(ctx.data, f, "logistics"), "unitUpkeep")[0]?.amount ?? 1;
  const homed = ctx.state.units.filter((u) => u.home === s.id && u.coOptTurns <= 0 && !u.design.modules.includes("mod_clean_core")).length;
  return Math.max(0, homed - freeUnits(ctx, f, s)) * per;
}

function stressThisTurn(ctx: Ctx, f: FactionState, s: Settlement, materials: number, all: Effect[]): number {
  const RR = ctx.data.rules.remnant;
  const radius = workRadius(ctx.state.map, s.x, s.y);
  const groves = radius.filter((t) => t.cover === "grove").length;
  const tolerance = RR.baseTolerance + RR.groveTolerancePer3 * Math.floor(groves / 3) + effectsOf(all, "stressTolerance").reduce((a, e) => a + e.amount, 0);
  let st = Math.max(0, materials - tolerance) * RR.materialsStressWeight;
  for (const t of radius) {
    for (const i of t.improvements) st += (ctx.data.improvements.find((x) => x.id === i)?.stressWeight ?? 0) * RR.improvementStressWeight;
  }
  const mult = effectsOf(ratingEffects(ctx.data, f, "accord"), "stressMultiplier")[0]?.factor ?? 1;
  return st * mult * 0.5;
}

/** Adds Materials to the current build and completes it when full. */
export function progressBuild(ctx: Ctx, f: FactionState, s: Settlement, materials: number) {
  if (s.build.kind === "stockpile") {
    f.credits += Math.max(0, materials);
    return;
  }
  s.materialBox += Math.max(0, materials);
  const cost = buildCost(ctx, f, s, s.build);
  if (s.materialBox < cost) return;
  s.materialBox -= cost;
  completeBuild(ctx, f, s, s.build);
}

export function completeBuild(ctx: Ctx, f: FactionState, s: Settlement, item: BuildItem) {
  switch (item.kind) {
    case "unit": {
      const isSettler = ctx.data.payloads.find((p) => p.id === item.design.payload)?.kind === "settler";
      if (isSettler && s.size <= 1) { s.materialBox += 1; return; } // wait until it can afford the citizen
      if (isSettler) s.size -= 1;
      const fx = [...settlementEffects(ctx, f, s), ...factionEffects(ctx, f)];
      const frame = ctx.data.frames.find((x) => x.id === item.design.frame)!;
      let xp = 1;
      for (const e of effectsOf(fx, "experienceDelta")) if (!e.defenseOnly && (e.domain === "all" || e.domain === frame.domain)) xp += e.levels * (hasSpecial(f, "selfPlay") ? 2 : 1) / 2;
      for (const e of effectsOf(ratingEffects(ctx.data, f, "resolve"), "experienceDelta")) if (!e.defenseOnly) xp += e.levels;
      if (item.design.payload === "pay_intrusion_kit") for (const e of fx) if (e.kind === "ruleHook" && e.hook === "intrusionTeamLevels") xp += Number(e.params?.levels ?? 0);
      xp = Math.max(0, Math.min(6, Math.round(xp)));
      createUnit(ctx, f.id, item.design, s.x, s.y, s.id, xp);
      if (!f.builtDesigns.includes(item.design.id)) f.builtDesigns.push(item.design.id);
      log(ctx, "build", `${s.name} built ${item.design.name}`, f.id);
      break;
    }
    case "facility":
      if (!s.facilities.includes(item.id)) s.facilities.push(item.id);
      log(ctx, "build", `${s.name} built ${ctx.data.facilities.find((x) => x.id === item.id)?.name}`, f.id);
      break;
    case "orbital":
      f.orbitals[item.id] = (f.orbitals[item.id] ?? 0) + 1;
      log(ctx, "build", `${s.name} launched ${ctx.data.orbitals.find((x) => x.id === item.id)?.name}`, f.id);
      break;
    case "landmark": {
      if (ctx.state.landmarkOwners[item.id]) {
        // Lost the race: keep progress for the next build (refund rules in spec 12).
        s.materialBox += buildCost(ctx, f, s, item) * ctx.data.rules.landmarkRace.refundSameTurn;
        s.build = { kind: "stockpile" };
        return;
      }
      ctx.state.landmarkOwners[item.id] = f.id;
      f.landmarks.push(item.id);
      s.landmarksHere.push(item.id);
      const lm = ctx.data.landmarks.find((x) => x.id === item.id)!;
      log(ctx, "landmark", `${f.def.name} completed the ${lm.name} at ${s.name}`, f.id);
      onLandmark(ctx, f, item.id);
      break;
    }
  }
  s.build = s.queue?.shift() ?? { kind: "stockpile" };
}

function onLandmark(ctx: Ctx, f: FactionState, id: string) {
  const lm = ctx.data.landmarks.find((x) => x.id === id)!;
  for (const e of lm.effects) {
    if (e.kind === "freeTechs") grantFreeTechs(ctx, f, e.count, lm.name);
    if (e.kind === "ruleHook" && e.hook === "convergenceVictory") {
      const s = ctx.state.settlements.find((x) => x.owner === f.id && x.landmarksHere.includes(id))!, turns = ctx.data.rules.victory.keystoneTurns;
      ctx.state.waking = { settlement: s.id, holder: f.id, started: ctx.state.turn, opens: ctx.state.turn + turns };
      log(ctx, "keystone", `The Keystone stands at ${s.name} and is waking up. Whoever holds ${s.name} in ${turns} turns wins`, f.id);
    }
  }
}

/** Credits to finish the current build now (spec section 4). */
export function rushCost(ctx: Ctx, f: FactionState, s: Settlement): number {
  if (s.build.kind === "stockpile") return Infinity;
  const R = ctx.data.rules.settlement.rushBuy;
  const remaining = Math.max(0, buildCost(ctx, f, s, s.build) - s.materialBox);
  let cost = R.linear * remaining + (remaining * remaining) / R.quadraticDivisor;
  if (s.build.kind === "landmark") cost *= R.landmarkMult;
  if (s.build.kind === "unit") cost *= R.unitMult;
  if (s.materialBox === 0) cost *= R.emptyBoxMult;
  return Math.ceil(cost);
}

export function rushBuy(ctx: Ctx, f: FactionState, s: Settlement): boolean {
  const cost = rushCost(ctx, f, s);
  if (!isFinite(cost) || cost > f.credits) return false;
  f.credits -= cost;
  s.materialBox = buildCost(ctx, f, s, s.build);
  return true;
}
