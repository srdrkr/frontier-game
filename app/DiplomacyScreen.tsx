import { useState } from "react";
import type React from "react";
import type { Ctx, Deal, FactionState } from "../src/engine/state";
import {
  answerOffer, canDeclareWar, declareWar, evaluateDeal, giveNotice, mood, propose, REL_NAMES, relation, relState, STANDING, strengthStep,
  techValue, tradeLinks,
} from "../src/engine/diplomacy";
import { score } from "../src/engine/turn";
import { hasSpecial } from "../src/engine/state";
import { greetingKey, voice, type VoiceKey } from "./text";
import { Face, LeaderPortrait, moodFace } from "./Leader";
import { play } from "./sound";
import { Crest, Screen } from "./ui";

const OFFER_VOICE: Partial<Record<string, VoiceKey>> = { treaty: "treaty", pact: "pact", demand: "demand", truce: "truce", submit: "demand" };
const offerVoice = (from: string, kind: string) => (OFFER_VOICE[kind] ? voice(from, OFFER_VOICE[kind]!) : "");

const MOOD_COLOR = ["#8fcf78", "#8fcf78", "#b6d98a", "#c9c3b5", "#d9c07a", "#e0a060", "#e2725b", "#e2725b", "#ff5a4a"];

export function DiplomacyScreen({ ctx, me, open, bump, close, say }: { ctx: Ctx; me: FactionState; /** The faction to start with. */ open?: string; bump: () => void; close: () => void; say: (s: string) => void }) {
  const met = ctx.state.factions.filter((f) => f !== me && f.alive && me.contacts.includes(f.id));
  const [sel, setSel] = useState<string | null>(open ?? ctx.state.offers.find((o) => o.to === me.id)?.from ?? met[0]?.id ?? null);
  const offers = ctx.state.offers.filter((o) => o.to === me.id);
  const other = met.find((f) => f.id === sel);
  return (
    <Screen id="diplomacy" close={close} title="Diplomacy" sub={<>Your Standing: <b>{STANDING[me.standing]}</b>. Breaking a Treaty or Pact without notice, or being caught spying on a partner, lowers it with everyone.</>}>
        {offers.length > 0 && (
          <div className="card" style={{ marginTop: 8, borderColor: "var(--accent)" }}>
            <h3 style={{ marginTop: 0 }}>Waiting for your answer</h3>
            {offers.map((o) => (
              <div key={o.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "3px 0" }}>
                <Face def={ctx.state.factions.find((f) => f.id === o.from)!.def} mood={moodFace(mood(ctx, ctx.state.factions.find((f) => f.id === o.from)!, me).step)} size={44} />
                <span style={{ flex: 1 }}>{o.text}{offerVoice(o.from, o.deal.kind) ? <span className="legend" style={{ fontStyle: "italic" }}> "{offerVoice(o.from, o.deal.kind)}"</span> : null}</span>
                <button className="small primary" onClick={() => { play(o.deal.kind === "truce" ? "peace" : o.deal.kind === "treaty" || o.deal.kind === "pact" ? "treaty" : "credits"); say(answerOffer(ctx, me, o.id, true)); bump(); }}>Accept</button>
                <button className="small" onClick={() => { play("refuse"); say(answerOffer(ctx, me, o.id, false)); bump(); }}>Refuse</button>
              </div>
            ))}
            <div className="legend">Unanswered offers lapse after a turn. Refusing a demand angers them and may start a war.</div>
          </div>
        )}
        <div className="cols" style={{ gridTemplateColumns: "320px 1fr", marginTop: 10 }}>
          <div>
            {ctx.state.factions.filter((f) => f !== me).map((f) => {
              const known = me.contacts.includes(f.id), open = known && f.alive, m = open ? mood(ctx, f, me) : null, st = relState(ctx, me.id, f.id);
              return (
                <div key={f.id} className={`card rival ${open ? "selectable" : "disabled"} ${f.id === sel ? "active" : ""}`} onClick={() => open && setSel(f.id)}>
                  {known ? <Face def={f.def} mood={m ? moodFace(m.step, st === "war") : "calm"} size={52} /> : <Crest faction="" color="#59606f" size={52} />}
                  <div>
                    <b>{known ? f.def.name : "Unknown faction"}</b>
                    <div className="legend"><span className={st === "war" ? "bad" : st === "pact" || st === "treaty" ? "good" : ""}>{!f.alive ? "Eliminated" : known ? REL_NAMES[st] : "Not met"}</span>{m ? <span style={{ color: MOOD_COLOR[m.step] }}> · {m.name}</span> : null}</div>
                  </div>
                </div>
              );
            })}
          </div>
          {other ? <FactionDetail key={other.id} ctx={ctx} me={me} o={other} bump={bump} say={say} /> : <div className="dim">You haven't met anyone yet. Explore to make contact.</div>}
        </div>
    </Screen>
  );
}

