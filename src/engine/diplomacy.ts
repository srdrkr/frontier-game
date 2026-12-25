import { ratingEffects } from "./ratings";
import { techCost, grantTech } from "./research";
import { inReach } from "./campaign";
import { isMilitary } from "./settlement";
import { Ctx, Deal, FactionState, hasSpecial, log, MemoryEntry, Relation, RelState, Settlement, specialParam, Terms, dist, finalBid, rivalEdge } from "./state";
import { attackValue, defenseValue } from "./units";

// ---------------------------------------------------------------------------
// Relations
// ---------------------------------------------------------------------------

export function relation(ctx: Ctx, a: string, b: string): Relation | undefined {
  return ctx.state.relations.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
}

/** "none" when the two have not met. */
export function relState(ctx: Ctx, a: string, b: string): RelState | "none" {
  return relation(ctx, a, b)?.state ?? "none";
}

export const REL_NAMES: Record<RelState | "none", string> = {
  none: "Not met", contact: "Contact", truce: "Truce", treaty: "Treaty", pact: "Pact", war: "Vendetta", submission: "Submission",
};

/** Sets the state of a pair and keeps the legacy atWar lists in sync. */
export function setRelation(ctx: Ctx, a: string, b: string, state: RelState, senior?: string) {
  let r = relation(ctx, a, b);
  if (!r) {
    r = { a, b, state, since: ctx.state.turn };
    ctx.state.relations.push(r);
  }
  r.state = state;
  r.since = ctx.state.turn;
  r.senior = state === "submission" ? senior : undefined;
  r.truceUntil = state === "truce" ? ctx.state.turn + ctx.data.rules.diplomacy.truceTurns : undefined;
  r.endsOn = undefined;
  r.noticeBy = undefined;
  const fa = ctx.state.factions.find((f) => f.id === a), fb = ctx.state.factions.find((f) => f.id === b);
  if (!fa || !fb) return;
  fa.atWar = fa.atWar.filter((x) => x !== b);
  fb.atWar = fb.atWar.filter((x) => x !== a);
  if (state === "war") { fa.atWar.push(b); fb.atWar.push(a); }
}

export function makeContact(ctx: Ctx, a: FactionState, b: FactionState) {
  if (!a.contacts.includes(b.id)) a.contacts.push(b.id);
  if (!b.contacts.includes(a.id)) b.contacts.push(a.id);
  if (!relation(ctx, a.id, b.id)) setRelation(ctx, a.id, b.id, a.atWar.includes(b.id) ? "war" : "contact");
}

const isPartner = (s: RelState | "none") => s === "treaty" || s === "pact" || s === "submission";

/** Factions that share this faction's victory: itself and its Pact partners. */
export function victoryAllies(ctx: Ctx, f: FactionState): string[] {
  if (!ctx.data.rules.victory.sharedVictoryDefault) return [f.id];
  return [f.id, ...ctx.state.factions.filter((o) => o.alive && o.id !== f.id && relState(ctx, f.id, o.id) === "pact").map((o) => o.id)];
}

/** The senior partner if this faction is in Submission. */
export function seniorOf(ctx: Ctx, f: FactionState): string | null {
  const r = ctx.state.relations.find((x) => x.state === "submission" && (x.a === f.id || x.b === f.id) && x.senior !== f.id);
  return r?.senior ?? null;
}

// ---------------------------------------------------------------------------
// Memory, Mood, Standing, Strength
// ---------------------------------------------------------------------------

export function remember(ctx: Ctx, holder: FactionState, about: string, text: string, delta: number, turns = 40) {
  if (holder.id === about) return;
  holder.memory.push({ turn: ctx.state.turn, about, text, delta, until: ctx.state.turn + turns });
  if (holder.memory.length > 80) holder.memory.splice(0, holder.memory.length - 80);
}

export interface Reason { text: string; value: number }
export interface Mood { score: number; step: number; name: string; reasons: Reason[] }

const MOOD_CUTS = [4, 2.5, 1, -1, -2, -3, -4.5, -6];

export function moodStep(score: number): number {
  const i = MOOD_CUTS.findIndex((c) => score >= c);
  return i < 0 ? 8 : i;
}

