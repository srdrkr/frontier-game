import { describe, it, expect } from "vitest";
import { wilson, summarize } from "../src/sim/report";
import type { GameResult } from "../src/sim/playGame";

describe("balance report", () => {
  it("wilson interval brackets the observed rate", () => {
    const [lo, hi] = wilson(20, 100);
    expect(lo).toBeLessThan(0.2);
    expect(hi).toBeGreaterThan(0.2);
    expect(wilson(0, 10)[0]).toBe(0);
  });
  it("summarize counts wins per faction", () => {
    const f = (id: string, rank: number) => ({ id, alive: true, settlements: 1, pop: 1, techs: 1, landmarks: 0, score: 10 - rank, rank, charter: [], wars: 0, captured: 0, lost: 0, blooms: 0, firstSettlement2: 5 });
    const games: GameResult[] = [
      { seed: 1, turns: 10, winner: "a", kind: "Score", ms: 1, factions: [f("a", 1), f("b", 2)] },
      { seed: 2, turns: 10, winner: "a", kind: "Score", ms: 1, factions: [f("a", 1), f("b", 2)] },
      { seed: 3, turns: 10, winner: "b", kind: "Score", ms: 1, factions: [f("a", 2), f("b", 1)] },
    ];
    const s = summarize(games);
    expect(s.find((x) => x.id === "a")!.wins).toBe(2);
    expect(s.find((x) => x.id === "b")!.winRate).toBeCloseTo(1 / 3);
  });
});
