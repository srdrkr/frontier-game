import { useMemo, useState } from "react";
import type { Ctx, FactionState } from "../src/engine/state";
import { designStats, previewDesign, retireDesign, saveDesign, validateDesign, workshopParts, type DesignSpec } from "../src/engine/workshop";
import { unitCostMaterials } from "../src/engine/units";
import { describeEffects } from "./describe";

export function WorkshopScreen({ ctx, me, bump, close, say }: { ctx: Ctx; me: FactionState; bump: () => void; close: () => void; say: (s: string) => void }) {
  const P = useMemo(() => workshopParts(ctx, me), [ctx, me]);
  const best = <T,>(list: T[], key: (t: T) => number) => list.slice().sort((a, b) => key(b) - key(a))[0];
  const [spec, setSpec] = useState<DesignSpec>({
    frame: P.frames[0]!.id,
    payload: (best(P.payloads.filter((p) => typeof p.attack === "number"), (p) => p.attack as number) ?? P.payloads[0]!).id,
    shielding: P.shielding[0]!.id,
    core: (best(P.cores, (c) => c.health) ?? P.cores[0]!).id,
    modules: [],
  });
  const [name, setName] = useState("");
  const errs = validateDesign(ctx, me, spec);
  const d = previewDesign(ctx, spec);
  const st = designStats(ctx, d);
  const seat = ctx.state.settlements.find((s) => s.id === me.seatId) ?? ctx.state.settlements.find((s) => s.owner === me.id);
  const cost = seat ? unitCostMaterials(ctx, me, seat, d) : st.materials;
  const proto = !me.builtDesigns.includes(d.id) && P.payloads.find((p) => p.id === spec.payload)?.kind === "combat";
  const set = (k: keyof DesignSpec, v: string) => setSpec((s) => ({ ...s, [k]: v }));
  const toggleModule = (id: string) => setSpec((s) => ({ ...s, modules: s.modules.includes(id) ? s.modules.filter((m) => m !== id) : [...s.modules, id] }));
  const modInfo = (id: string) => ctx.data.modules.find((m) => m.id === id);
  const sel = (label: string, k: keyof DesignSpec, opts: { id: string; name: string; extra: string }[]) => (
    <label style={{ display: "block", marginTop: 6 }}>
      <span className="legend" style={{ display: "inline-block", width: 70 }}>{label}</span>
      <select value={spec[k] as string} onChange={(e) => set(k, e.target.value)}>
        {opts.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.extra})</option>)}
      </select>
    </label>
  );
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={close}>Close (Esc)</button>
        <h2>Workshop</h2>
        <div className="legend">Combine a frame, payload, shielding, core and up to two modules. New combat designs pay a one-time prototype surcharge the first time you build them.</div>
        <div className="cols" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 8 }}>
          <div>
            {sel("Frame", "frame", P.frames.map((f) => ({ id: f.id, name: f.name, extra: `${f.domain}, ${f.moves} moves` })))}
            {sel("Payload", "payload", P.payloads.map((p) => ({ id: p.id, name: p.name, extra: p.kind === "combat" ? `attack ${p.attack}` : p.kind })))}
            {sel("Shielding", "shielding", P.shielding.map((s) => ({ id: s.id, name: s.name, extra: `defense ${s.defense}` })))}
            {sel("Core", "core", P.cores.map((c) => ({ id: c.id, name: c.name, extra: `${c.health} health` })))}
            <h3>Modules</h3>
            {P.modules.length === 0 && <div className="dim">None unlocked yet.</div>}
            {P.modules.map((m) => (
              <label key={m.id} style={{ display: "block" }}>
                <input type="checkbox" checked={spec.modules.includes(m.id)} onChange={() => toggleModule(m.id)} /> {m.name}
                <span className="legend"> {describeEffects(ctx.data, modInfo(m.id)?.effects) || ""} ({m.domains.join("/")}, {m.combat && m.noncombat ? "any unit" : m.combat ? "combat" : "non-combat"})</span>
              </label>
            ))}
          </div>
          <div>
            <div className="card">
              <b>{name.trim() || st.name}</b>
              <div className="kv num" style={{ marginTop: 6 }}>
                <span>Attack / defense</span><span>{st.attack} / {st.defense}</span>
                <span>Moves</span><span>{st.moves} ({st.domain})</span>
                <span>Health</span><span>{st.health}</span>
                <span>Cost</span><span>{cost} Materials{seat ? ` at ${seat.name}` : ""}{proto ? " (includes prototype surcharge)" : ""}</span>
              </div>
              {errs.map((e) => <div key={e} className="bad">{e}</div>)}
              <div className="actions">
                <input placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
                <button className="primary" disabled={errs.length > 0} onClick={() => { const r = saveDesign(ctx, me, spec, name); if (!Array.isArray(r)) { say(`${r.name} added to your build list.`); bump(); } }}>Save design</button>
              </div>
            </div>
            <h3>Your designs</h3>
            <table>
              <thead><tr><th>Design</th><th className="num">A/D</th><th className="num">Mv</th><th className="num">Cost</th><th /></tr></thead>
              <tbody>
                {me.designs.filter((x, i) => me.designs.findIndex((y) => y.id === x.id) === i).map((x) => {
                  const s2 = designStats(ctx, x);
                  return (
                    <tr key={x.id}>
                      <td>{x.name}{x.custom ? <span className="tag" style={{ marginLeft: 4 }}>yours</span> : null}</td>
                      <td className="num">{s2.attack}/{s2.defense}</td><td className="num">{s2.moves}</td>
                      <td className="num">{seat ? unitCostMaterials(ctx, me, seat, x) : s2.materials}</td>
                      <td><button className="small" onClick={() => { if (retireDesign(ctx, me, x.id)) { me.retiredDesigns = [...(me.retiredDesigns ?? []), x.id]; bump(); } else say("You need at least one design of that kind."); }}>Retire</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
