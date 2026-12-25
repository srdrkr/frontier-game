import { ending, moments } from "./endings";
import { useState } from "react";
import type React from "react";
import type { Ctx, FactionState } from "../src/engine/state";
import type { GameData } from "../src/data";
import type { Faction } from "../spec/schema";
import { score } from "../src/engine/turn";
import { specialText, voice } from "./text";
import { CityPortrait } from "./Model";
import { Face, LeaderPortrait } from "./Leader";
import { SoundControl } from "./SoundControl";
import { Crest, Screen } from "./ui";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const specialName = (hook: string) => cap(hook.replace(/([A-Z])/g, " $1").toLowerCase());

export function LogScreen({ ctx, me, close }: { ctx: Ctx; me: FactionState; close: () => void }) {
  const entries = ctx.state.log.filter((e) => !e.faction || e.faction === me.id || me.contacts.includes(e.faction)).slice(-400).reverse();
  return (
    <Screen id="log" close={close} width={820} title="Event log" sub="Everything you have seen happen, newest first.">
        <div className="events">
          {entries.map((e, i) => <div key={i}><span className="num dim">{e.turn}</span> {e.text}</div>)}
        </div>
    </Screen>
  );
}

export function EndScreen({ ctx, me, close, newGame }: { ctx: Ctx; me: FactionState; close: () => void; newGame: () => void }) {
  const over = ctx.state.over!;
  const winner = ctx.state.factions.find((f) => f.id === over.winner);
  const rows = [...ctx.state.factions].sort((a, b) => score(ctx, b) - score(ctx, a));
  const last = ending(ctx, me), told = moments(ctx, me);
  return (
    <Screen id="end" width={760} title={last.title} sub={last.won ? "You won" : "You lost this one"}>
        {winner && <LeaderPortrait key={winner.id} className="wide" id={winner.def.leaders[0]!.portrait} color={winner.def.color} mood={winner.id === me.id || over.allies?.includes(me.id) ? "warm" : "calm"} live />}
        <p className="closing">{last.text}</p>
        <p className="legend">{winner ? <><b style={{ color: winner.def.color }}>{winner.def.name}</b> wins by {over.kind}{over.allies?.length ? `, sharing victory with ${over.allies.map((id) => ctx.state.factions.find((f) => f.id === id)?.def.name).join(", ")}` : ""}</> : "No winner"} in {ctx.data.rules.game.startYear + ctx.state.turn - 1}.</p>
        <table>
          <thead><tr><th>Faction</th><th className="num">Score</th><th className="num">Settlements</th><th className="num">Techs</th></tr></thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id}><td><span className="swatch" style={{ background: f.def.color }} /> {f.def.name}{f.id === me.id ? " (you)" : ""}</td>
                <td className="num">{score(ctx, f)}</td><td className="num">{ctx.state.settlements.filter((s) => s.owner === f.id).length}</td><td className="num">{f.techs.length}</td></tr>
            ))}
          </tbody>
        </table>
        {told.length > 0 && <><h3>What they'll remember</h3><div className="told">{told.map((m, i) => <div key={i}><span className="num">{m.year}</span><span className={`ev-${m.kind}`}>{m.text}</span></div>)}</div></>}
        <div className="actions" style={{ marginTop: 12 }}>
          <button onClick={close}>Keep looking at the map</button>
          <button className="primary" onClick={newGame}>New game</button>
        </div>
    </Screen>
  );
}

export interface NewGameChoice { faction: string; mapSize: string; islands: boolean; difficulty: string; seed: number; turnLimit: number }

export function NewGameScreen({ data, onStart, onLoad, hasSave, onContinue }: { data: GameData; onStart: (c: NewGameChoice) => void; onLoad: (file: File) => void; hasSave: boolean; onContinue: () => void }) {
  const [faction, setFaction] = useState(data.factions[0]!.id);
  const [mapSize, setMapSize] = useState("small");
  const [islands, setIslands] = useState(false);
  const [difficulty, setDifficulty] = useState("practitioner");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [turnLimit, setTurnLimit] = useState(350);
  const f = data.factions.find((x) => x.id === faction)!;
  return (
    <div className="start" style={{ "--accent": f.color } as React.CSSProperties}>
      <CityPortrait key={f.id} className="stage" half={0.66} y={0.16} look={{ faction: f.id, color: f.color, tier: 4, walls: false, seat: true }} />
      <div className="cast">{f.leaders.map((l, i) => <LeaderPortrait key={l.portrait} id={l.portrait} color={f.color} mood="calm" live bare turn={i ? -1 : 1} />)}</div>
      <h1>Frontier Intelligence</h1>
      <p className="dim">Tessera, 2526. The arbiter went silent on arrival. Seven labs landed where they could.</p>
      {hasSave && <div className="actions" style={{ marginBottom: 12 }}><button className="primary" onClick={onContinue}>Continue saved game</button></div>}
      <h3>Choose a faction</h3>
      <div className="picks">
        {data.factions.map((x) => (
          <div key={x.id} className={`card selectable rival ${x.id === faction ? "active" : ""}`} onClick={() => setFaction(x.id)}>
            <span className="faces">{x.leaders.map((l, i) => <Face key={l.portrait} def={x} who={i} size={46} />)}</span>
            <div><b><Crest faction={x.id} color={x.color} size={18} /> {x.name}</b><div className="legend">{x.leaders.map((l) => l.name).join(" and ")}</div></div>
          </div>
        ))}
      </div>
      <FactionCard data={data} f={f} />
      <h3>Game</h3>
      <div className="actions" style={{ alignItems: "center", gap: 12 }}>
        <label>Map <select value={mapSize} onChange={(e) => setMapSize(e.target.value)}>{data.rules.mapSizes.map((m) => <option key={m.id} value={m.id}>{cap(m.id)} ({m.width}x{m.height})</option>)}</select></label>
        <label>World <select value={islands ? "islands" : "continents"} onChange={(e) => setIslands(e.target.value === "islands")}><option value="continents">Continents</option><option value="islands">Islands</option></select></label>
        <label>Difficulty <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>{data.difficulties.map((dd) => <option key={dd.id} value={dd.id}>{dd.name}</option>)}</select></label>
        <label>Turns <input type="number" value={turnLimit} min={50} max={500} step={25} onChange={(e) => setTurnLimit(Number(e.target.value))} style={{ width: 70 }} /></label>
        <label>Seed <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} style={{ width: 100 }} /></label>
        <button className="primary" onClick={() => onStart({ faction, mapSize, islands, difficulty, seed, turnLimit })}>Start</button>
        <SoundControl up />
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
        {Object.entries(f.ratings).filter(([, v]) => v).map(([k, v]) => <span key={k} className={(v ?? 0) > 0 ? "good" : "bad"} style={{ marginRight: 10, whiteSpace: "nowrap" }}>{cap(k)} {(v ?? 0) > 0 ? "+" : ""}{v}</span>)}
      </div>
      <div style={{ marginTop: 4 }}>{f.specials.map((s) => <div key={s.hook}><b>{specialName(s.hook)}:</b> <span className="dim">{specialText(s.hook)}</span></div>)}</div>
      <div>Favors {charter(f.favored)}. Hates {charter(f.hated)}.</div>
      {voice(f.id, "greetNeutral") && <div style={{ marginTop: 4, fontStyle: "italic" }}>"{voice(f.id, "greetNeutral")}"</div>}
      {f.leaders[0]?.longevity && <div className="legend">Longevity: {[...new Set(f.leaders.map((l) => l.longevity))].join("; ")}</div>}
    </div>
  );
}
