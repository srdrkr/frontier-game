import { startHumanTurn } from "./player";
import { resetMoves } from "./actions";
import { aiTurn } from "./ai";
import { level, refreshRatings } from "./ratings";
import { remnantTurn } from "./remnant";
import { addLabs, spreadTech } from "./research";
import { processSettlement } from "./settlement";
import { Ctx, dist, FactionState, log } from "./state";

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
      a.contacts.push(b.id);
      b.contacts.push(a.id);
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
  // bankrupt: sell the cheapest facility somewhere
  while (f.credits < 0) {
    const s = ctx.state.settlements.filter((x) => x.owner === f.id && x.facilities.some((id) => id !== "fac_seat"))[0];
    if (!s) { f.credits = 0; break; }
    const sold = s.facilities.filter((id) => id !== "fac_seat").sort((a, b) => (ctx.data.facilities.find((x) => x.id === a)?.rows ?? 0) - (ctx.data.facilities.find((x) => x.id === b)?.rows ?? 0))[0]!;
    s.facilities = s.facilities.filter((id) => id !== sold);
    f.credits += (ctx.data.facilities.find((x) => x.id === sold)?.rows ?? 0) * 5;
    log(ctx, "bankrupt", `${f.def.name} sold a facility in ${s.name} to cover debts`, f.id);
  }
  addLabs(ctx, f, labs);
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

function checkVictory(ctx: Ctx) {
  if (ctx.state.over) return;
  const alive = ctx.state.factions.filter((f) => f.alive);
  if (alive.length === 1) ctx.state.over = { winner: alive[0]!.id, kind: "Dominion" };
  else if (ctx.state.turn >= (ctx.state.turnLimit ?? ctx.data.rules.game.turnLimit)) {
    const best = alive.sort((a, b) => score(ctx, b) - score(ctx, a))[0]!;
    ctx.state.over = { winner: best.id, kind: "Time" };
  }
  if (ctx.state.over) log(ctx, "victory", `${ctx.state.factions.find((f) => f.id === ctx.state.over!.winner)?.def.name} wins (${ctx.state.over.kind})`);
}

/** Runs one full turn for every faction, then the Remnant. */
export function runTurn(ctx: Ctx) {
  if (ctx.state.over) return;
  for (const f of ctx.state.factions) {
    if (!f.alive) continue;
    if (!f.human) {
      // Human factions do this at the start of their own turn (see player.ts).
      refreshRatings(ctx, f);
      resetMoves(ctx, f);
      if (f.charterSwitchTurns > 0) f.charterSwitchTurns--;
      aiTurn(ctx, f);
    }
    factionEconomy(ctx, f);
    if (ctx.state.over) return;
  }
  remnantTurn(ctx);
  updateContacts(ctx);
  checkElimination(ctx);
  checkVictory(ctx);
  ctx.state.turn++;
  if (!ctx.state.over) for (const f of ctx.state.factions) if (f.human && f.alive) startHumanTurn(ctx, f);
}
