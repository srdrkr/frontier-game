import type { Effect } from "../spec/schema";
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
  dataNodesCalm: "Data nodes also calm one Restless citizen",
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
};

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
    case "combatPercent": return `${sign(e.percent)}% combat (${e.when})`;
    case "ruleHook": {
      if (e.hook === "tileYield" || e.hook === "tileYieldFixed")
        return Object.entries(e.params ?? {}).filter(([, v]) => v).map(([k, v]) => `${e.hook === "tileYieldFixed" ? "" : "+"}${v} ${cap(k)}`).join(", ") + (e.hook === "tileYieldFixed" ? " (fixed)" : "");
      if (e.hook === "needs") return "";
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
  const imp = find(data.improvements); if (imp) return { name: imp.name, kind: "Terraform", text: describeEffects(data, imp.effects) };
  const fr = find(data.frames); if (fr) return { name: fr.name, kind: "Frame", text: `${fr.domain}, ${fr.moves} move${fr.moves === 1 ? "" : "s"}` };
  const pay = find(data.payloads); if (pay) return { name: pay.name, kind: "Payload", text: pay.attack !== null && pay.attack !== undefined ? `attack ${pay.attack}` : pay.kind };
  const sh = find(data.shielding); if (sh) return { name: sh.name, kind: "Shielding", text: `defense ${sh.defense}` };
  const co = find(data.cores); if (co) return { name: co.name, kind: "Core", text: `level ${co.level}` };
  const mo = find(data.modules); if (mo) return { name: mo.name, kind: "Module", text: describeEffects(data, mo.effects) };
  const ch = find(data.charter); if (ch) return { name: ch.name, kind: "Charter", text: Object.entries(ch.ratings).map(([k, v]) => `${cap(k)} ${sign(v ?? 0)}`).join(", ") };
  const nice = id.replace(/^rule_/, "").replace(/_/g, " ");
  return { name: cap(nice), kind: "Rule", text: "" };
}

export function terrainName(t: Tile): string {
  if (t.elevation < 0) return t.elevation <= -2 ? "Deep sea" : "Shelf sea";
  const rain = ["Arid", "Moderate", "Wet"][t.rainfall];
  const rock = ["flat", "rolling", "rugged"][t.rockiness];
  return `${rain} ${rock}, elevation ${t.elevation}`;
}

export const year = (ctx: Ctx) => ctx.data.rules.game.startYear + ctx.state.turn - 1;
