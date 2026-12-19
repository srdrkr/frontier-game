import { Ctx, Design, FactionState } from "./state";
import { available, designRows, makeDesign, parts } from "./units";

/** The unit workshop (spec section 9): build designs from parts you have unlocked. */

export interface WorkshopParts {
  frames: { id: string; name: string; domain: string; moves: number }[];
  payloads: { id: string; name: string; kind: string; attack: number | string | null }[];
  shielding: { id: string; name: string; defense: number | string }[];
  cores: { id: string; name: string; health: number }[];
  modules: { id: string; name: string; domains: string[]; combat: boolean; noncombat: boolean }[];
}

export function workshopParts(ctx: Ctx, f: FactionState): WorkshopParts {
  const D = ctx.data;
  return {
    frames: D.frames.filter((x) => available(ctx, f, x.id)).map((x) => ({ id: x.id, name: x.name, domain: x.domain, moves: x.moves })),
    payloads: D.payloads.filter((x) => available(ctx, f, x.id) && x.kind !== "warhead").map((x) => ({ id: x.id, name: x.name, kind: x.kind, attack: x.attack })),
    shielding: D.shielding.filter((x) => available(ctx, f, x.id)).map((x) => ({ id: x.id, name: x.name, defense: x.defense })),
    cores: D.cores.filter((x) => available(ctx, f, x.id)).map((x) => ({ id: x.id, name: x.name, health: x.health })),
    modules: D.modules.filter((x) => available(ctx, f, x.id)).map((x) => ({ id: x.id, name: x.name, domains: x.allowed.domains, combat: x.allowed.combat, noncombat: x.allowed.noncombat })),
  };
}

export interface DesignSpec { frame: string; payload: string; shielding: string; core: string; modules: string[] }

export function validateDesign(ctx: Ctx, f: FactionState, spec: DesignSpec): string[] {
  const errs: string[] = [];
  const P = workshopParts(ctx, f);
  const frame = P.frames.find((x) => x.id === spec.frame);
  const payload = P.payloads.find((x) => x.id === spec.payload);
  if (!frame) errs.push("Pick a frame you have unlocked.");
  if (!payload) errs.push("Pick a payload you have unlocked.");
  if (!P.shielding.some((x) => x.id === spec.shielding)) errs.push("Pick shielding you have unlocked.");
  if (!P.cores.some((x) => x.id === spec.core)) errs.push("Pick a core you have unlocked.");
  if (spec.modules.length > 2) errs.push("At most two modules.");
  if (new Set(spec.modules).size !== spec.modules.length) errs.push("Each module only once.");
  for (const id of spec.modules) {
    const m = P.modules.find((x) => x.id === id);
    if (!m) { errs.push("Pick modules you have unlocked."); continue; }
    if (frame && !m.domains.includes(frame.domain)) errs.push(`${m.name} doesn't fit a ${frame.domain} frame.`);
    if (payload && payload.kind === "combat" && !m.combat) errs.push(`${m.name} is for non-combat units.`);
    if (payload && payload.kind !== "combat" && !m.noncombat) errs.push(`${m.name} is for combat units.`);
  }
  if (frame && payload && (payload.kind === "settler" || payload.kind === "shapers") && frame.domain === "air") errs.push(`${payload.name} can't fly.`);
  if (frame && payload && payload.kind === "transport" && frame.domain !== "sea") errs.push("Transport bays go on sea frames.");
  return errs;
}

export interface DesignStats { name: string; attack: string; defense: string; moves: number; health: number; rows: number; materials: number; domain: string }

export function designStats(ctx: Ctx, d: Design): DesignStats {
  const p = parts(ctx, d);
  const rows = designRows(ctx, d);
  const att = p.payload.attack === null ? "-" : String(p.payload.attack);
  return { name: d.name, attack: att, defense: String(p.shielding.defense), moves: p.frame.moves, health: p.core.health, rows, materials: rows * ctx.data.rules.settlement.rowMaterials, domain: p.frame.domain };
}

export function previewDesign(ctx: Ctx, spec: DesignSpec): Design {
  return makeDesign(ctx, spec.frame, spec.payload, spec.shielding, spec.core, spec.modules);
}

/** Saves a design to the faction's list. Returns the design or the reasons it can't be made. */
export function saveDesign(ctx: Ctx, f: FactionState, spec: DesignSpec, name?: string): Design | string[] {
  const errs = validateDesign(ctx, f, spec);
  if (errs.length) return errs;
  const d = { ...previewDesign(ctx, spec), custom: true };
  if (name?.trim()) d.name = name.trim().slice(0, 40);
  const existing = f.designs.find((x) => x.id === d.id);
  if (existing) { existing.custom = true; if (name?.trim()) existing.name = d.name; return existing; }
  f.designs.push(d);
  return d;
}

/** Removes a design from the build list. Units already built keep it. */
export function retireDesign(ctx: Ctx, f: FactionState, id: string): boolean {
  const d = f.designs.find((x) => x.id === id);
  if (!d) return false;
  const kind = parts(ctx, d).payload.kind;
  if ((kind === "settler" || kind === "shapers") && f.designs.filter((x) => parts(ctx, x).payload.kind === kind).length === 1) return false;
  f.designs = f.designs.filter((x) => x !== d);
  return true;
}
