import type { CSSProperties } from "react";
import type { Ctx, FactionState } from "../src/engine/state";
import { threatsTo } from "../src/engine/campaign";
import { Face } from "./Leader";

export interface Alarm { kind: "coming" | "held" | "lost"; by: string; at: { x: number; y: number }; title: string; text: string }

/** What a turn's log means for the settlements of the player: a force setting out, one that failed, a settlement lost. */
export function alarmsIn(ctx: Ctx, me: FactionState, log: { kind: string; text: string; faction?: string }[]): Alarm[] {
  const out: Alarm[] = [];
  for (const t of threatsTo(ctx, me)) {
    const e = log.find((l) => l.kind === "invasion" && l.faction === t.by.id); if (!e) continue;
    const turns = /About (\d+) turns/.exec(e.text)?.[1];
    out.push({ kind: "coming", by: t.by.id, at: t.at, title: `${t.at.name} is their target`, text: `${t.by.def.name} sent ${t.left} units ${t.bySea ? "by sea" : "over land"}${turns ? `, about ${turns} turn${turns === "1" ? "" : "s"} out` : ""}.` });
  }
  for (const e of log) {
    const by = ctx.state.factions.find((f) => f !== me && e.text.includes(`${f.def.name}'s force`));
    const s = ctx.state.settlements.find((x) => e.text.startsWith(`${x.name} held`));
    if (e.kind === "repelled" && e.faction === me.id && by && s) out.push({ kind: "held", by: by.id, at: s, title: `${s.name} held`, text: `Nothing is left of ${by.def.name}'s force. ${e.text.split(". ").at(-1)}.` });
    if (e.kind === "capture" && e.text.endsWith(`from ${me.def.name}`)) {
      const taker = ctx.state.factions.find((f) => f.id === e.faction), lost = ctx.state.settlements.find((x) => e.text.includes(` captured ${x.name} from`));
      if (taker && lost) out.push({ kind: "lost", by: taker.id, at: lost, title: `${lost.name} has fallen`, text: `${taker.def.name} holds it now. You can take it back.` });
    }
  }
  return out;
}

/** Big notices over the map. A click goes to the place. */
export function Alarms({ ctx, list, go }: { ctx: Ctx; list: Alarm[]; go: (a: Alarm) => void }) {
  return (
    <div className="ideas alarms">
      {list.slice(0, 3).map((a, i) => {
        const by = ctx.state.factions.find((f) => f.id === a.by)!;
        return <button key={i} className={a.kind} onClick={() => go(a)}><Face def={by.def} mood={a.kind === "held" ? "calm" : "cold"} size={52} /><span><b>{a.title}</b><i>{a.text}</i></span></button>;
      })}
    </div>
  );
}

/** The side panel's standing list: forces on the way, and the Keystone's clock. */
export function Threats({ ctx, me, go }: { ctx: Ctx; me: FactionState; go: (x: number, y: number) => void }) {
  const list = threatsTo(ctx, me), w = ctx.state.waking, s = w && ctx.state.settlements.find((x) => x.id === w.settlement), holder = w && ctx.state.factions.find((f) => f.id === w.holder);
  if (!list.length && !s) return null;
  const left = w ? Math.max(0, w.opens - ctx.state.turn) : 0;
  return (
    <div className="section threats">
      {w && s && holder && (
        <button className="waking" style={{ "--hue": holder.def.color } as CSSProperties} onClick={() => go(s.x, s.y)}>
          <span className="num">{left}</span>
          <span><b>{holder === me ? "Hold the Keystone" : "Take the Keystone"}</b><span className="legend">It opens at {s.name} in {left} turn{left === 1 ? "" : "s"}. {holder === me ? "Keep that settlement and you win." : `${holder.def.name} wins unless someone takes that settlement.`}</span></span>
          <i style={{ width: `${(1 - left / Math.max(1, w.opens - w.started)) * 100}%` }} />
        </button>
      )}
      {list.map((t) => (
        <button key={t.by.id} className="coming" onClick={() => go(t.at.x, t.at.y)}>
          <Face def={t.by.def} mood="cold" size={30} />
          <span><b>{t.at.name} is under threat</b><span className="legend">{t.by.def.name}, {t.left} unit{t.left === 1 ? "" : "s"}, {t.near <= 1 ? "at the gates" : `${t.near} tiles away`}{t.bySea ? ", by sea" : ""}</span></span>
        </button>
      ))}
    </div>
  );
}
