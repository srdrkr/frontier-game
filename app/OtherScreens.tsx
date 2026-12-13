import { useState } from "react";
import type { Ctx, FactionState } from "../src/engine/state";
import type { GameData } from "../src/data";
import type { Faction } from "../spec/schema";
import { score } from "../src/engine/turn";
import { declareWar, proposeTruce } from "../src/engine/player";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const specialName = (hook: string) => cap(hook.replace(/([A-Z])/g, " $1").toLowerCase());

export function FactionsScreen({ ctx, me, bump, close, say }: { ctx: Ctx; me: FactionState; bump: () => void; close: () => void; say: (s: string) => void }) {
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={close}>Close (Esc)</button>
        <h2>Factions</h2>
        <table>
          <thead><tr><th>Faction</th><th>Leader</th><th>Status</th><th className="num">Settlements</th><th className="num">Techs</th><th className="num">Score</th><th /></tr></thead>
          <tbody>
            {ctx.state.factions.map((f) => {
              const met = f.id === me.id || me.contacts.includes(f.id);
              const war = me.atWar.includes(f.id);
              const n = ctx.state.settlements.filter((s) => s.owner === f.id).length;
              return (
                <tr key={f.id} style={{ opacity: f.alive ? 1 : 0.4 }}>
                  <td><span className="swatch" style={{ background: f.def.color }} /> {met ? f.def.name : "Unknown faction"}</td>
                  <td>{met ? f.def.leaders.map((l) => l.name).join(" and ") : "?"}</td>
                  <td>{f.id === me.id ? "You" : !f.alive ? "Eliminated" : !met ? "No contact" : war ? <span className="bad">At war</span> : "Truce"}</td>
                  <td className="num">{met ? n : "?"}</td>
                  <td className="num">{met ? f.techs.length : "?"}</td>
                  <td className="num">{met ? score(ctx, f) : "?"}</td>
                  <td>
                    {f.id !== me.id && met && f.alive && (war
                      ? <button className="small" onClick={() => { say(proposeTruce(ctx, me, f.id) ? `${f.def.name} accepted a truce.` : `${f.def.name} refused a truce.`); bump(); }}>Propose truce</button>
                      : <button className="small" onClick={() => { if (confirm(`Declare war on ${f.def.name}?`)) { declareWar(ctx, me, f.id); bump(); } }}>Declare war</button>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="legend">Treaties, pacts, trade and the Assembly arrive in phase 5. For now factions are either at war or under truce.</p>
      </div>
    </div>
  );
}

export function LogScreen({ ctx, me, close }: { ctx: Ctx; me: FactionState; close: () => void }) {
  const entries = ctx.state.log.filter((e) => !e.faction || e.faction === me.id || me.contacts.includes(e.faction)).slice(-400).reverse();
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={close}>Close (Esc)</button>
        <h2>Event log</h2>
        <div className="events">
          {entries.map((e, i) => <div key={i}><span className="num dim">{e.turn}</span> {e.text}</div>)}
        </div>
      </div>
    </div>
  );
}

export function EndScreen({ ctx, me, close, newGame }: { ctx: Ctx; me: FactionState; close: () => void; newGame: () => void }) {
  const over = ctx.state.over!;
  const winner = ctx.state.factions.find((f) => f.id === over.winner);
  const rows = [...ctx.state.factions].sort((a, b) => score(ctx, b) - score(ctx, a));
  return (
    <div className="modal-back">
      <div className="modal" style={{ maxWidth: 640 }}>
        <h2>{winner?.id === me.id ? "Victory" : "Game over"}</h2>
        <p>{winner ? <><b style={{ color: winner.def.color }}>{winner.def.name}</b> wins by {over.kind}</> : "No winner"} in {ctx.data.rules.game.startYear + ctx.state.turn - 1}.</p>
        <table>
          <thead><tr><th>Faction</th><th className="num">Score</th><th className="num">Settlements</th><th className="num">Techs</th></tr></thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id}><td><span className="swatch" style={{ background: f.def.color }} /> {f.def.name}{f.id === me.id ? " (you)" : ""}</td>
                <td className="num">{score(ctx, f)}</td><td className="num">{ctx.state.settlements.filter((s) => s.owner === f.id).length}</td><td className="num">{f.techs.length}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="actions" style={{ marginTop: 12 }}>
          <button onClick={close}>Keep looking at the map</button>
          <button className="primary" onClick={newGame}>New game</button>
        </div>
      </div>
    </div>
  );
}

export interface NewGameChoice { faction: string; mapSize: string; difficulty: string; seed: number; turnLimit: number }

export function NewGameScreen({ data, onStart, onLoad, hasSave, onContinue }: { data: GameData; onStart: (c: NewGameChoice) => void; onLoad: (file: File) => void; hasSave: boolean; onContinue: () => void }) {
  const [faction, setFaction] = useState(data.factions[0]!.id);
  const [mapSize, setMapSize] = useState("small");
  const [difficulty, setDifficulty] = useState("practitioner");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [turnLimit, setTurnLimit] = useState(350);
  const f = data.factions.find((x) => x.id === faction)!;
  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <h1 style={{ fontSize: 26, letterSpacing: "0.06em" }}>FRONTIER INTELLIGENCE</h1>
      <p className="dim">Tessera, 2526. The arbiter went silent on arrival. Seven labs landed where they could.</p>
      {hasSave && <div className="actions" style={{ marginBottom: 12 }}><button className="primary" onClick={onContinue}>Continue saved game</button></div>}
      <h3>Choose a faction</h3>
      <div className="cols" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
        {data.factions.map((x) => (
          <div key={x.id} className={`card selectable ${x.id === faction ? "active" : ""}`} onClick={() => setFaction(x.id)} style={{ borderTop: `3px solid ${x.color}` }}>
            <b>{x.name}</b>
            <div className="legend">{x.leaders.map((l) => l.name).join(" and ")}</div>
          </div>
        ))}
      </div>
      <FactionCard data={data} f={f} />
      <h3>Game</h3>
      <div className="actions" style={{ alignItems: "center", gap: 12 }}>
        <label>Map <select value={mapSize} onChange={(e) => setMapSize(e.target.value)}>{data.rules.mapSizes.map((m) => <option key={m.id} value={m.id}>{cap(m.id)} ({m.width}x{m.height})</option>)}</select></label>
        <label>Difficulty <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>{data.difficulties.map((dd) => <option key={dd.id} value={dd.id}>{dd.name}</option>)}</select></label>
        <label>Turns <input type="number" value={turnLimit} min={50} max={500} step={25} onChange={(e) => setTurnLimit(Number(e.target.value))} style={{ width: 70 }} /></label>
        <label>Seed <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} style={{ width: 100 }} /></label>
        <button className="primary" onClick={() => onStart({ faction, mapSize, difficulty, seed, turnLimit })}>Start</button>
        <label className="dim" style={{ cursor: "pointer" }}>or load a save file <input type="file" accept=".json,application/json" onChange={(e) => e.target.files?.[0] && onLoad(e.target.files[0])} /></label>
      </div>
    </div>
  );
}

function FactionCard({ data, f }: { data: GameData; f: Faction }) {
  const charter = (id: string) => data.charter.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="card" style={{ marginTop: 10, borderLeft: `3px solid ${f.color}` }}>
      <b>{f.name}</b> <span className="dim">led by {f.leaders.map((l) => `${l.name}, ${l.title}`).join("; ")}</span>
      <div className="num" style={{ marginTop: 4 }}>
        {Object.entries(f.ratings).map(([k, v]) => <span key={k} className={(v ?? 0) > 0 ? "good" : "bad"} style={{ marginRight: 10, whiteSpace: "nowrap" }}>{cap(k)} {(v ?? 0) > 0 ? "+" : ""}{v}</span>)}
      </div>
      <div style={{ marginTop: 4 }}>Specials: {f.specials.map((s) => specialName(s.hook)).join(", ")}</div>
      <div>Favors {charter(f.favored)}. Hates {charter(f.hated)}.</div>
      {f.leaders[0]?.longevity && <div className="legend">Longevity: {[...new Set(f.leaders.map((l) => l.longevity))].join("; ")}</div>}
    </div>
  );
}
