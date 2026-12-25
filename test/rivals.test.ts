import { describe, expect, it } from "vitest";
import { ending, moments } from "../app/endings";
import { loadData } from "../src/data";
import { cargo, moveToward } from "../src/engine/actions";
import { chooseBuild, updateDesigns } from "../src/engine/ai";
import { landId, planCampaign, threatsTo } from "../src/engine/campaign";
import { strengths } from "../src/engine/combat";
import { makeContact, relState, setRelation } from "../src/engine/diplomacy";
import { newGame } from "../src/engine/game";
import { answerIncident, incidentOf, rollIncident } from "../src/engine/incidents";
import { findPath, passable, sailing } from "../src/engine/movement";
import { board, boardable, humanFaction } from "../src/engine/player";
import { loadGame, saveGame } from "../src/engine/save";
import { captureSettlement } from "../src/engine/actions";
import { type Ctx, finalBid, firstSeats, isSea, neighbors, seatsToRule, type Tile, tileAt } from "../src/engine/state";
import { runTurn } from "../src/engine/turn";
import { createUnit, industryMult, makeDesign } from "../src/engine/units";
import { checkVictory, seatsHeld } from "../src/engine/victory";

const data = loadData();
const start = (turns = 8, islands = false) => {
  const ctx = newGame(data, { seed: 5, mapSize: "small", human: "deepmind", turnLimit: 300, islands });
  const me = humanFaction(ctx)!;
  for (const u of ctx.state.units) if (u.owner === me.id) u.auto = true;
  for (let i = 0; i < turns; i++) runTurn(ctx);
  return { ctx, me, foe: ctx.state.factions.find((f) => f.id === "xai")! };
};
const walker = (ctx: Ctx, owner: string, t: Tile) => { const u = createUnit(ctx, owner, makeDesign(ctx, "frame_walker", "pay_pulse_rifle", "sh_none", "core_fission"), t.x, t.y, null); u.movesLeft = 3; return u; };
const shore = (ctx: Ctx) => ctx.state.map.tiles.find((t) => !isSea(t) && t.settlement === null && neighbors(ctx.state.map, t.x, t.y).some((n) => n.elevation === -1))!;

describe("crossing water", () => {
  it("needs Deep Navigation for the shallows and Naval Doctrine for open sea", () => {
    const { ctx, me } = start(), u = walker(ctx, me.id, shore(ctx)), shelf = ctx.state.map.tiles.find((t) => t.elevation === -1)!, deep = ctx.state.map.tiles.find((t) => t.elevation === -3)!;
    me.techs = me.techs.filter((t) => t !== "r_navigation" && t !== "f_naval");
    expect([sailing(ctx, me.id), passable(ctx, u, shelf), passable(ctx, u, deep)]).toEqual([0, false, false]);
    me.techs.push("r_navigation");
    expect([passable(ctx, u, shelf), passable(ctx, u, deep)]).toEqual([true, false]);
    me.techs.push("f_naval");
    expect(passable(ctx, u, deep)).toBe(true);
  });
  it("lets a walker reach another island", () => {
    const { ctx, me } = start(8, true), home = ctx.state.settlements.find((s) => s.owner === me.id)!;
    const far = ctx.state.map.tiles.find((t) => !isSea(t) && landId(ctx, t.x, t.y) !== landId(ctx, home.x, home.y) && t.settlement === null)!;
    const u = walker(ctx, me.id, tileAt(ctx.state.map, home.x, home.y)!);
    me.techs = me.techs.filter((t) => t !== "r_navigation" && t !== "f_naval");
    expect(findPath(ctx, u, far.x, far.y, 9000)).toBeNull();
    me.techs.push("r_navigation", "f_naval");
    expect(findPath(ctx, u, far.x, far.y, 9000)!.some(isSea)).toBe(true);
  });
  it("makes rafts weak in a fight", () => {
    const { ctx, me, foe } = start(), land = shore(ctx), sea = neighbors(ctx.state.map, land.x, land.y).find(isSea)!;
    const a = walker(ctx, me.id, land), raft = walker(ctx, foe.id, sea), dry = walker(ctx, foe.id, land);
    expect(strengths(ctx, a, raft, sea).d).toBeLessThan(strengths(ctx, a, dry, land).d);
    expect(strengths(ctx, raft, a, land).a).toBeCloseTo(strengths(ctx, dry, a, land).a * 0.6, 1);
  });
  it("carries units on a transport and drops them when they step off", () => {
    const { ctx, me } = start(), land = shore(ctx), sea = neighbors(ctx.state.map, land.x, land.y).filter((t) => t.elevation === -1);
    const ship = createUnit(ctx, me.id, makeDesign(ctx, "frame_skiff", "pay_transport_bay", "sh_none", "core_fission"), sea[0]!.x, sea[0]!.y, null);
    ship.movesLeft = 12;
    const men = [0, 1, 2].map(() => walker(ctx, me.id, land));
    expect(men.map((u) => board(ctx, u.id))).toEqual([true, true, false]); // a skiff holds two
    expect(boardable(ctx, men[2]!.id)).toBeNull();
    const to = neighbors(ctx.state.map, ship.x, ship.y).find((t) => isSea(t) && !ctx.state.units.some((u) => u.x === t.x && u.y === t.y))!;
    moveToward(ctx, ship, to.x, to.y);
    expect([men[0]!.x, men[0]!.y]).toEqual([ship.x, ship.y]);
    expect(cargo(ctx, ship)).toHaveLength(2);
    Object.assign(ship, { x: sea[0]!.x, y: sea[0]!.y }); Object.assign(men[0]!, { x: ship.x, y: ship.y, movesLeft: 3 });
    ctx.state.units = ctx.state.units.filter((u) => u === ship || men.includes(u));
    moveToward(ctx, men[0]!, land.x, land.y);
    expect(men[0]!.aboard).toBeUndefined();
    expect(cargo(ctx, ship)).toHaveLength(1);
  });
});

