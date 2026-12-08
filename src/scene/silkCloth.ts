import * as THREE from "three";
import { gsap } from "../motion/gsap";
import { sceneState } from "../motion/sceneState";
import { GLSL_NOISE, runWhileVisible, type Quality } from "./gl";
import { createRenderer } from "./glThree";

/**
 * Hero backdrop: three sheets of draped silk (background, middle, foreground)
 * with real folds, anisotropic sheen and a soft press under the cursor.
 * Wind and fold depth rise as the visitor scrolls away from the hero.
 */

const VERT = /* glsl */ `
uniform float uTime, uAmp, uSpeed, uScroll, uSeed, uPush, uRipple;
uniform vec2 uPointer, uFold;
varying vec3 vN; varying vec3 vPos; varying float vH; varying vec2 vUv; varying vec3 vT;
${GLSL_NOISE}
float cloth(vec2 p){
  float t = uTime*uSpeed;
  vec2 d = normalize(uFold);
  float a = dot(p, d);
  float b = dot(p, vec2(-d.y, d.x));
  // Long diagonal folds, bent by slow noise so no two folds are parallel.
  float f = sin(a*0.85 + t*0.45 + snoise(vec2(b*0.16 + uSeed, t*0.035))*2.0)*0.5;
  f += sin(a*1.9 - t*0.6 + b*0.25 + uSeed)*0.12;
  f += snoise(vec2(p.x*0.2 + t*0.05 + uSeed, p.y*0.2 - t*0.04))*0.55;
  // Gusts of wind travelling across the sheet.
  f += snoise(vec2(a*0.5 - t*0.6, b*0.15 + uSeed))*0.22*(0.6 + uScroll*1.6);
  f *= uAmp*(1.0 + uScroll*0.6);
  // The cursor presses into the fabric and leaves a fading ripple.
  float r = distance(p, uPointer);
  f -= exp(-r*r*0.9)*uPush;
  f += sin(r*5.0 - uTime*4.0)*exp(-r*0.9)*uRipple*0.12;
  return f;
}
void main(){
  vec3 p = position;
  float h = cloth(p.xy);
  float e = 0.04;
  float hx = cloth(p.xy + vec2(e, 0.0));
  float hy = cloth(p.xy + vec2(0.0, e));
  vec3 n = normalize(vec3(h - hx, h - hy, e));
  p.z += h;
  vH = h;
  vUv = uv;
  vec4 wp = modelMatrix*vec4(p, 1.0);
  vPos = wp.xyz;
  vN = normalize(mat3(modelMatrix)*n);
  vec2 fd = normalize(uFold);
  vT = normalize(mat3(modelMatrix)*vec3(-fd.y, fd.x, 0.0));
  gl_Position = projectionMatrix*viewMatrix*wp;
}`;

const FRAG = /* glsl */ `
uniform vec3 uDeep, uBase, uSheen, uGlint;
uniform float uOpacity, uSheenK, uReveal;
varying vec3 vN; varying vec3 vPos; varying float vH; varying vec2 vUv; varying vec3 vT;
void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vPos);
  vec3 L = normalize(vec3(0.55, 0.7, 0.65));
  vec3 L2 = normalize(vec3(-0.6, -0.2, 0.5));
  vec3 H = normalize(L + V);
  // Kajiya-Kay: silk shines along its threads, not as a round hotspot.
  vec3 T = normalize(vT - N*dot(vT, N));
  float th = dot(T, H);
  float aniso = pow(sqrt(max(0.0, 1.0 - th*th)), 60.0);
  float aniso2 = pow(sqrt(max(0.0, 1.0 - th*th)), 9.0);
  float diff = 0.22 + 0.78*max(dot(N, L), 0.0);
  float fill = max(dot(N, L2), 0.0)*0.25;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  // Valleys between folds fall into shadow.
  float occl = smoothstep(-0.9, 0.5, vH);
  vec3 col = mix(uDeep, uBase, diff*occl) + uBase*fill;
  col += uSheen*aniso2*0.12*uSheenK*occl + uGlint*aniso*0.32*uSheenK*occl;
  col += uSheen*fres*0.08;
  // Fade into the page at every edge.
  float m = smoothstep(0.0, 0.22, vUv.x)*smoothstep(1.0, 0.7, vUv.x)*smoothstep(0.0, 0.25, vUv.y)*smoothstep(1.0, 0.72, vUv.y);
  float a = uOpacity*m*(0.45 + 0.4*occl + aniso*0.25)*uReveal;
  // Linear → sRGB before premultiplying, so faint silk stays dark instead of milky.
  col = pow(max(col, 0.0), vec3(1.0/2.2));
  gl_FragColor = vec4(col*a, a);
}`;

type Layer = {
  z: number; w: number; h: number; rot: number; x: number; y: number;
  amp: number; speed: number; fold: [number, number]; seed: number;
  deep: string; base: string; sheen: string; glint: string; sheenK: number; opacity: number; depth: number;
};

