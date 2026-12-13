// Combine several batch outputs into one report: tsx src/sim/merge.ts --out=dir dirA dirB ...
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { GameResult } from "./playGame";
import { report } from "./report";

const argv = process.argv.slice(2);
const out = argv.find((a) => a.startsWith("--out="))?.slice(6) ?? "sim-results/merged";
const dirs = argv.filter((a) => !a.startsWith("--"));
const results: GameResult[] = dirs.flatMap((d) =>
  readFileSync(`${d}/games.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as GameResult),
);
results.sort((a, b) => a.seed - b.seed);
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/games.jsonl`, results.map((r) => JSON.stringify(r)).join("\n") + "\n");
const md = report(results, { maxTurns: Math.max(...results.map((r) => r.turns)), mapSize: "standard", seconds: results.reduce((a, r) => a + r.ms, 0) / 1000 / 4 });
writeFileSync(`${out}/report.md`, md);
console.log(md);