describe("campaigns", () => {
  it("gather, set out, warn the target, and pay out when the force is gone", () => {
    const { ctx, me, foe } = start(12);
    makeContact(ctx, me, foe); setRelation(ctx, me.id, foe.id, "war");
    for (const f of [me, foe]) f.techs.push(...["r_navigation", "f_naval"].filter((t) => !f.techs.includes(t)));
    const from = ctx.state.settlements.find((s) => s.owner === foe.id)!, target = ctx.state.settlements.find((s) => s.owner === me.id)!;
    foe.campaign = { enemy: me.id, target: target.id, from: from.id, stage: "gather", since: ctx.state.turn, force: [], bySea: true };
    const attackers = Array.from({ length: 8 }, () => createUnit(ctx, foe.id, makeDesign(ctx, "frame_crawler", "pay_pulse_rifle", "sh_none", "core_fission"), from.x, from.y, null));
    planCampaign(ctx, foe);
    expect(foe.campaign.stage).toBe("go");
    expect(ctx.state.log.at(-1)!.text).toContain(target.name);
    expect(threatsTo(ctx, me)).toHaveLength(1);
    expect(threatsTo(ctx, me)[0]!.left).toBeGreaterThanOrEqual(8);
    const before = me.credits;
    ctx.state.units = ctx.state.units.filter((u) => u.owner !== foe.id); void attackers;
    planCampaign(ctx, foe);
    expect(foe.campaign).toBeUndefined();
    expect(me.credits).toBeGreaterThan(before);
  });
});

