import { effectsOf } from "./ratings";
import { Ctx, dist, GameMap, isSea, neighbors, Tile, tileAt, Unit } from "./state";
import { unitMoves } from "./units";
import { factionEffects } from "./yields";

/** Tiles a land unit sails in a turn, whatever its frame. */
export const SAIL = 3;

export const carries = (ctx: Ctx, u: Unit, hook: string) => u.design.modules.some((m) => ctx.data.modules.find((x) => x.id === m)?.effects.some((e) => e.kind === "ruleHook" && e.hook === hook));

/** Settlements this unit can jump to from where it stands: Gate to Gate, or anywhere of ours with a drop rig. */
function jumps(ctx: Ctx, u: Unit, from: Tile): Tile[] {
  if (from.settlement === null || u.owner === "remnant") return [];
  const here = ctx.state.settlements.find((s) => s.id === from.settlement);
  if (here?.owner !== u.owner) return [];
  const rig = carries(ctx, u, "airDrop"), gate = here.facilities.includes("fac_gate");
  if (!rig && !gate) return [];
  return ctx.state.settlements.filter((s) => s !== here && s.owner === u.owner && (rig || s.facilities.includes("fac_gate"))).map((s) => tileAt(ctx.state.map, s.x, s.y)!);
}

export function domainOf(ctx: Ctx, u: Unit): "land" | "sea" | "air" {
  const rem = ctx.data.rules.remnant.units.find((r) => r.id === u.design.frame);
  if (rem) return rem.domain as "land" | "sea" | "air";
  return ctx.data.frames.find((f) => f.id === u.design.frame)?.domain ?? "land";
}

/** How far out a faction's land units can sail on their own rafts: 0 not at all, 1 the shallows, 2 open sea. */
export function sailing(ctx: Ctx, owner: string): 0 | 1 | 2 {
  const f = ctx.state.factions.find((x) => x.id === owner);
  if (!f) return 0;
  return f.techs.includes(ctx.data.requires.get("pay_transport_bay") ?? "") ? 2 : f.techs.includes(ctx.data.requires.get("frame_skiff") ?? "") ? 1 : 0;
}

/** Is this a land unit out on the water? */
export const afloat = (ctx: Ctx, u: Unit): boolean => domainOf(ctx, u) === "land" && isSea(tileAt(ctx.state.map, u.x, u.y)!);

/** Can this unit stand on the tile at all? */
export function passable(ctx: Ctx, u: Unit, t: Tile, sail = isSea(t) ? sailing(ctx, u.owner) : 0): boolean {
  const d = domainOf(ctx, u);
  if (d === "air") return true;
  if (d === "sea") return isSea(t) || (t.settlement !== null && ctx.state.settlements.find((s) => s.id === t.settlement)?.owner === u.owner);
  return !isSea(t) || sail === 2 || (sail === 1 && t.elevation === -1);
}

/** Cost in thirds to step from a to b. */
export function stepCost(ctx: Ctx, u: Unit, a: Tile, b: Tile): number {
  const M = ctx.data.rules.movement, th = M.thirds;
  const d = domainOf(ctx, u);
  if (d !== "land") return th;
  if (isSea(b)) {
    const pace = unitMoves(ctx, u) / SAIL;
    // Pushing off from open ground takes a move; from a harbor it doesn't.
    return isSea(a) || a.settlement !== null ? pace : Math.max(th, pace);
  }
  if (isSea(a) && !carries(ctx, u, "amphibious")) return Math.max(th, landCost(ctx, u, a, b));
  return landCost(ctx, u, a, b);
}

