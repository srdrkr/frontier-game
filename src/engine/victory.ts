import { totalVotes, votesOf } from "./assembly";
import { relState, seniorOf, victoryAllies } from "./diplomacy";
import { Ctx, FactionState, firstSeats, log, seatsToRule, Settlement } from "./state";

/** Value of a settlement: what it costs to buy it, and the basis of the Compute Corner price. */
export function settlementPrice(ctx: Ctx, s: Settlement): number {
  const rows = s.facilities.reduce((a, id) => a + (ctx.data.facilities.find((x) => x.id === id)?.rows ?? 0), 0);
  const garrison = ctx.state.units.filter((u) => u.x === s.x && u.y === s.y && u.owner === s.owner).length;
  return Math.round(s.size * 25 + rows * 2 + garrison * 15 + s.landmarksHere.length * 50);
}

export function computeCornerPrice(ctx: Ctx, f: FactionState): number {
  const allies = victoryAllies(ctx, f);
  const rivals = ctx.state.settlements.filter((s) => !allies.includes(s.owner));
  const scale = (ctx.data.rules.victory as { marketPriceScale?: number }).marketPriceScale ?? 1;
  return Math.round(rivals.reduce((a, s) => a + settlementPrice(ctx, s), 0) * scale);
}

export interface Check { ok: boolean; reason: string; price: number }

export function canStartComputeCorner(ctx: Ctx, f: FactionState): Check {
  const price = computeCornerPrice(ctx, f);
  if (!f.techs.includes(ctx.data.requires.get("lm_compute_corner") ?? "m_market")) return { ok: false, reason: "Needs Compute Markets.", price };
  if (ctx.state.market) return { ok: false, reason: ctx.state.market.faction === f.id ? "Already under way." : "Another faction is building it.", price };
  if (f.seatId === null) return { ok: false, reason: "Needs your Seat.", price };
  if (f.credits < price) return { ok: false, reason: `Costs ${price} Credits. You have ${f.credits}.`, price };
  return { ok: true, reason: "", price };
}

export function startComputeCorner(ctx: Ctx, f: FactionState): boolean {
  const c = canStartComputeCorner(ctx, f);
  if (!c.ok) return false;
  f.credits -= c.price;
  const turns = ctx.data.rules.victory.marketTurns;
  ctx.state.market = { faction: f.id, settlement: f.seatId!, started: ctx.state.turn, completes: ctx.state.turn + turns, price: c.price };
  ctx.state.landmarkOwners["lm_compute_corner"] = f.id;
  const seat = ctx.state.settlements.find((s) => s.id === f.seatId)!;
  log(ctx, "market", `${f.def.name} began the Compute Corner at ${seat.name} for ${c.price} Credits. It completes in ${turns} turns unless ${seat.name} falls.`, f.id);
  return true;
}

function checkMarket(ctx: Ctx) {
  const m = ctx.state.market;
  if (!m) return;
  const f = ctx.state.factions.find((x) => x.id === m.faction)!;
  const seat = ctx.state.settlements.find((s) => s.id === m.settlement);
  if (!f.alive || !seat || seat.owner !== f.id) {
    ctx.state.market = null;
    delete ctx.state.landmarkOwners["lm_compute_corner"];
    log(ctx, "market", `${f.def.name}'s Compute Corner bid collapsed when its Seat fell`, f.id);
    return;
  }
  if (ctx.state.turn >= m.completes) {
    f.landmarks.push("lm_compute_corner");
    seat.landmarksHere.push("lm_compute_corner");
    ctx.state.over = { winner: f.id, kind: "Market", allies: victoryAllies(ctx, f).filter((x) => x !== f.id) };
  }
}

