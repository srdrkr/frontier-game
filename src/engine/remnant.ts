import { attackTile } from "./combat";
import { findPath, passable } from "./movement";
import { factionEffects } from "./yields";
import { Ctx, Design, dist, isSea, log, neighbors, Settlement, tileAt, Unit, workRadius } from "./state";

export function remnantDesign(ctx: Ctx, kind: string): Design {
  const def = ctx.data.rules.remnant.units.find((u) => u.id === kind)!;
  return { id: kind, name: def.name, frame: kind, payload: "pay_signal_pulse", shielding: "sh_signal_shield", core: "core_fission", modules: [] };
}

export function spawnRemnant(ctx: Ctx, kind: string, x: number, y: number): Unit {
  const def = ctx.data.rules.remnant.units.find((u) => u.id === kind)!;
  const age = Math.min(1, ctx.state.turn / 250);
  const [lo, hi] = def.health as [number, number];
  const hp = Math.round(lo + (hi - lo) * age);
  const u: Unit = {
    id: ctx.state.nextId++, owner: "remnant", design: remnantDesign(ctx, kind), x, y,
    health: hp, maxHealth: hp, experience: 1, movesLeft: 0, home: null, carried: {}, task: null, obeliskUsed: true, coOptTurns: 0,
  };
  ctx.state.units.push(u);
  return u;
}

function activityMult(ctx: Ctx): number {
  const building = ctx.state.settlements.some((s) => s.build.kind === "landmark" && (s.build.id === "lm_keystone_prelude" || s.build.id === "lm_keystone"));
  const prelude = !!ctx.state.landmarkOwners["lm_keystone_prelude"];
  return building || prelude ? ctx.data.rules.remnant.keystoneActivityMult : 1;
}

const remnantCount = (ctx: Ctx) => ctx.state.units.filter((u) => u.owner === "remnant").length;
const remnantCap = (ctx: Ctx) => Math.round(ctx.state.map.tiles.length / 80);

function bloom(ctx: Ctx, s: Settlement) {
  const { map, rng } = ctx.state;
  const radius = workRadius(map, s.x, s.y).filter((t) => t.settlement === null && !isSea(t));
  if (!radius.length) return;
  const improved = radius.filter((t) => t.improvements.some((i) => i !== "imp_road"));
  const center = rng.pick(improved.length ? improved : radius);
  const hit = [center, ...rng.shuffle(neighbors(map, center.x, center.y).filter((t) => t.settlement === null && !isSea(t))).slice(0, 2)];
  for (const t of hit) {
    t.cover = "lattice";
    t.improvements = t.improvements.filter((i) => i === "imp_road");
  }
  const n = 1 + Math.min(2, Math.floor(ctx.state.turn / 120) + (s.size >= 8 ? 1 : 0));
  for (let i = 0; i < n && remnantCount(ctx) < remnantCap(ctx); i++) spawnRemnant(ctx, rng.chance(0.15) ? "rem_spire" : "rem_drift_swarm", center.x, center.y);
  const owner = ctx.state.factions.find((f) => f.id === s.owner);
  log(ctx, "bloom", `The Remnant bloomed near ${s.name}`, owner?.id);
}

export function remnantTurn(ctx: Ctx) {
  const { map, rng } = ctx.state;
  const R = ctx.data.rules.remnant;
  // Factions at peace with the Remnant are left alone.
  const spared = new Set(ctx.state.factions.filter((f) => factionEffects(ctx, f).some((e) => e.kind === "ruleHook" && e.hook === "remnantPeace")).map((f) => f.id));
  const settlements = ctx.state.settlements.filter((s) => !spared.has(s.owner));
  const mult = activityMult(ctx);

  // 1. Blooms from ecological stress.
  for (const s of ctx.state.settlements) if (spared.has(s.owner)) s.stress = 0;
  for (const s of settlements) {
    const chance = s.stress * R.bloomChancePerStress * mult;
    if (s.stress > 0 && rng.chance(Math.min(0.9, chance))) {
      bloom(ctx, s);
      s.stress = 0;
    }
  }

  // 2. Spontaneous spawns far from settlements.
  const lattice = map.tiles.filter((t) => t.cover === "lattice");
  const expected = (lattice.length / R.spawnPerLatticeTiles) * mult;
  let spawns = Math.floor(expected) + (rng.chance(expected % 1) ? 1 : 0);
  while (spawns-- > 0 && lattice.length && remnantCount(ctx) < remnantCap(ctx)) {
    const t = rng.pick(lattice);
    if (settlements.some((s) => dist(map, s.x, s.y, t.x, t.y) < 4)) continue;
    spawnRemnant(ctx, isSea(t) ? "rem_deep_swarm" : "rem_drift_swarm", t.x, t.y);
  }

  // 3. Lattice creeps into untended land.
  const spreads = Math.round(lattice.length * R.latticeSpreadChance);
  for (let i = 0; i < spreads && lattice.length; i++) {
    const from = rng.pick(lattice);
    const cand = neighbors(map, from.x, from.y).filter((t) => !isSea(t) && t.cover === "none" && t.settlement === null && t.improvements.length === 0 && t.workedBy === null);
    if (cand.length) rng.pick(cand).cover = "lattice";
  }

  // 4. Remnant units move toward stressed settlements and attack.
  for (const u of ctx.state.units.filter((x) => x.owner === "remnant")) {
    if (!ctx.state.units.includes(u)) continue;
    const def = R.units.find((d) => d.id === u.design.frame)!;
    if (def.moves === 0) {
      const adj = neighbors(map, u.x, u.y).find((t) => ctx.state.units.some((v) => v.x === t.x && v.y === t.y && v.owner !== "remnant" && !spared.has(v.owner)));
      if (adj && rng.chance(0.5)) attackTile(ctx, u, adj.x, adj.y);
      continue;
    }
    const targets = settlements.filter((s) => dist(map, s.x, s.y, u.x, u.y) <= 12);
    if (!targets.length) {
      const step = rng.pick(neighbors(map, u.x, u.y).filter((t) => passable(ctx, u, t)).concat([tileAt(map, u.x, u.y)!]));
      u.x = step.x; u.y = step.y;
      continue;
    }
    const target = targets.sort((a, b) => b.stress - a.stress || dist(map, a.x, a.y, u.x, u.y) - dist(map, b.x, b.y, u.x, u.y))[0]!;
    const path = findPath(ctx, u, target.x, target.y, 600);
    if (!path) continue;
    let budget = def.moves;
    for (const t of path) {
      if (budget <= 0) break;
      const occupied = ctx.state.units.some((v) => v.x === t.x && v.y === t.y && v.owner !== "remnant");
      if (occupied && ctx.state.units.some((v) => v.x === t.x && v.y === t.y && spared.has(v.owner))) break;
      if (occupied) { attackTile(ctx, u, t.x, t.y); break; }
      if (t.settlement !== null) {
        // undefended settlement: the swarm besieges it
        const s = settlements.find((x) => x.id === t.settlement);
        if (!s) break; // its owner is at peace with the Remnant
        if (s.size > 1) s.size -= 1;
        s.stress = Math.max(0, s.stress - 25);
        ctx.state.units = ctx.state.units.filter((v) => v !== u);
        log(ctx, "siege", `Drift swarms overran ${s.name}`, s.owner);
        break;
      }
      u.x = t.x; u.y = t.y;
      budget -= t.cover === "lattice" ? 1 / (def.latticeMoves ?? 1) : 1;
    }
  }
}
