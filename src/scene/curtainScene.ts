import * as THREE from "three";
import { gsap } from "../motion/gsap";
import { GLSL_NOISE, type Quality } from "./gl";
import { createRenderer } from "./glThree";

/**
 * Silk curtains for three major section boundaries, each staged differently:
 *  - "part":  two emerald drapes meet and draw aside like a theatre curtain.
 *  - "lift":  a champagne veil rises from below and flies up out of frame.
 *  - "sweep": a long emerald-and-gold drape crosses diagonally, then is drawn away.
 * Driven by scroll progress (0 → 1) per boundary; renders only while one is active.
 */

export type CurtainMode = "part" | "lift" | "sweep";

const VERT = /* glsl */ `
uniform float uTime, uGather, uSwing, uFold;
varying vec3 vN; varying vec2 vUv; varying vec3 vPos; varying float vH;
${GLSL_NOISE}
// Local drape: x across 0..1, y hangs 0 (rod) .. -1 (hem).
float drape(vec2 p){
  float hang = -p.y;
  float folds = sin(p.x*uFold*(1.0 + uGather*0.9) + uTime*0.9 + snoise(vec2(p.x*2.0, hang*1.2 + uTime*0.15))*1.4);
  float a = 0.045 + 0.085*uGather;
  float f = folds*a + snoise(vec2(p.x*4.0 - uTime*0.3, hang*2.0))*0.02;
  // The hem breathes more than the rod.
  f += sin(uTime*1.3 + p.x*5.0)*hang*hang*0.03*(0.4 + uSwing);
  return f;
}
void main(){
  vec3 p = position;
  float h = drape(p.xy);
  float e = 0.004;
  float hx = drape(p.xy + vec2(e, 0.0));
  float hy = drape(p.xy + vec2(0.0, e));
  vec3 n = normalize(vec3((h - hx)/e*0.04, (h - hy)/e*0.04, 0.04));
  // Hem sways sideways with scroll speed.
  p.x += sin(uTime*1.1 + p.x*3.0)*p.y*p.y*0.03*uSwing;
  p.z += h;
  vH = h; vUv = vec2(p.x, -p.y);
  vec4 wp = modelMatrix*vec4(p, 1.0);
  vPos = wp.xyz;
  vN = normalize(mat3(modelMatrix)*n);
  gl_Position = projectionMatrix*viewMatrix*wp;
}`;

const FRAG = /* glsl */ `
uniform vec3 uDeep, uBase, uSheen, uTrim;
uniform float uAlpha, uLight, uTrimSide;
varying vec3 vN; varying vec2 vUv; varying vec3 vPos; varying float vH;
void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vPos);
  vec3 L = normalize(vec3(0.4, 0.8, 0.6));
  vec3 H = normalize(L + V);
  vec3 T = normalize(vec3(0.0, 1.0, 0.0) - N*N.y);
  float th = dot(T, H);
  float aniso = pow(sqrt(max(0.0, 1.0 - th*th)), 14.0);
  float diff = 0.25 + 0.75*max(dot(N, L), 0.0);
  float occl = smoothstep(-0.12, 0.08, vH);
  vec3 col = mix(uDeep, uBase, diff*occl);
  col += uSheen*aniso*(0.22 + uLight*0.3)*occl;
  // A narrow gold trim along the leading edge.
  float edgeU = uTrimSide > 0.0 ? vUv.x : 1.0 - vUv.x;
  float trim = smoothstep(0.965, 0.985, edgeU);
  col = mix(col, uTrim*(0.6 + aniso*1.2), trim);
  float a = uAlpha*(0.55 + 0.35*occl + aniso*0.2 + trim*0.3);
  a *= smoothstep(0.0, 0.03, vUv.y)*smoothstep(1.0, 0.97, vUv.y);
  col = pow(max(col, 0.0), vec3(1.0/2.2));
  gl_FragColor = vec4(col*a, a);
}`;

type Drape = { mesh: THREE.Mesh; mat: THREE.ShaderMaterial };

const PALETTE = {
  emerald: { deep: "#030806", base: "#15402e", sheen: "#9fd4b6", trim: "#e2b263" },
  champagne: { deep: "#1d1306", base: "#7a5724", sheen: "#ffe3ad", trim: "#fff0cc" },
};

