// Frontier Intelligence: game data schema, v0.1
// Every tunable number in mechanics.md lives in data files typed by this schema.
// The rules engine imports these types; it never hard-codes a number marked "start".

export type Id = string;

// ---------- Ratings ----------

export const RATINGS = [
  "revenue", "coordination", "logistics", "resolve", "order",
  "growth", "accord", "security", "industry", "research",
] as const;
export type Rating = typeof RATINGS[number];
export type RatingVector = Partial<Record<Rating, number>>;

/** Stepped effect table for one rating. Values outside [min, max] clamp to the ends. */
export interface RatingTable {
  rating: Rating;
  min: number;
  max: number;
  /** One row per level from min to max, in order. */
  rows: RatingRow[];
}
export interface RatingRow {
  level: number;
  label: string;          // short UI text, our own wording
  effects: Effect[];
}

// ---------- Effects (shared by ratings, facilities, Landmarks, specials) ----------

export type Effect =
  | { kind: "yieldPerSettlement"; yield: Yield; amount: number }
  | { kind: "yieldPerTile"; yield: Yield; amount: number; where?: "producing" | "all" | "sea" | "lattice" | "grove" }
  | { kind: "yieldPercent"; target: PowerShare | "materials" | "nutrients"; percent: number; scope: Scope }
  | { kind: "buildCostPercent"; percent: number; category?: BuildCategory }
  | { kind: "growthPercent"; percent: number }
  | { kind: "populationBoom" }
  | { kind: "sizeCapDelta"; amount: number }
  | { kind: "restlessDelta"; amount: number; scope: Scope }          // negative removes Restless
  | { kind: "inspiredDelta"; amount: number; scope: Scope }
  | { kind: "freeUnitsPerSettlement"; amount: number; orUpToSize?: boolean }
  | { kind: "unitUpkeep"; amount: number }
  | { kind: "noStartingMaterials" }
  | { kind: "experienceDelta"; levels: number; domain?: Domain | "all"; defenseOnly?: boolean }
  | { kind: "halvePositiveMoraleModifiers" }
  | { kind: "orderUnits"; count: number; doubled?: boolean }
  | { kind: "abroadRestless"; perUnit: number; freeUnits: number }
  | { kind: "stressMultiplier"; factor: number }
  | { kind: "stressTolerance"; amount: number; scope: Scope }
  | { kind: "coOptChance"; percent: number }
  | { kind: "signalCombatPercent"; percent: number; side: "attack" | "defense" | "both" }
  | { kind: "intrusionCostPercent"; percent: number }               // applied to rivals acting on you
  | { kind: "intrusionLevels"; levels: number }
  | { kind: "immuneToBuyout" }
  | { kind: "tradeSteps"; amount: number }
  | { kind: "sliderCap"; percent: number }
  | { kind: "paralysis" }
  | { kind: "grantFacilityEverywhere"; facility: Id }
  | { kind: "freeTechs"; count: number }
  | { kind: "techFromContacts"; minKnownBy: number }
  | { kind: "terraformSpeedPercent"; percent: number }
  | { kind: "movementBonus"; domain: Domain; amount: number }
  | { kind: "latticeMoveCost"; cost: number }
  | { kind: "combatPercent"; percent: number; when: CombatCondition }
  | { kind: "ruleHook"; hook: Id; params?: Record<string, number | string | boolean> };

export type Yield = "nutrients" | "materials" | "power";
export type PowerShare = "credits" | "labs" | "morale";
export type Scope = "here" | "faction";
export type Domain = "land" | "sea" | "air";
export type BuildCategory = "unit" | "facility" | "landmark" | "orbital";
export type CombatCondition =
  | "defendingSettlement" | "vsLand" | "vsSea" | "vsAir" | "attacking"
  | "defending" | "vsRemnant" | "openGround" | "afterDrop" | "shipInPort";

// ---------- Charter grid ----------

export type CharterCategory = "governance" | "economy" | "values" | "horizon";

