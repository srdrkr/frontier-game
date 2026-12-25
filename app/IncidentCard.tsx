import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { IncidentGain } from "../spec/schema";
import type { Ctx, Design, FactionState } from "../src/engine/state";
import { answerIncident, gainAmount, incidentOf } from "../src/engine/incidents";
import { refreshPreviews, updateFog } from "../src/engine/player";
import { remnantDesign } from "../src/engine/remnant";
import { describeEffects } from "./describe";
import { CityPortrait, UnitPortrait } from "./Model";
import { settlementTier, VISIBLE_FACILITIES } from "./map3d/cities";
import { play } from "./sound";

const plus = (n: number, what: string) => `${n > 0 ? "+" : "-"}${Math.abs(n)} ${what}`;
const UNIT = { scout: "a scout", defender: "a defender", attacker: "an attack unit", swarm: "a tame Remnant swarm" };
/** One thing an answer gives or costs, in a few words. */
export function describeGain(ctx: Ctx, f: FactionState, g: IncidentGain): { text: string; good: boolean } {
  switch (g.k) {
    case "credits": return { text: plus(gainAmount(f, g), "Credits"), good: g.n > 0 };
    case "materials": return { text: plus(gainAmount(f, g), "Materials here"), good: g.n > 0 };
    case "labs": return { text: `+${g.n}% of a tech`, good: true };
    case "citizens": return { text: plus(g.n, Math.abs(g.n) === 1 ? "citizen" : "citizens"), good: g.n > 0 };
    case "unit": return { text: g.n > 1 ? `${g.n} ${g.role}s join you` : `${UNIT[g.role]} joins you`, good: true };
    case "boost": return { text: `${describeEffects(ctx.data, g.effects)} for ${g.turns} turns`, good: true };
    case "keep": return { text: `${describeEffects(ctx.data, g.effects)}, for good`, good: true };
    case "spark": return { text: "a spark: one tech gets 40% cheaper", good: true };
    case "ready": return { text: "all abilities ready", good: true };
    case "wild": return { text: `${g.n} wild swarm${g.n === 1 ? "" : "s"} at the gates`, good: false };
    case "mood": return { text: g.n > 0 ? "everyone likes you a little more" : "everyone likes you a little less", good: g.n > 0 };
    case "reveal": return { text: "the land around is mapped", good: true };
  }
}

/** A small story with a decision, and then what came of it. */
export function IncidentCard({ ctx, me, bump, close }: { ctx: Ctx; me: FactionState; bump: () => void; close: (learned: string[]) => void }) {
  const [now] = useState(() => incidentOf(ctx, me));
  const [end, setEnd] = useState<{ then: string; gains: { text: string; good: boolean }[]; learned: string[] } | null>(null);
  useEffect(() => { play("incident"); if (!now) close([]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  if (!now) return null;
  const { incident: i, town } = now, fill = (s: string) => s.replaceAll("{town}", town.name);
  const design: Design | null = i.show === "swarm" ? remnantDesign(ctx, "rem_drift_swarm") : i.show === "troops" ? me.designs.at(-1) ?? null : i.show === "scout" ? me.designs[2] ?? null : null;
  const pick = (n: 0 | 1) => {
    const before = i.options[n]!.outcomes.map((o) => o.get.map((g) => describeGain(ctx, me, g)));
    const r = answerIncident(ctx, me, n); if (!r) return close([]);
    refreshPreviews(ctx, me); updateFog(ctx, me);
    const gains = before[i.options[n]!.outcomes.indexOf(r.outcome)] ?? [];
    play(gains.some((g) => !g.good) && !gains.some((g) => g.good) ? "lose" : "win");
    setEnd({ then: fill(r.outcome.then), gains, learned: r.learned }); bump();
  };
  const list = (gs: { text: string; good: boolean }[]) => gs.map((g, k) => <span key={k} className={g.good ? "good" : "bad"}>{k ? ", " : ""}{g.text}</span>);
  return (
    <div className="modal-back" style={{ "--hue": "#ffb86b" } as CSSProperties}>
      <div className="story rise">
        <div className="storyart">
          {design ? <UnitPortrait design={design} color={i.show === "swarm" ? "#c07bff" : me.def.color} /> : <CityPortrait look={{ faction: me.id, color: me.def.color, tier: settlementTier(town.size), walls: town.facilities.includes("fac_perimeter_wall"), facilities: VISIBLE_FACILITIES.filter((x) => town.facilities.includes(x)), seat: town.id === me.seatId }} half={0.6} />}
          <span className="storytown">{town.name}</span>
        </div>
        <div className="storybody">
          <h1>{i.title}</h1>
          <p>{fill(i.text)}</p>
          {end ? (
            <div className="storyend rise" key="end">
              <p className="then">{end.then}</p>
              <div>{list(end.gains)}</div>
              <button className="primary" autoFocus onClick={() => close(end.learned)}>Continue</button>
            </div>
          ) : i.options.map((o, n) => (
            <button key={o.name} className="choice" onClick={() => pick(n as 0 | 1)}>
              <b>{fill(o.name)}</b>
              {o.outcomes.map((x, k) => <span key={k}>{o.outcomes.length > 1 && <i className="num">{k ? 100 - (o.outcomes[0]!.p ?? 50) : o.outcomes[0]!.p ?? 50}%</i>} {list(x.get.map((g) => describeGain(ctx, me, g)))}</span>)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
