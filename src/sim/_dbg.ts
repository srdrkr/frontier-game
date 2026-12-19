import { loadData } from "../data";
import { newGame } from "../engine/game";
import { runTurn } from "../engine/turn";
import { computeCornerPrice } from "../engine/victory";
const seed = Number(process.argv[2] ?? 1010);
const ctx = newGame(loadData(), { seed, mapSize: "standard" });
for (let i = 0; i < 500 && !ctx.state.over; i++) {
  runTurn(ctx);
  if (ctx.state.turn % 50 === 0) console.log(ctx.state.turn, ctx.state.factions.map((f) => `${f.id}:${f.credits}/${computeCornerPrice(ctx, f)} inc${f.lastIncome} ${f.techs.includes("m_market") ? "M" : ""}`).join("  "));
}
console.log(ctx.state.over);
