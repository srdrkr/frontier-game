import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { isSea } from "../src/engine/state";
import { Heightfield, SUB } from "../app/map3d/heightfield";
import { panScreen } from "../app/mapShared";

const ctx = newGame(loadData(), { seed: 5, mapSize: "small", human: "anthropic" });
const { map } = ctx.state;
const h = new Heightfield(map);

describe("3D map ground", () => {
  it("keeps every land tile's center above water and every sea tile's below", () => {
    for (const t of map.tiles) {
      const y = h.at(t.x + 0.5, t.y + 0.5);
      if (isSea(t)) expect(y, `${t.x},${t.y}`).toBeLessThan(0);
      else expect(y, `${t.x},${t.y}`).toBeGreaterThan(0);
    }
  });

  it("joins up around the world with no step at the seam", () => {
    for (let r = 0; r < h.rows; r += 7) {
      const z = r / SUB;
      expect(h.at(map.width, z)).toBeCloseTo(h.at(0, z), 6);
      expect(Math.abs(h.at(map.width - 1 / SUB, z) - h.at(0, z))).toBeLessThan(0.45);
    }
  });

  it("recomputes only the changed area, to the same result as a fresh build", () => {
    const t = map.tiles.find((x) => !isSea(x) && x.elevation === 0 && x.x > 3 && x.x < map.width - 3 && x.y > 3 && x.y < map.height - 3)!;
    t.elevation = 2;
    h.compute((t.x - 1) * SUB, (t.y - 1) * SUB, (t.x + 2) * SUB, (t.y + 2) * SUB);
    expect(h.data).toEqual(new Heightfield(map).data);
    t.elevation = 0;
  });
});

describe("isometric camera", () => {
  it("pans along the screen and wraps around the world", () => {
    const c = panScreen({ cx: 1, cy: 10, zoom: 1 }, -4, 0, 80, 40);
    expect(c.cx).toBeCloseTo(81 - 4 * Math.SQRT1_2);
    expect(c.cy).toBeCloseTo(10 + 4 * Math.SQRT1_2);
    expect(panScreen({ cx: 1, cy: 1, zoom: 1 }, 0, -40, 80, 40).cy).toBe(0);
  });
});
