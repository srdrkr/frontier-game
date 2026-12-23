import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { runTurn } from "../src/engine/turn";
import { saveGame, loadGame } from "../src/engine/save";
import {
  buildOptions, canFoundHere, enqueue, humanFaction, idleUnits, orderFound, orderMove, setAuto, setAutoBuild, setBlind,
  setResearch, setSliders, terraform, terraformOptions,
} from "../src/engine/player";
import { availableTechs } from "../src/engine/research";

const data = loadData();

describe("human player", () => {
  it("starts with units that have moves and no settlement", () => {
    const ctx = newGame(data, { seed: 5, mapSize: "tiny", human: "anthropic" });
    const f = humanFaction(ctx)!;
    expect(ctx.state.settlements.some((s) => s.owner === f.id)).toBe(false);
    expect(idleUnits(ctx, f).length).toBeGreaterThan(0);
    expect(f.explored!.some((x) => x === 1)).toBe(true);
  });

  it("founds, builds, researches and moves through the command API", () => {
    const ctx = newGame(data, { seed: 5, mapSize: "tiny", human: "anthropic" });
    const f = humanFaction(ctx)!;
    const settler = ctx.state.units.find((u) => u.owner === f.id && u.design.payload === "pay_settler_module")!;
    expect(canFoundHere(ctx, settler.id)).toBe(true);
    expect(orderFound(ctx, settler.id)).toBe(true);
    const s = ctx.state.settlements.find((x) => x.owner === f.id)!;
    const opts = buildOptions(ctx, s.id);
    expect(opts.some((o) => o.group === "unit")).toBe(true);
    enqueue(ctx, s.id, opts.find((o) => o.group === "unit")!.item);
    expect(s.build.kind).toBe("unit");
    const tech = availableTechs(ctx, f)[0]!;
    setResearch(ctx, f, tech.id);
    expect(f.researching).toBe(tech.id);
    setSliders(ctx, f, { credits: 30, labs: 60, morale: 10 });
    expect(f.sliders.credits + f.sliders.labs + f.sliders.morale).toBe(100);
    const scout = ctx.state.units.find((u) => u.owner === f.id && u.role === "scout")!;
    const r = orderMove(ctx, scout.id, scout.x + 3, scout.y);
    expect(["arrived", "moving", "blocked", "fought"]).toContain(r);
    const shapers = ctx.state.units.find((u) => u.owner === f.id && u.design.payload === "pay_shapers_kit")!;
    const t = terraformOptions(ctx, shapers.id);
    if (t.length) expect(terraform(ctx, shapers.id, t[0]!.id)).toBe(true);
    for (let i = 0; i < 10; i++) runTurn(ctx);
    expect(f.techs.length + f.labsBox).toBeGreaterThan(0);
  });

  it("plays a whole automated game as a human without errors", () => {
    const ctx = newGame(data, { seed: 9, mapSize: "tiny", human: "xai" });
    const f = humanFaction(ctx)!;
    setBlind(ctx, f, true);
    let peak = 0;
    for (let turn = 0; turn < 200 && !ctx.state.over; turn++) {
      for (const u of idleUnits(ctx, f)) setAuto(ctx, u.id, true);
      for (const s of ctx.state.settlements.filter((x) => x.owner === f.id && !x.autoBuild)) setAutoBuild(ctx, s.id, true);
      runTurn(ctx);
      peak = Math.max(peak, ctx.state.settlements.filter((s) => s.owner === f.id).length);
    }
    expect(ctx.state.turn).toBeGreaterThan(150);
    // Automation should expand; whether the faction survives rivals is up to the game.
    expect(peak).toBeGreaterThan(1);
  }, 60000);

  it("round-trips a save and stays deterministic", () => {
    const a = newGame(data, { seed: 3, mapSize: "tiny", human: "meta" });
    const fa = humanFaction(a)!;
    setBlind(a, fa, true);
    const auto = (ctx: typeof a) => {
      const f = humanFaction(ctx)!;
      for (const u of idleUnits(ctx, f)) setAuto(ctx, u.id, true);
      for (const s of ctx.state.settlements.filter((x) => x.owner === f.id && !x.autoBuild)) setAutoBuild(ctx, s.id, true);
    };
    for (let i = 0; i < 30; i++) { auto(a); runTurn(a); }
    const b = loadGame(data, saveGame(a));
    for (let i = 0; i < 20; i++) { auto(a); runTurn(a); auto(b); runTurn(b); }
    expect(saveGame(b)).toBe(saveGame(a));
  });
});
