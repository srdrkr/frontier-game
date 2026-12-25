import type { BreakthroughOption, Effect } from "../spec/schema";
import type { GameData } from "../src/data";
import type { BuildItem, Ctx, Tile } from "../src/engine/state";

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const hookText: Record<string, string> = {
  seat: "Seat of government: no distance waste here",
  relayHub: "Acts as a second seat for distance waste",
  pantry: "Keeps half the Nutrients when the settlement grows",
  flatLabs: "+2 Labs",
  noPrototypeCost: "No prototype surcharge on units built here",
  sizeCapTier: "Raises the size cap",
  noRestless: "No Restless citizens here",
  seawall: "Protects against rising seas",
  orbitalYield: "Adds a yield to every settlement, up to its size",
  dataNodesCalm: "Data Nodes also calm one Restless citizen",
  newSettlementSize: "New settlements start larger",
  ratingDelta: "Changes a rating",
  halveUpkeep: "Halves facility upkeep",
  extraOrderUnit: "One more unit can keep order here",
  noUnrest: "No unrest here",
  convergenceVictory: "Completing it wins the game (Convergence)",
  marketVictory: "Enables the Market victory",
  contactAll: "Contact with every faction",
  seeAllStats: "See every faction's settlements",
  road: "Faster movement",
  rail: "Free movement along rails",
  mine: "+Materials (more on rugged ground)",
  collector: "+Power",
  grove: "Plants a grove: balanced yields, low stress",
  condenser: "More rainfall around it",
  reflector: "+Power to nearby collectors",
  river: "Creates a river",
  elevation: "Raises or lowers the land",
  rockiness: "Makes the ground less rugged",
  clearLattice: "Clears Remnant lattice",
  plantLattice: "Plants Remnant lattice",
  bunker: "Defense bonus",
  airstrip: "Air units can land and refuel",
  sensor: "Sees further, defense bonus nearby",
  keystoneArray: "Part of the Keystone",
  gate: "Units jump between your Gates in one step",
  labsPerSettlement: "Labs in every settlement",
  remnantPeace: "The Remnant never attacks you, and nothing blooms near your settlements",
  techCostPercent: "Cheaper techs",
  revealMap: "Reveals the whole map",
  seeAll: "You see every unit in the world",
  orbitalGift: "Free orbitals",
  airDrop: "Jumps between any two of your settlements in one step",
  blink: "Every tile costs like a road",
  fieldMedic: "Heals 40% a turn in the field",
  repairStack: "Units on the same tile heal 25% more each turn",
  nonLethal: "One in four beaten units joins you",
  artillery: "Wears down every defender by 25% before the fight",
  vsMobileDefense: "+50% defense against Crawlers and Hovers",
  sightRange: "Sees 2 tiles further",
  noUpkeep: "Costs no upkeep",
  backbone: "+3 Labs from every Data Node",
  fabricator: "Your units fully repair every turn, wherever they are",
  keystonePrelude: "Starts the Convergence. The Remnant becomes three times as active",
  stopStrikes: "+10% defense in every settlement, up to five platforms",
  landmarkLocal: "Only in the settlement that builds it",
  intrusionTeamLevels: "Intrusion teams from here are 2 levels stronger",
  localIntrusionCost: "Rival intrusion here costs double",
  immuneToIntrusion: "Immune to intrusion",
  intrusionSuccess: "Intrusion succeeds twice as often",
  orbitalHalfCost: "Orbitals cost half",
};

const WHEN: Record<string, string> = { defendingSettlement: "in your settlements", vsLand: "against land attacks", vsSea: "against sea attacks", vsAir: "against air attacks" };

