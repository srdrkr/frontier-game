import { describe, expect, it } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { found } from "../src/engine/actions";
import { powersOf, usePower } from "../src/engine/powers";
import { chooseBreakthrough, grantTech, routeCost, routeTo, techCost } from "../src/engine/research";
import { loadGame, saveGame } from "../src/engine/save";
import { previewReport } from "../src/engine/settlement";
import { runTurn } from "../src/engine/turn";
import { factionEffects } from "../src/engine/yields";

const data = loadData();
function game(seed = 5) {
  const ctx = newGame(data, { seed, mapSize: "tiny", human: "anthropic", factions: ["anthropic", "xai", "meta"] });
  const me = ctx.state.factions.find((f) => f.human)!;
  const s = ctx.state.units.find((u) => u.owner === me.id && u.design.payload === "pay_settler_module")!;
  found(ctx, me, s);
  return { ctx, me, city: ctx.state.settlements.find((x) => x.owner === me.id)! };
}
/** Learns a tech and everything under it. */
function learn(g: ReturnType<typeof game>, id: string) { for (const t of routeTo(g.ctx, g.me, id)) grantTech(g.ctx, g.me, t); }

describe("breakthroughs", () => {
  it("has six paths of four, each step deeper than the last and reachable", () => {
    expect(data.breakthroughs.paths).toHaveLength(6);
    const seen = new Set<string>();
    for (const p of data.breakthroughs.paths) {
      expect(p.steps).toHaveLength(4);
      let tier = 0;
      for (const s of p.steps) {
        const t = data.techById.get(s.tech)!;
        expect(t.tier!, s.tech).toBeGreaterThan(tier); tier = t.tier!;
        expect(seen.has(s.tech)).toBe(false); seen.add(s.tech);
        for (const o of s.options) expect(o.effects.length > 0 || !!o.power, `${s.tech} ${o.name}`).toBe(true);
      }
    }
  });

  it("waits for a human's pick, then applies it for good", () => {
    const g = game();
    learn(g, "r_data");
    expect(g.me.pendingBreakthroughs).toEqual(["r_data"]);
    previewReport(g.ctx, g.me, g.city);
    const before = g.city.last.labs;
    expect(chooseBreakthrough(g.ctx, g.me, "r_data", 1)).toBe(true);
    expect(chooseBreakthrough(g.ctx, g.me, "r_data", 0)).toBe(false);
    previewReport(g.ctx, g.me, g.city);
    expect(g.city.last.labs).toBe(before + 1);
    expect(g.me.pendingBreakthroughs).toEqual([]);
  });

  it("rewards the first faction in the world, once", () => {
    const g = game(), rival = g.ctx.state.factions.find((f) => f.id === "xai")!;
    for (const t of routeTo(g.ctx, g.me, "r_data").slice(0, -1)) { grantTech(g.ctx, g.me, t); grantTech(g.ctx, rival, t); }
    const credits = g.me.credits, theirs = rival.credits;
    grantTech(g.ctx, g.me, "r_data"); grantTech(g.ctx, rival, "r_data");
    expect(g.me.credits).toBe(credits + 40);
    expect(rival.credits).toBe(theirs);
    expect(g.ctx.state.pioneers!.r_data).toBe("anthropic");
    expect(rival.breakthroughs!.r_data).toBeDefined();
  });

  it("gives the mastery after all four steps", () => {
    const g = game();
    learn(g, "r_quantum");
    for (const id of g.me.pendingBreakthroughs!.slice()) chooseBreakthrough(g.ctx, g.me, id, 1);
    expect(g.me.masteries).toContain("thinkers");
    const full = data.techs.find((t) => !g.me.techs.includes(t.id))!.id, cost = techCost(g.ctx, g.me, full);
    g.me.masteries = []; g.me.fxVersion!++;
    expect(cost).toBeLessThan(techCost(g.ctx, g.me, full));
  });

  it("every power does something and then recharges", () => {
    for (const path of data.breakthroughs.paths) for (const step of path.steps) step.options.forEach((o, i) => {
      if (!o.power) return;
      const g = game(), rival = g.ctx.state.factions.find((f) => f.id === "xai")!;
      runTurn(g.ctx);
      learn(g, step.tech);
      for (const id of g.me.pendingBreakthroughs!.slice()) if (id !== step.tech) chooseBreakthrough(g.ctx, g.me, id, 1);
      expect(chooseBreakthrough(g.ctx, g.me, step.tech, i as 0 | 1)).toBe(true);
      // Something for each power to work on.
      g.me.atWar = [rival.id]; g.me.contacts = [rival.id]; rival.atWar = [g.me.id];
      g.city.build = { kind: "facility", id: "fac_pantry" };
      g.me.researching = data.techs.find((t) => !g.me.techs.includes(t.id) && t.prereqs.every((p) => g.me.techs.includes(p)))!.id;
      for (const t of data.techs) if (!rival.techs.includes(t.id)) rival.techs.push(t.id);
      const foe = g.ctx.state.units.find((u) => u.owner === rival.id)!; foe.x = g.city.x + 1; foe.y = g.city.y;
      const snap = saveGame(g.ctx), r = usePower(g.ctx, g.me, o.power.id);
      expect(r.ok, `${o.power.id}: ${r.text}`).toBe(true);
      expect(saveGame(g.ctx)).not.toBe(snap);
      const p = powersOf(g.ctx, g.me).find((x) => x.def.id === o.power!.id)!;
      expect(p.wait).toBe(o.power.recharge);
      expect(usePower(g.ctx, g.me, o.power.id).ok).toBe(false);
    });
  });

  it("ends a boost on time", () => {
    const g = game();
    learn(g, "m_composites"); chooseBreakthrough(g.ctx, g.me, "m_composites", 0);
    usePower(g.ctx, g.me, "overclock");
    const on = () => factionEffects(g.ctx, g.me).some((e) => e.kind === "yieldPercent" && e.percent === 100);
    expect(on()).toBe(true);
    for (let i = 0; i < 4; i++) runTurn(g.ctx);
    expect(on()).toBe(false);
  });

  it("plans a route in an order that can be researched", () => {
    const g = game(), route = routeTo(g.ctx, g.me, "r_unified"), had = new Set(g.me.techs);
    for (const id of route) { for (const p of data.techById.get(id)!.prereqs) expect(had.has(p), id).toBe(true); had.add(id); }
    expect(route.at(-1)).toBe("r_unified");
    expect(routeCost(g.ctx, g.me, route)).toBeGreaterThan(route.length * 8);
  });

  it("gives old saves their picks", () => {
    const g = game();
    learn(g, "r_data");
    const old = JSON.parse(saveGame(g.ctx));
    for (const f of old.state.factions) { delete f.breakthroughs; delete f.pendingBreakthroughs; }
    const back = loadGame(data, JSON.stringify(old));
    expect(back.state.factions.find((f) => f.human)!.pendingBreakthroughs).toEqual(["r_data"]);
  });
});
