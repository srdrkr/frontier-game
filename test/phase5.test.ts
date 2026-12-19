import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { runTurn } from "../src/engine/turn";
import { foundSettlement } from "../src/engine/settlement";
import {
  answerOffer, applyDeal, canDeclareWar, declareWar, evaluateDeal, giveNotice, makeContact, mood, propose, relState, remember,
  setRelation, tradeLinks, victoryAllies,
} from "../src/engine/diplomacy";
import { callSession, castVote, proposalOptions, resolveSession, tally, votesOf } from "../src/engine/assembly";
import { canStartComputeCorner, checkVictory, computeCornerPrice, startComputeCorner } from "../src/engine/victory";
import { intrusionOptions, performIntrusion } from "../src/engine/intrusion";
import { designStats, previewDesign, retireDesign, saveDesign, validateDesign } from "../src/engine/workshop";
import { createUnit, makeDesign } from "../src/engine/units";
import type { Ctx, FactionState } from "../src/engine/state";
import { saveGame, loadGame } from "../src/engine/save";

const data = loadData();

/** A small game where every faction has a few settlements and has met everyone. */
function world(human: string | null = null): Ctx {
  const ctx = newGame(data, { seed: 11, mapSize: "small", human, factions: ["anthropic", "openai", "meta", "xai"] });
  for (const f of ctx.state.factions) {
    const settler = ctx.state.units.find((u) => u.owner === f.id && u.design.payload === "pay_settler_module")!;
    foundSettlement(ctx, f, settler.x, settler.y);
    ctx.state.units = ctx.state.units.filter((u) => u !== settler);
  }
  for (const a of ctx.state.factions) for (const b of ctx.state.factions) if (a !== b) makeContact(ctx, a, b);
  return ctx;
}
const F = (ctx: Ctx, id: string) => ctx.state.factions.find((f) => f.id === id)!;

describe("diplomacy", () => {
  it("tracks relations and keeps atWar in sync", () => {
    const ctx = world();
    const a = F(ctx, "anthropic"), b = F(ctx, "openai");
    expect(relState(ctx, a.id, b.id)).toBe("contact");
    expect(declareWar(ctx, a, b.id)).toBe(true);
    expect(a.atWar).toContain(b.id);
    expect(b.atWar).toContain(a.id);
    applyDeal(ctx, a, b, { kind: "truce" });
    expect(relState(ctx, a.id, b.id)).toBe("truce");
    expect(a.atWar).not.toContain(b.id);
  });

  it("explains mood and moves it with memory", () => {
    const ctx = world();
    const a = F(ctx, "anthropic"), b = F(ctx, "openai");
    const before = mood(ctx, a, b).score;
    remember(ctx, a, b.id, "Gave us gifts", 3, 40);
    const after = mood(ctx, a, b);
    expect(after.score).toBeGreaterThan(before);
    expect(after.reasons.some((r) => r.text === "Gave us gifts")).toBe(true);
  });

  it("makes breaking a treaty without notice treachery, and notice clean", () => {
    const ctx = world();
    const a = F(ctx, "openai"), b = F(ctx, "anthropic"), c = F(ctx, "meta");
    setRelation(ctx, a.id, b.id, "treaty");
    expect(canDeclareWar(ctx, a, b.id).treachery).toBe(true);
    const s0 = a.standing;
    declareWar(ctx, a, b.id);
    // Constitution doubles the drop for breaking a deal with Anthropic.
    expect(a.standing).toBe(s0 + 4);
    setRelation(ctx, a.id, c.id, "treaty");
    const s1 = a.standing;
    expect(giveNotice(ctx, a, c.id)).toBe(true);
    ctx.state.turn += 1;
    runTurn(ctx);
    expect(relState(ctx, a.id, c.id)).toBe("contact");
    expect(a.standing).toBe(s1);
  });

  it("evaluates deals before they are made and applies them", () => {
    const ctx = world();
    const a = F(ctx, "anthropic"), b = F(ctx, "openai");
    remember(ctx, b, a.id, "Gave us gifts", 5, 40);
    const v = evaluateDeal(ctx, b, a, { kind: "treaty" });
    expect(v.accept).toBe(true);
    expect(propose(ctx, a, b, { kind: "treaty" }).accepted).toBe(true);
    expect(relState(ctx, a.id, b.id)).toBe("treaty");
    // A gift is always taken.
    a.credits = 100;
    expect(propose(ctx, a, b, { kind: "trade", give: { credits: 50 }, get: {} }).accepted).toBe(true);
    expect(a.credits).toBe(50);
  });

  it("gives treaty partners trade income", () => {
    const ctx = world();
    for (let i = 0; i < 3; i++) runTurn(ctx);
    const a = F(ctx, "anthropic"), b = F(ctx, "meta");
    setRelation(ctx, a.id, b.id, "treaty");
    const s = ctx.state.settlements.find((x) => x.owner === a.id)!;
    s.last.power = 16; s.last.trade = 0;
    const t = ctx.state.settlements.find((x) => x.owner === b.id)!;
    t.last.power = 16; t.last.trade = 0;
    const links = tradeLinks(ctx, a, s);
    expect(links[0]?.amount).toBe(2);
    setRelation(ctx, a.id, b.id, "pact");
    expect(tradeLinks(ctx, a, s)[0]?.amount).toBe(4);
  });

  it("sends AI offers to the human and applies the answer", () => {
    const ctx = world("anthropic");
    const h = F(ctx, "anthropic"), ai = F(ctx, "meta");
    const r = propose(ctx, ai, h, { kind: "treaty" });
    expect(r.pending).toBe(true);
    const offer = ctx.state.offers[0]!;
    expect(answerOffer(ctx, h, offer.id, true)).toBe("Agreed.");
    expect(relState(ctx, h.id, ai.id)).toBe("treaty");
  });
});

