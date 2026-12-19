import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { Worker } from "node:worker_threads";
import type { GameResult } from "./playGame";
import { report } from "./report";

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, "").split("=");
  return [k!, v.join("=")] as [string, string];
}));
const games = Number(args.get("games") ?? 100);
const maxTurns = Number(args.get("turns") ?? 350);
const workers = Number(args.get("workers") ?? cpus().length);
const mapSize = args.get("size") ?? "standard";
const firstSeed = Number(args.get("seed") ?? 1000);
const out = args.get("out") ?? `sim-results/run-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`;
const overrides = args.get("overrides");

const seeds = Array.from({ length: games }, (_, i) => firstSeed + i);
const chunks: number[][] = Array.from({ length: workers }, () => []);
seeds.forEach((s, i) => chunks[i % workers]!.push(s));

const results: GameResult[] = [];
const t0 = Date.now();
// Partial results survive an interrupted run.
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/partial.jsonl`, "");
await Promise.all(
  chunks.filter((c) => c.length).map(
    (chunk) =>
      new Promise<void>((resolve, reject) => {
        const w = new Worker(new URL("./worker.ts", import.meta.url), {
          workerData: { seeds: chunk, maxTurns, mapSize, overrides },
          execArgv: ["--import", "tsx"],
        });
        w.on("message", (r: GameResult) => {
          results.push(r);
          appendFileSync(`${out}/partial.jsonl`, JSON.stringify(r) + "\n");
          if (results.length % 10 === 0 || results.length === games)
            process.stderr.write(`\r${results.length}/${games} games, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
        });
        w.on("error", reject);
        w.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`worker exited ${code}`))));
      }),
  ),
);
process.stderr.write("\n");
results.sort((a, b) => a.seed - b.seed);
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/games.jsonl`, results.map((r) => JSON.stringify(r)).join("\n") + "\n");
const md = report(results, { maxTurns, mapSize, overrides, seconds: (Date.now() - t0) / 1000 });
writeFileSync(`${out}/report.md`, md);
console.log(md);