function FactionDetail({ ctx, me, o, bump, say }: { ctx: Ctx; me: FactionState; o: FactionState; bump: () => void; say: (s: string) => void }) {
  const m = mood(ctx, o, me);
  const str = strengthStep(ctx, o, me); // how strong you look to them
  const theirs = strengthStep(ctx, me, o);
  const st = relState(ctx, me.id, o.id);
  const rel = relation(ctx, me.id, o.id);
  const trade = ctx.state.settlements.filter((s) => s.owner === me.id).reduce((a, s) => a + (tradeLinks(ctx, me, s).find((l) => l.partner === o.id)?.amount ?? 0), 0);
  const [who, setWho] = useState(0);
  const [reply, setReply] = useState<{ text: string; yes: boolean; why: string } | null>(null);
  const face = reply ? (reply.yes ? "warm" : m.step <= 4 && st !== "war" ? "calm" : "cold") : moodFace(m.step, st === "war");
  const leader = o.def.leaders[who] ?? o.def.leaders[0]!, partner = o.def.leaders[1 - who];
  const line = reply?.text ?? voice(o.id, st === "war" ? "greetCold" : greetingKey(m.step), ctx.state.turn);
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
        <button className="small" onClick={() => { const r = propose(ctx, me, o, deal), text = voice(o.id, r.accepted ? "accept" : "refuse", ctx.state.turn); play(!r.accepted ? "refuse" : deal.kind === "treaty" || deal.kind === "pact" ? "treaty" : deal.kind === "truce" ? "peace" : deal.kind === "trade" ? "credits" : "order"); setReply({ text, yes: r.accepted, why: `${label}: ${r.accepted ? "agreed" : "refused"}. ${r.reason}` }); say(`${o.def.leaders[0]!.name}: "${text}" ${r.reason}`); bump(); }}>Propose</button>
      </div>
    );
  };

  const war = canDeclareWar(ctx, me, o.id);
  return (
    <div>
      <div className="audience" style={{ "--fc": o.def.color } as React.CSSProperties}>
        <div className="sitter">
          <LeaderPortrait id={leader.portrait} color={o.def.color} mood={face} live cue={line} fallback={<Crest faction={o.id} color={o.def.color} size={96} />} />
          {partner && <button className="second" title={`Talk to ${partner.name}`} onClick={() => setWho(1 - who)}><Face def={o.def} who={1 - who} mood={face} size={72} /></button>}
        </div>
        <div>
          <div className="big who"><Crest faction={o.id} color={o.def.color} size={30} /> {o.def.name}</div>
          <div>{leader.name}<span className="dim">, {leader.title}</span></div>
          <div className="speech">"{line}"</div>
          {reply && <div className={reply.yes ? "good" : "bad"} style={{ margin: "-4px 0 8px" }}>{reply.why}</div>}
      <div className="kv num" style={{ marginTop: 6 }}>
        <span>Status</span><span>{REL_NAMES[st]}{rel?.truceUntil ? `, ends turn ${rel.truceUntil}` : ""}{rel?.endsOn ? `, ends turn ${rel.endsOn} (notice given)` : ""}{st === "submission" ? (rel?.senior === me.id ? ", they serve you" : ", you serve them") : ""}</span>
        <span>Mood toward you</span><span style={{ color: MOOD_COLOR[m.step] }}>{m.name} ({m.score >= 0 ? "+" : ""}{m.score})</span>
        <span>You look to them</span><span>{str.name}</span>
        <span>They look to you</span><span>{theirs.name}</span>
        <span>Their Standing</span><span>{STANDING[o.standing]}</span>
        <span>Trade income</span><span>{trade ? `+${trade} Power a turn from them` : st === "treaty" || st === "pact" ? "none yet (grows with both sides' Power)" : "none: needs a Treaty"}</span>
        <span>Settlements / techs / score</span><span>{ctx.state.settlements.filter((s) => s.owner === o.id).length} / {o.techs.length} / {score(ctx, o)}</span>
      </div>
        </div>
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
          <button className="small" onClick={() => { if (confirm(`Declare war on ${o.def.name}?${war.treachery ? " " + war.reason : ""}`)) { declareWar(ctx, me, o.id); play("war"); bump(); } }}>Declare war</button>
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

/** A leader calls: first contact, or a declaration of war. */
export function CallScreen({ ctx, me, o, why, close, talk }: { ctx: Ctx; me: FactionState; o: FactionState; why: "contact" | "war"; close: () => void; talk: () => void }) {
  const m = mood(ctx, o, me), l = o.def.leaders[0]!, line = voice(o.id, why === "war" ? "war" : greetingKey(m.step), ctx.state.turn);
  return (
    <Screen id="diplomacy" width={860} close={close} closeLabel="Close" title={why === "war" ? `${o.def.name} declares war` : `You have met ${o.def.name}`} sub={why === "war" ? "Their units will attack yours on sight, and their Pact partners may join." : "You can now trade, sign treaties and swap techs with them."}>
      <div className="audience big-call" style={{ "--fc": o.def.color } as React.CSSProperties}>
        <div className="sitter"><LeaderPortrait id={l.portrait} color={o.def.color} mood={why === "war" ? "cold" : moodFace(m.step)} live cue={line} fallback={<Crest faction={o.id} color={o.def.color} size={110} />} />
          {o.def.leaders[1] && <span className="second"><Face def={o.def} who={1} mood={why === "war" ? "cold" : moodFace(m.step)} size={84} /></span>}</div>
        <div>
          <div className="big who"><Crest faction={o.id} color={o.def.color} size={34} /> {o.def.name}</div>
          <div>{o.def.leaders.map((x) => x.name).join(" and ")}<span className="dim">, {l.title}</span></div>
          <div className="speech">"{line}"</div>
          <div className="legend">Mood toward you: <b style={{ color: MOOD_COLOR[m.step] }}>{m.name}</b>. You look {strengthStep(ctx, o, me).name.toLowerCase()} to them.</div>
          <div className="actions" style={{ marginTop: 14 }}><button className="primary" onClick={talk}>{why === "war" ? "Open talks" : "Make an offer"}</button><button onClick={close}>Later</button></div>
        </div>
      </div>
    </Screen>
  );
}