export function describeEffect(data: GameData, e: Effect): string {
  switch (e.kind) {
    case "yieldPerSettlement": return `${sign(e.amount)} ${cap(e.yield)} per settlement`;
    case "yieldPerTile": return `${sign(e.amount)} ${cap(e.yield)} per ${e.where && e.where !== "all" ? e.where + " " : ""}tile`;
    case "yieldPercent": return `${sign(e.percent)}% ${cap(e.target)}${e.scope === "faction" ? " everywhere" : ""}`;
    case "buildCostPercent": return `${sign(e.percent)}% build cost${e.category ? ` (${e.category})` : ""}`;
    case "growthPercent": return `${sign(e.percent)}% growth`;
    case "populationBoom": return "Population boom: grows every turn with surplus";
    case "sizeCapDelta": return `${sign(e.amount)} size cap`;
    case "restlessDelta": return e.amount < 0 ? `Calms ${-e.amount} Restless${e.scope === "faction" ? " everywhere" : ""}` : `${e.amount} more Restless`;
    case "inspiredDelta": return `${sign(e.amount)} Inspired${e.scope === "faction" ? " in every settlement" : ""}`;
    case "freeUnitsPerSettlement": return `${e.amount} unit${e.amount === 1 ? "" : "s"} free of upkeep per settlement${e.orUpToSize ? " (or up to size)" : ""}`;
    case "unitUpkeep": return `Unit upkeep ${e.amount}`;
    case "noStartingMaterials": return "New settlements start with no Materials";
    case "experienceDelta": return `${sign(e.levels)} experience${e.domain && e.domain !== "all" ? ` (${e.domain})` : ""}${e.defenseOnly ? " on defense" : ""}`;
    case "halvePositiveMoraleModifiers": return "Morale bonuses halved";
    case "orderUnits": return `${e.count} unit${e.count === 1 ? "" : "s"} can keep order${e.doubled ? " (each counts twice)" : ""}`;
    case "abroadRestless": return `${e.perUnit} Restless per unit abroad beyond ${e.freeUnits}`;
    case "stressMultiplier": return `Remnant stress x${e.factor}`;
    case "stressTolerance": return `${sign(e.amount)} Remnant tolerance`;
    case "coOptChance": return `${e.percent}% chance to co-opt Remnant swarms`;
    case "signalCombatPercent": return `${sign(e.percent)}% signal combat (${e.side})`;
    case "intrusionCostPercent": return `${sign(e.percent)}% cost for rival intrusion`;
    case "intrusionLevels": return `${sign(e.levels)} intrusion defense`;
    case "immuneToBuyout": return "Settlements can't be bought out";
    case "tradeSteps": return `${sign(e.amount)} trade`;
    case "sliderCap": return `Power split cap ${e.percent}%`;
    case "paralysis": return "Paralysis: all Power outside the seat is wasted";
    case "grantFacilityEverywhere": return `${data.facilities.find((f) => f.id === e.facility)?.name ?? e.facility} in every settlement`;
    case "freeTechs": return `${e.count} free tech${e.count === 1 ? "" : "s"}`;
    case "techFromContacts": return `Free techs known by ${e.minKnownBy}+ contacts`;
    case "terraformSpeedPercent": return `${sign(e.percent)}% terraform speed`;
    case "movementBonus": return `${sign(e.amount)} moves (${e.domain})`;
    case "latticeMoveCost": return "Moves through lattice freely";
    case "combatPercent": return e.when === "attacking" ? `${sign(e.percent)}% attack` : `${sign(e.percent)}% defense${WHEN[e.when] ? " " + WHEN[e.when] : ""}`;
    case "ruleHook": {
      if (e.hook === "tileYield" || e.hook === "tileYieldFixed")
        return Object.entries(e.params ?? {}).filter(([, v]) => v).map(([k, v]) => `${e.hook === "tileYieldFixed" ? "" : "+"}${v} ${cap(k)}`).join(", ") + (e.hook === "tileYieldFixed" ? " (fixed)" : "");
      if (e.hook === "needs") return "";
      if (e.hook === "ratingDelta") return `${sign(Number(e.params?.amount ?? 0))} ${cap(String(e.params?.rating ?? "rating"))}`;
      if (e.hook === "orbitalYield") return `+1 ${cap(String(e.params?.yield ?? "yield"))} in every settlement, up to its size`;
      if (e.hook === "labsPerSettlement") return `${sign(Number(e.params?.amount ?? 0))} Labs in every settlement`;
      if (e.hook === "techCostPercent") return `Every tech costs ${Math.abs(Number(e.params?.percent ?? 0))}% less`;
      if (e.hook === "orbitalGift") return `${e.params?.count} Sky Farms, Solar Mirrors and Asteroid Rigs in orbit today`;
      return hookText[e.hook] ?? cap(e.hook.replace(/([A-Z])/g, " $1").toLowerCase());
    }
  }
}

export const describeEffects = (data: GameData, effects: Effect[] | undefined) =>
  (effects ?? []).map((e) => describeEffect(data, e)).filter(Boolean).join(". ");

export function itemName(ctx: Ctx, item: BuildItem): string {
  const d = ctx.data;
  switch (item.kind) {
    case "unit": return item.design.name;
    case "facility": return d.facilities.find((x) => x.id === item.id)?.name ?? item.id;
    case "orbital": return d.orbitals.find((x) => x.id === item.id)?.name ?? item.id;
    case "landmark": return d.landmarks.find((x) => x.id === item.id)?.name ?? item.id;
    case "stockpile": return "Stockpile";
  }
}

