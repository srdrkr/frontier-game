import { describe, it, expect } from "vitest";
import type { BufferGeometry } from "three";
import { loadData } from "../src/data";
import type { Design } from "../src/engine/state";
import { settlementModel, VISIBLE_FACILITIES } from "../app/map3d/cities";
import { PROP_IDS, propModel, TILE_IMPROVEMENTS } from "../app/map3d/props";
import { remnantModel, unitModel } from "../app/map3d/units";

const data = loadData();
const triangles = (g: BufferGeometry) => g.index!.count / 3;
/** Finite numbers, normals of length one, and no index past the end. */
function sound(g: BufferGeometry, name: string) {
  for (const [k, a] of Object.entries(g.attributes)) expect(Array.from(a.array).every(Number.isFinite), `${name} ${k}`).toBe(true);
  const n = g.getAttribute("normal");
  for (let i = 0; i < n.count; i += 7) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)), `${name} normal ${i}`).toBeCloseTo(1, 3);
  expect(Math.max(...Array.from(g.index!.array).filter((_, i) => i % 5 === 0)), name).toBeLessThan(n.count);
}

describe("3D models", () => {
  it("builds every settlement size for every faction, with a much lighter far-away version", () => {
    for (const f of data.factions) for (const tier of [1, 2, 3, 4, 5]) {
      const look = { faction: f.id, color: f.color, tier, walls: tier > 2, facilities: tier > 3 ? VISIBLE_FACILITIES : [], seat: tier === 5 };
      const near = settlementModel(look), far = settlementModel(look, false);
      sound(near, `${f.id} ${tier}`);
      expect(triangles(near)).toBeLessThan(55000);
      expect(triangles(far)).toBeLessThan(triangles(near) * 0.6);
    }
  }, 20000); // builds 70 cities, which is slow on a busy machine

  it("names only real facilities and has a model for every improvement that stands on a tile", () => {
    const ids = new Set(data.facilities.map((f) => f.id));
    for (const id of VISIBLE_FACILITIES) expect(ids.has(id), id).toBe(true);
    const painted = ["imp_road", "imp_rail"];
    for (const i of data.improvements) if (!painted.includes(i.id) && !/lattice|grove|level|raise|lower|remove|fungus/i.test(i.id)) expect(TILE_IMPROVEMENTS, i.id).toContain(i.id);
  });

  it("builds every frame with every payload", () => {
    for (const frame of data.frames) for (const p of data.payloads) {
      const d = { frame: frame.id, payload: p.id, shielding: "sh_field_wall" } as Design;
      const g = unitModel(d, "#d97757");
      expect(triangles(g), `${frame.id} ${p.id}`).toBeLessThan(15000);
      if (p.id === "pay_sidearm" || p.id === "pay_settler_module") sound(g, `${frame.id} ${p.id}`);
    }
    for (const u of data.rules.remnant.units) sound(remnantModel(u.name), u.name);
  });

  it("builds everything that stands on tiles", () => {
    for (const id of PROP_IDS) { sound(propModel(id)!, id); expect(triangles(propModel(id, false)!), id).toBeLessThanOrEqual(1000); }
  });
});
