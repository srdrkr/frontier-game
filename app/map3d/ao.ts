import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Soft shade where things meet: under eaves, between buildings, around feet. Works from the depth of the finished picture. */
export class ContactShade extends Pass {
  private readonly half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private readonly find: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  /** Screen pixels per tile, set by the scene each frame. */
  px = 60;

  constructor(private readonly cam: THREE.OrthographicCamera) {
    super();
    this.find = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: null }, uExtent: { value: new THREE.Vector2() }, uDeep: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uFade: { value: 1 } },
      vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uExtent, uDeep, uTexel; uniform float uFade;
        // The camera has no perspective, so depth is already a distance.
        float far(vec2 uv) { return uDeep.x + texture2D(tDepth, uv).r * (uDeep.y - uDeep.x); }
        // Snapped to pixel centers: a half-size picture otherwise reads right on the line between two pixels.
        vec3 at(vec2 uv) { uv = (floor(uv / uTexel + 0.25) + 0.5) * uTexel; return vec3((uv - 0.5) * uExtent, -far(uv)); }
        void main() {
          vec3 p = at(vUv);
          vec3 l = p - at(vUv - vec2(uTexel.x, 0.0)), r = at(vUv + vec2(uTexel.x, 0.0)) - p;
          vec3 d = p - at(vUv - vec2(0.0, uTexel.y)), u = at(vUv + vec2(0.0, uTexel.y)) - p;
          vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
          vec2 c = mod(gl_FragCoord.xy, 4.0);
          float turn = (floor(c.x) * 4.0 + floor(c.y)) * 2.399 + floor(c.y) * 0.7, sum = 0.0;
          const float R = 0.17;
          for (int i = 0; i < 14; i++) {
            float k = (float(i) + 0.5) / 14.0, a = float(i) * 2.399963 + turn;
            vec2 o = vec2(cos(a), sin(a)) * R * k * sqrt(k) / uExtent;
            vec3 v = at(vUv + o) - p; float q = dot(v, v);
            float f = max(0.0, 1.0 - q / (R * R));
            sum += f * f * max(0.0, dot(v, n) - 0.0022) / (sqrt(q) + 0.004);
          }
          gl_FragColor = vec4(clamp(1.0 - sum / 14.0 * 3.4 * uFade, 0.0, 1.0), p.z, 0.0, 1.0);
        }`,
    });
    this.lay = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tShade: { value: this.half.texture }, tDepth: { value: null }, uDeep: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tColor, tShade, tDepth; uniform vec2 uDeep, uTexel;
        void main() {
          vec4 c = texture2D(tColor, vUv);
          float z = -(uDeep.x + texture2D(tDepth, vUv).r * (uDeep.y - uDeep.x)), sum = 0.0, all = 1e-4;
          for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
            vec2 s = texture2D(tShade, vUv + (vec2(float(x), float(y)) + 0.5) * uTexel).rg;
            float w = exp(-abs(s.g - z) * 26.0); sum += s.r * w; all += w;
          }
          float ao = all > 0.01 ? sum / all : 1.0;
          // Lights shine through their own shade, and shade leans warm instead of going gray.
          ao = mix(ao, 1.0, smoothstep(0.9, 2.2, max(c.r, max(c.g, c.b))));
          gl_FragColor = vec4(c.rgb * pow(vec3(ao), vec3(0.92, 1.04, 1.0)), c.a);
        }`,
    });
  }

  override setSize(w: number, h: number) {
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.find.uniforms.uTexel!.value.set(1 / w, 1 / h);
    this.lay.uniforms.uTexel!.value.set(2 / w, 2 / h);
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const f = this.find.uniforms, l = this.lay.uniforms, c = this.cam;
    f.tDepth!.value = l.tDepth!.value = read.depthTexture;
    f.uExtent!.value.set(c.right - c.left, c.top - c.bottom);
    f.uDeep!.value.set(c.near, c.far); l.uDeep!.value.set(c.near, c.far);
    f.uFade!.value = Math.min(1, Math.max(0, (this.px - 24) / 40));
    l.tColor!.value = read.texture;
    this.quad.material = this.find; renderer.setRenderTarget(this.half); this.quad.render(renderer);
    this.quad.material = this.lay; renderer.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(renderer);
  }

  override dispose() { this.half.dispose(); this.find.dispose(); this.lay.dispose(); this.quad.dispose(); }
}
