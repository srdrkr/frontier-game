import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadData, type GameData } from "../src/data";
import { newGame } from "../src/engine/game";
import { runTurn } from "../src/engine/turn";
import { saveGame, loadGame } from "../src/engine/save";
import type { Ctx, FactionState, Tile, Unit } from "../src/engine/state";
import { tileAt } from "../src/engine/state";
import { isEnemy } from "../src/engine/settlement";
import { carries, sailing } from "../src/engine/movement";
import { bestDefender, strengths } from "../src/engine/combat";
import { techCost } from "../src/engine/research";
import { sliderCap } from "../src/engine/research";
import { attackValue, defenseValue, parts, unitMoves } from "../src/engine/units";
import { tileYield } from "../src/engine/yields";
import {
  board, boardable, canFoundHere, disband, holdUnit, humanFaction, idleUnits, orderFound, orderMove, refreshPreviews, setAuto, setSliders, updateFog, terraform, terraformOptions,
} from "../src/engine/player";
import { MapView } from "./MapView";
import { has3D, MAX_ZOOM, MIN_ZOOM, panScreen, unitLetter, YIELD_COLORS, type Camera, type YieldMode } from "./mapShared";
import { SettlementScreen } from "./SettlementScreen";
import { ResearchScreen } from "./ResearchScreen";
import { CharterScreen } from "./CharterScreen";
import { EndScreen, LogScreen, NewGameScreen, type NewGameChoice } from "./OtherScreens";
import { CallScreen, DiplomacyScreen } from "./DiplomacyScreen";
import { AssemblyScreen, VictoryScreen } from "./AssemblyScreen";
import { WorkshopScreen } from "./WorkshopScreen";
import { intrusionOptions, intrusionTargets, isIntrusionTeam, performIntrusion } from "../src/engine/intrusion";
import { checkSparks } from "../src/engine/sparks";
import { powersOf, usePower } from "../src/engine/powers";
import { IMPROVEMENT_TEXT, itemName, terrainName, year, yieldsText } from "./describe";
import { UnitPortrait } from "./Model";
import { Face } from "./Leader";
import { IncidentCard } from "./IncidentCard";
import { Bulb, Leads } from "./Leads";
import { PowerBar } from "./PowerBar";
import { Reveal } from "./Reveal";
import { type Alarm, Alarms, alarmsIn, Threats } from "./Threats";
import { PathSign } from "./signs";
import { mood, relState } from "../src/engine/diplomacy";
import { callSign, play, setScore, type Effect } from "./sound";
import { SoundControl } from "./SoundControl";
import { Icon, Screen, SCREENS, type ScreenId } from "./ui";

const SAVE_KEY = "frontier-intelligence-save";

type Modal = null | { kind: "settlement"; id: number } | { kind: "research" } | { kind: "charter" } | { kind: "factions"; open?: string } | { kind: "call"; faction: string; why: "contact" | "war" } | { kind: "assembly" } | { kind: "workshop" } | { kind: "victory" } | { kind: "log" } | { kind: "end" } | { kind: "help" } | { kind: "discovery"; techs: string[] } | { kind: "incident" };

function storageGet(): string | null { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } }
function storageSet(v: string) { try { localStorage.setItem(SAVE_KEY, v); } catch { /* storage unavailable */ } }

/** Sounds for what happened over a turn, most important first. */
const HEARD: [string, Effect][] = [["keystone", "war"], ["dominion", "war"], ["invasion", "alert"], ["repelled", "win"], ["capture", "combat"], ["destroyed", "combat"], ["siege", "combat"], ["mastery", "landmark"], ["landmark", "landmark"], ["pact", "treaty"], ["treaty", "treaty"], ["peace", "peace"], ["truce", "peace"], ["treachery", "alert"], ["eliminated", "lose"], ["combat", "combat"], ["starve", "alert"], ["bankrupt", "alert"], ["bloom", "alert"], ["found", "found"], ["build", "build"], ["market", "credits"]];
const FIGHT = new Set(["combat", "capture", "destroyed", "siege", "war"]);
const involves = (e: { faction?: string; text: string }, f: FactionState) => e.faction === f.id || e.text.includes(f.def.name);

