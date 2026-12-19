import { mood, relState, remember, seniorOf, victoryAllies } from "./diplomacy";
import { Ctx, FactionState, isSea, log, neighbors, Session } from "./state";

/** The Planetary Assembly (spec section 15). */

export function votesOf(ctx: Ctx, f: FactionState): number {
  if (!f.alive) return 0;
  const pop = ctx.state.settlements.filter((s) => s.owner === f.id).reduce((a, s) => a + s.size, 0);
  const chair = ctx.state.assembly.chair === f.id ? 1 + ctx.data.rules.assembly.chairVoteBonus : 1;
  return Math.round(pop * chair);
}

export const totalVotes = (ctx: Ctx) => ctx.state.factions.reduce((a, f) => a + votesOf(ctx, f), 0);

export const proposalName = (ctx: Ctx, id: string) => ctx.data.rules.assembly.proposals.find((p) => p.id === id)?.name ?? id;

export const PROPOSAL_TEXT: Record<string, string> = {
  prop_elect_chair: "Elect a Chair. The Chair gets +10% votes, breaks ties and sees every unit on the map.",
  prop_supreme_chair: "Elect a Supreme Chair. A candidate who wins a majority of every vote in the world (abstentions count against) wins the game: Mandate victory.",
  prop_share_core: "Share the Arbiter core: every faction gets Credits (500 on a Standard map).",
  prop_free_trade: "Free Trade Compact: all trade income is doubled.",
  prop_repeal_trade: "Repeal Free Trade: all trade income is halved.",
  prop_solar_shade: "Solar Shade: the seas fall a step. Shallow coast becomes new land.",
  prop_thaw_poles: "Thaw the Poles: the seas rise a step. Low empty coast floods.",
  prop_lift_ban: "Lift the atrocity ban: atrocities stop costing Standing.",
  prop_restore_ban: "Restore the atrocity ban.",
};

const isElection = (id: string) => id === "prop_elect_chair" || id === "prop_supreme_chair";

/** Factions in contact with every other living faction (Supreme Chair candidates). */
const knowsEveryone = (ctx: Ctx, f: FactionState) => ctx.state.factions.every((o) => !o.alive || o === f || f.contacts.includes(o.id));

export function foundAssembly(ctx: Ctx) {
  const a = ctx.state.assembly;
  if (a.founded !== null) return;
  const A = ctx.data.rules.assembly;
  const alive = ctx.state.factions.filter((f) => f.alive);
  const founder = alive.find((f) => f.techs.includes(A.foundingTech));
  if (!founder || alive.filter((f) => f.contacts.length > 0).length < A.minContacts) return;
  a.founded = ctx.state.turn;
  log(ctx, "assembly", `The Planetary Assembly convenes for the first time, called by ${founder.def.name}`, founder.id);
}

export interface ProposalCheck { id: string; name: string; text: string; ok: boolean; reason: string }

export function proposalOptions(ctx: Ctx, f: FactionState): ProposalCheck[] {
  const a = ctx.state.assembly;
  const A = ctx.data.rules.assembly;
  const wait = a.lastSession + A.minTurnsBetween - ctx.state.turn;
  return A.proposals.map((p) => {
    const out = { id: p.id, name: p.name, text: PROPOSAL_TEXT[p.id] ?? "", ok: false, reason: "" };
    const req = ctx.data.requires.get(p.id);
    if (a.founded === null) out.reason = "The Assembly has not been founded yet.";
    else if (a.pending) out.reason = "A session is already under way.";
    else if (wait > 0) out.reason = `The next session can be called in ${wait} turns.`;
    else if (req && !f.techs.includes(req)) out.reason = `Needs ${ctx.data.techById.get(req)?.name ?? req}.`;
    else if (p.id === "prop_supreme_chair" && !knowsEveryone(ctx, f)) out.reason = "You must be in contact with every faction to stand.";
    else if (p.id === "prop_free_trade" && a.trade === 1) out.reason = "Free trade is already in force.";
    else if (p.id === "prop_repeal_trade" && a.trade !== 1) out.reason = "There is no Free Trade Compact to repeal.";
    else if (p.id === "prop_share_core" && a.history.some((h) => h.proposal === p.id && h.passed)) out.reason = "The core has already been shared.";
    else if (p.id === "prop_lift_ban" && a.banLifted) out.reason = "The ban is already lifted.";
    else if (p.id === "prop_restore_ban" && !a.banLifted) out.reason = "The ban is in force.";
    else out.ok = true;
    return out;
  });
}

