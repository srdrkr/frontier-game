import type { Effect, PowerDef } from "../../spec/schema";
import { updateDesigns } from "./ai";
import { spawnRemnant } from "./remnant";
import { addLabs, availableTechs, grantTech, techCost } from "./research";
import { completeBuild, isEnemy, isMilitary, sizeCap } from "./settlement";
import { Ctx, dist, FactionState, isSea, log, neighbors, Settlement, Unit } from "./state";
import { createUnit, unitMoves } from "./units";

/** Powers: abilities that come from breakthroughs. Use one, then wait for it to recharge. */
export interface Power { def: PowerDef; name: string; tech: string; color: string; /** Turns until it can be used. */ wait: number; /** Why it can't be used now, if it can't. */ blocked: string }

export function powersOf(ctx: Ctx, f: FactionState): Power[] {
  const out: Power[] = [];
  for (const [tech, pick] of Object.entries(f.breakthroughs ?? {})) {
    const b = ctx.data.breakthroughOf.get(tech), o = b?.step.options[pick];
    if (!b || !o?.power) continue;
    const wait = Math.max(0, (f.recharge?.[o.power.id] ?? 0) - ctx.state.turn);
    out.push({ def: o.power, name: o.name, tech, color: b.path.color, wait, blocked: wait ? `Ready in ${wait} turn${wait === 1 ? "" : "s"}` : blockedBy(ctx, f, o.power.id) });
  }
  return out;
}

const own = (ctx: Ctx, f: FactionState) => ctx.state.settlements.filter((s) => s.owner === f.id);
const troops = (ctx: Ctx, f: FactionState) => ctx.state.units.filter((u) => u.owner === f.id && isMilitary(ctx, u.design));
const seatOf = (ctx: Ctx, f: FactionState) => own(ctx, f).find((s) => s.id === f.seatId) ?? own(ctx, f)[0];

/** Wild units close to the faction's settlements and units, nearest first. */
function near(ctx: Ctx, f: FactionState, r: number, pick: (u: Unit) => boolean): Unit[] {
  const at = [...own(ctx, f), ...ctx.state.units.filter((u) => u.owner === f.id)], d = (u: Unit) => Math.min(...at.map((p) => dist(ctx.state.map, p.x, p.y, u.x, u.y)));
  return ctx.state.units.filter(pick).map((u) => ({ u, d: d(u) })).filter((x) => x.d <= r).sort((a, b) => a.d - b.d).map((x) => x.u);
}
const wild = (u: Unit) => u.owner === "remnant";
const foes = (ctx: Ctx, f: FactionState) => (u: Unit) => u.owner !== f.id && isEnemy(ctx, f.id, u.owner);
const printable = (s: Settlement) => s.build.kind === "unit" || s.build.kind === "facility";

/** The tech worth copying most: breakthroughs first, then the most advanced. */
function bestNote(ctx: Ctx, f: FactionState): string | null {
  const known = new Set(ctx.state.factions.filter((x) => f.contacts.includes(x.id)).flatMap((x) => x.techs));
  return availableTechs(ctx, f).filter((t) => known.has(t.id)).sort((a, b) => Number(ctx.data.breakthroughOf.has(b.id)) - Number(ctx.data.breakthroughOf.has(a.id)) || (b.tier ?? 0) - (a.tier ?? 0))[0]?.id ?? null;
}

function blockedBy(ctx: Ctx, f: FactionState, id: string): string {
  if (!own(ctx, f).length) return "You need a settlement first";
  switch (id) {
    case "allNighter": case "oracle": return f.researching ? "" : "Pick a tech to work on first";
    case "borrowNotes": return bestNote(ctx, f) ? "" : "Nobody you've met knows anything you could learn now";
    case "printAll": return own(ctx, f).some(printable) ? "" : "No settlement is building a unit or a facility";
    case "skyfall": return near(ctx, f, 3, foes(ctx, f)).length ? "" : "No enemies within three tiles of your people";
    case "blitz": return troops(ctx, f).length ? "" : "You have no combat units";
    case "wakePlanet": return f.atWar.length ? "" : "You aren't at war with anyone";
    case "harvest": return own(ctx, f).some((s) => s.size < sizeCap(ctx, f, s)) ? "" : "Every settlement is as big as it can get";
    default: return "";
  }
}

