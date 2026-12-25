import { findPath, passable, sailing } from "./movement";
import { isMilitary } from "./settlement";
import { Campaign, Ctx, dist, FactionState, finalBid, isSea, log, neighbors, Settlement, Unit } from "./state";
import { parts, unitMoves } from "./units";

/** How AI factions attack: they gather a force at one settlement, then send it at another, over land or water. */

const MAX_GATHER = 16, MAX_MARCH = 30;
const at = (ctx: Ctx, id: number): Settlement | undefined => ctx.state.settlements.find((s) => s.id === id);
export const defendersOf = (ctx: Ctx, s: Settlement): number => ctx.state.units.filter((u) => u.x === s.x && u.y === s.y && u.owner === s.owner && isMilitary(ctx, u.design)).length;

/** Units that go out to fight, as opposed to the ones that hold walls. */
export function isAttacker(ctx: Ctx, u: Unit): boolean {
  if (!isMilitary(ctx, u.design)) return false;
  const p = parts(ctx, u.design);
  return p.frame.domain === "land" && ((p.payload.attack as number) > (p.shielding.defense as number) || u.design.frame !== "frame_walker");
}

/** Which body of land every tile belongs to (0 for sea). Worked out once a turn. */
const masses = new WeakMap<object, { turn: number; id: Int32Array }>();
export function landId(ctx: Ctx, x: number, y: number): number {
  const { map, turn } = ctx.state;
  let m = masses.get(map);
  if (!m || m.turn !== turn) {
    const id = new Int32Array(map.tiles.length);
    let n = 0;
    for (let i = 0; i < id.length; i++) {
      if (id[i] || isSea(map.tiles[i]!)) continue;
      const open = [i]; id[i] = ++n;
      while (open.length) {
        const t = map.tiles[open.pop()!]!;
        for (const o of neighbors(map, t.x, t.y)) { const k = o.y * map.width + o.x; if (!id[k] && !isSea(o)) { id[k] = n; open.push(k); } }
      }
    }
    masses.set(map, (m = { turn, id }));
  }
  return m.id[y * map.width + (((x % map.width) + map.width) % map.width)]!;
}

/** How long the force needs from one settlement to the other, or null if it can't get there. */
function route(ctx: Ctx, f: FactionState, from: Settlement, to: Settlement): number | null {
  const d = f.designs.find((x) => x.frame === "frame_walker" && x.payload !== "pay_settler_module" && x.payload !== "pay_shapers_kit");
  if (!d) return null;
  const probe = { id: -1, owner: f.id, design: d, x: from.x, y: from.y } as Unit;
  const path = findPath(ctx, probe, to.x, to.y, 6000);
  if (!path) return null;
  const pace = unitMoves(ctx, probe) / 3;
  return Math.ceil(path.reduce((a, t) => a + (isSea(t) ? 1 / 3 : 1 / pace), 0));
}

/** Can the faction's troops reach any of the other's settlements? Used before it picks a fight. */
export function inReach(ctx: Ctx, f: FactionState, enemy: string, range = 28): boolean {
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id), sail = sailing(ctx, f.id);
  return ctx.state.settlements.some((s) => s.owner === enemy && mine.some((m) => dist(ctx.state.map, m.x, m.y, s.x, s.y) <= (landId(ctx, m.x, m.y) === landId(ctx, s.x, s.y) ? 14 : sail ? range : 0)));
}

function pickTarget(ctx: Ctx, f: FactionState): Campaign | null {
  const { map, settlements } = ctx.state, mine = settlements.filter((s) => s.owner === f.id), sail = sailing(ctx, f.id), bid = finalBid(ctx);
  if (!mine.length) return null;
  const list = settlements.filter((s) => f.atWar.includes(s.owner)).map((s) => {
    const from = mine.slice().sort((a, b) => dist(map, a.x, a.y, s.x, s.y) - dist(map, b.x, b.y, s.x, s.y))[0]!;
    const far = dist(map, from.x, from.y, s.x, s.y), bySea = landId(ctx, from.x, from.y) !== landId(ctx, s.x, s.y);
    const foe = ctx.state.factions.find((x) => x.id === s.owner);
    const worth = s.size + (foe?.seatId === s.id ? 4 : 0) + (s.firstSeatOf ? 6 : 0) + s.landmarksHere.length * 3 + (bid?.settlement === s.id ? 30 : 0) - far * 0.8 - defendersOf(ctx, s) * 2 - (s.facilities.includes("fac_perimeter_wall") ? 2 : 0);
    return { s, from, far, bySea, worth };
  }).filter((x) => x.far <= (bid?.settlement === x.s.id ? 60 : 36) && (!x.bySea || sail > 0)).sort((a, b) => b.worth - a.worth);
  for (const x of list.slice(0, 3)) if (route(ctx, f, x.from, x.s) !== null) return { enemy: x.s.owner, target: x.s.id, from: x.from.id, stage: "gather", since: ctx.state.turn, force: [], bySea: x.bySea };
  return null;
}

