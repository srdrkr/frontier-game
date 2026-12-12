import { loadData } from "../data";
import { newGame } from "../engine/game";
import { runTurn, score } from "../engine/turn";

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const seed = Number(args.get("seed") ?? 1);
const turns = Number(args.get("turns") ?? 300);
const size = args.get("size") ?? "standard";
const verbose = args.has("verbose");

const data = loadData();
const ctx = newGame(data, { seed, mapSize: size });
const t0 = Date.now();
for (let i = 0; i < turns && !ctx.state.over; i++) {
  runTurn(ctx);
  if (verbose && ctx.state.turn % 50 === 0) console.log(`turn ${ctx.state.turn}: ${ctx.state.units.length} units, ${ctx.state.settlements.length} settlements`);
}
const ms = Date.now() - t0;
console.log(`seed ${seed}, ${size}, ${ctx.state.turn - 1} turns in ${(ms / 1000).toFixed(1)}s${ctx.state.over ? `, ${ctx.state.over.kind} victory for ${ctx.state.over.winner}` : ""}`);
console.log("faction            alive setl pop  techs lmk credits score  charter");
for (const f of ctx.state.factions) {
  const mine = ctx.state.settlements.filter((s) => s.owner === f.id);
  const pop = mine.reduce((a, s) => a + s.size, 0);
  const ch = Object.values(f.charter).map((c) => data.charter.find((x) => x.id === c)!.name).join(", ");
  console.log(`${f.def.name.padEnd(19)}${String(f.alive).padEnd(6)}${String(mine.length).padStart(4)}${String(pop).padStart(5)}${String(f.techs.length).padStart(7)}${String(f.landmarks.length).padStart(4)}${String(f.credits).padStart(8)}${String(score(ctx, f)).padStart(6)}  ${ch}`);
}
const kinds = new Map<string, number>();
for (const l of ctx.state.log) kinds.set(l.kind, (kinds.get(l.kind) ?? 0) + 1);
console.log("events:", [...kinds].map(([k, v]) => `${k} ${v}`).join(", "));
console.log(`remnant units: ${ctx.state.units.filter((u) => u.owner === "remnant").length}, lattice tiles: ${ctx.state.map.tiles.filter((t) => t.cover === "lattice").length}`);
