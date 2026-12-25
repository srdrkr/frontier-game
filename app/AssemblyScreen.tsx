import type { Ctx, FactionState } from "../src/engine/state";
import { callSession, castVote, PROPOSAL_TEXT, proposalName, proposalOptions, tally, totalVotes, votesOf } from "../src/engine/assembly";
import { canStartComputeCorner, startComputeCorner, victoryPaths } from "../src/engine/victory";
import { Face } from "./Leader";
import { play } from "./sound";
import { Hemicycle, Ring, Screen } from "./ui";

const fname = (ctx: Ctx, id: string) => ctx.state.factions.find((f) => f.id === id)?.def.name ?? id;

export function AssemblyScreen({ ctx, me, bump, close, say }: { ctx: Ctx; me: FactionState; bump: () => void; close: () => void; say: (s: string) => void }) {
  const a = ctx.state.assembly;
  const total = totalVotes(ctx);
  const s = a.pending;
  const t = s ? tally(ctx, s) : null;
  const opts = proposalOptions(ctx, me);
  const voteLabel = (v: string) => v === "yes" ? "Yes" : v === "no" ? "No" : v === "abstain" ? "Abstain" : fname(ctx, v);
  return (
    <Screen id="assembly" close={close} title="Planetary Assembly" sub={a.founded === null ? "Not founded yet." : `Founded turn ${a.founded}. Votes come from population, and the Chair gets +${Math.round(ctx.data.rules.assembly.chairVoteBonus * 100)}%.`}>
        {a.founded === null ? (
          <p className="dim">Not founded yet. It convenes once any faction learns {ctx.data.techById.get(ctx.data.rules.assembly.foundingTech)?.name} and at least {ctx.data.rules.assembly.minContacts} factions have met someone.</p>
        ) : (
          <div className="legend">
            Chair: <b>{a.chair ? fname(ctx, a.chair) : "none"}</b>. Trade: {a.trade === 1 ? "Free Trade Compact (doubled)" : a.trade === -1 ? "repealed (halved)" : "normal"}.
            Atrocity ban: {a.banLifted ? "lifted" : "in force"}.
          </div>
        )}
        <div className="cols" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 10 }}>
          <div>
            {s && t ? (
              <div className="card" style={{ borderColor: "var(--accent)" }}>
                <h3 style={{ marginTop: 0 }}>In session: {proposalName(ctx, s.proposal)}</h3>
                <div className="legend">Called by {fname(ctx, s.caller)}. {PROPOSAL_TEXT[s.proposal]} {s.caller !== me.id ? "The vote is counted at the end of this turn." : "The vote is counted when you end the turn."}</div>
                <div className="actions">
                  {(s.candidates ?? ["yes", "no"]).concat("abstain").map((v) => (
                    <button key={v} className={s.votes[me.id] === v ? "primary small" : "small"} onClick={() => { castVote(ctx, me, v); play("vote"); bump(); }}>
                      {voteLabel(v)}
                    </button>
                  ))}
                </div>
                <h3>Forecast if the vote were now</h3>
                <table>
                  <thead><tr><th>Faction</th><th className="num">Votes</th><th>Vote</th><th>Why</th></tr></thead>
                  <tbody>
                    {t.voters.map((v) => (
                      <tr key={v.id}><td><span className="seat"><Face def={ctx.state.factions.find((f) => f.id === v.id)!.def} size={30} /> {fname(ctx, v.id)}{v.id === me.id ? " (you)" : ""}</span></td><td className="num">{v.votes}</td><td>{voteLabel(v.vote)}</td><td className="legend">{v.reason}</td></tr>
                    ))}
                  </tbody>
                </table>
                <div className="num" style={{ marginTop: 6 }}>
                  {Object.entries(t.counts).map(([k, n]) => <span key={k} style={{ marginRight: 12 }}>{voteLabel(k)}: {n}</span>)}
                </div>
                {s.proposal === "prop_supreme_chair" && <div className="legend">A Supreme Chair needs more than {Math.floor(total / 2)} of all {total} votes. Abstentions count against.</div>}
              </div>
            ) : a.founded !== null ? <div className="dim">No session under way.</div> : null}
            {a.founded !== null && (
              <>
                <h3>Call a session</h3>
                {opts.map((o) => (
                  <div key={o.id} className={`card ${o.ok ? "" : "disabled"}`} style={{ padding: "4px 8px", marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
                    <div style={{ flex: 1 }}><b>{o.name}</b><div className="legend">{o.text}{o.reason ? <span className="bad"> {o.reason}</span> : null}</div></div>
                    <button className="small" disabled={!o.ok} onClick={() => { if (callSession(ctx, me, o.id)) { say(`Session called: ${o.name}. Cast your vote, then end the turn.`); bump(); } }}>Call</button>
                  </div>
                ))}
              </>
            )}
          </div>
          <div>
            <Hemicycle votes={ctx.state.factions.filter((f) => f.alive).map((f) => ({ color: f.def.color, name: f.def.name, votes: votesOf(ctx, f) })).sort((x, y) => y.votes - x.votes)} />
            <table>
              <thead><tr><th>Faction</th><th className="num">Votes</th><th className="num">Share</th></tr></thead>
              <tbody>
                {ctx.state.factions.filter((f) => f.alive).sort((x, y) => votesOf(ctx, y) - votesOf(ctx, x)).map((f) => (
                  <tr key={f.id}><td><span className="seat"><Face def={f.def} size={30} /> {f.def.name}{f.id === me.id ? " (you)" : ""}{a.chair === f.id ? <span className="tag">Chair</span> : null}</span></td><td className="num">{votesOf(ctx, f)}</td><td className="num">{Math.round((votesOf(ctx, f) / Math.max(1, total)) * 100)}%</td></tr>
                ))}
              </tbody>
            </table>
            <h3>Past sessions</h3>
            {a.history.length === 0 && <div className="dim">None yet.</div>}
            {a.history.slice().reverse().slice(0, 12).map((h, i) => <div key={i} className="events"><span className="num dim">{h.turn}</span> {h.text}</div>)}
          </div>
        </div>
    </Screen>
  );
}

