import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Ctx, FactionState, Tile, Unit } from "../../src/engine/state";
import { isSea, neighbors, tileAt } from "../../src/engine/state";
import { visibleSet } from "../../src/engine/player";
import { domainOf } from "../../src/engine/movement";
import { isMilitary } from "../../src/engine/settlement";
import { tileYield } from "../../src/engine/yields";
import { factionColor, unitLetter, YIELD_COLORS, type Camera, type MapProps } from "../mapShared";
import { ContactShade } from "./ao";
import { Heightfield, SUB, tileHash } from "./heightfield";
import { settlementModel, type CityLook, settlementTier, VISIBLE_FACILITIES } from "./cities";
import { propModel, TILE_IMPROVEMENTS } from "./props";
import { raftModel, remnantModel, unitKey, unitModel } from "./units";
import { MAX_OWNERS, sharedUniforms, SUN, terrainDepthMaterial, terrainMaterial, skyMap, toyMaterial, waterMaterial, type Shared } from "./shaders";

/** Screen pixels per tile edge at zoom 1. */
export const TILE_PX = 58;
const YAW = Math.PI / 4;
const PITCH = (40 * Math.PI) / 180;
const CHUNK = 10;
const REGION = 14; // tiles per side of a block of scenery that is drawn or skipped together
const DECAL = 20; // painted-line texture pixels per tile

const VIEW = new THREE.Vector3(Math.cos(PITCH) * Math.sin(YAW), Math.sin(PITCH), Math.cos(PITCH) * Math.cos(YAW));

export type MapState = Pick<MapProps, "selectedUnit" | "selectedTile" | "yields">;

interface UnitView { mesh: THREE.Mesh; x: number; z: number; from: THREE.Vector3; to: THREE.Vector3; t: number; key: string; floats: boolean; shape: () => THREE.BufferGeometry; raft?: THREE.Mesh }
interface Label { el: HTMLElement; at: THREE.Vector3; html: string; unit?: number }

/** Draws the world once per visible copy, so the map wraps around in x with no seam. */
class WorldPass extends Pass {
  constructor(private draw: (target: THREE.WebGLRenderTarget) => void) { super(); this.needsSwap = false; }
  override render(_r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) { this.draw(read); }
}

