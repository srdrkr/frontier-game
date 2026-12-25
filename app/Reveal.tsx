import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Effect, Tech } from "../spec/schema";
import type { Ctx, Design, FactionState } from "../src/engine/state";
import { availableTechs, chooseBreakthrough, routeTo } from "../src/engine/research";
import { refreshPreviews, setResearch } from "../src/engine/player";
import { describeOption, unlockInfo } from "./describe";
import { LeaderPortrait } from "./Leader";
import { Emblem, UnitPortrait } from "./Model";
import { routeTurns } from "./ResearchScreen";
import { OptionSign, PathSign } from "./signs";
import { play } from "./sound";
import { passage } from "./text";

interface Props { ctx: Ctx; me: FactionState; techs: string[]; labsPerTurn: number; bump: () => void; close: () => void; tree: () => void }

/** Gains that arrive all at once, the turn you pick them. */
const once = (e: Effect) => e.kind === "freeTechs" || (e.kind === "ruleHook" && ["orbitalGift", "revealMap"].includes(e.hook));

/** What the labs just finished, one at a time. Breakthroughs take the whole screen and ask for a decision. */
export function Reveal({ ctx, me, techs, labsPerTurn, bump, close, tree }: Props) {
  const d = ctx.data;
  const [list] = useState(() => { const plain = techs.filter((t) => !d.breakthroughOf.has(t)); return [...(plain.length ? [plain] : []), ...techs.filter((t) => d.breakthroughOf.has(t)).map((t) => [t])]; });
  const [at, setAt] = useState(0);
  const [took, setTook] = useState<0 | 1 | null>(null);
  const [mastered, setMastered] = useState(false);
  const page = list[at] ?? [], b = page.length === 1 ? d.breakthroughOf.get(page[0]!) : undefined, last = at >= list.length - 1;
  useEffect(() => { play(mastered ? "mastery" : b ? "breakthrough" : "research"); }, [at, b, mastered]);
  const next = () => { if (last) close(); else { setTook(null); setMastered(false); setAt(at + 1); } };

  if (b) {
    const id = page[0]!, open = me.pendingBreakthroughs?.includes(id), pick = took ?? me.breakthroughs?.[id] ?? null, p = b.path, done = p.steps.filter((s) => me.techs.includes(s.tech)).length;
    const first = ctx.state.pioneers?.[id] === me.id, prize = d.breakthroughs.pioneer;
    const choose = (i: 0 | 1) => {
      const had = me.masteries?.length ?? 0;
      if (!chooseBreakthrough(ctx, me, id, i)) return;
      refreshPreviews(ctx, me); setTook(i); play("order"); bump();
      if ((me.masteries?.length ?? 0) > had) window.setTimeout(() => setMastered(true), 700);
    };
    return (
      <div className="reveal" style={{ "--hue": p.color } as CSSProperties}>
        <div className="rays" />
        <div className="stagebox">
          <div className="pathline"><PathSign id={p.id} size={18} />{p.name}<span className="pips">{p.steps.map((s) => <i key={s.tech} className={me.techs.includes(s.tech) ? "on" : ""} />)}</span></div>
          <Emblem path={p.id} level={done} color={p.color} className="bigemblem" />
          {mastered ? (
            <div className="rise" key="m">
              <div className="ribbon">Path complete</div>
              <h1>{p.mastery.name}</h1>
              <p className="line">All four breakthroughs are yours. From now on: {describeOption(d, p.mastery)}</p>
            </div>
          ) : (
            <div className="rise" key={id}>
              {first && <div className="ribbon">First in the world. +{prize.creditsPerTier * (d.techById.get(id)?.tier ?? 1)} Credits, and a head start on the next tech</div>}
              <h1>{b.step.name}</h1>
              <p className="line">{b.step.line}</p>
              <div className="legend">{d.techById.get(id)?.name}{d.techById.get(id)?.unlocks.length ? <> also unlocks {d.techById.get(id)!.unlocks.map((u) => unlockInfo(d, u).name).join(", ")}</> : null}</div>
              <div className="picks2">
                {b.step.options.map((o, i) => (
                  <button key={o.name} disabled={!open && pick !== i} className={`pick ${pick === i ? "won" : ""} ${pick !== null && pick !== i ? "lost" : ""}`} onClick={() => open && choose(i as 0 | 1)}>
                    <span className="picksign"><OptionSign of={o} /></span>
                    <b>{o.name}</b>
                    <span className="tag">{o.power ? `New ability, every ${o.power.recharge} turns` : o.effects.every(once) ? "Right now" : "Always on"}</span>
                    <span>{describeOption(d, o)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="revealfoot">
            {pick === null ? <span className="dim">Pick one. The other is gone for good.</span> : last && <NextUp {...{ ctx, me, labsPerTurn, bump, learned: page }} />}
            {pick === null ? <button onClick={next}>Decide later</button> : <span><button onClick={tree}>Open the tree</button> <button className="primary" onClick={next}>Continue</button></span>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="reveal plain" style={{ "--hue": "#4fd6ef" } as CSSProperties}>
      <div className="rays" />
      <div className="stagebox">
        <div className="pathline">{page.length === 1 ? "Discovery" : `${page.length} discoveries`}</div>
        <div className={`finds ${page.length > 1 ? "many" : ""}`}>{page.map((id) => <Find key={id} ctx={ctx} me={me} t={d.techById.get(id)!} alone={page.length === 1} />)}</div>
        <div className="revealfoot">
          {last && <NextUp {...{ ctx, me, labsPerTurn, bump, learned: page }} />}
          <span><button onClick={tree}>Open the tree</button> <button className="primary" onClick={next}>Continue</button></span>
        </div>
      </div>
    </div>
  );
}

/** A unit that shows off a new part, if the tech brought one. */
function showpiece(ctx: Ctx, t: Tech): Design | null {
  const d = ctx.data, has = (l: { id: string }[]) => t.unlocks.find((u) => l.some((x) => x.id === u));
  const frame = has(d.frames), payload = has(d.payloads.filter((p) => p.attack != null || p.kind === "combat")), shielding = has(d.shielding);
  if (!frame && !payload && !shielding) return null;
  return { id: `show_${t.id}`, name: t.name, frame: frame ?? (shielding ? "frame_walker" : "frame_crawler"), payload: payload ?? "pay_pulse_rifle", shielding: shielding ?? "sh_plate", core: "core_fission", modules: [] };
}

function Find({ ctx, me, t, alone }: { ctx: Ctx; me: FactionState; t: Tech; alone: boolean }) {
  const p = passage(ctx, t.id), unit = showpiece(ctx, t), d = ctx.data;
  return (
    <div className="find rise">
      {unit && <UnitPortrait design={unit} color={me.def.color} className="findmodel" />}
      <div>
        <h1>{t.name}</h1>
        {t.unlocks.map((u) => { const i = unlockInfo(d, u); return <div key={u} className="unl"><span className="tag">{i.kind}</span><b>{i.name}</b>{i.text && <span className="legend"> {i.text}</span>}</div>; })}
        {p && alone && <div className="quote">{p.portrait && <span className="face" style={{ "--fc": p.color } as CSSProperties}><LeaderPortrait id={p.portrait} color={p.color} /></span>}<div>"{p.text}"<div className="legend" style={{ color: p.color }}>{p.by}</div></div></div>}
      </div>
    </div>
  );
}

/** Where to go from here: what the labs are on, or a few good things to start. */
function NextUp({ ctx, me, labsPerTurn, bump, learned }: { ctx: Ctx; me: FactionState; labsPerTurn: number; bump: () => void; learned: string[] }) {
  const d = ctx.data, cur = me.researching ? d.techById.get(me.researching) : null;
  const goals = d.breakthroughs.paths.flatMap((p) => p.steps.find((s) => !me.techs.includes(s.tech)) ?? []).map((s) => ({ s, b: d.breakthroughOf.get(s.tech)!, route: routeTo(ctx, me, s.tech) })).sort((a, b) => a.route.length - b.route.length).slice(0, 3);
  const [asked] = useState(!cur && !me.blind);
  if (cur && !asked) return <span className="dim">Next: <b className="hot">{cur.name}</b>{me.goal && me.goal !== cur.id ? `, on the way to ${d.breakthroughOf.get(me.goal)?.step.name ?? d.techById.get(me.goal)?.name}` : ""}{labsPerTurn > 0 ? `, ${routeTurns(ctx, me, [cur.id], labsPerTurn)} turns` : ""}</span>;
  if (!asked) return <span className="dim">The labs pick what comes next.</span>;
  const fresh = availableTechs(ctx, me).filter((t) => t.prereqs.some((x) => learned.includes(x)) && !d.breakthroughOf.has(t.id)).slice(0, 2);
  return (
    <div className="nextup">
      <span className="legend">Aim the labs at</span>
      {goals.map(({ s, b, route }) => <button key={s.tech} className={me.goal === s.tech || me.researching === s.tech ? "on" : ""} style={{ "--hue": b.path.color } as CSSProperties} onClick={() => { setResearch(ctx, me, s.tech); play("order"); bump(); }}><PathSign id={b.path.id} size={14} /> {s.name}<span className="num dim"> {routeTurns(ctx, me, route, labsPerTurn) ?? "-"}t</span></button>)}
      {fresh.map((t) => <button key={t.id} className={me.researching === t.id && !me.goal ? "on" : ""} onClick={() => { setResearch(ctx, me, t.id); play("order"); bump(); }}>{t.name}<span className="num dim"> {routeTurns(ctx, me, [t.id], labsPerTurn) ?? "-"}t</span></button>)}
    </div>
  );
}
