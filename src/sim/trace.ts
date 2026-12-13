import { loadData } from "../data";
import { newGame } from "../engine/game";
import { runTurn } from "../engine/turn";
const ctx: any = newGame(loadData(), { seed: Number(process.argv[2]), mapSize: "standard" } as any);
const fid = process.argv[3]!;
for (let t = 0; t < 40; t++) {
  runTurn(ctx);
  const f = ctx.state.factions.find((x: any) => x.id === fid);
  const ss = ctx.state.settlements.filter((s: any) => s.owner === fid);
  const us = ctx.state.units.filter((u: any) => u.owner === fid).map((u: any) => `${u.design.payload.replace("pay_","")}@${u.x},${u.y}${u.task?"/"+u.task.kind+(u.task.x!=null?`>${u.task.x},${u.task.y}`:""):""}`);
  console.log(ctx.state.turn, "sett", ss.map((s: any) => `${s.x},${s.y} sz${s.size} b:${s.build.kind}${s.build.design?.payload??s.build.id??""} n${s.last.nutrients} m${s.last.materials} box${s.materialBox}`).join(" | "), "|| units", us.join(" "), "cr", f.credits);
}
import { buildCost } from "../engine/settlement";
for (const s of ctx.state.settlements.filter((s: any) => s.owner === fid)) console.log("cost", s.x, s.y, JSON.stringify(s.build).slice(0,80), buildCost(ctx, ctx.state.factions.find((x: any) => x.id === fid), s, s.build));
