import type {
  Tech, CharterChoice, Frame, Payload, Shielding, Core, Module, Facility, Orbital, Landmark,
  Breakthrough, BreakthroughData, Incident, ResearchPath, Spark, Improvement, Specialist, Difficulty, Faction, RatingTable,
} from "../../spec/schema";
import techsJson from "./techs.json";
import breakthroughsJson from "./breakthroughs.json";
import sparksJson from "./sparks.json";
import incidentsJson from "./incidents.json";
import charterJson from "./charter.json";
import unitsJson from "./units.json";
import facilitiesJson from "./facilities.json";
import orbitalsJson from "./orbitals.json";
import landmarksJson from "./landmarks.json";
import improvementsJson from "./improvements.json";
import specialistsJson from "./specialists.json";
import difficultiesJson from "./difficulties.json";
import factionsJson from "./factions.json";
import ratingsJson from "./ratings.json";
import rulesJson from "./rules.json";

export type Rules = typeof rulesJson;

export interface GameData {
  techs: Tech[];
  breakthroughs: BreakthroughData;
  /** tech id -> the breakthrough it brings, and the path it belongs to */
  breakthroughOf: Map<string, { step: Breakthrough; path: ResearchPath; index: number }>;
  /** tech id -> the deed that makes it cheaper */
  sparks: Record<string, Spark>;
  incidents: Incident[];
  charter: CharterChoice[];
  frames: Frame[];
  payloads: Payload[];
  shielding: Shielding[];
  cores: Core[];
  modules: Module[];
  facilities: Facility[];
  orbitals: Orbital[];
  landmarks: Landmark[];
  improvements: Improvement[];
  specialists: Specialist[];
  difficulties: Difficulty[];
  factions: Faction[];
  expansionFactions: Faction[];
  ratings: RatingTable[];
  rules: Rules;
  /** item id -> tech id that unlocks it (absent = available from the start) */
  requires: Map<string, string>;
  /** rule unlocks such as rule_assembly -> tech id */
  techById: Map<string, Tech>;
}

/** Deep-copies the JSON so a game (or the simulator) can mutate tuning safely. */
export function loadData(): GameData {
  const clone = <T>(x: unknown): T => structuredClone(x) as T;
  const techs = clone<Tech[]>(techsJson);
  const units = clone<{ frames: Frame[]; payloads: Payload[]; shielding: Shielding[]; cores: Core[]; modules: Module[] }>(unitsJson);
  const factions = clone<{ core: Faction[]; expansion: Faction[] }>(factionsJson);
  const breakthroughs = clone<BreakthroughData>(breakthroughsJson);
  const data: GameData = {
    techs,
    breakthroughs,
    breakthroughOf: new Map(breakthroughs.paths.flatMap((path) => path.steps.map((step, index) => [step.tech, { step, path, index }] as const))),
    sparks: clone(sparksJson),
    incidents: clone(incidentsJson),
    charter: clone(charterJson),
    frames: units.frames,
    payloads: units.payloads,
    shielding: units.shielding,
    cores: units.cores,
    modules: units.modules,
    facilities: clone(facilitiesJson),
    orbitals: clone(orbitalsJson),
    landmarks: clone(landmarksJson),
    improvements: clone(improvementsJson),
    specialists: clone(specialistsJson),
    difficulties: clone(difficultiesJson),
    factions: factions.core,
    expansionFactions: factions.expansion,
    ratings: clone(ratingsJson),
    rules: clone(rulesJson),
    requires: new Map(),
    techById: new Map(techs.map((t) => [t.id, t])),
  };
  for (const t of techs) for (const u of t.unlocks) data.requires.set(u, t.id);
  const items: { id: string; requires?: string | null }[] = [
    ...data.charter, ...data.frames, ...data.payloads, ...data.shielding, ...data.cores, ...data.modules,
    ...data.facilities, ...data.orbitals, ...data.landmarks, ...data.improvements, ...data.specialists,
  ];
  for (const it of items) it.requires = data.requires.get(it.id) ?? null;
  return data;
}