const nameOf = (ctx: Ctx, id: string) => ctx.state.factions.find((x) => x.id === id)?.def.name ?? id;

function stop(ctx: Ctx, f: FactionState, rest: number) { delete f.campaign; f.nextCampaign = ctx.state.turn + rest; }

/** Starts, launches and ends campaigns. Runs before the faction's units move. */
export function planCampaign(ctx: Ctx, f: FactionState) {
  const turn = ctx.state.turn, c = f.campaign;
  if (c) {
    const target = at(ctx, c.target), from = at(ctx, c.from);
    const alive = ctx.state.units.filter((u) => u.owner === f.id && c.force.includes(u.id));
    if (target?.owner === f.id) return stop(ctx, f, 1); // on to the next one
    if (!target || !f.atWar.includes(target.owner)) return stop(ctx, f, 2);
    if (c.stage === "go") {
      if (!alive.length) {
        const won = ctx.state.factions.find((x) => x.id === target.owner)!, prize = 10 * (c.sent ?? 1) + 2 * won.techs.length;
        won.credits += prize;
        log(ctx, "repelled", `${target.name} held. Nothing is left of ${f.def.name}'s force. Salvage: ${prize} Credits`, won.id);
        return stop(ctx, f, 14);
      }
      if (turn - c.since > MAX_MARCH) return stop(ctx, f, 6);
      c.force = alive.map((u) => u.id);
      return;
    }
    if (!from || from.owner !== f.id) return stop(ctx, f, 2);
    const ready = ctx.state.units.filter((u) => u.owner === f.id && isAttacker(ctx, u) && dist(ctx.state.map, u.x, u.y, from.x, from.y) <= 1);
    const need = Math.max(3, Math.min(8, defendersOf(ctx, target) + 2)), waited = turn - c.since;
    if (ready.length < need && !(waited > MAX_GATHER / 2 && ready.length >= 3)) { if (waited > MAX_GATHER) stop(ctx, f, 8); return; }
    const eta = route(ctx, f, from, target);
    if (eta === null) return stop(ctx, f, 8);
    Object.assign(c, { stage: "go", since: turn, force: ready.map((u) => u.id), sent: ready.length });
    log(ctx, "invasion", `${f.def.name} sent ${ready.length} units against ${target.name}, ${nameOf(ctx, target.owner)}, ${c.bySea ? "by sea" : "over land"}. About ${eta} turns out`, f.id);
    return;
  }
  if (!f.atWar.length || turn < (f.nextCampaign ?? 0)) return;
  const next = pickTarget(ctx, f);
  if (next) f.campaign = next; else f.nextCampaign = turn + 5;
}

/** Forces on their way to one of this faction's settlements. */
export function threatsTo(ctx: Ctx, f: FactionState): { by: FactionState; at: Settlement; left: number; near: number; bySea: boolean }[] {
  return ctx.state.factions.flatMap((o) => {
    const c = o.campaign, s = c && c.stage === "go" ? at(ctx, c.target) : undefined;
    if (!c || !s || s.owner !== f.id) return [];
    const force = ctx.state.units.filter((u) => u.owner === o.id && c.force.includes(u.id));
    return force.length ? [{ by: o, at: s, left: force.length, near: Math.min(...force.map((u) => dist(ctx.state.map, u.x, u.y, s.x, s.y))), bySea: c.bySea }] : [];
  });
}

/** Where a ship would stand to shell a settlement. */
export function berth(ctx: Ctx, u: Unit, s: Settlement) {
  return neighbors(ctx.state.map, s.x, s.y).filter((t) => isSea(t) && passable(ctx, u, t)).sort((a, b) => dist(ctx.state.map, a.x, a.y, u.x, u.y) - dist(ctx.state.map, b.x, b.y, u.x, u.y))[0];
}
export const isPort = (ctx: Ctx, s: Settlement) => neighbors(ctx.state.map, s.x, s.y).some(isSea);
