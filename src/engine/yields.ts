import type { Effect } from "../../spec/schema";
import { breakthroughEffects, effectsOf, ratingEffects } from "./ratings";
import { Ctx, FactionState, isSea, neighbors, Settlement, Tile } from "./state";

export interface Yields {
  nutrients: number;
  materials: number;
  power: number;
}

const has = (t: Tile, imp: string) => t.improvements.includes(imp);

export const knows = (f: FactionState, tech: string) => f.techs.includes(tech);

/** True once the faction knows the tech that lifts the early cap for this yield. */
export function capLifted(ctx: Ctx, f: FactionState, y: keyof Yields): boolean {
  const tech = ctx.data.requires.get(`rule_yield_cap_${y}`);
  return !!tech && knows(f, tech);
}

/** Lattice yields come from Accord techs (tier 2/4/6 of the Remnant line) plus Accord rating and Landmarks. */
function latticeYield(ctx: Ctx, f: FactionState): Yields {
  const y = { nutrients: 0, materials: 0, power: 0 };
  if (knows(f, "i_signal")) y.power += 1;
  if (knows(f, "i_harmonics")) y.nutrients += 1;
  if (knows(f, "i_codex")) y.materials += 1;
  return y;
}

const fxCaches = new WeakMap<FactionState, { l: number; v: number; out: Effect[] }>();

/** Effects that apply to this faction everywhere: Landmarks, breakthroughs, masteries and powers in use. */
export function factionEffects(ctx: Ctx, f: FactionState): Effect[] {
  const hit = fxCaches.get(f), v = f.fxVersion ?? 0;
  if (hit && hit.l === f.landmarks.length && hit.v === v) return hit.out;
  const out: Effect[] = breakthroughEffects(ctx.data, f);
  for (const id of f.landmarks) {
    const lm = ctx.data.landmarks.find((l) => l.id === id);
    if (!lm) continue;
    // Landmarks marked landmarkLocal only apply in their own settlement; handled in settlementEffects.
    if (lm.effects.some((e) => e.kind === "ruleHook" && e.hook === "landmarkLocal")) continue;
    for (const e of lm.effects) if (!("scope" in e) || e.scope !== "here") out.push(e);
  }
  fxCaches.set(f, { l: f.landmarks.length, v, out });
  return out;
}

/** Effects active in one settlement: its facilities, facilities granted everywhere, local Landmarks. */
export function settlementEffects(ctx: Ctx, f: FactionState, s: Settlement): Effect[] {
  const out: Effect[] = [];
  const facIds = new Set(s.facilities);
  for (const e of effectsOf(factionEffects(ctx, f), "grantFacilityEverywhere")) facIds.add(e.facility);
  for (const id of facIds) {
    const fac = ctx.data.facilities.find((x) => x.id === id);
    if (fac) out.push(...fac.effects);
  }
  for (const [lmId, owner] of Object.entries(ctx.state.landmarkOwners)) {
    if (owner !== f.id) continue;
    const lm = ctx.data.landmarks.find((l) => l.id === lmId);
    if (!lm) continue;
    const local = lm.effects.some((e) => e.kind === "ruleHook" && e.hook === "landmarkLocal");
    if (!s.landmarksHere.includes(lmId)) continue;
    for (const e of lm.effects) if (local || ("scope" in e && e.scope === "here")) out.push(e);
  }
  return out;
}

interface YieldCache {
  t: number; l: number; x: number; g: string; e: string; v: string; h: string; rv: number; ac: number;
  cap: { nutrients: boolean; materials: boolean; power: boolean };
  lattice: Yields;
  effects: Extract<Effect, { kind: "yieldPerTile" }>[];
}
const yieldCaches = new WeakMap<FactionState, YieldCache>();