/** The Keystone wakes over some turns. It doesn't care who built it, only who holds the settlement when it opens. */
function checkKeystone(ctx: Ctx) {
  const w = ctx.state.waking;
  if (!w) return;
  const s = ctx.state.settlements.find((x) => x.id === w.settlement), by = (id: string) => ctx.state.factions.find((x) => x.id === id)!;
  if (!s) {
    delete ctx.state.waking;
    delete ctx.state.landmarkOwners["lm_keystone"];
    log(ctx, "keystone", "The Keystone is gone with the settlement that held it. It can be built again");
    return;
  }
  if (s.owner !== w.holder) {
    const old = by(w.holder), now = by(s.owner), slip = ctx.data.rules.victory.keystoneSlip;
    old.landmarks = old.landmarks.filter((x) => x !== "lm_keystone"); now.landmarks.push("lm_keystone");
    ctx.state.landmarkOwners["lm_keystone"] = now.id;
    w.holder = now.id;
    w.opens = Math.max(w.opens, ctx.state.turn) + slip;
    log(ctx, "keystone", `${now.def.name} took the Keystone at ${s.name}. It opens for them in ${w.opens - ctx.state.turn} turns`, now.id);
    return;
  }
  if (ctx.state.turn >= w.opens) { const f = by(w.holder); ctx.state.over = { winner: f.id, kind: "Convergence", allies: victoryAllies(ctx, f).filter((x) => x !== f.id) }; }
}

/** First Seats held by a faction, or by those in Submission to it. */
export const seatsHeld = (ctx: Ctx, f: FactionState): number =>
  firstSeats(ctx).filter((s) => { const o = ctx.state.factions.find((x) => x.id === s.owner)!; return o === f || seniorOf(ctx, o) === f.id; }).length;

/** Holding most of the first Seats starts a clock. Losing one too many stops it. */
function checkReign(ctx: Ctx) {
  const r = ctx.state.reign, need = seatsToRule(ctx);
  if (r) {
    const f = ctx.state.factions.find((x) => x.id === r.holder)!;
    if (seatsHeld(ctx, f) < need) { delete ctx.state.reign; log(ctx, "dominion", `${f.def.name} lost its grip on the first Seats. The world breathes out`, f.id); return; }
    if (ctx.state.turn >= r.opens) ctx.state.over = { winner: f.id, kind: "Dominion", allies: victoryAllies(ctx, f).filter((x) => x !== f.id) };
    return;
  }
  const f = ctx.state.factions.find((x) => x.alive && !seniorOf(ctx, x) && seatsHeld(ctx, x) >= need);
  if (!f) return;
  const turns = ctx.data.rules.victory.dominionTurns;
  ctx.state.reign = { holder: f.id, started: ctx.state.turn, opens: ctx.state.turn + turns };
  log(ctx, "dominion", `${f.def.name} holds ${seatsHeld(ctx, f)} of the ${firstSeats(ctx).length} first Seats. In ${turns} turns they rule Tessera, unless someone takes one back`, f.id);
}

/** Dominion the long way: every faction outside the winner's Pact circle is gone or in Submission to someone inside it. */
function dominionWinner(ctx: Ctx): FactionState | null {
  const alive = ctx.state.factions.filter((f) => f.alive);
  for (const f of alive) {
    if (seniorOf(ctx, f)) continue;
    const circle = victoryAllies(ctx, f);
    const outside = alive.filter((o) => !circle.includes(o.id));
    const defeated = ctx.state.factions.filter((o) => !circle.includes(o.id));
    if (!defeated.length) continue; // a world of allies isn't a conquest
    if (outside.every((o) => { const s = seniorOf(ctx, o); return s !== null && circle.includes(s); })) return f;
  }
  return null;
}

export function checkVictory(ctx: Ctx, score: (f: FactionState) => number) {
  if (ctx.state.over) return;
  checkMarket(ctx);
  if (!ctx.state.over) checkKeystone(ctx);
  if (!ctx.state.over) checkReign(ctx);
  if (ctx.state.over) return finish(ctx);
  const dom = dominionWinner(ctx);
  if (dom) { ctx.state.over = { winner: dom.id, kind: "Dominion", allies: victoryAllies(ctx, dom).filter((x) => x !== dom.id) }; return finish(ctx); }
  if (ctx.state.turn >= (ctx.state.turnLimit ?? ctx.data.rules.game.turnLimit)) {
    const best = ctx.state.factions.filter((f) => f.alive).sort((a, b) => score(b) - score(a))[0]!;
    ctx.state.over = { winner: best.id, kind: "Time" };
    finish(ctx);
  }
}

function finish(ctx: Ctx) {
  const o = ctx.state.over!;
  const name = (id: string) => ctx.state.factions.find((f) => f.id === id)?.def.name ?? id;
  const shared = o.allies?.length ? `, sharing victory with ${o.allies.map(name).join(", ")}` : "";
  log(ctx, "victory", `${name(o.winner!)} wins (${o.kind})${shared}`);
}

