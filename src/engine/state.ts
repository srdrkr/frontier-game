import type { CharterCategory, Faction, Rating } from "../../spec/schema";
import type { GameData } from "../data";
import { Rng } from "./rng";

export type Cover = "none" | "grove" | "lattice";
export type ResourceKind = "none" | "nutrients" | "materials" | "power";
export type FeatureKind = "none" | "obelisk" | "cache" | "arbiterWreck";

export interface Tile {
  x: number;
  y: number;
  /** -3..-1 sea depth, 0..3 land height */
  elevation: number;
  /** 0 arid, 1 moderate, 2 wet */
  rainfall: number;
  /** 0 flat, 1 rolling, 2 rugged */
  rockiness: number;
  cover: Cover;
  resource: ResourceKind;
  river: boolean;
  feature: FeatureKind;
  improvements: string[];
  owner: string | null;
  workedBy: number | null;
  settlement: number | null;
}

export interface GameMap {
  width: number;
  height: number;
  tiles: Tile[];
}

export const isSea = (t: Tile) => t.elevation < 0;

export interface Design {
  id: string;
  name: string;
  frame: string;
  payload: string;
  shielding: string;
  core: string;
  modules: string[];
}

export interface Unit {
  id: number;
  owner: string; // faction id or "remnant"
  design: Design;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  experience: number; // index into experience levels
  movesLeft: number; // in thirds
  home: number | null; // settlement id
  carried: Record<string, number>; // convoy cargo etc.
  task: UnitTask | null;
  obeliskUsed: boolean;
  coOptTurns: number;
  /** AI hint: explores early instead of guarding. */
  role?: "scout";
  /** Human units: let the AI run this unit. */
  auto?: boolean;
}

export type UnitTask =
  | { kind: "goto"; x: number; y: number; then?: "found" | "terraform" | "garrison" | "attack"; improvement?: string }
  | { kind: "terraform"; improvement: string; turnsLeft: number }
  | { kind: "garrison" };

export type BuildItem =
  | { kind: "unit"; design: Design }
  | { kind: "facility"; id: string }
  | { kind: "landmark"; id: string }
  | { kind: "orbital"; id: string }
  | { kind: "stockpile" };

export interface Settlement {
  id: number;
  name: string;
  owner: string;
  x: number;
  y: number;
  size: number;
  nutrientBox: number;
  materialBox: number;
  build: BuildItem;
  facilities: string[];
  landmarksHere: string[];
  specialists: string[]; // specialist ids, one per non-working citizen
  stress: number;
  unrestTurns: number;
  founded: number;
  /** Human build queue: next items after the current build. */
  queue?: BuildItem[];
  /** Human settlements: let the AI pick builds when the queue is empty. */
  autoBuild?: boolean;
  // last-turn derived values (for UI, AI and tests)
  last: SettlementReport;
}

export interface SettlementReport {
  nutrients: number;
  materials: number;
  power: number;
  waste: number;
  credits: number;
  labs: number;
  morale: number;
  steady: number;
  restless: number;
  inspired: number;
  unrest: boolean;
  surge: boolean;
  upkeepUnits: number;
}

export type Charter = Record<CharterCategory, string>;

export interface FactionState {
  id: string;
  def: Faction;
  human: boolean;
  alive: boolean;
  credits: number;
  labsBox: number;
  techs: string[];
  researching: string | null;
  techsLearned: number;
  charter: Charter;
  charterSwitchTurns: number;
  sliders: { credits: number; labs: number; morale: number };
  contacts: string[];
  atWar: string[];
  designs: Design[];
  builtDesigns: string[]; // design ids already prototyped
  landmarks: string[];
  orbitals: Record<string, number>;
  ratings: Record<Rating, number>;
  seatId: number | null;
  nameIndex: number;
  victory: string | null;
  /** Human research mode: blind picks for you and adds the blind bonus. */
  blind?: boolean;
  /** Human research goal: research steps toward it automatically. */
  goal?: string;
  /** Human fog of war: 1 where the faction has ever seen the tile. */
  explored?: number[];
}

export interface LogEntry {
  turn: number;
  faction?: string;
  kind: string;
  text: string;
}

export interface GameState {
  turn: number;
  rng: Rng;
  seed: number;
  map: GameMap;
  factions: FactionState[];
  settlements: Settlement[];
  units: Unit[];
  landmarkOwners: Record<string, string>;
  nextId: number;
  difficulty: string;
  log: LogEntry[];
  over: { winner: string | null; kind: string } | null;
  warming: number;
  /** Overrides rules.game.turnLimit for this game. */
  turnLimit?: number;
  seaLevel: number;
}

export interface Ctx {
  data: GameData;
  state: GameState;
}

export const tileAt = (map: GameMap, x: number, y: number): Tile | null => {
  if (y < 0 || y >= map.height) return null;
  const wx = ((x % map.width) + map.width) % map.width;
  return map.tiles[y * map.width + wx] ?? null;
};

/** Chebyshev distance with east-west wrap. */
export const dist = (map: GameMap, ax: number, ay: number, bx: number, by: number): number => {
  let dx = Math.abs(ax - bx);
  dx = Math.min(dx, map.width - dx);
  return Math.max(dx, Math.abs(ay - by));
};

export const neighbors = (map: GameMap, x: number, y: number, radius = 1): Tile[] => {
  const out: Tile[] = [];
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx === 0 && dy === 0) continue;
      const t = tileAt(map, x + dx, y + dy);
      if (t) out.push(t);
    }
  return out;
};

/** The 21-tile work radius: 5x5 minus corners, including the center. */
export const workRadius = (map: GameMap, x: number, y: number): Tile[] => {
  const out: Tile[] = [];
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
      const t = tileAt(map, x + dx, y + dy);
      if (t) out.push(t);
    }
  return out;
};

export function log(ctx: Ctx, kind: string, text: string, faction?: string) {
  ctx.state.log.push({ turn: ctx.state.turn, faction, kind, text });
}

export function faction(ctx: Ctx, id: string): FactionState {
  const f = ctx.state.factions.find((f) => f.id === id);
  if (!f) throw new Error(`unknown faction ${id}`);
  return f;
}

export const hasSpecial = (f: FactionState, hook: string) => f.def.specials.some((s) => s.hook === hook);
export const specialParam = (f: FactionState, hook: string, key: string, fallback: number): number => {
  const v = f.def.specials.find((s) => s.hook === hook)?.params?.[key];
  return typeof v === "number" ? v : fallback;
};
