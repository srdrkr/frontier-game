import { RATINGS, type CharterCategory, type Rating } from "../spec/schema";
import type { Ctx, FactionState } from "../src/engine/state";
import { hasSpecial } from "../src/engine/state";
import { charterChoiceAvailable } from "../src/engine/research";
import { computeRatings, clampRating } from "../src/engine/ratings";
import { adoptCharter, charterForecast, type EmpireTotals } from "../src/engine/player";
import { useMemo } from "react";
import { describeEffects } from "./describe";
import { passage } from "./text";

interface Props { ctx: Ctx; me: FactionState; bump: () => void; close: () => void }

const CATS: CharterCategory[] = ["governance", "economy", "values", "horizon"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CAT_TEXT: Record<CharterCategory, string> = {
  governance: "How you are governed: who decides, and how much the citizens put up with.",
  economy: "How Power and Materials flow: markets, planning or care for the land.",
  values: "What your society rewards: strength, knowledge or wealth.",
  horizon: "The future society you are building toward. Late, powerful and costly.",
};
const DELTA_KEYS: [keyof EmpireTotals, string, boolean][] = [["credits", "Credits", true], ["labs", "Labs", true], ["materials", "Materials", true], ["nutrients", "Nutrient surplus", true], ["inspired", "Inspired", true], ["unrest", "in Unrest", false]];

function Deltas({ base, after }: { base: EmpireTotals; after: EmpireTotals }) {
  const parts = DELTA_KEYS.map(([k, label, up]) => ({ label, d: after[k] - base[k], good: up ? after[k] > base[k] : after[k] < base[k] })).filter((x) => x.d !== 0);
  if (!parts.length) return <div className="legend">No change to this turn's output.</div>;
  return (
    <div className="num" style={{ fontSize: 11, marginTop: 3 }}>
      {parts.map((p) => <span key={p.label} className={p.good ? "good" : "bad"} style={{ marginRight: 8, whiteSpace: "nowrap", display: "inline-block" }}>{p.d > 0 ? "+" : ""}{p.d} {p.label}</span>)}
    </div>
  );
}

export function CharterScreen({ ctx, me, bump, close }: Props) {
  const d = ctx.data;
  const rowFor = (r: Rating, lvl: number) => d.ratings.find((t) => t.rating === r)!.rows.find((x) => x.level === lvl);
  const preview = (cat: CharterCategory, id: string) => computeRatings(d, { ...me, charter: { ...me.charter, [cat]: id } });
  const hasLand = ctx.state.settlements.some((s) => s.owner === me.id);
  // Empire output per turn now and under each choice (computed once per open).
  const forecast = useMemo(() => {
    if (!hasLand) return null;
    const base = charterForecast(ctx, me, "governance", me.charter.governance);
    const by: Record<string, EmpireTotals> = {};
    for (const c of d.charter) if (charterChoiceAvailable(ctx, me, c.id) && me.charter[c.category] !== c.id) by[c.id] = charterForecast(ctx, me, c.category, c.id);
    return { base, by };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.charter.governance, me.charter.economy, me.charter.values, me.charter.horizon, me.techs.length]);
  const met = ctx.state.factions.filter((f) => f !== me && f.alive && me.contacts.includes(f.id));

  const adopt = (cat: CharterCategory, id: string) => {
    if (me.charter[cat] === id) return;
    const pain = hasSpecial(me, "constitution") ? "" : ` Every settlement gets ${d.rules.charterSwitch.restless} extra Restless for ${d.rules.charterSwitch.turns} turns.`;
    if (!confirm(`Adopt ${d.charter.find((c) => c.id === id)?.name}?${pain}`)) return;
    adoptCharter(ctx, me, cat, id);
    bump();
  };

  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={close}>Close (Esc)</button>
        <h2>Charter: your policies</h2>
        <div className="legend">Four policy choices set your faction's ratings. Every choice helps some ratings and hurts others. Green and red numbers under a choice show what your settlements would produce each turn under it, compared with now.</div>
        <div className="legend" style={{ marginBottom: 8 }}>
          Favors <b>{d.charter.find((c) => c.id === me.def.favored)?.name}</b> (+1 on its first bonus). Can never adopt <b>{d.charter.find((c) => c.id === me.def.hated)?.name}</b>.
          {me.charterSwitchTurns > 0 && <span className="bad"> Settling in from a recent change: {me.charterSwitchTurns} turns.</span>}
        </div>
        <div className="cols" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          {CATS.map((cat) => (
            <div key={cat}>
              <h3>{cap(cat)}</h3>
              <div className="legend" style={{ marginBottom: 6, minHeight: 32 }}>{CAT_TEXT[cat]}</div>
              {d.charter.filter((c) => c.category === cat).map((c) => {
                const ok = charterChoiceAvailable(ctx, me, c.id);
                const active = me.charter[cat] === c.id;
                const after = preview(cat, c.id);
                const changes = RATINGS.filter((r) => clampRating(d, r, after[r]) !== clampRating(d, r, me.ratings[r]));
                const req = c.requires ? d.techById.get(c.requires)?.name : null;
                return (
                  <div key={c.id} className={`card ${ok && !active ? "selectable" : ""} ${active ? "active" : ""} ${ok ? "" : "disabled"}`} style={{ marginBottom: 6 }}
                    onClick={() => ok && adopt(cat, c.id)}>
                    <b>{c.name}</b>
                    {c.id === me.def.favored && <span className="tag good" style={{ marginLeft: 6 }}>favored</span>}
                    {c.id === me.def.hated && <span className="tag bad" style={{ marginLeft: 6 }}>hated</span>}
                    <div className="num" style={{ fontSize: 12 }}>
                      {Object.entries(c.ratings).map(([k, v]) => <span key={k} className={(v ?? 0) > 0 ? "good" : "bad"} style={{ marginRight: 8, whiteSpace: "nowrap", display: "inline-block" }}>{cap(k)} {(v ?? 0) > 0 ? "+" : ""}{v}</span>)}
                      {c.isDefault && <span className="dim">No effect</span>}
                    </div>
                    {c.extra?.length ? <div className="legend">{describeEffects(d, c.extra)}</div> : null}
                    {(() => { const p = passage(ctx, c.id); return p ? <div className="legend" style={{ fontStyle: "italic", marginTop: 2 }}>"{p.text}" <span style={{ color: p.color }}>{p.by.split(",")[0]}</span></div> : null; })()}
                    {!ok && req && !me.techs.includes(c.requires!) && <div className="legend">Needs {req}</div>}
                    {ok && !active && forecast?.by[c.id] && <Deltas base={forecast.base} after={forecast.by[c.id]!} />}
                    {(() => {
                      const fans = met.filter((f) => f.def.favored === c.id).map((f) => f.def.name);
                      const foes = met.filter((f) => f.def.hated === c.id).map((f) => f.def.name);
                      return fans.length || foes.length ? (
                        <div className="legend">{fans.length ? <span className="good">Liked by {fans.join(", ")}. </span> : null}{foes.length ? <span className="bad">Hated by {foes.join(", ")}.</span> : null}</div>
                      ) : null;
                    })()}
                    {ok && !active && changes.length > 0 && (
                      <div className="legend" style={{ marginTop: 3 }}>
                        {changes.map((r) => <div key={r}>{cap(r)}: {rowFor(r, clampRating(d, r, after[r]))?.label}</div>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <h3>Ratings now</h3>
        <table>
          <thead><tr><th>Rating</th><th>Level</th><th>State</th><th>Effects</th></tr></thead>
          <tbody>
            {RATINGS.map((r) => {
              const lvl = clampRating(d, r, me.ratings[r]);
              const row = rowFor(r, lvl);
              return (
                <tr key={r}>
                  <td>{cap(r)}</td>
                  <td className={`num ${lvl > 0 ? "good" : lvl < 0 ? "bad" : ""}`}>{lvl > 0 ? "+" : ""}{lvl}{me.ratings[r] !== lvl ? <span className="dim"> ({me.ratings[r]})</span> : null}</td>
                  <td>{row?.label}</td>
                  <td className="dim">{describeEffects(d, row?.effects)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
