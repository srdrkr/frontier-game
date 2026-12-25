/**
 * Commands and turn hooks for a human-controlled faction. The UI calls only these (plus read-only helpers),
 * so a headless playtest can drive a game through exactly the same surface.
 */
import type { CharterCategory } from "../../spec/schema";
import { applyImprovement, canFoundAt, cargo, found, improvementOptions, moveToward, resetMoves, terraformTurns, workTerraform } from "./actions";
import { dropPassengers } from "./combat";
import { declareWar as dipDeclareWar, propose } from "./diplomacy";
import { chooseBuild, runMilitary, runScout, runSettler, runShapers, updateDesigns } from "./ai";
import { domainOf, findPath } from "./movement";
import { expireBoosts } from "./powers";
import { refreshRatings } from "./ratings";
import { clampSliders, nextTowardGoal, setCharter, sliderCap, availableTechs } from "./research";
import { buildCost, previewReport, rushBuy, rushCost } from "./settlement";
import { BuildItem, Ctx, dist, FactionState, hasSpecial, isSea, log, neighbors, Settlement, Tile, tileAt, Unit } from "./state";
import { available } from "./units";
import { factionEffects, tileYield } from "./yields";

export const SIGHT = 2;

export const humanFaction = (ctx: Ctx): FactionState | undefined => ctx.state.factions.find((f) => f.human);

const payloadKind = (ctx: Ctx, u: Unit) => ctx.data.payloads.find((p) => p.id === u.design.payload)?.kind;

/** Start-of-turn work for a human faction: moves, ongoing orders, automated units, designs, fog. */
export function startHumanTurn(ctx: Ctx, f: FactionState) {
  if (!f.alive) return;
  expireBoosts(ctx, f);
  refreshRatings(ctx, f);
  resetMoves(ctx, f);
  dropPassengers(ctx);
  if (f.charterSwitchTurns > 0) f.charterSwitchTurns--;
  updateDesigns(ctx, f);
  for (const u of ctx.state.units.filter((x) => x.owner === f.id)) {
    if (!ctx.state.units.includes(u)) continue;
    if (u.auto) runAuto(ctx, f, u);
    else if (u.task?.kind === "terraform") workTerraform(ctx, u);
    else if (u.task?.kind === "goto") continueGoto(ctx, f, u);
  }
  for (const s of ctx.state.settlements.filter((x) => x.owner === f.id)) {
    if (s.build.kind === "stockpile" && s.autoBuild) s.build = chooseBuild(ctx, f, s, updateDesigns(ctx, f));
  }
  refreshPreviews(ctx, f);
  updateFog(ctx, f);
}

/** Recomputes every human settlement's report so screens show this turn's numbers after a change. */
export function refreshPreviews(ctx: Ctx, f: FactionState) {
  refreshRatings(ctx, f);
  for (const s of ctx.state.settlements) if (s.owner === f.id) previewReport(ctx, f, s);
}

function runAuto(ctx: Ctx, f: FactionState, u: Unit) {
  const kind = payloadKind(ctx, u);
  if (kind === "settler") runSettler(ctx, f, u);
  else if (kind === "shapers") runShapers(ctx, f, u);
  else if (u.role === "scout" && ctx.state.turn < 80) runScout(ctx, f, u);
  else if (kind === "combat") runMilitary(ctx, f, u);
}

function continueGoto(ctx: Ctx, f: FactionState, u: Unit) {
  if (u.task?.kind !== "goto") return;
  const r = moveToward(ctx, u, u.task.x, u.task.y);
  if (r === "arrived") {
    const then = u.task.then;
    const imp = u.task.improvement;
    u.task = null;
    if (then === "found") found(ctx, f, u);
    else if (then === "terraform" && imp) terraform(ctx, u.id, imp);
  } else if (r !== "moving") u.task = null;
}

/** Marks tiles within sight of the faction's units and settlements as explored. */
/** Whose eyes a faction sees through: itself and its Pact partners (shared vision). */
function seers(ctx: Ctx, f: FactionState): Set<string> {
  const out = new Set([f.id]);
  for (const r of ctx.state.relations) if (r.state === "pact" && (r.a === f.id || r.b === f.id)) out.add(r.a === f.id ? r.b : r.a);
  return out;
}