export function createCurtains(canvas: HTMLCanvasElement, opts: { quality: Quality }) {
  const renderer = createRenderer(canvas, opts.quality, { antialias: true });
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 8);
  const half = new THREE.Vector2(1, 1);

  const segs = opts.quality === "high" ? [120, 60] : [60, 30];
  const geo = new THREE.PlaneGeometry(1, 1, segs[0], segs[1]);
  geo.translate(0.5, -0.5, 0); // x 0..1, y 0..-1: hung from its top-left corner
  const time = { value: 0 };

  const make = (tone: keyof typeof PALETTE, trimSide: number): Drape => {
    const c = PALETTE[tone];
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uTime: time, uGather: { value: 0 }, uSwing: { value: 0 }, uFold: { value: 11 },
        uDeep: { value: new THREE.Color(c.deep) }, uBase: { value: new THREE.Color(c.base) },
        uSheen: { value: new THREE.Color(c.sheen) }, uTrim: { value: new THREE.Color(c.trim) },
        uAlpha: { value: 0 }, uLight: { value: 0 }, uTrimSide: { value: trimSide },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, mat };
  };

  const partL = make("emerald", 1);
  const partR = make("emerald", 1);
  const veil = make("champagne", 1);
  const sweepA = make("emerald", 1);
  const sweepB = make("champagne", 1);
  const all = [partL, partR, veil, sweepA, sweepB];

  const state: Record<CurtainMode, number> = { part: 0, lift: 0, sweep: 0 };
  let velocity = 0;

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    half.set(hh * camera.aspect, hh);
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const set = (d: Drape, alpha: number, gather: number, light: number) => {
    d.mesh.visible = alpha > 0.002;
    d.mat.uniforms.uAlpha.value = alpha;
    d.mat.uniforms.uGather.value = gather;
    d.mat.uniforms.uLight.value = light;
    d.mat.uniforms.uSwing.value = Math.min(1.5, Math.abs(velocity));
  };
  const ease = (x: number) => x * x * (3 - 2 * x);

  let idle = true;
  function render(dt: number) {
    time.value += dt;
    velocity *= 0.92;
    const W = half.x * 2.15, H = half.y * 2.3;
    let any = false;

    /* Part: drapes close from both sides (p 0 → 0.5), then draw back (0.5 → 1). */
    {
      const p = state.part;
      const cover = ease(Math.sin(Math.PI * p));
      const on = p > 0 && p < 1;
      any ||= on;
      const reach = 0.18 + cover * 0.36; // fraction of the screen each drape spans
      for (const [d, side] of [[partL, -1], [partR, 1]] as const) {
        d.mesh.scale.set(W * reach * -side, H, 1);
        d.mesh.position.set(side * half.x * 1.07, half.y * 1.12, side * 0.2);
        d.mesh.rotation.set(0, side * 0.08, 0);
        set(d, on ? 0.62 * Math.min(1, cover * 1.6) : 0, 1 - cover, cover);
      }
    }
    /* Lift: a veil rises from below to mid-frame, then flies up and out. */
    {
      const p = state.lift;
      const on = p > 0 && p < 1;
      any ||= on;
      const top = THREE.MathUtils.lerp(-half.y * 1.1, half.y * 2.4, ease(p));
      veil.mesh.scale.set(W, H * 0.75, 1);
      veil.mesh.position.set(-W / 2, top, 0.5);
      veil.mesh.rotation.set(0, 0, 0);
      set(veil, on ? 0.42 * Math.sin(Math.PI * p) : 0, 0.35 + 0.4 * Math.sin(Math.PI * p), Math.sin(Math.PI * p));
    }
    /* Sweep: two layered drapes cross on a diagonal, one trailing the other. */
    {
      const p = state.sweep;
      const on = p > 0 && p < 1;
      any ||= on;
      [[sweepA, 0, 0.56, 0.2], [sweepB, 0.1, 0.32, 0.9]].forEach(([dd, lag, alpha, z]) => {
        const d = dd as Drape;
        const q = THREE.MathUtils.clamp((p - (lag as number)) / 0.9, 0, 1);
        const x = THREE.MathUtils.lerp(-half.x * 2.6, half.x * 1.3, ease(q));
        d.mesh.scale.set(W * 0.62, H * 1.35, 1);
        d.mesh.position.set(x, half.y * 1.5, z as number);
        d.mesh.rotation.set(0, 0, -0.42);
        set(d, on ? (alpha as number) * Math.sin(Math.PI * q) : 0, 0.5 + 0.3 * Math.sin(Math.PI * q), Math.sin(Math.PI * q));
      });
    }

    // The camera leans into whichever curtain is moving.
    const lean = Math.sin(Math.PI * state.part) * 0.15 - Math.sin(Math.PI * state.sweep) * 0.2;
    camera.position.set(lean, Math.sin(Math.PI * state.lift) * 0.25, 8 - Math.max(Math.sin(Math.PI * state.part), Math.sin(Math.PI * state.sweep)) * 0.6);
    camera.lookAt(0, 0, 0);

    if (any) {
      renderer.render(scene, camera);
      idle = false;
    } else if (!idle) {
      all.forEach((d) => (d.mesh.visible = false));
      renderer.clear();
      idle = true;
    }
  }

  const tick = (_t: number, deltaMs: number) => {
    if (document.hidden) return;
    const active = Object.values(state).some((v) => v > 0 && v < 1);
    if (!active && idle) return;
    render(Math.min(deltaMs, 50) / 1000);
  };
  gsap.ticker.add(tick);

  return {
    setProgress(mode: CurtainMode, p: number, v: number) {
      state[mode] = p;
      velocity = THREE.MathUtils.lerp(velocity, v / 1500, 0.3);
    },
    dispose() {
      gsap.ticker.remove(tick);
      window.removeEventListener("resize", resize);
      geo.dispose();
      all.forEach((d) => d.mat.dispose());
      renderer.dispose();
    },
  };
}
