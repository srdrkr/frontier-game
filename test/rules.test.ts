import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { computeRatings } from "../src/engine/ratings";
import { setCharter, techCost } from "../src/engine/research";
import { foundSettlement, wasteFraction } from "../src/engine/settlement";
import { designRows, makeDesign } from "../src/engine/units";
import { resolveCombat } from "../src/engine/combat";
import { createUnit } from "../src/engine/units";
import { isSea } from "../src/engine/state";

const data = loadData();
const fresh = () => newGame(data, { seed: 3, mapSize: "small" });

describe("rules", () => {
  it("charter choices change ratings, and hated choices are locked", () => {
    const ctx = fresh();
    const f = ctx.state.factions.find((x) => x.id === "anthropic")!;
    f.techs.push("f_drills", "i_ethics");
    const before = computeRatings(data, f);
    expect(setCharter(ctx, f, "governance", "ch_directorate")).toBe(true);
    expect(f.ratings.order).toBe(before.order + 2);
    expect(f.ratings.coordination).toBe(before.coordination - 2);
    f.techs.push("f_alignment");
    expect(setCharter(ctx, f, "horizon", "ch_total_alignment")).toBe(false);
  });

  it("favored choice adds +1 to its first bonus", () => {
    const ctx = fresh();
    const f = ctx.state.factions.find((x) => x.id === "anthropic")!; // favors Open Assembly
    f.techs.push("i_ethics");
    setCharter(ctx, f, "governance", "ch_open_assembly");
    expect(f.ratings.coordination).toBe(2 + 2 + 1);
  });

  it("tech cost rises with techs known and falls when contacts know it", () => {
    const ctx = fresh();
    const [a, b] = ctx.state.factions;
    const c0 = techCost(ctx, a!, "r_navigation");
    a!.techsLearned = 10;
    expect(techCost(ctx, a!, "r_navigation")).toBeGreaterThan(c0);
    const before = techCost(ctx, a!, "r_navigation");
    a!.contacts.push(b!.id);
    b!.techs.push("r_navigation");
    expect(techCost(ctx, a!, "r_navigation")).toBeLessThan(before);
  });

  it("unit cost follows payload, shielding, frame and core", () => {
    const ctx = fresh();
    const cheap = designRows(ctx, makeDesign(ctx, "frame_walker", "pay_sidearm", "sh_none", "core_fission"));
    const big = designRows(ctx, makeDesign(ctx, "frame_crawler", "pay_coil_cannon", "sh_weave", "core_fission"));
    const fusion = designRows(ctx, makeDesign(ctx, "frame_crawler", "pay_coil_cannon", "sh_weave", "core_fusion"));
    expect(big).toBeGreaterThan(cheap);
    expect(fusion).toBeLessThan(big);
  });

  it("waste grows with distance from the Seat", () => {
    const ctx = fresh();
    const f = ctx.state.factions[0]!;
    const land = ctx.state.map.tiles.filter((t) => !isSea(t) && t.owner === null);
    const seat = foundSettlement(ctx, f, land[0]!.x, land[0]!.y);
    const far = land.find((t) => Math.abs(t.x - seat.x) > 12 && t.owner === null)!;
    const s2 = foundSettlement(ctx, f, far.x, far.y);
    expect(wasteFraction(ctx, f, seat)).toBe(0);
    expect(wasteFraction(ctx, f, s2)).toBeGreaterThan(0);
  });

  it("stronger units usually win", () => {
    const ctx = fresh();
    const [a, b] = ctx.state.factions;
    const land = ctx.state.map.tiles.find((t) => !isSea(t) && t.rockiness === 0 && !t.river && t.cover === "none")!;
    let wins = 0;
    for (let i = 0; i < 200; i++) {
      const strong = createUnit(ctx, a!.id, makeDesign(ctx, "frame_walker", "pay_coil_cannon", "sh_none", "core_fission"), land.x, land.y, null);
      const weak = createUnit(ctx, b!.id, makeDesign(ctx, "frame_walker", "pay_sidearm", "sh_plate", "core_fission"), land.x, land.y, null);
      if (resolveCombat(ctx, strong, weak).attackerWon) wins++;
      ctx.state.units = [];
    }
    expect(wins).toBeGreaterThan(180);
  });
});
