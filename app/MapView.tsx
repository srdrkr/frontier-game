import { useEffect, useRef, useState } from "react";
import type { Ctx, FactionState, Tile, Unit } from "../src/engine/state";
import { tileAt } from "../src/engine/state";
import { isMilitary } from "../src/engine/settlement";
import { previewPath, visibleSet } from "../src/engine/player";
import { unitMoves } from "../src/engine/units";

export interface Camera { cx: number; cy: number; zoom: number }

interface Props {
  ctx: Ctx;
  me: FactionState;
  version: number;
  camera: Camera;
  setCamera: (c: Camera) => void;
  selectedUnit: number | null;
  selectedTile: { x: number; y: number } | null;
  onTileClick: (t: Tile, opts: { right: boolean; shift: boolean }) => void;
  onTileDoubleClick: (t: Tile) => void;
  onHover: (t: Tile | null) => void;
}

const BASE = 30;
const SEA = ["#101d30", "#172a45", "#21405f"]; // depth -3, -2, -1
const LAND = ["#b08a52", "#948c58", "#66804c"]; // arid, moderate, wet
const RES = { nutrients: "#7fc46b", materials: "#d9733f", power: "#f2d04a" } as const;

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

export function factionColor(ctx: Ctx, id: string): string {
  if (id === "remnant") return "#b48cff";
  return ctx.state.factions.find((f) => f.id === id)?.def.color ?? "#999";
}

export function unitLetter(ctx: Ctx, u: Unit): string {
  if (u.owner === "remnant") return "R";
  const kind = ctx.data.payloads.find((p) => p.id === u.design.payload)?.kind;
  if (kind === "settler") return "S";
  if (kind === "shapers") return "T";
  if (u.role === "scout") return "E";
  if (kind === "transport") return "B";
  if (kind === "convoy") return "C";
  if (kind === "intrusion") return "I";
  const att = ctx.data.payloads.find((p) => p.id === u.design.payload)?.attack;
  const def = ctx.data.shielding.find((s) => s.id === u.design.shielding)?.defense;
  return typeof att === "number" && typeof def === "number" && att > def ? "A" : "D";
}

