import type { SparkNeed } from "../../spec/schema";
import { isMilitary } from "./settlement";
import { availableTechs } from "./research";
import { Ctx, FactionState, log } from "./state";

/** Sparks: something a faction does in the world that gives its labs an idea, and makes one tech cheaper. */

/** Counts what a faction has and has done. Each count is worked out once per call to `facts`. */
export function facts(ctx: Ctx, f: FactionState): (need: SparkNeed) => number {
  const S = ctx.state, mine = S.settlements.filter((s) => s.owner === f.id), units = S.units.filter((u) => u.owner === f.id);
  let land: Record<string, number> | null = null;
  const tiles = () => {
    if (land) return land;
    land = { any: 0, lattice: 0 };
    for (const t of S.map.tiles) if (t.owner === f.id) {
      if (t.cover === "lattice") land.lattice!++;
      if (t.improvements.length) land.any!++;
      for (const i of t.improvements) land[i] = (land[i] ?? 0) + 1;
    }
    return land;
  };
  const sum = (ids: string[] | undefined, n: (id: string) => number) => (ids ?? []).reduce((a, id) => a + n(id), 0);
  const made = (k: "materials" | "labs" | "inspired") => mine.reduce((a, s) => a + (s.last?.[k] ?? 0), 0);
  const bonds = (...states: string[]) => S.relations.filter((r) => (r.a === f.id || r.b === f.id) && states.includes(r.state)).length;
  const coastal = (x: number, y: number) => { const { width: W, height: H, tiles: T } = S.map; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (y + dy >= 0 && y + dy < H && T[(y + dy) * W + ((x + dx + W) % W)]!.elevation < 0) return true; return false; };
  return ({ kind, of }) => {
    switch (kind) {
      case "deed": return sum(of, (id) => f.deeds?.[id] ?? 0);
      case "fac": return mine.reduce((a, s) => a + s.facilities.filter((id) => of?.includes(id)).length, 0);
      case "imp": return sum(of, (id) => tiles()[id] ?? 0);
      case "frame": return units.filter((u) => of?.includes(u.design.frame) && isMilitary(ctx, u.design)).length;
      case "improvements": return tiles().any!;
      case "lattice": return tiles().lattice!;
      case "coast": return mine.filter((s) => coastal(s.x, s.y)).length;
      case "settlements": return mine.length;
      case "size": return Math.max(0, ...mine.map((s) => s.size));
      case "population": return mine.reduce((a, s) => a + s.size, 0);
      case "contacts": return f.contacts.length;
      case "treaties": return bonds("treaty", "pact");
      case "pacts": return bonds("pact");
      case "wars": return f.atWar.length;
      case "troops": return units.filter((u) => isMilitary(ctx, u.design)).length;
      case "credits": return f.credits;
      case "labs": case "materials": case "inspired": return made(kind);
      case "landmarks": return f.landmarks.length;
      case "orbitals": return Object.values(f.orbitals).reduce((a, n) => a + n, 0);
      case "breakthroughs": return Object.keys(f.breakthroughs ?? {}).length + (f.pendingBreakthroughs?.length ?? 0);
      case "masteries": return f.masteries?.length ?? 0;
    }
  };
}

/** Techs the labs could be inspired about now: the ones they can start, and the ones right behind those. */
export function inSight(ctx: Ctx, f: FactionState): string[] {
  const near = new Set([...f.techs, ...availableTechs(ctx, f).map((t) => t.id)]);
  return ctx.data.techs.filter((t) => !f.techs.includes(t.id) && t.prereqs.every((p) => near.has(p))).map((t) => t.id);
}

/** Lights every spark the faction has earned. Returns the techs. */
export function checkSparks(ctx: Ctx, f: FactionState): string[] {
  const count = facts(ctx, f), lit: string[] = [];
  for (const id of inSight(ctx, f)) {
    const s = ctx.data.sparks[id];
    if (!s || f.sparks?.includes(id) || count(s.need) < s.need.n) continue;
    (f.sparks ??= []).push(id); lit.push(id);
    log(ctx, "spark", `${f.def.name} had an idea about ${ctx.data.techById.get(id)?.name}`, f.id);
  }
  return lit;
}

export interface Lead { tech: string; have: number; need: number; do: string }
/** Unlit sparks for techs in sight, the closest to done first. */
export function sparkLeads(ctx: Ctx, f: FactionState): Lead[] {
  const count = facts(ctx, f);
  return inSight(ctx, f).flatMap((id) => { const s = ctx.data.sparks[id]; return s && !f.sparks?.includes(id) ? [{ tech: id, have: Math.min(s.need.n, count(s.need)), need: s.need.n, do: s.do }] : []; })
    .sort((a, b) => b.have / b.need - a.have / a.need || a.need - b.need);
}

const wants = new WeakMap<FactionState, { turn: number; ids: Set<string> }>();
/** Facilities and improvements that would bring the faction's next few sparks closer. Worked out once a turn. */
export function sparkWants(ctx: Ctx, f: FactionState): Set<string> {
  const was = wants.get(f);
  if (was?.turn === ctx.state.turn) return was.ids;
  const ids = new Set(sparkLeads(ctx, f).slice(0, 6).flatMap((l) => { const n = ctx.data.sparks[l.tech]!.need; return (n.kind === "imp" || n.kind === "fac") && l.need - l.have <= 4 ? n.of ?? [] : []; }));
  wants.set(f, { turn: ctx.state.turn, ids });
  return ids;
}
