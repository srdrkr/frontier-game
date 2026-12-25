import type { Ctx, FactionState, Tile, Unit } from "../src/engine/state";

export interface Camera { cx: number; cy: number; zoom: number }
export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 5;

/** How tile yields are drawn: only where they help, on every known tile, or never. */
export type YieldMode = "auto" | "all" | "off";

export interface MapProps {
  ctx: Ctx;
  me: FactionState;
  version: number;
  camera: Camera;
  setCamera: (c: Camera) => void;
  selectedUnit: number | null;
  selectedTile: { x: number; y: number } | null;
  yields: YieldMode;
  /** A power just landed at these tiles. */
  strike?: { at: { x: number; y: number }[]; color: string; n: number };
  onTileClick: (t: Tile, opts: { right: boolean; shift: boolean }) => void;
  onTileDoubleClick: (t: Tile) => void;
  onHover: (t: Tile | null) => void;
}

export const YIELD_COLORS = { nutrients: "#5dff6a", materials: "#ff7a2f", power: "#ffe234" } as const;
export const REMNANT_COLOR = "#c07bff";

export function factionColor(ctx: Ctx, id: string): string {
  if (id === "remnant") return REMNANT_COLOR;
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

/** Moves the camera by a screen-space amount on the isometric map (right and down are positive). */
export function panScreen(c: Camera, right: number, down: number, width: number, height: number): Camera {
  const s = Math.SQRT1_2;
  const cx = c.cx + (right + down) * s;
  return { ...c, cx: ((cx % width) + width) % width, cy: Math.max(0, Math.min(height, c.cy + (down - right) * s)) };
}

let webgl: boolean | undefined;
/** Whether the 3D map can run here. Without WebGL 2 the game falls back to the flat map. */
export function has3D(): boolean {
  if (webgl === undefined) try { webgl = !!document.createElement("canvas").getContext("webgl2"); } catch { webgl = false; }
  return webgl;
}