describe("the Keystone", () => {
  it("goes to whoever holds its settlement when it opens", () => {
    const { ctx, me, foe } = start(12), s = ctx.state.settlements.find((x) => x.owner === foe.id)!;
    s.size = 5; s.landmarksHere.push("lm_keystone"); foe.landmarks.push("lm_keystone");
    ctx.state.waking = { settlement: s.id, holder: foe.id, started: ctx.state.turn, opens: ctx.state.turn + 12 };
    const back = loadGame(data, saveGame(ctx));
    expect(back.state.waking).toEqual(ctx.state.waking);
    captureSettlement(ctx, me, s.id);
    checkVictory(ctx, () => 0);
    expect(ctx.state.over).toBeNull();
    expect(ctx.state.waking.holder).toBe(me.id);
    expect(me.landmarks).toContain("lm_keystone"); expect(foe.landmarks).not.toContain("lm_keystone");
    ctx.state.turn = ctx.state.waking.opens;
    checkVictory(ctx, () => 0);
    expect(ctx.state.over).toMatchObject({ winner: me.id, kind: "Convergence" });
  });
  it("can be rebuilt if its settlement is destroyed", () => {
    const { ctx, foe } = start(12), s = ctx.state.settlements.find((x) => x.owner === foe.id)!;
    ctx.state.waking = { settlement: s.id, holder: foe.id, started: 1, opens: 99 }; ctx.state.landmarkOwners["lm_keystone"] = foe.id;
    ctx.state.settlements = ctx.state.settlements.filter((x) => x !== s);
    checkVictory(ctx, () => 0);
    expect(ctx.state.waking).toBeUndefined(); expect(ctx.state.landmarkOwners["lm_keystone"]).toBeUndefined();
  });
});

describe("Dominion by first Seats", () => {
  it("starts a clock, stops when one is taken back, and wins at the end", () => {
    const { ctx, me, foe } = start(12), seats = firstSeats(ctx);
    expect(seats).toHaveLength(7); expect(new Set(seats.map((s) => s.firstSeatOf)).size).toBe(7);
    expect(seatsToRule(ctx)).toBe(5);
    for (const s of seats) s.size = 6;
    const others = seats.filter((s) => s.owner !== me.id);
    for (const s of others.slice(0, 3)) captureSettlement(ctx, me, s.id);
    checkVictory(ctx, () => 0);
    expect(seatsHeld(ctx, me)).toBe(4); expect(ctx.state.reign).toBeUndefined();
    captureSettlement(ctx, me, others[3]!.id);
    checkVictory(ctx, () => 0);
    expect(ctx.state.reign).toMatchObject({ holder: me.id, opens: ctx.state.turn + 10 });
    const bid = finalBid(ctx)!;
    expect(bid.what).toBe("Dominion"); expect(others.map((s) => s.id)).toContain(bid.settlement);
    captureSettlement(ctx, foe, others[0]!.id);
    checkVictory(ctx, () => 0);
    expect(ctx.state.reign).toBeUndefined();
    captureSettlement(ctx, me, others[0]!.id);
    checkVictory(ctx, () => 0);
    ctx.state.turn = ctx.state.reign!.opens;
    checkVictory(ctx, () => 0);
    expect(ctx.state.over).toMatchObject({ winner: me.id, kind: "Dominion" });
  });
});

describe("stories about rivals", () => {
  const known = () => { const g = start(12); makeContact(g.ctx, g.me, g.foe); return g; };
  it("every rival answer works, and follow-ups exist", () => {
    for (const i of data.incidents.filter((x) => x.rival)) for (const pick of [0, 1] as const) {
      const { ctx, me, foe } = known(), s = ctx.state.settlements.find((x) => x.owner === me.id)!;
      if (i.rival === "war") setRelation(ctx, me.id, foe.id, "war");
      me.incident = { id: i.id, at: s.id, rival: foe.id };
      expect(incidentOf(ctx, me)?.rival).toBe(foe);
      const r = answerIncident(ctx, me, pick)!;
      expect(r.outcome.then, i.id).toBeTruthy();
      if (r.outcome.next) { expect(data.incidents.find((x) => x.id === r.outcome.next!.id)?.sequel).toBe(true); expect(me.sequels?.at(-1)).toMatchObject({ id: r.outcome.next.id, rival: foe.id }); }
    }
  });
  it("come back on time with the same rival, unless things have changed", () => {
    const { ctx, me, foe } = known(), at = ctx.state.settlements.find((x) => x.owner === me.id)!.id;
    delete me.incident;
    me.sequels = [{ id: "loan2", turn: ctx.state.turn, at, rival: foe.id }];
    rollIncident(ctx, me);
    expect(me.incident).toEqual({ id: "loan2", at, rival: foe.id });
    delete me.incident;
    setRelation(ctx, me.id, foe.id, "war");
    me.sequels = [{ id: "loan2", turn: ctx.state.turn, at, rival: foe.id }];
    rollIncident(ctx, me);
    expect(me.incident).toBeUndefined();
    expect(me.sequels).toEqual([]);
  });
  it("never start as a follow-up, and never decide a human's war for them", () => {
    const { ctx, me } = known();
    for (const f of ctx.state.factions) if (!f.human) makeContact(ctx, f, me);
    for (let k = 0; k < 60; k++) for (const f of ctx.state.factions) {
      delete f.incident; f.incidents = []; f.sequels = []; f.nextIncident = 0;
      rollIncident(ctx, f);
      const got = (f as { incident?: { id: string; rival?: string } }).incident;
      expect(data.incidents.find((x) => x.id === got?.id)?.sequel).toBeFalsy();
      if (!f.human) expect(got?.rival).not.toBe(me.id);
    }
    expect(relState(ctx, me.id, "xai")).not.toBe("none");
  });
});

