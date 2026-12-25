import type { CharterCategory, Difficulty, Effect, Faction, Rating } from "../../spec/schema";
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
  /** Player-made in the workshop: kept when designs refresh. */
  custom?: boolean;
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
  /** The transport this unit is riding on. */
  aboard?: number;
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
  /** Set on a first Seat: the faction that founded it. It stays set when the settlement changes hands. */
  firstSeatOf?: string;
  /** Human build queue: next items after the current build. */
  queue?: BuildItem[];
  /** Human settlements: let the AI pick builds when the queue is empty. */
  autoBuild?: boolean;
  /** Forced unrest from intrusion, turns left. */
  inciteTurns?: number;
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
  /** Trade income included in power. */
  trade?: number;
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
  /** Diplomatic Standing step index: 0 Exemplary .. 7 Pariah. */
  standing: number;
  /** What this faction remembers about others; drives Mood. */
  memory: MemoryEntry[];
  /** Settlement ids this faction sees through intrusion datalinks. */
  datalinks: number[];
  /** Labs halved until this turn (intrusion virus). */
  virusUntil?: number;
  /** Trade blocked until this turn (Assembly sanctions). */
  sanctionedUntil?: number;
  /** Designs the player retired from the workshop (not re-added automatically). */
  retiredDesigns?: string[];
  /** What the faction made of each breakthrough: tech id -> option 0 or 1. */
  breakthroughs?: Record<string, 0 | 1>;
  /** Breakthroughs waiting for a human's pick. */
  pendingBreakthroughs?: string[];
  /** Paths with all four breakthroughs. */
  masteries?: string[];
  /** Power id -> the turn it can be used again. */
  recharge?: Record<string, number>;
  /** Short-lived effects from powers. */
  boosts?: { name: string; effects: Effect[]; until: number }[];
  /** Techs made cheaper by something the faction did. */
  sparks?: string[];
  /** What would finish the next sparks, for the AI and automated units. */
  wants?: { turn: number; ids: string[] };
  /** An incident waiting for an answer, and the settlement it happens in. */
  incident?: { id: string; at: number; rival?: string };
  /** Stories that come back: an incident due on a later turn. */
  sequels?: { id: string; turn: number; at: number; rival?: string }[];
  /** An attack being put together or under way (AI factions). */
  campaign?: Campaign;
  /** Turn from which the next campaign can start. */
  nextCampaign?: number;
  /** How hungry this faction's leader is this game, on top of its usual habits. */
  ambition?: number;
  /** Incidents this faction has had. */
  incidents?: string[];
  /** Turn of the next incident. */
  nextIncident?: number;
  /** How often each kind of thing has happened to or been done by the faction. */
  deeds?: Record<string, number>;
  /** Goes up whenever breakthroughs or boosts change, so cached values refresh. */
  fxVersion?: number;
  /** Credits gained last turn, before upkeep (for tribute). */
  lastIncome?: number;
}

/** An attack on one settlement: units gather at one of ours, then go together. */
export interface Campaign {
  enemy: string;
  /** Settlement being attacked, and the one the force sets out from. */
  target: number;
  from: number;
  stage: "gather" | "go";
  since: number;
  /** Units that set out. */
  force: number[];
  /** How many set out. */
  sent?: number;
  bySea: boolean;
}

export interface MemoryEntry {
  turn: number;
  /** Faction the memory is about. */
  about: string;
  text: string;
  /** Mood change while the memory is fresh. */
  delta: number;
  /** Turn the memory fades. */
  until: number;
}

export type RelState = "contact" | "truce" | "treaty" | "pact" | "war" | "submission";

export interface Relation {
  a: string;
  b: string;
  state: RelState;
  since: number;
  truceUntil?: number;
  /** For submission: the senior partner. */
  senior?: string;
  /** Notice given to end a treaty or pact: it ends on this turn without treachery. */
  endsOn?: number;
  noticeBy?: string;
  /** Last turn either side proposed something (AIs wait before asking again). */
  askedOn?: number;
}

/** Something a faction offers or demands of a human player, answered on their turn. */
export interface Offer {
  id: number;
  from: string;
  to: string;
  deal: Deal;
  turn: number;
  text: string;
}

