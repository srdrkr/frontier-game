import { useEffect, useRef, useState } from "react";
import type { Tile } from "../src/engine/state";
import { previewPath } from "../src/engine/player";
import { unitMoves } from "../src/engine/units";
import { MapScene } from "./map3d/scene";
import { MapView2D } from "./MapView2D";
import { has3D, MAX_ZOOM, MIN_ZOOM, type MapProps } from "./mapShared";
import { Minimap } from "./Minimap";

export function MapView(p: MapProps) {
  return has3D() ? <Map3D {...p} /> : <MapView2D {...p} />;
}

function Map3D(p: MapProps) {
  const { ctx, me, camera } = p;
  const { map } = ctx.state;
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MapScene | null>(null);
  const [view, setView] = useState<[number, number][]>([]);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean; button: number } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const s = new MapScene(el, ctx, me);
    scene.current = s;
    (window as unknown as { __map?: MapScene }).__map = s;
    s.setCamera(camera, true);
    const fit = () => { s.resize(el.clientWidth, el.clientHeight); setView(s.footprint()); };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => { ro.disconnect(); s.dispose(); scene.current = null; };
    // A new game brings a new ctx, and with it a new scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, me]);

  useEffect(() => { scene.current?.sync({ selectedUnit: p.selectedUnit, selectedTile: p.selectedTile, yields: p.yields }); }, [ctx, me, p.version, p.selectedUnit, p.selectedTile, p.yields]);
  useEffect(() => {
    const s = scene.current; if (!s) return;
    s.setCamera(camera, !!drag.current?.moved);
    const z = camera.zoom;
    setView((v) => { const f = s.footprint(); return v.length && Math.abs(v[0]![0] - f[0]![0]) < 0.01 ? v : f; });
    const id = window.setTimeout(() => setView(s.footprint()), 350);
    void z;
    return () => window.clearTimeout(id);
  }, [camera]);

  useEffect(() => { if (p.strike) scene.current?.strike(p.strike.at, p.strike.color); }, [p.strike]);

  // route preview for the selected unit
  useEffect(() => {
    const s = scene.current; if (!s) return;
    s.setHover(hover);
    const u = hover && p.selectedUnit !== null ? ctx.state.units.find((v) => v.id === p.selectedUnit && v.owner === me.id) : undefined;
    const path = u && hover && (u.x !== hover.x || u.y !== hover.y) ? previewPath(ctx, u.id, hover.x, hover.y) : null;
    if (u && path?.length) s.setPath([{ x: u.x, y: u.y }, ...path], Math.ceil(path.length / Math.max(1, unitMoves(ctx, u) / 3)));
    else s.setPath(null);
  }, [hover, p.selectedUnit, p.version, ctx, me]);

  const at = (e: { clientX: number; clientY: number }) => { const r = host.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const tileUnder = (e: { clientX: number; clientY: number }): Tile | null => scene.current?.pickTile(...at(e)) ?? null;
  const wrap = (x: number) => ((x % map.width) + map.width) % map.width;
  const clampY = (y: number) => Math.max(0, Math.min(map.height, y));

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, cx: camera.cx, cy: camera.cy, moved: false, button: e.button };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = scene.current, d = drag.current;
    if (!s) return;
    if (d && d.button === 0) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
      if (d.moved) { const g = s.dragDelta(dx, dy); p.setCamera({ ...camera, cx: wrap(d.cx - g.x), cy: clampY(d.cy - g.z) }); return; }
    }
    const t = tileUnder(e);
    if (t?.x !== hover?.x || t?.y !== hover?.y) { setHover(t ? { x: t.x, y: t.y } : null); p.onHover(t); }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const t = tileUnder(e);
    if (t) p.onTileClick(t, { right: e.button === 2, shift: e.shiftKey });
  };
  // Zoom keeps the ground under the pointer in place.
  const onWheel = (e: React.WheelEvent) => {
    const s = scene.current; if (!s) return;
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0016)));
    const [sx, sy] = at(e), r = host.current!;
    const g = s.dragDelta(sx - r.clientWidth / 2, sy - r.clientHeight / 2), k = 1 - camera.zoom / zoom;
    p.setCamera({ cx: wrap(camera.cx + g.x * k), cy: clampY(camera.cy + g.z * k), zoom });
  };

  return (
    <>
      <div ref={host} className="map3d"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onPointerLeave={() => { setHover(null); p.onHover(null); }} onWheel={onWheel}
        onDoubleClick={(e) => { const t = tileUnder(e); if (t) p.onTileDoubleClick(t); }}
        onContextMenu={(e) => e.preventDefault()} />
      <Minimap ctx={ctx} me={me} version={p.version} camera={camera} view={view} onJump={(cx, cy) => p.setCamera({ ...camera, cx: wrap(cx), cy: clampY(cy) })} />
    </>
  );
}