function eachSight(ctx: Ctx, f: FactionState, add: (x: number, y: number, r: number) => void) {
  const who = seers(ctx, f);
  for (const u of ctx.state.units) if (who.has(u.owner)) add(u.x, u.y, u.design.modules.includes("mod_long_sensors") ? SIGHT + 2 : SIGHT);
  const choir = factionEffects(ctx, f).some((e) => e.kind === "ruleHook" && e.hook === "seeAllStats");
  for (const s of ctx.state.settlements) if (choir || who.has(s.owner) || f.datalinks?.includes(s.id)) add(s.x, s.y, SIGHT + 1);
}

export function updateFog(ctx: Ctx, f: FactionState) {
  const { map } = ctx.state;
  // Indexed World (DeepMind): the whole map's terrain is known from the start.
  if (!f.explored || f.explored.length !== map.tiles.length) f.explored = new Array(map.tiles.length).fill(hasSpecial(f, "indexedWorld") ? 1 : 0);
  const ex = f.explored;
  eachSight(ctx, f, (x, y, r) => {
    const c = tileAt(map, x, y);
    if (c) ex[c.y * map.width + c.x] = 1;
    for (const t of neighbors(map, x, y, r)) ex[t.y * map.width + t.x] = 1;
  });
}

const seesAll = (ctx: Ctx, f: FactionState) => ctx.state.assembly?.chair === f.id || factionEffects(ctx, f).some((e) => e.kind === "ruleHook" && e.hook === "seeAll");

/** Tiles the faction can see right now (for hiding other units). The Assembly Chair sees every unit. */
export function visibleSet(ctx: Ctx, f: FactionState): Set<number> {
  const { map } = ctx.state;
  const out = new Set<number>();
  eachSight(ctx, f, (x, y, r) => {
    const c = tileAt(map, x, y);
    if (c) out.add(c.y * map.width + c.x);
    for (const t of neighbors(map, x, y, r)) out.add(t.y * map.width + t.x);
  });
  if (seesAll(ctx, f)) for (const u of ctx.state.units) out.add(u.y * map.width + ((u.x % map.width) + map.width) % map.width);
  return out;
}

// ---------------------------------------------------------------- unit commands

function ownUnit(ctx: Ctx, unitId: number): { u: Unit; f: FactionState } | null {
  const u = ctx.state.units.find((x) => x.id === unitId);
  if (!u) return null;
  const f = ctx.state.factions.find((x) => x.id === u.owner && x.human);
  return f ? { u, f } : null;
}

export type MoveResult = "arrived" | "moving" | "blocked" | "fought" | "dead" | "invalid";

/** Orders a unit to (x, y). It moves now with what it has left, and keeps going on later turns. */
export function orderMove(ctx: Ctx, unitId: number, x: number, y: number): MoveResult {
  const o = ownUnit(ctx, unitId);
  if (!o) return "invalid";
  const { u, f } = o;
  u.auto = false;
  u.task = { kind: "goto", x, y };
  const r = moveToward(ctx, u, x, y);
  if (r !== "moving" && ctx.state.units.includes(u)) u.task = null;
  updateFog(ctx, f);
  return r;
}

export function previewPath(ctx: Ctx, unitId: number, x: number, y: number): Tile[] | null {
  const u = ctx.state.units.find((v) => v.id === unitId);
  return u ? findPath(ctx, u, x, y) : null;
}

export function canFoundHere(ctx: Ctx, unitId: number): boolean {
  const o = ownUnit(ctx, unitId);
  if (!o || payloadKind(ctx, o.u) !== "settler") return false;
  return canFoundAt(ctx, o.f, tileAt(ctx.state.map, o.u.x, o.u.y)!);
}

export function orderFound(ctx: Ctx, unitId: number): boolean {
  const o = ownUnit(ctx, unitId);
  if (!o || !canFoundHere(ctx, unitId)) return false;
  const ok = found(ctx, o.f, o.u);
  refreshPreviews(ctx, o.f);
  updateFog(ctx, o.f);
  return ok;
}

export interface TerraformOption {
  id: string;
  name: string;
  turns: number;
  /** Yields of this tile now and after the work, for the settlement that would work it (if any). */
  before: { nutrients: number; materials: number; power: number };
  after: { nutrients: number; materials: number; power: number };
  stress: number;
}

