import type { Ctx, FactionState } from "../src/engine/state";
import { availableTechs, techCost } from "../src/engine/research";
import { play } from "./sound";
import { setBlind, setResearch } from "../src/engine/player";
import { unlockInfo } from "./describe";
import { passage } from "./text";
import { Ring, Screen } from "./ui";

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
    <Screen id="research" close={close} title="Research" sub={`${me.techs.length} of ${d.techs.length} techs known. ${labsPerTurn} Labs a turn.`}>
        <div className="now">
          <Ring value={cur ? me.labsBox / cost : 0} size={92}><b className="num">{cur && labsPerTurn > 0 ? Math.max(1, Math.ceil((cost - me.labsBox) / labsPerTurn)) : "-"}</b><i>turns</i></Ring>
          <div>
            {cur ? (
              <>
                <div className="legend">Working on{me.goal && me.goal !== cur.id ? `, toward ${d.techById.get(me.goal)?.name}` : ""}</div>
                <div className="big">{cur.name}</div>
                <div className="num dim">{me.labsBox} / {cost} Labs{labsPerTurn > 0 ? "" : ", no Labs coming in"}</div>
              </>
            ) : <div className="bad big">Nothing selected. Labs are stored until you pick.</div>}
            <label style={{ display: "block", marginTop: 6 }}>
              <input type="checkbox" checked={!!me.blind} onChange={(e) => { setBlind(ctx, me, e.target.checked); if (e.target.checked && !me.researching) setResearch(ctx, me, null); bump(); }} />
              {" "}Blind research: the lab picks for you, {Math.round(d.rules.research.blindBonus * 100)}% faster
            </label>
          </div>
        </div>
        <h3>Available now</h3>
        <div className="cols" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 8 }}>
          {avail.map((t) => (
            <div key={t.id} className={`card selectable tech f-${FLAVORS.find((f) => t.flavor[f] >= 3) ?? "mixed"} ${t.id === me.researching ? "active" : ""}`} onClick={() => { setResearch(ctx, me, t.id); play("order"); bump(); }}>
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
        <div className="tiers">
          {[...tiers.keys()].sort((a, b) => a - b).map((k) => (
            <div key={k} className="tier">
              <div className="tierno">{k}</div>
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
    </Screen>
  );
}