/** The three.js map. React hands it game state; it owns the canvas, the labels and the animation loop. */
export class MapScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly heights: Heightfield;
  /** Set by tests to stop the loop and draw single frames. */
  paused = false;

  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private readonly sun = new THREE.DirectionalLight("#ffdcb0", 3.0);
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly shade: ContactShade;
  private readonly sky: THREE.Texture;
  private readonly labels: HTMLDivElement;
  private readonly u: Shared;
  private readonly W: number;
  private readonly H: number;
  private readonly mats;
  private readonly chunks: { mesh: THREE.Mesh; cx: number; cz: number }[] = [];
  private readonly statics = new THREE.Group();
  private readonly settlements = new Map<number, { mesh: THREE.Mesh; key: string; look: CityLook }>();
  /** Close up, everything uses its detailed model. */
  private near = true;
  private readonly units = new Map<number, UnitView>();
  private readonly geoCache = new Map<string, THREE.BufferGeometry>();
  private readonly labelViews = new Map<string, Label>();
  private readonly bursts: { mesh: THREE.Mesh; t: number; beam?: boolean }[] = [];
  private readonly pips: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly path: THREE.InstancedMesh;
  private readonly fogNow: Uint8Array;
  private readonly fogWant: Uint8Array;
  private readonly fogTex: THREE.DataTexture;
  private readonly tileTex: THREE.DataTexture;
  private readonly ownerTex: THREE.DataTexture;
  private readonly heightTex: THREE.DataTexture;
  private readonly decalCanvas = document.createElement("canvas");
  private readonly decalTex: THREE.CanvasTexture;
  private shapeSig: Int32Array;
  private staticSig = 0;
  private decalSig = 0;
  private fogBusy = false;
  private size = { w: 2, h: 2 };
  private want: Camera = { cx: 0, cy: 0, zoom: 1 };
  private now: Camera = { cx: 0, cy: 0, zoom: 1 };
  private raf = 0;
  private last = 0;
  private activeUntil = 0;
  private slow = 0;
  private tier = 0;
  private clock = 0;
  private selected: number | null = null;
  private readonly marker: THREE.Mesh;

  constructor(private readonly host: HTMLElement, private readonly ctx: Ctx, private readonly me: FactionState) {
    const { map } = ctx.state;
    this.W = map.width; this.H = map.height;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.domElement.style.cssText = "display:block;position:absolute;inset:0";
    host.prepend(this.renderer.domElement);
    this.labels = document.createElement("div");
    this.labels.className = "maplabels";
    host.append(this.labels);

    this.u = sharedUniforms(this.W, this.H);
    this.heights = new Heightfield(map);
    this.shapeSig = this.shapeOf();

    // data textures
    const n = this.W * this.H;
    this.fogNow = new Uint8Array(n * 4); this.fogWant = new Uint8Array(n * 4);
    this.fogTex = this.dataTexture(this.fogNow, this.W, this.H, THREE.LinearFilter);
    this.tileTex = this.dataTexture(new Uint8Array(n * 4), this.W, this.H, THREE.LinearFilter);
    this.ownerTex = this.dataTexture(new Uint8Array(n * 4), this.W, this.H, THREE.NearestFilter);
    this.heightTex = new THREE.DataTexture(new Uint16Array(this.heights.data.length), this.heights.cols, this.heights.rows, THREE.RedFormat, THREE.HalfFloatType);
    this.heightTex.wrapS = THREE.RepeatWrapping;
    this.heightTex.minFilter = this.heightTex.magFilter = THREE.LinearFilter;
    this.uploadHeights();
    this.decalCanvas.width = this.W * DECAL; this.decalCanvas.height = this.H * DECAL;
    this.decalTex = new THREE.CanvasTexture(this.decalCanvas);
    this.decalTex.flipY = false;
    this.decalTex.colorSpace = THREE.NoColorSpace;
    this.decalTex.wrapS = THREE.RepeatWrapping;
    this.decalTex.anisotropy = 4;
    this.u.uFog.value = this.fogTex; this.u.uTiles.value = this.tileTex; this.u.uOwner.value = this.ownerTex;
    this.u.uHeight.value = this.heightTex; this.u.uDecal.value = this.decalTex;
    ctx.state.factions.slice(0, MAX_OWNERS - 1).forEach((f, i) => this.u.uOwnerColor.value[i + 1]!.set(f.def.color));
    this.u.uSelectColor.value.set("#ffffff");

    // materials
    const spent = toyMaterial(this.u); spent.color.setScalar(0.66);
    this.mats = {
      toy: toyMaterial(this.u), spent, plant: toyMaterial(this.u, "plant"), glass: toyMaterial(this.u, "glass"),
      ground: terrainMaterial(this.u), depth: terrainDepthMaterial(this.u), water: waterMaterial(this.u),
    };

    this.sky = skyMap(this.renderer);
    for (const m of [this.mats.toy, this.mats.spent, this.mats.plant, this.mats.glass]) m.envMap = this.sky;

    // light: one low warm sun and a cool sky
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight("#b9d2ff", "#8a6450", 1.95));
    this.scene.background = null;

    this.buildTerrain();
    const water = new THREE.Mesh(new THREE.PlaneGeometry(this.W, this.H + 120).rotateX(-Math.PI / 2).translate(this.W / 2, 0, this.H / 2), this.mats.water);
    water.renderOrder = 1;
    this.scene.add(water, this.statics);
    this.pips = this.buildPips();
    this.path = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.5), depthTest: false, transparent: true }), 256);
    this.path.count = 0; this.path.frustumCulled = false; this.path.renderOrder = 5;
    // a bobbing arrow over the selected unit
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.17, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.5, 1.4), depthTest: false, transparent: true }));
    this.marker.renderOrder = 6; this.marker.visible = false;
    this.scene.add(this.pips, this.path, this.marker);

    // post
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new WorldPass((t) => this.drawWorld(t)));
    this.shade = new ContactShade(this.cam);
    this.composer.addPass(this.shade);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.38, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    for (const c of this.chunks) c.mesh.geometry.dispose();
    for (const g of this.geoCache.values()) g.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    for (const t of [this.fogTex, this.tileTex, this.ownerTex, this.heightTex, this.decalTex]) t.dispose();
    this.sky.dispose(); this.shade.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.remove();
  }

  // ---------------------------------------------------------------- camera

  resize(w: number, h: number) {
    this.size = { w: Math.max(2, w), h: Math.max(2, h) };
    this.renderer.setSize(this.size.w, this.size.h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(this.size.w, this.size.h);
    this.wake();
  }

  /** Moves toward a camera. `jump` skips the glide (drags and the first frame). */
  setCamera(c: Camera, jump = false) {
    const dx = this.wrapDelta(c.cx - this.now.cx);
    this.want = { ...c };
    if (jump || Math.hypot(dx, c.cy - this.now.cy) > 45) this.now = { ...c };
    this.wake();
  }

  private wrapDelta(d: number): number { return d - Math.round(d / this.W) * this.W; }
  private get px() { return TILE_PX * this.now.zoom; }

  private aim(shift: number) {
    const hw = this.size.w / 2 / this.px, hh = this.size.h / 2 / this.px;
    this.cam.left = -hw; this.cam.right = hw; this.cam.top = hh; this.cam.bottom = -hh;
    this.cam.position.set(this.now.cx + shift, 0, this.now.cy).addScaledVector(VIEW, 120);
    this.cam.lookAt(this.now.cx + shift, 0, this.now.cy);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }

  /** Ground covered by the screen, as offsets from the camera target. */
  footprint(): [number, number][] {
    const hw = this.size.w / 2 / this.px, hh = this.size.h / 2 / this.px / Math.sin(PITCH), s = Math.SQRT1_2;
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([r, d]) => [(r * hw + d * hh) * s, (d * hh - r * hw) * s]);
  }

  /** World position under a screen point, following the hills. */
  pick(sx: number, sy: number): { x: number; z: number } {
    this.aim(0);
    const p = new THREE.Vector3((sx / this.size.w) * 2 - 1, 1 - (sy / this.size.h) * 2, 0).unproject(this.cam);
    p.addScaledVector(VIEW, (2.2 - p.y) / VIEW.y);
    for (let i = 0; i < 120 && p.y > this.groundAt(p.x, p.z); i++) p.addScaledVector(VIEW, -0.04);
    return { x: p.x, z: p.z };
  }
  private groundAt(x: number, z: number): number {
    const t = tileAt(this.ctx.state.map, Math.floor(x), Math.floor(z));
    if (!t || !this.me.explored?.[t.y * this.W + t.x]) return 0;
    return Math.max(0, this.heights.at(x, z));
  }
  pickTile(sx: number, sy: number): Tile | null {
    const p = this.pick(sx, sy);
    return p.z < 0 || p.z >= this.H ? null : tileAt(this.ctx.state.map, Math.floor(p.x), Math.floor(p.z));
  }
  /** Ground movement for a screen drag. */
  dragDelta(dx: number, dy: number): { x: number; z: number } {
    const r = dx / this.px, d = dy / this.px / Math.sin(PITCH), s = Math.SQRT1_2;
    return { x: (r + d) * s, z: (d - r) * s };
  }

  setHover(t: { x: number; y: number } | null) { this.u.uHover.value.set(t?.x ?? 0, t?.y ?? 0, t ? 1 : 0); this.wake(); }

  setPath(steps: { x: number; y: number }[] | null, turns = 0) {
    const m = new THREE.Matrix4();
    let n = 0;
    if (steps?.length) {
      let x = steps[0]!.x;
      const pts = steps.map((s) => { x += this.wrapDelta(s.x - x); return new THREE.Vector3(x + 0.5, this.heights.stand(x + 0.5, s.y + 0.5) + 0.12, s.y + 0.5); });
      for (let i = 0; i + 1 < pts.length; i++) for (let k = i ? 0 : 1; k < 3 && n < 255; k++) {
        const q = pts[i]!.clone().lerp(pts[i + 1]!, k / 3);
        q.y = Math.max(q.y, this.heights.stand(q.x, q.z, 0.05) + 0.1);
        this.path.setMatrixAt(n++, m.makeScale(0.6, 0.6, 0.6).setPosition(q));
      }
      const end = pts[pts.length - 1]!;
      this.path.setMatrixAt(n++, m.makeScale(1.5, 1.5, 1.5).setPosition(end));
      this.label("path", `<b>${turns} turn${turns === 1 ? "" : "s"}</b>`, "path", end.clone().setY(end.y + 0.25));
    } else this.dropLabel("path");
    this.path.count = n;
    this.path.instanceMatrix.needsUpdate = true;
    this.wake();
  }

  // ---------------------------------------------------------------- game state

  sync(s: MapState) {
    const { ctx, me } = this;
    const { map } = ctx.state;
    const explored = me.explored ?? [];
    const visible = visibleSet(ctx, me);
    this.syncShape();

    const td = this.tileTex.image.data as Uint8Array, od = this.ownerTex.image.data as Uint8Array;
    const owners = new Map(ctx.state.factions.slice(0, MAX_OWNERS - 1).map((f, i) => [f.id, i + 1]));
    let staticSig = 17, decalSig = 17;
    const mix = (h: number, v: number) => (Math.imul(h, 31) + v) | 0;
    map.tiles.forEach((t, i) => {
      const seen = explored[i] ? 1 : 0;
      this.fogWant[i * 4] = seen * 255; this.fogWant[i * 4 + 1] = visible.has(i) ? 255 : 0;
      td[i * 4] = (t.rainfall / 2) * 255; td[i * 4 + 1] = (t.rockiness / 2) * 255; td[i * 4 + 2] = t.cover === "lattice" ? 255 : 0; td[i * 4 + 3] = 255;
      od[i * 4] = seen && t.owner ? owners.get(t.owner) ?? 0 : 0;
      let imp = t.improvements.length;
      for (const id of t.improvements) for (let k = 4; k < id.length; k++) imp = mix(imp, id.charCodeAt(k));
      decalSig = mix(mix(decalSig, imp), (t.settlement ?? -1) + (t.river ? 5000 : 0));
      staticSig = mix(mix(mix(staticSig, imp), (t.settlement ?? -1)), seen + t.cover.length * 2 + t.feature.length * 32 + t.resource.length * 512 + t.elevation * 8192);
    });
    this.tileTex.needsUpdate = this.ownerTex.needsUpdate = true;
    this.fogBusy = true;
    if (!this.last) this.fogNow.set(this.fogWant);
    if (decalSig !== this.decalSig) { this.decalSig = decalSig; this.paintDecals(); }
    if (staticSig !== this.staticSig) { this.staticSig = staticSig; this.buildStatics(explored); }

    const sel = s.selectedTile;
    this.u.uSelected.value.set(sel?.x ?? 0, sel?.y ?? 0, sel ? 1 : 0);
    this.syncSettlements(explored);
    this.syncUnits(visible, s.selectedUnit);
    this.syncPips(explored, s);
    this.wake();
  }

  /** What each tile's sculpted shape depends on. */
  private shapeOf(): Int32Array {
    return Int32Array.from(this.ctx.state.map.tiles, (t) => (t.elevation + 3) * 8 + t.rockiness * 2 + (t.settlement !== null ? 1 : 0));
  }

  private syncShape() {
    const next = this.shapeOf(), W = this.W;
    let changed = false;
    const dirty = new Set<number>();
    for (let i = 0; i < next.length; i++) {
      if (next[i] === this.shapeSig[i]) continue;
      changed = true;
      const x = i % W, y = Math.floor(i / W);
      this.heights.compute((x - 1) * SUB, (y - 1) * SUB, (x + 2) * SUB, (y + 2) * SUB);
      for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++)
        dirty.add(Math.floor(Math.max(0, Math.min(this.H - 1, y + dy)) / CHUNK) * 1000 + Math.floor((((x + dx) % W) + W) % W / CHUNK));
    }
    if (!changed) return;
    this.shapeSig = next;
    for (const c of this.chunks) if (dirty.has(c.cz * 1000 + c.cx)) this.fillChunk(c.mesh.geometry, c.cx, c.cz);
    this.uploadHeights();
    this.staticSig = 0;
  }

  private uploadHeights() {
    const d = this.heightTex.image.data as unknown as Uint16Array, h = this.heights.data;
    for (let i = 0; i < h.length; i++) d[i] = THREE.DataUtils.toHalfFloat(h[i]!);
    this.heightTex.needsUpdate = true;
  }

  private dataTexture(data: Uint8Array, w: number, h: number, filter: THREE.MagnificationTextureFilter): THREE.DataTexture {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = filter; t.minFilter = filter;
    return t;
  }

  // ---------------------------------------------------------------- terrain

  private buildTerrain() {
    for (let cz = 0; cz * CHUNK < this.H; cz++)
      for (let cx = 0; cx * CHUNK < this.W; cx++) {
        const g = new THREE.BufferGeometry();
        const nx = Math.min(CHUNK, this.W - cx * CHUNK) * SUB, nz = Math.min(CHUNK, this.H - cz * CHUNK) * SUB;
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((nx + 1) * (nz + 1) * 3), 3));
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((nx + 1) * (nz + 1) * 3), 3));
        const idx: number[] = [];
        for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
          const a = z * (nx + 1) + x, b = a + 1, c = a + nx + 1, d = c + 1;
          if ((x + z) % 2) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
        }
        g.setIndex(idx);
        this.fillChunk(g, cx, cz);
        const mesh = new THREE.Mesh(g, this.mats.ground);
        mesh.customDepthMaterial = this.mats.depth;
        mesh.castShadow = mesh.receiveShadow = true;
        this.chunks.push({ mesh, cx, cz });
        this.scene.add(mesh);
      }
  }

  private fillChunk(g: THREE.BufferGeometry, cx: number, cz: number) {
    const nx = Math.min(CHUNK, this.W - cx * CHUNK) * SUB, nz = Math.min(CHUNK, this.H - cz * CHUNK) * SUB;
    const pos = g.getAttribute("position") as THREE.BufferAttribute, nor = g.getAttribute("normal") as THREE.BufferAttribute;
    const { cols, rows, data } = this.heights;
    const h = (c: number, r: number) => data[Math.max(0, Math.min(rows - 1, r)) * cols + (((c % cols) + cols) % cols)]!;
    const n = new THREE.Vector3();
    let i = 0;
    for (let z = 0; z <= nz; z++) for (let x = 0; x <= nx; x++, i++) {
      const c = cx * CHUNK * SUB + x, r = cz * CHUNK * SUB + z;
      pos.setXYZ(i, c / SUB, h(c, r), r / SUB);
      n.set((h(c - 1, r) - h(c + 1, r)) * SUB, 2, (h(c, r - 1) - h(c, r + 1)) * SUB).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    pos.needsUpdate = nor.needsUpdate = true;
    g.computeBoundingSphere();
  }

  /** Rivers (red), roads (green) and fields (blue) as soft strokes; the ground shader sharpens and colors them. */
  private paintDecals() {
    const { map } = this.ctx.state;
    const g = this.decalCanvas.getContext("2d")!;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000"; g.fillRect(0, 0, this.decalCanvas.width, this.decalCanvas.height);
    g.globalCompositeOperation = "lighten";
    g.lineCap = "round"; g.lineJoin = "round";
    const spot = (t: Tile, salt: number, amt: number): [number, number] => [t.x + 0.5 + (tileHash(t.x, t.y, salt) - 0.5) * amt, t.y + 0.5 + (tileHash(t.x, t.y, salt + 1) - 0.5) * amt];
    const stroke = (color: (v: number) => string, width: number, trace: () => void) => {
      for (let i = 1; i <= 6; i++) { g.strokeStyle = color(Math.round((255 * i) / 6)); g.lineWidth = width * DECAL * (1.9 - i * 0.25); g.beginPath(); trace(); g.stroke(); }
    };
    /** Draws a tile's links to its neighbors as one flowing line. */
    const flow = (t: Tile, links: Tile[], salt: number, amt: number, color: (v: number) => string, width: number) => {
      const [cx, cy] = spot(t, salt, amt);
      const mids = links.map((n) => {
        const [nx, ny] = spot(n, salt, amt);
        return [cx + this.wrapDelta(nx - cx) / 2, (cy + ny) / 2] as const;
      });
      for (const off of t.x < 2 ? [0, this.W] : t.x > this.W - 3 ? [0, -this.W] : [0])
        stroke(color, width, () => {
          const X = (v: number) => (v + off) * DECAL, Y = (v: number) => v * DECAL;
          if (mids.length === 2) { g.moveTo(X(mids[0]![0]), Y(mids[0]![1])); g.quadraticCurveTo(X(cx), Y(cy), X(mids[1]![0]), Y(mids[1]![1])); }
          else for (const m of mids) { g.moveTo(X(cx), Y(cy)); g.lineTo(X(m[0]), Y(m[1])); }
          if (!mids.length) { g.moveTo(X(cx - 0.08), Y(cy)); g.lineTo(X(cx + 0.08), Y(cy)); }
        });
    };
    const orth = (a: Tile, b: Tile) => a.x === b.x || a.y === b.y;
    const around = (t: Tile, ok: (n: Tile) => boolean) => {
      const all = neighbors(map, t.x, t.y).filter(ok);
      // A diagonal link is redundant when a side neighbor already joins the two.
      return all.filter((n) => orth(t, n) || !all.some((o) => orth(t, o) && orth(o, n)));
    };
    const roadish = (n: Tile) => n.improvements.includes("imp_road") || n.improvements.includes("imp_rail") || n.settlement !== null;
    for (const t of map.tiles) {
      if (t.river && !isSea(t)) {
        const links = around(t, (n) => n.river && !isSea(n));
        const sea = neighbors(map, t.x, t.y).filter((n) => isSea(n)).sort((a, b) => Number(orth(t, b)) - Number(orth(t, a)))[0];
        if (sea) links.push(sea);
        flow(t, links.slice(0, 3), 40, 0.5, (v) => `rgb(${v},0,0)`, 0.12);
      }
      if (!isSea(t) && (t.improvements.includes("imp_road") || t.improvements.includes("imp_rail"))) flow(t, around(t, roadish), 50, 0.16, (v) => `rgb(0,${v},0)`, 0.085);
      if (t.improvements.includes("imp_farm") || t.improvements.includes("imp_kelp_bed")) {
        for (let i = 1; i <= 4; i++) {
          const m = 0.07 + i * 0.018, v = Math.round((255 * i) / 4);
          g.fillStyle = `rgb(0,0,${v})`; g.beginPath(); g.roundRect((t.x + m) * DECAL, (t.y + m) * DECAL, (1 - 2 * m) * DECAL, (1 - 2 * m) * DECAL, 0.16 * DECAL); g.fill();
        }
      }
    }
    this.decalTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- things that stand still

  private buildStatics(explored: number[]) {
    for (const o of [...this.statics.children]) { this.statics.remove(o); (o as THREE.InstancedMesh).dispose(); }
    const { map } = this.ctx.state;
    const put = new Map<string, { id: string; at: THREE.Matrix4[] }>();
    const e = new THREE.Euler(), q = new THREE.Quaternion();
    const add = (id: string, x: number, z: number, o: { y?: number; rot?: number; tiltX?: number; tiltZ?: number; s?: number; sy?: number; sz?: number } = {}) => {
      const key = `${id}|${Math.floor(x / REGION)}|${Math.floor(z / REGION)}`;
      if (!put.has(key)) put.set(key, { id, at: [] });
      const s = o.s ?? 1;
      q.setFromEuler(e.set(o.tiltX ?? 0, o.rot ?? 0, o.tiltZ ?? 0, "YXZ"));
      put.get(key)!.at.push(new THREE.Matrix4().compose(new THREE.Vector3(x, o.y ?? Math.max(0, this.heights.at(x, z)) - 0.01, z), q, new THREE.Vector3(s, o.sy ?? s, o.sz ?? s)));
    };
    const railish = (n: Tile) => n.improvements.includes("imp_rail");

    map.tiles.forEach((t, i) => {
      if (!explored[i]) return;
      const cx = t.x + 0.5, cz = t.y + 0.5, r = (k: number) => tileHash(t.x, t.y, 100 + k);
      const sea = isSea(t), busy = t.settlement !== null;
      const big = t.improvements.find((id) => id !== "imp_farm" && id !== "imp_road" && id !== "imp_rail" && id !== "imp_enricher" && id !== "imp_kelp_bed" && TILE_IMPROVEMENTS.includes(id));
      if (t.cover === "grove" && !busy) for (let k = 0; k < 11; k++) {
        const x = t.x + 0.08 + r(k) * 0.84, z = t.y + 0.08 + r(k + 20) * 0.84;
        add(`tree${Math.floor(r(k + 80) * 3)}`, x, z, { rot: r(k + 40) * 6, s: 0.85 + r(k + 60) * 0.85 });
      }
      if (!sea && t.rockiness === 2 && !busy && t.cover === "none") for (let k = 0; k < 4; k++) {
        const x = t.x + 0.1 + r(k) * 0.8, z = t.y + 0.1 + r(k + 20) * 0.8;
        add(`rock${k % 2}`, x, z, { rot: r(k + 40) * 6, s: 0.5 + r(k + 60) * 0.9 });
      }
      if (t.cover === "lattice" && !busy) for (let k = 0; k < (sea ? 5 : 8); k++) {
        const x = t.x + 0.06 + r(k) * 0.88, z = t.y + 0.06 + r(k + 20) * 0.88, s = 0.5 + r(k + 60) ** 2 * 1.5;
        add(`shard${k % 3 ? 0 : 1}`, x, z, { rot: r(k + 40) * 6, tiltX: (r(k + 80) - 0.5) * 0.9, tiltZ: (r(k + 90) - 0.5) * 0.9, s, sy: s * (sea ? 0.7 : 1) });
      }
      if (t.resource !== "none") {
        // On a built-up tile the marker moves to the back corner so both stay readable.
        const off = busy ? -0.44 : big || t.feature !== "none" ? -0.28 : 0;
        add(`res_${t.resource}`, cx + off, cz + off, { y: Math.max(0, this.heights.at(cx + off, cz + off)), rot: r(1) * 6, s: busy ? 1 : 1.25 });
      }
      if (t.feature !== "none" && !busy) add(`feat_${t.feature}`, cx, cz, { rot: t.feature === "obelisk" ? 0.4 : r(2) * 6 });
      for (const id of t.improvements) if (TILE_IMPROVEMENTS.includes(id) && !busy) {
        const y = sea ? 0 : this.heights.stand(cx, cz, id === "imp_airstrip" ? 0.4 : 0.2) - 0.03;
        add(id, cx, cz, { s: id === "imp_farm" || id === "imp_kelp_bed" || id === "imp_airstrip" ? 1 : id === "imp_enricher" || id === "imp_collector" ? 1.1 : 1.3, y: id === "imp_farm" ? Math.max(0, this.heights.at(cx + 0.3, cz - 0.3)) : y });
      }
      if (railish(t)) {
        const y0 = this.heights.stand(cx, cz, 0.1);
        add("pylon", cx, cz, { y: y0 });
        for (const n of neighbors(map, t.x, t.y)) if (railish(n) || n.settlement !== null) {
          const dx = this.wrapDelta(n.x - t.x), dz = n.y - t.y;
          const y1 = (y0 + this.heights.stand(n.x + 0.5, n.y + 0.5, 0.1)) / 2, len = Math.hypot(dx, dz) / 2;
          add("rail", cx, cz, { y: y0, rot: Math.atan2(dx, dz), tiltX: -Math.atan2(y1 - y0, len), s: 1, sz: Math.hypot(len, y1 - y0) });
        }
      }
    });
    for (const s of this.ctx.state.settlements) if (s.landmarksHere.length && explored[s.y * this.W + s.x])
      s.landmarksHere.slice(0, 4).forEach((_, k) => { const x = s.x + 0.5 + [0.44, -0.44, 0.44, -0.44][k]!, z = s.y + 0.5 + [-0.44, 0.44, 0.44, -0.44][k]!; add("landmark", x, z, { y: this.heights.stand(x, z, 0.05) }); });

    for (const { id, at } of put.values()) {
      const g = propModel(id, this.near);
      if (!g) continue;
      const mesh = new THREE.InstancedMesh(g, id.startsWith("shard") ? this.mats.glass : id.startsWith("tree") || id === "imp_kelp_bed" ? this.mats.plant : this.mats.toy, at.length);
      at.forEach((m, k) => mesh.setMatrixAt(k, m));
      mesh.name = id;
      mesh.castShadow = mesh.receiveShadow = true;
      this.statics.add(mesh);
    }
  }

  private syncSettlements(explored: number[]) {
    const { ctx, me } = this;
    const alive = new Set<number>();
    const garrison = new Map<number, number>();
    for (const u of ctx.state.units) { const i = u.y * this.W + u.x; if (this.fogWant[i * 4 + 1]) garrison.set(i, (garrison.get(i) ?? 0) + 1); }
    for (const s of ctx.state.settlements) {
      const i = s.y * this.W + s.x;
      if (!explored[i]) continue;
      alive.add(s.id);
      const color = factionColor(ctx, s.owner), tier = settlementTier(s.size);
      const look: CityLook = {
        faction: s.owner, color, tier, walls: s.facilities.includes("fac_perimeter_wall"),
        facilities: VISIBLE_FACILITIES.filter((id) => s.facilities.includes(id)), seat: s.id === ctx.state.factions.find((f) => f.id === s.owner)?.seatId,
      };
      const key = `city|${s.owner}|${tier}|${look.walls}|${look.seat}|${look.facilities!.join()}`;
      let v = this.settlements.get(s.id);
      if (!v || v.key !== key) {
        if (v) this.scene.remove(v.mesh);
        const mesh = new THREE.Mesh(this.cityShape(key, look), this.mats.toy);
        mesh.castShadow = mesh.receiveShadow = true;
        v = { mesh, key, look };
        this.settlements.set(s.id, v);
        this.scene.add(mesh);
      }
      const y = this.heights.stand(s.x + 0.5, s.y + 0.5, 0.3);
      v.mesh.position.set(s.x + 0.5, y, s.y + 0.5);
      v.mesh.scale.setScalar(1.24);
      const mine = s.owner === me.id;
      const idle = mine && s.build.kind === "stockpile" && !s.queue?.length && !s.autoBuild;
      const guard = garrison.get(i) ?? 0;
      this.label(`s${s.id}`, `<span class="sz" style="background:${color}">${s.size}</span><span class="nm">${escapeHtml(s.name)}</span>${guard ? `<span class="gd">▲${guard}</span>` : ""}${s.id === ctx.state.factions.find((f) => f.id === s.owner)?.seatId ? `<span class="st">★</span>` : s.firstSeatOf ? `<span class="st old">★</span>` : ""}${idle ? `<span class="idle">!</span>` : ""}`,
        `city${mine ? " mine" : ""}`, new THREE.Vector3(s.x + 0.5, y, s.y + 0.5), true);
      this.labelViews.get(`s${s.id}`)!.el.style.setProperty("--fc", color);
    }
    for (const [id, v] of this.settlements) if (!alive.has(id)) { this.scene.remove(v.mesh); this.settlements.delete(id); this.dropLabel(`s${id}`); }
  }

  private cityShape(key: string, look: CityLook) { return this.geometry(`${key}|${this.near}`, () => settlementModel(look, this.near)); }

  private raftShape(color: string) { return this.geometry(`raft|${color}|${this.near}`, () => raftModel(color, this.near)); }

  /** Swaps detailed and simple models as the camera pulls back. */
  private setNear(near: boolean) {
    if (near === this.near) return;
    this.near = near;
    for (const v of this.settlements.values()) v.mesh.geometry = this.cityShape(v.key, v.look);
    for (const v of this.units.values()) { v.mesh.geometry = v.shape(); if (v.raft) v.raft.geometry = this.raftShape(v.raft.name); }
    for (const m of this.statics.children as THREE.InstancedMesh[]) m.geometry = propModel(m.name, near)!;
  }

  private geometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoCache.get(key);
    if (!g) { g = make(); this.geoCache.set(key, g); }
    return g;
  }

  // ---------------------------------------------------------------- units

  private syncUnits(visible: Set<number>, selected: number | null) {
    const { ctx, me } = this;
    const byTile = new Map<number, Unit[]>();
    for (const u of ctx.state.units) {
      const i = u.y * this.W + u.x;
      if (u.owner !== me.id && !visible.has(i)) continue;
      const l = byTile.get(i); if (l) l.push(u); else byTile.set(i, [u]);
    }
    const shown = new Set<number>();
    for (const [i, us] of byTile) {
      const t = ctx.state.map.tiles[i]!;
      const sel = us.find((u) => u.id === selected);
      // Units inside a settlement show as a count on its label; only a selected one steps out.
      if (t.settlement !== null && !sel) continue;
      const top = sel ?? us.find((u) => u.owner !== me.id) ?? us.find((u) => u.aboard === undefined && isMilitary(ctx, u.design)) ?? us.find((u) => u.aboard === undefined) ?? us[0]!;
      shown.add(top.id);
      const inside = t.settlement !== null;
      const x = t.x + 0.5 + (inside ? -0.12 : 0), z = t.y + 0.5 + (inside ? 0.64 : 0);
      // Machinery on the tile lifts the figure onto a taller pedestal.
      const built = t.improvements.some((id) => id !== "imp_road" && id !== "imp_rail" && id !== "imp_farm");
      const to = new THREE.Vector3(x, this.heights.stand(x, z, 0.22) + (built && !inside ? 0.16 : 0), z);
      const remnant = top.owner === "remnant", color = factionColor(ctx, top.owner);
      const key = remnant ? `rem|${top.design.frame}` : `${unitKey(top.design)}|${top.owner}`;
      let v = this.units.get(top.id);
      if (v && v.key !== key) { this.scene.remove(v.mesh); this.units.delete(top.id); v = undefined; }
      if (!v) {
        const { design } = top;
        const shape = () => this.geometry(`${key}|${this.near}`, () => (remnant ? remnantModel(design.name, this.near) : unitModel(design, color, this.near)));
        const mesh = new THREE.Mesh(shape(), this.mats.toy);
        mesh.castShadow = true; mesh.receiveShadow = true;
        mesh.position.copy(to); mesh.rotation.y = 0.6;
        mesh.scale.setScalar(remnant ? 1.25 : 1.2);
        this.scene.add(mesh);
        v = { mesh, x: t.x, z: t.y, from: to.clone(), to, t: 1, key, floats: remnant, shape };
        this.units.set(top.id, v);
      } else if (v.x !== t.x || v.z !== t.y || !v.to.equals(to)) {
        const dx = this.wrapDelta(to.x - v.mesh.position.x);
        v.from.copy(v.mesh.position); v.from.x = to.x - dx;
        v.to = to; v.t = 0;
        if (v.x !== t.x || v.z !== t.y) v.mesh.rotation.y = Math.atan2(dx, to.z - v.from.z);
        v.x = t.x; v.z = t.y;
      }
      // Land units ride a raft at sea, unless a ship is carrying them.
      const rafting = isSea(t) && !remnant && domainOf(ctx, top) === "land";
      if (rafting && !v.raft) {
        v.raft = new THREE.Mesh(this.raftShape(color), this.mats.toy);
        v.raft.name = color;
        v.raft.castShadow = v.raft.receiveShadow = true;
        v.mesh.add(v.raft);
      }
      if (v.raft) v.raft.visible = rafting;
      v.mesh.material = remnant ? this.mats.glass : top.owner === me.id && top.movesLeft <= 0 && top.id !== selected ? this.mats.spent : this.mats.toy;
      const hp = top.health / top.maxHealth;
      const bar = hp < 1 ? `<i class="hp"><i style="width:${Math.round(hp * 100)}%;background:${hp > 0.5 ? "#5dff6a" : "#ff7a2f"}"></i></i>` : "";
      this.label(`u${top.id}`, `<span class="lt" style="background:${color}">${unitLetter(ctx, top)}</span>${us.length > 1 ? `<span class="ct">×${us.length}</span>` : ""}${bar}`,
        `unit${us.length > 1 || hp < 1 ? " info" : ""}${top.id === selected ? " sel" : ""}`, to);
      this.labelViews.get(`u${top.id}`)!.unit = top.id;
    }
    for (const [id, v] of this.units) {
      if (shown.has(id)) continue;
      // Gone for good while we were watching: it was destroyed.
      if (!ctx.state.units.some((u) => u.id === id) && visible.has(v.z * this.W + v.x)) this.burst(v.mesh.position, v.floats ? "#a86bff" : "#ff9a3d");
      this.scene.remove(v.mesh); this.units.delete(id); this.dropLabel(`u${id}`);
    }
    this.selected = selected;
  }

  private burst(at: THREE.Vector3, color: string, t = 0) {
    const mesh = new THREE.Mesh(this.geometry("burst", () => new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), transparent: true, depthTest: false }));
    mesh.position.copy(at).setY(at.y + 0.15);
    mesh.renderOrder = 6;
    mesh.visible = t >= 0;
    this.scene.add(mesh);
    this.bursts.push({ mesh, t });
  }

  /** A power lands: a beam from the sky and two rings at each tile, one tile after another. */
  strike(at: { x: number; y: number }[], color: string) {
    const c = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.25);
    [...new Map(at.map((p) => [`${p.x},${p.y}`, p])).values()].slice(0, 40).forEach((p, i) => {
      const x = this.now.cx + this.wrapDelta(p.x + 0.5 - this.now.cx), z = p.y + 0.5, spot = new THREE.Vector3(x, this.heights.stand(x, z), z), wait = -Math.min(1.4, i * 0.11);
      this.burst(spot, color, wait); this.burst(spot, "#ffffff", wait - 0.25);
      const mesh = new THREE.Mesh(this.geometry("beam", () => new THREE.CylinderGeometry(0.16, 0.3, 14, 20, 1, true).translate(0, 7, 0)), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      mesh.position.copy(spot); mesh.visible = false; mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.bursts.push({ mesh, t: wait, beam: true });
    });
    this.wake();
  }

  // ---------------------------------------------------------------- yields

  private buildPips() {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.setIndex(q.index); g.setAttribute("position", q.getAttribute("position"));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uPx: this.u.uPx, uCol: { value: [YIELD_COLORS.nutrients, YIELD_COLORS.materials, YIELD_COLORS.power].map((c) => new THREE.Color(c)) } },
      vertexShader: /* glsl */ `
        attribute vec3 iPos; attribute vec3 iOff; varying vec2 vP; varying float vK;
        void main() {
          vP = position.xy * 2.0; vK = iOff.z;
          vec4 v = viewMatrix * vec4(iPos, 1.0);
          v.xy += iOff.xy * 0.19 + position.xy * 0.21;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying float vK; uniform vec3 uCol[3]; uniform float uPx;
        // Each yield has its own shape as well as its own color: disc, square, triangle.
        float sd(vec2 p) {
          if (vK < 0.5) return length(p) - 0.72;
          if (vK < 1.5) return max(abs(p.x), abs(p.y)) - 0.62;
          p.y += 0.12; return max(abs(p.x) * 0.866 + p.y * 0.5, -p.y) - 0.5;
        }
        void main() {
          float d = sd(vP), aa = 14.0 / uPx;
          float body = 1.0 - smoothstep(-0.2 - aa, -0.2, d), rim = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
          if (rim < 0.01) discard;
          vec3 c = uCol[int(vK + 0.5)] * (1.08 + 0.25 * vP.y);
          gl_FragColor = vec4(mix(vec3(0.004, 0.006, 0.012), c, body), rim * smoothstep(9.0, 16.0, uPx));
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.renderOrder = 4;
    return mesh;
  }

  /** Auto shows yields where a choice hangs on them: worked land, and the ground around a settler or shapers. */
  private syncPips(explored: number[], s: MapState) {
    const { ctx, me } = this;
    const { map } = ctx.state;
    const show = new Set<Tile>();
    if (s.yields === "all") map.tiles.forEach((t, i) => { if (explored[i]) show.add(t); });
    else if (s.yields === "auto") {
      const mine = new Set(ctx.state.settlements.filter((x) => x.owner === me.id).map((x) => x.id));
      for (const t of map.tiles) if (t.workedBy !== null && mine.has(t.workedBy)) show.add(t);
      const u = ctx.state.units.find((x) => x.id === s.selectedUnit && x.owner === me.id);
      const kind = u && ctx.data.payloads.find((p) => p.id === u.design.payload)?.kind;
      if (u && (kind === "settler" || kind === "shapers")) for (const t of [tileAt(map, u.x, u.y)!, ...neighbors(map, u.x, u.y, 2)]) if (explored[t.y * this.W + t.x]) show.add(t);
    }
    const pos: number[] = [], off: number[] = [];
    for (const t of show) {
      if (t.settlement !== null) continue;
      const y = tileYield(ctx, me, t, null);
      const rows = [y.nutrients, y.materials, y.power].map((n, k) => [Math.min(6, n), k] as const).filter(([n]) => n > 0);
      const x = t.x + 0.5, z = t.y + 0.5, h = this.heights.stand(x, z, 0.1);
      rows.forEach(([n, k], r) => {
        for (let i = 0; i < n; i++) { pos.push(x, h, z); off.push(i - (n - 1) / 2, -(r - (rows.length - 1) / 2) - 0.2, k); }
      });
    }
    const g = this.pips.geometry;
    g.setAttribute("iPos", new THREE.InstancedBufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("iOff", new THREE.InstancedBufferAttribute(new Float32Array(off), 3));
    g.instanceCount = pos.length / 3;
    this.pips.visible = pos.length > 0;
  }

  // ---------------------------------------------------------------- labels

  private label(id: string, html: string, cls: string, at: THREE.Vector3, below = false) {
    let l = this.labelViews.get(id);
    if (!l) { l = { el: document.createElement("div"), at, html: "" }; this.labels.append(l.el); this.labelViews.set(id, l); }
    l.at = at;
    if (l.html !== html) { l.html = html; l.el.innerHTML = html; }
    const c = `lb ${cls}${below ? " below" : ""}`;
    if (l.el.className !== c) l.el.className = c;
  }
  private dropLabel(id: string) { this.labelViews.get(id)?.el.remove(); this.labelViews.delete(id); }

  private placeLabels() {
    this.aim(0);
    const v = new THREE.Vector3(), { w, h } = this.size;
    this.labels.classList.toggle("far", this.now.zoom < 0.6);
    this.labels.classList.toggle("tiny", this.now.zoom < 0.55);
    for (const l of this.labelViews.values()) {
      const at = l.unit !== undefined ? this.units.get(l.unit)?.mesh.position ?? l.at : l.at;
      v.set(this.now.cx + this.wrapDelta(at.x - this.now.cx), at.y, at.z).project(this.cam);
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      const on = x > -90 && x < w + 90 && y > -40 && y < h + 40;
      if (!on) { if (l.el.style.display !== "none") l.el.style.display = "none"; continue; }
      const dy = l.el.classList.contains("below") ? this.px * 0.5 : -this.px * (l.unit !== undefined ? 0.72 : 0.2);
      l.el.style.display = "";
      l.el.style.transform = `translate(${x.toFixed(1)}px,${(y + dy).toFixed(1)}px) translate(-50%,${dy > 0 ? "0" : "-100%"})`;
    }
  }

  // ---------------------------------------------------------------- frame

  private wake() { this.activeUntil = performance.now() + 1500; }

  private readonly loop = (ms: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (this.paused || document.hidden) return;
    const dt = ms - this.last;
    // Idle water and shimmer only need half the frames.
    if (ms > this.activeUntil && dt < 30) return;
    if (this.last && dt < 1000 && ms < this.activeUntil) this.watchSpeed(dt);
    this.frame(Math.min(0.1, dt / 1000));
    this.last = ms;
  };

  /** Steps quality down when the machine can't keep up. */
  private watchSpeed(dt: number) {
    this.slow = this.slow * 0.95 + (dt > 42 ? 0.05 : 0);
    if (this.slow < 0.8 || this.tier >= 4) return;
    this.slow = 0; this.tier++;
    if (this.tier === 1) this.renderer.setPixelRatio(1);
    // From step 2 on, setNear keeps the plain models.
    if (this.tier === 2) this.shade.enabled = false;
    if (this.tier === 3) this.bloom.enabled = false;
    if (this.tier === 4) this.sun.castShadow = false;
    this.resize(this.size.w, this.size.h);
  }

  /** Advances animation by `dt` seconds and draws. */
  frame(dt: number) {
    this.clock += dt;
    this.u.uTime.value = this.clock % 3600;
    const k = 1 - Math.exp(-dt * 13);
    this.now.cx += this.wrapDelta(this.want.cx - this.now.cx) * k;
    this.now.cx = ((this.now.cx % this.W) + this.W) % this.W;
    this.now.cy += (this.want.cy - this.now.cy) * k;
    this.now.zoom += (this.want.zoom - this.now.zoom) * k;
    // Two thresholds, so a zoom resting near one doesn't flicker between models.
    this.setNear(this.tier < 2 && this.now.zoom > (this.near ? 0.62 : 0.7));
    this.u.uPx.value = this.px * this.renderer.getPixelRatio() * 0.85;

    if (this.fogBusy) {
      // Newly seen ground clears over about half a second.
      const step = Math.max(6, Math.round(dt * 620));
      let busy = false;
      for (let i = 0; i < this.fogNow.length; i++) {
        const d = this.fogWant[i]! - this.fogNow[i]!;
        if (d) { this.fogNow[i]! += Math.max(-step, Math.min(step, d)); busy = true; }
      }
      this.fogTex.needsUpdate = true;
      this.fogBusy = busy;
    }
    for (const [id, v] of this.units) {
      if (v.t < 1) {
        v.t = Math.min(1, v.t + dt / 0.32);
        const e = v.t * v.t * (3 - 2 * v.t);
        v.mesh.position.lerpVectors(v.from, v.to, e);
        v.mesh.position.y += Math.sin(v.t * Math.PI) * 0.18;
        this.wake();
      } else v.mesh.position.copy(v.to);
      if (v.floats) { v.mesh.position.y += 0.06 + Math.sin(this.clock * 1.7 + id) * 0.05; v.mesh.rotation.y += dt * 0.5; }
    }
    const sel = this.selected !== null ? this.units.get(this.selected) : undefined;
    this.marker.visible = !!sel;
    if (sel) { this.marker.position.copy(sel.mesh.position).setY(sel.mesh.position.y + 1.3 + Math.sin(this.clock * 4) * 0.05); this.marker.rotation.y = this.clock * 1.5; }
    for (const b of [...this.bursts]) {
      b.t += dt / 0.7;
      this.wake();
      if (b.t < 0) continue;
      b.mesh.visible = true;
      if (b.beam) b.mesh.scale.set(1.3 - b.t * 0.9, 1, 1.3 - b.t * 0.9); else b.mesh.scale.setScalar(0.2 + b.t * 0.9);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b.t) * (b.beam ? 0.6 : 1);
      if (b.t >= 1) { this.scene.remove(b.mesh); (b.mesh.material as THREE.Material).dispose(); this.bursts.splice(this.bursts.indexOf(b), 1); }
      this.wake();
    }
    this.shade.px = this.px;
    this.composer.render(dt);
    this.placeLabels();
  }

  /** Triangles and draw calls of the last frame, for performance checks. */
  get stats() { const { calls, triangles } = this.renderer.info.render; return { calls, triangles, tier: this.tier }; }

  private drawWorld(target: THREE.WebGLRenderTarget) {
    const r = this.renderer;
    const reach = Math.max(...this.footprint().map(([x]) => Math.abs(x))) + 3;
    const span = Math.min(60, Math.max(...this.footprint().map(([x, z]) => Math.hypot(x, z))) + 1.5);
    const sc = this.sun.shadow.camera;
    if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix(); }
    r.info.autoReset = false; r.info.reset();
    r.setRenderTarget(target);
    r.setClearColor("#04060d", 1);
    r.clear();
    for (const k of [-1, 0, 1]) {
      const x = this.now.cx + k * this.W;
      if (x + reach < 0 || x - reach > this.W) continue;
      this.aim(k * this.W);
      // Snap the shadow map to whole texels so shadows don't crawl while panning.
      const texel = (span * 2) / this.sun.shadow.mapSize.x;
      this.sun.target.position.set(Math.round(x / texel) * texel, 0, Math.round(this.now.cy / texel) * texel);
      this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 80);
      r.setRenderTarget(target);
      r.render(this.scene, this.cam);
    }
  }
}

function escapeHtml(s: string): string { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!); }
