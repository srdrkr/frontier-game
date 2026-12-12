import { parentPort, workerData } from "node:worker_threads";
import { loadData } from "../data";
import { playGame } from "./playGame";

const { seeds, maxTurns, mapSize, overrides } = workerData as { seeds: number[]; maxTurns: number; mapSize: string; overrides?: string };
const data = loadData();
if (overrides) {
  // overrides: a JSON patch-like object applied to data (used by tuning experiments)
  const o = JSON.parse(overrides) as Record<string, unknown>;
  applyOverrides(data as unknown as Record<string, unknown>, o);
}
for (const seed of seeds) {
  const r = playGame({ seed, maxTurns, mapSize, data });
  parentPort!.postMessage(r);
}

function applyOverrides(target: Record<string, unknown>, o: Record<string, unknown>) {
  for (const [path, value] of Object.entries(o)) {
    const keys = path.split(".");
    let cur: Record<string, unknown> | unknown[] = target;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i]!;
      const next: unknown = Array.isArray(cur) ? cur.find((x) => (x as { id?: string }).id === k) ?? cur[Number(k)] : (cur as Record<string, unknown>)[k];
      cur = next as Record<string, unknown>;
    }
    (cur as Record<string, unknown>)[keys[keys.length - 1]!] = value;
  }
}