export function terraformOptions(ctx: Ctx, unitId: number): TerraformOption[] {
  const o = ownUnit(ctx, unitId);
  if (!o || payloadKind(ctx, o.u) !== "shapers") return [];
  const t = tileAt(ctx.state.map, o.u.x, o.u.y)!;
  if ((t.owner && t.owner !== o.f.id) || t.settlement !== null) return [];
  const s = (t.workedBy !== null ? ctx.state.settlements.find((x) => x.id === t.workedBy) : undefined)
    ?? ctx.state.settlements.find((x) => x.owner === o.f.id && x.x === t.x && x.y === t.y) ?? null;
  const before = tileYield(ctx, o.f, t, s);
  return improvementOptions(ctx, o.f, t).map((id) => {
    const imp = ctx.data.improvements.find((i) => i.id === id)!;
    // Work on a copy so the preview never touches the map (a condenser's effect on neighbors isn't shown here).
    const copy: Tile = { ...t, improvements: [...t.improvements] };
    if (id === "imp_condenser") copy.improvements.push(id);
    else applyImprovement(ctx, copy, id);
    const after = tileYield(ctx, o.f, copy, s);
    return {
      id, name: imp.name, turns: terraformTurns(ctx, o.f, o.u, id),
      before: { nutrients: before.nutrients, materials: before.materials, power: before.power },
      after: { nutrients: after.nutrients, materials: after.materials, power: after.power },
      stress: imp.stressWeight,
    };
  });
}

export function terraform(ctx: Ctx, unitId: number, impId: string): boolean {
  const opts = terraformOptions(ctx, unitId);
  const opt = opts.find((x) => x.id === impId);
  if (!opt) return false;
  const u = ctx.state.units.find((x) => x.id === unitId)!;
  u.auto = false;
  u.task = { kind: "terraform", improvement: impId, turnsLeft: opt.turns };
  u.movesLeft = 0;
  return true;
}

export function setAuto(ctx: Ctx, unitId: number, on: boolean) {
  const o = ownUnit(ctx, unitId);
  if (!o) return;
  o.u.auto = on;
  if (on) {
    o.u.task = null;
    runAuto(ctx, o.f, o.u);
    updateFog(ctx, o.f);
  }
}

export function holdUnit(ctx: Ctx, unitId: number) {
  const o = ownUnit(ctx, unitId);
  if (!o) return;
  o.u.auto = false;
  o.u.task = { kind: "garrison" };
  o.u.movesLeft = 0;
}

export function disband(ctx: Ctx, unitId: number) {
  const o = ownUnit(ctx, unitId);
  if (!o) return;
  ctx.state.units = ctx.state.units.filter((x) => x !== o.u);
  log(ctx, "disband", `${o.u.design.name} disbanded`, o.f.id);
}

const roomOn = (ctx: Ctx, ship: Unit) => (ctx.data.frames.find((x) => x.id === ship.design.frame)?.capacity ?? 0) - cargo(ctx, ship).length;

/** A transport of ours with room, on this unit's tile or next to it. */
export function boardable(ctx: Ctx, unitId: number): Unit | null {
  const o = ownUnit(ctx, unitId);
  if (!o || o.u.aboard || domainOf(ctx, o.u) !== "land") return null;
  return ctx.state.units.filter((v) => v.owner === o.f.id && v.design.payload === "pay_transport_bay" && dist(ctx.state.map, v.x, v.y, o.u.x, o.u.y) <= 1 && roomOn(ctx, v) > 0)
    .sort((a, b) => dist(ctx.state.map, a.x, a.y, o.u.x, o.u.y) - dist(ctx.state.map, b.x, b.y, o.u.x, o.u.y))[0] ?? null;
}

/** Puts a unit on a transport. It rides along until it steps off by itself. */
export function board(ctx: Ctx, unitId: number): boolean {
  const ship = boardable(ctx, unitId), o = ownUnit(ctx, unitId);
  if (!ship || !o || (o.u.movesLeft <= 0 && (ship.x !== o.u.x || ship.y !== o.u.y))) return false;
  if (ship.x !== o.u.x || ship.y !== o.u.y) o.u.movesLeft = 0;
  Object.assign(o.u, { x: ship.x, y: ship.y, aboard: ship.id, auto: false, task: null });
  return true;
}

