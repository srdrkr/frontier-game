import { effectsOf, level, ratingEffects } from "./ratings";
import { Ctx, deed, dist, FactionState, hasSpecial, isSea, log, neighbors, specialParam, Tile, tileAt, Unit } from "./state";
import { afloat, carries, domainOf } from "./movement";
import { parts } from "./units";
import { factionEffects, settlementEffects } from "./yields";

export interface CombatResult {
  attackerWon: boolean;
  attackerHealth: number;
  defenderHealth: number;
  signal: boolean;
}

const remnantStrength = (u: Unit) => 1 + (u.maxHealth - 10) / 40; // tougher late-game swarms hit a bit harder

function isSignal(ctx: Ctx, u: Unit, role: "attack" | "defense"): boolean {
  if (u.owner === "remnant") return true;
  const p = parts(ctx, u.design);
  return role === "attack" ? p.payload.attack === "signal" : p.shielding.defense === "signal";
}

/** Resolve's attack levels are applied when a unit is built; its defense-only levels apply here. */
function expMult(ctx: Ctx, u: Unit, f: FactionState | null, defending: boolean): number {
  const E = ctx.data.rules.experience;
  let lvl = u.experience;
  if (f && defending) for (const e of effectsOf(ratingEffects(ctx.data, f, "resolve"), "experienceDelta")) if (e.defenseOnly) lvl += e.levels;
  lvl = Math.max(0, Math.min(E.levels.length - 1, lvl));
  return 1 + (lvl - E.startLevel) * E.strengthPerLevel;
}

const owner = (ctx: Ctx, u: Unit) => (u.owner === "remnant" ? null : ctx.state.factions.find((f) => f.id === u.owner) ?? null);

/** Strengths for both sides, applying spec section 10 modifiers. */
export function strengths(ctx: Ctx, att: Unit, def: Unit, tile: Tile): { a: number; d: number; signal: boolean; maxDamage: number } {
  const C = ctx.data.rules.combat;
  const fa = owner(ctx, att), fd = owner(ctx, def);
  const signal = isSignal(ctx, att, "attack") || isSignal(ctx, def, "defense") || att.owner === "remnant" || def.owner === "remnant";
  let a: number, d: number;
  if (signal) {
    const dom = domainOf(ctx, def);
    const [ra, rd] = C.signalRatio[dom] as [number, number];
    a = ra * (att.owner === "remnant" ? remnantStrength(att) : 1);
    d = rd * (def.owner === "remnant" ? remnantStrength(def) : 1);
    const accordPct = (f: FactionState | null) => (f ? level(ctx.data, f, "accord") * C.accordSignalPercentPerPoint : 0);
    a *= 1 + accordPct(fa) / 100;
    d *= 1 + accordPct(fd) / 100;
    const sigPct = (f: FactionState | null, u: Unit, side: "attack" | "defense") => {
      if (!f) return 0;
      const fx = [...factionEffects(ctx, f), ...parts(ctx, u.design).modules.flatMap((m) => m.effects)];
      const s = ctx.state.settlements.find((x) => x.x === tile.x && x.y === tile.y && x.owner === f.id);
      if (s && side === "defense") fx.push(...settlementEffects(ctx, f, s));
      return effectsOf(fx, "signalCombatPercent").filter((e) => e.side === side || e.side === "both").reduce((x, e) => x + e.percent, 0);
    };
    a *= 1 + sigPct(fa, att, "attack") / 100;
    d *= 1 + sigPct(fd, def, "defense") / 100;
    if (def.owner === "remnant" && tile.cover === "lattice") d *= 1 + C.latticeRemnantDefense / 100;
  } else {
    const pa = parts(ctx, att.design), pd = parts(ctx, def.design);
    a = typeof pa.payload.attack === "number" ? pa.payload.attack : 1;
    d = typeof pd.shielding.defense === "number" ? pd.shielding.defense : 1;
    if (pa.payload.vsRemnantMultiplier && def.owner === "remnant") a *= pa.payload.vsRemnantMultiplier;
    let ap = 0, dp = 0;
    const M = C.modifiers;
    const settlement = ctx.state.settlements.find((s) => s.x === tile.x && s.y === tile.y);
    if (settlement) {
      dp += M.settlementBase;
      if (fd && settlement.owner === fd.id) {
        const fx = settlementEffects(ctx, fd, settlement);
        const dom = domainOf(ctx, att);
        const when = dom === "land" ? "vsLand" : dom === "sea" ? "vsSea" : "vsAir";
        dp += effectsOf(fx, "combatPercent").filter((e) => e.when === when).reduce((x, e) => x + e.percent, 0);
      }
      if (pa.frame.traits.includes("infantry")) ap += M.infantryVsSettlement;
    } else {
      if (tile.rockiness === 2) dp += M.rugged;
      else if (tile.rockiness === 1) dp += M.rolling;
      if (tile.river) dp += M.river;
      if (tile.improvements.includes("imp_bunker")) dp += M.bunker;
      if (pa.frame.traits.includes("mobile") && tile.rockiness === 0 && tile.cover === "none") ap += M.mobileOpenGround;
    }
    if (pd.payload.kind !== "combat" && pa.payload.kind === "combat") dp += M.noncombatDefending;
    const versus = (dom: string) => (dom === "land" ? "vsLand" : dom === "sea" ? "vsSea" : "vsAir");
    for (const m of pa.modules) for (const e of effectsOf(m.effects, "combatPercent")) if (e.when === "attacking" || e.when === versus(pd.frame.domain)) ap += e.percent;
    for (const m of pd.modules) for (const e of m.effects) {
      if (e.kind === "combatPercent" && (e.when === "defending" || e.when === versus(pa.frame.domain))) dp += e.percent;
      if (e.kind === "ruleHook" && e.hook === "vsMobileDefense" && pa.frame.traits.includes("mobile")) dp += Number(e.params?.percent ?? 0);
    }
    if (fa && hasSpecial(fa, "hardcore")) ap += specialParam(fa, "hardcore", "attackBonus", 25);
    a *= 1 + ap / 100;
    d *= 1 + dp / 100;
  }
  // Faction-wide bonuses count in both kinds of fight.
  const wide = (f: FactionState | null, when: string[]) => (f ? 1 + effectsOf(factionEffects(ctx, f), "combatPercent").filter((e) => when.includes(e.when)).reduce((x, e) => x + e.percent, 0) / 100 : 1);
  const home = !!fd && ctx.state.settlements.some((s) => s.x === tile.x && s.y === tile.y && s.owner === fd.id);
  a *= wide(fa, ["attacking"]);
  d *= wide(fd, home ? ["defending", "defendingSettlement"] : ["defending"]);
  if (home) d *= 1 + Math.min(5, fd!.orbitals.orb_defense_platform ?? 0) * 0.1;
  // Fighting off a raft is hard, and being caught on one is worse.
  if (att.owner !== "remnant" && afloat(ctx, att) && !carries(ctx, att, "amphibious")) a *= 1 + C.modifiers.fromRaft / 100;
  if (def.owner !== "remnant" && domainOf(ctx, def) === "land" && isSea(tile)) d *= 1 + C.modifiers.onRaft / 100;
  a *= expMult(ctx, att, fa, false);
  d *= expMult(ctx, def, fd, true);
  return { a: Math.max(0.01, a), d: Math.max(0.01, d), signal, maxDamage: 1 };
}