function landCost(ctx: Ctx, u: Unit, a: Tile, b: Tile): number {
  const M = ctx.data.rules.movement, th = M.thirds;
  const road = a.improvements.includes("imp_road") && b.improvements.includes("imp_road");
  const rail = a.improvements.includes("imp_rail") && b.improvements.includes("imp_rail") && a.owner === u.owner && b.owner === u.owner;
  if (rail) return 0;
  if (dist(ctx.state.map, a.x, a.y, b.x, b.y) > 1) return th; // a jump between settlements
  if (road || carries(ctx, u, "blink")) return M.road;
  let c = b.rockiness === 2 ? M.rugged : M.flat;
  if (b.cover === "grove") c = Math.max(c, M.grove);
  if (b.cover === "lattice") {
    const frameFree = ctx.data.frames.find((f) => f.id === u.design.frame)?.traits.includes("latticeFree");
    let latticeCost = u.owner === "remnant" || frameFree ? 1 : M.lattice;
    if (u.owner !== "remnant") {
      const f = ctx.state.factions.find((x) => x.id === u.owner);
      if (f) for (const e of effectsOf(factionEffects(ctx, f), "latticeMoveCost")) latticeCost = Math.min(latticeCost, e.cost);
    }
    c = Math.max(c, latticeCost);
  }
  if (a.river !== b.river && !b.improvements.includes("imp_road")) c += M.riverCrossing;
  return c * th;
}

/** A* path for a unit. Returns tiles excluding the start, or null. maxNodes bounds work. */
export function findPath(ctx: Ctx, u: Unit, tx: number, ty: number, maxNodes = 4000): Tile[] | null {
  const map: GameMap = ctx.state.map;
  const start = tileAt(map, u.x, u.y)!;
  const goal = tileAt(map, tx, ty);
  if (!goal) return null;
  const key = (t: Tile) => t.y * map.width + t.x;
  const land = domainOf(ctx, u) === "land", sail = land ? sailing(ctx, u.owner) : 0;
  // Land units would rather hit a settlement from the beach than from the water.
  const beach = land && goal.settlement !== null && ctx.state.settlements.find((s) => s.id === goal.settlement)?.owner !== u.owner && !carries(ctx, u, "amphibious");
  const g = new Map<number, number>([[key(start), 0]]);
  const came = new Map<number, Tile>();
  const open = new MinHeap<Tile>();
  open.push(start, dist(map, u.x, u.y, tx, ty));
  const closed = new Set<number>();
  let nodes = 0;
  while (open.size && nodes++ < maxNodes) {
    const cur = open.pop()!;
    if (cur === goal) {
      const path: Tile[] = [];
      let c: Tile | undefined = cur;
      while (c && c !== start) { path.push(c); c = came.get(key(c)); }
      return path.reverse();
    }
    const ck = key(cur);
    if (closed.has(ck)) continue;
    closed.add(ck);
    for (const nb of [...neighbors(map, cur.x, cur.y), ...jumps(ctx, u, cur)]) {
      if (!passable(ctx, u, nb, sail) && nb !== goal) continue;
      // Rafts are easy prey, so a sea tile counts for more than its time.
      const risk = !land || !isSea(cur) ? 0 : isSea(nb) ? 1 : beach && nb === goal ? 6 : 0;
      const cost = (g.get(ck) ?? 0) + Math.max(1, stepCost(ctx, u, cur, nb)) + risk;
      const nk = key(nb);
      if (cost < (g.get(nk) ?? Infinity)) {
        g.set(nk, cost);
        came.set(nk, cur);
        open.push(nb, cost + dist(map, nb.x, nb.y, tx, ty) * 3);
      }
    }
  }
  return null;
}

export const unitsAt = (ctx: Ctx, x: number, y: number) => ctx.state.units.filter((u) => u.x === x && u.y === y);

class MinHeap<T> {
  private items: T[] = [];
  private keys: number[] = [];
  get size() { return this.items.length; }
  push(item: T, key: number) {
    const a = this.items, k = this.keys;
    a.push(item); k.push(key);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= k[i]!) break;
      [a[p], a[i]] = [a[i]!, a[p]!]; [k[p], k[i]] = [k[i]!, k[p]!];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.items, k = this.keys;
    if (!a.length) return undefined;
    const top = a[0];
    const lastA = a.pop()!, lastK = k.pop()!;
    if (a.length) {
      a[0] = lastA; k[0] = lastK;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && k[l]! < k[m]!) m = l;
        if (r < a.length && k[r]! < k[m]!) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!]; [k[m], k[i]] = [k[i]!, k[m]!];
        i = m;
      }
    }
    return top;
  }
}
