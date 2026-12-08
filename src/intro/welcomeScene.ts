import * as THREE from "three";
import { gsap } from "../motion/gsap";
import { GLSL_NOISE, mulberry32, type Quality } from "../scene/gl";
import { createRenderer } from "../scene/glThree";
import { SHATTER_PACE } from "../motion/introGate";

/**
 * The welcome, as one continuous shot.
 *
 * Before the click: translucent emerald silk folds around the edges of the frame, with
 * champagne-gold light travelling along their hems, a far drape behind them, soft light
 * from above and three depths of floating gold dust. The pointer moves the key light and
 * the parallax. The centre stays dark and clean for the type.
 *
 * On the click: the finished frame (silk, type, dividers, button) is rendered into a
 * texture and laid, pixel for pixel, on a thin pane of glass fractured from the exact
 * point of contact: dense micro-shards at the impact, branching radial cracks, smaller
 * and medium pieces further out. Cracks race across, the pieces release in a cascade
 * from the impact outwards, tumble through three depth families (toward the lens,
 * back into the room, sideways) under gravity, catch a moving gold studio light,
 * and every one of them leaves the frame while the camera pushes through. The homepage,
 * already building underneath, is what the visitor sees through the widening gaps.
 *
 * Every shard is one merged geometry animated in the vertex shader: one draw call.
 */

type Pt = [number, number];
export type PaintItem =
  | { kind: "text"; text: string; left: number; top: number; width: number; height: number; font: string; letterSpacing: number; fill: "gold" | string }
  | { kind: "rule"; left: number; top: number; width: number; height: number; fade: "left" | "right" | "both" }
  | { kind: "diamond"; left: number; top: number; width: number; height: number }
  | { kind: "frame"; left: number; top: number; width: number; height: number; radius: number; stroke: string; lineWidth: number; fill: string }
  | { kind: "arrow"; left: number; top: number; width: number; height: number; stroke: string; lineWidth: number };
export type StrikeCallbacks = { onReveal: () => void; onDone: () => void };
export type WelcomeScene = ReturnType<typeof createWelcomeScene>;

/* ------------------------------------------------------------------ */
/* Fracture                                                            */
/* ------------------------------------------------------------------ */

/** Keep the part of `poly` where nx*x + ny*y <= c (one Sutherland-Hodgman plane). */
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
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}

/**
 * Impact-weighted break: seeds crowd the impact, streak along a few branching radial
 * stress lines and scatter evenly elsewhere. Their Voronoi cells are then cut by random
 * chords (more often near the impact, and always when a cell is too large), so pieces
 * are irregular, sharp and small, with no screen-sized polygons.
 */
function fracture(impact: Pt, W: number, H: number, rand: () => number, seedCount: number) {
  const hw = W / 2, hh = H / 2;
  const seeds: Pt[] = [];
  // Main stress lines, each with a fork part-way out: cracks branch, they do not ring.
  const rays: { a: number; ox: number; oy: number }[] = [];
  const mains = 7 + Math.floor(rand() * 5);
  for (let i = 0; i < mains; i++) {
    const a = (i / mains) * Math.PI * 2 + (rand() - 0.5) * 0.7;
    rays.push({ a, ox: impact[0], oy: impact[1] });
    if (rand() < 0.7) {
      const from = H * (0.15 + rand() * 0.35);
      rays.push({ a: a + (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.4), ox: impact[0] + Math.cos(a) * from, oy: impact[1] + Math.sin(a) * from });
    }
  }
  let guard = 0;
  while (seeds.length < seedCount && guard++ < seedCount * 8) {
    const r = rand();
    let x: number, y: number;
    if (r < 0.42) {
      // Crush zone: radius heavily biased to the impact.
      const rad = H * 0.55 * Math.pow(rand(), 2.1), a = rand() * Math.PI * 2;
      x = impact[0] + Math.cos(a) * rad; y = impact[1] + Math.sin(a) * rad;
    } else if (r < 0.62) {
      // Radial stress lines: thin, elongated pieces along each branch.
      const ray = rays[Math.floor(rand() * rays.length)];
      const rad = H * 1.3 * Math.pow(rand(), 1.3);
      const off = (rand() - 0.5) * 0.05 * (0.4 + rad);
      x = ray.ox + Math.cos(ray.a) * rad - Math.sin(ray.a) * off;
      y = ray.oy + Math.sin(ray.a) * rad + Math.cos(ray.a) * off;
    } else {
      x = (rand() - 0.5) * W; y = (rand() - 0.5) * H;
    }
    if (Math.abs(x) <= hw && Math.abs(y) <= hh) seeds.push([x, y]);
  }

  // Voronoi by clipping the frame against bisectors of nearby seeds, found ring by
  // ring on a grid until no further seed could still cut the cell.
  const rect: Pt[] = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const n = seeds.length;
  const G = Math.sqrt((W * H) / n) * 1.5;
  const gx = Math.ceil(W / G), gy = Math.ceil(H / G);
  const grid: number[][] = Array.from({ length: gx * gy }, () => []);
  const cellOf = (x: number, y: number): [number, number] => [Math.min(gx - 1, Math.floor((x + hw) / G)), Math.min(gy - 1, Math.floor((y + hh) / G))];
  seeds.forEach((s, i) => { const [cx, cy] = cellOf(s[0], s[1]); grid[cy * gx + cx].push(i); });
  const cells: Pt[][] = [];
  for (let i = 0; i < n; i++) {
    const [px, py] = seeds[i];
    const [cx, cy] = cellOf(px, py);
    let poly = rect;
    for (let ring = 0; ring <= Math.max(gx, gy); ring++) {
      let maxR = 0;
      for (const v of poly) maxR = Math.max(maxR, (v[0] - px) ** 2 + (v[1] - py) ** 2);
      if (ring > 1 && ((ring - 1) * G) ** 2 > 4 * maxR) break;
      const near: number[] = [];
      for (let y = cy - ring; y <= cy + ring; y++) for (let x = cx - ring; x <= cx + ring; x++) {
        if (x < 0 || y < 0 || x >= gx || y >= gy) continue;
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== ring) continue;
        for (const j of grid[y * gx + x]) if (j !== i) near.push(j);
      }
      near.sort((a, b) => ((seeds[a][0] - px) ** 2 + (seeds[a][1] - py) ** 2) - ((seeds[b][0] - px) ** 2 + (seeds[b][1] - py) ** 2));
      for (const j of near) {
        const [qx, qy] = seeds[j];
        const nx = qx - px, ny = qy - py;
        if (nx * nx + ny * ny < 1e-12) continue;
        poly = clipHalf(poly, nx, ny, nx * (px + qx) / 2 + ny * (py + qy) / 2);
        if (poly.length < 3) break;
      }
      if (poly.length < 3) break;
    }
    if (poly.length >= 3 && Math.abs(area(poly)) > 1e-6) cells.push(poly);
  }

  // Chord cuts: slivers and wedges, the way glass actually breaks.
  const meanA = (W * H) / n;
  const pieces: Pt[][] = [];
  const split = (poly: Pt[], depth: number) => {
    const a = Math.abs(area(poly));
    const c = centroid(poly);
    const dI = Math.hypot(c[0] - impact[0], c[1] - impact[1]) / H;
    const want = a > meanA * 1.8
      || (a > meanA * 0.18 && rand() < 0.65 * Math.exp(-dI * 2.4))
      || (a > meanA * 0.7 && rand() < 0.35);
    if (depth < 3 && want) {
      const radial = Math.atan2(c[1] - impact[1], c[0] - impact[0]);
      const ang = rand() < 0.6 ? radial + (rand() - 0.5) * 0.9 : rand() * Math.PI;
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const s = Math.sqrt(a) * 0.35;
      const ox = c[0] + (rand() - 0.5) * s, oy = c[1] + (rand() - 0.5) * s;
      const cc = nx * ox + ny * oy;
      const A = clipHalf(poly, nx, ny, cc), B = clipHalf(poly, -nx, -ny, -cc);
      if (A.length >= 3 && B.length >= 3 && Math.abs(area(A)) > 2e-6 && Math.abs(area(B)) > 2e-6) {
        split(A, depth + 1);
        split(B, depth + 1);
        return;
      }
    }
    pieces.push(poly);
  };
  cells.forEach((c) => split(c, 0));
  return pieces;
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const PALETTE = /* glsl */ `
const vec3 DEEP = vec3(0.008, 0.036, 0.024);
const vec3 EMER = vec3(0.028, 0.185, 0.115);
const vec3 SAGE = vec3(0.110, 0.390, 0.255);
const vec3 GOLD = vec3(0.960, 0.740, 0.420);
const vec3 CHAMP = vec3(1.000, 0.905, 0.730);
`;

const SCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** The cloth, light and shadow (rendered at reduced resolution: it is all soft). */
const SILK_FRAG = /* glsl */ `
precision highp float;
uniform float uTime, uAspect, uIntro;
uniform vec2 uPtr;
varying vec2 vUv;
${GLSL_NOISE}
${PALETTE}

float silkH(vec2 p, float t, float s) {
  vec2 r = vec2(0.86 * p.x + 0.5 * p.y, -0.5 * p.x + 0.86 * p.y);
  vec2 w = vec2(snoise(vec2(r.x * 0.32 + s, r.y * 0.5 + t * 0.05)), snoise(vec2(r.x * 0.45 - t * 0.04, r.y * 0.35 + s + 3.7)));
  r += w * vec2(0.35, 0.5);
  float h = sin(r.y * 2.2 + snoise(vec2(r.x * 0.22 + s * 1.7, t * 0.035)) * 2.4 + t * 0.08);
  h += 0.42 * sin(r.y * 4.6 + r.x * 0.5 + w.x * 2.2 - t * 0.11);
  h += 0.1 * snoise(vec2(r.x * 0.7, r.y * 2.4) + t * 0.04);
  return h;
}

vec3 silk(vec2 p, float t, float s, float amp, vec2 lp, float lw) {
  float e = 0.012;
  float h0 = silkH(p, t, s);
  float hx = silkH(p + vec2(e, 0.0), t, s);
  float hy = silkH(p + vec2(0.0, e), t, s);
  vec3 n = normalize(vec3(-(hx - h0) / e * amp, -(hy - h0) / e * amp, 1.0));
  vec3 L = normalize(vec3(lp - p, 1.5));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = max(dot(n, L), 0.0);
  float nh = max(dot(n, H), 0.0);
  float occ = smoothstep(-1.5, 1.3, h0);
  vec3 col = mix(DEEP, EMER, diff * diff * (0.35 + 0.65 * occ));
  col = mix(col, SAGE * 0.6, pow(nh, 6.0) * 0.4 * lw);
  col += GOLD * pow(nh, 34.0) * 0.42 * lw;
  col += CHAMP * pow(nh, 180.0) * 0.4 * lw;
  col += GOLD * pow(1.0 - n.z, 2.0) * 0.12;
  col *= 0.5 + 0.5 * occ;
  return col;
}

// A fold's hem: its gold edge, with pulses of light travelling along it.
vec3 hemLight(float d, float along, float t, float lw, float seed) {
  float hem = exp(-pow((d - 0.014) * 46.0, 2.0));
  float halo = exp(-pow((d - 0.01) * 9.0, 2.0)) * 0.22;
  float run = pow(0.5 + 0.5 * sin(along * 1.7 - t * 0.85 + seed), 10.0);
  run += 0.6 * pow(0.5 + 0.5 * sin(along * 0.9 + t * 0.55 + seed * 2.3), 14.0);
  return GOLD * (hem + halo) * (0.16 + 0.32 * lw) + CHAMP * (hem * 1.1 + halo) * run * 0.9;
}

void main() {
  vec2 uv = vUv;
  float halfW = uAspect * 1.5;
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 3.0;
  float t = uTime;

  // Broad, organic waves of light gliding over the cloth.
  float wave = sin(dot(p, vec2(0.55, 0.83)) * 1.05 - t * 0.33 + snoise(p * 0.33 + t * 0.04) * 1.7);
  float lw = 0.3 + 1.0 * smoothstep(0.05, 1.0, wave);
  vec2 lp = vec2(-0.55 * halfW, 2.2) + vec2(sin(t * 0.07), cos(t * 0.05)) * 0.4 + uPtr * vec2(1.4, 0.9);

  // Far drape, deep in shadow.
  vec3 col = silk(p * 0.9 + uPtr * 0.05, t, 0.0, 0.2, lp, lw) * 0.85;

  // Foreground folds sweep around the edges: lower left, upper right, and a fall on the right.
  vec2 pf = p + uPtr * 0.18;
  float xr = pf.x / halfW;
  float curveA = -1.5 + 0.68 * (1.0 - smoothstep(-1.0, 0.5, xr)) + 0.08 * sin(pf.x * 2.1 + t * 0.07);
  float curveB = 1.5 - 0.74 * smoothstep(-0.1, 1.0, xr) + 0.07 * sin(pf.x * 1.8 - t * 0.06);
  // Scaled to the frame's width, so on a phone the fall stays at the edge, clear of the type.
  float edgeK = min(1.0, halfW / 2.0);
  float curveC = halfW - (0.42 + 0.22 * smoothstep(1.5, -1.5, pf.y)) * edgeK * edgeK + 0.06 * sin(pf.y * 2.3 + t * 0.09) * edgeK;
  float dA = curveA - pf.y, dB = pf.y - curveB, dC = (pf.x - curveC) * 0.9;
  float dF = max(max(dA, dB), dC);
  // Soft atmospheric shadow the near cloth casts on the far one.
  col *= 1.0 - 0.62 * smoothstep(-0.55, 0.0, dF) * step(dF, 0.0);
  if (dF > -0.06) {
    vec3 fc = silk(pf * 1.2 + vec2(4.0, 1.0), t * 1.1, 7.0, 0.32, lp + vec2(0.4, -0.3), lw * 1.15) * 0.92;
    // Translucent: the drape behind glows faintly through the thinner cloth.
    fc += col * 0.22;
    col = mix(col, fc, smoothstep(-0.008, 0.02, dF));
  }
  col += hemLight(dA, pf.x, t, lw, 0.0);
  col += hemLight(dB, -pf.x, t, lw, 2.1);
  col += hemLight(dC, pf.y * 1.4, t, lw, 4.4) * 0.8;

  // Soft light from above, and the glow of its source.
  vec2 src = vec2(-0.3 * halfW, 2.6);
  vec2 dv = p - src;
  float ang = atan(dv.x, -dv.y);
  float rl = length(dv);
  float rays = pow(snoise(vec2(ang * 7.0, t * 0.06)) * 0.5 + 0.5, 2.6);
  rays *= smoothstep(5.5, 0.6, rl) * (0.55 + 0.45 * snoise(vec2(ang * 2.0 - t * 0.03, rl * 0.3 - t * 0.05)));
  col += CHAMP * rays * 0.06;
  col += GOLD * 0.05 * exp(-rl * 0.75);

  // A darker pool under the type, the cursor's warm light, and the lens vignette.
  vec2 c = (uv - vec2(0.5, 0.5)) * vec2(uAspect, 1.0);
  col *= 1.0 - 0.45 * exp(-dot(c * vec2(0.8, 1.5), c * vec2(0.8, 1.5)) * 2.6);
  vec2 pp = (uv - (uPtr * 0.5 + 0.5)) * vec2(uAspect, 1.0);
  col += GOLD * 0.04 * exp(-dot(pp, pp) * 5.0);
  float vig = smoothstep(1.3, 0.25, length((uv - 0.5) * vec2(uAspect * 0.78, 1.0)));
  col *= 0.42 + 0.58 * vig;
  col *= uIntro;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Full-resolution composite: the cloth, the painted type (only for the frozen frame), and dither. */
const COMP_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSilk, uText;
uniform float uTextAlpha;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(uSilk, vUv).rgb;
  vec4 tx = texture2D(uText, vUv);
  col = col * (1.0 - tx.a * uTextAlpha) + tx.rgb * uTextAlpha;
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Per-shard motion. Mirrored in JS (`shardAt`) so every piece can be checked to leave
 * the frame before the shot ends.
 */
const SHARD_VERT = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aVel;
attribute vec3 aSpin;
attribute vec4 aMeta; // release delay, crack arrival (0-1), random, gravity
attribute float aEdge;
attribute float aSide;
uniform float uT, uCrack, uRipple;
uniform vec2 uImpact, uPane;
varying vec2 vUv0, vRest;
varying vec3 vN, vView;
varying float vEdge, vSide, vRand, vLife, vCr, vArr;

mat3 rotA(vec3 a, float g) {
  float s = sin(g), c = cos(g), o = 1.0 - c;
  return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s,
              o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s,
              o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c);
}

void main() {
  float t = max(0.0, uT - aMeta.x);
  float cr = step(0.001, uCrack) * smoothstep(aMeta.y, aMeta.y + 0.05, uCrack);
  vec2 rd = aCenter.xy - uImpact;
  float rl = length(rd);
  vec3 tiltAx = rl > 1e-4 ? vec3(-rd.y / rl, rd.x / rl, 0.0) : vec3(1.0, 0.0, 0.0);
  float rate = length(aSpin);
  vec3 ax = rate > 1e-4 ? aSpin / rate : vec3(0.0, 0.0, 1.0);
  // Angular momentum: a kick at release that settles to a steady tumble.
  float ang = rate * (0.5 * t + 0.5 * (1.0 - exp(-1.8 * t)) / 1.8);
  // Once cracked, each piece sits a hair out of plane, so the cracks catch light.
  mat3 R = rotA(ax, ang) * rotA(tiltAx, cr * (aMeta.z - 0.5) * 0.06);
  // Ballistic: the strike's push with light air drag, and real gravity from the first frame.
  vec3 wp = aCenter + R * position + aVel * ((1.0 - exp(-0.55 * t)) / 0.55);
  wp.y -= 0.5 * aMeta.w * t * t;
  wp.z += cr * (aMeta.z - 0.5) * 0.01;
  // The impact's shock: a single quick dent travelling out, not standing rings.
  float dI = length(aCenter.xy + position.xy - uImpact);
  float front = uRipple * 3.0;
  wp.z -= 0.05 * exp(-pow((dI - front) * 3.2, 2.0)) * (1.0 - uRipple) * step(0.001, uRipple);

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  vN = normalize(mat3(viewMatrix) * (R * normal));
  vView = mv.xyz;
  vRest = aCenter.xy + position.xy;
  vUv0 = vRest / uPane + 0.5;
  vArr = aMeta.y; vEdge = aEdge; vSide = aSide; vRand = aMeta.z; vLife = t; vCr = cr;
}
`;

