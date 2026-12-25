import { play } from "./sound";
import type { Ctx, FactionState, Settlement } from "../src/engine/state";
import { workRadius } from "../src/engine/state";
import { buildCost, growthBoxSize, sizeCap } from "../src/engine/settlement";
import { tileYield } from "../src/engine/yields";
import { buildOptions, dequeue, enqueue, retoolLoss, rush, rushPrice, setAutoBuild, setBuild, type BuildOption } from "../src/engine/player";
import { describeEffects, itemName } from "./describe";
import { attackValue, defenseValue, parts } from "../src/engine/units";
import { settlementTier, VISIBLE_FACILITIES } from "./map3d/cities";
import { YIELD_COLORS } from "./mapShared";
import { CityPortrait, UnitPortrait } from "./Model";
import { Screen } from "./ui";

interface Props { ctx: Ctx; me: FactionState; s: Settlement; bump: () => void; close: () => void }

export function SettlementScreen({ ctx, me, s, bump, close }: Props) {
  const d = ctx.data;
  const L = s.last;
  const surplus = L.nutrients - d.rules.citizens.nutrientsPerCitizen * s.size;
  const box = growthBoxSize(ctx, me, s);
  const cap = sizeCap(ctx, me, s);
  const growIn = surplus > 0 ? Math.ceil((box - s.nutrientBox) / surplus) : null;
  const cost = s.build.kind === "stockpile" ? 0 : buildCost(ctx, me, s, s.build);
  const doneIn = cost && L.materials > 0 ? Math.max(1, Math.ceil((cost - s.materialBox) / L.materials)) : null;
  const price = rushPrice(ctx, s.id);
  const opts = buildOptions(ctx, s.id);
  const groups: [BuildOption["group"], string][] = [["unit", "Units"], ["facility", "Facilities"], ["orbital", "Orbitals"], ["landmark", "Landmarks"], ["stockpile", "Other"]];
  const ownedOthersLandmarks = (id: string) => !!ctx.state.factions.find((f) => f.id !== me.id && f.alive && ctx.state.settlements.some((x) => x.owner === f.id && x.build.kind === "landmark" && x.build.id === id));

  const tip = (o: BuildOption): string => {
    const it = o.item;
    if (it.kind === "facility") { const x = d.facilities.find((f) => f.id === it.id)!; return describeEffects(d, x.effects) + (x.upkeep ? `. Upkeep ${x.upkeep} Credits` : ""); }
    if (it.kind === "landmark") return describeEffects(d, d.landmarks.find((f) => f.id === it.id)?.effects);
    if (it.kind === "orbital") return describeEffects(d, d.orbitals.find((f) => f.id === it.id)?.effects);
    if (it.kind === "unit") {
      const p = parts(ctx, it.design);
      return `${p.frame.name} ${p.frame.moves} move${p.frame.moves === 1 ? "" : "s"}, attack ${attackValue(ctx, it.design)}, defense ${defenseValue(ctx, it.design)}`;
    }
    return "Turns this settlement's Materials into Credits";
  };

  const pick = (o: BuildOption, e: React.MouseEvent) => {
    if (e.shiftKey) enqueue(ctx, s.id, o.item);
    else {
      const loss = retoolLoss(ctx, s.id, o.item);
      if (loss > 0 && !confirm(`Switching category loses ${loss} stored Materials. Switch?`)) return;
      setBuild(ctx, s.id, o.item);
    }
    bump();
  };

  return (
    <Screen id="settlement" close={close} title={s.name} sub={<>Size {s.size} of {cap}{s.id === me.seatId ? ". Your Seat" : ""}{s.firstSeatOf && s.firstSeatOf !== me.id ? `. First Seat of ${ctx.state.factions.find((f) => f.id === s.firstSeatOf)?.def.name}` : ""}</>} hero={
      <>
        <CityPortrait className="vista" look={{ faction: s.owner, color: me.def.color, tier: settlementTier(s.size), walls: s.facilities.includes("fac_perimeter_wall"), facilities: VISIBLE_FACILITIES.filter((id) => s.facilities.includes(id)), seat: s.id === me.seatId }} />
        <div className="chips">
          <span style={{ color: YIELD_COLORS.nutrients }}><b>{L.nutrients}</b>nutrients</span>
          <span style={{ color: YIELD_COLORS.materials }}><b>{L.materials}</b>materials</span>
          <span style={{ color: YIELD_COLORS.power }}><b>{L.power}</b>power</span>
          <span><b>{L.credits}</b>credits</span>
          <span><b>{L.labs}</b>labs</span>
        </div>
      </>}>
        <div className="cols" style={{ gridTemplateColumns: "1fr 1fr 1.4fr" }}>
          <div>
            <h3>Yields</h3>
            <div className="kv num">
              <span>Nutrients</span><span>{L.nutrients} <span className={surplus >= 0 ? "good" : "bad"}>({surplus >= 0 ? "+" : ""}{surplus})</span></span>
              <span>Materials</span><span>{L.materials}</span>
              <span>Power</span><span>{L.power} <span className="dim">waste {L.waste}{L.trade ? `, includes trade +${L.trade}` : ""}</span></span>
              <span>Credits</span><span>{L.credits}</span>
              <span>Labs</span><span>{L.labs}</span>
              <span>Morale</span><span>{L.morale}</span>
            </div>
            <h3>Growth</h3>
            <div className="bar"><div style={{ width: `${Math.min(100, (100 * s.nutrientBox) / box)}%`, background: "#7fc46b" }} /></div>
            <div className="dim num">{s.nutrientBox} / {box} {s.size >= cap ? "at size cap" : growIn ? `grows in ${growIn} turns` : surplus < 0 ? "starving" : "not growing"}</div>
            <h3>Citizens</h3>
            <div className="num">
              <span className="good">{L.inspired} inspired</span>, {L.steady} steady, <span className={L.restless > L.inspired ? "bad" : ""}>{L.restless} restless</span>
              {L.unrest && <div className="bad">Unrest: no production this turn</div>}
              {L.surge && <div className="good">Surge</div>}
            </div>
            {s.specialists.length > 0 && <div className="dim">Specialists: {s.specialists.map((id) => d.specialists.find((x) => x.id === id)?.name ?? id).join(", ")}</div>}
            <h3>Remnant stress</h3>
            <div className="num">{Math.round(s.stress)}</div>
          </div>
          <div>
            <h3>Worked tiles</h3>
            <WorkGrid ctx={ctx} me={me} s={s} />
            <h3>Facilities</h3>
            {s.facilities.length === 0 && <div className="dim">None</div>}
            {s.facilities.map((id) => {
              const f = d.facilities.find((x) => x.id === id);
              return <div key={id} style={{ marginBottom: 3 }}>{f?.name ?? id}{f?.upkeep ? <span className="dim num"> (upkeep {f.upkeep})</span> : null}<div className="legend">{describeEffects(d, f?.effects)}</div></div>;
            })}
            {s.landmarksHere.map((id) => <div key={id} className="good">{d.landmarks.find((x) => x.id === id)?.name}</div>)}
          </div>
          <div>
            <h3>Building</h3>
            <div className="card">
              <b>{itemName(ctx, s.build)}</b>
              {(() => { const cur = opts.find((o) => JSON.stringify(o.item) === JSON.stringify(s.build)); return cur ? <div className="legend">{tip(cur)}</div> : null; })()}
              {s.build.kind !== "stockpile" && (
                <>
                  <div className="bar"><div style={{ width: `${Math.min(100, (100 * s.materialBox) / cost)}%` }} /></div>
                  <div className="num dim">{s.materialBox} / {cost} Materials{doneIn ? `, ${doneIn} turns` : ""}</div>
                  <div className="actions">
                    <button disabled={!isFinite(price) || price > me.credits} onClick={() => { rush(ctx, s.id); play("credits"); bump(); }}>Rush for {isFinite(price) ? price : "-"} Credits</button>
                  </div>
                </>
              )}
              {s.build.kind === "landmark" && ownedOthersLandmarks(s.build.id) && <div className="bad">Another faction is building this too</div>}
            </div>
            {!!s.queue?.length && (
              <>
                <h3>Queue</h3>
                {s.queue.map((q, i) => (
                  <div key={i}>{i + 1}. {itemName(ctx, q)} <button className="small" onClick={() => { dequeue(ctx, s.id, i); bump(); }}>remove</button></div>
                ))}
              </>
            )}
            <label style={{ display: "block", marginTop: 8 }}>
              <input type="checkbox" checked={!!s.autoBuild} onChange={(e) => { setAutoBuild(ctx, s.id, e.target.checked); bump(); }} /> Governor picks builds when the queue is empty
            </label>
            <h3>Change build <span className="legend">(shift-click to queue)</span></h3>
            {groups.map(([g, label]) => {
              const list = opts.filter((o) => o.group === g);
              if (!list.length) return null;
              return (
                <div key={g}>
                  <div className="legend" style={{ marginTop: 6 }}>{label}</div>
                  {list.map((o, i) => {
                    const turns = o.cost && L.materials > 0 ? Math.ceil(o.cost / L.materials) : null;
                    return (
                      <div key={g + i} className="card selectable" style={{ padding: "3px 8px", marginTop: 2 }} title={tip(o)} onClick={(e) => pick(o, e)}>
                        {o.item.kind === "unit" && <UnitPortrait design={o.item.design} color={me.def.color} still className="thumb" />}
                        <span>{o.name}</span>
                        <span className="dim num" style={{ float: "right" }}>{o.cost ? `${o.cost}m${turns ? ` · ${turns}t` : ""}` : ""}{o.note ? ` · ${o.note}` : ""}</span>
                        <div className="legend">{tip(o)}</div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
    </Screen>
  );
}

function WorkGrid({ ctx, me, s }: { ctx: Ctx; me: FactionState; s: Settlement }) {
  const tiles = workRadius(ctx.state.map, s.x, s.y);
  const cell = 46;
  return (
    <div style={{ position: "relative", width: cell * 5, height: cell * 5 }}>
      {tiles.map((t) => {
        let dx = t.x - s.x;
        const w = ctx.state.map.width;
        if (dx > w / 2) dx -= w;
        if (dx < -w / 2) dx += w;
        const dy = t.y - s.y;
        const y = tileYield(ctx, me, t, s);
        const worked = t.workedBy === s.id || (t.x === s.x && t.y === s.y);
        const sea = t.elevation < 0;
        return (
          <div key={`${t.x},${t.y}`} title={t.improvements.map((i) => ctx.data.improvements.find((x) => x.id === i)?.name).join(", ")}
            style={{
              position: "absolute", left: (dx + 2) * cell, top: (dy + 2) * cell, width: cell - 2, height: cell - 2,
              background: sea ? "#172a45" : t.cover === "lattice" ? "#3c5f68" : ["#6e5836", "#5f5c3a", "#465a36"][t.rainfall],
              border: worked ? "2px solid #e9e4d8" : "1px solid #2a313b", opacity: t.owner && t.owner !== me.id ? 0.35 : 1,
              fontSize: 10, lineHeight: "12px", padding: 2, fontFamily: "var(--mono)",
            }}>
            <div style={{ color: "#9fe08a" }}>{y.nutrients}n</div>
            <div style={{ color: "#f0a070" }}>{y.materials}m</div>
            <div style={{ color: "#f2d04a" }}>{y.power}p</div>
          </div>
        );
      })}
    </div>
  );
}