function candidatesFor(ctx: Ctx, caller: FactionState, proposal: string): string[] {
  const eligible = ctx.state.factions.filter((f) => f.alive && f !== caller && (proposal !== "prop_supreme_chair" || knowsEveryone(ctx, f)));
  const rival = eligible.sort((x, y) => votesOf(ctx, y) - votesOf(ctx, x))[0];
  return rival ? [caller.id, rival.id] : [caller.id];
}

export function callSession(ctx: Ctx, f: FactionState, proposal: string): boolean {
  const opt = proposalOptions(ctx, f).find((p) => p.id === proposal);
  if (!opt?.ok) return false;
  const s: Session = { proposal, caller: f.id, calledTurn: ctx.state.turn, votes: {} };
  if (isElection(proposal)) s.candidates = candidatesFor(ctx, f, proposal);
  ctx.state.assembly.pending = s;
  const cands = s.candidates ? ` Candidates: ${s.candidates.map((c) => ctx.state.factions.find((x) => x.id === c)!.def.name).join(" and ")}.` : "";
  log(ctx, "assembly", `${f.def.name} called an Assembly session: ${opt.name}.${cands}`, f.id);
  return true;
}

export function castVote(ctx: Ctx, f: FactionState, vote: string): boolean {
  const s = ctx.state.assembly.pending;
  if (!s) return false;
  const valid = s.candidates ? [...s.candidates, "abstain"] : ["yes", "no", "abstain"];
  if (!valid.includes(vote)) return false;
  s.votes[f.id] = vote;
  return true;
}

/** How an AI votes, with a one-line reason. */
export function aiVote(ctx: Ctx, f: FactionState, s: Session): { vote: string; reason: string } {
  const senior = seniorOf(ctx, f);
  if (senior) {
    const sf = ctx.state.factions.find((x) => x.id === senior)!;
    if (sf.human) { const v = s.votes[senior]; if (v) return { vote: v, reason: "Votes with its senior partner." }; }
    else if (sf.alive) return { ...aiVote(ctx, sf, s), reason: "Votes with its senior partner." };
  }
  const caller = ctx.state.factions.find((x) => x.id === s.caller)!;
  if (s.candidates) {
    if (s.candidates.includes(f.id)) return { vote: f.id, reason: "Votes for itself." };
    const ranked = s.candidates.map((c) => {
      const cf = ctx.state.factions.find((x) => x.id === c)!;
      const allied = victoryAllies(ctx, cf).includes(f.id);
      return { c, cf, allied, m: mood(ctx, f, cf).score + (allied ? 10 : 0) };
    }).sort((a, b) => b.m - a.m);
    const best = ranked[0]!;
    // Nobody hands the game to a faction they don't like.
    const need = s.proposal === "prop_supreme_chair" ? 4 : -1;
    if (best.allied) return { vote: best.c, reason: "Shares victory with them." };
    if (best.m >= need) return { vote: best.c, reason: `Feels ${mood(ctx, f, best.cf).name} toward ${best.cf.def.name}.` };
    return { vote: "abstain", reason: s.proposal === "prop_supreme_chair" ? "Won't hand the planet to anyone it doesn't feel Warm toward." : "Likes neither candidate." };
  }
  const spite = caller !== f && mood(ctx, f, caller).score <= -3;
  const partners = ctx.state.relations.filter((r) => (r.a === f.id || r.b === f.id) && (r.state === "treaty" || r.state === "pact")).length;
  const conquer = f.def.aiWeights.conquer ?? 1;
  let vote = "abstain", reason = "Has no stake in it.";
  switch (s.proposal) {
    case "prop_free_trade": vote = partners ? "yes" : "no"; reason = partners ? `Has ${partners} trade partners.` : "Has no trade partners."; break;
    case "prop_repeal_trade": vote = partners ? "no" : "yes"; reason = partners ? `Has ${partners} trade partners.` : "Has no trade partners."; break;
    case "prop_share_core": vote = "yes"; reason = "Everyone gets Credits."; break;
    case "prop_solar_shade": vote = "yes"; reason = "Wants more land."; break;
    case "prop_thaw_poles": vote = "no"; reason = "Fears flooding."; break;
    case "prop_lift_ban": vote = conquer >= 3 ? "yes" : "no"; reason = conquer >= 3 ? "Wants fewer limits in war." : "Wants the ban kept."; break;
    case "prop_restore_ban": vote = conquer >= 3 ? "no" : "yes"; reason = conquer >= 3 ? "Wants fewer limits in war." : "Wants the ban back."; break;
  }
  if (spite && vote === "yes") return { vote: "no", reason: `Feels ${mood(ctx, f, caller).name} toward ${caller.def.name}, so opposes anything they call.` };
  return { vote, reason };
}

