import * as THREE from "three";
import { gsap } from "../../motion/gsap";
import { drawMonogram, mulberry32, runWhileVisible, sampleCanvas, type Quality } from "../../scene/gl";
import { createRenderer } from "../../scene/glThree";

/**
 * Closing scene: champagne dust drifts, is drawn toward the centre in a slow
 * vortex, then unwinds the other way and settles into the HD monogram, the same
 * mark that shattered at the start. A light sweep passes over it now and then.
 * World units are CSS pixels of the host, so the monogram lands exactly on its slot.
 */

const VERT = /* glsl */ `
uniform float uT, uTime, uPixel, uSweep, uDepthK;
uniform vec3 uCenter;
attribute vec3 aStart; attribute vec3 aTarget; attribute vec4 aSeed; // x delay, y size, z phase, w ambient
varying float vA; varying float vGlow;
vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
void main(){
  float t = uTime;
  // Ambient drift for every particle.
  vec3 drift = vec3(sin(t*0.25 + aSeed.z*6.28)*18.0, sin(t*0.18 + aSeed.z*9.0)*14.0 + t*6.0*(aSeed.x - 0.5), cos(t*0.2 + aSeed.z*4.0)*30.0);
  vec3 start = aStart + drift;
  float local = clamp((uT - aSeed.x*0.25)/0.75, 0.0, 1.0);
  float k1 = smoothstep(0.0, 0.55, local);
  float k2 = smoothstep(0.4, 1.0, local);
  // 1) Drawn inward on a tightening spiral.
  vec3 r0 = start - uCenter;
  vec3 p1 = uCenter + vec3(rot(r0.xy*(1.0 - 0.88*k1), k1*5.0 + aSeed.z), r0.z*(1.0 - k1));
  // 2) The vortex reverses and unwinds onto the monogram.
  vec3 rt = aTarget - uCenter;
  vec3 p2 = uCenter + vec3(rot(rt.xy, -(1.0 - k2)*3.2), rt.z + (1.0 - k2)*180.0*sin(aSeed.z*6.28));
  vec3 pos = mix(p1, p2, k2);
  // Settled: a soft shimmer; ambient motes never assemble.
  pos += vec3(sin(t*1.3 + aSeed.z*40.0), cos(t*1.1 + aSeed.z*30.0), 0.0)*1.2*k2;
  pos = mix(pos, start, aSeed.w);
  vec4 mv = modelViewMatrix*vec4(pos, 1.0);
  float persp = uDepthK / -mv.z;
  gl_PointSize = (1.9 + aSeed.y*3.2)*uPixel*persp*(1.0 + aSeed.w*0.5);
  float tw = 0.55 + 0.45*sin(t*(1.0 + aSeed.y*2.0) + aSeed.z*50.0);
  vA = mix((0.55 + 0.45*tw)*(1.0 + k2*0.8), 0.25 + 0.35*tw, aSeed.w);
  // Light sweep across the settled monogram.
  vGlow = smoothstep(60.0, 0.0, abs(aTarget.x - uSweep + aTarget.y*0.35))*k2*(1.0 - aSeed.w);
  gl_Position = projectionMatrix*mv;
}`;

const FRAG = /* glsl */ `
varying float vA; varying float vGlow;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a = a*a*vA*(1.0 + vGlow*1.8);
  vec3 col = mix(vec3(1.0, 0.8, 0.5), vec3(1.0, 0.95, 0.82), vGlow);
  gl_FragColor = vec4(col*a, a);
}`;

