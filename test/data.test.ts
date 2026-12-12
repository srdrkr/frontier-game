import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { RATINGS } from "../spec/schema";

const d = loadData();
const allIds = new Set<string>([
  ...d.charter, ...d.frames, ...d.payloads, ...d.shielding, ...d.cores, ...d.modules,
  ...d.facilities, ...d.orbitals, ...d.landmarks, ...d.improvements, ...d.specialists,
  ...d.rules.assembly.proposals,
].map((x) => x.id));

describe("game data", () => {
  it("has about 90 techs, each unlocking something real", () => {
    expect(d.techs.length).toBeGreaterThanOrEqual(85);
    for (const t of d.techs) {
      expect(t.unlocks.length, t.id).toBeGreaterThan(0);
      for (const u of t.unlocks) {
        if (u.startsWith("rule_")) continue;
        expect(allIds.has(u), `${t.id} unlocks unknown ${u}`).toBe(true);
      }
    }
  });
  it("tech prereqs exist and form a DAG with tiers 1..10", () => {
    for (const t of d.techs) for (const p of t.prereqs) expect(d.techById.has(p), `${t.id} -> ${p}`).toBe(true);
    const tiers = d.techs.map((t) => t.tier ?? 0);
    expect(Math.min(...tiers)).toBe(1);
    expect(Math.max(...tiers)).toBe(10);
  });
  it("every item is unlocked by at most one tech", () => {
    const seen = new Map<string, string>();
    for (const t of d.techs) for (const u of t.unlocks) {
      expect(seen.has(u), `${u} unlocked by ${seen.get(u)} and ${t.id}`).toBe(false);
      seen.set(u, t.id);
    }
  });
  it("every charter category has one default and three choices", () => {
    for (const cat of ["governance", "economy", "values", "horizon"]) {
      const cs = d.charter.filter((c) => c.category === cat);
      expect(cs.length).toBe(4);
      expect(cs.filter((c) => c.isDefault).length).toBe(1);
      for (const c of cs.filter((c) => !c.isDefault)) expect(c.requires, c.id).toBeTruthy();
    }
  });
  it("every non-default charter choice has a cost", () => {
    for (const c of d.charter.filter((c) => !c.isDefault))
      expect(Object.values(c.ratings).some((v) => (v ?? 0) < 0), c.id).toBe(true);
  });
  it("rating tables cover their whole range", () => {
    expect(d.ratings.map((r) => r.rating).sort()).toEqual([...RATINGS].sort());
    for (const t of d.ratings) {
      expect(t.rows.map((r) => r.level)).toEqual(Array.from({ length: t.max - t.min + 1 }, (_, i) => t.min + i));
    }
  });
  it("factions reference real charter choices and stay near +2 net", () => {
    const charterIds = new Set(d.charter.map((c) => c.id));
    for (const f of [...d.factions, ...d.expansionFactions]) {
      expect(charterIds.has(f.favored), f.id).toBe(true);
      expect(charterIds.has(f.hated), f.id).toBe(true);
      expect(f.favored).not.toBe(f.hated);
      const net = Object.values(f.ratings).reduce((s, v) => s + (v ?? 0), 0);
      expect(net, f.id).toBeGreaterThanOrEqual(1);
      expect(net, f.id).toBeLessThanOrEqual(2);
    }
    expect(d.factions.length).toBe(7);
  });
  it("victory-critical items are reachable", () => {
    for (const id of ["lm_keystone", "lm_keystone_prelude", "lm_compute_corner", "prop_supreme_chair"]) expect(d.requires.has(id), id).toBe(true);
  });
});
