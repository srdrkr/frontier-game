import { RATINGS, type CharterCategory, type Rating } from "../spec/schema";
import type { Ctx, FactionState } from "../src/engine/state";
import { hasSpecial } from "../src/engine/state";
import { charterChoiceAvailable } from "../src/engine/research";
import { computeRatings, clampRating } from "../src/engine/ratings";
import { adoptCharter } from "../src/engine/player";
import { describeEffects } from "./describe";

interface Props { ctx: Ctx; me: FactionState; bump: () => void; close: () => void }

const CATS: CharterCategory[] = ["governance", "economy", "values", "horizon"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function CharterScreen({ ctx, me, bump, close }: Props) {
  const d = ctx.data;
  const rowFor = (r: Rating, lvl: number) => d.ratings.find((t) => t.rating === r)!.rows.find((x) => x.level === lvl);
  const preview = (cat: CharterCategory, id: string) => computeRatings(d, { ...me, charter: { ...me.charter, [cat]: id } });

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
        <h2>Charter</h2>
        <div className="legend" style={{ marginBottom: 8 }}>
          Favors <b>{d.charter.find((c) => c.id === me.def.favored)?.name}</b> (+1 on its first bonus). Can never adopt <b>{d.charter.find((c) => c.id === me.def.hated)?.name}</b>.
          {me.charterSwitchTurns > 0 && <span className="bad"> Settling in from a recent change: {me.charterSwitchTurns} turns.</span>}
        </div>
        <div className="cols" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          {CATS.map((cat) => (
            <div key={cat}>
              <h3>{cap(cat)}</h3>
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
                      {Object.entries(c.ratings).map(([k, v]) => <span key={k} className={(v ?? 0) > 0 ? "good" : "bad"} style={{ marginRight: 8, whiteSpace: "nowrap" }}>{cap(k)} {(v ?? 0) > 0 ? "+" : ""}{v}</span>)}
                      {c.isDefault && <span className="dim">No effect</span>}
                    </div>
                    {c.extra?.length ? <div className="legend">{describeEffects(d, c.extra)}</div> : null}
                    {!ok && req && !me.techs.includes(c.requires!) && <div className="legend">Needs {req}</div>}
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