export interface PowerResult { ok: boolean; text: string; /** Techs learned on the spot. */ learned: string[]; /** Where it happened, for the map. */ at: { x: number; y: number }[] }

/** Uses a power. Says what happened, in one line. */
export function usePower(ctx: Ctx, f: FactionState, id: string): PowerResult {
  const p = powersOf(ctx, f).find((x) => x.def.id === id), learned: string[] = [], at: { x: number; y: number }[] = [];
  if (!p || p.blocked) return { ok: false, text: p?.blocked ?? "You don't have that", learned, at };
  const mine = own(ctx, f), seat = seatOf(ctx, f)!, mark = (o: { x: number; y: number }) => at.push({ x: o.x, y: o.y });
  const boost = (name: string, turns: number, ...effects: Effect[]) => { (f.boosts ??= []).push({ name, effects, until: ctx.state.turn + turns }); f.fxVersion = (f.fxVersion ?? 0) + 1; };
  const attacker = () => updateDesigns(ctx, f).attacker;
  const raise = (s: Settlement, design: Unit["design"], xp: number) => { const u = createUnit(ctx, f.id, design, s.x, s.y, null, xp); u.movesLeft = unitMoves(ctx, u); mark(s); return u; };
  const hatch = (s: Settlement, n: number) => { for (let i = 0; i < n; i++) { const u = spawnRemnant(ctx, "rem_drift_swarm", s.x, s.y); u.owner = f.id; u.maxHealth = u.health = 30; u.movesLeft = unitMoves(ctx, u); mark(u); } };
  let text = "";
  switch (id) {
    case "swarmSong": {
      const joined = near(ctx, f, 5, (u) => wild(u) && u.design.frame !== "rem_spire").slice(0, 3);
      for (const u of joined) { u.owner = f.id; u.home = null; u.movesLeft = unitMoves(ctx, u); mark(u); }
      if (!joined.length) hatch(seat, 1);
      text = joined.length ? `${joined.length} wild swarm${joined.length === 1 ? "" : "s"} joined you` : `A swarm hatched at ${seat.name} and answers to you`;
      break;
    }
    case "borrowedArmy": hatch(seat, 3); text = `Three swarms rose at ${seat.name}`; break;
    case "wakePlanet": {
      let n = 0;
      for (const s of ctx.state.settlements) if (f.atWar.includes(s.owner)) {
        const spots = neighbors(ctx.state.map, s.x, s.y).filter((t) => !isSea(t) && !ctx.state.units.some((u) => u.x === t.x && u.y === t.y && u.owner !== "remnant"));
        for (const t of ctx.state.rng.shuffle(spots).slice(0, 2)) { spawnRemnant(ctx, "rem_drift_swarm", t.x, t.y); t.cover = t.cover === "none" ? "lattice" : t.cover; n++; mark(t); }
      }
      text = `${n} swarms broke out of the ground around your enemies`; break;
    }
    case "overclock": boost(p.name, 4, { kind: "yieldPercent", target: "materials", percent: 100, scope: "faction" }); mine.forEach(mark); text = "Every settlement makes double Materials for four turns"; break;
    case "printAll": {
      const done = mine.filter(printable);
      for (const s of done) { completeBuild(ctx, f, s, s.build); mark(s); }
      text = `${done.length} build${done.length === 1 ? "" : "s"} finished on the spot`; break;
    }
    case "allNighter": { const t = f.researching!, before = f.labsBox; f.labsBox += Math.round(techCost(ctx, f, t) * 0.6); learned.push(...addLabs(ctx, f, 0)); mark(seat); text = learned.length ? `${ctx.data.techById.get(learned[0]!)?.name} is done` : `${ctx.data.techById.get(t)?.name} jumped ahead by ${f.labsBox - before} Labs`; break; }
    case "oracle": { const t = f.researching!; f.labsBox = Math.max(f.labsBox, techCost(ctx, f, t)); learned.push(...addLabs(ctx, f, 0)); mark(seat); text = `${ctx.data.techById.get(t)?.name} is done`; break; }
    case "borrowNotes": { const t = bestNote(ctx, f)!; grantTech(ctx, f, t, "borrowed notes"); learned.push(t); mark(seat); text = `You now know ${ctx.data.techById.get(t)?.name}`; break; }
    case "supplyDrop": { const d = attacker(), to = mine.slice().sort((a, b) => b.size - a.size).slice(0, 3); for (const s of to) raise(s, d, 2); text = `${d.name} landed in ${to.map((s) => s.name).join(", ")}`; break; }
    case "legion": { const d = attacker(); for (const s of mine) raise(s, d, 4); text = `${mine.length} veteran units formed up`; break; }
    case "militia": { const d = updateDesigns(ctx, f).defender; for (const s of mine) raise(s, d, 1); text = `${mine.length} defender${mine.length === 1 ? "" : "s"} turned out`; break; }
    case "skyfall": {
      const hit = near(ctx, f, 3, foes(ctx, f));
      let dead = 0;
      for (const u of hit) { u.health = Math.floor(u.health - u.maxHealth * 0.55); mark(u); if (u.health <= 0) dead++; }
      ctx.state.units = ctx.state.units.filter((u) => u.health > 0);
      text = `${hit.length} enemy unit${hit.length === 1 ? "" : "s"} hit${dead ? `, ${dead} destroyed` : ""}`; break;
    }
    case "raiseDome": boost(p.name, 5, { kind: "combatPercent", percent: 200, when: "defendingSettlement" }); mine.forEach(mark); text = "Your settlements defend at triple strength for five turns"; break;
    case "blitz": {
      boost(p.name, 1, { kind: "combatPercent", percent: 50, when: "attacking" });
      const all = troops(ctx, f);
      for (const u of all) { u.health = u.maxHealth; u.movesLeft = unitMoves(ctx, u); u.task = u.task?.kind === "garrison" ? u.task : null; mark(u); }
      text = `${all.length} units healed and ready to move again, 50% stronger this turn`; break;
    }
    case "harvest": {
      const grew = mine.filter((s) => s.size < sizeCap(ctx, f, s));
      for (const s of grew) { s.size += 1; mark(s); }
      text = `${grew.length} settlement${grew.length === 1 ? "" : "s"} gained a citizen`; break;
    }
    default: return { ok: false, text: "Nothing happened", learned, at };
  }
  (f.recharge ??= {})[id] = ctx.state.turn + p.def.recharge;
  log(ctx, "power", `${f.def.name} used ${p.name}. ${text}`, f.id);
  return { ok: true, text, learned, at };
}