/** Units that still have moves and no standing order, in a stable order (for "next unit"). Passengers wait for land. */
export function idleUnits(ctx: Ctx, f: FactionState): Unit[] {
  const ashore = (u: Unit) => u.aboard === undefined || neighbors(ctx.state.map, u.x, u.y).some((t) => !isSea(t));
  return ctx.state.units.filter((u) => u.owner === f.id && u.movesLeft > 0 && !u.auto && !u.task && ashore(u));
}

// ---------------------------------------------------------------- settlement commands

function ownSettlement(ctx: Ctx, sid: number): { s: Settlement; f: FactionState } | null {
  const s = ctx.state.settlements.find((x) => x.id === sid);
  if (!s) return null;
  const f = ctx.state.factions.find((x) => x.id === s.owner && x.human);
  return f ? { s, f } : null;
}

export interface BuildOption { item: BuildItem; name: string; cost: number; group: "unit" | "facility" | "orbital" | "landmark" | "stockpile"; note?: string }

export function buildOptions(ctx: Ctx, sid: number): BuildOption[] {
  const o = ownSettlement(ctx, sid);
  if (!o) return [];
  const { s, f } = o;
  const out: BuildOption[] = [];
  const designs = f.designs.filter((d, i) => f.designs.findIndex((x) => x.id === d.id) === i && [d.frame, d.payload, d.shielding, d.core, ...d.modules].every((p) => available(ctx, f, p)));
  for (const d of designs) {
    const item: BuildItem = { kind: "unit", design: d };
    out.push({ item, name: d.name, cost: buildCost(ctx, f, s, item), group: "unit" });
  }
  for (const x of ctx.data.facilities) {
    if (s.facilities.includes(x.id) || !available(ctx, f, x.id)) continue;
    const item: BuildItem = { kind: "facility", id: x.id };
    out.push({ item, name: x.name, cost: buildCost(ctx, f, s, item), group: "facility", note: x.upkeep ? `upkeep ${x.upkeep}` : undefined });
  }
  for (const x of ctx.data.orbitals) {
    if (!available(ctx, f, x.id)) continue;
    const item: BuildItem = { kind: "orbital", id: x.id };
    out.push({ item, name: x.name, cost: buildCost(ctx, f, s, item), group: "orbital" });
  }
  for (const x of ctx.data.landmarks) {
    if (typeof x.rows !== "number" || !available(ctx, f, x.id) || ctx.state.landmarkOwners[x.id]) continue;
    const item: BuildItem = { kind: "landmark", id: x.id };
    out.push({ item, name: x.name, cost: buildCost(ctx, f, s, item), group: "landmark" });
  }
  out.push({ item: { kind: "stockpile" }, name: "Stockpile (Materials to Credits)", cost: 0, group: "stockpile" });
  return out;
}

const sameItem = (a: BuildItem, b: BuildItem) =>
  a.kind === b.kind && (a.kind === "unit" ? a.design.id === (b as typeof a).design.id : a.kind === "stockpile" || (a as { id: string }).id === (b as { id: string }).id);

/** Changes the current build. Switching category loses part of the stored Materials (retooling). */
export function setBuild(ctx: Ctx, sid: number, item: BuildItem): boolean {
  const o = ownSettlement(ctx, sid);
  if (!o) return false;
  const { s } = o;
  if (sameItem(s.build, item)) return true;
  const R = ctx.data.rules.settlement.retool;
  if (item.kind !== s.build.kind && s.build.kind !== "stockpile" && s.materialBox > R.exemptMaterials)
    s.materialBox = Math.round(R.exemptMaterials + (s.materialBox - R.exemptMaterials) * (1 - R.crossCategoryLoss));
  s.build = item;
  return true;
}

export function retoolLoss(ctx: Ctx, sid: number, item: BuildItem): number {
  const s = ctx.state.settlements.find((x) => x.id === sid);
  if (!s || item.kind === s.build.kind || s.build.kind === "stockpile") return 0;
  const R = ctx.data.rules.settlement.retool;
  if (s.materialBox <= R.exemptMaterials) return 0;
  return s.materialBox - Math.round(R.exemptMaterials + (s.materialBox - R.exemptMaterials) * (1 - R.crossCategoryLoss));
}

export function enqueue(ctx: Ctx, sid: number, item: BuildItem) {
  const o = ownSettlement(ctx, sid);
  if (!o) return;
  if (o.s.build.kind === "stockpile" && !o.s.queue?.length) { setBuild(ctx, sid, item); return; }
  (o.s.queue ??= []).push(item);
}