/** Logs the end when an engine module sets `over` directly (Mandate, Convergence). */
export function announceIfOver(ctx: Ctx) {
  if (ctx.state.over && !ctx.state.log.some((l) => l.kind === "victory")) finish(ctx);
}

export interface VictoryPath { kind: string; status: string; progress: number; leader?: string }

/** How close `f` is to each path, for the victory screen. */
export function victoryPaths(ctx: Ctx, f: FactionState): VictoryPath[] {
  const name = (id: string) => ctx.state.factions.find((x) => x.id === id)?.def.name ?? id;
  const alive = ctx.state.factions.filter((x) => x.alive);
  const circle = victoryAllies(ctx, f);
  const outside = alive.filter((o) => !circle.includes(o.id));
  const subdued = outside.filter((o) => { const s = seniorOf(ctx, o); return s !== null && circle.includes(s); }).length;
  const gone = ctx.state.factions.filter((o) => !o.alive).length;
  const dominion: VictoryPath = {
    kind: "Dominion",
    progress: Math.min(1, Math.max((gone + subdued) / Math.max(1, gone + outside.length), seatsHeld(ctx, f) / seatsToRule(ctx))),
    leader: ctx.state.reign?.holder,
    status: `${ctx.state.reign ? `${name(ctx.state.reign.holder)} rules on turn ${ctx.state.reign.opens} unless someone takes a first Seat back. ` : ""}You hold ${seatsHeld(ctx, f)} of the ${seatsToRule(ctx)} first Seats you need. ${gone} factions eliminated, ${subdued} in Submission, ${outside.length - subdued} still independent.`,
  };
  const a = ctx.state.assembly;
  const total = totalVotes(ctx);
  const mine = circle.reduce((s, id) => s + votesOf(ctx, ctx.state.factions.find((x) => x.id === id)!), 0);
  const chairTech = ctx.data.requires.get("prop_supreme_chair");
  const mandate: VictoryPath = {
    kind: "Mandate",
    progress: Math.min(1, (mine * 2) / Math.max(1, total)),
    status: a.founded === null
      ? "The Assembly has not been founded."
      : `You and your Pact partners hold ${mine} of ${total} votes; a Supreme Chair needs over ${Math.floor(total / 2)}.${chairTech && !f.techs.includes(chairTech) ? ` Calling the vote needs ${ctx.data.techById.get(chairTech)?.name}.` : ""}`,
  };
  const m = ctx.state.market;
  const price = computeCornerPrice(ctx, f);
  const market: VictoryPath = m
    ? { kind: "Market", progress: (ctx.state.turn - m.started) / (m.completes - m.started), leader: m.faction, status: `${name(m.faction)} completes the Compute Corner on turn ${m.completes} unless its Seat falls.` }
    : { kind: "Market", progress: Math.min(1, f.credits / Math.max(1, price)), status: `The Compute Corner would cost you ${price} Credits (you have ${f.credits}).${f.techs.includes("m_market") ? "" : " Needs Compute Markets."}` };
  const keystoneTech = ctx.data.requires.get("lm_keystone") ?? "i_keystone";
  const builder = ctx.state.settlements.find((s) => s.build.kind === "landmark" && s.build.id === "lm_keystone");
  const w = ctx.state.waking, wakes = w && ctx.state.settlements.find((s) => s.id === w.settlement);
  const convergence: VictoryPath = w && wakes ? {
    kind: "Convergence", leader: w.holder, progress: Math.max(0, 1 - (w.opens - ctx.state.turn) / (w.opens - w.started)),
    status: `The Keystone at ${wakes.name} opens on turn ${w.opens}. Whoever holds ${wakes.name} then wins. Right now that's ${name(w.holder)}.`,
  } : {
    kind: "Convergence",
    progress: f.techs.length / ctx.data.techs.length,
    status: ctx.state.landmarkOwners["lm_keystone_prelude"]
      ? `The Keystone Prelude stands (${name(ctx.state.landmarkOwners["lm_keystone_prelude"])}). ${builder ? `${name(builder.owner)} is building the Keystone.` : "Nobody is building the Keystone yet."}`
      : `You know ${f.techs.length} of ${ctx.data.techs.length} techs. The Keystone needs ${ctx.data.techById.get(keystoneTech)?.name}.`,
  };
  void relState;
  return [dominion, mandate, market, convergence];
}
