import { startHumanTurn } from "./player";
import { RATINGS } from "../../spec/schema";
import type { GameData } from "../data";
import { generateMap, pickStarts } from "./map";
import { computeRatings } from "./ratings";
import { clampSliders, grantTech } from "./research";
import { Rng } from "./rng";
import { Ctx, FactionState, GameState } from "./state";
import { createUnit, makeDesign } from "./units";

export interface NewGameOptions {
  seed: number;
  mapSize?: string; // tiny..huge
  /** Many small lands instead of a few big ones. */
  islands?: boolean;
  factions?: string[]; // ids; defaults to the 7 core factions
  human?: string | null;
  turnLimit?: number;
  difficulty?: string;
}

export function starterDesigns(ctx: Ctx) {
  return {
    settler: makeDesign(ctx, "frame_walker", "pay_settler_module", "sh_none", "core_fission"),
    shapers: makeDesign(ctx, "frame_walker", "pay_shapers_kit", "sh_none", "core_fission"),
    scout: makeDesign(ctx, "frame_walker", "pay_sidearm", "sh_none", "core_fission"),
    defender: makeDesign(ctx, "frame_walker", "pay_sidearm", "sh_none", "core_fission"),
  };
}

export function newGame(data: GameData, opts: NewGameOptions): Ctx {
  const rng = new Rng(opts.seed);
  const size = data.rules.mapSizes.find((m) => m.id === (opts.mapSize ?? "standard"))!;
  const map = generateMap(rng, { width: size.width, height: size.height, islands: opts.islands });
  const ids = opts.factions ?? data.factions.map((f) => f.id);
  const defs = ids.map((id) => [...data.factions, ...data.expansionFactions].find((f) => f.id === id)!);
  const state: GameState = {
    turn: 1, rng, seed: opts.seed, map, factions: [], settlements: [], units: [], landmarkOwners: {},
    nextId: 1, difficulty: opts.difficulty ?? "practitioner", log: [], over: null, warming: 0, seaLevel: 0, turnLimit: opts.turnLimit,
    relations: [], offers: [], market: null,
    assembly: { founded: null, lastSession: -999, chair: null, trade: 0, banLifted: false, pending: null, history: [] },
  };
  const ctx: Ctx = { data, state };
  const defaults = Object.fromEntries(
    (["governance", "economy", "values", "horizon"] as const).map((c) => [c, data.charter.find((x) => x.category === c && x.isDefault)!.id]),
  ) as FactionState["charter"];
  const starts = pickStarts(rng, map, defs.length, data.rules.game.minSeatDistance, opts.islands);
  // pickStarts returns sites best first. Shuffle so no faction always gets the best seat.
  for (let i = starts.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [starts[i], starts[j]] = [starts[j]!, starts[i]!];
  }
  defs.forEach((def, i) => {
    const f: FactionState = {
      id: def.id, def, human: def.id === opts.human, alive: true, credits: data.rules.game.startingCredits, labsBox: 0,
      techs: [], researching: null, techsLearned: 0, charter: { ...defaults }, charterSwitchTurns: 0,
      sliders: { credits: 40, labs: 50, morale: 10 }, contacts: [], atWar: [], designs: [], builtDesigns: [],
      landmarks: [], orbitals: {}, ratings: Object.fromEntries(RATINGS.map((r) => [r, 0])) as FactionState["ratings"],
      seatId: null, nameIndex: 0, victory: null, standing: 2, memory: [], datalinks: [],
    };
    f.ratings = computeRatings(data, f);
    clampSliders(ctx, f);
    state.factions.push(f);
    const d = starterDesigns(ctx);
    f.designs.push(d.settler, d.shapers, d.scout, d.defender);
    const s = starts[i]!;
    const kit = data.rules.game.startingKit as Record<string, number>;
    for (const [kind, n] of Object.entries(kit)) {
      const design = d[kind as keyof typeof d];
      for (let k = 0; k < n; k++) {
        const u = createUnit(ctx, f.id, design, s.x, s.y, null);
        if (kind === "scout") u.role = "scout";
      }
    }
    if (def.startingKit?.credits) f.credits += def.startingKit.credits;
  });
  for (const f of ctx.state.factions) if (f.def.startTech) { grantTech(ctx, f, f.def.startTech, "brought from Earth"); f.techsLearned = 0; }
  for (const f of ctx.state.factions) if (f.human) startHumanTurn(ctx, f);
  return ctx;
}
