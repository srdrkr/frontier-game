import type { CSSProperties, ReactNode } from "react";

/** Every screen has its own color, sign and backdrop, so you know where you are at a glance. */
export type ScreenId = "settlement" | "research" | "charter" | "diplomacy" | "assembly" | "workshop" | "victory" | "log" | "help" | "discovery" | "end";
export const SCREENS: Record<ScreenId, { hue: string; icon: string }> = {
  settlement: { hue: "var(--accent)", icon: "M3 21V10l5-3v14M8 21V4l6-2v19M14 21V9l7 3v9M2 21h20M11 7v0M11 11v0M11 15v0M17.5 14v0M17.5 17.5v0" },
  research: { hue: "#4fd6ef", icon: "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M20 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M12 22.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M5.2 5.1l5 5M18.8 5.1l-5 5M12 14.5v5" },
  charter: { hue: "#f0c04c", icon: "M6 2h9l4 4v16H6zM15 2v4h4M9 10h7M9 13.5h7M9 17h4" },
  diplomacy: { hue: "#ff7fa3", icon: "M9 5a7 7 0 1 0 0 14A7 7 0 0 0 9 5M15 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14" },
  assembly: { hue: "#a98bff", icon: "M3 19a9 9 0 0 1 18 0M7 19a5 5 0 0 1 10 0M2 19h20M12 4v3M5 7l2 2M19 7l-2 2" },
  workshop: { hue: "#ff9440", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" },
  victory: { hue: "#7fe05c", icon: "M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4M12 14v4M8 21h8M9.5 18h5" },
  log: { hue: "#9fb0c8", icon: "M5 4v0M5 12v0M5 20v0M10 4h11M10 12h11M10 20h11" },
  help: { hue: "#9fb0c8", icon: "M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3M12 18.5v0" },
  discovery: { hue: "#4fd6ef", icon: "M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19" },
  end: { hue: "#ffd34d", icon: "M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.8l-5.5 2.9 1.2-6.1-4.5-4.2 6.1-.8z" },
};

export function Icon({ of, size = 18 }: { of: ScreenId; size?: number }) {
  return <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={SCREENS[of].icon} /></svg>;
}

export function Screen({ id, title, sub, close, closeLabel = "Close", width, hero, children }: {
  id: ScreenId; title: ReactNode; sub?: ReactNode; close?: () => void; closeLabel?: string; width?: number; /** Fills the header behind the title. */ hero?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="modal-back" onClick={close}>
      <div className={`modal scr scr-${id}`} style={{ "--hue": SCREENS[id].hue, maxWidth: width } as CSSProperties} onClick={(e) => e.stopPropagation()}>
        <header className={`scr-head ${hero ? "tall" : ""}`}>
          {hero}
          <span className="scr-sign"><Icon of={id} size={24} /></span>
          <div className="scr-title"><h2>{title}</h2>{sub && <div className="scr-sub">{sub}</div>}</div>
          {close && <button className="close" onClick={close}>{closeLabel}<span className="key">Esc</span></button>}
        </header>
        <div className="scr-body">{children}</div>
      </div>
    </div>
  );
}

/** Each faction's crest: a plain shape in its color. */
const CREST: Record<string, string> = {
  anthropic: "M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4",
  openai: "M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM12 8l3.5 2v4L12 16l-3.5-2v-4z",
  deepmind: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M2.5 15c4 3 15 0 19-6",
  meta: "M12 12c-2-4-4-5-6-5s-3.5 2-3.5 5S4 17 6 17s4-1 6-5 4-5 6-5 3.5 2 3.5 5-1.5 5-3.5 5-4-1-6-5",
  microsoft: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  huggingface: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 13.5c1 2.5 7 2.5 8 0M9 9v0M15 9v0",
  xai: "M12 2l3 6v8l3 5h-4.5L12 18l-1.5 3H6l3-5V8z",
};
export function Crest({ faction, color, size = 34 }: { faction: string; color: string; size?: number }) {
  return (
    <span className="crest" style={{ "--fc": color, width: size, height: size } as CSSProperties}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={CREST[faction] ?? "M12 3l9 9-9 9-9-9z"} /></svg>
    </span>
  );
}

/** Progress as a ring with something in the middle. */
export function Ring({ value, size = 74, color = "var(--hue)", children }: { value: number; size?: number; color?: string; children?: ReactNode }) {
  const r = 15.9;
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="3" />
        <circle cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(0, Math.min(100, value * 100))} 100`} transform="rotate(-90 18 18)" opacity={value > 0.004 ? 1 : 0} />
      </svg>
      <span>{children}</span>
    </span>
  );
}

/** The Assembly floor: one seat per slice of the vote, colored by who holds it. */
export function Hemicycle({ votes }: { votes: { color: string; name: string; votes: number }[] }) {
  const total = Math.max(1, votes.reduce((a, v) => a + v.votes, 0)), rows = [34, 28, 22, 16, 10], seats = rows.reduce((a, b) => a + b, 0);
  const spots = rows.flatMap((n, k) => Array.from({ length: n }, (_, i) => ({ a: Math.PI * (i / (n - 1)), r: 96 - k * 14 }))).sort((p, q) => q.a - p.a || q.r - p.r);
  let acc = 0;
  const upTo = votes.map((v) => (acc += v.votes));
  const holder = (i: number) => { const x = ((i + 0.5) / seats) * total; return votes[Math.max(0, upTo.findIndex((u) => x <= u))]; };
  return (
    <svg className="hemi" viewBox="-104 -104 208 112" role="img" aria-label={votes.map((v) => `${v.name} ${v.votes}`).join(", ")}>
      {spots.map((s, i) => { const v = holder(i); return <circle key={i} cx={Math.cos(s.a) * s.r} cy={-Math.sin(s.a) * s.r} r={4.1} fill={v?.color ?? "#444"}><title>{v ? `${v.name}: ${v.votes} votes` : ""}</title></circle>; })}
      <text x="0" y="-6" textAnchor="middle" fontSize="17" fontWeight="700" fill="#fff">{total}</text>
      <text x="0" y="5" textAnchor="middle" fontSize="7.5" fill="#a9afbd">votes</text>
    </svg>
  );
}
