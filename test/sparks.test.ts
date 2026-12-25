import { describe, expect, it } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { answerIncident, incidentOf } from "../src/engine/incidents";
import { humanFaction } from "../src/engine/player";
import { techCost } from "../src/engine/research";
import { loadGame, saveGame } from "../src/engine/save";
import { checkSparks, facts, inSight, sparkLeads } from "../src/engine/sparks";
import { deed } from "../src/engine/state";
import { runTurn } from "../src/engine/turn";

const data = loadData();
const start = (turns = 0) => { const ctx = newGame(data, { seed: 5, mapSize: "small", human: "deepmind", turnLimit: 200 } as never); const me = humanFaction(ctx)!; for (const u of ctx.state.units) if (u.owner === me.id) u.auto = true; for (let i = 0; i < turns; i++) runTurn(ctx); return { ctx, me }; };

describe("sparks", () => {
  it("each names a real tech and something that exists", () => {
    const ids = new Set([...data.facilities, ...data.improvements, ...data.frames].map((x) => x.id));
    const { ctx, me } = start(), count = facts(ctx, me);
    for (const [tech, s] of Object.entries(data.sparks)) {
      expect(data.techById.has(tech), tech).toBe(true);
      if (["fac", "imp", "frame"].includes(s.need.kind)) for (const id of s.need.of!) expect(ids.has(id), `${tech} ${id}`).toBe(true);
      expect(count(s.need), tech).toBeGreaterThanOrEqual(0);
      expect(s.need.n).toBeGreaterThan(0);
    }
  });
  it("never asks for something only that tech, or a later one, can give", () => {
    for (const [tech, s] of Object.entries(data.sparks)) if (["fac", "imp", "frame"].includes(s.need.kind)) {
      const ok = s.need.of!.some((id) => { const by = data.requires.get(id); return !by || (by !== tech && data.techById.get(by)!.tier! <= data.techById.get(tech)!.tier!); });
      expect(ok, `${tech} needs ${s.need.of}`).toBe(true);
    }
  });
  it("lights once and makes the tech cheaper", () => {
    const { ctx, me } = start(), before = techCost(ctx, me, "f_drills");
    me.sparks = [];
    deed(ctx, me.id, "combat");
    expect(checkSparks(ctx, me)).toContain("f_drills");
    expect(checkSparks(ctx, me)).toEqual([]);
    expect(techCost(ctx, me, "f_drills")).toBeLessThan(before * 0.7);
  });
  it("only offers techs that are close", () => {
    const { ctx, me } = start();
    const near = inSight(ctx, me);
    expect(near).not.toContain("i_keystone");
    for (const l of sparkLeads(ctx, me)) { expect(near).toContain(l.tech); expect(l.have).toBeLessThanOrEqual(l.need); }
  });
});

describe("incidents", () => {
  it("land on a human within the first dozen turns and wait", () => {
    const { ctx, me } = start(13);
    expect(me.incident).toBeTruthy();
    const id = me.incident!.id;
    runTurn(ctx);
    expect(me.incident!.id).toBe(id);
    const back = loadGame(data, saveGame(ctx));
    expect(humanFaction(back)!.incident).toEqual(me.incident);
  });
  it("every answer works and none comes twice", () => {
    for (const i of data.incidents.filter((x) => !x.rival)) for (const pick of [0, 1] as const) {
      const { ctx, me } = start(8), s = ctx.state.settlements.find((x) => x.owner === me.id)!;
      me.incident = { id: i.id, at: s.id };
      expect(incidentOf(ctx, me)?.town.id).toBe(s.id);
      const r = answerIncident(ctx, me, pick);
      expect(r?.outcome.then, i.id).toBeTruthy();
      expect(me.incident).toBeUndefined();
      expect(me.incidents).toContain(i.id);
      expect(s.size).toBeGreaterThan(0); expect(me.credits).toBeGreaterThanOrEqual(0);
    }
  });
});