describe("victories", () => {
  it("Dominion: everyone else in Submission", () => {
    const ctx = world();
    const w = F(ctx, "xai");
    for (const f of ctx.state.factions) if (f !== w) setRelation(ctx, w.id, f.id, "submission", w.id);
    checkVictory(ctx, () => 0);
    expect(ctx.state.over).toMatchObject({ winner: "xai", kind: "Dominion" });
  });

  it("Dominion is not won by a world of allies", () => {
    const ctx = world();
    const w = F(ctx, "xai");
    for (const f of ctx.state.factions) if (f !== w) setRelation(ctx, w.id, f.id, "pact");
    checkVictory(ctx, () => 0);
    expect(ctx.state.over).toBeNull();
  });

  it("Mandate: a Supreme Chair with a majority of all votes", () => {
    const ctx = world();
    const w = F(ctx, "meta");
    w.techs.push("i_assembly", "i_chair");
    ctx.state.assembly.founded = 1;
    // Make everyone love Meta and give Meta the population.
    for (const f of ctx.state.factions) if (f !== w) remember(ctx, f, w.id, "Gave us gifts", 20, 100);
    expect(proposalOptions(ctx, w).find((p) => p.id === "prop_supreme_chair")!.ok).toBe(true);
    expect(callSession(ctx, w, "prop_supreme_chair")).toBe(true);
    const t = tally(ctx, ctx.state.assembly.pending!);
    expect(t.counts[w.id]! * 2).toBeGreaterThan(t.total);
    resolveSession(ctx);
    expect(ctx.state.over).toMatchObject({ winner: "meta", kind: "Mandate" });
  });

  it("Assembly waits a turn for the human's vote on AI sessions", () => {
    const ctx = world("anthropic");
    const ai = F(ctx, "openai"), h = F(ctx, "anthropic");
    ctx.state.assembly.founded = 1;
    ai.techs.push("i_assembly");
    expect(callSession(ctx, ai, "prop_elect_chair")).toBe(true);
    resolveSession(ctx);
    expect(ctx.state.assembly.pending).not.toBeNull();
    castVote(ctx, h, "abstain");
    ctx.state.turn++;
    resolveSession(ctx);
    expect(ctx.state.assembly.pending).toBeNull();
    expect(ctx.state.assembly.history.length).toBe(1);
    expect(votesOf(ctx, h)).toBeGreaterThan(0);
  });

  it("Market: the Compute Corner wins after its countdown, and fails if the Seat falls", () => {
    const ctx = world();
    const w = F(ctx, "openai");
    w.techs.push("m_market");
    const price = computeCornerPrice(ctx, w);
    expect(price).toBeGreaterThan(0);
    expect(canStartComputeCorner(ctx, w).ok).toBe(false);
    w.credits = price;
    expect(startComputeCorner(ctx, w)).toBe(true);
    expect(w.credits).toBe(0);
    ctx.state.turn = ctx.state.market!.completes;
    checkVictory(ctx, () => 0);
    expect(ctx.state.over).toMatchObject({ winner: "openai", kind: "Market" });

    const ctx2 = world();
    const w2 = F(ctx2, "openai");
    w2.techs.push("m_market");
    w2.credits = computeCornerPrice(ctx2, w2);
    startComputeCorner(ctx2, w2);
    ctx2.state.settlements.find((s) => s.id === w2.seatId)!.owner = "meta";
    checkVictory(ctx2, () => 0);
    expect(ctx2.state.market).toBeNull();
    expect(ctx2.state.over).toBeNull();
  });

  it("shares a victory with Pact partners", () => {
    const ctx = world();
    const a = F(ctx, "anthropic"), b = F(ctx, "openai");
    setRelation(ctx, a.id, b.id, "pact");
    expect(victoryAllies(ctx, a)).toEqual(["anthropic", "openai"]);
  });
});

