import { attackTile } from "./combat";
import { relState } from "./diplomacy";
import { findPath, passable, stepCost } from "./movement";
import { grantTech, availableTechs } from "./research";
import { claimTerritory, foundSettlement, isEnemy, isMilitary } from "./settlement";
import { Ctx, dist, FactionState, isSea, log, neighbors, Tile, tileAt, Unit, workRadius } from "./state";
import { createUnit, parts, unitCostMaterials, unitMoves } from "./units";
import { effectsOf } from "./ratings";
import { factionEffects } from "./yields";

export function canFoundAt(ctx: Ctx, f: FactionState, t: Tile): boolean {
  if (isSea(t) || t.settlement !== null) return false;
  if (t.owner && t.owner !== f.id) return false;
  const min = ctx.data.rules.settlement.minSpacing;
  return !ctx.state.settlements.some((s) => dist(ctx.state.map, s.x, s.y, t.x, t.y) <= min);
}

/** Units riding on this transport. */
export const cargo = (ctx: Ctx, u: Unit): Unit[] => (u.design.payload === "pay_transport_bay" ? ctx.state.units.filter((v) => v.aboard === u.id) : []);

/** Move a unit toward (x, y) using its remaining moves. Attacks if the next step holds an enemy. */
export function moveToward(ctx: Ctx, u: Unit, x: number, y: number): "arrived" | "moving" | "blocked" | "fought" | "dead" {
  if (u.x === x && u.y === y) return "arrived";
  const path = findPath(ctx, u, x, y);
  if (!path || !path.length) return "blocked";
  for (const t of path) {
    if (u.movesLeft <= 0) return "moving";
    const enemies = ctx.state.units.filter((v) => v.x === t.x && v.y === t.y && isEnemy(ctx, u.owner, v.owner));
    if (enemies.length) {
      if (!isMilitary(ctx, u.design)) return "blocked";
      attackTile(ctx, u, t.x, t.y);
      // Rotors can strike more than once a turn.
      u.movesLeft = ctx.state.units.includes(u) && u.owner !== "remnant" && parts(ctx, u.design).frame.traits.includes("multiAttack") ? Math.max(0, u.movesLeft - 6) : 0;
      return ctx.state.units.includes(u) ? "fought" : "dead";
    }
    if (deliver(ctx, u, t)) return "dead";
    const blocking = ctx.state.units.some((v) => v.x === t.x && v.y === t.y && v.owner !== u.owner && relState(ctx, u.owner, v.owner) !== "pact");
    if (blocking) return "blocked";
    if (!passable(ctx, u, t)) return "blocked";
    const from = tileAt(ctx.state.map, u.x, u.y)!;
    u.movesLeft -= Math.max(1, stepCost(ctx, u, from, t));
    u.x = t.x; u.y = t.y;
    delete u.aboard;
    for (const c of cargo(ctx, u)) { c.x = t.x; c.y = t.y; }
    onEnter(ctx, u, t);
    if (!ctx.state.units.includes(u)) return "dead";
    if (u.x === x && u.y === y) return "arrived";
  }
  return "moving";
}

/**
 * A convoy unloads when it reaches a settlement: at home it adds its whole cost to a Landmark or facility being built,
 * abroad it opens a market and pays Credits and Labs by distance.
 */
function deliver(ctx: Ctx, u: Unit, t: Tile): boolean {
  if (t.settlement === null || u.owner === "remnant" || parts(ctx, u.design).payload.kind !== "convoy") return false;
  const f = ctx.state.factions.find((x) => x.id === u.owner), s = ctx.state.settlements.find((x) => x.id === t.settlement);
  if (!f || !s || s.id === u.home) return false;
  if (s.owner === f.id) {
    if (s.build.kind !== "landmark" && s.build.kind !== "facility") return false;
    const cargo = Math.round(unitCostMaterials(ctx, f, s, u.design) * 1.2);
    s.materialBox += cargo;
    log(ctx, "convoy", `A convoy brought ${cargo} Materials to ${s.name}`, f.id);
  } else {
    const home = ctx.state.settlements.find((x) => x.id === u.home) ?? ctx.state.settlements.find((x) => x.id === f.seatId);
    const far = home ? dist(ctx.state.map, home.x, home.y, s.x, s.y) : 8, pay = Math.round(20 + far * 4 + s.size * 5);
    f.credits += pay; f.labsBox += Math.round(pay / 2);
    log(ctx, "convoy", `A convoy sold its cargo in ${s.name} for ${pay} Credits and ${Math.round(pay / 2)} Labs`, f.id);
  }
  ctx.state.units = ctx.state.units.filter((x) => x !== u);
  return true;
}

