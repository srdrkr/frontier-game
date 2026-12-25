import type { CSSProperties } from "react";
import { type Ctx, type FactionState, firstSeats, seatsToRule } from "../src/engine/state";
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

interface Clock { key: string; holder: FactionState; at: { x: number; y: number }; title: string; text: string; left: number; done: number }

/** Every win that is counting down, whoever it belongs to. */
function clocks(ctx: Ctx, me: FactionState): Clock[] {
  if (ctx.state.over) return [];
  const S = ctx.state, out: Clock[] = [], by = (id: string) => S.factions.find((f) => f.id === id)!, spot = (id: number) => S.settlements.find((s) => s.id === id);
  const add = (key: string, holder: string, from: number, to: number, at: { x: number; y: number } | undefined, title: [string, string], text: (left: string, name: string) => [string, string]) => {
    if (!at) return;
    const f = by(holder), left = Math.max(0, to - S.turn), mine = f === me ? 0 : 1;
    out.push({ key, holder: f, at, left, title: title[mine], text: text(left ? `in ${left} turn${left === 1 ? "" : "s"}` : "when this turn ends", f.def.name)[mine], done: 1 - left / Math.max(1, to - from) });
  };
  const w = S.waking, r = S.reign, m = S.market;
  if (w) { const s = spot(w.settlement); add("keystone", w.holder, w.started, w.opens, s, ["Hold the Keystone", "Take the Keystone"], (t, n) => [`It opens at ${s?.name} ${t}. Keep that settlement and you win.`, `It opens at ${s?.name} ${t}. ${n} wins unless someone takes that settlement.`]); }
  if (r) { const held = firstSeats(ctx).filter((s) => s.owner === r.holder && s.firstSeatOf !== r.holder).sort((a, b) => a.size - b.size); add("reign", r.holder, r.started, r.opens, held[0] ?? firstSeats(ctx)[0], ["Hold the first Seats", "Take back a first Seat"], (t, n) => [`You win ${t} if you still hold ${seatsToRule(ctx)} of them.`, `${n} wins ${t}. ${held.map((s) => s.name).join(", ")} are theirs by force.`]); }
  if (m) { const s = spot(m.settlement); add("market", m.faction, m.started, m.completes, s, ["Hold your Seat", "Break the Compute Corner"], (t, n) => [`The Compute Corner closes ${t}. Keep ${s?.name} and you win.`, `${n} wins ${t} unless ${s?.name} falls.`]); }
  return out.sort((a, b) => a.left - b.left);
}

/** The side panel's standing list: wins on a clock, and forces on the way. */
export function Threats({ ctx, me, go }: { ctx: Ctx; me: FactionState; go: (x: number, y: number) => void }) {
  const list = threatsTo(ctx, me), timed = clocks(ctx, me);
  if (!list.length && !timed.length) return null;
  return (
    <div className="section threats">
      {timed.map((c) => (
        <button key={c.key} className="waking" style={{ "--hue": c.holder.def.color } as CSSProperties} onClick={() => go(c.at.x, c.at.y)}>
          <span className="num">{c.left}</span>
          <span><b>{c.title}</b><span className="legend">{c.text}</span></span>
          <i style={{ width: `${c.done * 100}%` }} />
        </button>
      ))}
      {list.map((t) => (
        <button key={t.by.id} className="coming" onClick={() => go(t.at.x, t.at.y)}>
          <Face def={t.by.def} mood="cold" size={30} />
          <span><b>{t.at.name} is under threat</b><span className="legend">{t.by.def.name}, {t.left} unit{t.left === 1 ? "" : "s"}, {t.near <= 1 ? "at the gates" : `${t.near} tiles away`}{t.bySea ? ", by sea" : ""}</span></span>
        </button>
      ))}
    </div>
  );
}
