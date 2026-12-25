import { useEffect, useState } from "react";
import { getLevels, play, setLevels, type Levels } from "./sound";

/** Speaker button with sliders for music and effects. M mutes from anywhere. */
export function SoundControl({ up }: { /** Opens upward, for the foot of a page. */ up?: boolean }) {
  const [l, set] = useState<Levels>(getLevels), [open, setOpen] = useState(false);
  const change = (p: Partial<Levels>) => { setLevels(p); set(getLevels()); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const t = (e.target as HTMLElement).tagName; if (e.key.toLowerCase() === "m" && t !== "INPUT" && t !== "SELECT" && !e.metaKey && !e.ctrlKey) change({ muted: !getLevels().muted }); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const quiet = l.muted || (l.music === 0 && l.effects === 0);
  return (
    <span className="sound">
      <button className={quiet ? "dim" : ""} onClick={() => setOpen((v) => !v)} title="Sound (M mutes)" aria-label="Sound">
        <svg className="ico" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={`M4 9v6h4l5 4V5L8 9z${quiet ? "M17 9l5 6M22 9l-5 6" : "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"}`} /></svg>
      </button>
      {open && (
        <div className={`card soundbox ${up ? "up" : ""}`}>
          <label>Music <span className="num dim">{Math.round(l.music * 100)}</span><input type="range" min={0} max={1} step={0.05} value={l.music} onChange={(e) => change({ music: Number(e.target.value), muted: false })} /></label>
          <label>Effects <span className="num dim">{Math.round(l.effects * 100)}</span><input type="range" min={0} max={1} step={0.05} value={l.effects} onChange={(e) => change({ effects: Number(e.target.value), muted: false })} onPointerUp={() => play("order")} /></label>
          <label><input type="checkbox" checked={l.muted} onChange={(e) => change({ muted: e.target.checked })} /> Mute all <span className="key">M</span></label>
        </div>
      )}
    </span>
  );
}