const LAYERS: Layer[] = [
  // Background: a wide, dim emerald drape filling the frame.
  { z: -4, w: 30, h: 18, rot: -0.12, x: 1.5, y: 0.5, amp: 1.0, speed: 0.6, fold: [0.9, 0.45], seed: 1.7, deep: "#040907", base: "#123526", sheen: "#4f8a6d", glint: "#a9d2bb", sheenK: 0.55, opacity: 0.9, depth: 0.25 },
  // Middle: emerald silk crossing behind the halo, catching champagne light.
  { z: -1.2, w: 20, h: 9, rot: 0.32, x: 2.4, y: -0.6, amp: 0.85, speed: 0.75, fold: [1.0, 0.25], seed: 4.2, deep: "#06110c", base: "#1b4a35", sheen: "#c9a362", glint: "#f3dcaa", sheenK: 0.85, opacity: 0.62, depth: 0.6 },
  // Foreground: a translucent champagne veil low in the frame.
  { z: 1.6, w: 16, h: 5.5, rot: -0.22, x: 3.2, y: -3.1, amp: 0.55, speed: 0.9, fold: [1.0, -0.15], seed: 8.9, deep: "#2a1b08", base: "#8a6328", sheen: "#e8c27e", glint: "#fbe7c0", sheenK: 0.9, opacity: 0.3, depth: 1.0 },
];

export function createHeroSilk(canvas: HTMLCanvasElement, host: HTMLElement, opts: { quality: Quality; still: boolean }) {
  const renderer = createRenderer(canvas, opts.quality, { antialias: true });
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  camera.position.set(0, 0, 12);

  const shared = {
    uTime: { value: 8 },
    uScroll: { value: 0 },
    uPointer: { value: new THREE.Vector2(99, 99) },
    uPush: { value: 0 },
    uRipple: { value: 0 },
    uReveal: { value: 0 },
  };
  const segs = opts.quality === "high" ? [220, 110] : [90, 46];
  const meshes: { mesh: THREE.Mesh; layer: Layer; mat: THREE.ShaderMaterial }[] = [];
  for (const l of LAYERS) {
    const geo = new THREE.PlaneGeometry(l.w, l.h, Math.round(segs[0] * l.w / 30) + 40, Math.round(segs[1] * l.h / 18) + 20);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...shared,
        uPointer: { value: new THREE.Vector2(99, 99) },
        uAmp: { value: l.amp }, uSpeed: { value: l.speed }, uSeed: { value: l.seed },
        uFold: { value: new THREE.Vector2(...l.fold) },
        uDeep: { value: new THREE.Color(l.deep) }, uBase: { value: new THREE.Color(l.base) },
        uSheen: { value: new THREE.Color(l.sheen) }, uGlint: { value: new THREE.Color(l.glint) },
        uSheenK: { value: l.sheenK }, uOpacity: { value: l.opacity },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(l.x, l.y, l.z);
    mesh.rotation.set(-0.35, 0.08, l.rot);
    mesh.frustumCulled = false;
    scene.add(mesh);
    meshes.push({ mesh, layer: l, mat });
  }

  /* Pointer in world space with lag, plus a ripple driven by pointer speed. */
  const pointer = new THREE.Vector2(0, 0);
  const smooth = new THREE.Vector2(0, 0);
  let lastX = 0, lastY = 0, speed = 0, inside = 0;
  const onMove = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
    speed = Math.min(1.5, speed + Math.hypot(nx - lastX, ny - lastY) * 4);
    lastX = nx; lastY = ny;
    pointer.set(nx, ny);
    inside = 1;
  };
  const onLeave = () => { inside = 0; };
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (fine && !opts.still) {
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
  }

  const halfView = new THREE.Vector2(1, 1);
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    halfView.set(hh * camera.aspect, hh);
    // Narrow screens: draw the silk higher so it frames the figure, not the copy.
    const narrow = camera.aspect < 1;
    meshes.forEach(({ mesh, layer }) => {
      mesh.position.x = narrow ? layer.x * 0.3 : layer.x;
      mesh.position.y = narrow ? layer.y + 1.6 : layer.y;
    });
    if (opts.still) render(0);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  const lerp = THREE.MathUtils.lerp;
  const local = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  function render(dt: number) {
    shared.uTime.value += opts.still ? 0 : dt;
    const heroH = host.clientHeight || window.innerHeight;
    const scroll = Math.min(1, Math.max(0, window.scrollY / heroH));
    shared.uScroll.value = lerp(shared.uScroll.value, scroll, opts.still ? 1 : 0.08);
    shared.uReveal.value = lerp(shared.uReveal.value, Math.max(0.35, sceneState.reveal), opts.still ? 1 : 0.05);
    if (opts.still) shared.uReveal.value = 1;

    speed *= 0.94;
    smooth.lerp(pointer, 0.08);
    shared.uPush.value = lerp(shared.uPush.value, inside * 0.55, 0.05);
    shared.uRipple.value = lerp(shared.uRipple.value, speed, 0.1);

    // Each sheet gets the cursor in its own local coordinates.
    meshes.forEach(({ mesh, mat }) => {
      tmp.set(smooth.x * halfView.x, smooth.y * halfView.y, 0);
      local.copy(tmp);
      mesh.worldToLocal(local);
      (mat.uniforms.uPointer.value as THREE.Vector2).set(local.x, local.y);
    });

    // Camera drifts with the cursor (layers separate in depth) and lifts with scroll.
    if (!opts.still) {
      camera.position.x = lerp(camera.position.x, smooth.x * 0.6, 0.05);
      camera.position.y = lerp(camera.position.y, smooth.y * 0.35 + shared.uScroll.value * 1.2, 0.05);
      camera.lookAt(0, shared.uScroll.value * 2.2, -2);
    }
    renderer.render(scene, camera);
  }

  resize();
  const stop = opts.still ? () => {} : runWhileVisible(host, gsap.ticker, render, "0px");
  if (opts.still) render(0);

  return {
    dispose() {
      stop();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      meshes.forEach(({ mesh, mat }) => { mesh.geometry.dispose(); mat.dispose(); });
      renderer.dispose();
    },
  };
}