export interface CharterChoice {
  id: Id;
  category: CharterCategory;
  name: string;
  isDefault: boolean;
  requires?: Id | null;               // tech id
  ratings: RatingVector;             // e.g. { order: 2, logistics: 2, coordination: -2 }
  extra?: Effect[];                  // e.g. sliderCap
}

// ---------- Map ----------

export interface MapSize { id: Id; width: number; height: number; comfortSettlements: number; techCostK: number; }

export interface TerrainYieldTable {
  rainfall: Record<"arid" | "moderate" | "wet", number>;          // nutrients
  rockiness: Record<"flat" | "rolling" | "rugged", { nutrients: number; materials: number }>;
  collectorByElevation: number[];                                  // index = elevation 0..3
  sea: Record<"shelf" | "deep", { nutrients: number; materials: number; power: number }>;
  resourceBonus: number;
  riverPower: number;
  yieldCapBeforeTech: number;
}

export interface Improvement {
  id: Id;
  name: string;
  domain: "land" | "sea" | "both";
  turns: number;
  requires?: Id | null;
  effects: Effect[];
  excludes: Id[];          // improvements that cannot share the tile
  stressWeight: number;
}

// ---------- Research ----------

export interface Tech {
  id: Id;
  name: string;
  prereqs: Id[];           // 0..2
  flavor: { reach: number; insight: number; make: number; force: number }; // 0..4 each
  unlocks: Id[];           // authoritative: the loader fills every item's `requires` from this
  tier?: number;           // computed: 1 + highest prereq tier
  safety?: boolean;        // Anthropic Scaling Policy pairing
  text?: Record<Id, string>; // faction id -> discovery passage
}

/** An ability a faction can use now and then. The engine knows it by id. */
export interface PowerDef { id: Id; text: string; /** Turns before it can be used again. */ recharge: number; }
/** One of the two ways to use a breakthrough. */
export interface BreakthroughOption { name: string; effects: Effect[]; power?: PowerDef; ai: Partial<Record<AiGoal, number>>; }
/** A tech worth racing for: learning it lets the faction pick one of two lasting gains. */
export interface Breakthrough { tech: Id; name: string; line: string; options: [BreakthroughOption, BreakthroughOption]; }
/** Four breakthroughs in a row. Completing all four earns the mastery as well. */
export interface ResearchPath { id: Id; name: string; color: string; aim: string; steps: Breakthrough[]; mastery: BreakthroughOption; }
/** What an incident gives or costs. Credits and Materials grow with the faction; `labs` is a share of the current tech. */
export type IncidentGain =
  | { k: "credits" | "labs" | "materials" | "citizens" | "wild" | "mood" | "reveal"; n: number }
  | { k: "unit"; role: "scout" | "defender" | "attacker" | "swarm"; n: number }
  | { k: "boost"; name: string; turns: number; effects: Effect[] }
  | { k: "keep"; name: string; effects: Effect[] }
  | { k: "spark" | "ready" }
  /** The rest are about the rival the story names: how they feel, a tech of theirs, their labs, their map, and where the two of you stand. */
  | { k: "rivalMood" | "rivalLabs" | "rivalMap"; n: number }
  | { k: "learn" | "war" | "truce" | "treaty" };
/** `p` is the percent chance of the first outcome when there are two. */
export interface IncidentOutcome { then: string; get: IncidentGain[]; p?: number; /** The story comes back: another incident some turns later, with the same rival. */ next?: { id: Id; in: number } }
/** A small story with two ways out. {town} is filled in with one of the faction's settlements, {rival} and {leader} with another faction. `rival` says who fits; a `sequel` only follows from another story. */
export interface Incident { id: Id; title: string; text: string; show: "city" | "swarm" | "scout" | "troops" | "rival"; turn: number; rival?: "any" | "peace" | "war"; sequel?: boolean; need?: SparkNeed; options: { name: string; outcomes: IncidentOutcome[] }[] }

