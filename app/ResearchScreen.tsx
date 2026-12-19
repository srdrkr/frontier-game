import type { Ctx, FactionState } from "../src/engine/state";
import { availableTechs, techCost } from "../src/engine/research";
import { setBlind, setResearch } from "../src/engine/player";
import { unlockInfo } from "./describe";
import { passage } from "./text";

interface Props { ctx: Ctx; me: FactionState; labsPerTurn: number; bump: () => void; close: () => void }

const FLAVORS = ["reach", "insight", "make", "force"] as const;
const FLAVOR_NAME = { reach: "Reach", insight: "Insight", make: "Make", force: "Force" };

export function ResearchScreen({ ctx, me, labsPerTurn, bump, close }: Props) {
  const d = ctx.data;
  const avail = availableTechs(ctx, me);
  const cur = me.researching ? d.techById.get(me.researching) : null;
  const cost = cur ? techCost(ctx, me, cur.id) : 0;
  const tiers = new Map<number, typeof d.techs>();
  for (const t of d.techs) {
    const k = t.tier ?? 1;
    if (!tiers.has(k)) tiers.set(k, []);
    tiers.get(k)!.push(t);
  }
  const flavor = (t: (typeof d.techs)[number]) => FLAVORS.filter((f) => t.flavor[f] >= 3).map((f) => FLAVOR_NAME[f]).join(" / ") || "Mixed";

  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={close}>Close (Esc)</button>
        <h2>Research <span className="dim num">{me.techs.length} of {d.techs.length} known</span></h2>
        <div className="card" style={{ marginBottom: 10 }}>
          {cur ? (
            <>
              Researching <b>{cur.name}</b>
              {me.goal && me.goal !== cur.id && <> toward <b>{d.techById.get(me.goal)?.name}</b></>}
              <div className="bar"><div style={{ width: `${Math.min(100, (100 * me.labsBox) / cost)}%` }} /></div>
              <span className="num dim">{me.labsBox} / {cost} Labs, {labsPerTurn > 0 ? `${Math.max(1, Math.ceil((cost - me.labsBox) / labsPerTurn))} turns` : "no Labs coming in"}</span>
            </>
          ) : (
            <span className="bad">Nothing selected. Labs are stored until you pick.</span>
          )}
          <label style={{ display: "block", marginTop: 6 }}>
            <input type="checkbox" checked={!!me.blind} onChange={(e) => { setBlind(ctx, me, e.target.checked); if (e.target.checked && !me.researching) setResearch(ctx, me, null); bump(); }} />
            {" "}Blind research: the lab picks for you, {Math.round(d.rules.research.blindBonus * 100)}% faster
          </label>
        </div>
        <h3>Available now</h3>
        <div className="cols" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 8 }}>
          {avail.map((t) => (
            <div key={t.id} className={`card selectable ${t.id === me.researching ? "active" : ""}`} onClick={() => { setResearch(ctx, me, t.id); bump(); }}>
              <b>{t.name}</b> <span className="dim num" style={{ float: "right" }}>{techCost(ctx, me, t.id)}</span>
              <div className="legend">{flavor(t)}, tier {t.tier}</div>
              {(() => { const p = passage(ctx, t.id); return p ? <div className="legend" style={{ fontStyle: "italic", marginTop: 3 }}>"{p.text}" <span style={{ color: p.color }}>{p.by}</span></div> : null; })()}
              <div style={{ marginTop: 4 }}>
                {t.unlocks.map((u) => { const i = unlockInfo(d, u); return <div key={u} style={{ marginBottom: 3 }}><span className="tag">{i.kind}</span>{i.name}{i.text && <div className="legend" style={{ marginLeft: 4 }}>{i.text}</div>}</div>; })}
              </div>
            </div>
          ))}
        </div>
        <h3>All techs <span className="legend">(click a locked tech to set it as a goal)</span></h3>
        <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
          {[...tiers.keys()].sort((a, b) => a - b).map((k) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 150 }}>
              <div className="legend">Tier {k}</div>
              {tiers.get(k)!.map((t) => {
                const known = me.techs.includes(t.id);
                const can = avail.some((a) => a.id === t.id);
                const title = `${t.name}\nNeeds: ${t.prereqs.map((p) => d.techById.get(p)?.name).join(", ") || "nothing"}\nUnlocks: ${t.unlocks.map((u) => unlockInfo(d, u).name).join(", ")}`;
                return (
                  <div key={t.id} title={title} className={`techcell ${known ? "known" : can ? "avail" : "locked"} ${me.goal === t.id ? "goal" : ""}`}
                    onClick={() => { if (!known) { setResearch(ctx, me, t.id); bump(); } }}>
                    {t.name}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
