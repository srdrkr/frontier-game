import { loadData } from "../data";
import type { GameResult } from "./playGame";

const data = loadData();
const name = (id: string) => [...data.factions, ...data.expansionFactions].find((f) => f.id === id)?.name ?? id;
const charterName = (id: string) => data.charter.find((c) => c.id === id)?.name ?? id;

/** Wilson score interval for a proportion, 95%. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96, p = k / n;
  const den = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface Summary {
  id: string;
  games: number;
  wins: number;
  winRate: number;
  ci: [number, number];
  avgRank: number;
  eliminated: number;
  avgScoreShare: number;
}

export function summarize(results: GameResult[]): Summary[] {
  const ids = [...new Set(results.flatMap((r) => r.factions.map((f) => f.id)))];
  return ids.map((id) => {
    const rows = results.map((r) => ({ r, f: r.factions.find((f) => f.id === id) })).filter((x) => x.f);
    const wins = rows.filter((x) => x.r.winner === id).length;
    return {
      id,
      games: rows.length,
      wins,
      winRate: wins / rows.length,
      ci: wilson(wins, rows.length),
      avgRank: avg(rows.map((x) => x.f!.rank)),
      eliminated: rows.filter((x) => !x.f!.alive).length / rows.length,
      avgScoreShare: avg(rows.map((x) => x.f!.score / Math.max(1, x.r.factions.reduce((a, f) => a + f.score, 0)))),
    };
  }).sort((a, b) => b.winRate - a.winRate);
}

export function report(results: GameResult[], meta: { maxTurns: number; mapSize: string; overrides?: string; seconds: number }): string {
  const S = summarize(results);
  const n = results.length;
  const lines: string[] = [];
  lines.push(`# Balance report`, ``);
  lines.push(`${n} games, ${meta.mapSize} map, up to ${meta.maxTurns} turns, ${meta.seconds.toFixed(0)}s wall time.${meta.overrides ? ` Overrides: \`${meta.overrides}\`` : ""}`, ``);
  const inBand = S.every((s) => s.winRate <= 0.2);
  lines.push(`Target: no faction above 20% wins. ${inBand ? "Met." : "Not met."}`, ``);
  lines.push(`| Faction | Win rate | 95% range | Avg rank | Score share | Eliminated |`);
  lines.push(`| --- | --- | --- | --- | --- | --- |`);
  for (const s of S) lines.push(`| ${name(s.id)} | ${pct(s.winRate)} | ${pct(s.ci[0])} to ${pct(s.ci[1])} | ${s.avgRank.toFixed(2)} | ${pct(s.avgScoreShare)} | ${pct(s.eliminated)} |`);
  lines.push(``);
  const kinds = new Map<string, number>();
  for (const r of results) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
  lines.push(`Victory types: ${[...kinds].map(([k, v]) => `${k} ${pct(v / n)}`).join(", ")}. Average length ${avg(results.map((r) => r.turns)).toFixed(0)} turns.`, ``);
  lines.push(`## Faction detail (averages at game end)`, ``);
  lines.push(`| Faction | Settlements | Pop | Techs | Landmarks | Blooms | Wars declared | Captures | Losses | 2nd settlement by turn |`);
  lines.push(`| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`);
  for (const s of S) {
    const rows = results.flatMap((r) => r.factions.filter((f) => f.id === s.id));
    lines.push(`| ${name(s.id)} | ${avg(rows.map((f) => f.settlements)).toFixed(1)} | ${avg(rows.map((f) => f.pop)).toFixed(0)} | ${avg(rows.map((f) => f.techs)).toFixed(0)} | ${avg(rows.map((f) => f.landmarks)).toFixed(1)} | ${avg(rows.map((f) => f.blooms)).toFixed(1)} | ${avg(rows.map((f) => f.wars)).toFixed(1)} | ${avg(rows.map((f) => f.captured)).toFixed(1)} | ${avg(rows.map((f) => f.lost)).toFixed(1)} | ${avg(rows.map((f) => f.firstSettlement2 ?? 999)).toFixed(0)} |`);
  }
  lines.push(``, `## Charter at game end (most common per faction)`, ``);
  lines.push(`| Faction | Governance | Economy | Values | Horizon |`);
  lines.push(`| --- | --- | --- | --- | --- |`);
  for (const s of S) {
    const rows = results.flatMap((r) => r.factions.filter((f) => f.id === s.id));
    const top = (i: number) => {
      const c = new Map<string, number>();
      for (const f of rows) c.set(f.charter[i]!, (c.get(f.charter[i]!) ?? 0) + 1);
      const [id, k] = [...c].sort((a, b) => b[1] - a[1])[0]!;
      return `${charterName(id)} (${pct(k / rows.length)})`;
    };
    lines.push(`| ${name(s.id)} | ${top(0)} | ${top(1)} | ${top(2)} | ${top(3)} |`);
  }
  return lines.join("\n") + "\n";
}
