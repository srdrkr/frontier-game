import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { ResearchPath, Tech } from "../spec/schema";
import type { GameData } from "../src/data";
import type { Ctx, FactionState } from "../src/engine/state";
import { availableTechs, routeCost, routeTo, techCost } from "../src/engine/research";
import { play } from "./sound";
import { setBlind, setResearch } from "../src/engine/player";
import { facts } from "../src/engine/sparks";
import { describeOption, unlockInfo } from "./describe";
import { Face, LeaderPortrait } from "./Leader";
import { Bulb } from "./Leads";
import { Emblem } from "./Model";
import { PathSign, PowerSign } from "./signs";
import { passage } from "./text";
import { Ring, Screen } from "./ui";

interface Props { ctx: Ctx; me: FactionState; labsPerTurn: number; bump: () => void; close: () => void }

const BANDS = [["insight", "Insight", "#b48cff"], ["reach", "Reach", "#4fd6ef"], ["make", "Make", "#ff9440"], ["force", "Force", "#ff5f6d"]] as const;
const bandOf = (t: Tech) => Math.max(0, BANDS.findIndex(([f]) => t.flavor[f] === Math.max(...Object.values(t.flavor))));
const COL = 208, ROW = 44, NODE = 174, TALL = 38, LEFT = 14;

interface Spot { t: Tech; x: number; y: number }
/** Columns are tiers and bands are flavors. Within a band, techs settle next to what they build on. */
function layout(data: GameData): { spots: Map<string, Spot>; w: number; h: number; bands: { y: number; h: number }[] } {
  const tiers = Math.max(...data.techs.map((t) => t.tier ?? 1));
  const cells = BANDS.map((_, b) => Array.from({ length: tiers }, (_, k) => data.techs.filter((t) => (t.tier ?? 1) === k + 1 && bandOf(t) === b)));
  const rows = cells.map((c) => Math.max(...c.map((x) => x.length)));
  const next = new Map<string, string[]>();
  for (const t of data.techs) for (const p of t.prereqs) next.set(p, [...(next.get(p) ?? []), t.id]);
  const y = new Map<string, number>(), bands: { y: number; h: number }[] = [];
  let top = 30;
  for (const n of rows) { bands.push({ y: top, h: n * ROW }); top += n * ROW + 10; }
  const place = () => cells.forEach((c, b) => c.forEach((list) => list.forEach((t, i) => y.set(t.id, bands[b]!.y + (rows[b]! - list.length) * ROW * 0.5 + i * ROW))));
  place();
  for (let pass = 0; pass < 10; pass++) {
    const pull = (t: Tech) => { const near = [...t.prereqs, ...(next.get(t.id) ?? [])].map((id) => y.get(id)!); return near.length ? near.reduce((a, v) => a + v, 0) / near.length : y.get(t.id)!; };
    for (const c of cells) for (const list of c) { const want = new Map(list.map((t) => [t.id, pull(t)])); list.sort((p, q) => want.get(p.id)! - want.get(q.id)!); }
    place();
  }
  const spots = new Map<string, Spot>();
  for (const t of data.techs) spots.set(t.id, { t, x: LEFT + ((t.tier ?? 1) - 1) * COL, y: y.get(t.id)! });
  return { spots, w: LEFT * 2 + tiers * COL - (COL - NODE), h: top, bands };
}

const KIND_DOT: Record<string, string> = { Facility: "#d6a35c", Landmark: "#ffd34d", Orbital: "#7db4ff", Terraform: "#6fe07c", Charter: "#f0c04c", Specialist: "#ff7fa3" };

/** Labs grow about this much a turn over a normal game, so long routes finish sooner than today's Labs suggest. */
const GROWTH = 0.03;
/** Turns to get through a route. One tech is exact; longer routes are an estimate that counts on growth. */
export function routeTurns(ctx: Ctx, me: FactionState, route: string[], labs: number): number | null {
  if (labs <= 0 || !route.length) return null;
  const left = Math.max(0, routeCost(ctx, me, route) - me.labsBox) / labs;
  return Math.max(1, Math.ceil(route.length === 1 && left < 15 ? left : Math.log(1 + GROWTH * left) / Math.log(1 + GROWTH)));
}
const turnsText = (n: number | null) => (n === null ? "no Labs" : `${n} turn${n === 1 ? "" : "s"}`);

