import { describe, it, expect } from "vitest";
import { generateMap, pickStarts } from "../src/engine/map";
import { Rng } from "../src/engine/rng";
import { isSea } from "../src/engine/state";

describe("map generation", () => {
  const map = generateMap(new Rng(1), { width: 100, height: 50 });
  it("has roughly the requested land share", () => {
    const land = map.tiles.filter((t) => !isSea(t)).length / map.tiles.length;
    expect(land).toBeGreaterThan(0.38);
    expect(land).toBeLessThan(0.52);
  });
  it("has every elevation, rainfall and rockiness level", () => {
    for (const e of [-3, -2, -1, 0, 1, 2, 3]) expect(map.tiles.some((t) => t.elevation === e), `elev ${e}`).toBe(true);
    for (const r of [0, 1, 2]) expect(map.tiles.some((t) => !isSea(t) && t.rainfall === r), `rain ${r}`).toBe(true);
    for (const r of [0, 1, 2]) expect(map.tiles.some((t) => !isSea(t) && t.rockiness === r), `rock ${r}`).toBe(true);
  });
  it("has lattice, rivers, resources and features", () => {
    expect(map.tiles.some((t) => t.cover === "lattice")).toBe(true);
    expect(map.tiles.some((t) => t.river)).toBe(true);
    expect(map.tiles.filter((t) => t.resource !== "none").length).toBeGreaterThan(50);
    expect(map.tiles.some((t) => t.feature === "obelisk")).toBe(true);
  });
  it("is deterministic per seed", () => {
    const again = generateMap(new Rng(1), { width: 100, height: 50 });
    expect(again.tiles.map((t) => t.elevation)).toEqual(map.tiles.map((t) => t.elevation));
  });
  it("places 7 starts on land", () => {
    const starts = pickStarts(new Rng(2), map, 7, 12);
    expect(starts.length).toBe(7);
    for (const s of starts) expect(isSea(s)).toBe(false);
  });
});