/** How `f` feels about `other`, with the reasons that add up to it. */
export function mood(ctx: Ctx, f: FactionState, other: FactionState): Mood {
  const reasons: Reason[] = [];
  const add = (text: string, value: number) => { if (value) reasons.push({ text, value }); };
  const choiceName = (id: string) => ctx.data.charter.find((c) => c.id === id)?.name ?? id;
  const charter = Object.values(other.charter);
  if (charter.includes(f.def.favored)) add(`Runs ${choiceName(f.def.favored)}, which they favor`, 1);
  if (charter.includes(f.def.hated)) add(`Runs ${choiceName(f.def.hated)}, which they hate`, -2);
  const st = relState(ctx, f.id, other.id);
  if (st === "war") add("At war with them", -3);
  if (st === "treaty") add("Treaty partners", 1);
  if (st === "pact") add("Pact partners", 2);
  const shared = f.atWar.filter((e) => other.atWar.includes(e)).length;
  if (shared) add("Fighting a shared enemy", Math.min(2, shared));
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  const near = ctx.state.settlements.filter((s) => s.owner === other.id && mine.some((m) => dist(ctx.state.map, m.x, m.y, s.x, s.y) <= 5)).length;
  if (near && !isPartner(st)) add(`${near} of their settlements press on our borders`, -Math.min(2, near * 0.5));
  const standing = (3 - other.standing) * 0.5;
  if (standing) add(`Standing: ${STANDING[other.standing]}`, standing);
  if ((f.def.aiWeights.conquer ?? 1) >= 4) add("Aggressive by nature", -1);
  const bid = finalBid(ctx);
  if (bid?.faction === other.id && !victoryAllies(ctx, other).includes(f.id)) add(bid.what === "Dominion" ? "Holds most of the first Seats" : `Building the ${bid.what}`, -3);
  // Nobody likes a runaway leader.
  const lead = other.techs.length - Math.max(...ctx.state.factions.filter((x) => x !== other && x.alive).map((x) => x.techs.length));
  if (lead >= 5 && ctx.state.turn > 60 && !isPartner(st)) add("Too far ahead of everyone", -Math.min(2.5, lead * 0.25));
  const t = ctx.state.turn;
  const byText = new Map<string, number>();
  for (const m of f.memory) if (m.about === other.id && m.until > t) {
    const fade = Math.max(0.25, (m.until - t) / Math.max(1, m.until - m.turn));
    byText.set(m.text, (byText.get(m.text) ?? 0) + m.delta * fade);
  }
  for (const [text, v] of byText) add(text, Math.round(v * 10) / 10);
  const score = Math.round(reasons.reduce((a, r) => a + r.value, 0) * 10) / 10;
  const step = moodStep(score);
  return { score, step, name: ctx.data.rules.diplomacy.moodSteps[step]!, reasons };
}

export const STANDING = ["Exemplary", "Trusted", "Reliable", "Fair", "Unreliable", "Untrustworthy", "Treacherous", "Pariah"];

/** Military power plus a share of economy. */
export function power(ctx: Ctx, f: FactionState): number {
  let mil = 0;
  for (const u of ctx.state.units) {
    if (u.owner !== f.id || !isMilitary(ctx, u.design)) continue;
    const a = attackValue(ctx, u.design), d = defenseValue(ctx, u.design);
    mil += (Math.max(typeof a === "number" ? a : 4, typeof d === "number" ? d : 4) + 1) * (u.health / u.maxHealth);
  }
  const pop = ctx.state.settlements.filter((s) => s.owner === f.id).reduce((a, s) => a + s.size, 0);
  return mil + pop * 0.6 + f.techs.length * 0.3;
}

/** How strong `other` looks to `f`: 0 Overwhelming .. 6 Negligible. */
export function strengthStep(ctx: Ctx, f: FactionState, other: FactionState): { step: number; name: string; ratio: number } {
  const ratio = power(ctx, other) / Math.max(1, power(ctx, f));
  const cuts = [2.5, 1.6, 1.15, 0.85, 0.6, 0.35];
  let step = cuts.findIndex((c) => ratio >= c);
  if (step < 0) step = 6;
  return { step, name: ctx.data.rules.diplomacy.strengthSteps[step]!, ratio };
}

// ---------------------------------------------------------------------------
// Treachery
// ---------------------------------------------------------------------------

function treachery(ctx: Ctx, f: FactionState, victim: FactionState, what: string) {
  const drop = ctx.data.rules.diplomacy.treacheryStandingDrop * (hasSpecial(victim, "constitution") ? 2 : 1);
  f.standing = Math.min(7, f.standing + drop);
  remember(ctx, victim, f.id, `Betrayed us (${what})`, -5, 100);
  for (const o of ctx.state.factions) if (o.alive && o !== victim && o !== f) remember(ctx, o, f.id, "Broke their word to others", -1, 50);
  log(ctx, "treachery", `${f.def.name} broke its word to ${victim.def.name} (${what}). Standing is now ${STANDING[f.standing]}.`, f.id);
}

