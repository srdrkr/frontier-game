import { describe, expect, it } from "vitest";
import { loadData } from "../src/data";
import { leaderParts, LEADERS } from "../app/map3d/leaders";

describe("leader portraits", () => {
  it("has a bust for every leader of the core factions", () => {
    for (const f of loadData().factions) for (const l of f.leaders) expect(LEADERS, l.name).toContain(l.portrait);
  });
  it("sculpts a sound bust, and only the face changes with mood", () => {
    const a = leaderParts("portrait_satya_nadella", "#00A4EF", "calm")!, b = leaderParts("portrait_satya_nadella", "#00A4EF", "cold")!;
    expect(b.body).toBe(a.body); expect(b.hair).toBe(a.hair); expect(b.head).not.toBe(a.head);
    for (const g of [a.head, b.head, a.body, a.hair, ...a.eyes, a.lid]) {
      for (const v of g.getAttribute("position").array) if (!Number.isFinite(v)) throw new Error("bad vertex");
      expect(g.index!.count / 3).toBeLessThan(150000);
    }
  }, 30000);
  it("knows nothing of leaders it was never given", () => { expect(leaderParts("nobody", "#fff", "calm")).toBeNull(); });
});