describe("the last screen", () => {
  it("has its own words for every way to win, share or lose", () => {
    const { ctx, me, foe } = start(12), seen = new Set<string>();
    for (const kind of ["Convergence", "Dominion", "Market", "Mandate", "Time"]) for (const [winner, allies] of [[me.id, []], [foe.id, [me.id]], [foe.id, []]] as const) {
      ctx.state.over = { winner, kind, allies: [...allies] };
      const e = ending(ctx, me);
      expect(e.text).not.toMatch(/[{}]/); expect(e.won).toBe(winner === me.id || allies.length > 0);
      seen.add(e.text);
    }
    expect(seen.size).toBe(15);
  });
  it("remembers the turns that mattered, in order", () => {
    const { ctx, me, foe } = start(12);
    for (let i = 0; i < 12; i++) ctx.state.log.push({ turn: 20 + i, faction: foe.id, kind: "capture", text: `${foe.def.name} captured Town ${i} from ${me.def.name}` });
    ctx.state.log.push({ turn: 60, faction: foe.id, kind: "keystone", text: "The Keystone stands" });
    const m = moments(ctx, me);
    expect(m.length).toBeLessThanOrEqual(7); expect(m.at(-1)!.text).toBe("The Keystone stands");
    expect(m.map((x) => x.year)).toEqual(m.map((x) => x.year).sort((a, b) => a - b));
  });
});

describe("difficulty", () => {
  it("changes what rivals pay and learn, and leaves games without a human even", () => {
    const at = (difficulty: string, human?: string) => { const ctx = newGame(data, { seed: 5, mapSize: "small", human, difficulty }); const f = ctx.state.factions.find((x) => x.id === "meta")!; return industryMult(ctx, f); };
    expect(at("novice", "deepmind")).toBeGreaterThan(at("practitioner", "deepmind"));
    expect(at("frontier", "deepmind")).toBeLessThan(at("practitioner", "deepmind"));
    expect(at("novice", "meta")).toBe(at("frontier", "meta"));
    expect(at("frontier")).toBe(at("novice"));
  });
  it("has the governor man the walls when a force is coming", () => {
    const { ctx, me, foe } = start(12), s = ctx.state.settlements.find((x) => x.owner === me.id)!, from = ctx.state.settlements.find((x) => x.owner === foe.id)!;
    makeContact(ctx, me, foe); setRelation(ctx, me.id, foe.id, "war");
    const d = updateDesigns(ctx, me); s.size = 1;
    for (let i = 0; i < 2; i++) createUnit(ctx, me.id, d.defender, s.x, s.y, null);
    for (let i = 0; i < 12; i++) createUnit(ctx, me.id, d.shapers, s.x, s.y, null);
    const force = [0, 1, 2, 3, 4, 5].map(() => createUnit(ctx, foe.id, d.attacker, from.x, from.y, null).id);
    foe.campaign = { enemy: me.id, target: s.id, from: from.id, stage: "go", since: ctx.state.turn, force, bySea: false };
    expect(chooseBuild(ctx, me, s, d)).toEqual({ kind: "unit", design: d.defender });
  });
});