export function createDust(canvas: HTMLCanvasElement, host: HTMLElement, slot: HTMLElement, opts: { quality: Quality; still: boolean }) {
  const high = opts.quality === "high";
  const renderer = createRenderer(canvas, opts.quality, { antialias: false });
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 6000);

  const COUNT = high ? 14000 : 4000;
  const AMBIENT = 0.28;
  const rand = mulberry32(2026);
  const start = new Float32Array(COUNT * 3);
  const target = new Float32Array(COUNT * 3);
  const seed = new Float32Array(COUNT * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
  geo.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
  geo.setAttribute("aTarget", new THREE.BufferAttribute(target, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  for (let i = 0; i < COUNT; i++) {
    seed[i * 4] = rand();
    seed[i * 4 + 1] = Math.pow(rand(), 2.5);
    seed[i * 4 + 2] = rand();
    seed[i * 4 + 3] = rand() < AMBIENT ? 1 : 0;
  }

  const uniforms = {
    uT: { value: opts.still ? 1 : 0 },
    uTime: { value: 0 },
    uPixel: { value: renderer.getPixelRatio() },
    uSweep: { value: -9999 },
    uDepthK: { value: 1000 },
    uCenter: { value: new THREE.Vector3() },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  /** Lay out start field and monogram targets in host pixel space. */
  let slotBox = { x: 0, y: 0, w: 1, h: 1 };
  function layout() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const dist = (h / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(w / 2, -h / 2, dist);
    camera.lookAt(w / 2, -h / 2, 0);
    camera.near = 1; camera.far = dist * 4;
    camera.updateProjectionMatrix();
    uniforms.uDepthK.value = dist;

    const hr = host.getBoundingClientRect();
    const sr = slot.getBoundingClientRect();
    slotBox = { x: sr.left - hr.left, y: sr.top - hr.top, w: sr.width, h: sr.height };
    const cx = slotBox.x + slotBox.w / 2, cy = slotBox.y + slotBox.h / 2;
    uniforms.uCenter.value.set(cx, -cy, 0);

    // Sample the monogram from an offscreen canvas sized to the slot.
    const mw = Math.max(64, Math.round(slotBox.w)), mh = Math.max(32, Math.round(slotBox.h));
    const mc = document.createElement("canvas");
    mc.width = mw; mc.height = mh;
    const mctx = mc.getContext("2d", { willReadFrequently: true })!;
    drawMonogram(mctx, mw, mh, { fill: "#fff", size: mh * 0.95 });
    const pts = sampleCanvas(mctx, mw, mh, COUNT, rand);
    for (let i = 0; i < COUNT; i++) {
      const k = (i % (pts.length / 2)) * 2;
      target[i * 3] = slotBox.x + pts[k];
      target[i * 3 + 1] = -(slotBox.y + pts[k + 1]);
      target[i * 3 + 2] = (rand() - 0.5) * 6;
      start[i * 3] = rand() * w;
      start[i * 3 + 1] = -rand() * h;
      start[i * 3 + 2] = (rand() - 0.5) * 500;
    }
    geo.attributes.aStart.needsUpdate = true;
    geo.attributes.aTarget.needsUpdate = true;
    if (opts.still) render(0);
  }

  const ro = new ResizeObserver(() => layout());
  ro.observe(host);
  layout();

  function render(dt: number) {
    if (!opts.still) uniforms.uTime.value += dt;
    renderer.render(scene, camera);
  }

  const stop = opts.still ? () => {} : runWhileVisible(host, gsap.ticker, render);
  if (opts.still) render(0);

  let sweepLoop: gsap.core.Tween | null = null;
  let formedCall: gsap.core.Tween | null = null;
  return {
    /** Plays the assembly; resolves when the monogram has formed. */
    assemble(onFormed: () => void) {
      if (opts.still) { onFormed(); return; }
      gsap.to(uniforms.uT, {
        value: 1, duration: 3.4, ease: "power1.inOut",
        onComplete: () => {
          sweepLoop = gsap.fromTo(uniforms.uSweep, { value: slotBox.x - 200 }, { value: slotBox.x + slotBox.w + 300, duration: 2.2, ease: "power2.inOut", repeat: -1, repeatDelay: 4.5 });
        },
      });
      formedCall = gsap.delayedCall(2.4, onFormed);
    },
    dispose() {
      stop();
      ro.disconnect();
      sweepLoop?.kill();
      formedCall?.kill();
      gsap.killTweensOf(uniforms.uT);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}