/** Ends boosts whose time is up. Runs at the start of each faction's turn. */
export function expireBoosts(ctx: Ctx, f: FactionState) {
  if (!f.boosts?.some((b) => b.until <= ctx.state.turn)) return;
  f.boosts = f.boosts.filter((b) => b.until > ctx.state.turn);
  f.fxVersion = (f.fxVersion ?? 0) + 1;
}

/** AI factions use a power when it would do some good. */
export function aiPowers(ctx: Ctx, f: FactionState) {
  for (const p of powersOf(ctx, f)) {
    if (p.blocked) continue;
    const war = f.atWar.length > 0, mine = own(ctx, f);
    const threat = () => near(ctx, f, 3, foes(ctx, f)).length;
    const good: Record<string, () => boolean> = {
      swarmSong: () => threat() > 0 || war, borrowedArmy: () => war || threat() > 1, wakePlanet: () => war,
      overclock: () => mine.length >= 3 && mine.filter((s) => s.build.kind !== "stockpile").length >= mine.length / 2,
      printAll: () => mine.filter(printable).length >= Math.min(4, mine.length * 0.6),
      supplyDrop: () => war || threat() > 1, legion: () => war, militia: () => war || threat() > 1 || mine.length >= 5,
      skyfall: () => threat() >= 2, raiseDome: () => war && threat() > 0, blitz: () => war, harvest: () => mine.length >= 3,
    };
    if ((good[p.def.id] ?? (() => true))()) usePower(ctx, f, p.def.id);
  }
}