describe("intrusion", () => {
  it("lists actions with odds and costs, and resolves one", () => {
    const ctx = world();
    const f = F(ctx, "xai"), target = F(ctx, "meta");
    f.techs.push("f_infiltration");
    const s = ctx.state.settlements.find((x) => x.owner === target.id)!;
    const d = makeDesign(ctx, "frame_walker", "pay_intrusion_kit", "sh_none", "core_fission");
    const u = createUnit(ctx, f.id, d, s.x + 1, s.y, null);
    u.movesLeft = 3;
    const opts = intrusionOptions(ctx, f, u, s);
    const link = opts.find((o) => o.id === "int_datalink")!;
    expect(link.ok).toBe(true);
    expect(link.odds).toBeGreaterThan(0.5);
    const res = performIntrusion(ctx, f, u, s.id, "int_datalink");
    expect(typeof res.text).toBe("string");
    if (res.success) expect(f.datalinks).toContain(s.id);
  });
});

describe("workshop", () => {
  it("validates, previews, saves and retires designs", () => {
    const ctx = world();
    const f: FactionState = F(ctx, "anthropic");
    const spec = { frame: "frame_walker", payload: "pay_sidearm", shielding: "sh_none", core: "core_fission", modules: [] };
    expect(validateDesign(ctx, f, spec)).toEqual([]);
    expect(validateDesign(ctx, f, { ...spec, frame: "frame_jet" }).length).toBeGreaterThan(0);
    const stats = designStats(ctx, previewDesign(ctx, spec));
    expect(stats.moves).toBe(1);
    const saved = saveDesign(ctx, f, spec, "Home Guard");
    expect(Array.isArray(saved)).toBe(false);
    expect(f.designs.find((d) => d.name === "Home Guard")?.custom).toBe(true);
    expect(retireDesign(ctx, f, (saved as { id: string }).id)).toBe(true);
  });
});

describe("save compatibility", () => {
  it("round-trips diplomacy state", () => {
    const ctx = world();
    setRelation(ctx, "anthropic", "openai", "treaty");
    const back = loadGame(data, saveGame(ctx));
    expect(relState(back, "anthropic", "openai")).toBe("treaty");
  });
});