export function ResearchScreen({ ctx, me, labsPerTurn, bump, close }: Props) {
  const d = ctx.data;
  const avail = new Set(availableTechs(ctx, me).map((t) => t.id));
  const cur = me.researching ? d.techById.get(me.researching) : null;
  const cost = cur ? techCost(ctx, me, cur.id) : 0;
  const { spots, w, h, bands } = useMemo(() => layout(d), [d]);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const aim = me.goal ?? me.researching ?? null;
  const focus = hover ?? pinned ?? aim ?? [...avail][0] ?? d.techs[0]!.id;
  const route = new Set(routeTo(ctx, me, focus));
  const lit = hover || pinned || aim ? route : new Set<string>();
  const scroller = useRef<HTMLDivElement>(null);

  const show = (id: string, smooth = true) => {
    const el = scroller.current, s = spots.get(id); if (!el || !s) return;
    el.scrollTo({ left: s.x - el.clientWidth / 2 + NODE / 2, top: s.y - el.clientHeight / 2 + TALL / 2, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    // Open on the tech being worked on, with the way to the goal in view.
    const el = scroller.current, s = spots.get(me.researching ?? [...avail][0] ?? ""); if (el && s) el.scrollTo({ left: Math.max(0, s.x - 60), top: s.y - el.clientHeight / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (id: string) => {
    setPinned(id);
    if (me.techs.includes(id)) return;
    setResearch(ctx, me, id); play("order"); bump();
  };

  return (
    <Screen id="research" close={close} title="Research" sub={`${me.techs.length} of ${d.techs.length} techs known. ${labsPerTurn} Labs a turn. Click any tech to work toward it.`}>
      <div className="aims">
        <div className="aim nowcard">
          <Ring value={cur ? me.labsBox / cost : 0} size={76}><b className="num">{cur && labsPerTurn > 0 ? Math.max(1, Math.ceil((cost - me.labsBox) / labsPerTurn)) : "-"}</b><i>turns</i></Ring>
          <div>
            {cur ? <><div className="legend">Working on</div><b>{cur.name}</b><div className="num dim">{me.labsBox} / {cost}</div></> : <b className="bad">Nothing selected. Labs are stored until you pick.</b>}
            <label className="legend"><input type="checkbox" checked={!!me.blind} onChange={(e) => { setBlind(ctx, me, e.target.checked); if (e.target.checked && !me.researching) setResearch(ctx, me, null); bump(); }} /> Let the labs pick, {Math.round(d.rules.research.blindBonus * 100)}% faster</label>
          </div>
        </div>
        {d.breakthroughs.paths.map((p) => <PathCard key={p.id} {...{ ctx, me, p, labsPerTurn }} aimed={!!aim && d.breakthroughOf.get(aim)?.path === p} on={(id) => { pick(id); show(id); }} />)}
      </div>
      <div className="lab">
        <div className="treebox" ref={scroller}>
          <div className={`techtree ${lit.size ? "focused" : ""}`} style={{ width: w, height: h }} onMouseLeave={() => setHover(null)}>
            {bands.map((b, i) => <div key={i} className="band" style={{ top: b.y - 6, height: b.h + 6, "--c": BANDS[i]![2] } as CSSProperties}><span>{BANDS[i]![1]}</span></div>)}
            {Array.from({ length: Math.max(...d.techs.map((t) => t.tier ?? 1)) }, (_, k) => <div key={k} className="tiermark num" style={{ left: LEFT + k * COL }}>Tier {k + 1}</div>)}
            <svg width={w} height={h} aria-hidden>
              {[...spots.values()].flatMap(({ t, x, y }) => t.prereqs.map((pid) => {
                const a = spots.get(pid)!, x0 = a.x + NODE, y0 = a.y + TALL / 2, y1 = y + TALL / 2, mid = Math.max(18, (x - x0) / 2);
                const known = me.techs.includes(pid), on = lit.has(t.id) && (lit.has(pid) || known);
                return <path key={`${pid}>${t.id}`} d={`M${x0} ${y0}C${x0 + mid} ${y0} ${x - mid} ${y1} ${x} ${y1}`} className={on ? "on" : me.techs.includes(t.id) ? "done" : known ? "open" : ""} style={{ "--c": d.breakthroughOf.get(focus)?.path.color ?? "#ffffff" } as CSSProperties} />;
              }))}
            </svg>
            {[...spots.values()].map(({ t, x, y }) => {
              const b = d.breakthroughOf.get(t.id), known = me.techs.includes(t.id), k = t.id === me.researching;
              const state = known ? "known" : k ? "cur" : avail.has(t.id) ? "avail" : "locked";
              return (
                <button key={t.id} className={`node ${state} ${b ? "big" : ""} ${lit.has(t.id) ? "lit" : ""} ${t.id === focus ? "focus" : ""} ${me.goal === t.id ? "goal" : ""}`}
                  style={{ left: x, top: y, width: NODE, height: TALL, "--c": b?.path.color ?? BANDS[bandOf(t)]![2] } as CSSProperties}
                  onMouseEnter={() => setHover(t.id)} onFocus={() => setHover(t.id)} onClick={() => pick(t.id)}>
                  {k && <i className="fill" style={{ width: `${Math.min(100, (me.labsBox / cost) * 100)}%` }} />}
                  {b && <span className="nsign"><PathSign id={b.path.id} size={17} /></span>}
                  <span className="nname">{t.name}{b && <em>{b.step.name}</em>}</span>
                  {!known && me.sparks?.includes(t.id) && <Bulb size={14} on />}
                  {!b && <span className="dots">{[...new Set(t.unlocks.map((u) => unlockInfo(d, u).kind))].slice(0, 4).map((kind) => <i key={kind} style={{ background: KIND_DOT[kind] ?? "#ff8f6b" }} />)}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <Detail {...{ ctx, me, labsPerTurn }} id={focus} go={(id) => { setPinned(id); setHover(null); show(id); }} />
      </div>
    </Screen>
  );
}

function PathCard({ ctx, me, p, labsPerTurn, aimed, on }: { ctx: Ctx; me: FactionState; p: ResearchPath; labsPerTurn: number; aimed: boolean; on: (tech: string) => void }) {
  const done = p.steps.filter((s) => me.techs.includes(s.tech)).length, next = p.steps.find((s) => !me.techs.includes(s.tech));
  const route = next ? routeTo(ctx, me, next.tech) : [];
  const first = next && ctx.state.pioneers?.[next.tech], who = first ? ctx.state.factions.find((f) => f.id === first) : undefined;
  return (
    <button className={`aim ${aimed ? "active" : ""}`} style={{ "--hue": p.color } as CSSProperties} title={`${p.aim}\nAll four breakthroughs earn ${p.mastery.name}: ${describeOption(ctx.data, p.mastery)}`} onClick={() => next && on(next.tech)}>
      <Emblem path={p.id} level={done} color={p.color} still={!aimed} className="emblem" />
      <span className="aimtext">
        <span className="aimname"><PathSign id={p.id} size={15} />{p.name}</span>
        <span className="pips">{p.steps.map((s) => <i key={s.tech} className={me.techs.includes(s.tech) ? "on" : ""} title={s.name} />)}</span>
        {next ? <><b>{next.name}</b><span className="legend">{route.length} tech{route.length === 1 ? "" : "s"}, {route.length > 1 ? "~" : ""}{turnsText(routeTurns(ctx, me, route, labsPerTurn))}</span>
          <span className="legend">{who ? <>{me.contacts.includes(who.id) ? who.def.name.split(" ")[0] : "Someone"} got there first</> : <span className="prize">★ Nobody has it yet</span>}</span></>
          : <><b>{p.mastery.name}</b><span className="legend">Path complete</span></>}
      </span>
    </button>
  );
}

/** Everything about one tech, always in the same place. */
function Detail({ ctx, me, id, labsPerTurn, go }: { ctx: Ctx; me: FactionState; id: string; labsPerTurn: number; go: (id: string) => void }) {
  const d = ctx.data, t = d.techById.get(id)!, b = d.breakthroughOf.get(id), known = me.techs.includes(id), route = routeTo(ctx, me, id), said = passage(ctx, id);
  const holders = ctx.state.factions.filter((f) => f !== me && f.alive && me.contacts.includes(f.id) && f.techs.includes(id));
  const spark = d.sparks[id], lit = !!me.sparks?.includes(id);
  const first = ctx.state.pioneers?.[id], prize = d.breakthroughs.pioneer, leads = d.techs.filter((x) => x.prereqs.includes(id));
  return (
    <aside className="detail" style={{ "--hue": b?.path.color ?? BANDS[bandOf(t)]![2] } as CSSProperties}>
      <div className="legend">{b ? <><PathSign id={b.path.id} size={13} /> {b.path.name}, step {b.index + 1} of 4</> : `Tier ${t.tier}`}</div>
      <div className="dname">{t.name}</div>
      <div className="num dstat">{known ? <span className="good">Known</span> : <><b>{route.length > 1 ? "About " : ""}{turnsText(routeTurns(ctx, me, route, labsPerTurn))}</b> <span className="dim">{route.length > 1 ? `through ${route.length} techs, ` : ""}{routeCost(ctx, me, route)} Labs</span></>}</div>
      {spark && !known && (
        <div className={`sparkbox ${lit ? "on" : ""}`}><Bulb size={17} on={lit} /><span>{lit ? <><b>Spark: {Math.round(d.rules.research.sparkDiscount * 100)}% cheaper</b><i>{spark.line}</i></> : <><b>{spark.do}</b>to make this {Math.round(d.rules.research.sparkDiscount * 100)}% cheaper ({Math.min(spark.need.n, facts(ctx, me)(spark.need))}/{spark.need.n})</>}</span></div>
      )}
      {b && (
        <div className="btk">
          <div className="bname">{b.step.name}</div>
          <i>{b.step.line}</i>
          <div className="legend" style={{ marginTop: 6 }}>{me.breakthroughs?.[id] !== undefined ? "Your pick" : "You'll pick one"}</div>
          {b.step.options.map((o, i) => <div key={o.name} className={`opt ${me.breakthroughs?.[id] === undefined ? "" : me.breakthroughs[id] === i ? "mine" : "off"}`}><b>{o.power && <PowerSign id={o.power.id} size={15} />} {o.name}</b>{o.power && <span className="tag">Ability, every {o.power.recharge} turns</span>}<div className="legend">{describeOption(d, o)}</div></div>)}
          {!first ? <div className="prize legend">First in the world gets {prize.creditsPerTier * (t.tier ?? 1)} Credits and {Math.round(prize.labsShare * 100)}% of the next tech</div>
            : <div className="legend">First in the world: {first === me.id ? "you" : me.contacts.includes(first) ? ctx.state.factions.find((f) => f.id === first)?.def.name : "a faction you haven't met"}</div>}
        </div>
      )}
      {t.unlocks.length > 0 && <h3>Unlocks</h3>}
      {t.unlocks.map((u) => { const i = unlockInfo(d, u); return <div key={u} className="unl"><span className="tag" style={{ color: KIND_DOT[i.kind] ?? "#ff8f6b" }}>{i.kind}</span><b>{i.name}</b>{i.text && <div className="legend">{i.text}</div>}</div>; })}
      {leads.length > 0 && <h3>Leads to</h3>}
      <div className="leads">{leads.map((x) => { const p = d.breakthroughOf.get(x.id); return <button key={x.id} className="small" style={p ? { color: p.path.color, borderColor: p.path.color } : undefined} onClick={() => go(x.id)}>{p && <PathSign id={p.path.id} size={12} />} {x.name}</button>; })}</div>
      {holders.length > 0 && <><h3>Who knows it</h3><div className="holders">{holders.map((f) => <span key={f.id} title={f.def.name}><Face def={f.def} size={34} /></span>)}</div></>}
      {said && <div className="quote">{said.portrait && <span className="face" style={{ "--fc": said.color } as CSSProperties}><LeaderPortrait id={said.portrait} color={said.color} /></span>}<div>"{said.text}"<div className="legend" style={{ color: said.color }}>{said.by}</div></div></div>}
    </aside>
  );
}