/** Per-faction values that only change when techs, Landmarks or the charter change. */
function yieldCache(ctx: Ctx, f: FactionState): YieldCache {
  const hit = yieldCaches.get(f);
  const ch = f.charter;
  if (hit && hit.t === f.techsLearned && hit.l === f.landmarks.length && hit.x === (f.fxVersion ?? 0) && hit.g === ch.governance && hit.e === ch.economy && hit.v === ch.values && hit.h === ch.horizon && hit.rv === f.ratings.revenue && hit.ac === f.ratings.accord) return hit;
  const c: YieldCache = {
    t: f.techsLearned, l: f.landmarks.length, x: f.fxVersion ?? 0, g: ch.governance, e: ch.economy, v: ch.values, h: ch.horizon, rv: f.ratings.revenue, ac: f.ratings.accord,
    cap: { nutrients: capLifted(ctx, f, "nutrients"), materials: capLifted(ctx, f, "materials"), power: capLifted(ctx, f, "power") },
    lattice: latticeYield(ctx, f),
    effects: effectsOf([...ratingEffects(ctx.data, f, "revenue"), ...ratingEffects(ctx.data, f, "accord"), ...factionEffects(ctx, f)], "yieldPerTile"),
  };
  yieldCaches.set(f, c);
  return c;
}

export function tileYield(ctx: Ctx, f: FactionState, t: Tile, s: Settlement | null, localEffects: Effect[] = []): Yields {
  const T = ctx.data.rules.terrain;
  const yc = yieldCache(ctx, f);
  const center = !!s && s.x === t.x && s.y === t.y;
  let n = 0, m = 0, p = 0;
  if (isSea(t)) {
    const base = t.elevation === -1 ? T.sea.shelf : T.sea.deep;
    n = base.nutrients; m = base.materials; p = base.power;
    if (has(t, "imp_kelp_bed")) n += 2;
    if (has(t, "imp_sea_platform")) m += 1;
    if (has(t, "imp_tide_array")) p += 3;
  } else if (has(t, "imp_deep_tap")) {
    n = 0; m = 6; p = 6;
  } else if (t.cover === "grove") {
    n = 1; m = 2; p = 1;
  } else if (t.cover === "lattice") {
    const ly = yc.lattice;
    n = ly.nutrients; m = ly.materials; p = ly.power;
  } else {
    const rock = t.rockiness === 0 ? T.rockiness.flat : t.rockiness === 1 ? T.rockiness.rolling : T.rockiness.rugged;
    const rain = t.rainfall === 0 ? T.rainfall.arid : t.rainfall === 1 ? T.rainfall.moderate : T.rainfall.wet;
    n = Math.max(0, rain + rock.nutrients);
    m = rock.materials;
    if (has(t, "imp_farm") || center) n += 1;
    if (has(t, "imp_enricher")) n += 1;
    if (has(t, "imp_condenser")) n = Math.ceil(n * 1.5);
    if (has(t, "imp_mine")) {
      m += t.rockiness === 2 ? 2 : 1;
      n = Math.max(0, n - 1);
    }
    if (has(t, "imp_collector") || center) {
      p += T.collectorByElevation[Math.max(0, Math.min(3, t.elevation))] ?? 1;
      // reflectors next door add +1 each
      p += neighbors(ctx.state.map, t.x, t.y).filter((nb) => has(nb, "imp_reflector")).length;
    }
    if (t.river) p += T.riverPower;
  }
  if (t.resource === "nutrients") n += T.resourceBonus;
  if (t.resource === "materials") m += T.resourceBonus;
  if (t.resource === "power") p += T.resourceBonus;

  // Early yield caps, except settlement centers and resource tiles.
  if (!center && t.resource === "none") {
    const cap = T.yieldCapBeforeTech;
    if (!yc.cap.nutrients) n = Math.min(n, cap);
    if (!yc.cap.materials) m = Math.min(m, cap);
    if (!yc.cap.power) p = Math.min(p, cap);
  }
  if (center) { n = Math.max(1, n); m = Math.max(1, m); p = Math.max(1, p); }

  // Per-tile effects from ratings, Landmarks and local facilities.
  const yields = { nutrients: n, materials: m, power: p };
  const effects: Extract<Effect, { kind: "yieldPerTile" }>[] = localEffects.length ? [...yc.effects, ...effectsOf(localEffects, "yieldPerTile")] : yc.effects;
  for (const e of effects) {
    const where = e.where ?? "all";
    const applies =
      where === "all" ||
      (where === "producing" && yields[e.yield] > 0) ||
      (where === "sea" && isSea(t)) ||
      (where === "lattice" && t.cover === "lattice") ||
      (where === "grove" && t.cover === "grove");
    if (applies) yields[e.yield] = Math.max(0, yields[e.yield] + e.amount);
  }
  return yields;
}