/** Passengers of a transport that is gone are on their own. */
export function dropPassengers(ctx: Ctx) { for (const u of ctx.state.units) if (u.aboard !== undefined && !ctx.state.units.some((v) => v.id === u.aboard)) delete u.aboard; }

const coreLevel = (ctx: Ctx, u: Unit) => (u.owner === "remnant" ? 1 : ctx.data.cores.find((c) => c.id === u.design.core)?.level ?? 1);

export function resolveCombat(ctx: Ctx, att: Unit, def: Unit): CombatResult {
  const tile = tileAt(ctx.state.map, def.x, def.y)!;
  const { a, d, signal } = strengths(ctx, att, def, tile);
  const p = a / (a + d);
  // signal combat ignores core level for damage
  const dmgA = signal ? 1 : coreLevel(ctx, att), dmgD = signal ? 1 : coreLevel(ctx, def);
  while (att.health > 0 && def.health > 0) {
    if (ctx.state.rng.chance(p)) def.health -= dmgA;
    else att.health -= dmgD;
  }
  const attackerWon = def.health <= 0;
  const winner = attackerWon ? att : def;
  const E = ctx.data.rules.experience;
  if (winner.owner !== "remnant" && ctx.state.rng.chance(E.promoteOdds[winner.experience] ?? 0)) winner.experience = Math.min(E.levels.length - 1, winner.experience + 1);
  return { attackerWon, attackerHealth: att.health, defenderHealth: def.health, signal };
}

/** Pick the defender with the best odds against this attacker. */
export function bestDefender(ctx: Ctx, att: Unit, defenders: Unit[]): Unit | null {
  if (!defenders.length) return null;
  const tile = tileAt(ctx.state.map, defenders[0]!.x, defenders[0]!.y)!;
  return defenders.slice().sort((x, y) => {
    const sx = strengths(ctx, att, x, tile), sy = strengths(ctx, att, y, tile);
    return sy.d / sy.a - sx.d / sx.a;
  })[0]!;
}

const hookOf = (ctx: Ctx, u: Unit, hook: string): number => {
  if (u.owner === "remnant") return 0;
  for (const m of parts(ctx, u.design).modules) for (const e of m.effects) if (e.kind === "ruleHook" && e.hook === hook) return Number(e.params?.percent ?? 1);
  return 0;
};