const SHARD_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSnap;
uniform vec3 uLight;
uniform vec2 uImpact;
uniform float uFlash, uCrack;
varying vec2 vUv0, vRest;
varying vec3 vN, vView;
varying float vEdge, vSide, vRand, vLife, vCr, vArr;
${GLSL_NOISE}
${PALETTE}

// A warm studio around the glass: a gold softbox that travels with the light,
// a champagne strip overhead, a deep emerald floor.
vec3 studio(vec3 R, vec3 L) {
  vec3 e = mix(vec3(0.006, 0.026, 0.017), vec3(0.05, 0.11, 0.08), R.y * 0.5 + 0.5);
  e += GOLD * smoothstep(0.70, 0.96, dot(R, L)) * 1.4;
  e += CHAMP * smoothstep(0.9, 1.0, R.y) * 0.22;
  e += GOLD * 0.35 * smoothstep(0.92, 1.0, dot(R, normalize(vec3(-L.x, 0.2, L.z))));
  return e;
}

void main() {
  float camD = -vView.z;
  if (camD < 0.08) discard;
  vec3 N = normalize(vN);
  // Thin glass is never perfectly flat: a faint ripple breaks reflections into streaks.
  float freed = smoothstep(0.0, 0.3, vLife);
  N = normalize(N + vec3(snoise(vRest * 6.0 + vRand * 5.0), snoise(vRest * 6.0 + 7.3), 0.0) * (0.03 * vCr + 0.09 * freed));
  vec3 V = normalize(-vView);
  vec3 L = normalize(uLight);
  vec3 H = normalize(L + V);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float nh = max(dot(N, H), 0.0);
  float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec3 Rf = reflect(-V, N);
  vec3 env = studio(Rf, L);
  float spec = min(pow(nh, 300.0) * 4.0 + pow(nh, 40.0) * 0.25, 1.2);

  // The welcome frame, carried by the piece it was printed on, refracted as it tilts.
  float isBack = step(N.z, 0.0) * (1.0 - vSide);
  vec2 rd = vRest - uImpact;
  float dI = length(rd);
  vec2 uv = vUv0 + N.xy * 0.012 * vCr;
  vec3 content = texture2D(uSnap, clamp(uv, 0.001, 0.999)).rgb;

  // How much this piece behaves as loose glass: nothing on the intact pane (so the
  // switch from the live frame is invisible), a little once cracked, fully once free.
  float loose = max(vCr * 0.15, freed);
  // Front: the frame, with glass reflections laid over it as it turns away from us.
  vec3 front = content * (1.0 - 0.5 * fres * loose) + (env * (0.1 + fres) + CHAMP * spec) * loose;
  // Back: the same frame seen through tinted glass, mirror-bright where it faces the light.
  vec3 back = content * vec3(0.42, 0.52, 0.46) + env * (0.3 + fres) + CHAMP * spec * 1.2;
  vec3 col = mix(front, back, isBack);

  // Razor-thin edges: hairline cracks that are sharpest near the impact and at the
  // racing crack front, and a lit edge only when a free piece turns into the light.
  float w = fwidth(vEdge);
  float bevel = 1.0 - smoothstep(0.0, min(w * 1.2, 0.06), 1.0 - vEdge);
  vec2 inFrame = min(vUv0, 1.0 - vUv0);
  bevel *= smoothstep(0.0, 0.003, min(inFrame.x, inFrame.y)) * (1.0 - vSide);
  float crackFront = exp(-pow((uCrack - vArr) * 8.0, 2.0)) * step(0.001, uCrack);
  float early = 1.0 - smoothstep(0.0, 0.12, vLife);
  float near = exp(-dI * 1.4);
  col *= 1.0 - bevel * vCr * early * (0.12 + 0.5 * near);
  col += CHAMP * bevel * vCr * early * (0.03 + 0.6 * near * near + 0.55 * crackFront);
  col += GOLD * bevel * pow(nh, 30.0) * 1.4 * smoothstep(0.05, 0.25, vLife);
  // A hairline rim where the glass edge catches the room, so clear pieces still read.
  col += mix(CHAMP, GOLD, 0.5) * bevel * freed * (0.1 + 0.5 * fres);

  // Edge faces: a sliver of gold where the light runs through the glass.
  float sideLit = pow(max(dot(N, L), 0.0), 3.0);
  col = mix(col, GOLD * (0.08 + 1.6 * sideLit) + env * 0.4, vSide);

  // The strike: a brief white-gold bloom at the point of contact.
  col += CHAMP * exp(-dI * dI * 26.0) * uFlash * 0.75;

  // Printed glass: once a piece is free, the dark of the silk turns to smoky, see-through
  // glass while the type, gold and highlights stay solid. The intact pane stays opaque.
  float lum = dot(content, vec3(0.299, 0.587, 0.114));
  float printA = clamp(0.4 + lum * 3.2 + fres * 0.6 + spec * 0.5 + bevel * 0.6, 0.0, 1.0);
  printA = mix(printA, clamp(0.45 + fres + spec, 0.0, 1.0), isBack);
  float a = mix(1.0, printA, freed);
  a = mix(a, 0.55 + 0.45 * sideLit, vSide);
  // Depth of field: pieces right at the lens soften away instead of filling it.
  a *= smoothstep(0.08, 0.75, camD);
  gl_FragColor = vec4(col, a);
}
`;

const MOTE_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uPx, uAlpha, uShock;
uniform vec2 uPtr, uImpact;
varying float vA, vSoft;
void main() {
  vec3 p = position;
  p.y = mod(p.y + uTime * (0.03 + aSeed.y * 0.07) + 3.0, 6.0) - 3.0;
  p.x += sin(uTime * (0.1 + aSeed.z * 0.2) + aSeed.w * 6.28) * 0.25;
  p.z += sin(uTime * 0.07 + aSeed.z * 9.0) * 0.2;
  float depth = clamp((p.z + 3.0) / 7.5, 0.0, 1.0);
  p.xy += uPtr * vec2(0.4, 0.25) * depth * depth;
  vec2 dI = p.xy - uImpact;
  float dl = length(dI);
  p.xy += dI / max(dl, 1e-3) * uShock * (0.5 + aSeed.x) * exp(-dl * 0.45) * 0.9;
  p.z += uShock * depth * 1.6;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(-mv.z, 0.05);
  vSoft = smoothstep(0.6, 0.95, depth);
  float px = (0.007 + aSeed.x * 0.016) * uPx / dist;
  gl_PointSize = clamp(px * (1.0 + vSoft * 5.0), 1.0, 72.0);
  float tw = 0.5 + 0.5 * sin(uTime * (0.8 + aSeed.y * 2.2) + aSeed.w * 30.0);
  vA = uAlpha * (0.3 + 0.7 * tw) * (0.25 + 0.75 * aSeed.x) * (1.0 - vSoft * 0.8);
}
`;