export function VictoryScreen({ ctx, me, bump, close, say }: { ctx: Ctx; me: FactionState; bump: () => void; close: () => void; say: (s: string) => void }) {
  const paths = victoryPaths(ctx, me);
  const corner = canStartComputeCorner(ctx, me);
  const HOW: Record<string, string> = {
    Dominion: "Hold most of the first Seats, the settlements where each faction began, for 10 turns. Or leave nobody outside your Pact standing free.",
    Mandate: "Be elected Supreme Chair in the Assembly with a majority of every vote on the planet.",
    Market: "Pay for the Compute Corner (the sum of every rival settlement's value) and hold your Seat for 20 turns.",
    Convergence: "Research to the end of the tree and complete the Keystone. Building it wakes the Remnant.",
  };
  return (
    <Screen id="victory" close={close} width={860} title="Paths to victory" sub={`Pact partners share a victory. At turn ${ctx.state.turnLimit ?? ctx.data.rules.game.turnLimit} the highest score wins.`}>
      <div className="paths">
        {paths.map((p) => (
          <div key={p.kind} className="card path">
            <Ring value={p.progress} color={p.leader && p.leader !== me.id ? "var(--bad)" : undefined}><b className="num">{Math.round(p.progress * 100)}%</b></Ring>
            <div className="big">{p.kind}</div>
            <div className="legend">{HOW[p.kind]}</div>
            <div style={{ marginTop: 6 }}>{p.status}</div>
            {p.kind === "Market" && !ctx.state.market && (
              <div className="actions">
                <button className="small" disabled={!corner.ok} onClick={() => { if (confirm(`Spend ${corner.price} Credits to begin the Compute Corner? Every faction outside your Pact will turn on you.`) && startComputeCorner(ctx, me)) { say("The Compute Corner is under way. Hold your Seat for 20 turns."); bump(); } }}>
                  Begin the Compute Corner ({corner.price} Credits)
                </button>
                {!corner.ok && <span className="legend bad">{corner.reason}</span>}
              </div>
            )}
          </div>
        ))}
      </div>
    </Screen>
  );
}
