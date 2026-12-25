import type { BreakthroughOption } from "../spec/schema";

/** Small line signs for the six research paths and for every power. */
const PATHS: Record<string, string> = {
  listeners: "M12 2l3.4 6v11L12 22l-3.4-3V8zM8.6 8h6.8M4 9c-1.6 3-1.6 6 0 9M20 9c1.6 3 1.6 6 0 9",
  makers: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M10.4 2h3.2l.6 2.7 2 .9 2.4-1.4 2.2 2.2-1.4 2.4.9 2 2.7.6v3.2l-2.7.6-.9 2 1.4 2.4-2.2 2.2-2.4-1.4-2 .9-.6 2.7h-3.2l-.6-2.7-2-.9-2.4 1.4-2.2-2.2 1.4-2.4-.9-2L1 14.6v-3.2l2.7-.6.9-2-1.4-2.4 2.2-2.2 2.4 1.4 2-.9z",
  thinkers: "M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M12 2.5c2.4 0 4.2 4.2 4.2 9.5s-1.8 9.5-4.2 9.5-4.2-4.2-4.2-9.5 1.8-9.5 4.2-9.5M3.8 7.2c1.2-2 5.7-1.5 10.3 1.2s7.2 6.4 6 8.4-5.7 1.5-10.3-1.2-7.2-6.4-6-8.4",
  wayfinders: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M17.5 8.3c3-.8 5-.7 5.3.3.5 1.8-4 4.9-10 6.9s-11.3 2.2-11.8.4c-.3-1 1-2.5 3.3-4.1",
  wardens: "M12 2l8 3v6.5c0 5-3.4 8.7-8 10.5-4.6-1.8-8-5.5-8-10.5V5zM12 7v9M8.5 10.5h7",
  growers: "M12 22V11M12 14c-5 0-8-3-8-8 5 0 8 3 8 8M12 11c0-5 3-8 8-8 0 5-3 8-8 8M6 22h12",
};
const POWERS: Record<string, string> = {
  swarmSong: "M9 18a3 3 0 1 1-3-3h3V4l11-2v13M20 15a3 3 0 1 1-3-3h3",
  borrowedArmy: "M12 5a4 4 0 0 1 4 4v5a4 4 0 0 1-8 0V9a4 4 0 0 1 4-4M8 10L3 7M8 13H2M8 15l-4 4M16 10l5-3M16 13h6M16 15l4 4M10 5L8 2M14 5l2-3",
  wakePlanet: "M2 20h20M5 20l3-9 3 9M11 20l3.5-15 4 15M8 11l1-3M4 5l2 2M20 3l-1.5 2",
  overclock: "M13 2L5 13.5h6L10 22l9-12.5h-6.5z",
  printAll: "M3 21h18M6 21v-7h12v7M12 3v7M9 7l3 3 3-3M9 17.5h6",
  allNighter: "M20 14.5A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10.5M16 3l.8 2.2L19 6l-2.2.8L16 9l-.8-2.2L13 6l2.2-.8z",
  oracle: "M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 1.5v1.5M5 3.5l1 1.5M19 3.5l-1 1.5",
  borrowNotes: "M8 7h12v14H8zM4 17V3h12M11 11.5h6M11 15h6",
  supplyDrop: "M3 10a9 7.5 0 0 1 18 0zM3 10l6.5 6M21 10l-6.5 6M9 10l1.5 6M15 10l-1.5 6M9 16h6v5H9z",
  legion: "M6 21V8l3-3 3 3v13M12 11l3-3 3 3v10M9 5V2M15 8V5M4 21h16M3 13v8M21 14v7",
  militia: "M12 3l7 3v5.5c0 4.5-3 7.7-7 9.5-4-1.8-7-5-7-9.5V6zM9 12l2.2 2.2L15.5 10",
  skyfall: "M7 2v9M7 14v0M12 2v13M12 18v0M17 2v7M17 12v0M3 21h18M9 21l3-3 3 3",
  raiseDome: "M2 19a10 11 0 0 1 20 0zM12 8v11M6.5 19c0-6 2.5-10 5.5-11M17.5 19c0-6-2.5-10-5.5-11",
  blitz: "M3 6l6 6-6 6M9.5 6l6 6-6 6M16 6l6 6-6 6",
  harvest: "M12 22V7M12 9C9 9 7 7 7 4c3 0 5 2 5 5M12 9c3 0 5-2 5-5-3 0-5 2-5 5M12 15c-3 0-5-2-5-5 3 0 5 2 5 5M12 15c3 0 5-2 5-5-3 0-5 2-5 5",
};

function Sign({ d, size }: { d: string; size: number }) {
  return <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}
export const PathSign = ({ id, size = 18 }: { id: string; size?: number }) => <Sign d={PATHS[id] ?? ""} size={size} />;
export const PowerSign = ({ id, size = 22 }: { id: string; size?: number }) => <Sign d={POWERS[id] ?? "M12 3l9 9-9 9-9-9z"} size={size} />;

/** A sign for what an option mostly does, so the two on offer look different. */
export function OptionSign({ of, size = 34 }: { of: BreakthroughOption; size?: number }) {
  if (of.power) return <PowerSign id={of.power.id} size={size} />;
  const e = of.effects[0], y = e && ("yield" in e ? e.yield : "target" in e ? e.target : ""), hook = e?.kind === "ruleHook" ? e.hook : "";
  const id = !e ? "" : y === "nutrients" || e.kind === "growthPercent" || e.kind === "populationBoom" ? "harvest" : y === "materials" || y === "power" ? "overclock" : y === "labs" || hook === "labsPerSettlement" || hook === "seeAll" || hook === "revealMap" ? "oracle" : y === "credits" ? "allNighter"
    : e.kind === "freeTechs" ? "borrowNotes" : e.kind === "buildCostPercent" ? "printAll" : e.kind === "movementBonus" ? "blitz" : e.kind === "combatPercent" ? (e.when === "attacking" ? "skyfall" : "militia") : e.kind === "signalCombatPercent" ? "swarmSong"
    : e.kind === "terraformSpeedPercent" ? "wakePlanet" : e.kind === "restlessDelta" || e.kind === "inspiredDelta" ? "allNighter" : e.kind === "stressTolerance" || hook === "remnantPeace" ? "borrowedArmy" : hook === "orbitalGift" ? "supplyDrop" : "raiseDome";
  return <PowerSign id={id} size={size} />;
}