/** Ends a treaty or pact after one turn, without treachery. */
export function giveNotice(ctx: Ctx, f: FactionState, otherId: string): boolean {
  const r = relation(ctx, f.id, otherId);
  if (!r || (r.state !== "treaty" && r.state !== "pact") || r.endsOn) return false;
  r.endsOn = ctx.state.turn + 1;
  r.noticeBy = f.id;
  const o = ctx.state.factions.find((x) => x.id === otherId)!;
  remember(ctx, o, f.id, "Ended our agreement", -1, 30);
  log(ctx, "notice", `${f.def.name} gave notice to end its ${REL_NAMES[r.state]} with ${o.def.name}`, f.id);
  return true;
}

export interface WarCheck { ok: boolean; treachery: boolean; reason: string }

export function canDeclareWar(ctx: Ctx, f: FactionState, otherId: string): WarCheck {
  const st = relState(ctx, f.id, otherId);
  if (st === "none") return { ok: false, treachery: false, reason: "You have not met them." };
  if (st === "war") return { ok: false, treachery: false, reason: "Already at war." };
  const r = relation(ctx, f.id, otherId)!;
  if (st === "submission" && r.senior === otherId) return { ok: false, treachery: false, reason: "You are in Submission to them." };
  if (st === "contact") return { ok: true, treachery: false, reason: "" };
  return { ok: true, treachery: true, reason: `Breaks your ${REL_NAMES[st]}: Standing drops ${ctx.data.rules.diplomacy.treacheryStandingDrop} steps with everyone.` };
}

