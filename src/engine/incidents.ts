import type { Incident, IncidentGain, IncidentOutcome } from "../../spec/schema";
import { updateDesigns } from "./ai";
import { spawnRemnant } from "./remnant";
import { addLabs, techCost } from "./research";
import { facts, sparkLeads } from "./sparks";
import { Ctx, dist, FactionState, isSea, log, neighbors, Settlement } from "./state";
import { createUnit, makeDesign, unitMoves } from "./units";

/** Incidents: small stories that land every dozen turns or so and ask for a decision. */

const town = (ctx: Ctx, f: FactionState): Settlement | undefined => ctx.state.settlements.find((s) => s.id === f.incident?.at && s.owner === f.id) ?? ctx.state.settlements.find((s) => s.owner === f.id);
export const incidentOf = (ctx: Ctx, f: FactionState): { incident: Incident; town: Settlement } | null => {
  const i = f.incident && ctx.data.incidents.find((x) => x.id === f.incident!.id), t = town(ctx, f);
  return i && t ? { incident: i, town: t } : null;
};

/** Credits and Materials keep up with the size of the faction. */
const scaled = (f: FactionState, n: number) => Math.round((n * (1 + f.techs.length / 12)) / 5) * 5;
/** What one gain comes to right now. */
export const gainAmount = (f: FactionState, g: IncidentGain): number => (g.k === "credits" || g.k === "materials" ? scaled(f, g.n) : "n" in g ? g.n : 0);

/** Now and then, something happens to a faction. */
export function rollIncident(ctx: Ctx, f: FactionState) {
  const turn = ctx.state.turn, rng = ctx.state.rng;
  if (f.incident || !f.alive) return;
  f.nextIncident ??= 6 + rng.int(6);
  if (turn < f.nextIncident) return;
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  if (!mine.length) return;
  const count = facts(ctx, f), fits = ctx.data.incidents.filter((i) => turn >= i.turn && !f.incidents?.includes(i.id) && (!i.need || count(i.need) >= i.need.n));
  f.nextIncident = turn + 11 + rng.int(7);
  if (!fits.length) return;
  f.incident = { id: rng.pick(fits).id, at: rng.pick(mine).id };
}

/** Takes one of the two ways out. Returns what happened and where. */
export function answerIncident(ctx: Ctx, f: FactionState, pick: 0 | 1): { outcome: IncidentOutcome; learned: string[]; at: { x: number; y: number } } | null {
  const now = incidentOf(ctx, f);
  if (!now) { f.incident = undefined; return null; }
  const { incident, town: s } = now, o = incident.options[pick]!;
  const outcome = o.outcomes.length > 1 && !ctx.state.rng.chance((o.outcomes[0]!.p ?? 50) / 100) ? o.outcomes[1]! : o.outcomes[0]!;
  const learned: string[] = [];
  for (const g of outcome.get) take(ctx, f, s, g, learned);
  (f.incidents ??= []).push(incident.id);
  f.incident = undefined;
  log(ctx, "incident", `${incident.title}, ${s.name}: ${o.name.replace("{town}", s.name)}`, f.id);
  return { outcome, learned, at: { x: s.x, y: s.y } };
}

function take(ctx: Ctx, f: FactionState, s: Settlement, g: IncidentGain, learned: string[]) {
  const until = (turns: number) => ctx.state.turn + turns;
  switch (g.k) {
    case "credits": f.credits = Math.max(0, f.credits + gainAmount(f, g)); break;
    case "materials": s.materialBox += gainAmount(f, g); break;
    case "labs": f.labsBox += Math.round((f.researching ? techCost(ctx, f, f.researching) : 30) * g.n / 100); learned.push(...addLabs(ctx, f, 0)); break;
    case "citizens": s.size = Math.max(1, s.size + g.n); break;
    case "unit": {
      for (let i = 0; i < g.n; i++) {
        const d = updateDesigns(ctx, f), u = g.role === "swarm" ? spawnRemnant(ctx, "rem_drift_swarm", s.x, s.y) : createUnit(ctx, f.id, g.role === "scout" ? makeDesign(ctx, "frame_walker", "pay_sidearm", "sh_none", "core_fission") : g.role === "attacker" ? d.attacker : d.defender, s.x, s.y, null, 1);
        if (g.role === "swarm") { u.owner = f.id; u.maxHealth = u.health = 20; }
        if (g.role === "scout") u.role = "scout";
        u.movesLeft = unitMoves(ctx, u);
      }
      break;
    }
    case "boost": case "keep": (f.boosts ??= []).push({ name: g.name, effects: g.effects, until: g.k === "boost" ? until(g.turns) : 1e9 }); f.fxVersion = (f.fxVersion ?? 0) + 1; break;
    case "spark": { const l = sparkLeads(ctx, f)[0]; if (l) { (f.sparks ??= []).push(l.tech); log(ctx, "spark", `${f.def.name} had an idea about ${ctx.data.techById.get(l.tech)?.name}`, f.id); } break; }
    case "ready": f.recharge = {}; break;
    case "wild": {
      const spots = neighbors(ctx.state.map, s.x, s.y).filter((t) => !isSea(t) && t.settlement == null && !ctx.state.units.some((u) => u.x === t.x && u.y === t.y));
      for (const t of ctx.state.rng.shuffle(spots).slice(0, g.n)) spawnRemnant(ctx, "rem_drift_swarm", t.x, t.y);
      break;
    }
    case "mood": for (const o of ctx.state.factions) if (f.contacts.includes(o.id)) o.memory.push({ turn: ctx.state.turn, about: f.id, text: g.n > 0 ? "Heard something nice about you" : "Heard you read other people's mail", delta: g.n, until: until(25) }); break;
    case "reveal": if (f.explored) for (const t of ctx.state.map.tiles) if (dist(ctx.state.map, t.x, t.y, s.x, s.y) <= g.n) f.explored[t.y * ctx.state.map.width + t.x] = 1; break;
  }
}
