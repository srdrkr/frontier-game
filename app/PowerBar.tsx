import type { CSSProperties } from "react";
import type { Ctx, FactionState } from "../src/engine/state";
import { powersOf } from "../src/engine/powers";
import { PowerSign } from "./signs";

/** Abilities won from breakthroughs, along the bottom of the map. */
export function PowerBar({ ctx, me, use }: { ctx: Ctx; me: FactionState; use: (id: string) => void }) {
  const list = powersOf(ctx, me);
  if (!list.length) return null;
  return (
    <div className="powerbar">
      {list.map((p, i) => {
        const left = Math.min(1, p.wait / p.def.recharge);
        return (
          <button key={p.def.id} className={`power ${p.wait ? "wait" : p.blocked ? "blocked" : "ready"}`} style={{ "--hue": p.color, "--left": `${left * 360}deg` } as CSSProperties} aria-disabled={!!p.blocked} onClick={() => use(p.def.id)}>
            <PowerSign id={p.def.id} size={26} />
            {p.wait > 0 && <b className="num">{p.wait}</b>}
            {i < 9 && <span className="key">⇧{i + 1}</span>}
            <span className="powertip"><b>{p.name}</b>{p.def.text}<i className={p.blocked ? "bad" : "good"}>{p.blocked || `Ready. Then ${p.def.recharge} turns to recharge.`}</i></span>
          </button>
        );
      })}
    </div>
  );
}
