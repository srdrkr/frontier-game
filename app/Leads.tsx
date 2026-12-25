import type { Ctx, FactionState } from "../src/engine/state";
import { sparkLeads } from "../src/engine/sparks";

export const Bulb = ({ size = 13, on }: { size?: number; on?: boolean }) => (
  <svg className={`bulb ${on ? "on" : ""}`} width={size} height={size} viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M13 2L5 13.5h6L10 22l9-12.5h-6.5z" /></svg>
);

/** Things to do in the world that would give the labs an idea. The tech being worked on comes first. */
export function Leads({ ctx, me, open }: { ctx: Ctx; me: FactionState; open: () => void }) {
  const all = sparkLeads(ctx, me), first = all.find((l) => l.tech === me.researching), list = [...(first ? [first] : []), ...all.filter((l) => l !== first)].slice(0, 4);
  if (!list.length) return null;
  return (
    <div className="section leadlist">
      <h3 style={{ marginTop: 0 }}><Bulb /> Sparks to chase</h3>
      {list.map((l) => (
        <button key={l.tech} className={l.tech === me.researching ? "hot" : ""} onClick={open} title={`Makes ${ctx.data.techById.get(l.tech)?.name} ${Math.round(ctx.data.rules.research.sparkDiscount * 100)}% cheaper`}>
          <span><b>{l.do}</b><span className="legend">{ctx.data.techById.get(l.tech)?.name}{l.tech === me.researching ? ", what the labs are on now" : ""}</span></span>
          <span className="num">{l.have}/{l.need}</span>
          <i style={{ width: `${(l.have / l.need) * 100}%` }} />
        </button>
      ))}
    </div>
  );
}
