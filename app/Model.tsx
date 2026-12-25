import { useEffect, useRef } from "react";
import type * as THREE from "three";
import type { Design } from "../src/engine/state";
import { settlementModel, type CityLook } from "./map3d/cities";
import { emblemModel } from "./map3d/emblems";
import { portrait, type Fit } from "./map3d/studio";
import { unitKey, unitModel } from "./map3d/units";

const shapes = new Map<string, THREE.BufferGeometry>();
function shape(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = shapes.get(key);
  if (!g) {
    // Keep a few dozen; screens rarely need more at once.
    if (shapes.size > 60) { const [k, old] = shapes.entries().next().value!; old.dispose(); shapes.delete(k); }
    g = make(); shapes.set(key, g);
  }
  return g;
}

/** A 3D model in a menu. It turns slowly unless `still`. */
function Model({ id, make, fit, still, className }: { id: string; make: () => THREE.BufferGeometry; fit: Fit; still?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const size = () => { const k = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.round(canvas.clientWidth * k); canvas.height = Math.round(canvas.clientHeight * k); };
    size();
    let raf = 0, last = 0;
    const t0 = performance.now();
    const draw = (now: number) => portrait(canvas, shape(id, make), still ? 0 : Math.sin((now - t0) / 5200) * 0.5, now / 1000, fit);
    if (!draw(t0) || still) return;
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (now - last < 32 || document.hidden) return; last = now; draw(now); };
    raf = requestAnimationFrame(loop);
    window.addEventListener("resize", size);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", size); };
    // The id names everything the shape depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, still, fit.half, fit.y]);
  return <canvas ref={ref} className={`model ${className ?? ""}`} />;
}

const FIGURE: Fit = { half: 0.45, y: 0.17 };
export function UnitPortrait({ design, color, still, className }: { design: Design; color: string; still?: boolean; className?: string }) {
  return <Model id={`u|${unitKey(design)}|${color}`} make={() => unitModel(design, color)} fit={FIGURE} still={still} className={className} />;
}
export function CityPortrait({ look, half = 0.52, y = 0.2, className }: { look: CityLook; half?: number; y?: number; className?: string }) {
  return <Model id={`c|${JSON.stringify(look)}`} make={() => settlementModel(look)} fit={{ half, y }} className={className} />;
}
/** A research path's emblem, with `level` of its four breakthroughs in place. */
export function Emblem({ path, level, color, still, className }: { path: string; level: number; color: string; still?: boolean; className?: string }) {
  return <Model id={`e|${path}|${level}`} make={() => emblemModel(path, level, color)} fit={EMBLEM} still={still} className={className} />;
}
const EMBLEM: Fit = { half: 0.4, y: 0.27 };