export function MapView(p: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean; button: number } | null>(null);
  const { ctx, me, camera } = p;
  const map = ctx.state.map;
  const ts = BASE * camera.zoom;

  useEffect(() => {
    const el = canvas.current!.parentElement!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toTile = (sx: number, sy: number): Tile | null => {
    const tx = Math.floor((sx - size.w / 2) / ts + camera.cx);
    const ty = Math.floor((sy - size.h / 2) / ts + camera.cy);
    return tileAt(map, tx, ty);
  };

  // ---------------------------------------------------------------- draw
  useEffect(() => {
    const cv = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size.w * dpr;
    cv.height = size.h * dpr;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#05070a";
    g.fillRect(0, 0, size.w, size.h);

    const explored = me.explored ?? [];
    const visible = visibleSet(ctx, me);
    const x0 = Math.floor(camera.cx - size.w / 2 / ts) - 1;
    const x1 = Math.ceil(camera.cx + size.w / 2 / ts) + 1;
    const y0 = Math.max(0, Math.floor(camera.cy - size.h / 2 / ts) - 1);
    const y1 = Math.min(map.height - 1, Math.ceil(camera.cy + size.h / 2 / ts) + 1);
    const sx = (x: number) => (x - camera.cx) * ts + size.w / 2;
    const sy = (y: number) => (y - camera.cy) * ts + size.h / 2;
    const idx = (t: Tile) => t.y * map.width + t.x;

    // terrain
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = tileAt(map, x, y);
        if (!t || !explored[idx(t)]) continue;
        const px = sx(x), py = sy(y);
        let col: string;
        if (t.elevation < 0) col = SEA[Math.max(0, t.elevation + 3)]!;
        else col = shade(LAND[t.rainfall]!, (t.elevation - 1) * 10);
        g.fillStyle = col;
        g.fillRect(px, py, ts + 0.5, ts + 0.5);
        if (t.elevation >= 0 && t.rockiness > 0 && ts > 12) {
          g.fillStyle = "rgba(40,28,18,0.35)";
          const n = t.rockiness * 3;
          for (let i = 0; i < n; i++) {
            const h = ((t.x * 73856093) ^ (t.y * 19349663) ^ (i * 83492791)) >>> 0;
            g.fillRect(px + ((h % 97) / 97) * ts * 0.85, py + (((h >> 8) % 89) / 89) * ts * 0.85, ts * 0.08, ts * 0.08);
          }
        }
        if (t.cover === "grove") {
          g.fillStyle = "#3d5b33";
          for (const [ox, oy] of [[0.25, 0.3], [0.65, 0.25], [0.45, 0.65], [0.75, 0.7]]) {
            g.beginPath(); g.arc(px + ox! * ts, py + oy! * ts, ts * 0.11, 0, Math.PI * 2); g.fill();
          }
        } else if (t.cover === "lattice") {
          g.fillStyle = "rgba(127,214,224,0.45)";
          g.fillRect(px, py, ts, ts);
          g.strokeStyle = "rgba(180,140,255,0.8)";
          g.lineWidth = Math.max(1, ts * 0.04);
          g.beginPath();
          g.moveTo(px + ts * 0.1, py + ts * 0.9); g.lineTo(px + ts * 0.5, py + ts * 0.1); g.lineTo(px + ts * 0.9, py + ts * 0.8);
          g.moveTo(px + ts * 0.2, py + ts * 0.4); g.lineTo(px + ts * 0.8, py + ts * 0.45);
          g.stroke();
        }
        if (t.river) {
          g.strokeStyle = "#4f8fd0";
          g.lineWidth = Math.max(1.5, ts * 0.08);
          g.beginPath(); g.moveTo(px, py + ts * 0.3); g.quadraticCurveTo(px + ts * 0.5, py + ts * 0.75, px + ts, py + ts * 0.55); g.stroke();
        }
        if (t.resource !== "none" && ts > 10) {
          g.fillStyle = RES[t.resource];
          const cx = px + ts * 0.82, cy = py + ts * 0.18, r = ts * 0.1;
          g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.fill();
        }
        // improvements
        for (const imp of t.improvements) {
          if (imp === "imp_farm" || imp === "imp_kelp_bed") {
            g.strokeStyle = "rgba(230,220,150,0.55)"; g.lineWidth = 1;
            g.beginPath();
            for (let i = 1; i < 4; i++) { g.moveTo(px + ts * 0.15, py + (ts * i) / 4); g.lineTo(px + ts * 0.85, py + (ts * i) / 4); }
            g.stroke();
          } else if (imp === "imp_mine" || imp === "imp_sea_platform") {
            g.fillStyle = "#3a2a20";
            g.beginPath(); g.moveTo(px + ts * 0.5, py + ts * 0.3); g.lineTo(px + ts * 0.72, py + ts * 0.7); g.lineTo(px + ts * 0.28, py + ts * 0.7); g.closePath(); g.fill();
          } else if (imp === "imp_collector" || imp === "imp_tide_array") {
            g.fillStyle = "#e6c34a"; g.fillRect(px + ts * 0.18, py + ts * 0.6, ts * 0.22, ts * 0.22);
            g.strokeStyle = "#3a3220"; g.strokeRect(px + ts * 0.18, py + ts * 0.6, ts * 0.22, ts * 0.22);
          } else if (imp === "imp_road" || imp === "imp_rail") {
            g.strokeStyle = imp === "imp_rail" ? "#2b2b2b" : "#6e5338"; g.lineWidth = Math.max(1, ts * 0.06);
            g.beginPath();
            for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
              const n = tileAt(map, t.x + dx, t.y + dy);
              if (n && (n.improvements.includes("imp_road") || n.improvements.includes("imp_rail") || n.settlement !== null)) {
                g.moveTo(px + ts / 2, py + ts / 2); g.lineTo(px + ts / 2 + dx * ts, py + ts / 2 + dy * ts);
              }
            }
            g.stroke();
          } else if (ts > 18) {
            g.fillStyle = "rgba(20,20,20,0.6)"; g.font = `${Math.round(ts * 0.3)}px ui-monospace, monospace`;
            g.fillText(ctx.data.improvements.find((i) => i.id === imp)?.name.charAt(0) ?? "?", px + ts * 0.08, py + ts * 0.92);
          }
        }
        if (t.feature !== "none" && ts > 10) {
          g.font = `${Math.round(ts * 0.5)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillStyle = t.feature === "cache" ? "#ffd86b" : t.feature === "obelisk" ? "#c9a8ff" : "#c0c4c8";
          g.fillText(t.feature === "cache" ? "◆" : t.feature === "obelisk" ? "▲" : "✕", px + ts / 2, py + ts / 2);
          g.textAlign = "start"; g.textBaseline = "alphabetic";
        }
      }

    // territory tint and borders
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = tileAt(map, x, y);
        if (!t || !t.owner || !explored[idx(t)]) continue;
        const col = factionColor(ctx, t.owner);
        const px = sx(x), py = sy(y);
        g.globalAlpha = 0.1; g.fillStyle = col; g.fillRect(px, py, ts, ts); g.globalAlpha = 1;
        g.strokeStyle = col; g.lineWidth = Math.max(1.5, ts * 0.07);
        g.beginPath();
        const edge = (dx: number, dy: number, ax: number, ay: number, bx: number, by: number) => {
          const n = tileAt(map, t.x + dx, t.y + dy);
          if (!n || n.owner !== t.owner) { g.moveTo(px + ax * ts, py + ay * ts); g.lineTo(px + bx * ts, py + by * ts); }
        };
        edge(0, -1, 0, 0, 1, 0); edge(0, 1, 0, 1, 1, 1); edge(-1, 0, 0, 0, 0, 1); edge(1, 0, 1, 0, 1, 1);
        g.stroke();
      }

    // worked tiles of a selected own settlement
    const selT = p.selectedTile ? tileAt(map, p.selectedTile.x, p.selectedTile.y) : null;
    const selS = selT?.settlement != null ? ctx.state.settlements.find((s) => s.id === selT.settlement && s.owner === me.id) : undefined;
    if (selS) {
      g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 1; g.setLineDash([3, 3]);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const t = tileAt(map, x, y);
          if (t?.workedBy === selS.id) g.strokeRect(sx(x) + 2, sy(y) + 2, ts - 4, ts - 4);
        }
      g.setLineDash([]);
    }

    // settlements
    for (const s of ctx.state.settlements) {
      const t = tileAt(map, s.x, s.y)!;
      if (!explored[idx(t)]) continue;
      for (let k = -1; k <= 1; k++) {
        const x = s.x + k * map.width;
        if (x < x0 || x > x1 || s.y < y0 || s.y > y1) continue;
        const px = sx(x), py = sy(s.y);
        g.fillStyle = factionColor(ctx, s.owner);
        g.strokeStyle = "#0b0d10"; g.lineWidth = 2;
        g.beginPath(); g.roundRect(px + ts * 0.1, py + ts * 0.1, ts * 0.8, ts * 0.8, ts * 0.15); g.fill(); g.stroke();
        g.fillStyle = "#0b0d10"; g.font = `bold ${Math.round(ts * 0.45)}px ui-monospace, monospace`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(String(s.size), px + ts / 2, py + ts / 2 + 1);
        if (s.owner === me.id && s.build.kind === "stockpile" && !s.queue?.length && !s.autoBuild) {
          g.fillStyle = "#ff5a4a"; g.beginPath(); g.arc(px + ts * 0.85, py + ts * 0.15, ts * 0.12, 0, Math.PI * 2); g.fill();
        }
        if (ts >= 20) {
          g.font = `${Math.max(10, Math.round(ts * 0.38))}px ui-sans-serif, system-ui, sans-serif`;
          const w = g.measureText(s.name).width + 8;
          g.fillStyle = "rgba(8,10,14,0.78)";
          g.fillRect(px + ts / 2 - w / 2, py + ts + 1, w, ts * 0.5);
          g.fillStyle = factionColor(ctx, s.owner);
          g.fillText(s.name, px + ts / 2, py + ts * 1.26);
        }
        g.textAlign = "start"; g.textBaseline = "alphabetic";
      }
    }

    // units: one marker per tile
    const byTile = new Map<number, Unit[]>();
    for (const u of ctx.state.units) {
      const t = tileAt(map, u.x, u.y)!;
      const i = idx(t);
      if (u.owner !== me.id && !visible.has(i)) continue;
      if (!byTile.has(i)) byTile.set(i, []);
      byTile.get(i)!.push(u);
    }
    for (const [i, us] of byTile) {
      const tx = i % map.width, ty = Math.floor(i / map.width);
      const top = us.find((u) => u.id === p.selectedUnit) ?? us.find((u) => u.owner !== me.id) ?? us.find((u) => isMilitary(ctx, u.design)) ?? us[0]!;
      for (let k = -1; k <= 1; k++) {
        const x = tx + k * map.width;
        if (x < x0 || x > x1 || ty < y0 || ty > y1) continue;
        const px = sx(x), py = sy(ty);
        const onSettlement = ctx.state.settlements.some((s) => s.x === tx && s.y === ty);
        const cx = px + ts * (onSettlement ? 0.78 : 0.5), cy = py + ts * (onSettlement ? 0.78 : 0.5);
        const r = ts * (onSettlement ? 0.22 : 0.32);
        const col = factionColor(ctx, top.owner);
        const spent = top.owner === me.id && top.movesLeft <= 0;
        g.globalAlpha = spent ? 0.55 : 1;
        g.fillStyle = col; g.strokeStyle = "#0b0d10"; g.lineWidth = 2;
        if (top.owner === "remnant") {
          g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath();
        } else { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); }
        g.fill(); g.stroke();
        g.fillStyle = "#0b0d10"; g.font = `bold ${Math.round(r * 1.1)}px ui-monospace, monospace`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(unitLetter(ctx, top), cx, cy + 1);
        g.textAlign = "start"; g.textBaseline = "alphabetic";
        g.globalAlpha = 1;
        if (us.length > 1) {
          g.fillStyle = "#f3efe6"; g.font = `bold ${Math.round(ts * 0.28)}px ui-monospace, monospace`;
          g.fillText(String(us.length), cx + r * 0.75, cy - r * 0.6);
        }
        if (top.health < top.maxHealth) {
          g.fillStyle = "#300"; g.fillRect(cx - r, cy + r + 2, r * 2, 3);
          g.fillStyle = top.health / top.maxHealth > 0.5 ? "#6c6" : "#d84"; g.fillRect(cx - r, cy + r + 2, (r * 2 * top.health) / top.maxHealth, 3);
        }
        if (top.id === p.selectedUnit) {
          g.strokeStyle = "#fff"; g.lineWidth = 2; g.setLineDash([4, 3]);
          g.beginPath(); g.arc(cx, cy, r + 4, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        }
      }
    }

    // fog
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = tileAt(map, x, y);
        if (!t) continue;
        const i = idx(t);
        if (!explored[i]) continue;
        if (!visible.has(i)) { g.fillStyle = "rgba(4,6,10,0.42)"; g.fillRect(sx(x), sy(y), ts + 0.5, ts + 0.5); }
      }

    // selected tile, hover and path
    if (p.selectedTile) {
      g.strokeStyle = "#f3efe6"; g.lineWidth = 2;
      g.strokeRect(sx(p.selectedTile.x) + 1, sy(p.selectedTile.y) + 1, ts - 2, ts - 2);
    }
    if (hover && p.selectedUnit !== null) {
      const u = ctx.state.units.find((v) => v.id === p.selectedUnit);
      if (u && u.owner === me.id && (u.x !== hover.x || u.y !== hover.y)) {
        const path = previewPath(ctx, u.id, hover.x, hover.y);
        if (path && path.length) {
          g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 2; g.setLineDash([5, 4]);
          g.beginPath();
          let lx = u.x;
          g.moveTo(sx(lx) + ts / 2, sy(u.y) + ts / 2);
          for (const st of path) {
            // unwrap x so the line takes the short way across the seam
            let x = st.x;
            while (x - lx > map.width / 2) x -= map.width;
            while (lx - x > map.width / 2) x += map.width;
            g.lineTo(sx(x) + ts / 2, sy(st.y) + ts / 2);
            lx = x;
          }
          g.stroke(); g.setLineDash([]);
          const turns = Math.ceil(path.length / Math.max(1, unitMoves(ctx, u) / 3));
          g.fillStyle = "#f3efe6"; g.font = `bold ${Math.round(ts * 0.4)}px ui-monospace, monospace`;
          g.fillText(`${turns}t`, sx(lx) + ts * 0.6, sy(path[path.length - 1]!.y) + ts * 0.3);
        }
      }
    }
  }, [p.version, size, camera, p.selectedUnit, p.selectedTile, hover, ctx, me, map, ts]);

  // ---------------------------------------------------------------- input
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, cx: camera.cx, cy: camera.cy, moved: false, button: e.button };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    const d = drag.current;
    if (d && d.button === 0) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
      if (d.moved) {
        const cy = Math.max(0, Math.min(map.height, d.cy - dy / ts));
        p.setCamera({ ...camera, cx: (((d.cx - dx / ts) % map.width) + map.width) % map.width, cy });
        return;
      }
    }
    const t = toTile(e.clientX - rect.left, e.clientY - rect.top);
    const h = t ? { x: t.x, y: t.y } : null;
    if (h?.x !== hover?.x || h?.y !== hover?.y) { setHover(h); p.onHover(t); }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const rect = canvas.current!.getBoundingClientRect();
    const t = toTile(e.clientX - rect.left, e.clientY - rect.top);
    if (t) p.onTileClick(t, { right: e.button === 2, shift: e.shiftKey });
  };
  const onWheel = (e: React.WheelEvent) => {
    const z = Math.max(0.35, Math.min(2.5, camera.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
    p.setCamera({ ...camera, zoom: z });
  };
  const onDouble = (e: React.MouseEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    const t = toTile(e.clientX - rect.left, e.clientY - rect.top);
    if (t) p.onTileDoubleClick(t);
  };

  return (
    <canvas
      ref={canvas}
      style={{ width: size.w, height: size.h, display: "block", cursor: "crosshair" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => { setHover(null); p.onHover(null); }}
      onWheel={onWheel}
      onDoubleClick={onDouble}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