export function dequeue(ctx: Ctx, sid: number, index: number) {
  const o = ownSettlement(ctx, sid);
  o?.s.queue?.splice(index, 1);
}

export function setAutoBuild(ctx: Ctx, sid: number, on: boolean) {
  const o = ownSettlement(ctx, sid);
  if (!o) return;
  o.s.autoBuild = on;
  if (on && o.s.build.kind === "stockpile" && !o.s.queue?.length) o.s.build = chooseBuild(ctx, o.f, o.s, updateDesigns(ctx, o.f));
}

export function rushPrice(ctx: Ctx, sid: number): number {
  const o = ownSettlement(ctx, sid);
  return o ? rushCost(ctx, o.f, o.s) : Infinity;
}

export function rush(ctx: Ctx, sid: number): boolean {
  const o = ownSettlement(ctx, sid);
  return o ? rushBuy(ctx, o.f, o.s) : false;
}

// ---------------------------------------------------------------- faction commands

export function setResearch(ctx: Ctx, f: FactionState, techId: string | null) {
  if (techId === null) { f.researching = null; f.goal = undefined; return; }
  if (availableTechs(ctx, f).some((t) => t.id === techId)) { f.researching = techId; f.goal = undefined; f.blind = false; return; }
  // A locked tech becomes the goal; research its cheapest missing prerequisite now.
  if (ctx.data.techById.has(techId) && !f.techs.includes(techId)) {
    f.goal = techId;
    f.blind = false;
    f.researching = nextTowardGoal(ctx, f);
  }
}

export function setBlind(ctx: Ctx, f: FactionState, on: boolean) {
  f.blind = on;
}

export function adoptCharter(ctx: Ctx, f: FactionState, cat: CharterCategory, id: string): boolean {
  const ok = setCharter(ctx, f, cat, id);
  if (ok) refreshPreviews(ctx, f);
  return ok;
}

export interface EmpireTotals { nutrients: number; materials: number; credits: number; labs: number; inspired: number; unrest: number }

/** Sums last-turn settlement reports for the faction. */
export function empireTotals(ctx: Ctx, f: FactionState): EmpireTotals {
  const t: EmpireTotals = { nutrients: 0, materials: 0, credits: 0, labs: 0, inspired: 0, unrest: 0 };
  for (const s of ctx.state.settlements) if (s.owner === f.id) {
    t.nutrients += s.last.nutrients - 2 * s.size; t.materials += s.last.materials; t.credits += s.last.credits; t.labs += s.last.labs;
    t.inspired += s.last.inspired; if (s.last.unrest) t.unrest++;
  }
  return t;
}

/** What the empire would produce each turn under a different charter choice (once the switch has settled in). */
export function charterForecast(ctx: Ctx, f: FactionState, cat: CharterCategory, id: string): EmpireTotals {
  const old = f.charter[cat];
  const switching = f.charterSwitchTurns;
  f.charter[cat] = id;
  f.charterSwitchTurns = 0;
  refreshPreviews(ctx, f);
  const out = empireTotals(ctx, f);
  f.charter[cat] = old;
  f.charterSwitchTurns = switching;
  refreshPreviews(ctx, f);
  return out;
}

/** Sets the Power split. Values are clamped to the slider cap and rebalanced to sum to 100. */
export function setSliders(ctx: Ctx, f: FactionState, s: { credits: number; labs: number; morale: number }) {
  const cap = sliderCap(ctx, f);
  const c = Math.max(0, Math.min(cap, Math.round(s.credits / 10) * 10));
  const m = Math.max(0, Math.min(cap, Math.round(s.morale / 10) * 10, 100 - c));
  f.sliders = { credits: c, morale: m, labs: Math.max(0, 100 - c - m) };
  clampSliders(ctx, f);
  refreshPreviews(ctx, f);
}

/** Asks for a truce. Returns whether they agreed and why. */
export function proposeTruce(ctx: Ctx, f: FactionState, otherId: string): boolean {
  const o = ctx.state.factions.find((x) => x.id === otherId);
  if (!o) return false;
  return propose(ctx, f, o, { kind: "truce" }).accepted;
}

export function declareWar(ctx: Ctx, f: FactionState, otherId: string): boolean {
  return dipDeclareWar(ctx, f, otherId);
}