function onEnter(ctx: Ctx, u: Unit, t: Tile) {
  const f = ctx.state.factions.find((x) => x.id === u.owner);
  if (!f) return;
  if (t.feature === "obelisk" && !u.obeliskUsed) {
    u.obeliskUsed = true;
    u.health = u.maxHealth;
    u.experience = Math.min(6, u.experience + 1);
  } else if (t.feature === "cache") {
    t.feature = "none";
    const roll = ctx.state.rng.int(4);
    if (roll === 0) { f.credits += 25; log(ctx, "cache", `${f.def.name} found 25 Credits in a cache`, f.id); }
    else if (roll === 1) {
      const avail = availableTechs(ctx, f);
      if (avail.length) grantTech(ctx, f, ctx.state.rng.pick(avail).id, "cache");
    } else if (roll === 2) {
      createUnit(ctx, f.id, f.designs.find((d) => d.payload === "pay_shapers_kit")!, t.x, t.y, null);
      log(ctx, "cache", `${f.def.name} recovered a Shapers rig from a cache`, f.id);
    } else {
      t.cover = "lattice";
      log(ctx, "cache", `A cache near ${f.def.name} was full of lattice spores`, f.id);
    }
  } else if (t.feature === "arbiterWreck") {
    t.feature = "none";
    f.credits += 100;
    for (let i = 0; i < 2; i++) {
      const avail = availableTechs(ctx, f);
      if (avail.length) grantTech(ctx, f, ctx.state.rng.pick(avail).id, "arbiter wreck");
    }
    log(ctx, "cache", `${f.def.name} salvaged the Arbiter wreck`, f.id);
  }
  // capture an undefended enemy settlement
  if (t.settlement !== null && isMilitary(ctx, u.design) && parts(ctx, u.design).frame.domain === "land") {
    const s = ctx.state.settlements.find((x) => x.id === t.settlement)!;
    if (s.owner !== u.owner && isEnemy(ctx, u.owner, s.owner)) captureSettlement(ctx, f, s.id);
  }
}

export function captureSettlement(ctx: Ctx, f: FactionState, sid: number) {
  const s = ctx.state.settlements.find((x) => x.id === sid)!;
  const loser = ctx.state.factions.find((x) => x.id === s.owner)!;
  const C = ctx.data.rules.settlement.capture;
  s.size -= 1;
  if (s.size <= 0) {
    ctx.state.settlements = ctx.state.settlements.filter((x) => x !== s);
    const t = tileAt(ctx.state.map, s.x, s.y)!;
    t.settlement = null;
    for (const tt of ctx.state.map.tiles) if (tt.workedBy === s.id) tt.workedBy = null;
    if (loser.seatId === s.id) loser.seatId = null;
    ctx.state.units = ctx.state.units.filter((u) => u.home !== s.id || u.owner !== loser.id || (u.home = null, true));
    log(ctx, "destroyed", `${f.def.name} destroyed ${s.name}`, f.id);
    claimTerritory(ctx);
    return;
  }
  s.owner = f.id;
  s.facilities = s.facilities.filter((id) => id !== "fac_seat" && !ctx.state.rng.chance(C.facilityLossChance));
  if (loser.seatId === s.id) loser.seatId = null;
  s.build = { kind: "stockpile" };
  s.materialBox = 0;
  for (const u of ctx.state.units) if (u.home === s.id && u.owner === loser.id) u.home = null;
  const stealable = loser.techs.filter((t) => !f.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => f.techs.includes(p)));
  for (let i = 0; i < C.techSteal && stealable.length; i++) grantTech(ctx, f, ctx.state.rng.pick(stealable), "capture");
  log(ctx, "capture", `${f.def.name} captured ${s.name} from ${loser.def.name}`, f.id);
  claimTerritory(ctx);
}

