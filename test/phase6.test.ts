import { describe, it, expect } from "vitest";
import { loadData } from "../src/data";
import { newGame } from "../src/engine/game";
import { foundSettlement } from "../src/engine/settlement";
import { makeContact, setRelation } from "../src/engine/diplomacy";
import { grantTech } from "../src/engine/research";
import { charterForecast, empireTotals, refreshPreviews, updateFog } from "../src/engine/player";
import type { Ctx } from "../src/engine/state";
import passages from "../src/data/passages.json";
import voices from "../src/data/voices.json";

const data = loadData();

function world(factions: string[]): Ctx {
  const ctx = newGame(data, { seed: 21, mapSize: "small", human: null, factions });
  for (const f of ctx.state.factions) {
    const settler = ctx.state.units.find((u) => u.owner === f.id && u.design.payload === "pay_settler_module")!;
    foundSettlement(ctx, f, settler.x, settler.y);
    ctx.state.units = ctx.state.units.filter((u) => u !== settler);
  }
  for (const a of ctx.state.factions) for (const b of ctx.state.factions) if (a !== b) makeContact(ctx, a, b);
  return ctx;
}
const F = (ctx: Ctx, id: string) => ctx.state.factions.find((f) => f.id === id)!;

describe("faction writing", () => {
  it("has a passage for every tech and charter choice", () => {
    const p = passages as Record<string, { faction: string; text: string }>;
    for (const t of data.techs) expect(p[t.id]?.text, t.id).toBeTruthy();
    for (const c of data.charter) expect(p[c.id]?.text, c.id).toBeTruthy();
  });

  it("gives every core faction every voice line, with no em dashes", () => {
    const keys = ["greetWarm", "greetNeutral", "greetCold", "accept", "refuse", "treaty", "pact", "demand", "war", "truce"];
    const lines = (voices as { lines: Record<string, Record<string, string | string[]>> }).lines;
    for (const f of data.factions) for (const k of keys) expect(lines[f.id]?.[k], `${f.id}.${k}`).toBeTruthy();
    expect(JSON.stringify(voices)).not.toContain("\u2014");
    expect(JSON.stringify(passages)).not.toContain("\u2014");
  });
});

describe("charter forecast", () => {
  it("previews a choice without changing the faction", () => {
    const ctx = world(["anthropic", "openai"]);
    const f = F(ctx, "anthropic");
    refreshPreviews(ctx, f);
    const before = JSON.stringify(f.charter);
    const now = empireTotals(ctx, f);
    const alt = data.charter.find((c) => c.category === "economy" && c.id !== f.charter.economy)!;
    const fc = charterForecast(ctx, f, "economy", alt.id);
    expect(JSON.stringify(f.charter)).toBe(before);
    expect(empireTotals(ctx, f)).toEqual(now);
    expect(Object.keys(fc).sort()).toEqual(Object.keys(now).sort());
  });
});

describe("faction specials", () => {
  it("Open Weights shares Meta's research with treaty partners", () => {
    const ctx = world(["meta", "anthropic", "xai"]);
    const m = F(ctx, "meta"), a = F(ctx, "anthropic"), x = F(ctx, "xai");
    setRelation(ctx, m.id, a.id, "treaty");
    const tech = data.techs.find((t) => t.prereqs.every((p) => m.techs.includes(p) && a.techs.includes(p) && x.techs.includes(p))
      && !m.techs.includes(t.id) && !a.techs.includes(t.id) && !x.techs.includes(t.id))!;
    grantTech(ctx, m, tech.id);
    expect(a.techs).toContain(tech.id);
    expect(x.techs).not.toContain(tech.id);
  });

  it("Indexed World starts DeepMind with the map explored", () => {
    const ctx = world(["deepmind", "openai"]);
    const d = F(ctx, "deepmind"), o = F(ctx, "openai");
    updateFog(ctx, d); updateFog(ctx, o);
    const seen = (f: typeof d) => Array.from(f.explored as ArrayLike<number>).filter((v) => v).length;
    expect(seen(d)).toBeGreaterThan(seen(o));
  });
});