export interface Tally { counts: Record<string, number>; total: number; voters: { id: string; votes: number; vote: string; reason: string }[] }

/** Votes as they stand: AIs' choices plus any human votes cast so far (others abstain). */
export function tally(ctx: Ctx, s: Session): Tally {
  const counts: Record<string, number> = {};
  const voters: Tally["voters"] = [];
  for (const f of ctx.state.factions) {
    if (!f.alive) continue;
    const n = votesOf(ctx, f);
    const v = f.human ? { vote: s.votes[f.id] ?? "abstain", reason: s.votes[f.id] ? "Your vote." : "Has not voted (abstains)." } : aiVote(ctx, f, s);
    counts[v.vote] = (counts[v.vote] ?? 0) + n;
    voters.push({ id: f.id, votes: n, ...v });
  }
  return { counts, total: totalVotes(ctx), voters };
}

/** Resolves the pending session if it is due. AI-called sessions wait a turn so a human can vote. */
export function resolveSession(ctx: Ctx) {
  const a = ctx.state.assembly;
  const s = a.pending;
  if (!s) return;
  const caller = ctx.state.factions.find((x) => x.id === s.caller)!;
  if (!caller.human && s.calledTurn >= ctx.state.turn && ctx.state.factions.some((f) => f.human && f.alive)) return;
  const t = tally(ctx, s);
  for (const v of t.voters) if (!ctx.state.factions.find((f) => f.id === v.id)!.human) s.votes[v.id] = v.vote;
  a.pending = null;
  a.lastSession = ctx.state.turn;
  const name = (id: string) => ctx.state.factions.find((x) => x.id === id)?.def.name ?? id;
  let passed = false, winner: string | undefined, text: string;
  if (s.candidates) {
    const sorted = s.candidates.slice().sort((x, y) => (t.counts[y] ?? 0) - (t.counts[x] ?? 0) || (x === a.chair ? -1 : y === a.chair ? 1 : 0));
    winner = sorted[0]!;
    const got = t.counts[winner] ?? 0;
    if (s.proposal === "prop_supreme_chair") {
      passed = got * 2 > t.total;
      text = passed ? `${name(winner)} was elected Supreme Chair with ${got} of ${t.total} votes.` : `No Supreme Chair: ${name(winner)} won ${got} of ${t.total} votes and needed over half of all votes.`;
    } else {
      passed = got > 0;
      text = passed ? `${name(winner)} was elected Chair with ${got} votes.` : "No one was elected Chair.";
    }
    // Candidates remember who voted against them.
    for (const v of t.voters) for (const c of s.candidates) {
      const cf = ctx.state.factions.find((x) => x.id === c)!;
      if (!cf.human && v.vote !== c && v.vote !== "abstain" && v.id !== c) remember(ctx, cf, v.id, "Voted against us in the Assembly", -1, 30);
    }
  } else {
    passed = (t.counts.yes ?? 0) > (t.counts.no ?? 0);
    text = `${proposalName(ctx, s.proposal)} ${passed ? "passed" : "failed"}: ${t.counts.yes ?? 0} yes, ${t.counts.no ?? 0} no, ${t.counts.abstain ?? 0} abstaining.`;
    if (!caller.human) for (const v of t.voters) if (v.vote === "no" && v.id !== caller.id) remember(ctx, caller, v.id, "Voted against us in the Assembly", -0.5, 20);
  }
  a.history.push({ turn: ctx.state.turn, proposal: s.proposal, caller: s.caller, passed, winner, tally: t.counts, total: t.total, text });
  log(ctx, "assembly", text, s.caller);
  if (passed) applyProposal(ctx, s.proposal, winner);
}

