import * as THREE from "three";
import { SUB } from "./heightfield";

export const MAX_OWNERS = 12;
export const SUN = new THREE.Vector3(-0.16, 0.6, 0.78).normalize();

/** Values every map material reads. One object, shared by reference. */
export function sharedUniforms(width: number, height: number) {
  return {
    uTime: { value: 0 },
    uSize: { value: new THREE.Vector2(width, height) },
    uFog: { value: null as THREE.Texture | null },
    uTiles: { value: null as THREE.Texture | null },
    uOwner: { value: null as THREE.Texture | null },
    uHeight: { value: null as THREE.Texture | null },
    uDecal: { value: null as THREE.Texture | null },
    uOwnerColor: { value: Array.from({ length: MAX_OWNERS }, () => new THREE.Color("#888")) },
    uHover: { value: new THREE.Vector3(0, 0, 0) },
    uSelected: { value: new THREE.Vector3(0, 0, 0) },
    uSelectColor: { value: new THREE.Color("#ffffff") },
    /** Screen pixels per tile: thin lines fade out when zoomed away. */
    uPx: { value: 60 },
    uSun: { value: SUN },
  };
}
export type Shared = ReturnType<typeof sharedUniforms>;

const COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uSize;
uniform sampler2D uFog;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Value noise that repeats around the world. f must make uSize.x * f a whole number.
float vn(vec2 w, float f, vec2 off) {
  vec2 p = w * f + off; vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u);
  float per = uSize.x * f;
  float a = mod(i.x, per), b = mod(i.x + 1.0, per);
  return mix(mix(h21(vec2(a, i.y)), h21(vec2(b, i.y)), u.x), mix(h21(vec2(a, i.y + 1.0)), h21(vec2(b, i.y + 1.0)), u.x), u.y);
}
// Fine grain, turned off-axis so its cells don't line up into a weave.
float grain(vec2 w, float f) {
  vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * w * f; p += 0.35 * sin(p.yx * 1.7); vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + 1.0), u.x), u.y);
}
vec2 fowAt(vec2 w) {
  if (w.y < 0.0 || w.y > uSize.y) return vec2(0.0);
  return texture2D(uFog, w / uSize).rg;
}
// Unexplored ground: a dark survey chart with drifting mist.
vec3 voidColor(vec2 w) {
  float m = vn(w, 0.5, vec2(uTime * 0.03, 0.0)) * 0.6 + vn(w, 1.0, vec2(-uTime * 0.04, uTime * 0.02)) * 0.4;
  vec3 c = mix(vec3(0.0055, 0.0075, 0.016), vec3(0.018, 0.024, 0.046), m);
  vec2 g = 0.5 - abs(fract(w) - 0.5);
  float mark = (1.0 - smoothstep(0.008, 0.022, min(g.x, g.y))) * (1.0 - smoothstep(0.05, 0.08, max(g.x, g.y)));
  return c + mark * vec3(0.022, 0.034, 0.062);
}
// keep: how much of its color a thing holds on to when out of sight.
vec3 applyFow(vec3 c, vec2 w, float keep) {
  vec2 f = fowAt(w);
  float vis = smoothstep(0.15, 0.85, f.g);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(mix(vec3(l), c, 0.72 + keep * 0.23) * mix(vec3(0.56, 0.62, 0.74), vec3(0.86, 0.88, 0.94), keep), c, vis);
  float seen = smoothstep(0.38, 0.62, f.r + (vn(w, 3.0, vec2(0.0)) - 0.5) * 0.3 * step(f.r, 0.98));
  return mix(voidColor(w), c, seen);
}
`;

/** Borders, selection and grid lines painted onto ground and water alike. */
const OVERLAY = /* glsl */ `
uniform sampler2D uOwner;
uniform vec3 uOwnerColor[${MAX_OWNERS}];
uniform vec3 uHover;
uniform vec3 uSelected;
uniform vec3 uSelectColor;
uniform float uPx;
int ownerAt(ivec2 t) {
  if (t.y < 0 || t.y >= int(uSize.y)) return 0;
  int w = int(uSize.x);
  t.x = (t.x % w + w) % w;
  return int(texelFetch(uOwner, t, 0).r * 255.0 + 0.5);
}
float tileFrame(vec2 w, vec3 at, float inset, float width) {
  vec2 d = abs(w - (at.xy + 0.5)); d.x = min(d.x, uSize.x - d.x);
  vec2 q = d - (0.5 - inset - 0.1);
  float s = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.1;
  float aa = 1.2 / uPx;
  return at.z * (1.0 - smoothstep(width, width + aa, abs(s)));
}
vec3 overlay(vec3 c, vec2 w, out vec3 glow) {
  glow = vec3(0.0);
  ivec2 t = ivec2(floor(w));
  vec2 f = fract(w);
  vec2 e = min(f, 1.0 - f);
  float grid = (1.0 - smoothstep(0.0, 1.4 / uPx, min(e.x, e.y))) * smoothstep(26.0, 70.0, uPx);
  c = mix(c, c * 0.72, grid * 0.55);
  int me = ownerAt(t);
  if (me > 0) {
    float d = 1.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      if (ownerAt(t + ivec2(x, y)) == me) continue;
      vec2 lo = vec2(float(x), float(y));
      vec2 q = max(max(lo - f, f - lo - 1.0), 0.0);
      d = min(d, length(q));
    }
    vec3 oc = uOwnerColor[me];
    float aa = 1.2 / uPx;
    float w0 = max(0.055, 1.6 / uPx);
    float line = smoothstep(0.03 - aa, 0.03, d) * (1.0 - smoothstep(0.03 + w0, 0.03 + w0 + aa, d));
    float fade = exp(-d * 5.0) * 0.34 + 0.035;
    c = mix(c, oc * (0.35 + dot(c, vec3(0.6))), fade);
    c = mix(c, oc, line);
    glow += oc * line * 0.55;
  }
  float hov = tileFrame(w, uHover, 0.05, 0.018);
  c = mix(c, vec3(1.0), hov * 0.7);
  float pulse = 0.75 + 0.25 * sin(uTime * 4.0);
  float sel = tileFrame(w, uSelected, 0.02, 0.022);
  c = mix(c, uSelectColor, sel); glow += uSelectColor * sel * pulse * 0.25;
  return c;
}
`;

const WORLD_VARY = /* glsl */ `
varying vec2 vWXZ;
varying float vWY;
`;
const WORLD_SET = /* glsl */ `
{
  vec4 wp_ = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wp_ = instanceMatrix * wp_;
  #endif
  wp_ = modelMatrix * wp_;
  vWXZ = wp_.xz; vWY = wp_.y;
}
`;

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];
const bind = (s: Shader, u: Shared) => { for (const [k, v] of Object.entries(u)) s.uniforms[k] = v; };

/** Lit windows, worked out per pixel from the `win` attribute: cell coordinates, then shape * 8 + light color + a random fraction. */
const WINDOWS = /* glsl */ `
varying vec3 vWin; varying vec3 vObj; varying vec3 vObjN; varying vec3 vSurf;
float gWin; vec3 gWinLight;
/** Seams between plates, and a slightly different tone for each plate. */
void panels(inout vec3 c) {
  if (vSurf.z < 0.05 || vWin.z > 0.5) return;
  vec3 a = abs(vObjN), w = fwidth(vObj);
  float px = max(w.x, max(w.y, w.z)), size = floor(vSurf.z), k = 1.0 + size * 0.75;
  float show = fract(vSurf.z) * 1.1 * (1.0 - smoothstep(0.0025, 0.008, px));
  if (show < 0.01) return;
  vec2 cell = vec2(0.074, 0.046) * k;
  vec2 p = (a.y > 0.62 ? vObj.xz : a.x > a.z ? vObj.zy : vObj.xy) / cell + 0.31;
  float row = floor(p.y); p.x += h21(vec2(row, 7.0)) * 3.0;
  vec2 id = vec2(floor(p.x), row), f = fract(p), e = floor(p + 0.5);
  vec2 d = min(f, 1.0 - f) * cell;
  // Some plates run on into the next, so the seams never look like brickwork.
  if (h21(vec2(e.x, row + 11.0)) < 0.42) { d.x = 1.0; id.x = e.x; }
  if (h21(vec2(id.x + 5.0, e.y)) < 0.3) d.y = 1.0;
  float seam = 1.0 - smoothstep(0.0005, 0.001 + px, min(d.x, d.y));
  c *= 1.0 + show * ((h21(id + 3.0) - 0.5) * 0.12 - seam * 0.36);
}
void windows(inout vec3 c) {
  gWin = 0.0; gWinLight = vec3(0.0);
  if (vWin.z < 0.5) return;
  float code = floor(vWin.z), seed = fract(vWin.z), kind = floor(code / 8.0), hue = code - kind * 8.0;
  vec2 fill = kind < 0.5 ? vec2(0.56, 0.54) : kind < 1.5 ? vec2(0.90, 0.42) : vec2(0.46, 0.90);
  vec2 id = floor(vWin.xy), f = abs(fract(vWin.xy) - 0.5) * 2.0, aa = fwidth(vWin.xy) * 1.4;
  vec2 m = 1.0 - smoothstep(fill - aa, fill + aa, f);
  // Too small to tell apart: fade to the average.
  float far = smoothstep(0.45, 1.1, max(aa.x, aa.y));
  float mask = mix(m.x * m.y, fill.x * fill.y, far);
  float r = h21(id + seed * 131.0);
  float on = step(0.34, fract(r + floor(uTime * 0.09 + r * 9.0) * 0.137));
  on = mix(on * (0.55 + 0.75 * h21(id.yx + seed * 57.0)), 0.6, far);
  vec3 light = hue < 1.5 ? vec3(1.0, 0.62, 0.26) : hue < 2.5 ? vec3(0.36, 0.86, 1.0) : hue < 3.5 ? vec3(0.08, 0.72, 0.42) : hue < 4.5 ? vec3(0.92, 0.95, 1.0) : hue < 5.5 ? vec3(0.22, 0.52, 1.0) : vec3(1.0, 0.80, 0.22);
  // Sunk into the wall: shaded under the lintel, with a pale sill below. Floors are marked by a thin line.
  vec2 g = fract(vWin.xy);
  float near = 1.0 - far, sill = smoothstep(0.5 - fill.y * 0.5 - 0.13, 0.5 - fill.y * 0.5 - 0.02, g.y) * (1.0 - m.y) * step(g.y, 0.5) * m.x;
  c *= 1.0 + near * (0.28 * sill - 0.16 * (1.0 - smoothstep(0.0, 0.05 + aa.y, min(g.y, 1.0 - g.y))));
  // Dark panes are tinted glass in the hue of the city's lights.
  c = mix(c, c * 0.05 + light * light * 0.075 + vec3(0.012, 0.02, 0.04), mask * 0.94);
  float lintel = smoothstep(0.5 + fill.y * 0.5 - 0.16, 0.5 + fill.y * 0.5, g.y) * near;
  c *= 1.0 - 0.6 * lintel * mask;
  gWin = mask; gWinLight = light * on * mask * (1.0 - 0.45 * lintel);
}
`;

const SPIN = /* glsl */ `
attribute vec4 spin;
vec3 spun(vec3 p, bool point) {
  if (spin.x == 0.0) return p;
  float drift = sin(uTime * 1.7 + modelMatrix[3].x * 1.9 + modelMatrix[3].z * 2.7);
  if (spin.x > 150.0) return point ? p + vec3(0.0, drift * spin.z, 0.0) : p;
  bool wheel = spin.x > 50.0;
  float a = uTime * (wheel ? spin.x - 100.0 : spin.x), c = cos(a), s = sin(a);
  vec3 o = point ? vec3(spin.y, wheel ? spin.z : 0.0, wheel ? 0.0 : spin.w) : vec3(0.0); p -= o;
  p = wheel ? vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z) : vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  if (point) o.y += drift * (wheel ? spin.w : spin.z);
  return p + o;
}
`;

/** The sky that metal and glass reflect: cool overhead, warm at the horizon, with bright panels that slide along curves. */
export function skyMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uSun: { value: SUN } },
    vertexShader: "varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uSun;
      void main() {
        vec3 d = normalize(vD);
        vec3 c = mix(vec3(1.0, 0.80, 0.58), vec3(0.30, 0.50, 0.95), smoothstep(0.0, 0.55, d.y));
        c = mix(c, vec3(0.20, 0.13, 0.09), smoothstep(0.05, -0.12, d.y));
        // a long cloud bank and two light panels
        c += vec3(0.9, 0.95, 1.0) * smoothstep(0.10, 0.0, abs(d.y - 0.62 - 0.10 * d.x)) * 1.1;
        c += vec3(1.0, 0.86, 0.66) * smoothstep(0.93, 0.985, dot(d, uSun)) * 9.0;
        c += vec3(0.7, 0.86, 1.0) * smoothstep(0.90, 0.95, dot(d, normalize(vec3(0.9, 0.35, -0.3)))) * 1.8;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const scene = new THREE.Scene(); scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer), map = pmrem.fromScene(scene, 0, 0.1, 20).texture;
  pmrem.dispose(); sky.geometry.dispose(); sky.material.dispose();
  return map;
}

/** Painted-miniature material: vertex colors, glowing lights, lit windows and turning parts. */
export function toyMaterial(u: Shared, kind: "toy" | "plant" | "glass" = "toy"): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: kind === "plant" ? 0.35 : 0.8 });
  m.onBeforeCompile = (s) => {
    bind(s, u);
    s.vertexShader = `attribute float glow; attribute vec3 win; attribute vec3 surf; varying float vGlow; varying vec3 vWin; varying vec3 vObj; varying vec3 vObjN; varying vec3 vSurf; uniform float uTime;\n${WORLD_VARY}${SPIN}` + s.vertexShader
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\nobjectNormal = spun(objectNormal, false);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed = spun(transformed, true);
        vGlow = glow; vWin = win; vObj = position; vObjN = normal; vSurf = surf;
        // Lights marked to blink do so out of step with each other.
        if (glow > 9.5) vGlow = (glow - 10.0) * smoothstep(0.1, 0.6, sin(uTime * 2.6 + dot(floor(position * 9.0), vec3(1.7, 2.9, 4.3))));
        ${kind === "plant" ? `
        #ifdef USE_INSTANCING
        float ph_ = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
        transformed.x += sin(uTime * 1.3 + ph_) * 0.05 * position.y;
        transformed.z += cos(uTime * 1.1 + ph_) * 0.04 * position.y;
        #endif` : ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD_SET}`);
    s.fragmentShader = `varying float vGlow;\n${WORLD_VARY}${COMMON}${WINDOWS}` + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        // Brushwork: faint wear so large faces are never one flat tone.
        diffuseColor.rgb *= 0.92 + 0.16 * grain(vObj.xz + vObj.yy * vec2(0.83, 1.27), 26.0);
        panels(diffuseColor.rgb);
        windows(diffuseColor.rgb);`)
      // The sky is for reflections. Its soft light stays low, so painted colors keep the tone set by the lamps.
      .replace("#include <lights_fragment_maps>", `vec3 lamps_ = irradiance;\n#include <lights_fragment_maps>\nirradiance = mix(lamps_, irradiance, 0.12);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(${kind === "glass" ? "0.16" : "vSurf.x"}, 0.07, gWin);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\nmetalnessFactor = ${kind === "glass" ? "0.1" : "mix(vSurf.y, 0.35, gWin)"};`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vGlow + gWinLight * 1.15;
        ${kind === "glass" ? `
        // The Remnant is the only thing on Tessera that shimmers.
        float fres_ = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 1.6);
        float hue_ = fres_ * 3.2 + vWY * 3.0 + dot(vWXZ, vec2(0.55, 0.4)) + uTime * 0.35;
        vec3 irid_ = 0.5 + 0.5 * cos(hue_ + vec3(0.6, 2.4, 0.0));
        irid_ = mix(vec3(0.16, 0.8, 0.95), vec3(0.62, 0.2, 1.0), irid_.x) + vec3(0.25, 0.0, 0.12) * irid_.y;
        diffuseColor.rgb = mix(diffuseColor.rgb, irid_ * 0.55, 0.65);
        float pulse_ = 0.55 + 0.45 * sin(uTime * 1.1 + dot(vWXZ, vec2(0.9, 1.3)));
        totalEmissiveRadiance += irid_ * (0.16 + fres_ * 0.75 + pulse_ * 0.14);` : ""}`)
      .replace("#include <opaque_fragment>", `
        ${kind === "toy" ? `// A cool edge light lifts figures off the ground.
        float rim_ = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * vec3(0.55, 0.72, 1.0) * rim_ * 0.7;` : ""}
        outgoingLight = applyFow(outgoingLight, vWXZ, ${kind === "toy" ? "1.0" : "0.2"});\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `fi-${kind}`;
  return m;
}