export function declareWar(ctx: Ctx, f: FactionState, otherId: string): boolean {
  const chk = canDeclareWar(ctx, f, otherId);
  if (!chk.ok) return false;
  const o = ctx.state.factions.find((x) => x.id === otherId)!;
  if (chk.treachery) treachery(ctx, f, o, `broke a ${REL_NAMES[relState(ctx, f.id, otherId) as RelState]}`);
  setRelation(ctx, f.id, otherId, "war");
  remember(ctx, o, f.id, "Declared war on us", -4, 60);
  log(ctx, "war", `${f.def.name} declared war on ${o.def.name}`, f.id);
  // Pact partners of the victim join in.
  for (const p of ctx.state.factions) {
    if (!p.alive || p.id === f.id || p.id === o.id || relState(ctx, p.id, o.id) !== "pact") continue;
    const ps = relState(ctx, p.id, f.id);
    if (ps === "contact" || ps === "truce") {
      setRelation(ctx, p.id, f.id, "war");
      log(ctx, "war", `${p.def.name} joined the war against ${f.def.name} to defend its Pact partner`, p.id);
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Trade income
// ---------------------------------------------------------------------------

function rankOf(ctx: Ctx, owner: string, s: Settlement | null): Settlement[] {
  const list = ctx.state.settlements.filter((x) => x.owner === owner).sort((a, b) => (b.last.power - (b.last.trade ?? 0)) - (a.last.power - (a.last.trade ?? 0)) || a.id - b.id);
  return s && !list.includes(s) ? [...list, s] : list;
}

export interface TradeLink { partner: string; amount: number }

/** Trade income for one settlement, one entry per Treaty or Pact partner (spec section 6). */
export function tradeLinks(ctx: Ctx, f: FactionState, s: Settlement): TradeLink[] {
  const t = ctx.state.turn;
  if ((f.sanctionedUntil ?? 0) > t) return [];
  const P = ctx.data.rules.power;
  const out: TradeLink[] = [];
  const mine = rankOf(ctx, f.id, s);
  const idx = mine.indexOf(s);
  const steps = ratingEffects(ctx.data, f, "revenue").filter((e) => e.kind === "tradeSteps").reduce((a, e) => a + ((e as { amount?: number }).amount ?? 0), 0);
  for (const r of ctx.state.relations) {
    if (r.a !== f.id && r.b !== f.id) continue;
    if (!isPartner(r.state)) continue;
    const pid = r.a === f.id ? r.b : r.a;
    const p = ctx.state.factions.find((x) => x.id === pid);
    if (!p?.alive || (p.sanctionedUntil ?? 0) > t) continue;
    const theirs = rankOf(ctx, pid, null)[idx];
    if (!theirs) continue;
    const base = (s.last.power - (s.last.trade ?? 0)) + (theirs.last.power - (theirs.last.trade ?? 0));
    let amount = Math.min(P.tradeMaxPerPair + steps, Math.floor(Math.max(0, base) / P.tradeDivisor));
    if (r.state === "pact") amount *= 2;
    if (hasSpecial(f, "enterprise")) amount *= specialParam(f, "enterprise", "tradeMult", 2);
    const a = ctx.state.assembly;
    if (a.trade === 1) amount *= 2;
    else if (a.trade === -1) amount = Math.floor(amount / 2);
    if (amount > 0) out.push({ partner: pid, amount });
  }
  return out;
}

export const tradeIncome = (ctx: Ctx, f: FactionState, s: Settlement) => tradeLinks(ctx, f, s).reduce((a, l) => a + l.amount, 0);

// ---------------------------------------------------------------------------
// Deals
// ---------------------------------------------------------------------------

export function techValue(ctx: Ctx, f: FactionState, tech: string): number {
  return Math.round(techCost(ctx, f, tech) * 0.6);
}

function termsValue(ctx: Ctx, receiver: FactionState, t: Terms | undefined): number {
  if (!t) return 0;
  return (t.credits ?? 0) + (t.tech ? techValue(ctx, receiver, t.tech) : 0);
}

export function termsText(ctx: Ctx, t: Terms | undefined): string {
  if (!t) return "nothing";
  const parts: string[] = [];
  if (t.tech) parts.push(ctx.data.techById.get(t.tech)?.name ?? t.tech);
  if (t.credits) parts.push(`${t.credits} Credits`);
  return parts.join(" and ") || "nothing";
}

function canPay(ctx: Ctx, payer: FactionState, receiver: FactionState, t: Terms | undefined): string | null {
  if (!t) return null;
  if (t.credits && t.credits > payer.credits) return `${payer.def.name} has only ${payer.credits} Credits.`;
  if (t.credits && t.credits < 0) return "Bad amount.";
  if (t.tech) {
    if (!payer.techs.includes(t.tech)) return `${payer.def.name} does not know that tech.`;
    if (receiver.techs.includes(t.tech)) return `${receiver.def.name} already knows that tech.`;
    const tech = ctx.data.techById.get(t.tech);
    if (!tech || !tech.prereqs.every((p) => receiver.techs.includes(p))) return `${receiver.def.name} lacks the prerequisites.`;
  }
  return null;
}

function transfer(ctx: Ctx, payer: FactionState, receiver: FactionState, t: Terms | undefined) {
  if (!t) return;
  if (t.credits) { payer.credits -= t.credits; receiver.credits += t.credits; }
  if (t.tech) grantTech(ctx, receiver, t.tech, `trade with ${payer.def.name}`);
}

export const DEAL_NAMES: Record<Deal["kind"], string> = {
  truce: "Truce", treaty: "Treaty", pact: "Pact", trade: "Trade", demand: "Demand", jointWar: "Joint war", submit: "Demand submission", acceptSubmission: "Offer submission",
};

export function dealText(ctx: Ctx, from: FactionState, to: FactionState, deal: Deal): string {
  const name = (id: string) => ctx.state.factions.find((f) => f.id === id)?.def.name ?? id;
  switch (deal.kind) {
    case "truce": return `${from.def.name} proposes a truce: no attacks for ${ctx.data.rules.diplomacy.truceTurns} turns.`;
    case "treaty": return `${from.def.name} proposes a Treaty: open borders, trade income, no attacks.`;
    case "pact": return `${from.def.name} proposes a Pact: shared vision, shared tiles, double trade, shared victory.`;
    case "trade": return deal.give.credits || deal.give.tech
      ? `${from.def.name} offers ${termsText(ctx, deal.give)} for ${termsText(ctx, deal.get)}.`
      : `${from.def.name} gives you ${termsText(ctx, deal.get)} as a gift.`;
    case "demand": return `${from.def.name} demands ${termsText(ctx, deal.get)}. Refusing may mean war.`;
    case "jointWar": return `${from.def.name} asks you to declare war on ${name(deal.target)}${deal.get?.credits ? ` and offers ${deal.get.credits} Credits` : ""}.`;
    case "submit": return `${from.def.name} demands your Submission: you could not attack them and would pay tribute.`;
    case "acceptSubmission": return `${from.def.name} offers to submit to you: they pay tribute and cannot attack you.`;
  }
}

export interface Verdict { accept: boolean; reason: string }

/**
 * Would `ai` accept `deal` from `from`? Deterministic, so the UI can show the answer before you ask.
 * For a trade, `give` is what `from` hands over and `get` is what `from` asks for.
 */
export function evaluateDeal(ctx: Ctx, ai: FactionState, from: FactionState, deal: Deal): Verdict {
  const st = relState(ctx, ai.id, from.id);
  if (st === "none") return { accept: false, reason: "You have not met them." };
  const m = mood(ctx, ai, from);
  const str = strengthStep(ctx, ai, from); // how strong `from` looks to `ai`
  const conquer = ai.def.aiWeights.conquer ?? 1;
  const moodTxt = `They feel ${m.name} toward you`;
  const senior = seniorOf(ctx, ai);
  if (senior && senior !== from.id && (deal.kind === "treaty" || deal.kind === "pact" || deal.kind === "jointWar"))
    return { accept: false, reason: "They follow their senior partner's lead." };
  switch (deal.kind) {
    case "truce": {
      if (st !== "war") return { accept: false, reason: "You are not at war." };
      const r = relation(ctx, ai.id, from.id)!;
      const weary = (ctx.state.turn - r.since) / 10;
      const chairs = hasSpecial(from, "twoChairs") || hasSpecial(ai, "twoChairs") ? 2 : 0;
      const v = m.score + 3 + weary + chairs + (str.ratio > 1.3 ? 2 : str.ratio < 0.6 ? -2 : 0) - conquer * 0.6;
      return v >= 1 ? { accept: true, reason: `${moodTxt}, and the war has run ${ctx.state.turn - r.since} turns.` }
        : { accept: false, reason: str.ratio < 0.6 ? "They think they are winning." : `${moodTxt}. They want to keep fighting.` };
    }
    case "treaty": {
      if (st !== "contact" && st !== "truce") return { accept: false, reason: `Not possible from ${REL_NAMES[st]}.` };
      if (from.standing >= 6) return { accept: false, reason: `Your Standing is ${STANDING[from.standing]}.` };
      return m.score >= 1 ? { accept: true, reason: `${moodTxt}.` } : { accept: false, reason: `${moodTxt}. They need at least Cordial.` };
    }
    case "pact": {
      if (st !== "treaty") return { accept: false, reason: "A Pact needs a Treaty first." };
      const r = relation(ctx, ai.id, from.id)!;
      if (ctx.state.turn - r.since < 20) return { accept: false, reason: `The Treaty is only ${ctx.state.turn - r.since} turns old. They want 20.` };
      if (from.standing >= 4) return { accept: false, reason: `Your Standing is ${STANDING[from.standing]}.` };
      return m.score >= 4 ? { accept: true, reason: `${moodTxt}.` } : { accept: false, reason: `${moodTxt}. A Pact needs Warm.` };
    }
    case "trade": {
      const bad = canPay(ctx, from, ai, deal.give) ?? canPay(ctx, ai, from, deal.get);
      if (bad) return { accept: false, reason: bad };
      if (st === "war" && !hasSpecial(from, "twoChairs") && !hasSpecial(ai, "twoChairs")) return { accept: false, reason: "They will not trade during a war." };
      const gets = termsValue(ctx, ai, deal.give), gives = termsValue(ctx, from, deal.get);
      if (gives === 0) return { accept: true, reason: "A gift. They will remember it." };
      if (m.score <= -3) return { accept: false, reason: `${moodTxt}. They will not deal with you.` };
      const need = m.score >= 2.5 ? 0.8 : m.score >= 0 ? 1.1 : 1.5;
      return gets >= gives * need
        ? { accept: true, reason: `They value what they get at ${gets} and what they give at ${gives}.` }
        : { accept: false, reason: `They value what they get at ${gets} but want ${Math.ceil(gives * need)} for what they give.` };
    }
    case "demand": {
      const bad = canPay(ctx, ai, from, deal.get);
      if (bad) return { accept: false, reason: bad };
      if (st === "war") return { accept: false, reason: "They are already at war with you." };
      const v = termsValue(ctx, from, deal.get);
      if (v > Math.max(60, ai.credits * 0.5 + 40)) return { accept: false, reason: "That is more than they will give up." };
      if (str.ratio >= 1.6 && m.score > -4.5 && conquer <= 3) return { accept: true, reason: `You look ${str.name} to them. They would rather pay.` };
      return { accept: false, reason: str.ratio >= 1.6 ? `${moodTxt}. They would rather fight.` : `You look ${str.name} to them, not strong enough to scare them.` };
    }
    case "jointWar": {
      const target = ctx.state.factions.find((x) => x.id === deal.target);
      if (!target?.alive || target === ai) return { accept: false, reason: "No such target." };
      const ts = relState(ctx, ai.id, target.id);
      if (ts === "war") return { accept: false, reason: "They are already at war with them." };
      if (ts === "none") return { accept: false, reason: `They have not met ${target.def.name}.` };
      if (ts !== "contact" && ts !== "truce") return { accept: false, reason: `They have a ${REL_NAMES[ts]} with ${target.def.name}.` };
      const bad = canPay(ctx, from, ai, deal.get);
      if (bad) return { accept: false, reason: bad };
      const tm = mood(ctx, ai, target);
      const bribe = (deal.get?.credits ?? 0) / 75;
      const v = m.score - tm.score + bribe + (conquer - 2) * 0.5;
      return v >= 3 && m.score >= 0 ? { accept: true, reason: `They feel ${tm.name} toward ${target.def.name} and ${m.name} toward you.` }
        : { accept: false, reason: `They feel ${tm.name} toward ${target.def.name} and ${m.name} toward you. Not enough to go to war.` };
    }
    case "submit": {
      if (st !== "war") return { accept: false, reason: "Submission is only on the table in a war." };
      const lost = ctx.state.log.filter((l) => l.kind === "capture" && l.faction === from.id && l.text.endsWith(`from ${ai.def.name}`)).length;
      return str.ratio >= 2.5 && (lost > 0 || ctx.state.settlements.filter((s) => s.owner === ai.id).length <= 2)
        ? { accept: true, reason: `You look ${str.name} and they have lost ${lost} settlements to you.` }
        : { accept: false, reason: `You look ${str.name} to them (needs Overwhelming) after ${lost} captured settlements.` };
    }
    case "acceptSubmission": {
      if (st !== "war") return { accept: false, reason: "They are not at war with you." };
      return { accept: true, reason: "They will take your tribute." };
    }
  }
}

/** Puts an agreed deal into effect. `from` proposed it to `to`. */
export function applyDeal(ctx: Ctx, from: FactionState, to: FactionState, deal: Deal) {
  const name = `${from.def.name} and ${to.def.name}`;
  switch (deal.kind) {
    case "truce": setRelation(ctx, from.id, to.id, "truce"); log(ctx, "peace", `${name} signed a truce`, from.id); break;
    case "treaty": setRelation(ctx, from.id, to.id, "treaty"); log(ctx, "treaty", `${name} signed a Treaty`, from.id); break;
    case "pact": setRelation(ctx, from.id, to.id, "pact"); log(ctx, "pact", `${name} formed a Pact`, from.id); break;
    case "trade": {
      transfer(ctx, from, to, deal.give);
      transfer(ctx, to, from, deal.get);
      const gift = termsValue(ctx, to, deal.give);
      if (!deal.get.credits && !deal.get.tech) remember(ctx, to, from.id, "Gave us gifts", Math.min(3, Math.max(0.5, gift / 60)), 40);
      else remember(ctx, to, from.id, "Traded fairly with us", 0.5, 30);
      log(ctx, "trade", deal.get.credits || deal.get.tech ? `${from.def.name} traded ${termsText(ctx, deal.give)} to ${to.def.name} for ${termsText(ctx, deal.get)}` : `${from.def.name} gave ${termsText(ctx, deal.give)} to ${to.def.name}`, from.id);
      break;
    }
    case "demand":
      transfer(ctx, to, from, deal.get);
      remember(ctx, to, from.id, "Extorted us", -2, 50);
      log(ctx, "demand", `${to.def.name} gave in to ${from.def.name}'s demand for ${termsText(ctx, deal.get)}`, from.id);
      break;
    case "jointWar":
      transfer(ctx, from, to, deal.get);
      declareWar(ctx, to, deal.target);
      remember(ctx, from, to.id, "Joined our war", 1.5, 50);
      break;
    case "submit":
      setRelation(ctx, from.id, to.id, "submission", from.id);
      log(ctx, "submission", `${to.def.name} submitted to ${from.def.name}`, from.id);
      break;
    case "acceptSubmission":
      setRelation(ctx, from.id, to.id, "submission", to.id);
      log(ctx, "submission", `${from.def.name} submitted to ${to.def.name}`, to.id);
      break;
  }
}

/** Reaction when a deal is turned down. */
function onRefused(ctx: Ctx, from: FactionState, to: FactionState, deal: Deal) {
  if (deal.kind === "demand") {
    remember(ctx, to, from.id, "Threatened us", -1.5, 40);
    remember(ctx, from, to.id, "Refused our demand", -1.5, 40);
    // An AI that made a demand may follow through.
    if (!from.human && relState(ctx, from.id, to.id) === "contact" && ctx.state.rng.chance(0.15 + 0.08 * (from.def.aiWeights.conquer ?? 1)))
      declareWar(ctx, from, to.id);
  } else if (deal.kind === "submit") {
    remember(ctx, to, from.id, "Demanded our submission", -1, 30);
  }
}

export interface ProposalResult { accepted: boolean; pending: boolean; reason: string }

/** A faction proposes a deal. AIs answer now; a human target gets an offer to answer on their turn. */
export function propose(ctx: Ctx, from: FactionState, to: FactionState, deal: Deal): ProposalResult {
  const r = relation(ctx, from.id, to.id);
  if (r) r.askedOn = ctx.state.turn;
  if (to.human) {
    if (ctx.state.offers.some((o) => o.from === from.id && o.to === to.id)) return { accepted: false, pending: true, reason: "Already waiting on an answer." };
    ctx.state.offers.push({ id: ctx.state.nextId++, from: from.id, to: to.id, deal, turn: ctx.state.turn, text: dealText(ctx, from, to, deal) });
    return { accepted: false, pending: true, reason: "Waiting for their answer." };
  }
  const v = evaluateDeal(ctx, to, from, deal);
  if (v.accept) applyDeal(ctx, from, to, deal);
  else onRefused(ctx, from, to, deal);
  return { accepted: v.accept, pending: false, reason: v.reason };
}

/** A human answers an offer. */
export function answerOffer(ctx: Ctx, human: FactionState, offerId: number, accept: boolean): string {
  const o = ctx.state.offers.find((x) => x.id === offerId && x.to === human.id);
  if (!o) return "That offer has expired.";
  ctx.state.offers = ctx.state.offers.filter((x) => x !== o);
  const from = ctx.state.factions.find((f) => f.id === o.from)!;
  if (!from.alive) return "They are gone.";
  if (accept) {
    // Re-check that the deal can still be paid for.
    if (o.deal.kind === "trade") {
      const bad = canPay(ctx, from, human, o.deal.give) ?? canPay(ctx, human, from, o.deal.get);
      if (bad) return bad;
    }
    if (o.deal.kind === "demand") {
      const bad = canPay(ctx, human, from, o.deal.get);
      if (bad) return bad;
    }
    applyDeal(ctx, from, human, o.deal);
    return "Agreed.";
  }
  onRefused(ctx, from, human, o.deal);
  return "Refused.";
}

// ---------------------------------------------------------------------------
// Per-turn upkeep
// ---------------------------------------------------------------------------

export function diplomacyUpkeep(ctx: Ctx) {
  const t = ctx.state.turn;
  for (const r of ctx.state.relations) {
    if (r.state === "truce" && r.truceUntil !== undefined && t >= r.truceUntil) {
      setRelation(ctx, r.a, r.b, "contact");
      const a = ctx.state.factions.find((f) => f.id === r.a)!, b = ctx.state.factions.find((f) => f.id === r.b)!;
      log(ctx, "truce", `The truce between ${a.def.name} and ${b.def.name} ended`, a.id);
    }
    if (r.endsOn !== undefined && t >= r.endsOn) {
      const a = ctx.state.factions.find((f) => f.id === r.a)!, b = ctx.state.factions.find((f) => f.id === r.b)!;
      setRelation(ctx, r.a, r.b, "contact");
      log(ctx, "notice", `The agreement between ${a.def.name} and ${b.def.name} has ended`, a.id);
    }
  }
  // Tribute: juniors pay a quarter of last turn's income.
  for (const r of ctx.state.relations) {
    if (r.state !== "submission" || !r.senior) continue;
    const junior = ctx.state.factions.find((f) => f.id === (r.a === r.senior ? r.b : r.a))!;
    const senior = ctx.state.factions.find((f) => f.id === r.senior)!;
    const pay = Math.max(0, Math.min(junior.credits, Math.round((junior.lastIncome ?? 0) * 0.25)));
    junior.credits -= pay; senior.credits += pay;
  }
  // Partnership: Labs from trade partners.
  for (const f of ctx.state.factions) {
    f.memory = f.memory.filter((m: MemoryEntry) => m.until > t);
    // Standing slowly recovers.
    if (f.standing > 2 && t % 30 === 0) f.standing--;
  }
  // Unanswered offers lapse after a turn.
  for (const o of [...ctx.state.offers]) if (t - o.turn >= 2) {
    ctx.state.offers = ctx.state.offers.filter((x) => x !== o);
    const from = ctx.state.factions.find((f) => f.id === o.from), to = ctx.state.factions.find((f) => f.id === o.to);
    if (from && to) onRefused(ctx, from, to, o.deal);
  }
}

// ---------------------------------------------------------------------------
// AI diplomacy
// ---------------------------------------------------------------------------

const askedRecently = (ctx: Ctx, a: string, b: string, turns: number) => {
  const r = relation(ctx, a, b);
  return !!r?.askedOn && ctx.state.turn - r.askedOn < turns;
};

export function aiDiplomacy(ctx: Ctx, f: FactionState) {
  const { rng } = ctx.state;
  f.ambition ??= Math.round(rng.next() * 20) / 10;
  const conquer = (f.def.aiWeights.conquer ?? 1) + f.ambition;
  const others = ctx.state.factions.filter((o) => o.alive && o !== f && f.contacts.includes(o.id));
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  const senior = seniorOf(ctx, f);
  for (const o of others) {
    const st = relState(ctx, f.id, o.id);
    const m = mood(ctx, f, o);
    const str = strengthStep(ctx, f, o);
    const ask = (deal: Deal, gap = 8) => {
      if (askedRecently(ctx, f.id, o.id, gap)) return false;
      return propose(ctx, f, o, deal).accepted;
    };
    if (st === "war") {
      // Losing badly: offer submission. Weary: offer a truce.
      const lost = ctx.state.log.filter((l) => l.kind === "capture" && l.faction === o.id && l.text.endsWith(`from ${f.def.name}`)).length;
      if (str.ratio >= 2.5 && lost > 0 && mine.length <= 3 && rng.chance(0.3)) { if (ask({ kind: "acceptSubmission" })) continue; }
      if (rng.chance(0.08 + 0.03 * (5 - conquer) + (str.ratio > 1.3 ? 0.1 : 0))) ask({ kind: "truce" }, 6);
      // Strong side demands submission from a broken enemy.
      if (str.ratio <= 0.4 && rng.chance(0.2)) ask({ kind: "submit" }, 10);
      continue;
    }
    if (st === "submission") {
      // A junior that has recovered breaks free.
      const r = relation(ctx, f.id, o.id)!;
      if (r.senior === o.id && str.ratio < 1.1 && rng.chance(0.05)) {
        setRelation(ctx, f.id, o.id, "contact");
        remember(ctx, o, f.id, "Threw off our protection", -3, 60);
        log(ctx, "submission", `${f.def.name} broke free of ${o.def.name}`, f.id);
      }
      continue;
    }
    if (senior && senior !== o.id && senior !== f.id) {
      // Juniors follow the senior into wars.
      const ss = relState(ctx, senior, o.id);
      if (ss === "war" && (st === "contact" || st === "truce")) declareWar(ctx, f, o.id);
      continue;
    }
    if ((st === "contact" || st === "truce") && m.score >= 1 && rng.chance(0.25)) { if (ask({ kind: "treaty" }, 12)) continue; }
    if (st === "treaty" && m.score >= 4 && rng.chance(0.15)) { if (ask({ kind: "pact" }, 15)) continue; }
    // Trade techs with friends.
    if ((st === "treaty" || st === "pact") && rng.chance(0.12)) {
      const theirs = o.techs.filter((t) => !f.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => f.techs.includes(p)));
      const ours = f.techs.filter((t) => !o.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => o.techs.includes(p)));
      if (theirs.length && ours.length) {
        const want = theirs.sort((a, b) => techValue(ctx, f, b) - techValue(ctx, f, a))[0]!;
        const give = ours.sort((a, b) => techValue(ctx, o, b) - techValue(ctx, o, a))[0]!;
        if (ask({ kind: "trade", give: { tech: give }, get: { tech: want } }, 6)) continue;
      }
    }
    // Threats against the weak.
    if (st === "contact" && str.ratio <= 0.6 && conquer >= 2 && o.credits > 80 && rng.chance(0.02 * conquer)) {
      if (ask({ kind: "demand", get: { credits: Math.round(Math.min(o.credits * 0.3, 150) / 10) * 10 } }, 20)) continue;
    }
    // Someone is about to win: go to war with them.
    const bid = finalBid(ctx);
    if (bid && bid.faction === o.id && !victoryAllies(ctx, o).includes(f.id) && (st === "contact" || st === "truce" || (st === "treaty" && rng.chance(0.3)))) {
      if (st === "treaty") giveNotice(ctx, f, o.id);
      else if (str.ratio < 2.5 && rng.chance(0.5)) declareWar(ctx, f, o.id);
      continue;
    }
    // War: hostile, close, and stronger.
    if (ctx.state.turn < 35 || f.atWar.length) continue;
    if (!inReach(ctx, f, o.id) || str.ratio > 0.9) continue;
    const odds = 0.012 * Math.max(0, conquer - 1) * (m.score <= -3 ? 2.5 : m.score <= -1 ? 1.2 : m.score < 1 ? 0.6 : 0.15)
      // One war at a time is a story. Three at once is just a loss.
      * (o.human ? (rivalEdge(ctx)?.aiWar ?? 1) * (o.atWar.length ? 0.25 : 1) : 1);
    if (rng.chance(odds)) {
      if (st === "treaty" || st === "pact") giveNotice(ctx, f, o.id);
      else declareWar(ctx, f, o.id);
      return;
    }
  }
  // Ask a friend to join a war.
  if (f.atWar.length && rng.chance(0.1)) {
    const target = f.atWar[0]!;
    const friend = others.find((o) => relState(ctx, f.id, o.id) !== "war" && relState(ctx, o.id, target) === "contact" && mood(ctx, f, o).score >= 1 && !askedRecently(ctx, f.id, o.id, 10));
    if (friend) propose(ctx, f, friend, { kind: "jointWar", target, get: f.credits > 200 ? { credits: 50 } : undefined });
  }
}
