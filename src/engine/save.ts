import type { GameData } from "../data";
import { Rng } from "./rng";
import type { Ctx, GameState } from "./state";

export const SAVE_VERSION = 1;

/** Serializes a game to JSON. Faction definitions are stored by id and re-linked from data on load. */
export function saveGame(ctx: Ctx): string {
  const st = ctx.state;
  const plain = {
    ...st,
    rng: st.rng.state,
    factions: st.factions.map((f) => ({ ...f, def: f.def.id })),
  };
  return JSON.stringify({ version: SAVE_VERSION, state: plain });
}

export function loadGame(data: GameData, json: string): Ctx {
  const parsed = JSON.parse(json) as { version: number; state: Record<string, unknown> };
  if (parsed.version !== SAVE_VERSION) throw new Error(`save version ${parsed.version} is not supported`);
  const raw = parsed.state as unknown as Omit<GameState, "rng" | "factions"> & { rng: number; factions: (Omit<GameState["factions"][number], "def"> & { def: string })[] };
  const factions = raw.factions.map((f) => {
    const def = [...data.factions, ...data.expansionFactions].find((d) => d.id === f.def);
    if (!def) throw new Error(`unknown faction ${f.def} in save`);
    const out = { ...f, def };
    out.standing ??= 2; out.memory ??= []; out.datalinks ??= [];
    return out;
  });
  const state = { ...raw, rng: new Rng(raw.rng), factions } as GameState;
  state.relations ??= []; state.offers ??= []; state.market ??= null;
  state.assembly ??= { founded: null, lastSession: -999, chair: null, trade: 0, banLifted: false, pending: null, history: [] };
  // Saves from before diplomacy: rebuild relations from contacts and wars.
  if (!state.relations.length) {
    for (const f of factions) for (const c of f.contacts) {
      if (f.id < c && !state.relations.some((r) => (r.a === f.id && r.b === c) || (r.a === c && r.b === f.id)))
        state.relations.push({ a: f.id, b: c, state: f.atWar.includes(c) ? "war" : "contact", since: raw.turn });
    }
  }
  return { data, state };
}
