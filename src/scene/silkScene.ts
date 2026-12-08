import * as THREE from "three";
import { gsap } from "../motion/gsap";
import { sceneState } from "../motion/sceneState";

/* 2D simplex noise — Ashima Arts / Stefan Gustavson (MIT) */
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));
  vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
  vec4 x12=x0.xyxy+C.xxzz;
  x12.xy-=i1;
  i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
  vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0);
  m=m*m; m=m*m;
  vec3 x=2.0*fract(p*C.www)-1.0;
  vec3 h=abs(x)-0.5;
  vec3 ox=floor(x+0.5);
  vec3 a0=x-ox;
  m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
  vec3 g;
  g.x=a0.x*x0.x+h.x*x0.y;
  g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.0*dot(m,g);
}`;

const RIBBON_VERT = /* glsl */ `
uniform float uTime, uReveal, uScroll, uLift;
uniform vec2 uView, uStart, uEnd;
uniform float uAmp, uFreq, uPhase, uSpeed, uWidth, uTwist, uDepth;
varying vec3 vNormal; varying vec3 vView; varying float vU; varying float vV;
${NOISE}
vec3 pathAt(float u){
  float t = uTime*uSpeed + uScroll*5.0;
  vec2 base = mix(uStart, uEnd, u);
  vec2 dir = normalize(uEnd - uStart);
  vec2 perp = vec2(-dir.y, dir.x);
  float wave = sin(u*uFreq + t + uPhase)*uAmp
             + sin(u*uFreq*0.53 - t*0.7 + uPhase*1.7)*uAmp*0.6
             + snoise(vec2(u*1.4 + t*0.12, uPhase))*uAmp*0.55;
  vec2 p = base + perp*wave;
  p.y += uLift;
  float z = sin(u*3.1 + t*0.8 + uPhase)*0.7 + uDepth;
  return vec3(p*uView, z);
}
void main(){
  float u = uv.x; float v = uv.y - 0.5;
  float t = uTime*uSpeed + uScroll*5.0;
  vec3 P = pathAt(u);
  vec3 T = normalize(pathAt(min(u+0.004,1.0)) - pathAt(max(u-0.004,0.0)));
  vec3 N0 = normalize(cross(T, vec3(0.0,0.0,1.0)));
  vec3 B0 = cross(N0, T);
  float a = u*uTwist + sin(t*0.55 + u*4.5 + uPhase)*0.8;
  vec3 W = cos(a)*N0 + sin(a)*B0;
  float taper = 0.22 + 0.78*smoothstep(0.0,0.32,u)*smoothstep(1.0,0.62,u);
  float w = uWidth*uView.y*taper*(0.9 + 0.1*sin(t*0.9 + u*7.0));
  vec3 pos = P + W*v*w;
  vec4 mv = modelViewMatrix*vec4(pos,1.0);
  vNormal = normalize(normalMatrix*normalize(cross(T, W)));
  vView = normalize(-mv.xyz);
  vU = u; vV = v;
  gl_Position = projectionMatrix*mv;
}`;

const RIBBON_FRAG = /* glsl */ `
uniform float uTime, uReveal, uOpacity, uIntensity;
uniform vec3 uColorA, uColorB;
varying vec3 vNormal; varying vec3 vView; varying float vU; varying float vV;
${NOISE}
void main(){
  vec3 n = normalize(vNormal);
  if(!gl_FrontFacing) n = -n;
  vec3 V = normalize(vView);
  vec3 L = normalize(vec3(0.35, 0.75, 0.6));
  float facing = abs(dot(n, V));
  float sheen = pow(1.0 - facing, 2.2);
  vec3 H = normalize(L + V);
  float spec = pow(abs(dot(n, H)), 48.0);
  float diff = 0.35 + 0.65*abs(dot(n, L));
  float fib = 0.5 + 0.5*sin(vV*150.0 + snoise(vec2(vU*9.0, vV*2.0 + uTime*0.05))*5.0);
  float edge = smoothstep(0.5, 0.34, abs(vV));
  float rim = smoothstep(0.40, 0.48, abs(vV))*smoothstep(0.5, 0.47, abs(vV));
  float ends = smoothstep(0.0, 0.08, vU)*smoothstep(1.0, 0.9, vU);
  float reveal = smoothstep(uReveal*1.2, uReveal*1.2 - 0.18, vU);
  vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 1.0, vU*0.8 + 0.25*sin(uTime*0.25 + vV*3.0)));
  col = col*diff*1.15 + uColorB*sheen*1.1 + vec3(1.0, 0.92, 0.75)*(spec*0.55 + rim*0.35);
  float alpha = (0.17 + 0.75*sheen + 0.12*fib + spec*0.5 + rim*0.4)*edge*ends*reveal*uOpacity*uIntensity;
  alpha = min(alpha, 0.92);
  gl_FragColor = vec4(col*alpha, alpha);
}`;

const DUST_VERT = /* glsl */ `
uniform float uTime, uPixel, uScroll;
attribute vec3 aSeed;
varying float vAlpha;
void main(){
  vec3 p = position;
  float range = 7.0;
  p.y = mod(p.y + uTime*(0.05 + aSeed.x*0.12) + uScroll*2.0 + range*0.5, range) - range*0.5;
  p.x += sin(uTime*0.25 + aSeed.y*6.28)*0.25;
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  gl_PointSize = (2.0 + aSeed.z*5.0)*uPixel*(9.0/ -mv.z);
  vAlpha = 0.25 + 0.75*(0.5 + 0.5*sin(uTime*(0.6 + aSeed.y) + aSeed.x*20.0));
  gl_Position = projectionMatrix*mv;
}`;

const DUST_FRAG = /* glsl */ `
uniform float uIntensity, uReveal;
varying float vAlpha;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d);
  a = a*a*vAlpha*0.75*uIntensity*uReveal;
  gl_FragColor = vec4(vec3(1.0, 0.82, 0.52)*a, a);
}`;

type RibbonDef = {
  start: [number, number];
  end: [number, number];
  amp: number; freq: number; phase: number; speed: number;
  width: number; twist: number; depth: number; opacity: number;
  a: string; b: string;
};

const RIBBONS: RibbonDef[] = [
  // Emerald silk, falling from top-right across the halo to bottom-left.
  { start: [1.05, 1.25], end: [-1.2, -0.6], amp: 0.2, freq: 3.4, phase: 1.3, speed: 0.22, width: 0.85, twist: 1.9, depth: -0.6, opacity: 1.0, a: "#14503a", b: "#9fd4b6" },
  // Champagne-gold silk, rising from bottom-left toward the panel.
  { start: [-1.2, -0.95], end: [0.85, 0.12], amp: 0.17, freq: 4.2, phase: 4.1, speed: 0.2, width: 0.62, twist: 2.2, depth: 0.6, opacity: 1.0, a: "#9a6420", b: "#ffd99a" },
  // Thin gold thread low across the frame.
  { start: [-1.2, -0.78], end: [1.2, -0.5], amp: 0.12, freq: 5.5, phase: 2.2, speed: 0.26, width: 0.16, twist: 3.0, depth: 1.0, opacity: 0.75, a: "#b98436", b: "#ffe2a8" },
];

export type SilkQuality = "high" | "low";

export function createSilkScene(canvas: HTMLCanvasElement, opts: { quality: SilkQuality; still: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio || 1, opts.quality === "high" ? 1.75 : 1);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 10);
  const view = new THREE.Vector2(1, 1);

  const shared = {
    uTime: { value: 0 },
    uReveal: { value: sceneState.reveal },
    uScroll: { value: 0 },
    uLift: { value: 0 },
    uIntensity: { value: 1 },
    uView: { value: view },
  };

  const segs = opts.quality === "high" ? [360, 18] : [180, 8];
  const geo = new THREE.PlaneGeometry(1, 1, segs[0], segs[1]);
  const materials: THREE.ShaderMaterial[] = [];

  for (const r of RIBBONS) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...shared,
        uStart: { value: new THREE.Vector2(...r.start) },
        uEnd: { value: new THREE.Vector2(...r.end) },
        uAmp: { value: r.amp }, uFreq: { value: r.freq }, uPhase: { value: r.phase },
        uSpeed: { value: r.speed }, uWidth: { value: r.width }, uTwist: { value: r.twist },
        uDepth: { value: r.depth }, uOpacity: { value: r.opacity },
        uColorA: { value: new THREE.Color(r.a) }, uColorB: { value: new THREE.Color(r.b) },
      },
    });
    materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // Golden dust
  const COUNT = opts.quality === "high" ? 420 : 160;
  const pos = new Float32Array(COUNT * 3);
  const seed = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 7;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 4;
    seed[i * 3] = Math.random();
    seed[i * 3 + 1] = Math.random();
    seed[i * 3 + 2] = Math.random() ** 3;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uScroll: shared.uScroll, uIntensity: shared.uIntensity, uReveal: shared.uReveal, uPixel: { value: dpr } },
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    // Narrow screens: keep ribbons from collapsing into thin diagonals.
    view.set(halfH * Math.max(camera.aspect, 0.75), halfH);
    // Phones in portrait: the hero copy covers the lower half, so the ribbons ride
    // higher and cross the portrait. Wider screens keep their framing (bias 0).
    narrowBias = camera.aspect < 0.7 ? 0.32 : 0;
    if (opts.still) render(0);
  };

  let time = 0;
  let narrowBias = 0;
  const lerp = THREE.MathUtils.lerp;
  function render(dt: number) {
    time += dt;
    shared.uTime.value = opts.still ? 6 : time;
    shared.uReveal.value = sceneState.reveal;
    shared.uScroll.value = lerp(shared.uScroll.value, sceneState.scroll, opts.still ? 1 : 0.08);
    shared.uLift.value = lerp(shared.uLift.value, sceneState.lift + narrowBias, opts.still ? 1 : 0.05);
    // A still frame has to suit every section, so it sits at a quieter fixed level.
    shared.uIntensity.value = opts.still ? 0.45 : lerp(shared.uIntensity.value, sceneState.intensity, 0.06);
    if (!opts.still) {
      camera.position.x = lerp(camera.position.x, sceneState.pointerX * 0.35, 0.04);
      camera.position.y = lerp(camera.position.y, sceneState.pointerY * 0.22 - sceneState.scroll * 0.4, 0.04);
      camera.lookAt(0, -sceneState.scroll * 0.4, 0);
    }
    renderer.render(scene, camera);
  }

  const tick = (_t: number, deltaMs: number) => {
    if (document.hidden) return;
    render(Math.min(deltaMs, 50) / 1000);
  };

  resize();
  window.addEventListener("resize", resize, { passive: true });
  if (!opts.still) gsap.ticker.add(tick);
  else render(0);

  /** Re-render once when a still scene's state changes. */
  const refresh = () => { if (opts.still) render(0); };

  return {
    refresh,
    dispose() {
      gsap.ticker.remove(tick);
      window.removeEventListener("resize", resize);
      geo.dispose();
      dustGeo.dispose();
      materials.forEach((m) => m.dispose());
      dustMat.dispose();
      renderer.dispose();
    },
  };
}