const SPARK_FRAG = /* glsl */ `
precision highp float;
varying float vA, vSoft;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * mix(10.0, 2.4, vSoft));
  vec3 c = mix(vec3(1.0, 0.76, 0.40), vec3(1.0, 0.94, 0.80), core * (1.0 - vSoft));
  gl_FragColor = vec4(c, core * vA);
}
`;

/* ------------------------------------------------------------------ */
/* Motion (JS mirror of the vertex shader)                             */
/* ------------------------------------------------------------------ */

const DRAG = 0.55;
const travel = (t: number) => (1 - Math.exp(-DRAG * t)) / DRAG;

/** Shard time at the end of the shot: the clock the shader runs on reaches this. */
const T_END = 2.18;

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export function createWelcomeScene(canvas: HTMLCanvasElement, opts: { quality: Quality }) {
  const high = opts.quality === "high";
  const renderer = createRenderer(canvas, opts.quality, { antialias: high });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 1.6 : 1.15));
  renderer.autoClear = false;

  const FOV = 40;
  const CAM_Z = 6;
  const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.03, 60);
  camera.position.set(0, 0, CAM_Z);

  const screenGeo = new THREE.PlaneGeometry(2, 2);
  const buf = new THREE.Vector2();
  let aspect = 1, W = 1, H = 1;
  const pxPerUnit = () => buf.y / (2 * tanH);
  const SILK_SCALE = high ? 0.6 : 0.45;
  const silkRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });

  const measure = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(buf);
    aspect = w / h;
    H = 2 * CAM_Z * tanH;
    W = H * aspect;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    silkRT.setSize(Math.max(4, Math.round(buf.x * SILK_SCALE)), Math.max(4, Math.round(buf.y * SILK_SCALE)));
  };
  measure();

  /* ---------- Cloth (pre-click) ---------- */
  const ptr = new THREE.Vector2(), ptrTarget = new THREE.Vector2();
  const silkU = { uTime: { value: 0 }, uAspect: { value: aspect }, uIntro: { value: 0.55 }, uPtr: { value: ptr } };
  const silkMat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: SILK_FRAG, uniforms: silkU, depthTest: false, depthWrite: false });
  const silkScene = new THREE.Scene();
  const silkQuad = new THREE.Mesh(screenGeo, silkMat);
  silkQuad.frustumCulled = false;
  silkScene.add(silkQuad);

  const textCanvas = document.createElement("canvas");
  textCanvas.width = 4; textCanvas.height = 4;
  let textTex = new THREE.CanvasTexture(textCanvas);
  const compU = { uSilk: { value: silkRT.texture }, uText: { value: textTex as THREE.Texture }, uTextAlpha: { value: 0 } };
  const compMat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: COMP_FRAG, uniforms: compU, depthTest: false, depthWrite: false });
  const compScene = new THREE.Scene();
  const compQuad = new THREE.Mesh(screenGeo, compMat);
  compQuad.frustumCulled = false;
  compScene.add(compQuad);

  /**
   * Paints the welcome's type and ornaments exactly where the DOM puts them, so the
   * frozen frame on the glass matches what was on screen to the pixel.
   */
  function paint(items: PaintItem[]) {
    const dpr = buf.x / (canvas.clientWidth || window.innerWidth);
    textCanvas.width = buf.x;
    textCanvas.height = buf.y;
    const ctx = textCanvas.getContext("2d")!;
    ctx.clearRect(0, 0, buf.x, buf.y);
    ctx.textBaseline = "alphabetic";
    const goldFill = (x: number, y: number, w: number, h: number) => {
      // Same as .gold-text: linear-gradient(100deg, ...) over the element box.
      const a = (100 * Math.PI) / 180;
      const dx = Math.sin(a), dy = -Math.cos(a);
      const len = Math.abs(w * dx) + Math.abs(h * dy);
      const cx = x + w / 2, cy = y + h / 2;
      const g = ctx.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
      g.addColorStop(0, "#f6dca0");
      g.addColorStop(0.45, "#dfa94e");
      g.addColorStop(1, "#b07a2e");
      return g;
    };
    for (const it of items) {
      ctx.save();
      ctx.scale(dpr, dpr);
      if (it.kind === "text") {
        ctx.font = it.font;
        const m = ctx.measureText(it.text);
        const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
        const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
        const baseline = it.top + (it.height - (asc + desc)) / 2 + asc;
        ctx.fillStyle = it.fill === "gold" ? goldFill(it.left, it.top, it.width, it.height) : it.fill;
        ctx.shadowColor = "rgba(2, 10, 6, 0.6)";
        ctx.shadowBlur = 18 * dpr;
        ctx.shadowOffsetY = 2 * dpr;
        if (it.letterSpacing) {
          let x = it.left;
          for (const ch of it.text) { ctx.fillText(ch, x, baseline); x += ctx.measureText(ch).width + it.letterSpacing; }
        } else ctx.fillText(it.text, it.left, baseline);
      } else if (it.kind === "rule") {
        const g = ctx.createLinearGradient(it.left, 0, it.left + it.width, 0);
        const c = "rgba(223, 169, 78, 0.85)", z = "rgba(223, 169, 78, 0)";
        g.addColorStop(0, it.fade === "right" ? c : z);
        g.addColorStop(0.5, c);
        g.addColorStop(1, it.fade === "left" ? c : z);
        ctx.fillStyle = g;
        ctx.fillRect(it.left, it.top, it.width, it.height);
      } else if (it.kind === "diamond") {
        const cx = it.left + it.width / 2, cy = it.top + it.height / 2, r = it.width / 2;
        ctx.fillStyle = goldFill(it.left, it.top, it.width, it.height);
        ctx.shadowColor = "rgba(236, 196, 127, 0.55)";
        ctx.shadowBlur = 8 * dpr;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy);
        ctx.closePath();
        ctx.fill();
      } else if (it.kind === "frame") {
        const lw = it.lineWidth;
        ctx.beginPath();
        ctx.roundRect(it.left + lw / 2, it.top + lw / 2, it.width - lw, it.height - lw, it.radius);
        ctx.fillStyle = it.fill;
        ctx.fill();
        ctx.strokeStyle = it.stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      } else if (it.kind === "arrow") {
        // Same path as the inline SVG: a 24-unit box, stroke 1.5.
        const s = it.width / 24;
        ctx.translate(it.left, it.top);
        ctx.scale(s, s);
        ctx.strokeStyle = it.stroke;
        ctx.lineWidth = it.lineWidth;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(7, 17); ctx.lineTo(17, 7);
        ctx.moveTo(8, 7); ctx.lineTo(17, 7); ctx.lineTo(17, 16);
        ctx.stroke();
      }
      ctx.restore();
    }
    // A resized canvas needs a fresh texture (WebGL2 storage is immutable).
    textTex.dispose();
    textTex = new THREE.CanvasTexture(textCanvas);
    textTex.generateMipmaps = false;
    textTex.minFilter = THREE.LinearFilter;
    textTex.colorSpace = THREE.NoColorSpace;
    // Premultiplied, so soft shadows and anti-aliased edges composite like the DOM.
    textTex.premultiplyAlpha = true;
    compU.uText.value = textTex;
  }

  /* ---------- Floating gold dust, three depths ---------- */
  const MOTES = high ? 760 : 300;
  const mr = mulberry32(31);
  const mPos = new Float32Array(MOTES * 3), mSeed = new Float32Array(MOTES * 4);
  for (let i = 0; i < MOTES; i++) {
    const layer = mr();
    const z = layer < 0.55 ? -3 + mr() * 3 : layer < 0.93 ? mr() * 3.2 : 3.4 + mr() * 1.3;
    const half = (CAM_Z - z) * tanH;
    mPos[i * 3] = (mr() - 0.5) * 2 * half * 2.0 * 1.1;
    mPos[i * 3 + 1] = (mr() - 0.5) * 6;
    mPos[i * 3 + 2] = z;
    mSeed[i * 4] = Math.pow(mr(), 2.2); mSeed[i * 4 + 1] = mr(); mSeed[i * 4 + 2] = mr(); mSeed[i * 4 + 3] = mr();
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3));
  moteGeo.setAttribute("aSeed", new THREE.BufferAttribute(mSeed, 4));
  const moteU = {
    uTime: silkU.uTime, uPx: { value: pxPerUnit() }, uAlpha: { value: 0 }, uShock: { value: 0 },
    uPtr: { value: ptr }, uImpact: { value: new THREE.Vector2() },
  };
  const moteMat = new THREE.ShaderMaterial({ vertexShader: MOTE_VERT, fragmentShader: SPARK_FRAG, uniforms: moteU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.renderOrder = 3;

  const scene = new THREE.Scene();
  scene.add(motes);

  /* ---------- Camera ---------- */
  const cam = { x: 0, y: 0, z: CAM_Z, roll: 0 };
  const CAM_END = { x: 0.08, y: -0.04, z: 2.3 };

  /* ---------- Break state ---------- */
  let broken = false;
  let snapRT: THREE.WebGLRenderTarget | null = null;
  let shards: THREE.Mesh | null = null;
  const light = { v: 0 };
  const L0 = new THREE.Vector3(-0.8, 0.65, 0.5), L1 = new THREE.Vector3(0.85, 0.25, 0.6);
  const shardU = {
    uT: { value: -1 }, uCrack: { value: 0 }, uRipple: { value: 0 }, uFlash: { value: 0 },
    uImpact: { value: new THREE.Vector2() }, uPane: { value: new THREE.Vector2(W, H) },
    uSnap: { value: null as THREE.Texture | null }, uLight: { value: L0.clone().normalize() },
  };

  // Made once, so its program can be compiled before the click.
  const shardMat = new THREE.ShaderMaterial({
    vertexShader: SHARD_VERT, fragmentShader: SHARD_FRAG, uniforms: shardU,
    // No depth writes: the pieces are see-through, so none may hide the ones behind it.
    transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide,
  });

  /** Is a point at world position p out of the final shot (behind the lens or off frame)? */
  function outOfShot(x: number, y: number, z: number, margin: number) {
    const dz = CAM_END.z - z;
    if (dz < 0.25) return true;
    const hh = dz * tanH, hw = hh * aspect;
    return Math.abs(x - CAM_END.x) > hw + margin || Math.abs(y - CAM_END.y) > hh + margin;
  }

  function buildShards(pieces: Pt[][], impact: Pt, rand: () => number) {
    const T = 0.0035;
    const reach = Math.max(...[[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]].map((c) => Math.hypot(c[0] - impact[0], c[1] - impact[1])));
    let nv = 0;
    for (const p of pieces) nv += p.length * 12;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cen = new Float32Array(nv * 3);
    const vel = new Float32Array(nv * 3), spin = new Float32Array(nv * 3), meta = new Float32Array(nv * 4);
    const edge = new Float32Array(nv), side = new Float32Array(nv);
    const sizes: number[] = [];
    let vi = 0, boosted = 0;

    pieces.forEach((raw) => {
      const poly = area(raw) < 0 ? raw.slice().reverse() : raw;
      const [cx, cy] = centroid(poly);
      const dx = cx - impact[0], dy = cy - impact[1];
      const dl = Math.hypot(dx, dy) || 1e-4;
      let ux = dx / dl, uy = dy / dl;
      const d = Math.min(1, dl / reach);
      let radius = 0;
      for (const p of poly) radius = Math.max(radius, Math.hypot(p[0] - cx, p[1] - cy));
      const size = Math.sqrt(Math.abs(area(poly)));
      sizes.push(size);
      // Small pieces fly faster; big ones keep a heavier, steadier momentum.
      const light = THREE.MathUtils.clamp(Math.pow(0.14 / Math.max(size, 0.02), 0.32), 0.7, 1.7);

      let sp = (0.32 + 1.15 * Math.exp(-d * 3.0)) * (0.6 + rand() * 0.8) * light;
      const fam = rand();
      let vz: number;
      if (fam < 0.32) {
        // Toward the lens: these are the ones that pass the camera.
        vz = (1.4 + rand() * 3.4) * (1 - d * 0.4) * (0.8 + 0.3 * light);
      } else if (fam < 0.74) {
        // Back into the room, falling.
        vz = -(0.5 + rand() * 2.0);
        sp *= 0.6;
      } else {
        // Sideways: they turn edge-on and slice across the frame.
        const turn = (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.9);
        const cs = Math.cos(turn), sn = Math.sin(turn);
        [ux, uy] = [ux * cs - uy * sn, ux * sn + uy * cs];
        sp *= 1.45;
        vz = (rand() - 0.3) * 0.8;
      }
      // Glass does not leap upward: pieces above the impact only pop out a little, then drop.
      let vx = ux * sp + (rand() - 0.5) * 0.22, vy = uy * sp * (uy > 0 ? 0.3 : 0.8) + (rand() - 0.5) * 0.15;
      // Gravity in pane units (the pane is ~4.4 tall): a piece falls a screen height in about 1.4s.
      const grav = (3.6 + rand() * 1.6) * (0.92 + 0.16 * Math.min(size / 0.15, 1.5));
      const arrival = Math.min(1, d * (0.8 + rand() * 0.32));
      const m0 = arrival * 0.3 + rand() * 0.05, m2 = rand();

      // Every piece must have left the shot by the end: speed up the ones that would not.
      const tEnd = T_END - m0 - 0.12;
      for (let k = 0; k < 16; k++) {
        const f = travel(tEnd);
        const px = cx + vx * f, py = cy + vy * f - grav * tEnd * tEnd, pz = vz * f;
        if (outOfShot(px, py, pz, radius * 1.1)) break;
        if (Math.hypot(vx, vy) < 0.25) { vx += ux * 0.3; vy += uy * 0.3; }
        vx *= 1.22; vy *= 1.22;
        if (k === 0) boosted++;
      }

      const az = rand() * 2 - 1, at = rand() * Math.PI * 2, ar = Math.sqrt(1 - az * az);
      const rate = (1.3 + rand() * 5.6) * Math.pow(0.12 / Math.max(size, 0.02), 0.4);
      const sx = Math.cos(at) * ar * rate, sy = Math.sin(at) * ar * rate, sz = az * rate;

      const put = (lx: number, ly: number, lz: number, nx: number, ny: number, nz: number, e: number, sd: number) => {
        const i3 = vi * 3, i4 = vi * 4;
        pos[i3] = lx; pos[i3 + 1] = ly; pos[i3 + 2] = lz;
        nor[i3] = nx; nor[i3 + 1] = ny; nor[i3 + 2] = nz;
        cen[i3] = cx; cen[i3 + 1] = cy;
        vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;
        spin[i3] = sx; spin[i3 + 1] = sy; spin[i3 + 2] = sz;
        meta[i4] = m0; meta[i4 + 1] = arrival; meta[i4 + 2] = m2; meta[i4 + 3] = grav;
        edge[vi] = e; side[vi] = sd;
        vi++;
      };
      const k = poly.length;
      for (let i = 0; i < k; i++) {
        const p = poly[i], q = poly[(i + 1) % k];
        const px = p[0] - cx, py = p[1] - cy, qx = q[0] - cx, qy = q[1] - cy;
        // Front (faces the camera), back (faces away), and the thin edge between them.
        put(0, 0, T, 0, 0, 1, 0, 0); put(px, py, T, 0, 0, 1, 1, 0); put(qx, qy, T, 0, 0, 1, 1, 0);
        put(0, 0, -T, 0, 0, -1, 0, 0); put(qx, qy, -T, 0, 0, -1, 1, 0); put(px, py, -T, 0, 0, -1, 1, 0);
        let nx = qy - py, ny = -(qx - px);
        const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        put(px, py, T, nx, ny, 0, 1, 1); put(px, py, -T, nx, ny, 0, 1, 1); put(qx, qy, -T, nx, ny, 0, 1, 1);
        put(px, py, T, nx, ny, 0, 1, 1); put(qx, qy, -T, nx, ny, 0, 1, 1); put(qx, qy, T, nx, ny, 0, 1, 1);
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("aCenter", new THREE.BufferAttribute(cen, 3));
    geo.setAttribute("aVel", new THREE.BufferAttribute(vel, 3));
    geo.setAttribute("aSpin", new THREE.BufferAttribute(spin, 3));
    geo.setAttribute("aMeta", new THREE.BufferAttribute(meta, 4));
    geo.setAttribute("aEdge", new THREE.BufferAttribute(edge, 1));
    geo.setAttribute("aSide", new THREE.BufferAttribute(side, 1));

    if (import.meta.env.DEV) {
      const sorted = sizes.slice().sort((a, b) => a - b);
      const q = (f: number) => sorted[Math.floor(f * (sorted.length - 1))].toFixed(3);
      console.info(`[welcome] ${pieces.length} shards (${boosted} sped up to clear the shot), size p50 ${q(0.5)} p80 ${q(0.8)} p95 ${q(0.95)} max ${q(1)} (pane ${W.toFixed(2)} x ${H.toFixed(2)})`);
    }
    return geo;
  }

  /* ---------- Loop ---------- */
  let time = 0;
  function frame(_t: number, dMs: number) {
    const dt = Math.min(dMs, 50) / 1000;
    time += dt;
    silkU.uTime.value = time;
    ptr.lerp(ptrTarget, 1 - Math.pow(0.02, dt));

    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.x * 0.6, cam.y * 0.6, cam.z - CAM_Z);
    camera.rotateZ(cam.roll);
    if (broken) shardU.uLight.value.lerpVectors(L0, L1, light.v).normalize();

    renderer.setRenderTarget(null);
    renderer.clear();
    if (!broken) {
      renderer.setRenderTarget(silkRT);
      renderer.render(silkScene, camera);
      renderer.setRenderTarget(null);
      renderer.render(compScene, camera);
    }
    renderer.render(scene, camera);
  }
  gsap.ticker.add(frame);

  // The light comes up on the cloth.
  const intro = gsap.timeline()
    .to(silkU.uIntro, { value: 1, duration: 1.8, ease: "sine.out" }, 0)
    .to(moteU.uAlpha, { value: 1, duration: 2.2, ease: "sine.out" }, 0.3);

  // While the visitor reads: run the break code once on a small fracture and compile
  // its shader, so the real click answers on the very next frame.
  let warm = 0;
  let disposed = false;
  const warmUp = () => {
    if (broken || disposed) return;
    const t0 = performance.now();
    const r = mulberry32(5);
    const geo = buildShards(fracture([0, 0], W, H, r, 60), [0, 0], r);
    const tmp = new THREE.Scene();
    tmp.add(new THREE.Mesh(geo, shardMat));
    shardU.uSnap.value = silkRT.texture;
    renderer.compile(tmp, camera);
    geo.dispose();
    if (import.meta.env.DEV) console.info(`[welcome] warm-up ${(performance.now() - t0).toFixed(1)} ms`);
  };
  const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 50));
  warm = window.setTimeout(() => ric(warmUp), 700);

  function resize() {
    measure();
    silkU.uAspect.value = aspect;
    moteU.uPx.value = pxPerUnit();
    if (!broken) shardU.uPane.value.set(W, H);
  }

  const ndcToPane = (x: number, y: number): Pt => [THREE.MathUtils.clamp(x, -1, 1) * (W / 2), THREE.MathUtils.clamp(y, -1, 1) * (H / 2)];

  /** Strike at a point on screen (NDC, -1..1): the whole break and the hand-over. */
  function shatter(ndcX: number, ndcY: number, cb: StrikeCallbacks) {
    if (broken) return null;
    intro.progress(1);
    const impact = ndcToPane(ndcX, ndcY);

    // Freeze the frame exactly as it is on screen, type and all.
    compU.uTextAlpha.value = 1;
    snapRT = new THREE.WebGLRenderTarget(buf.x, buf.y, { depthBuffer: false });
    renderer.setRenderTarget(silkRT);
    renderer.render(silkScene, camera);
    renderer.setRenderTarget(snapRT);
    renderer.clear();
    renderer.render(compScene, camera);
    renderer.setRenderTarget(null);
    broken = true;

    const t0 = performance.now();
    const rand = mulberry32((Math.abs(impact[0] * 7919 + impact[1] * 104729) | 0) + 17);
    const pieces = fracture(impact, W, H, rand, high ? 520 : 210);
    const geo = buildShards(pieces, impact, rand);
    shardU.uImpact.value.set(impact[0], impact[1]);
    shardU.uPane.value.set(W, H);
    shardU.uSnap.value = snapRT.texture;
    moteU.uImpact.value.set(impact[0], impact[1]);
    shards = new THREE.Mesh(geo, shardMat);
    shards.frustumCulled = false;
    shards.renderOrder = 1;
    scene.add(shards);
    if (import.meta.env.DEV) console.info(`[welcome] break built in ${(performance.now() - t0).toFixed(1)} ms`);

    // The shard clock runs in real time, start to finish: glass falls, it never hovers.
    const tl = gsap.timeline({ onComplete: cb.onDone });
    tl
      // 0-100ms: the strike lands. A bloom at the point of contact, a jolt of the lens.
      .fromTo(shardU.uFlash, { value: 1 }, { value: 0, duration: 0.5, ease: "power2.out" }, 0)
      .fromTo(shardU.uRipple, { value: 0.001 }, { value: 1, duration: 0.6, ease: "power2.out" }, 0)
      .to(cam, { z: CAM_Z - 0.06, duration: 0.05, ease: "power2.out" }, 0)
      .to(cam, { z: CAM_Z, duration: 0.35, ease: "power2.inOut" }, 0.05)
      .to(moteU.uShock, { value: 1, duration: 1.1, ease: "expo.out" }, 0.03)
      // 60-300ms: cracks race out from the point of contact and branch across the frame.
      .fromTo(shardU.uCrack, { value: 0 }, { value: 1.15, duration: 0.26, ease: "power2.out" }, 0.06)
      // The homepage is complete underneath from the first crack: it is what shows through the gaps.
      .add(cb.onReveal, 0)
      // From ~120ms the pieces let go, from the impact outwards, all free by ~450ms.
      .fromTo(shardU.uT, { value: -0.12 }, { value: T_END, duration: 2.3, ease: "none" }, 0)
      .to(moteU.uAlpha, { value: 0, duration: 1.2, ease: "sine.in" }, 0.3)
      // A gold light travels across the turning glass.
      .to(light, { v: 1, duration: 1.9, ease: "sine.inOut" }, 0.25)
      // 0.8-2.3s: the camera pushes through the plane the glass was in.
      .to(cam, { x: 0.14, y: -0.06, z: 4.2, roll: 0.03, duration: 0.7, ease: "power2.in" }, 0.85)
      .to(cam, { ...CAM_END, roll: 0, duration: 0.75, ease: "power2.out" }, 1.55);
    // Times above are at the original pace; the whole break plays a little slower.
    tl.timeScale(SHATTER_PACE);
    if (import.meta.env.DEV) Object.assign(window, { __welcomeTl: tl });
    return tl;
  }

  if (import.meta.env.DEV) Object.assign(window, { __welcome: { renderer, silkU, compU, shardU, cam } });

  return {
    /** Pointer in NDC (-1..1): key light, parallax and the cursor glow. */
    setPointer(x: number, y: number) { ptrTarget.set(x, y); },
    paint,
    resize,
    shatter,
    dispose() {
      gsap.ticker.remove(frame);
      window.clearTimeout(warm);
      disposed = true;
      intro.kill();
      gsap.killTweensOf([light, cam]);
      screenGeo.dispose();
      silkMat.dispose(); compMat.dispose(); moteMat.dispose(); moteGeo.dispose();
      silkRT.dispose(); snapRT?.dispose(); textTex.dispose();
      shards?.geometry.dispose();
      shardMat.dispose();
      renderer.dispose();
    },
  };
}