export type Deal =
  | { kind: "truce" }
  | { kind: "treaty" }
  | { kind: "pact" }
  | { kind: "trade"; give: Terms; get: Terms }
  | { kind: "demand"; get: Terms }
  | { kind: "jointWar"; target: string; get?: Terms }
  | { kind: "submit" }
  | { kind: "acceptSubmission" };

/** What changes hands in a deal. Credits are a lump sum. */
export interface Terms {
  tech?: string;
  credits?: number;
}

export interface Session {
  proposal: string;
  caller: string;
  calledTurn: number;
  candidates?: string[];
  /** faction id -> "yes" | "no" | "abstain" | candidate id */
  votes: Record<string, string>;
}

export interface SessionResult {
  turn: number;
  proposal: string;
  caller: string;
  passed: boolean;
  winner?: string;
  tally: Record<string, number>;
  total: number;
  text: string;
}

export interface Assembly {
  founded: number | null;
  lastSession: number;
  chair: string | null;
  /** 1 free trade, -1 repealed, 0 normal. */
  trade: number;
  banLifted: boolean;
  pending: Session | null;
  history: SessionResult[];
}

export interface MarketBid {
  faction: string;
  settlement: number;
  started: number;
  completes: number;
  price: number;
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
  /** Breakthrough tech id -> the first faction in the world to learn it. */
  pioneers?: Record<string, string>;
  nextId: number;
  difficulty: string;
  log: LogEntry[];
  over: { winner: string | null; kind: string; allies?: string[] } | null;
  relations: Relation[];
  offers: Offer[];
  assembly: Assembly;
  market: MarketBid | null;
  /** The settlement whose Keystone has been announced to the world. */
  keystoneAt?: number;
  /** The Keystone is built and waking up. Whoever holds the settlement when it opens wins. */
  waking?: { settlement: number; holder: string; started: number; opens: number };
  /** Someone holds enough first Seats to win. The world has until `opens` to take one back. */
  reign?: { holder: string; started: number; opens: number };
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

/** Someone is about to win: a Compute Corner bid, or a Keystone going up. Everyone who won't share the win has a reason to stop it. */
export function finalBid(ctx: Ctx): { faction: string; settlement: number; what: string } | null {
  const w = ctx.state.waking;
  if (w) return { faction: w.holder, settlement: w.settlement, what: "Keystone" };
  const r = ctx.state.reign;
  if (r) {
    // The world goes for the seat that is easiest to take back.
    const taken = firstSeats(ctx).filter((s) => s.owner === r.holder && s.firstSeatOf !== r.holder).sort((a, b) => a.size - b.size || a.id - b.id)[0];
    if (taken) return { faction: r.holder, settlement: taken.id, what: "Dominion" };
  }
  const m = ctx.state.market;
  if (m) return { faction: m.faction, settlement: m.settlement, what: "Compute Corner" };
  const s = ctx.state.settlements.find((x) => x.build.kind === "landmark" && x.build.id === "lm_keystone");
  return s ? { faction: s.owner, settlement: s.id, what: "Keystone" } : null;
}

/** How this game's difficulty changes the rivals of a human player. Games without a human play on even terms. */
export const rivalEdge = (ctx: Ctx): Difficulty | undefined => ctx.state.factions.some((f) => f.human) ? ctx.data.difficulties.find((d) => d.id === ctx.state.difficulty) : undefined;

/** The first Seats still standing, one per founding faction at most. */
export const firstSeats = (ctx: Ctx): Settlement[] => ctx.state.settlements.filter((s) => s.firstSeatOf);
/** How many first Seats win by Dominion: well over half of those that still stand. */
export const seatsToRule = (ctx: Ctx): number => Math.max(3, Math.floor(firstSeats(ctx).length * ctx.data.rules.victory.dominionShare) + 1);

/** Counts something a faction did. Everything logged under its name counts by kind. */
export function deed(ctx: Ctx, faction: string, kind: string) {
  const f = ctx.state.factions.find((x) => x.id === faction);
  if (f) (f.deeds ??= {})[kind] = (f.deeds[kind] ?? 0) + 1;
}

export function log(ctx: Ctx, kind: string, text: string, faction?: string) {
  ctx.state.log.push({ turn: ctx.state.turn, faction, kind, text });
  if (faction) deed(ctx, faction, kind);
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
