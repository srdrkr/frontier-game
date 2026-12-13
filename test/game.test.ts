import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { runTurn } from "../src/engine/turn";
import { passable } from "../src/engine/movement";
import { tileAt } from "../src/engine/state";

const data = loadData();

function play(seed: number, turns: number) {
  const ctx = newGame(data, { seed, mapSize: "tiny" });
  for (let i = 0; i < turns && !ctx.state.over; i++) runTurn(ctx);
  return ctx;
}

describe("headless game", () => {
  const ctx = play(11, 150);

  it("runs 150 turns and keeps state valid", () => {
    expect(ctx.state.turn).toBeGreaterThan(100);
    for (const s of ctx.state.settlements) {
      expect(s.size).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(s.materialBox)).toBe(true);
      expect(Number.isFinite(s.nutrientBox)).toBe(true);
      expect(tileAt(ctx.state.map, s.x, s.y)!.settlement).toBe(s.id);
    }
    for (const f of ctx.state.factions) {
      expect(f.credits).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(f.labsBox)).toBe(true);
      expect(new Set(f.techs).size).toBe(f.techs.length);
    }
    for (const u of ctx.state.units) {
      expect(u.health).toBeGreaterThan(0);
      expect(passable(ctx, u, tileAt(ctx.state.map, u.x, u.y)!), `${u.design.name} at ${u.x},${u.y}`).toBe(true);
    }
  });

  it("factions found settlements, research and build", () => {
    const kinds = new Set(ctx.state.log.map((l) => l.kind));
    for (const k of ["found", "tech", "build"]) expect(kinds.has(k), k).toBe(true);
    expect(ctx.state.settlements.length).toBeGreaterThanOrEqual(7);
  });

  it("is deterministic for a seed", () => {
    const a = play(5, 60), b = play(5, 60);
    expect(a.state.log.map((l) => l.text)).toEqual(b.state.log.map((l) => l.text));
    expect(a.state.settlements.map((s) => s.size)).toEqual(b.state.settlements.map((s) => s.size));
  });
});

describe("early AI", () => {
  it("keeps a garrison at home: only the tagged scout explores", () => {
    const ctx = newGame(data, { seed: 10000, mapSize: "standard" });
    for (let i = 0; i < 10; i++) runTurn(ctx);
    for (const f of ctx.state.factions) {
      const scouts = ctx.state.units.filter((u) => u.owner === f.id && u.role === "scout");
      expect(scouts.length).toBeLessThanOrEqual(1);
      const home = ctx.state.settlements.find((s) => s.owner === f.id);
      if (!home) continue;
      const guards = ctx.state.units.filter((u) => u.owner === f.id && u.x === home.x && u.y === home.y && u.design.payload !== "pay_settler_module" && u.design.payload !== "pay_shapers_kit");
      expect(guards.length).toBeGreaterThan(0);
    }
  });

  it("founds a second settlement early", () => {
    const ctx = newGame(data, { seed: 10000, mapSize: "standard" });
    for (let i = 0; i < 12; i++) runTurn(ctx);
    for (const f of ctx.state.factions) expect(ctx.state.settlements.filter((s) => s.owner === f.id).length).toBeGreaterThanOrEqual(2);
  });
});
