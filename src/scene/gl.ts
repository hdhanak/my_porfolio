/** Shared helpers for every WebGL piece on the page. Kept free of three.js so it can load eagerly. */

export type Quality = "high" | "low";

export function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

let webglCache: boolean | null = null;
/** Cached check, safe to call during render. */
export function webglAvailable() {
  if (typeof window === "undefined") return false;
  webglCache ??= hasWebGL();
  return webglCache;
}

export function pickQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  return weak || window.matchMedia("(max-width: 768px)").matches ? "low" : "high";
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Runs `frame` on GSAP's ticker only while `el` is on screen and the tab is visible.
 * Returns a stop function.
 */
export function runWhileVisible(el: Element, ticker: { add: (f: (t: number, d: number) => void) => void; remove: (f: (t: number, d: number) => void) => void }, frame: (dt: number) => void, rootMargin = "120px") {
  let on = false;
  const tick = (_t: number, deltaMs: number) => {
    if (document.hidden) return;
    frame(Math.min(deltaMs, 50) / 1000);
  };
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !on) { ticker.add(tick); on = true; }
    else if (!e.isIntersecting && on) { ticker.remove(tick); on = false; }
  }, { rootMargin });
  io.observe(el);
  return () => { io.disconnect(); if (on) ticker.remove(tick); };
}

/** Wait for the display face so canvas-drawn type matches the page. */
export async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load('400 64px "Cormorant Garamond"'),
      document.fonts.load('italic 400 64px "Cormorant Garamond"'),
      document.fonts.load('500 64px "Cormorant Garamond"'),
      document.fonts.load('400 32px "Manrope Variable"'),
    ]);
  } catch { /* fall back to whatever is loaded */ }
}

export const DISPLAY_FONT = '"Cormorant Garamond", "Iowan Old Style", "Times New Roman", serif';
export const SANS_FONT = '"Manrope Variable", "Manrope", system-ui, sans-serif';

/** Antique-gold gradient for 2D canvas type, matching .gold-text. */
export function goldGradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#f6d89a");
  g.addColorStop(0.35, "#dfa94e");
  g.addColorStop(0.62, "#fff0c8");
  g.addColorStop(1, "#a8742a");
  return g;
}

/** Wrap text into lines that fit `width`. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Draws the HD monogram (with its gold full stop, as in the nav logo) centred in a
 * canvas. Used by the glass intro and the contact finale so both ends match.
 */
export function drawMonogram(ctx: CanvasRenderingContext2D, w: number, h: number, opts: { fill?: string | CanvasGradient; size?: number } = {}) {
  const size = opts.size ?? h * 0.62;
  ctx.save();
  ctx.font = `400 ${size}px ${DISPLAY_FONT}`;
  ctx.textBaseline = "alphabetic";
  const hd = "HD";
  const dot = ".";
  const wHD = ctx.measureText(hd).width;
  const wDot = ctx.measureText(dot).width;
  const x = (w - (wHD + wDot)) / 2;
  const y = h / 2 + size * 0.34;
  ctx.fillStyle = opts.fill ?? goldGradient(ctx, x, y - size, x + wHD, y);
  ctx.fillText(hd, x, y);
  ctx.fillStyle = opts.fill ?? "#dfa94e";
  ctx.fillText(dot, x + wHD, y);
  ctx.restore();
}

/** Simplex noise (Ashima Arts / Stefan Gustavson, MIT): 2D and 3D. */
export const GLSL_NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec2 v){
  const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
  vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
  vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
  vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0); m=m*m; m=m*m;
  vec3 x=2.0*fract(p*C.www)-1.0; vec3 h=abs(x)-0.5; vec3 ox=floor(x+0.5); vec3 a0=x-ox;
  m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
  vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.0*dot(m,g);
}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy; i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

/** Deterministic PRNG so fractures and particle fields are the same on every visit. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Samples points inside the opaque pixels of a canvas (for particle targets). */
export function sampleCanvas(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, rand: () => number) {
  const data = ctx.getImageData(0, 0, w, h).data;
  const pts: number[] = [];
  const candidates: number[] = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > 128) candidates.push(x, y);
  const n = candidates.length / 2;
  for (let i = 0; i < count && n > 0; i++) {
    const k = Math.floor(rand() * n);
    pts.push(candidates[k * 2] + rand() * 2 - 1, candidates[k * 2 + 1] + rand() * 2 - 1);
  }
  return pts;
}
