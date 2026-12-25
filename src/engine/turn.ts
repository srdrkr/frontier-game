import { aiAssembly, foundAssembly, resolveSession } from "./assembly";
import { aiDiplomacy, diplomacyUpkeep, makeContact } from "./diplomacy";
import { startHumanTurn } from "./player";
import { announceIfOver, checkVictory } from "./victory";
import { resetMoves } from "./actions";
import { aiTurn } from "./ai";
import { level, refreshRatings } from "./ratings";
import { aiPowers, expireBoosts } from "./powers";
import { remnantTurn } from "./remnant";
import { answerIncident, rollIncident } from "./incidents";
import { checkSparks } from "./sparks";
import { addLabs, spreadTech } from "./research";
import { processSettlement } from "./settlement";
import { Ctx, dist, FactionState, finalBid, hasSpecial, log, rivalEdge, specialParam } from "./state";

function updateContacts(ctx: Ctx) {
  const { map, factions, settlements, units } = ctx.state;
  const presence = (f: FactionState) => [
    ...settlements.filter((s) => s.owner === f.id).map((s) => ({ x: s.x, y: s.y })),
    ...units.filter((u) => u.owner === f.id).map((u) => ({ x: u.x, y: u.y })),
  ];
  const pos = new Map(factions.map((f) => [f.id, presence(f)]));
  for (const a of factions) for (const b of factions) {
    if (a === b || a.contacts.includes(b.id) || !a.alive || !b.alive) continue;
    const pa = pos.get(a.id)!, pb = pos.get(b.id)!;
    if (pa.some((p) => pb.some((q) => dist(map, p.x, p.y, q.x, q.y) <= 3)) || a.landmarks.includes("lm_listening_choir")) {
      makeContact(ctx, a, b);
      log(ctx, "contact", `${a.def.name} made contact with ${b.def.name}`, a.id);
    }
  }
}

function factionEconomy(ctx: Ctx, f: FactionState) {
  let labs = 0, credits = 0, upkeep = 0;
  for (const s of ctx.state.settlements.filter((x) => x.owner === f.id)) {
    const o = processSettlement(ctx, f, s);
    labs += o.labs; credits += o.credits; upkeep += o.upkeep;
  }
  f.credits += credits - upkeep;
  f.lastIncome = credits;
  // bankrupt: sell the cheapest facility somewhere
  while (f.credits < 0) {
    const s = ctx.state.settlements.filter((x) => x.owner === f.id && x.facilities.some((id) => id !== "fac_seat"))[0];
    if (!s) { f.credits = 0; break; }
    const sold = s.facilities.filter((id) => id !== "fac_seat").sort((a, b) => (ctx.data.facilities.find((x) => x.id === a)?.rows ?? 0) - (ctx.data.facilities.find((x) => x.id === b)?.rows ?? 0))[0]!;
    s.facilities = s.facilities.filter((id) => id !== sold);
    f.credits += (ctx.data.facilities.find((x) => x.id === sold)?.rows ?? 0) * 5;
    log(ctx, "bankrupt", `${f.def.name} sold a facility in ${s.name} to cover debts`, f.id);
  }
  // Partnership: Microsoft takes a share of each Pact partner's Labs and pays Credits back.
  if (hasSpecial(f, "partnership")) {
    const share = specialParam(f, "partnership", "labsShare", 0.5);
    for (const r of ctx.state.relations) {
      if (r.state !== "pact" || (r.a !== f.id && r.b !== f.id)) continue;
      const p = ctx.state.factions.find((x) => x.id === (r.a === f.id ? r.b : r.a))!;
      const theirLabs = ctx.state.settlements.filter((s) => s.owner === p.id).reduce((a, s) => a + s.last.labs, 0);
      const got = Math.round(theirLabs * share);
      const pay = Math.min(f.credits, Math.round(got * 0.5));
      labs += got; f.credits -= pay; p.credits += pay;
    }
  }
  checkSparks(ctx, f);
  addLabs(ctx, f, f.human ? labs : Math.round(labs * (rivalEdge(ctx)?.aiLabs ?? 1)));
  spreadTech(ctx, f);
}

function checkElimination(ctx: Ctx) {
  for (const f of ctx.state.factions) {
    if (!f.alive) continue;
    const hasSettlement = ctx.state.settlements.some((s) => s.owner === f.id);
    const hasSettler = ctx.state.units.some((u) => u.owner === f.id && u.design.payload === "pay_settler_module");
    if (!hasSettlement && !hasSettler && ctx.state.turn > 1) {
      f.alive = false;
      ctx.state.units = ctx.state.units.filter((u) => u.owner !== f.id);
      for (const o of ctx.state.factions) o.atWar = o.atWar.filter((x) => x !== f.id);
      ctx.state.relations = ctx.state.relations.filter((r) => r.a !== f.id && r.b !== f.id);
      ctx.state.offers = ctx.state.offers.filter((o) => o.from !== f.id && o.to !== f.id);
      if (ctx.state.assembly.chair === f.id) ctx.state.assembly.chair = null;
      log(ctx, "eliminated", `${f.def.name} has been eliminated`, f.id);
    }
  }
}

export function score(ctx: Ctx, f: FactionState): number {
  const S = ctx.data.rules.victory.score;
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  const accord = Math.max(0, level(ctx.data, f, "accord"));
  return mine.reduce((a, s) => a + s.size * S.perCitizen + s.last.inspired * S.perInspired, 0) + f.techs.length * S.perTech + f.landmarks.length * S.perLandmark + Math.round(accord * mine.length * (S.perAccordSettlement ?? 0));
}

/** Runs one full turn for every faction, then the Remnant. */
export function runTurn(ctx: Ctx) {
  if (ctx.state.over) return;
  for (const f of ctx.state.factions) {
    if (!f.alive) continue;
    if (!f.human) {
      // Human factions do this at the start of their own turn (see player.ts).
      expireBoosts(ctx, f);
      refreshRatings(ctx, f);
      resetMoves(ctx, f);
      if (f.charterSwitchTurns > 0) f.charterSwitchTurns--;
      aiDiplomacy(ctx, f);
      aiPowers(ctx, f);
      if (f.incident) answerIncident(ctx, f, ctx.state.rng.chance(0.5) ? 0 : 1);
      aiTurn(ctx, f);
      aiAssembly(ctx, f);
    }
    factionEconomy(ctx, f);
    rollIncident(ctx, f);
    if (ctx.state.over) return announceIfOver(ctx);
  }
  const bid = finalBid(ctx);
  if (bid?.what === "Keystone" && !ctx.state.waking && ctx.state.keystoneAt !== bid.settlement) {
    ctx.state.keystoneAt = bid.settlement;
    log(ctx, "keystone", `${ctx.state.factions.find((f) => f.id === bid.faction)!.def.name} has begun the Keystone at ${ctx.state.settlements.find((s) => s.id === bid.settlement)!.name}. Once it's up, whoever holds it can win`, bid.faction);
  }
  remnantTurn(ctx);
  updateContacts(ctx);
  checkElimination(ctx);
  foundAssembly(ctx);
  resolveSession(ctx);
  diplomacyUpkeep(ctx);
  announceIfOver(ctx);
  checkVictory(ctx, (f) => score(ctx, f));
  ctx.state.turn++;
  if (!ctx.state.over) for (const f of ctx.state.factions) if (f.human && f.alive) startHumanTurn(ctx, f);
}