/** Valid improvements for a tile given the faction's techs and the tile. */
export function improvementOptions(ctx: Ctx, f: FactionState, t: Tile): string[] {
  const out: string[] = [];
  for (const imp of ctx.data.improvements) {
    if (imp.requires && !f.techs.includes(imp.requires)) continue;
    if (t.improvements.includes(imp.id)) continue;
    if (imp.domain === "land" && isSea(t)) continue;
    if (imp.domain === "sea" && !isSea(t)) continue;
    if (imp.excludes.some((x) => t.improvements.includes(x))) continue;
    if (imp.id === "imp_clear_lattice" && t.cover !== "lattice") continue;
    if (imp.id === "imp_plant_lattice" && t.cover === "lattice") continue;
    if (imp.id === "imp_enricher" && !t.improvements.includes("imp_farm")) continue;
    if (imp.id === "imp_grove" && t.cover !== "none") continue;
    if (imp.id === "imp_level" && t.rockiness === 0) continue;
    if (t.cover === "lattice" && imp.id !== "imp_clear_lattice" && imp.id !== "imp_road") continue;
    out.push(imp.id);
  }
  return out;
}

export function terraformTurns(ctx: Ctx, f: FactionState, u: Unit, impId: string): number {
  const imp = ctx.data.improvements.find((x) => x.id === impId)!;
  let speed = 100;
  for (const m of parts(ctx, u.design).modules) for (const e of effectsOf(m.effects, "terraformSpeedPercent")) speed += e.percent;
  for (const e of effectsOf(factionEffects(ctx, f), "terraformSpeedPercent")) speed += e.percent;
  return Math.max(1, Math.ceil((imp.turns * 100) / speed));
}

export function applyImprovement(ctx: Ctx, t: Tile, impId: string) {
  const imp = ctx.data.improvements.find((x) => x.id === impId)!;
  t.improvements = t.improvements.filter((x) => !imp.excludes.includes(x));
  switch (impId) {
    case "imp_clear_lattice": t.cover = "none"; return;
    case "imp_plant_lattice": t.cover = "lattice"; t.improvements = t.improvements.filter((i) => i === "imp_road"); return;
    case "imp_grove": t.cover = "grove"; return;
    case "imp_level": t.rockiness = Math.max(0, t.rockiness - 1); return;
    case "imp_raise_land": t.elevation = Math.min(3, t.elevation + 1); return;
    case "imp_lower_land": t.elevation = Math.max(-3, t.elevation - 1); return;
    case "imp_spring": t.river = true; return;
    case "imp_condenser":
      for (const n of neighbors(ctx.state.map, t.x, t.y)) if (!isSea(n)) n.rainfall = Math.min(2, n.rainfall + 1);
      break;
  }
  t.improvements.push(impId);
}

/** Advance a Shapers unit's terraform task by one turn. */
export function workTerraform(ctx: Ctx, u: Unit) {
  if (u.task?.kind !== "terraform") return;
  u.task.turnsLeft -= 1;
  if (u.task.turnsLeft <= 0) {
    applyImprovement(ctx, tileAt(ctx.state.map, u.x, u.y)!, u.task.improvement);
    u.task = null;
  }
  u.movesLeft = 0;
}

export function found(ctx: Ctx, f: FactionState, u: Unit): boolean {
  const t = tileAt(ctx.state.map, u.x, u.y)!;
  if (!canFoundAt(ctx, f, t)) return false;
  foundSettlement(ctx, f, u.x, u.y);
  ctx.state.units = ctx.state.units.filter((x) => x !== u);
  return true;
}

export function resetMoves(ctx: Ctx, f: FactionState) {
  const fabricator = f.landmarks.includes("lm_fabricator");
  for (const u of ctx.state.units) if (u.owner === f.id) {
    u.movesLeft = unitMoves(ctx, u);
    if (u.coOptTurns > 0) u.coOptTurns--;
    // heal: 10% in the field, full in own settlement
    const inHome = ctx.state.settlements.some((s) => s.owner === f.id && s.x === u.x && s.y === u.y);
    const hooks = parts(ctx, u.design).modules.flatMap((m) => m.effects), medic = hooks.some((e) => e.kind === "ruleHook" && e.hook === "fieldMedic");
    const bay = ctx.state.units.some((v) => v !== u && v.owner === u.owner && v.x === u.x && v.y === u.y && v.design.modules.includes("mod_repair_bay"));
    u.health = Math.min(u.maxHealth, u.health + (inHome || fabricator ? u.maxHealth : Math.ceil(u.maxHealth * (0.1 + (medic ? 0.3 : 0) + (bay ? 0.25 : 0)))));
  }
}

export { workRadius };
