import { useEffect, useRef } from "react";
import type { Ctx, FactionState } from "../src/engine/state";
import { factionColor, type Camera } from "./mapShared";

interface Props { ctx: Ctx; me: FactionState; version: number; camera: Camera; view: [number, number][]; onJump: (cx: number, cy: number) => void }

const SEA = ["#0a1d40", "#10406a", "#1c8a94"];
const LAND = ["#b0703a", "#94823f", "#4c7a3a"];

/** The whole known world, with borders, settlements and the part on screen. Click or drag to move there. */
export function Minimap({ ctx, me, version, camera, view, onJump }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<HTMLCanvasElement | null>(null);
  const { map } = ctx.state;
  const s = 220 / map.width, w = 220, h = Math.round(map.height * s);

  useEffect(() => {
    const cv = (world.current ??= document.createElement("canvas"));
    cv.width = map.width; cv.height = map.height;
    const g = cv.getContext("2d")!;
    map.tiles.forEach((t, i) => {
      if (!me.explored?.[i]) return;
      g.globalAlpha = 1;
      g.fillStyle = t.cover === "lattice" ? "#7d5bd6" : t.elevation < 0 ? SEA[t.elevation + 3]! : LAND[t.rainfall]!;
      g.fillRect(t.x, t.y, 1, 1);
      if (t.owner) { g.globalAlpha = t.elevation < 0 ? 0.35 : 0.6; g.fillStyle = factionColor(ctx, t.owner); g.fillRect(t.x, t.y, 1, 1); }
    });
  }, [ctx, me, map, version]);

  useEffect(() => {
    const cv = canvas.current!, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#070a14"; g.fillRect(0, 0, w, h);
    if (world.current) g.drawImage(world.current, 0, 0, w, h);
    for (const c of ctx.state.settlements) {
      if (!me.explored?.[c.y * map.width + c.x]) continue;
      g.fillStyle = "#05070c"; g.fillRect(c.x * s - 1.5, c.y * s - 1.5, 5, 5);
      g.fillStyle = c.owner === me.id ? "#fff" : factionColor(ctx, c.owner); g.fillRect(c.x * s - 0.5, c.y * s - 0.5, 3, 3);
    }
    g.strokeStyle = "#fff"; g.lineWidth = 1.2;
    for (const o of [-1, 0, 1]) {
      g.beginPath();
      view.forEach(([dx, dz], i) => g[i ? "lineTo" : "moveTo"]((camera.cx + dx + o * map.width) * s, (camera.cy + dz) * s));
      g.closePath(); g.stroke();
    }
  }, [ctx, me, map, version, camera, view, s, w, h]);

  const jump = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); onJump((e.clientX - r.left) / s, (e.clientY - r.top) / s); };
  return (
    <div className="minimap">
      <canvas ref={canvas} style={{ width: w, height: h }} onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); jump(e); }} onPointerMove={(e) => { if (e.buttons & 1) jump(e); }} />
    </div>
  );
}