/** Human name and description for any id that a tech can unlock. */
export function unlockInfo(data: GameData, id: string): { name: string; kind: string; text: string } {
  const find = <T extends { id: string; name: string }>(list: T[]) => list.find((x) => x.id === id);
  const fac = find(data.facilities); if (fac) return { name: fac.name, kind: "Facility", text: describeEffects(data, fac.effects) };
  const lm = find(data.landmarks); if (lm) return { name: lm.name, kind: "Landmark", text: describeEffects(data, lm.effects) };
  const orb = find(data.orbitals); if (orb) return { name: orb.name, kind: "Orbital", text: describeEffects(data, orb.effects) };
  const imp = find(data.improvements); if (imp) return { name: imp.name, kind: "Terraform", text: IMPROVEMENT_TEXT[imp.id] ?? describeEffects(data, imp.effects) };
  const fr = find(data.frames); if (fr) return { name: fr.name, kind: "Frame", text: `${fr.domain}, ${fr.moves} move${fr.moves === 1 ? "" : "s"}` };
  const pay = find(data.payloads); if (pay) return { name: pay.name, kind: "Payload", text: pay.attack !== null && pay.attack !== undefined ? `attack ${pay.attack}` : pay.kind };
  const sh = find(data.shielding); if (sh) return { name: sh.name, kind: "Shielding", text: `defense ${sh.defense}` };
  const co = find(data.cores); if (co) return { name: co.name, kind: "Core", text: `level ${co.level}` };
  const mo = find(data.modules); if (mo) return { name: mo.name, kind: "Module", text: describeEffects(data, mo.effects) };
  const ch = find(data.charter); if (ch) return { name: ch.name, kind: "Charter", text: Object.entries(ch.ratings).map(([k, v]) => `${cap(k)} ${sign(v ?? 0)}`).join(", ") };
  const sp = data.specialists.find((x) => x.id === id);
  if (sp) return { name: sp.name, kind: "Specialist", text: [sp.credits && `+${sp.credits} Credits`, sp.labs && `+${sp.labs} Labs`, sp.morale && `+${sp.morale} Morale`].filter(Boolean).join(", ") };
  const RULES: Record<string, [string, string]> = {
    rule_yield_cap_nutrients: ["Nutrient ceiling lifted", "Tiles can produce more than 2 Nutrients"],
    rule_yield_cap_materials: ["Materials ceiling lifted", "Tiles can produce more than 2 Materials"],
    rule_yield_cap_power: ["Power ceiling lifted", "Tiles can produce more than 2 Power"],
    rule_sea_settlement: ["Sea settlements", "Settlers can found settlements on the sea"],
    rule_second_module: ["Second module", "Unit designs can carry two modules"],
    rule_assembly: ["The Assembly", "Every faction you know sits in the Assembly. Votes follow population"],
  };
  if (RULES[id]) return { name: RULES[id]![0], kind: "Rule", text: RULES[id]![1] };
  if (id.startsWith("prop_")) return { name: cap(id.slice(5).replace(/_/g, " ")), kind: "Assembly vote", text: "A proposal you can put to the Assembly" };
  return { name: cap(id.replace(/^rule_/, "").replace(/_/g, " ")), kind: "Rule", text: "" };
}

export function terrainName(t: Tile): string {
  if (t.elevation < 0) return t.elevation <= -2 ? "Deep sea" : "Shelf sea";
  const rain = ["Arid", "Moderate", "Wet"][t.rainfall];
  const rock = ["flat", "rolling", "rugged"][t.rockiness];
  return `${rain} ${rock}, elevation ${t.elevation}`;
}

export const year = (ctx: Ctx) => ctx.data.rules.game.startYear + ctx.state.turn - 1;

/** Plain-language outcome of each terraform, shown next to the yield change. */
export const IMPROVEMENT_TEXT: Record<string, string> = {
  imp_road: "Units move three tiles per move along roads. Link your settlements with them.",
  imp_rail: "Units move along rails for free.",
  imp_farm: "+1 Nutrients. More Nutrients means faster growth.",
  imp_enricher: "+1 more Nutrients on a farmed tile.",
  imp_mine: "More Materials, best on rugged ground. Materials build things.",
  imp_collector: "More Power, best on high ground. Power becomes Credits, Labs and Morale.",
  imp_tide_array: "+3 Power from the sea.",
  imp_kelp_bed: "+2 Nutrients from the sea.",
  imp_sea_platform: "+1 Materials from the sea.",
  imp_grove: "Plants a grove: modest balanced yields and no Remnant stress.",
  imp_condenser: "Raises rainfall on the eight tiles around it, so they grow more Nutrients.",
  imp_reflector: "Adds Power to collectors next to it.",
  imp_deep_tap: "Drills deep: a fixed 6 Materials and 6 Power, no Nutrients.",
  imp_spring: "Creates a river here: more Power and faster growth nearby.",
  imp_raise_land: "Raises the land one step. Higher land gives more Power, less rain.",
  imp_lower_land: "Lowers the land one step.",
  imp_level: "Makes the ground one step less rugged: easier to farm and to cross.",
  imp_clear_lattice: "Removes Remnant lattice so the tile can be farmed or mined.",
  imp_plant_lattice: "Grows Remnant lattice: slows enemies, and yields Power once your Accord is high.",
  imp_bunker: "Defense bonus for units here.",
  imp_airstrip: "Air units can land and refuel here.",
  imp_sensor: "Reveals the area around it and helps defense nearby.",
};

export const yieldsText = (y: { nutrients: number; materials: number; power: number }) => `${y.nutrients}n ${y.materials}m ${y.power}p`;

/** What a breakthrough option gives, in one line. Abilities say how often they can be used. */
export const describeOption = (data: GameData, o: BreakthroughOption): string =>
  [describeEffects(data, o.effects), o.power?.text ?? ""].filter(Boolean).join(" ");
