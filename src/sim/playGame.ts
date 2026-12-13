import { loadData, type GameData } from "../data";
import { newGame } from "../engine/game";
import { runTurn, score } from "../engine/turn";

export interface FactionResult {
  id: string;
  alive: boolean;
  settlements: number;
  pop: number;
  techs: number;
  landmarks: number;
  score: number;
  rank: number;
  charter: string[];
  wars: number;
  captured: number;
  lost: number;
  blooms: number;
  firstSettlement2: number | null; // turn the faction reached 2 settlements
}

export interface GameResult {
  seed: number;
  turns: number;
  winner: string;
  kind: string; // Convergence | Dominion | Score
  factions: FactionResult[];
  ms: number;
}

export interface PlayOptions {
  seed: number;
  maxTurns: number;
  mapSize?: string;
  factions?: string[];
  data?: GameData;
}

export function playGame(opts: PlayOptions): GameResult {
  const t0 = Date.now();
  const data = opts.data ?? loadData();
  const ctx = newGame(data, { seed: opts.seed, mapSize: opts.mapSize ?? "standard", factions: opts.factions });
  const second = new Map<string, number>();
  for (let i = 0; i < opts.maxTurns && !ctx.state.over; i++) {
    runTurn(ctx);
    for (const f of ctx.state.factions)
      if (!second.has(f.id) && ctx.state.settlements.filter((s) => s.owner === f.id).length >= 2) second.set(f.id, ctx.state.turn);
  }
  const scores = ctx.state.factions.map((f) => ({ f, s: f.alive ? score(ctx, f) : -1 })).sort((a, b) => b.s - a.s);
  const rank = new Map(scores.map((x, i) => [x.f.id, i + 1]));
  const count = (kind: string, pred: (text: string, fid?: string) => boolean) =>
    ctx.state.log.filter((l) => l.kind === kind && pred(l.text, l.faction));
  const winner = ctx.state.over?.winner ?? scores[0]!.f.id;
  const kind = ctx.state.over?.kind ?? "Score";
  return {
    seed: opts.seed,
    turns: ctx.state.turn - 1,
    winner,
    kind: kind === "Time" ? "Score" : kind,
    ms: Date.now() - t0,
    factions: ctx.state.factions.map((f) => {
      const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
      return {
        id: f.id,
        alive: f.alive,
        settlements: mine.length,
        pop: mine.reduce((a, s) => a + s.size, 0),
        techs: f.techs.length,
        landmarks: f.landmarks.length,
        score: f.alive ? score(ctx, f) : 0,
        rank: rank.get(f.id)!,
        charter: Object.values(f.charter),
        wars: count("war", (_t, fid) => fid === f.id).length,
        captured: count("capture", (_t, fid) => fid === f.id).length,
        lost: count("capture", (t) => t.endsWith(`from ${f.def.name}`)).length,
        blooms: count("bloom", (_t, fid) => fid === f.id).length,
        firstSettlement2: second.get(f.id) ?? null,
      };
    }),
  };
}