const FLATTEN = /* glsl */ `
  float seen_ = position.z < 0.0 || position.z > uSize.y ? 0.0 : smoothstep(0.3, 0.75, texture2D(uFog, position.xz / uSize).r);
`;

/** The ground: painted from smooth tile data, so terraforming only has to update a texture. */
export function terrainMaterial(u: Shared): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    bind(s, u);
    s.vertexShader = `uniform sampler2D uFog; uniform vec2 uSize; ${WORLD_VARY} varying vec3 vWN;
` + s.vertexShader
      .replace("#include <beginnormal_vertex>", `${FLATTEN}\nvec3 objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), normal, seen_)); vWN = objectNormal;`)
      .replace("#include <begin_vertex>", `vec3 transformed = position; transformed.y = mix(-0.4, transformed.y, seen_);`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD_SET}`);
    s.fragmentShader = `${WORLD_VARY} varying vec3 vWN; uniform sampler2D uTiles; uniform sampler2D uDecal;${COMMON}${OVERLAY}
      vec3 gGlow; float gRiver;
      vec3 ground(vec2 w, float y, vec3 n) {
        // Blend tile data along wandering edges so biomes don't read as squares.
        float a = vn(w, 2.0, vec2(3.7, 1.1)), b = vn(w, 2.0, vec2(9.2, 5.4));
        float fine = grain(w, 8.0), grit = grain(w, 21.0);
        vec2 warp = (vec2(a, b) - 0.5) * 0.7 + (vec2(fine, vn(w, 9.0, vec2(7.0))) - 0.5) * 0.18;
        vec4 d = texture2D(uTiles, (w + warp) / uSize);
        float wet = clamp(d.r + (fine - 0.5) * 0.16, 0.0, 1.0);
        vec3 arid = mix(vec3(0.545, 0.265, 0.115), vec3(0.72, 0.42, 0.19), a);
        vec3 mid = mix(vec3(0.44, 0.345, 0.13), vec3(0.52, 0.45, 0.19), b);
        vec3 lush = mix(vec3(0.10, 0.235, 0.115), vec3(0.20, 0.35, 0.13), a);
        vec3 c = mix(mix(arid, mid, smoothstep(0.12, 0.42, wet)), lush, smoothstep(0.55, 0.85, wet));
        // Bare rock on slopes and rugged tiles, banded like sediment.
        float slope = 1.0 - n.y;
        float rock = clamp(smoothstep(0.10, 0.34, slope + (fine - 0.5) * 0.12) + smoothstep(0.55, 1.0, d.g) * 0.45, 0.0, 1.0);
        float band = 0.5 + 0.5 * sin(y * 46.0 + a * 5.0);
        vec3 stone = mix(vec3(0.20, 0.165, 0.175), vec3(0.40, 0.29, 0.235), band * 0.6 + grit * 0.4);
        c = mix(c, stone, rock * 0.88);
        c = mix(c, vec3(0.70, 0.64, 0.58), smoothstep(1.05, 1.45, y + (fine - 0.5) * 0.25) * (1.0 - rock * 0.35));
        // Shoreline sand.
        c = mix(c, vec3(0.80, 0.62, 0.38), (1.0 - smoothstep(0.03, 0.11, y + (fine - 0.5) * 0.05)) * (1.0 - rock * 0.6));
        c *= 0.86 + 0.20 * grit + 0.10 * fine;
        // Lattice: dark glass plates with lit seams.
        float lat = smoothstep(0.42, 0.62, d.b + (fine - 0.5) * 0.25);
        if (lat > 0.0) {
          vec2 q = w * 4.0; vec2 iq = floor(q); float d1 = 9.0, d2 = 9.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 cell = iq + vec2(float(i), float(j)); vec2 id = vec2(mod(cell.x, uSize.x * 4.0), cell.y);
            vec2 pt = cell + vec2(h21(id), h21(id + 17.0)); float dd = length(q - pt);
            if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
          }
          float seam = 1.0 - smoothstep(0.02, 0.13, d2 - d1);
          float shim = 0.5 + 0.5 * sin(uTime * 0.8 + dot(w, vec2(1.1, 0.7)) + a * 6.0);
          vec3 glass = mix(vec3(0.050, 0.10, 0.17), vec3(0.12, 0.055, 0.21), shim);
          c = mix(c, glass, lat * 0.92);
          gGlow += mix(vec3(0.10, 0.75, 0.95), vec3(0.60, 0.18, 1.0), shim) * seam * lat * 0.55;
        }
        return c;
      }
` + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        gGlow = vec3(0.0);
        vec3 wn_ = normalize(vWN);
        diffuseColor.rgb = ground(vWXZ, vWY, wn_);
        vec3 dec_ = texture2D(uDecal, vWXZ / uSize).rgb;
        float aa_ = clamp(6.0 / uPx, 0.05, 0.3);
        // Crop rows.
        float field_ = smoothstep(0.5 - aa_, 0.5 + aa_, dec_.b);
        float row_ = smoothstep(-0.35, 0.35, sin((vWXZ.x + vWXZ.y * 0.15) * 62.832));
        row_ = mix(0.55, row_, smoothstep(24.0, 60.0, uPx));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.25, 0.17, 0.06), vec3(0.26, 0.68, 0.08), row_), field_ * 0.95);
        // Roads.
        float road_ = smoothstep(0.42 - aa_, 0.42 + aa_, dec_.g);
        float edge_ = road_ * (1.0 - smoothstep(0.55, 0.8, dec_.g));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.50, 0.37), road_ * 0.95);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.16, 0.12), edge_ * 0.6);
        // Rivers.
        gRiver = smoothstep(0.45 - aa_, 0.45 + aa_, dec_.r) * smoothstep(-0.02, 0.03, vWY);
        float flow_ = vn(vWXZ, 7.0, vec2(uTime * 0.5, -uTime * 0.7));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.30, 0.52), vec3(0.16, 0.62, 0.78), flow_), gRiver);
        float bank_ = smoothstep(0.2, 0.45, dec_.r) * (1.0 - gRiver);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.27, 0.10), bank_ * 0.55);
        vec3 og_; diffuseColor.rgb = overlay(diffuseColor.rgb, vWXZ, og_); gGlow += og_;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, gRiver);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec2 e_ = vec2(0.03, 0.0);
          float k_ = grain(vWXZ, 8.0) + 0.45 * grain(vWXZ, 21.0);
          vec2 g_ = vec2(grain(vWXZ + e_, 8.0) + 0.45 * grain(vWXZ + e_, 21.0) - k_, grain(vWXZ + e_.yx, 8.0) + 0.45 * grain(vWXZ + e_.yx, 21.0) - k_);
          normal = normalize(normal + (viewMatrix * vec4(-g_.x, 0.0, -g_.y, 0.0)).xyz * 0.9 * smoothstep(20.0, 60.0, uPx));
        }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;`)
      .replace("#include <opaque_fragment>", `outgoingLight = applyFow(outgoingLight, vWXZ, 0.0);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "fi-terrain";
  return m;
}

/** Shadow pass for the ground: unexplored hills must not cast shadows that give them away. */
export function terrainDepthMaterial(u: Shared): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    bind(s, u);
    s.vertexShader = `uniform sampler2D uFog; uniform vec2 uSize;\n` + s.vertexShader
      .replace("#include <begin_vertex>", `${FLATTEN}\nvec3 transformed = position; transformed.y = mix(-0.4, transformed.y, seen_);`);
  };
  m.customProgramCacheKey = () => "fi-terrain-depth";
  return m;
}

export function waterMaterial(u: Shared): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: u as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `
      varying vec2 vWXZ; varying vec3 vDir;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); vWXZ = w.xz;
        vDir = normalize((inverse(viewMatrix) * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vWXZ; varying vec3 vDir;
      uniform sampler2D uHeight; uniform sampler2D uTiles; uniform sampler2D uDecal; uniform vec3 uSun;
      ${COMMON}${OVERLAY}
      float wave(vec2 w) {
        // Bend the grid so the swell never shows its cells.
        w += vec2(sin(w.y * 4.3 + uTime * 0.5), sin(w.x * 6.2832 + w.y * 2.1 - uTime * 0.4)) * 0.09;
        w += vec2(sin(w.y * 11.0 + w.x * 6.2832), cos(w.x * 12.5664 - w.y * 7.0)) * 0.03;
        return vn(w, 1.5, vec2(uTime * 0.16, uTime * 0.09)) + 0.55 * vn(w, 3.5, vec2(-uTime * 0.24, uTime * 0.2)) + 0.16 * vn(w, 8.0, vec2(uTime * 0.5, uTime * 0.35));
      }
      void main() {
        vec2 w = vWXZ;
        vec2 huv = vec2((w.x * ${SUB}.0 + 0.5) / (uSize.x * ${SUB}.0), (w.y * ${SUB}.0 + 0.5) / (uSize.y * ${SUB}.0 + 1.0));
        float depth = max(0.0, -texture2D(uHeight, huv).r);
        float k = wave(w); vec2 e = vec2(0.05, 0.0);
        vec3 n = normalize(vec3(k - wave(w + e), 0.42, k - wave(w + e.yx)));
        float soft = depth + (k - 0.9) * 0.05;
        vec3 c = mix(vec3(0.20, 0.66, 0.62), vec3(0.025, 0.33, 0.42), smoothstep(0.0, 0.2, soft));
        c = mix(c, vec3(0.012, 0.145, 0.275), smoothstep(0.2, 0.55, soft));
        c = mix(c, vec3(0.007, 0.055, 0.145), smoothstep(0.55, 0.95, soft));
        float dif = clamp(dot(n, uSun), 0.0, 1.0);
        c *= 0.62 + 0.62 * dif;
        float spec = pow(clamp(dot(reflect(-uSun, n), vDir), 0.0, 1.0), 70.0);
        c += vec3(1.0, 0.86, 0.62) * spec * 0.85;
        // Surf: rings that roll in toward the shore.
        float shore = 1.0 - smoothstep(0.0, 0.15, depth);
        float ring = smoothstep(0.55, 0.95, sin(depth * 62.0 + uTime * 1.2 + vn(w, 2.0, vec2(0.0)) * 5.0) * 0.5 + 0.5);
        float foam = shore * ring * (0.35 + 0.65 * vn(w, 9.0, vec2(uTime * 0.2, 0.0))) + (1.0 - smoothstep(0.0, 0.028, depth)) * 0.75;
        c = mix(c, vec3(0.92, 0.95, 0.90), clamp(foam, 0.0, 1.0) * 0.75);
        // Sea lattice glows from below.
        float lat = smoothstep(0.42, 0.7, texture2D(uTiles, (w + (vec2(vn(w, 2.0, vec2(3.7, 1.1)), vn(w, 2.0, vec2(9.2, 5.4))) - 0.5) * 0.7) / uSize).b) * step(0.02, depth);
        float shim = 0.5 + 0.5 * sin(uTime * 0.8 + dot(w, vec2(1.1, 0.7)));
        c = mix(c, mix(vec3(0.06, 0.42, 0.58), vec3(0.30, 0.10, 0.55), shim), lat * 0.7);
        // Kelp rows.
        float kelp = smoothstep(0.35, 0.65, texture2D(uDecal, w / uSize).b) * smoothstep(-0.2, 0.3, sin((w.x + sin(w.y * 9.0 + uTime) * 0.03) * 50.265));
        c = mix(c, vec3(0.18, 0.60, 0.10), kelp * 0.85);
        vec3 glow; c = overlay(c, w, glow); c += glow;
        float a = mix(0.72, 0.985, smoothstep(0.0, 0.22, depth));
        a = max(a, clamp(foam, 0.0, 1.0));
        float seen = smoothstep(0.38, 0.62, fowAt(w).r);
        gl_FragColor = vec4(applyFow(c, w, 0.0), mix(1.0, a, seen));
      }`,
  });
}