export function App() {
  const data = useMemo<GameData>(() => loadData(), []);
  const ctxRef = useRef<Ctx | null>(null);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const [camera, setCamera] = useState<Camera>({ cx: 0, cy: 0, zoom: 1 });
  const [selUnit, setSelUnit] = useState<number | null>(null);
  const [selTile, setSelTile] = useState<{ x: number; y: number } | null>(null);
  const [hoverTile, setHoverTile] = useState<Tile | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  // Screens to show one after another after a turn (finished builds, then research).
  const [modalQueue, setModalQueue] = useState<Modal[]>([]);
  const closeModal = useCallback(() => {
    // Skip the research screen if a tech was already picked on the way here.
    const f = ctxRef.current ? humanFaction(ctxRef.current) : undefined;
    setModalQueue((q) => { const rest = f?.researching ? q.filter((m) => m?.kind !== "research") : q; setModal(rest[0] ?? null); return rest.slice(1); });
  }, []);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<{ text: string; kind: string }[]>([]);
  /** Sparks that just lit, shown over the map for a few seconds. */
  const [ideas, setIdeas] = useState<string[]>([]);
  /** News about attacks, shown big over the map for a few seconds. */
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [strike, setStrike] = useState<{ at: { x: number; y: number }[]; color: string; n: number } | undefined>();
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [yields, setYields] = useState<YieldMode>("auto");
  const [showSliders, setShowSliders] = useState(false);

  const ctx = ctxRef.current;
  const me = ctx ? humanFaction(ctx) : undefined;
  // For automated playtests and the browser console.
  (window as unknown as { __frontier?: unknown }).__frontier = { ctx, bump };

  // Someone new, or someone who just declared war, calls you before anything else.
  const stances = useRef<{ of: Ctx; by: Map<string, string> } | null>(null);
  useEffect(() => {
    if (!ctx || !me) { stances.current = null; return; }
    const now = new Map(ctx.state.factions.filter((f) => f !== me && f.alive).map((f) => [f.id, me.contacts.includes(f.id) ? relState(ctx, me.id, f.id) : "none"]));
    const was = stances.current?.of === ctx ? stances.current.by : null;
    stances.current = { of: ctx, by: now };
    if (!was || ctx.state.over) return;
    const calls: Modal[] = [];
    for (const [id, st] of now) {
      const before = was.get(id) ?? "none", theirs = ctx.state.log.slice(-60).some((e) => e.kind === "war" && e.faction === id && e.text.includes(me.def.name));
      if (st === "war" && before !== "war" && (theirs || before === "none")) calls.push({ kind: "call", faction: id, why: "war" });
      else if (before === "none" && st !== "none") calls.push({ kind: "call", faction: id, why: "contact" });
    }
    if (!calls.length) return;
    setModalQueue((q) => [...calls.slice(1), ...(modal ? [modal] : []), ...q]); setModal(calls[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  // Music follows the situation: fighting, then trouble brewing, then peace.
  useEffect(() => {
    if (!ctx || !me) { setScore({ scene: "menu", faction: "anthropic" }); return; }
    const S = ctx.state, near = S.log.slice(-250).some((e) => e.turn >= S.turn - 3 && FIGHT.has(e.kind) && involves(e, me));
    const foes = S.factions.some((f) => f !== me && f.alive && me.contacts.includes(f.id) && (relState(ctx, me.id, f.id) === "war" || mood(ctx, f, me).step >= 6));
    setScore({ scene: S.over ? "menu" : near && me.atWar.length ? "war" : near || foes ? "tense" : "calm", faction: me.id });
  }, [version, ctx, me]);
  const kind = modal?.kind;
  const shown = useRef<string | undefined>(undefined);
  useEffect(() => {
    const was = shown.current; shown.current = kind;
    if (kind === "call" && modal?.kind === "call") { if (modal.why === "war") play("war"); callSign(modal.faction, modal.why === "war", modal.why === "war" ? 1.7 : 0); }
    else if (kind === was) return;
    else if (kind === "discovery" || kind === "incident") return; // the reveal plays its own
    else if (kind === "assembly") play("vote");
    else if (kind === "end") play(ctx?.state.over?.winner === me?.id || ctx?.state.over?.allies?.includes(me?.id ?? "") ? "victory" : "defeat");
    else if (kind) play("open");
    else if (was) play("close");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);

  const say = useCallback((s: string) => { setToast(s); window.setTimeout(() => setToast((t) => (t === s ? null : t)), 4000); }, []);

  const flash = useCallback((techs: string[]) => {
    setIdeas((q) => [...q, ...techs]); play("spark", 0.5);
  }, []);
  useEffect(() => {
    if (!alarms.length || modal) return;
    const id = window.setTimeout(() => setAlarms([]), 9000);
    return () => window.clearTimeout(id);
  }, [alarms, modal]);
  // They stay up until the map has been in view for a few seconds.
  useEffect(() => {
    if (!ideas.length || modal) return;
    const id = window.setTimeout(() => setIdeas([]), 6500);
    return () => window.clearTimeout(id);
  }, [ideas, modal]);

  const centerOn = useCallback((x: number, y: number) => setCamera((c) => ({ ...c, cx: x + 0.5, cy: y + 0.5 })), []);

  const selectUnit = useCallback((u: Unit | null, center = false) => {
    setSelUnit(u?.id ?? null);
    if (u) { setSelTile({ x: u.x, y: u.y }); if (center) centerOn(u.x, u.y); }
  }, [centerOn]);

  const nextUnit = useCallback((after?: number) => {
    const c = ctxRef.current; if (!c) return;
    const f = humanFaction(c)!;
    const list = idleUnits(c, f).filter((u) => !skipped.has(u.id));
    if (!list.length) { setSelUnit(null); return; }
    const i = after === undefined ? -1 : list.findIndex((u) => u.id === after);
    selectUnit(list[(i + 1) % list.length]!, true);
  }, [skipped, selectUnit]);

  const startWith = (c: Ctx) => {
    ctxRef.current = c;
    const f = humanFaction(c)!;
    const seat = c.state.settlements.find((s) => s.owner === f.id);
    const first = c.state.units.find((u) => u.owner === f.id && u.design.payload === "pay_settler_module") ?? c.state.units.find((u) => u.owner === f.id);
    const at = seat ?? first;
    if (at) setCamera({ cx: at.x + 0.5, cy: at.y + 0.5, zoom: 1 });
    setSelUnit(first && !seat ? first.id : null);
    setSelTile(at ? { x: at.x, y: at.y } : null);
    setModal(c.state.over ? { kind: "end" } : null);
    setEvents([]);
    bump();
  };

  const onStart = (ch: NewGameChoice) => {
    const c = newGame(data, { seed: ch.seed, mapSize: ch.mapSize, islands: ch.islands, human: ch.faction, difficulty: ch.difficulty, turnLimit: ch.turnLimit });
    startWith(c);
    storageSet(saveGame(c));
    say("Found your first settlement: select the settler and press F.");
  };

  const onLoadFile = async (file: File) => {
    try { startWith(loadGame(data, await file.text())); } catch (e) { alert(`Could not load that file: ${(e as Error).message}`); }
  };
  const onContinue = () => {
    const s = storageGet();
    if (s) try { startWith(loadGame(data, s)); } catch (e) { alert(`Could not load the saved game: ${(e as Error).message}`); }
  };

  const downloadSave = () => {
    if (!ctx) return;
    const blob = new Blob([saveGame(ctx)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `frontier-${me?.id}-${year(ctx)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const endTurn = useCallback(() => {
    const c = ctxRef.current; if (!c || c.state.over || busy) return;
    setBusy(true);
    setIdeas([]); setAlarms([]);
    play("endTurn");
    window.setTimeout(() => {
      const f = humanFaction(c)!;
      const turn = c.state.turn;
      const start = c.state.log.length;
      const techsBefore = new Set(f.techs);
      runTurn(c);
      const shared = new Set(["landmark", "war", "peace", "eliminated", "victory", "capture", "contact", "treaty", "pact", "submission", "treachery", "assembly", "market", "notice", "truce", "trade", "demand", "breakthrough", "mastery", "power", "keystone", "dominion", "invasion", "destroyed"]), quiet = new Set(["incident"]);
      const fresh = c.state.log.slice(start).filter((e) => (e.faction === f.id && !quiet.has(e.kind)) || (shared.has(e.kind) && (!e.faction || f.contacts.includes(e.faction))));
      setEvents(fresh.map((e) => ({ text: e.text, kind: e.kind })).slice(-40));
      const beaten = fresh.find((e) => (e.kind === "keystone" || e.kind === "dominion") && e.faction !== f.id) ?? fresh.find((e) => e.kind === "mastery" && e.faction !== f.id) ?? fresh.find((e) => e.kind === "breakthrough" && e.faction !== f.id && e.text.includes("first in the world"));
      const own = new Set(fresh.filter((e) => e.kind === "keystone" || e.kind === "dominion" || involves(e, f)).map((e) => e.kind));
      HEARD.filter(([k]) => own.has(k)).slice(0, 2).forEach(([, fx], i) => play(fx, 0.45 + i * 0.9));
      const news = alarmsIn(c, f, c.state.log.slice(start));
      setAlarms(news);
      if (news.length) setStrike((s) => ({ at: news.map((a) => a.at), color: news[0]!.kind === "held" ? "#5dff9b" : "#ff4a3d", n: (s?.n ?? 0) + 1 }));
      setToast(null);
      if (beaten) say(`${beaten.text}.`);
      setSkipped(new Set());
      storageSet(saveGame(c));
      setBusy(false);
      bump();
      if (c.state.over) { setModal({ kind: "end" }); return; }
      if (!f.alive) { say("Your faction has been eliminated."); return; }
      // Settlements that finished something and have nothing next, then research if it's idle.
      const finished = new Set(c.state.log.slice(start).filter((e) => e.faction === f.id && (e.kind === "build" || e.kind === "found" || e.kind === "landmark")).map((e) => e.text));
      const idleNow = c.state.settlements.filter((s) => s.owner === f.id && s.build.kind === "stockpile" && !s.autoBuild && !s.queue?.length && [...finished].some((t) => t.startsWith(`${s.name} `) || t.endsWith(` at ${s.name}`) || t.endsWith(` founded ${s.name}`)));
      const queue: Modal[] = idleNow.map((s) => ({ kind: "settlement", id: s.id }));
      if (!f.researching && !f.blind && !f.goal) queue.push({ kind: "research" });
      const learned = f.techs.filter((t) => !techsBefore.has(t));
      if (learned.length) queue.unshift({ kind: "discovery", techs: learned });
      if (f.incident) queue.unshift({ kind: "incident" });
      const lit = fresh.filter((e) => e.kind === "spark").length ? (f.sparks ?? []).slice(-fresh.filter((e) => e.kind === "spark" && e.faction === f.id).length) : [];
      if (lit.length) flash(lit);
      // Offers from other factions and Assembly votes need an answer this turn.
      if (c.state.offers.some((o) => o.to === f.id)) queue.unshift({ kind: "factions" });
      const sess = c.state.assembly.pending;
      if (sess && sess.caller !== f.id && !sess.votes[f.id]) queue.unshift({ kind: "assembly" });
      if (idleNow.length) say(`${idleNow.map((s) => s.name).join(", ")} finished ${idleNow.length === 1 ? "its build" : "their builds"}. Pick what to build next.`);
      setModal(queue[0] ?? null);
      setModalQueue(queue.slice(1));
      const list = idleUnits(c, f);
      if (list.length) selectUnit(list[0]!, true);
      else setSelUnit(null);
      void turn;
    }, 20);
  }, [busy, bump, say, selectUnit]);

  // What you just did may have given the labs an idea.
  useEffect(() => {
    if (!ctx || !me || ctx.state.over || busy) return;
    const lit = checkSparks(ctx, me);
    if (lit.length) { flash(lit); bump(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const firePower = useCallback((id: string) => {
    const c = ctxRef.current; if (!c || c.state.over || busy) return;
    const f = humanFaction(c)!, p = powersOf(c, f).find((x) => x.def.id === id); if (!p) return;
    const r = usePower(c, f, id);
    if (!r.ok) { play("error"); say(`${p.name}: ${r.text}.`); return; }
    refreshPreviews(c, f); updateFog(c, f);
    play("power"); say(`${p.name}. ${r.text}.`);
    setStrike((s) => ({ at: r.at, color: p.color, n: (s?.n ?? 0) + 1 }));
    if (r.at[0]) centerOn(r.at[0].x, r.at[0].y);
    storageSet(saveGame(c)); bump();
    if (r.learned.length) window.setTimeout(() => setModal((m) => m ?? { kind: "discovery", techs: r.learned }), 1300);
  }, [busy, bump, say, centerOn]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const c = ctxRef.current; if (!c) return;
      if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "SELECT") return;
      const f = humanFaction(c)!;
      const u = selUnit !== null ? c.state.units.find((x) => x.id === selUnit && x.owner === f.id) : undefined;
      const k = e.key;
      if (k === "Escape") { if (modal) closeModal(); else { setSelUnit(null); setShowSliders(false); } return; }
      if (modal) return;
      if (e.shiftKey && /^Digit[1-9]$/.test(e.code)) { const p = powersOf(c, f)[Number(e.code[5]) - 1]; if (p) { e.preventDefault(); firePower(p.def.id); } return; }
      const pan = (right: number, down: number) => setCamera((cm) => (has3D() ? panScreen(cm, (3 * right) / cm.zoom, (3 * down) / cm.zoom, c.state.map.width, c.state.map.height)
        : { ...cm, cx: cm.cx + (3 * right) / cm.zoom, cy: Math.max(0, Math.min(c.state.map.height, cm.cy + (3 * down) / cm.zoom)) }));
      if (k === "ArrowLeft") pan(-1, 0);
      else if (k === "ArrowRight") pan(1, 0);
      else if (k === "ArrowUp") pan(0, -1);
      else if (k === "ArrowDown") pan(0, 1);
      else if (k === "+" || k === "=") setCamera((cm) => ({ ...cm, zoom: Math.min(MAX_ZOOM, cm.zoom * 1.15) }));
      else if (k === "-") setCamera((cm) => ({ ...cm, zoom: Math.max(MIN_ZOOM, cm.zoom / 1.15) }));
      else if (k === "Enter") { e.preventDefault(); endTurn(); }
      else if (k === "n" || k === "Tab") { e.preventDefault(); nextUnit(selUnit ?? undefined); }
      else if (k === "y") setYields((v) => (v === "auto" ? "all" : v === "all" ? "off" : "auto"));
      else if (k === "r") setModal({ kind: "research" });
      else if (k === "c") setModal({ kind: "charter" });
      else if (k === "d") setModal({ kind: "factions" });
      else if (k === "l") setModal({ kind: "log" });
      else if (k === "v") setModal({ kind: "assembly" });
      else if (k === "w") setModal({ kind: "workshop" });
      else if (k === "g") setModal({ kind: "victory" });
      else if (k === "?") setModal({ kind: "help" });
      else if (u && k === "f") { if (orderFound(c, u.id)) { play("found"); bump(); nextUnit(); } else { play("error"); say("Can't found a settlement here."); } }
      else if (u && k === "a") { setAuto(c, u.id, true); play("order"); bump(); nextUnit(u.id); }
      else if (u && k === "t") { if (board(c, u.id)) { play("order"); bump(); nextUnit(u.id); } }
      else if (u && k === "h") { holdUnit(c, u.id); play("order"); bump(); nextUnit(u.id); }
      else if (u && k === " ") { e.preventDefault(); setSkipped((s) => new Set(s).add(u.id)); nextUnit(u.id); }
      else if (u && /^[1-9]$/.test(k)) {
        const o = terraformOptions(c, u.id)[Number(k) - 1];
        if (o && terraform(c, u.id, o.id)) { play("work"); bump(); nextUnit(u.id); }
      }
      else if (u && (k === "Delete" || k === "Backspace")) { if (confirm(`Disband ${u.design.name}?`)) { disband(c, u.id); bump(); nextUnit(); } }
      else if (k === "b" && selTile) {
        const t = tileAt(c.state.map, selTile.x, selTile.y);
        const s = t?.settlement != null ? c.state.settlements.find((x) => x.id === t.settlement && x.owner === f.id) : undefined;
        if (s) setModal({ kind: "settlement", id: s.id });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selUnit, selTile, modal, endTurn, nextUnit, bump, say, firePower]);

  if (!ctx || !me) {
    return <NewGameScreen data={data} onStart={onStart} onLoad={onLoadFile} hasSave={!!storageGet()} onContinue={onContinue} />;
  }

  // ---------------------------------------------------------------- derived
  const mine = ctx.state.settlements.filter((s) => s.owner === me.id);
  const upkeep = mine.reduce((a, s) => a + s.facilities.reduce((b, id) => b + (data.facilities.find((x) => x.id === id)?.upkeep ?? 0), 0), 0);
  const creditsPerTurn = mine.reduce((a, s) => a + s.last.credits, 0) - upkeep;
  const labsPerTurn = mine.reduce((a, s) => a + s.last.labs, 0);
  const cur = me.researching ? data.techById.get(me.researching) : null;
  const curCost = cur ? techCost(ctx, me, cur.id) : 0;
  const aimB = data.breakthroughOf.get(me.goal ?? me.researching ?? "");
  const unit = selUnit !== null ? ctx.state.units.find((u) => u.id === selUnit) : undefined;
  const tile = selTile ? tileAt(ctx.state.map, selTile.x, selTile.y) : null;
  const tileSettlement = tile?.settlement != null ? ctx.state.settlements.find((s) => s.id === tile.settlement) : undefined;
  const visibleHere = tile && me.explored?.[tile.y * ctx.state.map.width + tile.x];
  const idle = idleUnits(ctx, me).filter((u) => !skipped.has(u.id)).length;

  // ---------------------------------------------------------------- map input
  const onTileClick = (t: Tile, o: { right: boolean; shift: boolean }) => {
    const ownHere = ctx.state.units.filter((u) => u.owner === me.id && u.x === t.x && u.y === t.y);
    const sel = unit && unit.owner === me.id ? unit : undefined;
    const sameTile = sel && sel.x === t.x && sel.y === t.y;
    if (sel && !sameTile && (o.right || o.shift || ownHere.length === 0)) {
      if (sel.movesLeft <= 0 && !o.shift) { say("That unit has no moves left this turn. Shift-click to set a standing order."); }
      const enemies = ctx.state.units.filter((v) => v.x === t.x && v.y === t.y && isEnemy(ctx, me.id, v.owner));
      if (enemies.length && Math.max(Math.abs(t.x - sel.x) % (ctx.state.map.width - 1), Math.abs(t.y - sel.y)) <= 1) {
        const def = bestDefender(ctx, sel, enemies)!;
        const st = strengths(ctx, sel, def, t);
        const odds = st.a / (st.a + st.d);
        if (!confirm(`Attack ${def.design.name}? Your strength ${st.a.toFixed(1)} against ${st.d.toFixed(1)} (about ${Math.round(odds * 100)}% per round).`)) return;
      }
      const fights = ctx.state.log.length, r = orderMove(ctx, sel.id, t.x, t.y);
      const fought = ctx.state.log.slice(fights).some((e) => FIGHT.has(e.kind)), alive = ctx.state.units.some((u) => u.id === sel.id);
      if (fought) { play("combat"); play(alive ? "win" : "lose", 1.15); } else play(r === "blocked" ? "error" : "move");
      if (r === "blocked") say("No path there.");
      bump();
      const moved = ctx.state.units.find((u) => u.id === sel.id);
      if (moved) setSelTile({ x: moved.x, y: moved.y });
      if (!moved) { say("Your unit was destroyed."); setSelUnit(null); }
      else if (moved.movesLeft <= 0) nextUnit(moved.id);
      return;
    }
    setSelTile({ x: t.x, y: t.y });
    const ownSettlement = t.settlement != null ? ctx.state.settlements.find((x) => x.id === t.settlement && x.owner === me.id) : undefined;
    if (ownSettlement && !sameTile) { setSelUnit(null); setModal({ kind: "settlement", id: ownSettlement.id }); return; }
    if (ownHere.length) {
      const i = sameTile ? ownHere.findIndex((u) => u.id === sel!.id) : -1;
      const pick = sameTile ? ownHere[(i + 1) % ownHere.length]! : ownHere.find((u) => u.movesLeft > 0 && !u.task) ?? ownHere[0]!;
      setSelUnit(pick.id); play("select");
    } else setSelUnit(null);
  };
  const onTileDouble = (t: Tile) => {
    const s = t.settlement != null ? ctx.state.settlements.find((x) => x.id === t.settlement && x.owner === me.id) : undefined;
    if (s) setModal({ kind: "settlement", id: s.id });
  };

  const levels = data.rules.experience.levels as string[];
  const cap = sliderCap(ctx, me);

  return (
    <div className="app" style={{ "--accent": me.def.color } as React.CSSProperties}>
      <div className="topbar">
        <span className="faction"><Face def={me.def} size={34} />{me.def.name}</span>
        <span className="stat"><span className="label">Year</span><span className="num">{year(ctx)} <span className="dim">T{ctx.state.turn}</span></span></span>
        <span className="stat"><span className="label">Credits</span><span className="num">{me.credits} <span className={creditsPerTurn >= 0 ? "good" : "bad"}>{creditsPerTurn >= 0 ? "+" : ""}{creditsPerTurn}</span></span></span>
        <span className="stat" style={{ cursor: "pointer", minWidth: 170 }} onClick={() => setModal({ kind: "research" })}>
          <span className="label" style={{ color: SCREENS.research.hue }}><Icon of="research" size={11} /> Research (R)</span>
          <span>{cur ? cur.name : me.blind ? "Blind" : <span className="bad">Pick a tech</span>} <span className="num dim">{cur && labsPerTurn > 0 ? `${Math.max(1, Math.ceil((curCost - me.labsBox) / labsPerTurn))}t` : ""}</span></span>
          {cur && <span className="techbar" style={{ "--hue": aimB?.path.color ?? SCREENS.research.hue } as React.CSSProperties}><i style={{ width: `${Math.min(100, (me.labsBox / curCost) * 100)}%` }} /></span>}
          {aimB && <span className="aimnote" style={{ color: aimB.path.color }}><PathSign id={aimB.path.id} size={11} /> {aimB.step.name}</span>}
        </span>
        <span className="stat" style={{ cursor: "pointer", position: "relative" }} onClick={() => setShowSliders((v) => !v)}>
          <span className="label">Power split</span>
          <span className="num">{me.sliders.credits}/{me.sliders.labs}/{me.sliders.morale}</span>
        </span>
        {showSliders && (
          <div className="card" style={{ position: "absolute", top: 46, left: 420, zIndex: 5, width: 260 }} onClick={(e) => e.stopPropagation()}>
            <div className="legend">Credits / Labs / Morale. Cap {cap}% each.</div>
            <label>Credits {me.sliders.credits}%<input type="range" min={0} max={cap} step={10} value={me.sliders.credits} onChange={(e) => { setSliders(ctx, me, { ...me.sliders, credits: Number(e.target.value) }); bump(); }} /></label>
            <label>Morale {me.sliders.morale}%<input type="range" min={0} max={cap} step={10} value={me.sliders.morale} onChange={(e) => { setSliders(ctx, me, { ...me.sliders, morale: Number(e.target.value) }); bump(); }} /></label>
            <div>Labs {me.sliders.labs}% (the rest)</div>
          </div>
        )}
        <span className="stat" style={{ cursor: "pointer" }} onClick={() => setModal({ kind: "charter" })} title="Your policies. Click to change them.">
          <span className="label" style={{ color: SCREENS.charter.hue }}><Icon of="charter" size={11} /> Charter (C)</span>
          <span style={{ maxWidth: 230, overflow: "hidden", textOverflow: "ellipsis", display: "block" }}>{(["governance", "economy", "values", "horizon"] as const).map((c) => data.charter.find((x) => x.id === me.charter[c])?.name).join(" · ")}</span>
        </span>
        <span className="stat"><span className="label">Settlements</span><span className="num">{mine.length}</span></span>
        <span className="tbgroup">
        {([["diplomacy", "factions", "Diplomacy", "D", ctx.state.offers.some((o) => o.to === me.id)], ["assembly", "assembly", "Assembly", "V", !!ctx.state.assembly.pending && !ctx.state.assembly.pending.votes[me.id]], ["workshop", "workshop", "Workshop", "W", false], ["victory", "victory", "Victory", "G", false], ["log", "log", "Log", "L", false]] as [ScreenId, "factions" | "assembly" | "workshop" | "victory" | "log", string, string, boolean][]).map(([id, kind, label, key, waiting]) => (
          <button key={id} className="tb nav" style={{ "--hue": SCREENS[id].hue } as React.CSSProperties} onClick={() => setModal({ kind })} title={`${label} (${key})`}><Icon of={id} size={15} />{label}<span className="key">{key}</span>{waiting && <span className="alert" />}</button>
        ))}
        <button onClick={downloadSave} title="Download a save file. The game also autosaves in this browser every turn.">Save</button>
        <button onClick={() => { if (confirm("Leave this game? It stays autosaved in this browser.")) { ctxRef.current = null; setModal(null); bump(); } }}>Menu</button>
        <SoundControl />
        <button onClick={() => setModal({ kind: "help" })}>?</button>
        <button className="primary" title="End turn (Enter)" disabled={busy || !!ctx.state.over} onClick={endTurn}>End turn</button>
        </span>
      </div>

      <div className="mapwrap">
        <MapView ctx={ctx} me={me} version={version} camera={camera} setCamera={setCamera}
          selectedUnit={selUnit} selectedTile={selTile} yields={yields} strike={strike} onTileClick={onTileClick} onTileDoubleClick={onTileDouble} onHover={setHoverTile} />
        <div className="mapcorner">
          {hoverTile && me.explored?.[hoverTile.y * ctx.state.map.width + hoverTile.x] ? (() => {
            const y = tileYield(ctx, me, hoverTile, null);
            return (
              <div className="hovercard">
                <div>{terrainName(hoverTile)}{hoverTile.cover !== "none" ? `, ${hoverTile.cover}` : ""}{hoverTile.river ? ", river" : ""}{hoverTile.resource !== "none" ? `, ${hoverTile.resource} bonus` : ""}</div>
                <div className="num yl">
                  <span style={{ color: YIELD_COLORS.nutrients }}>● {y.nutrients} nutrients</span>
                  <span style={{ color: YIELD_COLORS.materials }}>■ {y.materials} materials</span>
                  <span style={{ color: YIELD_COLORS.power }}>▲ {y.power} power</span>
                </div>
              </div>
            );
          })() : null}
          <button className="tb" onClick={() => setYields((v) => (v === "auto" ? "all" : v === "all" ? "off" : "auto"))} title="Show tile yields: where they help, on every known tile, or never (Y)">Yields: {yields}<span className="key">Y</span></button>
        </div>
        {alarms.length > 0 && !modal && <Alarms ctx={ctx} list={alarms} go={(a) => { setAlarms([]); setSelUnit(null); setSelTile({ x: a.at.x, y: a.at.y }); centerOn(a.at.x, a.at.y); }} />}
        {ideas.length > 0 && !alarms.length && !modal && (
          <div className="ideas">{ideas.slice(0, 4).map((id) => <button key={id} onClick={() => { setIdeas([]); setModal({ kind: "research" }); }}><Bulb size={26} on /><span><b>{data.techById.get(id)?.name}: {Math.round(data.rules.research.sparkDiscount * 100)}% cheaper</b><i>{data.sparks[id]?.line}</i></span></button>)}</div>
        )}
        <PowerBar ctx={ctx} me={me} use={firePower} />
        {toast && <div className="toast" onClick={() => setToast(null)} style={{ cursor: "pointer" }}>{toast}</div>}
        {busy && <div className="busy">The other factions are moving...</div>}
      </div>

      <div className="side">
        <div className="section">
          <div className="actions" style={{ justifyContent: "space-between", marginTop: 0 }}>
            <span className="num">{idle} unit{idle === 1 ? "" : "s"} waiting</span>
            <button className="small" onClick={() => nextUnit(selUnit ?? undefined)}>Next unit (N)</button>
          </div>
        </div>

        <Threats ctx={ctx} me={me} go={(x, y) => { setSelUnit(null); setSelTile({ x, y }); centerOn(x, y); }} />
        {me.incident && (
          <div className="section"><button className="owed" style={{ "--hue": "#ffb86b" } as React.CSSProperties} onClick={() => setModal({ kind: "incident" })}><span><b>{data.incidents.find((i) => i.id === me.incident!.id)?.title}</b><span className="legend">Waiting for your answer</span></span></button></div>
        )}
        {!!me.pendingBreakthroughs?.length && (
          <div className="section">
            {me.pendingBreakthroughs.map((id) => { const b = data.breakthroughOf.get(id)!; return <button key={id} className="owed" style={{ "--hue": b.path.color } as React.CSSProperties} onClick={() => setModal({ kind: "discovery", techs: [id] })}><PathSign id={b.path.id} size={18} /><span><b>{b.step.name}</b><span className="legend">Pick what to make of it</span></span></button>; })}
          </div>
        )}
        {(() => {
          const idleS = mine.filter((s) => s.build.kind === "stockpile" && !s.autoBuild && !s.queue?.length);
          return idleS.length ? (
            <div className="section">
              <div className="bad" style={{ marginBottom: 4 }}>Settlements with nothing to build</div>
              {idleS.map((s) => <div key={s.id} className="card selectable" style={{ padding: "2px 6px", marginTop: 2 }} onClick={() => { centerOn(s.x, s.y); setSelTile({ x: s.x, y: s.y }); setModal({ kind: "settlement", id: s.id }); }}>{s.name} <span className="dim num">size {s.size}</span></div>)}
            </div>
          ) : null;
        })()}
        {!unit && tile && ctx.state.units.some((u) => u.x === tile.x && u.y === tile.y && u.owner === me.id) && (
          <div className="section">
            <div className="legend">Your units here (click to select)</div>
            {ctx.state.units.filter((u) => u.x === tile.x && u.y === tile.y && u.owner === me.id).map((u) => (
              <div key={u.id} className="card selectable" style={{ padding: "2px 6px", marginTop: 2 }} onClick={() => setSelUnit(u.id)}>
                <span className="num">[{unitLetter(ctx, u)}]</span> {u.design.name} <span className="dim num">{u.movesLeft > 0 ? `${u.movesLeft / 3} mv` : "done"}{u.auto ? " auto" : ""}</span>
              </div>
            ))}
          </div>
        )}
        {unit && (
          <div className="section">
            <UnitPanel ctx={ctx} me={me} u={unit} levels={levels} bump={bump} say={say} next={() => nextUnit(unit.id)}
              skip={() => { setSkipped((s) => new Set(s).add(unit.id)); nextUnit(unit.id); }} />
            {tile && ctx.state.units.filter((u) => u.x === tile.x && u.y === tile.y && u.owner === me.id).length > 1 && (
              <div style={{ marginTop: 8 }}>
                <div className="legend">Also here (click to select)</div>
                {ctx.state.units.filter((u) => u.x === tile.x && u.y === tile.y && u.owner === me.id && u.id !== unit.id).map((u) => (
                  <div key={u.id} className="card selectable" style={{ padding: "2px 6px", marginTop: 2 }} onClick={() => setSelUnit(u.id)}>
                    <span className="num">[{unitLetter(ctx, u)}]</span> {u.design.name} <span className="dim num">{u.movesLeft > 0 ? `${u.movesLeft / 3} mv` : "done"}{u.auto ? " auto" : ""}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tile && visibleHere ? (
          <div className="section">
            {tileSettlement && (
              <div style={{ marginBottom: 8 }}>
                <b style={{ color: ctx.state.factions.find((f) => f.id === tileSettlement.owner)?.def.color }}>{tileSettlement.name}</b> <span className="num dim">size {tileSettlement.size}</span>
                {tileSettlement.owner === me.id ? (
                  <>
                    <div className="dim">Building {itemName(ctx, tileSettlement.build)}</div>
                    <button className="small" onClick={() => setModal({ kind: "settlement", id: tileSettlement.id })}>Open settlement (B)</button>
                  </>
                ) : <div className="dim">{ctx.state.factions.find((f) => f.id === tileSettlement.owner)?.def.name}</div>}
              </div>
            )}
            <div className="dim">{terrainName(tile)}</div>
            <div>
              {tile.cover !== "none" && <span className="tag">{tile.cover}</span>}
              {tile.river && <span className="tag">river</span>}
              {tile.resource !== "none" && <span className="tag">{tile.resource} bonus</span>}
              {tile.feature !== "none" && <span className="tag">{tile.feature === "arbiterWreck" ? "arbiter wreck" : tile.feature}</span>}
              {tile.improvements.map((i) => <span key={i} className="tag">{data.improvements.find((x) => x.id === i)?.name}</span>)}
            </div>
            {(() => { const y = tileYield(ctx, me, tile, null); return <div className="num" style={{ marginTop: 4 }}><span style={{ color: YIELD_COLORS.nutrients }}>● {y.nutrients}</span> <span style={{ color: YIELD_COLORS.materials }}>■ {y.materials}</span> <span style={{ color: YIELD_COLORS.power }}>▲ {y.power}</span></div>; })()}
            {tile.owner && <div className="legend">Territory of {ctx.state.factions.find((f) => f.id === tile.owner)?.def.name}</div>}
          </div>
        ) : null}

        <Leads ctx={ctx} me={me} open={() => setModal({ kind: "research" })} />

        <div className="section events">
          <h3 style={{ marginTop: 0 }}>Last turn</h3>
          {events.length === 0 && <div className="dim">Nothing yet.</div>}
          {events.map((e, i) => <div key={i} className={`ev-${e.kind}`}>{e.text}</div>)}
        </div>
      </div>

      {modal?.kind === "settlement" && (() => {
        const s = ctx.state.settlements.find((x) => x.id === modal.id && x.owner === me.id);
        return s ? <SettlementScreen ctx={ctx} me={me} s={s} bump={bump} close={closeModal} /> : null;
      })()}
      {modal?.kind === "research" && <ResearchScreen ctx={ctx} me={me} labsPerTurn={labsPerTurn} bump={bump} close={closeModal} />}
      {modal?.kind === "charter" && <CharterScreen ctx={ctx} me={me} bump={bump} close={() => setModal(null)} />}
      {modal?.kind === "factions" && <DiplomacyScreen key={modal.open} open={modal.open} ctx={ctx} me={me} bump={bump} close={closeModal} say={say} />}
      {modal?.kind === "call" && (() => { const o = ctx.state.factions.find((f) => f.id === modal.faction)!; return <CallScreen key={o.id + modal.why} ctx={ctx} me={me} o={o} why={modal.why} close={closeModal} talk={() => setModal({ kind: "factions", open: o.id })} />; })()}
      {modal?.kind === "assembly" && <AssemblyScreen ctx={ctx} me={me} bump={bump} close={closeModal} say={say} />}
      {modal?.kind === "workshop" && <WorkshopScreen ctx={ctx} me={me} bump={bump} close={() => setModal(null)} say={say} />}
      {modal?.kind === "victory" && <VictoryScreen ctx={ctx} me={me} bump={bump} close={() => setModal(null)} say={say} />}
      {modal?.kind === "log" && <LogScreen ctx={ctx} me={me} close={() => setModal(null)} />}
      {modal?.kind === "end" && <EndScreen ctx={ctx} me={me} close={() => setModal(null)} newGame={() => { ctxRef.current = null; setModal(null); bump(); }} />}
      {modal?.kind === "help" && <HelpScreen close={() => setModal(null)} />}
      {modal?.kind === "incident" && <IncidentCard ctx={ctx} me={me} bump={bump} close={(learned) => { if (learned.length) { setModalQueue((q) => q.filter((m) => m?.kind !== "research")); setModal({ kind: "discovery", techs: learned }); } else closeModal(); }} />}
      {modal?.kind === "discovery" && <Reveal key={modal.techs.join()} ctx={ctx} me={me} techs={modal.techs} labsPerTurn={labsPerTurn} bump={bump} close={closeModal} tree={() => setModal({ kind: "research" })} />}
    </div>
  );
}

function UnitPanel({ ctx, me, u, levels, bump, say, next, skip }: { ctx: Ctx; me: FactionState; u: Unit; levels: string[]; bump: () => void; say: (s: string) => void; next: () => void; skip: () => void }) {
  const own = u.owner === me.id;
  const p = parts(ctx, u.design);
  const owner = u.owner === "remnant" ? "The Remnant" : ctx.state.factions.find((f) => f.id === u.owner)?.def.name;
  const tf = own ? terraformOptions(ctx, u.id) : [];
  const kind = p.payload.kind;
  const status = u.auto ? "Automated: the AI is running this unit" : u.task?.kind === "terraform" ? `Terraforming, ${u.task.turnsLeft} turns left` : u.task?.kind === "goto" ? `Moving to ${u.task.x},${u.task.y}` : u.task?.kind === "garrison" ? "Holding position" : u.movesLeft > 0 ? "Waiting for orders" : "Done this turn";
  const role = kind === "settler" ? "Founds a new settlement where it stands. Built from a settlement's citizens."
    : kind === "shapers" ? "Terraforms the tile it stands on. Move it onto a tile in your territory, then pick a job below."
    : u.role === "scout" ? "Explores. Move it into the dark, or automate it to hunt for supply caches and ruins."
    : kind === "combat" ? "Fights and keeps order. Move into an enemy to attack. In a settlement it defends and calms one Restless citizen."
    : kind === "transport" ? `Carries up to ${ctx.data.frames.find((f) => f.id === u.design.frame)?.capacity ?? 0} land units. Stand them next to it and press T. They ride until they step off.`
    : kind === "convoy" ? "Carries goods. At another settlement of yours it adds to what's being built. In a rival's it sells for Credits and Labs."
    : kind === "intrusion" ? "Covert team. Move it next to a rival settlement to see what it can do there, with the odds."
    : "";
  const intrusion = own && isIntrusionTeam(ctx, u) ? intrusionTargets(ctx, me, u) : [];
  const ship = own ? boardable(ctx, u.id) : null, sail = own && p.frame.domain === "land" ? sailing(ctx, me.id) : 0, wet = p.frame.domain === "land" && tileAt(ctx.state.map, u.x, u.y)!.elevation < 0;
  const riders = kind === "transport" ? ctx.state.units.filter((v) => v.aboard === u.id) : [];
  const act = (key: string, label: string, text: string, on: () => void, primary = false) => (
    <div className={`card selectable ${primary ? "active" : ""}`} style={{ padding: "3px 8px", marginTop: 3 }} onClick={on}>
      <span className="num" style={{ color: "var(--accent)", display: "inline-block", width: 44 }}>{key}</span><b>{label}</b>
      <div className="legend" style={{ marginLeft: 44 }}>{text}</div>
    </div>
  );
  return (
    <div>
      {u.owner !== "remnant" && <UnitPortrait design={u.design} color={ctx.state.factions.find((f) => f.id === u.owner)?.def.color ?? "#888"} className="figure" />}
      <div className="big">{u.design.name}</div><span className="dim">{owner}</span>
      {own && role && <div className="legend" style={{ marginTop: 2 }}>{role}</div>}
      <div className="kv num" style={{ marginTop: 4 }}>
        <span>Attack / defense</span><span>{String(attackValue(ctx, u.design))} / {String(defenseValue(ctx, u.design))}</span>
        <span>Moves</span><span>{(u.movesLeft / 3).toFixed(u.movesLeft % 3 ? 1 : 0)} / {unitMoves(ctx, u) / 3}</span>
        <span>Health</span><span>{u.health} / {u.maxHealth}</span>
        <span>Rank</span><span>{levels[u.experience] ?? u.experience}</span>
      </div>
      {own && <div style={{ marginTop: 4, color: u.movesLeft > 0 && !u.task && !u.auto ? "var(--accent)" : "var(--dim)" }}>{status}</div>}
      {own && (
        <>
          <h3>Orders</h3>
          {riders.length > 0 && <div className="legend">Aboard: {riders.map((v) => v.design.name).join(", ")}.</div>}
          {u.aboard !== undefined ? <div className="legend">Aboard a transport. Click a land tile next to it to step off.</div>
            : wet ? <div className="legend">On a raft: half defense, and {carries(ctx, u, "amphibious") ? "it can attack from the water at full strength" : "attacks from the water are 40% weaker. Land first if you can"}.</div>
            : sail > 0 ? <div className="legend">Can cross {sail === 2 ? "any water" : "shallow water"} by raft, 3 tiles a turn.</div> : null}
          {ship && act("T", "Board the transport", `Ride on ${ship.design.name}.`, () => { play(board(ctx, u.id) ? "order" : "error"); bump(); next(); }, true)}
          {kind === "settler" && (canFoundHere(ctx, u.id)
            ? act("F", "Found settlement", "Start a new settlement on this tile.", () => { play(orderFound(ctx, u.id) ? "found" : "error"); bump(); next(); }, true)
            : <div className="legend">Can't found here: too close to another settlement, or not your land. Move at least 3 tiles from other settlements.</div>)}
          {tf.map((o, i) => act(String(i + 1), `${o.name} (${o.turns} turns)`,
            `${IMPROVEMENT_TEXT[o.id] ?? ""} This tile: ${yieldsText(o.before)} to ${yieldsText(o.after)}.${o.stress > 0 ? " Adds Remnant stress." : ""}`,
            () => { if (terraform(ctx, u.id, o.id)) { play("work"); bump(); next(); } else { play("error"); say("Can't do that here."); } }))}
          {intrusion.map((s) => (
            <div key={s.id}>
              <div className="legend" style={{ marginTop: 4 }}>At {s.name} ({ctx.state.factions.find((f) => f.id === s.owner)?.def.name}):</div>
              {intrusionOptions(ctx, me, u, s).map((o) => (
                <div key={o.id} className={`card ${o.ok ? "selectable" : "disabled"}`} style={{ padding: "3px 8px", marginTop: 3 }}
                  onClick={() => { if (!o.ok || u.movesLeft <= 0) return; const r = performIntrusion(ctx, me, u, s.id, o.id); play("alert"); say(r.text); bump(); next(); }}>
                  <b>{o.name}</b> <span className="num dim">{Math.round(o.odds * 100)}%{o.cost ? `, ${o.cost} Credits` : ""}</span>
                  <div className="legend">{o.text}{o.reason ? <span className={o.ok ? "" : "bad"}> {o.reason}</span> : null}</div>
                </div>
              ))}
              <div className="legend">Failure loses the team, and half the time they learn who sent it. Success brings the team home a quarter of the time.</div>
            </div>
          ))}
          {kind === "shapers" && tf.length === 0 && <div className="legend">Nothing to do on this tile. Move onto a tile in your territory, outside the settlement itself.</div>}
          {act("A", u.auto ? "Stop automation" : "Automate", u.auto ? "Take this unit back under your orders." : "Let the AI run this unit every turn.", () => { setAuto(ctx, u.id, !u.auto); play("order"); bump(); if (!u.auto) next(); })}
          {act("H", "Hold", "Stay here until you give a new order.", () => { holdUnit(ctx, u.id); play("order"); bump(); next(); })}
          {act("Space", "Skip", "Leave it for this turn.", skip)}
          {act("Del", "Disband", "Remove the unit and stop paying its upkeep.", () => { if (confirm(`Disband ${u.design.name}?`)) { disband(ctx, u.id); bump(); next(); } })}
          <div className="legend" style={{ marginTop: 4 }}>Move: click a tile. Attack: click an enemy next to you.</div>
        </>
      )}
    </div>
  );
}

function HelpScreen({ close }: { close: () => void }) {
  const rows: [string, string][] = [
    ["Click", "Select a unit or tile. With a unit selected, click another tile to move there (or attack)."],
    ["Right-click or Shift-click", "Move the selected unit even onto a tile with your own units"],
    ["Double-click a settlement", "Open it"],
    ["Drag, arrows, mouse wheel, + and -", "Pan and zoom. Click the small map to jump."],
    ["Y", "Tile yields: where they help, on every known tile, or never"],
    ["Enter", "End turn"],
    ["N or Tab", "Next unit that needs orders"],
    ["F / A / H / T / Space", "Found, automate, hold, board a transport, skip"],
    ["Shift + 1 to 9", "Use an ability from the bar under the map"],
    ["B", "Open the selected settlement"],
    ["R / C / D / L", "Research, charter, diplomacy, log"],
    ["V / W / G", "Assembly, workshop, victory paths"],
    ["M", "Mute or unmute. The speaker button has separate sliders for music and effects."],
    ["Esc", "Close a screen or deselect"],
  ];
  return (
    <Screen id="help" width={680} close={close} title="Controls">
        <table><tbody>{rows.map(([k, v]) => <tr key={k}><td className="num" style={{ whiteSpace: "nowrap" }}>{k}</td><td>{v}</td></tr>)}</tbody></table>
        <h3>Map key</h3>
        <p className="dim">Units stand on a base ringed in their faction's color, and the figure is built from the design's parts. Zoomed out they carry a letter: S settler, T shapers, E explorer, D defender, A attacker, I intrusion team, R Remnant. A label shows a settlement's size, ▲ units inside, ★ the Seat, and a red ! when it has nothing to build.</p>
        <p className="dim"><span style={{ color: YIELD_COLORS.nutrients }}>●</span> nutrients, <span style={{ color: YIELD_COLORS.materials }}>■</span> materials, <span style={{ color: YIELD_COLORS.power }}>▲</span> power. Resource bonuses are the bright green pods, orange crystals and yellow orbs. Cyan and violet glass is Remnant lattice. A yellow beam marks a supply cache, a black spire an obelisk, a broken ring the arbiter wreck.</p>
        <p className="dim">The game autosaves in this browser after every turn. Use Save to download a file you can load from the start screen.</p>
    </Screen>
  );
}