function applyProposal(ctx: Ctx, proposal: string, winner?: string) {
  const a = ctx.state.assembly;
  const map = ctx.state.map;
  switch (proposal) {
    case "prop_elect_chair": a.chair = winner ?? null; break;
    case "prop_supreme_chair": {
      const w = ctx.state.factions.find((f) => f.id === winner)!;
      ctx.state.over = { winner: w.id, kind: "Mandate", allies: victoryAllies(ctx, w).filter((x) => x !== w.id) };
      break;
    }
    case "prop_share_core": {
      const std = ctx.data.rules.mapSizes.find((m) => m.id === "standard")!;
      const amount = Math.round(500 * (map.tiles.length / (std.width * std.height)));
      for (const f of ctx.state.factions) if (f.alive) f.credits += amount;
      break;
    }
    case "prop_free_trade": a.trade = 1; break;
    case "prop_repeal_trade": a.trade = -1; break;
    case "prop_lift_ban": a.banLifted = true; break;
    case "prop_restore_ban": a.banLifted = false; break;
    case "prop_solar_shade": {
      ctx.state.seaLevel -= 1;
      for (const t of map.tiles) if (t.elevation === -1 && neighbors(map, t.x, t.y).some((n) => !isSea(n))) { t.elevation = 0; t.improvements = []; }
      break;
    }
    case "prop_thaw_poles": {
      ctx.state.seaLevel += 1;
      for (const t of map.tiles) if (t.elevation === 0 && t.settlement === null && neighbors(map, t.x, t.y).some(isSea)) {
        t.elevation = -1; t.improvements = []; t.cover = "none"; t.workedBy = null;
        ctx.state.units = ctx.state.units.filter((u) => !(u.x === t.x && u.y === t.y && !isSeaUnit(ctx, u.design.frame)));
      }
      break;
    }
  }
}

const isSeaUnit = (ctx: Ctx, frame: string) => ctx.data.frames.find((f) => f.id === frame)?.domain !== "land";

/** AI decides whether to call a session. */
export function aiAssembly(ctx: Ctx, f: FactionState) {
  const a = ctx.state.assembly;
  if (a.founded === null || a.pending) return;
  const opts = proposalOptions(ctx, f).filter((o) => o.ok);
  if (!opts.length) return;
  const has = (id: string) => opts.some((o) => o.id === id);
  const total = totalVotes(ctx);
  // Supreme Chair: call only if a win looks likely.
  if (has("prop_supreme_chair")) {
    const s: Session = { proposal: "prop_supreme_chair", caller: f.id, calledTurn: ctx.state.turn, votes: {}, candidates: candidatesFor(ctx, f, "prop_supreme_chair") };
    const t = tally(ctx, s);
    if ((t.counts[f.id] ?? 0) * 2 > total) { callSession(ctx, f, "prop_supreme_chair"); return; }
  }
  if (has("prop_elect_chair") && a.chair !== f.id) {
    const s: Session = { proposal: "prop_elect_chair", caller: f.id, calledTurn: ctx.state.turn, votes: {}, candidates: candidatesFor(ctx, f, "prop_elect_chair") };
    const t = tally(ctx, s);
    const rival = s.candidates![1];
    if ((t.counts[f.id] ?? 0) > (rival ? t.counts[rival] ?? 0 : 0) && ctx.state.rng.chance(0.3)) { callSession(ctx, f, "prop_elect_chair"); return; }
  }
  const partners = ctx.state.relations.filter((r) => (r.a === f.id || r.b === f.id) && (r.state === "treaty" || r.state === "pact")).length;
  if (has("prop_free_trade") && partners >= 2 && ctx.state.rng.chance(0.2)) { callSession(ctx, f, "prop_free_trade"); return; }
  if (has("prop_share_core") && ctx.state.rng.chance(0.05)) { callSession(ctx, f, "prop_share_core"); return; }
  void relState;
}
