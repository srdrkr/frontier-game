import { useState } from "react";
import type { Ctx, Deal, FactionState } from "../src/engine/state";
import {
  answerOffer, canDeclareWar, declareWar, evaluateDeal, giveNotice, mood, propose, REL_NAMES, relation, relState, STANDING, strengthStep,
  techValue, tradeLinks,
} from "../src/engine/diplomacy";
import { score } from "../src/engine/turn";
import { hasSpecial } from "../src/engine/state";
import { greetingKey, voice, type VoiceKey } from "./text";

const OFFER_VOICE: Partial<Record<string, VoiceKey>> = { treaty: "treaty", pact: "pact", demand: "demand", truce: "truce", submit: "demand" };
const offerVoice = (from: string, kind: string) => (OFFER_VOICE[kind] ? voice(from, OFFER_VOICE[kind]!) : "");

const MOOD_COLOR = ["#8fcf78", "#8fcf78", "#b6d98a", "#c9c3b5", "#d9c07a", "#e0a060", "#e2725b", "#e2725b", "#ff5a4a"];

export function DiplomacyScreen({ ctx, me, bump, close, say }: { ctx: Ctx; me: FactionState; bump: () => void; close: () => void; say: (s: string) => void }) {
  const met = ctx.state.factions.filter((f) => f !== me && f.alive && me.contacts.includes(f.id));
  const [sel, setSel] = useState<string | null>(ctx.state.offers.find((o) => o.to === me.id)?.from ?? met[0]?.id ?? null);
  const offers = ctx.state.offers.filter((o) => o.to === me.id);
  const other = met.find((f) => f.id === sel);
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={close}>Close (Esc)</button>
        <h2>Diplomacy</h2>
        <div className="legend">Your Standing: <b>{STANDING[me.standing]}</b>. Breaking a Treaty or Pact without notice, or being caught spying on a partner, lowers it with everyone.</div>
        {offers.length > 0 && (
          <div className="card" style={{ marginTop: 8, borderColor: "var(--accent)" }}>
            <h3 style={{ marginTop: 0 }}>Waiting for your answer</h3>
            {offers.map((o) => (
              <div key={o.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "3px 0" }}>
                <span style={{ flex: 1 }}>{o.text}{offerVoice(o.from, o.deal.kind) ? <span className="legend" style={{ fontStyle: "italic" }}> "{offerVoice(o.from, o.deal.kind)}"</span> : null}</span>
                <button className="small primary" onClick={() => { say(answerOffer(ctx, me, o.id, true)); bump(); }}>Accept</button>
                <button className="small" onClick={() => { say(answerOffer(ctx, me, o.id, false)); bump(); }}>Refuse</button>
              </div>
            ))}
            <div className="legend">Unanswered offers lapse after a turn. Refusing a demand angers them and may start a war.</div>
          </div>
        )}
        <div className="cols" style={{ gridTemplateColumns: "320px 1fr", marginTop: 10 }}>
          <div>
            <table>
              <thead><tr><th>Faction</th><th>Status</th><th>Mood</th></tr></thead>
              <tbody>
                {ctx.state.factions.filter((f) => f !== me).map((f) => {
                  const known = me.contacts.includes(f.id);
                  const m = known && f.alive ? mood(ctx, f, me) : null;
                  const st = relState(ctx, me.id, f.id);
                  return (
                    <tr key={f.id} onClick={() => known && f.alive && setSel(f.id)} style={{ cursor: known ? "pointer" : "default", opacity: f.alive ? 1 : 0.4, background: f.id === sel ? "var(--panel-2)" : undefined }}>
                      <td><span className="swatch" style={{ background: f.def.color }} /> {known ? f.def.name : "Unknown faction"}</td>
                      <td className={st === "war" ? "bad" : st === "pact" || st === "treaty" ? "good" : ""}>{!f.alive ? "Eliminated" : REL_NAMES[st]}</td>
                      <td style={{ color: m ? MOOD_COLOR[m.step] : undefined }}>{m?.name ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {other ? <FactionDetail ctx={ctx} me={me} o={other} bump={bump} say={say} /> : <div className="dim">You haven't met anyone yet. Explore to make contact.</div>}
        </div>
      </div>
    </div>
  );
}

function FactionDetail({ ctx, me, o, bump, say }: { ctx: Ctx; me: FactionState; o: FactionState; bump: () => void; say: (s: string) => void }) {
  const m = mood(ctx, o, me);
  const str = strengthStep(ctx, o, me); // how strong you look to them
  const theirs = strengthStep(ctx, me, o);
  const st = relState(ctx, me.id, o.id);
  const rel = relation(ctx, me.id, o.id);
  const trade = ctx.state.settlements.filter((s) => s.owner === me.id).reduce((a, s) => a + (tradeLinks(ctx, me, s).find((l) => l.partner === o.id)?.amount ?? 0), 0);
  const leader = o.def.leaders.map((l) => `${l.name}, ${l.title}`).join(" and ");
  const ourTechs = me.techs.filter((t) => !o.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => o.techs.includes(p)));
  const theirTechs = o.techs.filter((t) => !me.techs.includes(t) && ctx.data.techById.get(t)!.prereqs.every((p) => me.techs.includes(p)));
  const [give, setGive] = useState<string>("");
  const [get, setGet] = useState<string>("");
  const [credits, setCredits] = useState(50);
  const [target, setTarget] = useState<string>("");
  const others = ctx.state.factions.filter((f) => f.alive && f !== me && f !== o && me.contacts.includes(f.id));
  const tech = (id: string) => ctx.data.techById.get(id)?.name ?? id;

  const offer = (label: string, deal: Deal, hint?: string) => {
    const v = evaluateDeal(ctx, o, me, deal);
    return (
      <div className="card" style={{ padding: "4px 8px", marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
        <div style={{ flex: 1 }}>
          <b>{label}</b>{hint && <span className="legend"> {hint}</span>}
          <div className="legend"><span className={v.accept ? "good" : "bad"}>{v.accept ? "They would agree." : "They would refuse."}</span> {v.reason}</div>
        </div>
        <button className="small" onClick={() => { const r = propose(ctx, me, o, deal); say(`${o.def.leaders[0]!.name}: "${voice(o.id, r.accepted ? "accept" : "refuse", ctx.state.turn)}" ${r.reason}`); bump(); }}>Propose</button>
      </div>
    );
  };

  const war = canDeclareWar(ctx, me, o.id);
  return (
    <div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <h2 style={{ color: o.def.color, margin: 0 }}>{o.def.name}</h2>
        <span className="dim">{leader}</span>
      </div>
      <div className="card" style={{ marginTop: 6, fontStyle: "italic", borderLeft: `3px solid ${o.def.color}` }}>"{voice(o.id, st === "war" ? "greetCold" : greetingKey(m.step), ctx.state.turn)}"</div>
      <div className="kv num" style={{ marginTop: 6 }}>
        <span>Status</span><span>{REL_NAMES[st]}{rel?.truceUntil ? `, ends turn ${rel.truceUntil}` : ""}{rel?.endsOn ? `, ends turn ${rel.endsOn} (notice given)` : ""}{st === "submission" ? (rel?.senior === me.id ? ", they serve you" : ", you serve them") : ""}</span>
        <span>Mood toward you</span><span style={{ color: MOOD_COLOR[m.step] }}>{m.name} ({m.score >= 0 ? "+" : ""}{m.score})</span>
        <span>You look to them</span><span>{str.name}</span>
        <span>They look to you</span><span>{theirs.name}</span>
        <span>Their Standing</span><span>{STANDING[o.standing]}</span>
        <span>Trade income</span><span>{trade ? `+${trade} Power a turn from them` : st === "treaty" || st === "pact" ? "none yet (grows with both sides' Power)" : "none: needs a Treaty"}</span>
        <span>Settlements / techs / score</span><span>{ctx.state.settlements.filter((s) => s.owner === o.id).length} / {o.techs.length} / {score(ctx, o)}</span>
      </div>
      <h3>Why they feel this way</h3>
      {m.reasons.length === 0 && <div className="dim">No strong feelings either way.</div>}
      {m.reasons.map((r, i) => <div key={i} className="num" style={{ display: "flex", gap: 8 }}><span style={{ width: 44, textAlign: "right" }} className={r.value > 0 ? "good" : "bad"}>{r.value > 0 ? "+" : ""}{r.value}</span><span>{r.text}</span></div>)}
      <div className="legend">Cordial (+1) or better accepts a Treaty. A Pact needs Warm (+4) and a Treaty at least 20 turns old.</div>

      <h3>Agreements</h3>
      {st === "war" && offer("Truce", { kind: "truce" }, `No attacks for ${ctx.data.rules.diplomacy.truceTurns} turns.`)}
      {st === "war" && offer("Demand their submission", { kind: "submit" }, "They pay you tribute and can't attack you.")}
      {st === "war" && offer("Offer your submission", { kind: "acceptSubmission" }, "Ends the war; you pay a quarter of your income as tribute.")}
      {(st === "contact" || st === "truce") && offer("Treaty", { kind: "treaty" }, "Open borders, trade income, no attacks.")}
      {st === "treaty" && offer("Pact", { kind: "pact" }, "Shared vision, shared tiles, double trade, shared victory.")}
      {(st === "treaty" || st === "pact") && !rel?.endsOn && (
        <div className="card" style={{ padding: "4px 8px", marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ flex: 1 }}><b>Give notice</b><div className="legend">Ends the {REL_NAMES[st]} next turn with no loss of Standing. They will be a little hurt.</div></div>
          <button className="small" onClick={() => { giveNotice(ctx, me, o.id); bump(); }}>Give notice</button>
        </div>
      )}
      {war.ok && (
        <div className="card" style={{ padding: "4px 8px", marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ flex: 1 }}><b>Declare war</b><div className={war.treachery ? "legend bad" : "legend"}>{war.treachery ? war.reason : "No agreement to break. Their Mood toward you drops sharply and their Pact partners join them."}</div></div>
          <button className="small" onClick={() => { if (confirm(`Declare war on ${o.def.name}?${war.treachery ? " " + war.reason : ""}`)) { declareWar(ctx, me, o.id); bump(); } }}>Declare war</button>
        </div>
      )}

      {(st !== "war" || hasSpecial(me, "twoChairs") || hasSpecial(o, "twoChairs")) && (
        <>
          <h3>Trade and gifts</h3>
          {st === "war" && <div className="legend">Two Chairs: the Anthropic Compact keeps a trade channel open even at war.</div>}
          <div className="card" style={{ padding: "6px 8px" }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span>Give</span>
              <select value={give} onChange={(e) => setGive(e.target.value)}>
                <option value="">nothing</option>
                {ourTechs.map((t) => <option key={t} value={t}>{tech(t)} (worth {techValue(ctx, o, t)})</option>)}
              </select>
              <span>for</span>
              <select value={get} onChange={(e) => setGet(e.target.value)}>
                <option value="">nothing (a gift)</option>
                {theirTechs.map((t) => <option key={t} value={t}>{tech(t)} (worth {techValue(ctx, me, t)})</option>)}
              </select>
            </div>
            {(give || get) && offer(give && get ? "Swap techs" : give ? "Gift a tech" : "Ask for a tech", { kind: "trade", give: give ? { tech: give } : {}, get: get ? { tech: get } : {} })}
            {get && offer(`Buy it for ${Math.round(techValue(ctx, me, get) * 1.2)} Credits`, { kind: "trade", give: { credits: Math.round(techValue(ctx, me, get) * 1.2) }, get: { tech: get } })}
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }}>
              <span>Credits</span>
              <input type="number" min={10} step={10} value={credits} onChange={(e) => setCredits(Math.max(0, Number(e.target.value)))} style={{ width: 80 }} />
            </div>
            {offer(`Gift ${credits} Credits`, { kind: "trade", give: { credits }, get: {} }, "Gifts improve their Mood for a while.")}
            {offer(`Demand ${credits} Credits`, { kind: "demand", get: { credits } }, "A threat. Works when you look Strong to them.")}
          </div>
          {others.length > 0 && (
            <>
              <h3>Ask them to fight</h3>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span>Declare war on</span>
                <select value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">choose a faction</option>
                  {others.map((f) => <option key={f.id} value={f.id}>{f.def.name}</option>)}
                </select>
              </div>
              {target && offer("Joint war", { kind: "jointWar", target })}
              {target && offer(`Joint war, paying ${credits} Credits`, { kind: "jointWar", target, get: { credits } })}
            </>
          )}
        </>
      )}
    </div>
  );
}