/** Something to do in the world that makes a tech cheaper. `of` names the deeds, facilities, improvements or frames that count. */
export interface SparkNeed {
  kind: "deed" | "fac" | "imp" | "frame" | "improvements" | "lattice" | "coast" | "settlements" | "size" | "population" | "contacts" | "treaties" | "pacts" | "wars" | "troops"
    | "credits" | "labs" | "materials" | "inspired" | "landmarks" | "orbitals" | "breakthroughs" | "masteries";
  n: number;
  of?: Id[];
}
export interface Spark { do: string; need: SparkNeed; line: string; }
export interface BreakthroughData { pioneer: { creditsPerTier: number; labsShare: number }; paths: ResearchPath[]; }

export interface ResearchRules {
  costLinear: number;      // 12
  costQuadratic: number;   // 0.8
  contactDiscountPerFaction: number; // 0.10
  contactDiscountMax: number;        // 0.40
  blindBonus: number;                // 0.10
}

// ---------- Units ----------

export interface Frame {
  id: Id; name: string; domain: Domain; moves: number; costFactor: number;
  capacity?: number; fuelTurns?: number; requires?: Id | null; traits: Id[];
}
export interface Payload {
  id: Id; name: string; attack: number | "signal" | null; cost: number;
  kind: "combat" | "settler" | "shapers" | "transport" | "convoy" | "intrusion" | "warhead";
  vsRemnantMultiplier?: number; atrocity?: boolean; requires?: Id | null;
}
export interface Shielding {
  id: Id; name: string; defense: number | "signal"; cost: number;
  vsRemnantMultiplier?: number; requires?: Id | null;
}
export interface Core { id: Id; name: string; level: number; health: number; costDivisor: number; requires?: Id | null; }
export interface Module {
  id: Id; name: string; cost: number | "ratio"; requires?: Id | null;
  allowed: { domains: Domain[]; combat: boolean; noncombat: boolean };
  effects: Effect[];
}
export interface UnitCostRules {
  moduleCostStep: number;     // 0.25
  prototypeMultiplier: number; // 1.5
  minRows: number;            // 2
  upgradeCreditsPerRow: number; // 2 x delta, min 4 per row
}
export interface ExperienceRules {
  levels: string[];           // Raw..Legendary
  strengthPerLevel: number;   // 0.125
  startLevel: number;         // index of Trained
  promoteOdds: number[];      // per current level
}

// ---------- Combat ----------

export interface CombatRules {
  modifiers: Record<string, number>;   // percent, keyed by mechanics.md table rows
  signalRatio: Record<Domain, [number, number]>;
  accordSignalPercentPerPoint: number;
  latticeRemnantDefense: number;
  artilleryCaps: { fortified: number; open: number; sea: number };
  retreatEnabled: boolean;
}

// ---------- Settlements, citizens, economy ----------

export interface SettlementRules {
  minSpacing: number;
  growthBoxPerSize: number;          // 10
  growthMinFraction: number;         // 0.3
  sizeCaps: { first: number; firstFacility: Id; second: number; secondFacility: Id };
  retool: { crossCategoryLoss: number; exemptMaterials: number };
  rushBuy: { linear: number; quadraticDivisor: number; landmarkMult: number; emptyBoxMult: number; unitMult: number };
  unitUpkeepMaterials: number;
  capture: { facilityLossChance: number; techSteal: number };
}
export interface CitizenRules {
  empireRestlessStep: number;        // N settlements per extra Restless
  moralePerStep: number;             // 2 Morale per step
  surge: { inspiredFraction: number; minSize: number; revenueBonus: number };
  specialistMinSize: number;
}
export interface Specialist { id: Id; name: string; credits: number; morale: number; labs: number; requires?: Id | null; replaces?: Id; }

export interface PowerRules {
  wasteFactor: number;               // 3 / 100
  wasteRatingOffset: number;         // 4
  wasteDistanceCap: number;          // 16
  sliderStep: number;                // 10
  defaultSliderCap: number;          // 80
  tradeDivisor: number;              // 8
  tradeMaxPerPair: number;           // 2
}

