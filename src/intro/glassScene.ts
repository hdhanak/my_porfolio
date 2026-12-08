import * as THREE from "three";
import { gsap } from "../motion/gsap";
import { drawMonogram, GLSL_NOISE, mulberry32, type Quality } from "../scene/gl";
import { createRenderer, studioEnvironment } from "../scene/glThree";

/**
 * Welcome: a thin pane of smoked crystal stands in front of the gold HD monogram.
 * It waits. Cursor light glides across it and dust hangs in the air behind it.
 * A click (or Enter) strikes the glass at that exact point: a ripple, gold light
 * racing along radial and concentric cracks, a slow-motion break into thin shards
 * thrown away from the impact, a camera move through them, and the fragments burn
 * into gold dust that drifts into the hero's silk.
 *
 * Every shard lives in one merged geometry and is animated in the vertex shader, so
 * a fracture of 150+ pieces costs a single draw call.
 */

type Pt = [number, number];
export type ShatterCallbacks = { onReveal: () => void; onBackdrop: (v: number) => void; onDone: () => void };
export type GlassScene = ReturnType<typeof createGlassScene>;

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

/** Keep the part of `poly` where nx*x + ny*y <= c (Sutherland-Hodgman, one plane). */
function clipHalf(poly: Pt[], nx: number, ny: number, c: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const sp = p[0] * nx + p[1] * ny - c, sq = q[0] * nx + q[1] * ny - c;
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function clipRect(poly: Pt[], hw: number, hh: number) {
  let p = clipHalf(poly, 1, 0, hw);
  if (p.length) p = clipHalf(p, -1, 0, hw);
  if (p.length) p = clipHalf(p, 0, 1, hh);
  if (p.length) p = clipHalf(p, 0, -1, hh);
  return p;
}

function area(poly: Pt[]) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

function centroid(poly: Pt[]): Pt {
  let x = 0, y = 0;
  poly.forEach((p) => { x += p[0]; y += p[1]; });
  return [x / poly.length, y / poly.length];
}

/**
 * Real impact fracture: rays leave the strike point and kink as they go, concentric
 * cracks link them, and rays branch where the gaps grow wide, so shards are crushed
 * small at the impact and grow larger toward the frame.
 */
function fracture(impact: Pt, hw: number, hh: number, rand: () => number, high: boolean) {
  const corners: Pt[] = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const reach = Math.max(...corners.map((c) => Math.hypot(c[0] - impact[0], c[1] - impact[1])));

  // Concentric rings, each with its own wavy radius.
  const radii: number[] = [0.04 + rand() * 0.025];
  while (radii[radii.length - 1] < reach) radii.push(radii[radii.length - 1] * (1.4 + rand() * 0.32) + 0.05);
  radii.push(reach * 1.25);
  const M = radii.length - 1;
  const wav = radii.map(() => ({ k1: 2 + Math.floor(rand() * 4), k2: 5 + Math.floor(rand() * 4), p1: rand() * 6.3, p2: rand() * 6.3, a: 0.06 + rand() * 0.1 }));
  const rad = (i: number, t: number) => {
    const w = wav[i];
    return radii[i] * (1 + w.a * (0.6 * Math.sin(w.k1 * t + w.p1) + 0.4 * Math.sin(w.k2 * t + w.p2) + 0.25 * Math.sin(11 * t + w.p1 * 2.0)));
  };
  const at = (i: number, t: number): Pt => { const r = rad(i, t); return [impact[0] + Math.cos(t) * r, impact[1] + Math.sin(t) * r]; };
  const arc = (i: number, a: number, b: number, out: Pt[]) => {
    const steps = Math.max(1, Math.ceil(Math.abs(b - a) / 0.09));
    for (let s = 0; s <= steps; s++) out.push(at(i, a + (b - a) * (s / steps)));
  };

  // Rays: angle per ring, kinked a little at every ring.
  type Ray = { start: number; ang: number[] };
  const base = (high ? 11 : 8) + Math.floor(rand() * 3);
  const off = rand() * Math.PI * 2;
  const step = (Math.PI * 2) / base;
  const kink = () => (rand() - 0.5) * 0.09;
  const makeRay = (start: number, a0: number): Ray => {
    const ang: number[] = [];
    for (let i = 0; i <= M; i++) ang[i] = a0 + (i < start ? 0 : kink());
    return { start, ang };
  };
  let rays: Ray[] = [];
  for (let j = 0; j < base; j++) rays.push(makeRay(0, off + j * step + (rand() - 0.5) * step * 0.55));

  const cells: { poly: Pt[]; ring: number }[] = [];
  const pairGap = (a: number, b: number) => { let g = b - a; while (g <= 0) g += Math.PI * 2; return g; };

  // Crushed core: thin slivers between the rays and the first ring.
  for (let j = 0; j < rays.length; j++) {
    const a = rays[j].ang[0], b = a + pairGap(a, rays[(j + 1) % rays.length].ang[0]);
    const poly: Pt[] = [impact];
    arc(0, a, b, poly);
    cells.push({ poly, ring: -1 });
  }

  const target = (r: number) => (high ? 0.14 + r * 0.3 : 0.24 + r * 0.45);
  for (let i = 0; i < M; i++) {
    // Branch new rays where the band would otherwise be too wide.
    if (i > 0) {
      const next: Ray[] = [];
      for (let j = 0; j < rays.length; j++) {
        const A = rays[j], B = rays[(j + 1) % rays.length];
        next.push(A);
        const g = pairGap(A.ang[i], B.ang[i]);
        if (g * radii[i] > target(radii[i]) * 1.7 && rand() < 0.82) {
          const splits = g * radii[i] > target(radii[i]) * 3.4 ? 2 : 1;
          for (let s = 1; s <= splits; s++) {
            const f = (s - 0.5 + rand()) / (splits + 1) * 0.7 + 0.15 * s;
            next.push(makeRay(i, A.ang[i] + g * Math.min(0.85, Math.max(0.15, f))));
          }
        }
      }
      rays = next;
    }
    for (let j = 0; j < rays.length; j++) {
      const A = rays[j], B = rays[(j + 1) % rays.length];
      const a0 = A.ang[i], b0 = a0 + pairGap(a0, B.ang[i]);
      const a1 = A.ang[i + 1], b1 = a1 + pairGap(a1, B.ang[i + 1]);
      const poly: Pt[] = [];
      arc(i + 1, a1, b1, poly);
      const inner: Pt[] = [];
      arc(i, a0, b0, inner);
      poly.push(...inner.reverse());
      cells.push({ poly, ring: i });
    }
  }

  // Clip to the pane, drop slivers, and break some larger pieces once more.
  const out: { poly: Pt[]; ring: number }[] = [];
  for (const c of cells) {
    const p = clipRect(c.poly, hw, hh);
    if (p.length < 3 || Math.abs(area(p)) < 2e-4) continue;
    const big = Math.abs(area(p)) > (high ? 0.05 : 0.1);
    if (big && rand() < 0.38) {
      const ctr = centroid(p);
      const t = rand() * Math.PI;
      const nx = Math.cos(t), ny = Math.sin(t), k = nx * ctr[0] + ny * ctr[1] + (rand() - 0.5) * 0.05;
      const A = clipHalf(p, nx, ny, k), B = clipHalf(p, -nx, -ny, -k);
      if (A.length >= 3 && Math.abs(area(A)) > 2e-4) out.push({ poly: A, ring: c.ring });
      if (B.length >= 3 && Math.abs(area(B)) > 2e-4) out.push({ poly: B, ring: c.ring });
    } else out.push({ poly: p, ring: c.ring });
  }
  return { cells: out, reach };
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const ROT = /* glsl */ `
mat3 gRot(vec3 ax, float a){
  float s = sin(a), c = cos(a), oc = 1.0 - c;
  return mat3(oc*ax.x*ax.x + c,       oc*ax.x*ax.y + ax.z*s, oc*ax.z*ax.x - ax.y*s,
              oc*ax.x*ax.y - ax.z*s,  oc*ax.y*ax.y + c,      oc*ax.y*ax.z + ax.x*s,
              oc*ax.z*ax.x + ax.y*s,  oc*ax.y*ax.z - ax.x*s, oc*ax.z*ax.z + c);
}
// Slow-motion flight: a burst that bleeds off into a drift, with a touch of gravity.
float gTravel(float t){ return t*0.42 + (1.0 - exp(-t*2.6))*0.32; }
`;

const GLASS_VERT_HEAD = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aVel;
attribute vec3 aAxis;
attribute float aDelay;
uniform float uShatter, uPop;
uniform vec2 uImpact;
varying vec2 vPlane;
varying float vDelay;
varying float vSide;
varying float vCamDist;
${ROT}
`;

const GLASS_FRAG_HEAD = /* glsl */ `
uniform sampler2D uCracks, uGlow;
uniform vec2 uPane, uImpact, uPointer;
uniform float uRmax, uCrack, uCrackLight, uRipple, uSheen, uEdge, uDissolve, uTime;
varying vec2 vPlane;
varying float vDelay;
varying float vSide;
varying float vCamDist;
${GLSL_NOISE}
`;

const BACK_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }`;

const BACK_FRAG = /* glsl */ `
uniform sampler2D uMono;
uniform vec2 uPointer;
uniform float uTime, uIntro, uOpacity, uAspect, uFlash;
varying vec2 vUv;
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
void main(){
  // The emerald room: a soft pool of light up and to the right, falling to black.
  vec2 q = (vUv - vec2(0.56, 0.56)) * vec2(uAspect, 1.0);
  float r = length(q) / 0.62;
  vec3 col = mix(lin(vec3(0.114, 0.278, 0.200)), lin(vec3(0.063, 0.149, 0.110)), smoothstep(0.0, 0.45, r));
  col = mix(col, lin(vec3(0.024, 0.043, 0.031)), smoothstep(0.4, 1.25, r));
  // Warm light that follows the cursor across the room.
  vec2 pd = (vUv - uPointer) * vec2(uAspect, 1.0);
  float pl = exp(-dot(pd, pd) * 7.0);
  col += lin(vec3(0.32, 0.24, 0.12)) * pl * 0.22 * uIntro;
  // The monogram, with a slow light sweep and the cursor lifting the gold.
  vec4 m = texture2D(uMono, vUv);
  float sweepPos = fract(uTime * 0.075) * 2.6 - 0.8;
  float sweep = exp(-pow((vUv.x + vUv.y * 0.45 - sweepPos) * 9.0, 2.0));
  vec3 gold = m.rgb * (0.82 + pl * 0.55 + sweep * 0.7 + uFlash * 0.6);
  col = mix(col, gold, m.a * uIntro);
  gl_FragColor = vec4(col, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const MOTE_VERT = /* glsl */ `
attribute vec4 aSeed; // size, phase, speed, twinkle
uniform float uTime, uPx, uRange;
uniform vec3 uPtrDir;
varying float vA;
void main(){
  vec3 p = position;
  float t = uTime;
  p.x += sin(t*0.12*(0.5 + aSeed.z) + aSeed.y*31.0)*0.22;
  p.z += cos(t*0.1*(0.5 + aSeed.z) + aSeed.y*17.0)*0.18;
  p.y = mod(p.y + t*0.035*(0.3 + aSeed.z) + uRange, uRange*2.0) - uRange;
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  gl_PointSize = clamp((0.007 + aSeed.x*0.02)*uPx / -mv.z, 1.0, 16.0);
  // Motes near the cursor's line of sight catch the light.
  float tt = (p.z - cameraPosition.z) / uPtrDir.z;
  vec3 hit = cameraPosition + uPtrDir*tt;
  float glow = exp(-dot(hit.xy - p.xy, hit.xy - p.xy)*5.0);
  float tw = 0.5 + 0.5*sin(t*(0.6 + aSeed.w*1.6) + aSeed.y*40.0);
  vA = (0.1 + 0.32*tw + glow*0.7) * smoothstep(-0.2, -1.2, mv.z);
  gl_Position = projectionMatrix*mv;
}`;

const DUST_VERT = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aVel;
attribute vec3 aAxis;
attribute float aDelay;
attribute vec4 aSeed; // release, size, phase, lane
uniform float uShatter, uDissolve, uFlow, uTime, uPx;
uniform vec3 uWaveOrigin;
uniform vec2 uWaveSize;
varying float vA;
${ROT}
void main(){
  float t = max(0.0, uShatter - aDelay);
  float rate = length(aAxis);
  mat3 R = rate > 1e-4 ? gRot(aAxis/rate, rate*t) : mat3(1.0);
  vec3 p = aCenter + R*(position - aCenter) + aVel*gTravel(t) + vec3(0.0, -0.12*t*t, 0.0);
  // Released as its shard burns away, then lifted on warm air.
  float cut = uDissolve*1.4 - aDelay/0.38;
  float age = max(0.0, cut - aSeed.x);
  p += vec3(sin(aSeed.z*40.0 + uTime*0.8)*0.4, 0.5 + 0.4*sin(aSeed.z*13.0), cos(aSeed.z*21.0)*0.5)*age*0.55;
  // Then drawn into a slow ribbon of light where the hero's silk unrolls.
  float lane = fract(aSeed.z*7.13) - 0.5;
  float wx = (aSeed.w*2.0 - 1.0)*uWaveSize.x;
  vec3 wave = uWaveOrigin + vec3(wx, sin(wx*1.7 + uTime*1.3 + lane*1.4)*uWaveSize.y*0.22 + lane*uWaveSize.y*0.3 - wx*0.12, lane*0.4);
  float f = smoothstep(0.0, 1.0, clamp(uFlow*1.35 - aSeed.x*0.35, 0.0, 1.0));
  p = mix(p, wave, f);
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  gl_PointSize = clamp((0.006 + aSeed.y*0.016)*uPx / -mv.z, 1.0, 22.0);
  float tw = 0.65 + 0.35*sin(uTime*3.0 + aSeed.z*50.0);
  vA = smoothstep(0.0, 0.05, age) * tw * (1.0 - smoothstep(0.75, 1.0, uFlow)) * smoothstep(-0.05, -0.5, mv.z);
  gl_Position = projectionMatrix*mv;
}`;

const SPARK_FRAG = /* glsl */ `
uniform float uAlpha;
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a = a*a*vA*uAlpha;
  gl_FragColor = vec4(vec3(1.0, 0.79, 0.47)*a, a);
}`;

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export function createGlassScene(canvas: HTMLCanvasElement, opts: { quality: Quality }) {
  const high = opts.quality === "high";
  const renderer = createRenderer(canvas, opts.quality);
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  // On the material (not scene.environment) so its intensity and rotation apply.
  // Faced away so the studio's light panels only graze the pane's edge, never sit on it.
  const ENV_ROT = new THREE.Euler(0, Math.PI, 0);

  const FOV = 40;
  const CAM_Z = 6;
  const BACK_Z = -4;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.04, 40);
  camera.position.set(0, 0, CAM_Z);
  const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

  // Pane: slightly larger than the view so parallax never shows its edge.
  let aspect = 1, W = 1, H = 1;
  const measure = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    aspect = w / h;
    H = 2 * CAM_Z * tanH * 1.1;
    W = H * aspect;
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };
  measure();
  const pxPerUnit = () => renderer.domElement.height / (2 * tanH);

  /* ---------- Backdrop with the monogram (opaque, so the glass can refract it) ---------- */
  const backH = 2 * (CAM_Z - BACK_Z) * tanH * 1.25;
  const MW = high ? 2048 : 1280;
  const monoCanvas = document.createElement("canvas");
  const monoTex = new THREE.CanvasTexture(monoCanvas);
  monoTex.colorSpace = THREE.SRGBColorSpace;
  monoTex.anisotropy = 4;
  const paintMono = () => {
    const MH = Math.round(MW / aspect);
    monoCanvas.width = MW; monoCanvas.height = MH;
    const ctx = monoCanvas.getContext("2d")!;
    ctx.clearRect(0, 0, MW, MH);
    // Same size on screen as the hero-sized DOM stand-in: min(36svh, 24vw) of the view.
    const size = Math.min(MH * 0.36 / 1.25, MW * 0.24 / 1.25);
    ctx.save();
    ctx.shadowColor = "rgba(226, 176, 92, 0.38)";
    ctx.shadowBlur = size * 0.16;
    drawMonogram(ctx, MW, MH, { size });
    ctx.restore();
    drawMonogram(ctx, MW, MH, { size });
    monoTex.needsUpdate = true;
  };
  paintMono();
  const backU = {
    uMono: { value: monoTex },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    uTime: { value: 0 },
    uIntro: { value: 0 },
    uOpacity: { value: 1 },
    uAspect: { value: aspect },
    uFlash: { value: 0 },
  };
  const backMat = new THREE.ShaderMaterial({ vertexShader: BACK_VERT, fragmentShader: BACK_FRAG, uniforms: backU, depthWrite: false });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backMat);
  backdrop.position.z = BACK_Z;
  const sizeBackdrop = () => backdrop.scale.set(backH * aspect, backH, 1);
  sizeBackdrop();
  backdrop.renderOrder = -1;
  scene.add(backdrop);

  /* ---------- Glass ---------- */
  const DEPTH = 0.012;
  const crackCanvas = document.createElement("canvas");
  crackCanvas.width = 4; crackCanvas.height = 4;
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 4; glowCanvas.height = 4;
  // Placeholders until the strike: the real maps are made at the size of the screen
  // (WebGL2 texture storage is immutable, so a resized canvas needs a fresh texture).
  let crackTex = new THREE.CanvasTexture(crackCanvas);
  let glowTex = new THREE.CanvasTexture(glowCanvas);

  const gu = {
    uCracks: { value: crackTex },
    uGlow: { value: glowTex },
    uPane: { value: new THREE.Vector2(W, H) },
    uImpact: { value: new THREE.Vector2(0, 0) },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uRmax: { value: 1 },
    uCrack: { value: 0 },
    uCrackLight: { value: 1 },
    uRipple: { value: 0 },
    uSheen: { value: 0 },
    uEdge: { value: 0 },
    uDissolve: { value: 0 },
    uShatter: { value: 0 },
    uPop: { value: 0 },
    uTime: { value: 0 },
  };

  // Real transmissive glass on every tier: the scene behind it is a single plane, so the
  // extra transmission pass is cheap. Low power trims shard count, dust and resolution.
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#f3f8f4",
    metalness: 0,
    roughness: 0.035,
    transmission: 1,
    thickness: 0.09,
    ior: 1.52,
    attenuationColor: new THREE.Color("#5d8a72"),
    attenuationDistance: 0.45,
    specularIntensity: 0.5,
    specularColor: new THREE.Color("#f6d9a6"),
    envMap: env,
    envMapIntensity: 0.18,
    envMapRotation: ENV_ROT.clone(),
  });
  glass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, gu);
    shader.vertexShader = GLASS_VERT_HEAD + shader.vertexShader
      .replace("#include <beginnormal_vertex>", /* glsl */ `
        #include <beginnormal_vertex>
        vSide = 1.0 - abs(objectNormal.z);
        float gT = max(0.0, uShatter - aDelay);
        float gRate = length(aAxis);
        mat3 gR = gRate > 1e-4 ? gRot(aAxis / gRate, gRate * gT) : mat3(1.0);
        objectNormal = gR * objectNormal;
      `)
      .replace("#include <begin_vertex>", /* glsl */ `
        #include <begin_vertex>
        vPlane = position.xy;
        vDelay = aDelay / 0.38;
        vec3 gLoc = transformed - aCenter;
        transformed = aCenter + gR * gLoc + aVel * gTravel(gT) + vec3(0.0, -0.12 * gT * gT, 0.0);
        vec2 gIm = aCenter.xy - uImpact;
        transformed.z -= uPop * exp(-dot(gIm, gIm) * 14.0) * 0.03;
      `)
      .replace("#include <project_vertex>", "#include <project_vertex>\n vCamDist = -mvPosition.z;");
    shader.fragmentShader = GLASS_FRAG_HEAD + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        #include <normal_fragment_maps>
        vec2 gD = vPlane - uImpact;
        float gDist = length(gD);
        // Impact ripple bends the surface (and so the refraction and reflections).
        float gWave = sin((gDist - uRipple * 1.4) * 46.0) * exp(-pow((gDist - uRipple * 1.4) * 7.0, 2.0)) * (1.0 - uRipple) * step(0.001, uRipple);
        normal = normalize(normal + vec3(gD / max(gDist, 1e-4) * gWave * 0.08, 0.0));
      `)
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        #include <emissivemap_fragment>
        vec2 gUv = vPlane / uPane + 0.5;
        vec3 gGold = vec3(1.0, 0.76, 0.43);
        // Cracks race outward from the strike; the leading tip burns brightest.
        float gArr = gDist / uRmax + snoise(vPlane * 3.0) * 0.015;
        float gFront = uCrack * 1.12;
        float gGrown = smoothstep(gArr, gArr + 0.03, gFront);
        float gHead = exp(-pow((gFront - gArr) * 15.0, 2.0)) * step(0.001, uCrack) * (1.0 - smoothstep(0.95, 1.12, gFront));
        float gHair = smoothstep(gArr + 0.03, gArr + 0.12, gFront);
        vec4 gCk = texture2D(uCracks, gUv);
        float gGl = texture2D(uGlow, gUv).g;
        float gLight = gCk.r * gGrown * (0.42 + gHead * 1.6) + gGl * gGrown * (0.05 + gHead * 0.35) + gCk.b * gHair * 0.22;
        totalEmissiveRadiance += gGold * gLight * uCrackLight;
        // A thin champagne glint on the broken edges once the pieces turn.
        totalEmissiveRadiance += gGold * vSide * uEdge * 0.4;
        // The ripple itself: a faint ring of light.
        float gRing = exp(-pow((gDist - uRipple * 1.4) * 12.0, 2.0)) * (1.0 - uRipple) * step(0.001, uRipple);
        totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * gRing * 0.16;
        // Cursor light: a soft diagonal sheen and a small warm hotspot.
        vec2 gQ = vPlane - uPointer;
        float gBand = exp(-pow(dot(gQ, vec2(0.83, -0.56)) * 1.5, 2.0)) * exp(-dot(gQ, gQ) * 0.09);
        float gSpot = exp(-dot(gQ, gQ) * 7.0);
        float gGrain = snoise(vec3(vec2(dot(vPlane, vec2(0.83, -0.56)) * 14.0, dot(vPlane, vec2(0.56, 0.83)) * 0.8), 0.0)) * 0.5 + 0.5;
        totalEmissiveRadiance += gGold * (gBand * (0.03 + gGrain * 0.02) + gSpot * 0.035) * uSheen;
        // Burn away into dust with a molten edge.
        float gNoise = snoise(vec3(vPlane * 4.5, vDelay * 4.0)) * 0.5 + 0.5;
        // Pieces the camera flies into burn away before they can fill the lens.
        float gCut = max(uDissolve * 1.4 - vDelay, smoothstep(2.4, 0.9, vCamDist) * 1.15);
        if (gNoise < gCut) discard;
        float gEdgeB = smoothstep(gCut + 0.035, gCut, gNoise) * step(0.001, gCut);
        totalEmissiveRadiance += vec3(1.0, 0.68, 0.3) * gEdgeB * 0.75;
      `);
  };

  /** Builds a merged slab geometry: one prism per polygon, all animated in the shader. */
  function buildShards(cells: { poly: Pt[]; ring: number }[], impact: Pt, reach: number, rand: () => number) {
    const pos: number[] = [], nor: number[] = [], cen: number[] = [], vel: number[] = [], axis: number[] = [], del: number[] = [];
    const fronts: { tri: Pt[]; c: number; area: number }[] = [];
    const shardOf: { cen: number[]; vel: number[]; axis: number[]; delay: number }[] = [];
    const z0 = DEPTH / 2;
    cells.forEach((cell, ci) => {
      let poly = cell.poly;
      if (area(poly) < 0) poly = poly.slice().reverse();
      const c = centroid(poly);
      const dx = c[0] - impact[0], dy = c[1] - impact[1];
      const dl = Math.hypot(dx, dy) || 1;
      const d = Math.min(1, dl / reach);
      const near = Math.pow(1 - d, 1.6);
      const sp = (0.25 + 1.05 * near) * (0.7 + rand() * 0.6);
      const v: [number, number, number] = [
        (dx / dl) * sp * 0.55,
        (dy / dl) * sp * 0.55 - 0.04,
        -(0.2 + 1.5 * near * (0.6 + rand() * 0.8)) + (rand() < 0.12 ? 0.45 : 0),
      ];
      // Pieces hinge about the crack across their path, harder near the strike.
      const ax = new THREE.Vector3(-dy / dl, dx / dl, (rand() - 0.5) * 0.9).normalize().multiplyScalar((0.5 + 2.6 * near) * (0.5 + rand()));
      const delay = Math.min(0.38, d * 0.3 + rand() * 0.07);
      shardOf[ci] = { cen: [c[0], c[1], 0], vel: v, axis: [ax.x, ax.y, ax.z], delay };
      const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
        pos.push(x, y, z); nor.push(nx, ny, nz);
        cen.push(c[0], c[1], 0); vel.push(...v); axis.push(ax.x, ax.y, ax.z); del.push(delay);
      };
      const contour = poly.map((p) => new THREE.Vector2(p[0], p[1]));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      for (const [a, b, e] of tris) {
        const A = poly[a], B = poly[b], C = poly[e];
        // Keep the front faces counter-clockwise from the viewer.
        const s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        const [P, Q, R] = s >= 0 ? [A, B, C] : [A, C, B];
        push(P[0], P[1], z0, 0, 0, 1); push(Q[0], Q[1], z0, 0, 0, 1); push(R[0], R[1], z0, 0, 0, 1);
        push(P[0], P[1], -z0, 0, 0, -1); push(R[0], R[1], -z0, 0, 0, -1); push(Q[0], Q[1], -z0, 0, 0, -1);
        fronts.push({ tri: [P, Q, R], c: ci, area: Math.abs(s) / 2 });
      }
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const ex = q[0] - p[0], ey = q[1] - p[1], el = Math.hypot(ex, ey) || 1;
        const nx = ey / el, ny = -ex / el;
        push(p[0], p[1], z0, nx, ny, 0); push(p[0], p[1], -z0, nx, ny, 0); push(q[0], q[1], -z0, nx, ny, 0);
        push(p[0], p[1], z0, nx, ny, 0); push(q[0], q[1], -z0, nx, ny, 0); push(q[0], q[1], z0, nx, ny, 0);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("aCenter", new THREE.Float32BufferAttribute(cen, 3));
    geo.setAttribute("aVel", new THREE.Float32BufferAttribute(vel, 3));
    geo.setAttribute("aAxis", new THREE.Float32BufferAttribute(axis, 3));
    geo.setAttribute("aDelay", new THREE.Float32BufferAttribute(del, 1));
    return { geo, fronts, shardOf };
  }

  /** The unbroken pane: a single thin slab with the same attributes at rest. */
  function slab() {
    const hw = W / 2, hh = H / 2;
    return buildShards([{ poly: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], ring: 0 }], [0, 0], 1, () => 0.5).geo;
  }

  const pane = new THREE.Mesh(slab(), glass);
  pane.frustumCulled = false;
  scene.add(pane);

  /* ---------- Light ---------- */
  const key = new THREE.DirectionalLight("#ffe6bf", 0.5);
  key.position.set(4, 5, 6);
  scene.add(key, new THREE.AmbientLight("#20392d", 0.5));

  /* ---------- Floating motes between glass and monogram ---------- */
  const MOTES = high ? 650 : 260;
  const moteRand = mulberry32(77);
  const mPos = new Float32Array(MOTES * 3), mSeed = new Float32Array(MOTES * 4);
  const RANGE = 2.6;
  for (let i = 0; i < MOTES; i++) {
    mPos[i * 3] = (moteRand() - 0.5) * 9;
    mPos[i * 3 + 1] = (moteRand() - 0.5) * RANGE * 2;
    mPos[i * 3 + 2] = BACK_Z + 0.4 + moteRand() * 6.8;
    mSeed[i * 4] = Math.pow(moteRand(), 2.4); mSeed[i * 4 + 1] = moteRand(); mSeed[i * 4 + 2] = moteRand(); mSeed[i * 4 + 3] = moteRand();
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3));
  moteGeo.setAttribute("aSeed", new THREE.BufferAttribute(mSeed, 4));
  const moteU = { uTime: { value: 0 }, uPx: { value: pxPerUnit() }, uRange: { value: RANGE }, uPtrDir: { value: new THREE.Vector3(0, 0, -1) }, uAlpha: { value: 0 } };
  const moteMat = new THREE.ShaderMaterial({ vertexShader: MOTE_VERT, fragmentShader: SPARK_FRAG, uniforms: moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);

  /* ---------- Pointer ---------- */
  const ptrTarget = new THREE.Vector2(0, 0); // NDC
  const ptr = new THREE.Vector2(0, 0);
  const ray = new THREE.Raycaster();
  const paneHit = (ndc: THREE.Vector2): Pt => {
    ray.setFromCamera(ndc, camera);
    const t = -ray.ray.origin.z / ray.ray.direction.z;
    const p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
    return [THREE.MathUtils.clamp(p.x, -W / 2, W / 2), THREE.MathUtils.clamp(p.y, -H / 2, H / 2)];
  };

  /* ---------- State ---------- */
  const st = { time: 0, cam: 0, parallax: 1 };
  let broken = false;
  let dust: THREE.Points | null = null;
  let dustU: Record<string, THREE.IUniform> | null = null;
  const camEnd = new THREE.Vector3(0, -0.15, -0.3);
  const look = new THREE.Vector3();

  function frame(dtMs: number) {
    const dt = Math.min(dtMs, 50) / 1000;
    st.time += dt;
    ptr.lerp(ptrTarget, 1 - Math.pow(0.0015, dt));
    const par = st.parallax;

    // One continuous camera move: idle parallax glides into the dolly through the shards.
    const c = st.cam;
    camera.position.set(
      ptr.x * 0.1 * par + Math.sin(c * Math.PI) * 0.28,
      ptr.y * 0.06 * par + camEnd.y * c,
      CAM_Z + (camEnd.z - CAM_Z) * c,
    );
    look.set(Math.sin(c * Math.PI) * 0.08, -0.1 * c, BACK_Z);
    camera.lookAt(look);
    camera.rotateZ(c * 0.045);

    // Studio reflections turn subtly with the cursor.
    glass.envMapRotation.set(ENV_ROT.x + ptr.y * 0.12, ENV_ROT.y + ptr.x * 0.2, 0);
    const hit = paneHit(ptr);
    if (!broken) gu.uPointer.value.set(hit[0], hit[1]);
    backU.uPointer.value.set(0.5 + (hit[0] / (backH * aspect)) * 1.6, 0.5 + (hit[1] / backH) * 1.6);

    ray.setFromCamera(ptr, camera);
    moteU.uPtrDir.value.copy(ray.ray.direction);
    backU.uTime.value = st.time;
    moteU.uTime.value = st.time;
    gu.uTime.value = st.time;
    if (dustU) dustU.uTime.value = st.time;

    // Opaque while the glass refracts it (transmission only sees opaque objects), then fades.
    if (backU.uOpacity.value < 0.999 && !backMat.transparent) { backMat.transparent = true; backMat.needsUpdate = true; }
    renderer.render(scene, camera);
  }
  const frameAdapter = (_t: number, dMs: number) => frame(dMs);
  if (import.meta.env.DEV) Object.assign(window, { __glass: { scene, glass, key, gu, backU, renderer, ENV_ROT } });
  gsap.ticker.add(frameAdapter);

  // Welcome: the light comes up on the monogram and the glass.
  const intro = gsap.timeline();
  intro.to(backU.uIntro, { value: 1, duration: 1.4, ease: "sine.out" }, 0)
    .to(gu.uSheen, { value: 1, duration: 1.6, ease: "sine.out" }, 0.2)
    .to(moteU.uAlpha, { value: 1, duration: 2, ease: "sine.out" }, 0.1);

  const onResize = () => {
    measure();
    sizeBackdrop();
    backU.uAspect.value = aspect;
    moteU.uPx.value = pxPerUnit();
    if (dustU) dustU.uPx.value = pxPerUnit();
    if (!broken) {
      paintMono();
      gu.uPane.value.set(W, H);
      pane.geometry.dispose();
      pane.geometry = slab();
    }
  };
  window.addEventListener("resize", onResize, { passive: true });

  /* ---------- Crack map, painted for this strike ---------- */
  function paintCracks(cells: { poly: Pt[]; ring: number }[], impact: Pt, reach: number, rand: () => number) {
    // Matched to the screen so hairlines stay crisp instead of being averaged away by mipmaps.
    const TW = Math.min(high ? 2600 : 1400, Math.round(renderer.domElement.width * 1.12)), TH = Math.round(TW / aspect);
    const dpr = renderer.getPixelRatio();
    crackCanvas.width = TW; crackCanvas.height = TH;
    const GW = high ? 512 : 256, GH = Math.round(GW / aspect);
    glowCanvas.width = GW; glowCanvas.height = GH;
    const cx = crackCanvas.getContext("2d")!;
    const gx = glowCanvas.getContext("2d")!;
    for (const [ctx, w, h] of [[cx, TW, TH], [gx, GW, GH]] as const) {
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighten";
      ctx.lineCap = "round"; ctx.lineJoin = "round";
    }
    const px = (p: Pt, w: number, h: number): Pt => [(p[0] / W + 0.5) * w, (0.5 - p[1] / H) * h];
    const u = TW / W; // texture px per unit
    const onBorder = (p: Pt, q: Pt) => {
      const e = 1e-3;
      return (Math.abs(p[0] - q[0]) < e && Math.abs(Math.abs(p[0]) - W / 2) < e)
        || (Math.abs(p[1] - q[1]) < e && Math.abs(Math.abs(p[1]) - H / 2) < e);
    };
    const dOf = (p: Pt) => Math.min(1, Math.hypot(p[0] - impact[0], p[1] - impact[1]) / reach);

    // Main cracks: the shard boundaries themselves.
    for (const cell of cells) {
      const poly = cell.poly;
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        if (onBorder(p, q)) continue;
        const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const d = dOf(m);
        // Edges running around the impact are concentric cracks: only partly visible.
        const rx = m[0] - impact[0], ry = m[1] - impact[1], rl = Math.hypot(rx, ry) || 1;
        const ex = q[0] - p[0], ey = q[1] - p[1], el = Math.hypot(ex, ey) || 1;
        const radial = Math.abs((rx * ex + ry * ey) / (rl * el));
        let k = 1;
        if (radial < 0.6) {
          const th = Math.atan2(ry, rx);
          const gate = Math.sin(th * 3 + rl * 4.1) + 0.7 * Math.sin(th * 5 - rl * 2.7 + 1.3);
          k = rl < 0.35 ? 0.8 : gate > 0.35 ? 0 : 0.55;
          if (!k) continue;
        }
        const A = px(p, TW, TH), B = px(q, TW, TH);
        cx.strokeStyle = `rgb(${Math.round(255 * k * (1 - d * 0.35))},0,0)`;
        cx.lineWidth = dpr * (1.15 - d * 0.45);
        cx.beginPath(); cx.moveTo(A[0], A[1]); cx.lineTo(B[0], B[1]); cx.stroke();
        const a = px(p, GW, GH), b = px(q, GW, GH);
        const g = Math.round(255 * Math.max(0.25, 1 - d));
        gx.strokeStyle = `rgb(0,${g},0)`;
        gx.shadowColor = `rgb(0,${g},0)`;
        gx.shadowBlur = 7;
        gx.lineWidth = 1.6;
        gx.beginPath(); gx.moveTo(a[0], a[1]); gx.lineTo(b[0], b[1]); gx.stroke();
      }
    }

    // Branching micro-cracks: jagged hairlines off the main cracks that never cut through.
    const hair = (start: Pt, ang: number, len: number, depth: number) => {
      let p = start, a = ang;
      const segs = 3 + Math.floor(rand() * 4);
      cx.strokeStyle = `rgb(0,0,${Math.round(200 + rand() * 55)})`;
      cx.lineWidth = dpr * 0.55;
      cx.beginPath();
      let P = px(p, TW, TH);
      cx.moveTo(P[0], P[1]);
      for (let s = 0; s < segs; s++) {
        a += (rand() - 0.5) * 0.7;
        const l = (len / segs) * (0.6 + rand() * 0.8);
        p = [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l];
        P = px(p, TW, TH);
        cx.lineTo(P[0], P[1]);
        if (depth < 2 && rand() < 0.28) {
          const save = p;
          cx.stroke();
          hair(save, a + (rand() < 0.5 ? 1 : -1) * (0.5 + rand() * 0.6), len * 0.5, depth + 1);
          cx.strokeStyle = `rgb(0,0,${Math.round(200 + rand() * 55)})`;
          cx.lineWidth = dpr * 0.55;
          cx.beginPath(); cx.moveTo(P[0], P[1]);
        }
      }
      cx.stroke();
    };
    const HAIRS = high ? 220 : 110;
    for (let k = 0; k < HAIRS; k++) {
      const cell = cells[Math.floor(rand() * cells.length)];
      const i = Math.floor(rand() * cell.poly.length);
      const p = cell.poly[i], q = cell.poly[(i + 1) % cell.poly.length];
      if (onBorder(p, q)) continue;
      const t = rand();
      const s: Pt = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const d = dOf(s);
      const edgeA = Math.atan2(q[1] - p[1], q[0] - p[0]);
      hair(s, edgeA + (rand() < 0.5 ? 1 : -1) * (0.45 + rand() * 0.75), (0.04 + rand() * 0.16) * (1.25 - d), 0);
    }
    // Spider-web lacework at the strike.
    for (let k = 0; k < (high ? 46 : 24); k++) {
      const a = rand() * Math.PI * 2, r0 = rand() * 0.05;
      hair([impact[0] + Math.cos(a) * r0, impact[1] + Math.sin(a) * r0], a, 0.05 + rand() * 0.22, 1);
    }
    // Crushed point of impact.
    const I = px(impact, TW, TH);
    const rg = cx.createRadialGradient(I[0], I[1], 0, I[0], I[1], u * 0.045);
    rg.addColorStop(0, "rgb(255,0,200)"); rg.addColorStop(0.5, "rgb(150,0,90)"); rg.addColorStop(1, "rgb(0,0,0)");
    cx.fillStyle = rg; cx.beginPath(); cx.arc(I[0], I[1], u * 0.045, 0, Math.PI * 2); cx.fill();
    const Ig = px(impact, GW, GH);
    const gg = gx.createRadialGradient(Ig[0], Ig[1], 0, Ig[0], Ig[1], (GW / W) * 0.35);
    gg.addColorStop(0, "rgb(0,255,0)"); gg.addColorStop(1, "rgb(0,0,0)");
    gx.shadowBlur = 0; gx.fillStyle = gg; gx.fillRect(0, 0, GW, GH);

    crackTex.dispose();
    glowTex.dispose();
    crackTex = new THREE.CanvasTexture(crackCanvas);
    crackTex.generateMipmaps = false;
    crackTex.minFilter = THREE.LinearFilter;
    glowTex = new THREE.CanvasTexture(glowCanvas);
    gu.uCracks.value = crackTex;
    gu.uGlow.value = glowTex;
  }

  /* ---------- Gold dust that each shard sheds ---------- */
  function buildDust(b: ReturnType<typeof buildShards>, rand: () => number) {
    const COUNT = high ? 9000 : 3200;
    const total = b.fronts.reduce((s, f) => s + f.area, 0);
    const pos = new Float32Array(COUNT * 3), cen = new Float32Array(COUNT * 3), vel = new Float32Array(COUNT * 3), axis = new Float32Array(COUNT * 3);
    const del = new Float32Array(COUNT), seed = new Float32Array(COUNT * 4);
    const cdf: number[] = [];
    let acc = 0;
    b.fronts.forEach((f) => { acc += f.area / total; cdf.push(acc); });
    const pick = (x: number) => { let lo = 0, hi = cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < x) lo = m + 1; else hi = m; } return lo; };
    for (let i = 0; i < COUNT; i++) {
      const f = b.fronts[pick(rand())];
      let r1 = rand(), r2 = rand();
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const [P, Q, R] = f.tri;
      pos[i * 3] = P[0] + (Q[0] - P[0]) * r1 + (R[0] - P[0]) * r2;
      pos[i * 3 + 1] = P[1] + (Q[1] - P[1]) * r1 + (R[1] - P[1]) * r2;
      pos[i * 3 + 2] = (rand() - 0.5) * DEPTH;
      const src = b.shardOf[f.c];
      cen.set(src.cen, i * 3); vel.set(src.vel, i * 3); axis.set(src.axis, i * 3); del[i] = src.delay;
      seed[i * 4] = rand(); seed[i * 4 + 1] = Math.pow(rand(), 2.2); seed[i * 4 + 2] = rand(); seed[i * 4 + 3] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aCenter", new THREE.BufferAttribute(cen, 3));
    geo.setAttribute("aVel", new THREE.BufferAttribute(vel, 3));
    geo.setAttribute("aAxis", new THREE.BufferAttribute(axis, 3));
    geo.setAttribute("aDelay", new THREE.BufferAttribute(del, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const hh = 3 * tanH;
    dustU = {
      uShatter: gu.uShatter, uDissolve: gu.uDissolve, uFlow: { value: 0 }, uTime: { value: st.time }, uPx: { value: pxPerUnit() },
      uWaveOrigin: { value: new THREE.Vector3(camEnd.x, camEnd.y - hh * 0.28, camEnd.z - 3) },
      uWaveSize: { value: new THREE.Vector2(hh * aspect * 1.15, hh) },
      uAlpha: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: SPARK_FRAG, uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  /**
   * Strike the glass at a point on screen (NDC, -1..1). Plays the whole break and
   * hand-off; calls back as the page shows through and when the welcome is over.
   */
  function shatter(ndcX: number, ndcY: number, cb: ShatterCallbacks) {
    if (broken) return null;
    broken = true;
    intro.progress(1);
    const ndc = new THREE.Vector2(THREE.MathUtils.clamp(ndcX, -1, 1), THREE.MathUtils.clamp(ndcY, -1, 1));
    const impact = paneHit(ndc);
    const rand = mulberry32((Math.abs(impact[0] * 7919 + impact[1] * 104729) | 0) + 11);
    const { cells, reach } = fracture(impact, W / 2, H / 2, rand, high);
    paintCracks(cells, impact, reach, rand);
    const built = buildShards(cells, impact, reach, rand);
    pane.geometry.dispose();
    pane.geometry = built.geo;
    gu.uImpact.value.set(impact[0], impact[1]);
    gu.uRmax.value = reach;
    gu.uPane.value.set(W, H);
    dust = buildDust(built, rand);
    scene.add(dust);

    const flow = (dustU as { uFlow: THREE.IUniform }).uFlow;
    const tl = gsap.timeline({ onComplete: cb.onDone });
    tl
      // 0-150ms: the strike. The surface rings, the core crushes, a flash in the gold.
      .to(gu.uPop, { value: 1, duration: 0.12, ease: "power3.out" }, 0)
      .fromTo(gu.uRipple, { value: 0.001 }, { value: 1, duration: 0.62, ease: "power2.out" }, 0)
      .to(gu.uCrack, { value: 0.05, duration: 0.15, ease: "power2.out" }, 0)
      .fromTo(backU.uFlash, { value: 0 }, { value: 1, duration: 0.08, ease: "power2.out" }, 0)
      .to(backU.uFlash, { value: 0, duration: 0.9, ease: "sine.out" }, 0.08)
      .to(gu.uSheen, { value: 0, duration: 0.5, ease: "sine.out" }, 0)
      .to(st, { parallax: 0, duration: 1.2, ease: "sine.inOut" }, 0)
      // 150-450ms: the fracture runs out to the frame.
      .to(gu.uCrack, { value: 1, duration: 0.3, ease: "power1.out" }, 0.15)
      // 450-1400ms: slow-motion break; 1400-2200ms: the camera passes through.
      .to(gu.uShatter, { value: 2.4, duration: 2.35, ease: "none" }, 0.45)
      .to(gu.uEdge, { value: 1, duration: 0.5, ease: "sine.out" }, 0.45)
      .to(gu.uCrackLight, { value: 0.35, duration: 1.0, ease: "sine.inOut" }, 0.5)
      .to(st, { cam: 1, duration: 2.0, ease: "power3.inOut" }, 0.55)
      // The shards burn into dust as the camera passes through them. They must be gone
      // before the room fades: glass can only refract what is opaque behind it.
      .to(gu.uDissolve, { value: 1, duration: 0.6, ease: "power1.in" }, 1.75)
      // 2200-2800ms: the dust drifts into the silk, the room fades, the page comes through.
      .to(moteU.uAlpha, { value: 0, duration: 0.7, ease: "sine.in" }, 2.1)
      .to(backU.uOpacity, { value: 0, duration: 0.55, ease: "sine.inOut", onUpdate: () => cb.onBackdrop(backU.uOpacity.value) }, 2.25)
      .add(cb.onReveal, 2.2)
      .to(flow, { value: 1, duration: 0.85, ease: "sine.inOut" }, 2.05)
      .add(() => {}, 2.8);
    if (import.meta.env.DEV) Object.assign(window, { __introTl: tl, __crack: crackCanvas });
    return tl;
  }

  return {
    /** Pointer in NDC (-1..1); drives the reflections, the hotspot and the parallax. */
    setPointer(x: number, y: number) { ptrTarget.set(x, y); },
    shatter,
    dispose() {
      gsap.ticker.remove(frameAdapter);
      intro.kill();
      window.removeEventListener("resize", onResize);
      pane.geometry.dispose();
      glass.dispose();
      backdrop.geometry.dispose();
      backMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      if (dust) { dust.geometry.dispose(); (dust.material as THREE.Material).dispose(); }
      [monoTex, crackTex, glowTex, env].forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