/** A warhead spends itself: everything on the tile dies and everything next to it is badly hurt. The world remembers. */
function detonate(ctx: Ctx, att: Unit, tile: Tile): boolean {
  const f = owner(ctx, att), near = (u: Unit) => u !== att && dist(ctx.state.map, u.x, u.y, tile.x, tile.y) <= 1, wild = att.design.payload === "pay_lattice_warhead";
  for (const u of ctx.state.units) if (near(u) && u.owner !== att.owner) u.health -= u.x === tile.x && u.y === tile.y ? u.health : Math.ceil(u.maxHealth * 0.6);
  const lost = ctx.state.units.filter((u) => u.health <= 0).length;
  ctx.state.units = ctx.state.units.filter((u) => u !== att && u.health > 0);
  const s = ctx.state.settlements.find((x) => x.x === tile.x && x.y === tile.y);
  if (s) s.size = Math.max(1, Math.ceil(s.size / 2));
  for (const t of neighbors(ctx.state.map, tile.x, tile.y)) if (!isSea(t) && t.settlement === null) {
    if (wild) t.cover = "lattice";
    else t.improvements = t.improvements.filter((i) => i === "imp_road" && ctx.state.rng.chance(0.5));
  }
  if (f && s) {
    f.standing = Math.min(7, f.standing + 2);
    for (const o of ctx.state.factions) if (o !== f && o.contacts.includes(f.id)) o.memory.push({ turn: ctx.state.turn, about: f.id, text: `Struck ${s.name} from orbit`, delta: o.id === s.owner ? -3 : -1.5, until: ctx.state.turn + 60 });
  }
  log(ctx, "combat", `${f?.def.name ?? "Someone"} ${wild ? "seeded" : "struck"} ${s ? s.name : "a position"} with a warhead${lost ? ` (${lost} units lost)` : ""}`, att.owner);
  return true;
}

/** Attack a tile. Handles stack death, settlement capture and co-opting Remnant units. */
export function attackTile(ctx: Ctx, att: Unit, x: number, y: number): boolean {
  const tile = tileAt(ctx.state.map, x, y)!;
  const defenders = ctx.state.units.filter((u) => u.x === x && u.y === y && u.owner !== att.owner);
  if (att.owner !== "remnant" && parts(ctx, att.design).payload.kind === "warhead") return detonate(ctx, att, tile);
  // Artillery wears down the whole stack before the duel.
  const shells = hookOf(ctx, att, "artillery");
  if (shells) for (const u of defenders) u.health = Math.max(1, Math.round(u.health - u.maxHealth * shells / 100));
  const def = bestDefender(ctx, att, defenders);
  if (!def) return false;
  const wildFoe = def.owner === "remnant", res = resolveCombat(ctx, att, def);
  const name = (u: Unit) => (u.owner === "remnant" ? "the Remnant" : ctx.state.factions.find((f) => f.id === u.owner)?.def.name ?? u.owner);
  if (res.attackerWon) {
    let coOpted = false;
    const fa = owner(ctx, att);
    if (def.owner === "remnant" && fa) {
      const lvl = level(ctx.data, fa, "accord");
      const odds = hasSpecial(fa, "fineTune") ? Math.max(ctx.data.rules.remnant.coOptChanceByAccord[0]!, lvl >= 1 ? ctx.data.rules.remnant.coOptChanceByAccord[lvl - 1]! : 0) : lvl >= 1 ? ctx.data.rules.remnant.coOptChanceByAccord[lvl - 1]! : 0;
      if (ctx.state.rng.chance(odds)) {
        def.owner = fa.id;
        def.health = Math.max(1, Math.round(def.maxHealth / 2));
        def.coOptTurns = 10;
        def.home = null;
        coOpted = true;
      } else {
        fa.credits += Math.round((def.maxHealth / 10) * 10 * ctx.data.rules.remnant.bountyPerHealth);
      }
    }
    // Non-lethal rounds: the losers sometimes sign up.
    if (!coOpted && fa && def.owner !== "remnant" && ctx.state.rng.chance(hookOf(ctx, att, "nonLethal") / 100)) {
      def.owner = fa.id; def.health = Math.max(1, Math.round(def.maxHealth / 3)); def.home = null; def.task = null; coOpted = true;
    }
    const fortified = ctx.state.settlements.some((s) => s.x === x && s.y === y) || tile.improvements.includes("imp_bunker");
    const dead = new Set<Unit>(coOpted ? [] : [def]);
    if (!fortified && !coOpted) for (const u of defenders) dead.add(u);
    ctx.state.units = ctx.state.units.filter((u) => !dead.has(u));
    if (wildFoe && att.owner !== "remnant") deed(ctx, att.owner, "wild");
    log(ctx, "combat", `${name(att)} beat ${name(def)}${coOpted ? " and won it over" : ""}${dead.size > 1 ? ` (${dead.size} units lost)` : ""}`, att.owner === "remnant" ? undefined : att.owner);
  } else {
    ctx.state.units = ctx.state.units.filter((u) => u !== att);
    if (att.owner === "remnant" && def.owner !== "remnant") deed(ctx, def.owner, "wild");
    log(ctx, "combat", `${name(def)} held against ${name(att)}`, def.owner === "remnant" ? undefined : def.owner);
  }
  if (att.owner !== "remnant" && parts(ctx, att.design).frame.traits.includes("oneUse")) ctx.state.units = ctx.state.units.filter((u) => u !== att);
  return res.attackerWon;
}