// ---------- Facilities, orbitals, Landmarks ----------

export interface Facility { id: Id; name: string; rows: number; upkeep: number; requires?: Id | null; obsoletedBy?: Id; effects: Effect[]; }
export interface Orbital  { id: Id; name: string; rows: number; requires?: Id | null; effects: Effect[]; }
export interface Landmark { id: Id; name: string; rows: number | "special"; requires?: Id | null; effects: Effect[]; aiWeights?: Partial<Record<AiGoal, number>>; }
export interface LandmarkRaceRules { refundSameTurn: number; refundLater: number; }

// ---------- Remnant ----------

export interface RemnantRules {
  baseTolerance: number;
  groveTolerancePer3: number;
  materialsStressWeight: number;
  bloomChancePerStress: number;      // per point of meter
  warnAt: number;
  spawnPerLatticeTiles: number;
  latticeSpreadChance: number;
  keystoneActivityMult: number;
  coOptChanceByAccord: number[];     // index = Accord 1..3
  bountyPerHealth: number;
  units: { id: Id; name: string; domain: Domain; moves: number; latticeMoves?: number; health: [number, number]; traits: Id[] }[];
}

// ---------- Diplomacy, Intrusion, Assembly ----------

export type AiGoal = "expand" | "discover" | "build" | "conquer";
export interface DiplomacyRules {
  moodSteps: string[]; standingSteps: string[]; strengthSteps: string[];
  truceTurns: number;
  treacheryStandingDrop: number;
  atrocity: { standingDrop: number; moodDrop: number; sanctionTurns: number };
}
export interface IntrusionAction { id: Id; name: string; baseCost: number | "perSize" | "value"; perSize?: number; effect: Effect[] | Id; }
export interface IntrusionRules { baseSuccess: number; perSecurityLevel: number; returnChance: number; exposeChance: number; actions: IntrusionAction[]; }
export interface Proposal { id: Id; name: string; requires?: Id | null; effect: Id; majorityOfAll?: boolean; }
export interface AssemblyRules { foundingTech: Id; minContacts: number; minTurnsBetween: number; chairVoteBonus: number; proposals: Proposal[]; }

// ---------- Factions ----------

export interface Leader { name: string; title: string; portrait: Id; longevity: string; role?: string; }
export interface Faction {
  id: Id;
  name: string;
  leaders: Leader[];                  // Anthropic has two
  color: string;
  sigil: Id;
  ratings: RatingVector;
  specials: { hook: Id; params?: Record<string, number | string | boolean> }[];
  favored: Id;                        // charter choice id
  hated: Id;
  aiWeights: Record<AiGoal, number>;
  /** What this lab already knows on landing. */
  startTech?: Id;
  startingKit?: { add?: Record<Id, number>; credits?: number };
  settlementNames: string[];
  voice: Id;                          // key into the text bank
}

// ---------- Difficulty, victory, game ----------

export interface Difficulty { id: Id; name: string; contentCitizens: number; aiMaterialsCost: number; aiLabs: number; /** how readily rivals go to war with a human */ aiWar: number; }
export interface VictoryRules {
  marketTurns: number;
  /** Turns from a finished Keystone to the win, and how far it slips when somebody else takes it. */
  keystoneTurns: number;
  keystoneSlip: number;
  /** Hold more than this share of the first Seats, for this many turns, to win by Dominion. */
  dominionShare: number;
  dominionTurns: number;
  marketPriceFormula: Id;
  sharedVictoryDefault: boolean;
  score: { perCitizen: number; perInspired: number; perTech: number; perLandmark: number; victoryBonus: number; /** points per settlement per positive Accord level */ perAccordSettlement?: number };
}
export interface GameRules {
  startYear: number;
  turnLimit: number;
  factionsPerGame: number;
  startingKit: Record<Id, number>;
  startingCredits: number;
  minSeatDistance: number;
}
