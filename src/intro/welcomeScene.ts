import * as THREE from "three";
import { gsap } from "../motion/gsap";
import { GLSL_NOISE, mulberry32, type Quality } from "../scene/gl";
import { createRenderer } from "../scene/glThree";

/**
 * The welcome, as one continuous shot.
 *
 * Before the click: emerald silk in two depths (a far drape and foreground folds that
 * cast soft shadows on it), champagne-gold anisotropic sheen, slow waves of light
 * travelling over the cloth, faint light shafts and three depths of floating gold dust.
 * The pointer moves the key light and the parallax. The title is painted into the
 * same frame, so it breaks with everything else.
 *
 * On the click: the frame is frozen into a texture and laid on a tempered-glass
 * fracture of several hundred thin shards (dense micro-cracks at the impact, larger
 * pieces at the frame). Cracks race out, the pieces release in a cascade at different
 * depths, turn into clear crystal that catches a moving gold light, the camera passes
 * through them, and they burn into fine gold dust that is drawn into a twisting silk
 * ribbon. The ribbon sweeps across and lifts the shadow off the homepage behind it.
 *
 * Every shard is one merged geometry animated in the vertex shader, and the dust
 * re-uses the same motion code, so the whole break is three draw calls.
 */

type Pt = [number, number];
export type TitleLine = {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
  font: string;
  letterSpacing: number;
  fill: "gold" | string;
};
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
 * Tempered-glass style break: seeds crowd the impact, streak along a few radial
 * stress lines and scatter evenly elsewhere. Their Voronoi cells are then cut by
 * random chords (more often near the impact, and always when a cell is too large),
 * so pieces are irregular, sharp and small, with no screen-sized polygons.
 */
function fracture(impact: Pt, W: number, H: number, rand: () => number, seedCount: number) {
  const hw = W / 2, hh = H / 2;
  const seeds: Pt[] = [];
  const rays = Array.from({ length: 6 + Math.floor(rand() * 5) }, () => rand() * Math.PI * 2);
  let guard = 0;
  while (seeds.length < seedCount && guard++ < seedCount * 8) {
    const r = rand();
    let x: number, y: number;
    if (r < 0.4) {
      // Crush zone: radius heavily biased to the impact.
      const rad = H * 0.6 * Math.pow(rand(), 1.9), a = rand() * Math.PI * 2;
      x = impact[0] + Math.cos(a) * rad; y = impact[1] + Math.sin(a) * rad;
    } else if (r < 0.56) {
      // Radial stress lines: thin elongated pieces.
      const a = rays[Math.floor(rand() * rays.length)];
      const rad = H * 1.3 * Math.pow(rand(), 1.25);
      const off = (rand() - 0.5) * 0.06 * (0.4 + rad);
      x = impact[0] + Math.cos(a) * rad - Math.sin(a) * off;
      y = impact[1] + Math.sin(a) * rad + Math.cos(a) * off;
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
      // Anything beyond this ring is at least (ring - 1) * G away.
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

  // Chord cuts: slivers and wedges, the way tempered glass actually crumbles.
  const meanA = (W * H) / n;
  const pieces: Pt[][] = [];
  const split = (poly: Pt[], depth: number) => {
    const a = Math.abs(area(poly));
    const c = centroid(poly);
    const dI = Math.hypot(c[0] - impact[0], c[1] - impact[1]) / H;
    const want = a > meanA * 2.0
      || (a > meanA * 0.2 && rand() < 0.6 * Math.exp(-dI * 2.6))
      || (a > meanA * 0.8 && rand() < 0.32);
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
const vec3 DEEP = vec3(0.010, 0.042, 0.028);
const vec3 EMER = vec3(0.030, 0.190, 0.118);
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
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float diff = max(dot(n, L), 0.0);
  // Silk: the folds run long, so their highlights become long satin bands.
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

void main() {
  vec2 uv = vUv;
  float halfW = uAspect * 1.5;
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 3.0;
  float t = uTime;

  // Broad, organic waves of light gliding over the cloth.
  float wave = sin(dot(p, vec2(0.55, 0.83)) * 1.05 - t * 0.33 + snoise(p * 0.33 + t * 0.04) * 1.7);
  float lw = 0.3 + 1.0 * smoothstep(0.05, 1.0, wave);
  vec2 lp = vec2(-0.55 * halfW, 2.2) + vec2(sin(t * 0.07), cos(t * 0.05)) * 0.4 + uPtr * vec2(1.4, 0.9);

  // Far drape.
  vec3 col = silk(p * 0.9 + uPtr * 0.05, t, 0.0, 0.2, lp, lw);

  // Foreground folds: lower left and upper right, nearer, so they move more.
  vec2 pf = p + uPtr * 0.18;
  float xr = pf.x / halfW;
  float curveA = -1.5 + 0.62 * (1.0 - smoothstep(-1.0, 0.45, xr)) + 0.07 * sin(pf.x * 2.1 + t * 0.07);
  float curveB = 1.5 - 0.7 * smoothstep(-0.05, 1.0, xr) + 0.06 * sin(pf.x * 1.8 - t * 0.06);
  float dA = curveA - pf.y, dB = pf.y - curveB;
  float dF = max(dA, dB);
  // Soft atmospheric shadow the near cloth casts on the far one.
  col *= 1.0 - 0.62 * smoothstep(-0.5, 0.0, dF) * step(dF, 0.0);
  if (dF > -0.03) {
    vec3 fc = silk(pf * 1.2 + vec2(4.0, 1.0), t * 1.1, 7.0, 0.32, lp + vec2(0.4, -0.3), lw * 1.15) * 0.9;
    float hem = exp(-pow((dF - 0.014) * 46.0, 2.0));
    fc += GOLD * hem * (0.18 + 0.4 * lw);
    col = mix(col, fc, smoothstep(-0.008, 0.02, dF));
  }

  // Soft volumetric shafts from above, and the glow of their source.
  vec2 src = vec2(-0.3 * halfW, 2.6);
  vec2 dv = p - src;
  float ang = atan(dv.x, -dv.y);
  float rl = length(dv);
  float rays = pow(snoise(vec2(ang * 7.0, t * 0.06)) * 0.5 + 0.5, 2.6);
  rays *= smoothstep(5.5, 0.6, rl) * (0.55 + 0.45 * snoise(vec2(ang * 2.0 - t * 0.03, rl * 0.3 - t * 0.05)));
  col += CHAMP * rays * 0.085;
  col += GOLD * 0.05 * exp(-rl * 0.75);

  // A darker pool under the title, the cursor's warm light, and the lens vignette.
  vec2 c = (uv - vec2(0.5, 0.53)) * vec2(uAspect, 1.0);
  col *= 1.0 - 0.42 * exp(-dot(c * vec2(0.85, 1.7), c * vec2(0.85, 1.7)) * 3.0);
  vec2 pp = (uv - (uPtr * 0.5 + 0.5)) * vec2(uAspect, 1.0);
  col += GOLD * 0.045 * exp(-dot(pp, pp) * 5.0);
  float vig = smoothstep(1.3, 0.25, length((uv - 0.5) * vec2(uAspect * 0.78, 1.0)));
  col *= 0.42 + 0.58 * vig;
  col *= uIntro;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Full-resolution composite: the cloth, the title with its passing glint, and dither. */
const COMP_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSilk, uText;
uniform float uTime, uTextAlpha, uTextPar;
uniform vec2 uPtr;
varying vec2 vUv;
${PALETTE}
void main() {
  vec3 col = texture2D(uSilk, vUv).rgb;
  vec4 tx = texture2D(uText, vUv + uPtr * 0.0022 * uTextPar);
  float warm = clamp((tx.r - tx.b) * 2.2, 0.0, 1.0);
  float glint = exp(-pow((vUv.x + (vUv.y - 0.5) * 0.35 - (fract(uTime * 0.07) * 2.6 - 0.8)) * 8.0, 2.0));
  vec3 tc = tx.rgb + CHAMP * glint * 0.55 * warm;
  col = mix(col, tc, tx.a * uTextAlpha);
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Shared by the shards and the dust they shed: one definition of the motion. */
const SHARD_MOTION = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aVel;
attribute vec3 aSpin;
attribute vec4 aMeta; // release delay (s), crack arrival (0-1), random, size
uniform float uT, uCrack, uRipple;
uniform vec2 uImpact;

mat3 rotA(vec3 a, float g) {
  float s = sin(g), c = cos(g), o = 1.0 - c;
  return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s,
              o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s,
              o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c);
}

vec3 shardPos(vec3 local, out mat3 R, out float t, out float cr) {
  t = max(0.0, uT - aMeta.x);
  cr = step(0.001, uCrack) * smoothstep(aMeta.y, aMeta.y + 0.05, uCrack);
  vec2 rd = aCenter.xy - uImpact;
  float rl = length(rd);
  vec3 tiltAx = rl > 1e-4 ? vec3(-rd.y / rl, rd.x / rl, 0.0) : vec3(1.0, 0.0, 0.0);
  float rate = length(aSpin);
  vec3 ax = rate > 1e-4 ? aSpin / rate : vec3(0.0, 0.0, 1.0);
  float ang = rate * (0.45 * t + 0.55 * (1.0 - exp(-1.6 * t)) / 1.6);
  R = rotA(ax, ang) * rotA(tiltAx, cr * (aMeta.z - 0.5) * 0.07);
  vec3 p = aCenter + R * local + aVel * ((1.0 - exp(-1.25 * t)) / 1.25 + 0.16 * t);
  p.y -= 0.14 * t * t;
  p += vec3(sin(t * 1.7 + aMeta.z * 21.0), cos(t * 1.3 + aMeta.z * 13.0), sin(t * 1.1 + aMeta.z * 7.0)) * 0.07 * t;
  p.z += cr * (aMeta.z - 0.5) * 0.012;
  float dI = length(aCenter.xy + local.xy - uImpact);
  float ring = uRipple * 2.4;
  p.z += 0.045 * sin((dI - ring) * 26.0) * exp(-pow((dI - ring) * 4.5, 2.0)) * (1.0 - uRipple) * step(0.001, uRipple);
  return p;
}
`;

const SHARD_VERT = /* glsl */ `
${SHARD_MOTION}
attribute float aEdge;
attribute float aSide;
uniform vec2 uPane;
varying vec2 vUv0;
varying vec2 vRest;
varying vec3 vN;
varying vec3 vView;
varying float vEdge, vSide, vRand, vLife, vCr;
varying float vArr;
void main() {
  mat3 R; float t; float cr;
  vec3 wp = shardPos(position, R, t, cr);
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
uniform float uDissolve, uRipple, uFlash, uCrack;
varying float vArr;
varying vec2 vUv0;
varying vec2 vRest;
varying vec3 vN;
varying vec3 vView;
varying float vEdge, vSide, vRand, vLife, vCr;
${GLSL_NOISE}
${PALETTE}
void main() {
  float camD = -vView.z;
  if (camD < 0.1) discard;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  // Thin glass is never perfectly flat: a faint ripple breaks flashes into streaks.
  N = normalize(N + vec3(snoise(vRest * 4.0 + vRand * 5.0), snoise(vRest * 4.0 + 7.3), 0.0) * 0.025);
  vec3 V = normalize(-vView);
  vec3 L = normalize(uLight);
  vec3 H = normalize(L + V);
  float ndv = abs(dot(N, V));
  float nh = max(dot(N, H), 0.0);
  float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);

  // Controlled studio: a warm softbox along the moving light, an emerald floor, a pale top strip.
  vec3 Rf = reflect(-V, N);
  vec3 env = mix(vec3(0.008, 0.03, 0.02), vec3(0.05, 0.12, 0.085), Rf.y * 0.5 + 0.5);
  env += GOLD * smoothstep(0.72, 0.97, dot(Rf, L)) * 1.5;
  env += CHAMP * smoothstep(0.88, 1.0, Rf.y) * 0.5;
  float spec = pow(nh, 260.0) * 8.0 + pow(nh, 36.0) * 0.35;

  // Razor bevel: lit only in the instant it turns into the light, never a standing outline.
  float w = fwidth(vEdge);
  // Clamped, so a piece seen edge-on does not turn into one long bevel.
  float bevel = (1.0 - smoothstep(0.0, min(w * 0.9, 0.05), 1.0 - vEdge)) * smoothstep(0.08, 0.3, ndv);
  vec2 inFrame = min(vUv0, 1.0 - vUv0);
  bevel *= smoothstep(0.0, 0.004, min(inFrame.x, inFrame.y));
  float bevelLit = bevel * 2.4 * pow(nh, 48.0);

  // Thin crystal: a faint champagne body, studio reflections that swell at grazing angles.
  vec3 glassC = CHAMP * 0.05 + env * (0.18 + fres) + CHAMP * min(spec, 1.5) + GOLD * bevelLit;
  float glassA = clamp(0.06 + fres * 0.8 + spec * 0.5 + bevelLit * 0.5 + max(env.r - 0.1, 0.0) * 0.25, 0.0, 1.0);
  float sideLit = pow(max(dot(N, L), 0.0), 4.0);
  glassC = mix(glassC, GOLD * (0.04 + 1.5 * sideLit), vSide);
  glassA = mix(glassA, 0.06 + 0.55 * sideLit, vSide);

  // The frozen welcome frame rides on each piece, refracted as it tilts,
  // then clears to bare crystal as the piece flies.
  vec2 rd = vRest - uImpact;
  float dI = length(rd);
  float ring = uRipple * 2.4;
  float wv = sin((dI - ring) * 26.0) * exp(-pow((dI - ring) * 4.5, 2.0)) * (1.0 - uRipple) * step(0.001, uRipple);
  vec2 uv = vUv0 + N.xy * 0.02 * vCr + rd / max(dI, 1e-3) * wv * 0.004;
  vec3 content = texture2D(uSnap, uv).rgb;
  content *= 1.0 - 0.1 * vCr;
  // Hairline cracks: bright only at the racing front and close to the impact.
  float front = exp(-pow((uCrack - vArr) * 9.0, 2.0)) * step(0.001, uCrack);
  float hair = bevel * vCr * (0.06 + 0.55 * exp(-dI * 1.8) + 0.9 * front) * (1.0 - smoothstep(0.0, 0.08, vLife));
  content += CHAMP * hair + CHAMP * spec * 0.25 * vCr;
  content += CHAMP * exp(-dI * dI * 22.0) * uFlash * 0.6;
  float cm = 1.0 - smoothstep(0.02, 0.3 + vRand * 0.4, vLife);
  vec3 col = mix(glassC, content, cm);
  float a = mix(glassA, 1.0, cm);

  // Burn into dust with a molten edge.
  float bn = snoise(vec3(vUv0 * 28.0, vRand * 9.0)) * 0.5 + 0.5;
  float cut = uDissolve * 1.4 - vRand * 0.4;
  if (bn < cut) discard;
  float ember = smoothstep(cut + 0.08, cut, bn) * step(0.001, cut);
  col += GOLD * ember * 1.5;
  a = max(a, ember * 0.85);

  // Depth of field: pieces right at the lens soften away instead of filling it.
  a *= smoothstep(0.12, 1.0, camD);
  gl_FragColor = vec4(col, a);
}
`;

const DUST_VERT = /* glsl */ `
${SHARD_MOTION}
attribute vec4 aSeed; // size, random, place along the ribbon, place across it
uniform float uDissolve, uGather, uSweep, uTime, uPx, uFade;
uniform vec3 uRib;
uniform vec2 uRibHalf;
varying float vA, vSoft;

vec2 ribbonXY(float a, float t) {
  return vec2((a * 2.5 - 1.25) * uRibHalf.x,
              uRibHalf.y * (0.42 * sin(a * 3.4 - 0.7) - 0.12 + 0.22 * a + 0.05 * sin(a * 11.0 + t * 1.3)));
}

vec3 ribbon(float a, float w, float t) {
  vec2 c = ribbonXY(a, t);
  vec2 tg = normalize(ribbonXY(a + 0.01, t) - c);
  vec2 nm = vec2(-tg.y, tg.x);
  float wid = uRibHalf.y * (0.035 + 0.13 * pow(max(sin(clamp(a, 0.0, 1.0) * 3.14159), 0.0), 0.7)) * (0.75 + 0.25 * sin(a * 6.0 - t * 1.7));
  float tw = a * 6.5 - t * 1.8;
  return uRib + vec3(c + nm * w * wid * cos(tw), w * wid * sin(tw) * 2.2);
}

void main() {
  mat3 R; float t; float cr;
  vec3 ps = shardPos(position, R, t, cr);
  float born = smoothstep(0.0, 0.2, uDissolve * 1.4 - aMeta.z * 0.4 - aSeed.y * 0.28);
  ps += vec3(sin(uTime * 1.3 + aSeed.y * 30.0), cos(uTime * 1.1 + aSeed.x * 20.0), sin(uTime * 0.9 + aSeed.z * 9.0)) * 0.05 * born;

  float joins = step(fract(aSeed.y * 7.31), 0.8);
  float g = joins * smoothstep(0.0, 1.0, clamp(uGather * 1.7 - aSeed.z * 0.5 - fract(aSeed.y * 3.7) * 0.2, 0.0, 1.0));
  float along = aSeed.z * 0.85 - 0.75 + uSweep * 1.7;
  vec3 pr = ribbon(along, aSeed.w, uTime);
  vec3 mid = mix(ps, pr, 0.5) + vec3(0.0, 0.4 * (aSeed.y - 0.35), 0.7 * (aSeed.x - 0.5));
  vec3 p = mix(mix(ps, mid, g), mix(mid, pr, g), g);

  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(-mv.z, 0.05);
  vSoft = smoothstep(1.4, 0.35, dist);
  float px = (0.005 + aSeed.x * 0.011) * uPx / dist;
  gl_PointSize = clamp(px * (1.0 + vSoft * 4.0), 1.0, 48.0);
  float tw = 0.55 + 0.45 * sin(uTime * (3.0 + aSeed.y * 6.0) + aSeed.w * 40.0);
  float strays = mix(1.0 - uGather * 0.85, 1.0, joins);
  vA = 1.35 * born * tw * strays * (1.0 - vSoft * 0.75) * uFade * min(1.0, px * 1.4) * step(0.0, -mv.z);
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

/** Shadow over the homepage, lifted by the ribbon as it passes. */
const VEIL_FRAG = /* glsl */ `
precision highp float;
uniform float uVeil, uSweep, uTime;
varying vec2 vUv;
${PALETTE}
void main() {
  float f = vUv.x - (vUv.y - 0.5) * 0.35 + 0.035 * sin(vUv.y * 7.0 + uTime * 1.5);
  float front = uSweep * 2.1 - 0.55;
  float cleared = smoothstep(front + 0.05, front - 0.2, f);
  float a = uVeil * (1.0 - cleared);
  float edge = exp(-pow((f - front) * 14.0, 2.0)) * uVeil;
  gl_FragColor = vec4(DEEP + GOLD * edge * 0.5, max(a, edge * 0.12));
}
`;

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
  const SILK_SCALE = high ? 0.55 : 0.45;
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
  const compU = {
    uSilk: { value: silkRT.texture },
    uText: { value: textTex as THREE.Texture },
    uTime: silkU.uTime,
    uTextAlpha: { value: 0 },
    uTextPar: { value: 0 },
    uPtr: { value: ptr },
  };
  const compMat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: COMP_FRAG, uniforms: compU, depthTest: false, depthWrite: false });
  const compScene = new THREE.Scene();
  const compQuad = new THREE.Mesh(screenGeo, compMat);
  compQuad.frustumCulled = false;
  compScene.add(compQuad);

  /** Paints the title exactly where the DOM title sits, so the hand-over is invisible. */
  function paintTitle(lines: TitleLine[]) {
    const dpr = buf.x / (canvas.clientWidth || window.innerWidth);
    textCanvas.width = buf.x;
    textCanvas.height = buf.y;
    const ctx = textCanvas.getContext("2d")!;
    ctx.clearRect(0, 0, buf.x, buf.y);
    ctx.textBaseline = "alphabetic";
    for (const ln of lines) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.font = ln.font;
      const m = ctx.measureText(ln.text);
      const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
      const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
      const baseline = ln.top + (ln.height - (asc + desc)) / 2 + asc;
      if (ln.fill === "gold") {
        // Same as .gold-text: linear-gradient(100deg, ...) over the element box.
        const a = (100 * Math.PI) / 180;
        const dx = Math.sin(a), dy = -Math.cos(a);
        const len = Math.abs(ln.width * dx) + Math.abs(ln.height * dy);
        const cx = ln.left + ln.width / 2, cy = ln.top + ln.height / 2;
        const g = ctx.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
        g.addColorStop(0, "#f2cf8d");
        g.addColorStop(0.45, "#dfa94e");
        g.addColorStop(1, "#b97f2f");
        ctx.fillStyle = g;
      } else ctx.fillStyle = ln.fill;
      ctx.shadowColor = "rgba(2, 10, 6, 0.6)";
      ctx.shadowBlur = 18 * dpr;
      ctx.shadowOffsetY = 2 * dpr;
      if (ln.letterSpacing) {
        let x = ln.left;
        for (const ch of ln.text) { ctx.fillText(ch, x, baseline); x += ctx.measureText(ch).width + ln.letterSpacing; }
      } else ctx.fillText(ln.text, ln.left, baseline);
      ctx.restore();
    }
    // A resized canvas needs a fresh texture (WebGL2 storage is immutable).
    textTex.dispose();
    textTex = new THREE.CanvasTexture(textCanvas);
    textTex.generateMipmaps = false;
    textTex.minFilter = THREE.LinearFilter;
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
  const CAM_END = { x: 0.1, y: -0.05, z: 3.1 };

  /* ---------- Break state ---------- */
  let broken = false;
  let snapRT: THREE.WebGLRenderTarget | null = null;
  let shards: THREE.Mesh | null = null;
  let dust: THREE.Points | null = null;
  let veil: THREE.Mesh | null = null;
  const light = { v: 0 };
  const L0 = new THREE.Vector3(-0.75, 0.6, 0.55), L1 = new THREE.Vector3(0.8, 0.3, 0.6);
  const sweep = { value: 0.2 };
  const shardU = {
    uT: { value: -1 }, uCrack: { value: 0 }, uRipple: { value: 0 }, uFlash: { value: 0 },
    uImpact: { value: new THREE.Vector2() }, uPane: { value: new THREE.Vector2(W, H) },
    uSnap: { value: null as THREE.Texture | null }, uLight: { value: L0.clone().normalize() },
    uDissolve: { value: 0 },
  };
  const dustU = {
    uT: shardU.uT, uCrack: shardU.uCrack, uRipple: shardU.uRipple, uImpact: shardU.uImpact,
    uDissolve: shardU.uDissolve, uGather: { value: 0 }, uSweep: sweep, uTime: silkU.uTime,
    uPx: { value: pxPerUnit() }, uFade: { value: 1 },
    uRib: { value: new THREE.Vector3(CAM_END.x, CAM_END.y, CAM_END.z - 3) },
    uRibHalf: { value: new THREE.Vector2(3 * tanH * aspect, 3 * tanH) },
  };
  const veilU = { uVeil: { value: 0 }, uSweep: sweep, uTime: silkU.uTime };

  // Made once, so their programs can be compiled before the click.
  const shardMat = new THREE.ShaderMaterial({
    vertexShader: SHARD_VERT, fragmentShader: SHARD_FRAG, uniforms: shardU,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  const dustMat = new THREE.ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: SPARK_FRAG, uniforms: dustU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const veilMat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: VEIL_FRAG, uniforms: veilU, transparent: true, depthTest: false, depthWrite: false });

  function buildShards(pieces: Pt[][], impact: Pt, rand: () => number) {
    const T = 0.0035;
    const reach = Math.max(...[[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]].map((c) => Math.hypot(c[0] - impact[0], c[1] - impact[1])));
    // Typed arrays sized up front: each edge of a piece adds 12 vertices (front, back, side).
    let nv = 0, nt = 0;
    for (const p of pieces) { nv += p.length * 12; nt += p.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cen = new Float32Array(nv * 3);
    const vel = new Float32Array(nv * 3), spin = new Float32Array(nv * 3), meta = new Float32Array(nv * 4);
    const edge = new Float32Array(nv), side = new Float32Array(nv);
    // Per piece: centre (2), velocity (3), spin (3), meta (4). Per fan triangle: b, c, area, piece.
    const phys = new Float32Array(pieces.length * 12);
    const tris = new Float32Array(nt * 6);
    const sizes: number[] = [];
    let vi = 0, ti = 0;

    pieces.forEach((raw, si) => {
      const poly = area(raw) < 0 ? raw.slice().reverse() : raw;
      const [cx, cy] = centroid(poly);
      const dx = cx - impact[0], dy = cy - impact[1];
      const dl = Math.hypot(dx, dy) || 1e-4;
      let ux = dx / dl, uy = dy / dl;
      const d = Math.min(1, dl / reach);
      const size = Math.sqrt(Math.abs(area(poly)));
      sizes.push(size);

      // Three depth families: toward the lens, back into the room, and sideways drift.
      let sp = (0.4 + 1.25 * Math.exp(-d * 3.2)) * (0.55 + rand() * 0.9) * 0.8;
      const fam = rand();
      let vz: number;
      if (fam < 0.3) vz = (1.3 + rand() * 3.9) * (1 - d * 0.45);
      else if (fam < 0.78) { vz = -(0.6 + rand() * 2.6); sp *= 0.42; }
      else {
        const turn = (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.9);
        const cs = Math.cos(turn), sn = Math.sin(turn);
        [ux, uy] = [ux * cs - uy * sn, ux * sn + uy * cs];
        sp *= 1.5;
        vz = (rand() - 0.5) * 0.6;
      }
      const vx = ux * sp + (rand() - 0.5) * 0.25, vy = uy * sp + (rand() - 0.5) * 0.25 + 0.12;
      const az = rand() * 2 - 1, at = rand() * Math.PI * 2, ar = Math.sqrt(1 - az * az);
      const rate = (1.4 + rand() * 6.6) * Math.pow(0.12 / Math.max(size, 0.02), 0.35);
      const sx = Math.cos(at) * ar * rate, sy = Math.sin(at) * ar * rate, sz = az * rate;
      const arrival = Math.min(1, d * (0.8 + rand() * 0.32));
      const m0 = 0.02 + arrival * 0.5 + rand() * 0.07, m2 = rand();
      phys.set([cx, cy, vx, vy, vz, sx, sy, sz, m0, arrival, m2, size], si * 12);

      const put = (lx: number, ly: number, lz: number, nx: number, ny: number, nz: number, e: number, sd: number) => {
        const i3 = vi * 3, i4 = vi * 4;
        pos[i3] = lx; pos[i3 + 1] = ly; pos[i3 + 2] = lz;
        nor[i3] = nx; nor[i3 + 1] = ny; nor[i3 + 2] = nz;
        cen[i3] = cx; cen[i3 + 1] = cy;
        vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;
        spin[i3] = sx; spin[i3 + 1] = sy; spin[i3 + 2] = sz;
        meta[i4] = m0; meta[i4 + 1] = arrival; meta[i4 + 2] = m2; meta[i4 + 3] = size;
        edge[vi] = e; side[vi] = sd;
        vi++;
      };
      const k = poly.length;
      for (let i = 0; i < k; i++) {
        const p = poly[i], q = poly[(i + 1) % k];
        const px = p[0] - cx, py = p[1] - cy, qx = q[0] - cx, qy = q[1] - cy;
        put(0, 0, T, 0, 0, 1, 0, 0); put(px, py, T, 0, 0, 1, 1, 0); put(qx, qy, T, 0, 0, 1, 1, 0);
        put(0, 0, -T, 0, 0, -1, 0, 0); put(qx, qy, -T, 0, 0, -1, 1, 0); put(px, py, -T, 0, 0, -1, 1, 0);
        let nx = qy - py, ny = -(qx - px);
        const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        put(px, py, T, nx, ny, 0, 1, 1); put(px, py, -T, nx, ny, 0, 1, 1); put(qx, qy, -T, nx, ny, 0, 1, 1);
        put(px, py, T, nx, ny, 0, 1, 1); put(qx, qy, -T, nx, ny, 0, 1, 1); put(qx, qy, T, nx, ny, 0, 1, 1);
        tris.set([px, py, qx, qy, Math.abs(px * qy - qx * py) / 2, si], ti * 6);
        ti++;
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
      console.info(`[welcome] ${pieces.length} shards, size p50 ${q(0.5)} p80 ${q(0.8)} p95 ${q(0.95)} max ${q(1)} (pane ${W.toFixed(2)} x ${H.toFixed(2)})`);
    }
    return { geo, tris, phys, triCount: nt };
  }

  /** Dust is not seen until the crystal burns, so it is built a slice per frame. */
  function* buildDust(b: ReturnType<typeof buildShards>, rand: () => number, COUNT = high ? 22000 : 7000, slice = 2500): Generator<void, THREE.Points> {
    const { tris, phys, triCount } = b;
    const cdf = new Float64Array(triCount);
    let acc = 0;
    for (let i = 0; i < triCount; i++) { acc += tris[i * 6 + 4]; cdf[i] = acc; }
    const pick = (x: number) => { let lo = 0, hi = triCount - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < x) lo = m + 1; else hi = m; } return lo; };
    const pos = new Float32Array(COUNT * 3), cen = new Float32Array(COUNT * 3), vel = new Float32Array(COUNT * 3), spin = new Float32Array(COUNT * 3);
    const meta = new Float32Array(COUNT * 4), seed = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      if (i > 0 && i % slice === 0) yield;
      const t = pick(rand() * acc) * 6;
      let r1 = rand(), r2 = rand();
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const i3 = i * 3, i4 = i * 4, p = tris[t + 5] * 12;
      pos[i3] = tris[t] * r1 + tris[t + 2] * r2;
      pos[i3 + 1] = tris[t + 1] * r1 + tris[t + 3] * r2;
      cen[i3] = phys[p]; cen[i3 + 1] = phys[p + 1];
      vel[i3] = phys[p + 2]; vel[i3 + 1] = phys[p + 3]; vel[i3 + 2] = phys[p + 4];
      spin[i3] = phys[p + 5]; spin[i3 + 1] = phys[p + 6]; spin[i3 + 2] = phys[p + 7];
      meta[i4] = phys[p + 8]; meta[i4 + 1] = phys[p + 9]; meta[i4 + 2] = phys[p + 10]; meta[i4 + 3] = phys[p + 11];
      const u = rand() * 2 - 1;
      seed[i4] = Math.pow(rand(), 2.4);
      seed[i4 + 1] = rand();
      seed[i4 + 2] = rand();
      seed[i4 + 3] = Math.sign(u) * Math.pow(Math.abs(u), 1.7) * (rand() < 0.12 ? 2.6 : 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aCenter", new THREE.BufferAttribute(cen, 3));
    geo.setAttribute("aVel", new THREE.BufferAttribute(vel, 3));
    geo.setAttribute("aSpin", new THREE.BufferAttribute(spin, 3));
    geo.setAttribute("aMeta", new THREE.BufferAttribute(meta, 4));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const pts = new THREE.Points(geo, dustMat);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    return pts;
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

  // While the visitor reads the title: run the break code once on a small fracture and
  // compile its shaders, so the real click answers on the very next frame.
  let warm = 0;
  let disposed = false;
  const warmUp = () => {
    if (broken || disposed) return;
    const t0 = performance.now();
    const r = mulberry32(5);
    const b = buildShards(fracture([0, 0], W, H, r, 60), [0, 0], r);
    const gen = buildDust(b, r, 3000, 1e9);
    let step = gen.next();
    while (!step.done) step = gen.next();
    const d = step.value;
    const m = new THREE.Mesh(b.geo, shardMat);
    const v = new THREE.Mesh(screenGeo, veilMat);
    const tmp = new THREE.Scene();
    tmp.add(m, d, v);
    shardU.uSnap.value = silkRT.texture;
    renderer.compile(tmp, camera);
    b.geo.dispose();
    d.geometry.dispose();
    if (import.meta.env.DEV) console.info(`[welcome] warm-up ${(performance.now() - t0).toFixed(1)} ms`);
  };
  const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 50));
  warm = window.setTimeout(() => ric(warmUp), 700);

  function resize() {
    measure();
    silkU.uAspect.value = aspect;
    moteU.uPx.value = pxPerUnit();
    dustU.uPx.value = pxPerUnit();
    if (!broken) {
      shardU.uPane.value.set(W, H);
      dustU.uRibHalf.value.set(3 * tanH * aspect, 3 * tanH);
    }
  }

  const ndcToPane = (x: number, y: number): Pt => [THREE.MathUtils.clamp(x, -1, 1) * (W / 2), THREE.MathUtils.clamp(y, -1, 1) * (H / 2)];

  /** Strike at a point on screen (NDC, -1..1): the whole break and the hand-over. */
  function shatter(ndcX: number, ndcY: number, cb: StrikeCallbacks) {
    if (broken) return null;
    intro.progress(1);
    compU.uTextPar.value = 0;
    const impact = ndcToPane(ndcX, ndcY);

    // Freeze the frame exactly as it is on screen.
    snapRT = new THREE.WebGLRenderTarget(buf.x, buf.y, { depthBuffer: false });
    renderer.setRenderTarget(silkRT);
    renderer.render(silkScene, camera);
    renderer.setRenderTarget(snapRT);
    renderer.clear();
    renderer.render(compScene, camera);
    renderer.setRenderTarget(null);
    broken = true;

    const t0 = performance.now();
    const tA = t0;
    const rand = mulberry32((Math.abs(impact[0] * 7919 + impact[1] * 104729) | 0) + 17);
    const pieces = fracture(impact, W, H, rand, high ? 400 : 180);
    const tB = performance.now();
    const built = buildShards(pieces, impact, rand);
    const tC = performance.now();
    shardU.uImpact.value.set(impact[0], impact[1]);
    shardU.uPane.value.set(W, H);
    shardU.uSnap.value = snapRT.texture;
    moteU.uImpact.value.set(impact[0], impact[1]);

    shards = new THREE.Mesh(built.geo, shardMat);
    shards.frustumCulled = false;
    shards.renderOrder = 1;
    if (import.meta.env.DEV) console.info(`[welcome] fracture ${(tB - tA).toFixed(1)} ms, shards ${(tC - tB).toFixed(1)} ms`);
    const dustGen = buildDust(built, rand);
    const dustStep = () => {
      if (disposed) { gsap.ticker.remove(dustStep); return; }
      const r = dustGen.next();
      if (!r.done) return;
      gsap.ticker.remove(dustStep);
      dust = r.value;
      scene.add(dust);
    };
    gsap.ticker.add(dustStep);
    veil = new THREE.Mesh(screenGeo, veilMat);
    veil.frustumCulled = false;
    veil.renderOrder = 0;
    scene.add(veil, shards);
    if (import.meta.env.DEV) console.info(`[welcome] break built in ${(performance.now() - t0).toFixed(1)} ms`);

    const tl = gsap.timeline({ onComplete: cb.onDone });
    tl
      // 0-100ms: the tap lands. A flash in the gold, the surface rings.
      .fromTo(shardU.uFlash, { value: 1 }, { value: 0, duration: 0.6, ease: "power2.out" }, 0)
      .fromTo(shardU.uRipple, { value: 0.001 }, { value: 1, duration: 0.75, ease: "power2.out" }, 0)
      .to(moteU.uShock, { value: 1, duration: 1.1, ease: "expo.out" }, 0.03)
      // 50-370ms: micro-cracks race out from the point of contact.
      .fromTo(shardU.uCrack, { value: 0 }, { value: 1.15, duration: 0.32, ease: "power2.out" }, 0.05)
      // From ~250ms the pieces release in a cascade; time runs on for the whole shot.
      .fromTo(shardU.uT, { value: -0.24 }, { value: 3.2, duration: 3.44, ease: "none" }, 0)
      .fromTo(veilU.uVeil, { value: 0.72 }, { value: 0.48, duration: 1.6, ease: "sine.out" }, 0)
      .to(moteU.uAlpha, { value: 0, duration: 1.1, ease: "sine.in" }, 0.5)
      // A gold light travels across the crystal.
      .to(light, { v: 1, duration: 1.9, ease: "sine.inOut" }, 0.3)
      // The homepage starts building behind the glass.
      .add(cb.onReveal, 0.6)
      // 1.0-1.95s: the camera breaks through the plane of the glass.
      .to(cam, { x: 0.18, y: -0.07, z: 3.6, roll: 0.035, duration: 0.8, ease: "power3.inOut" }, 1.0)
      .to(cam, { ...CAM_END, roll: 0, duration: 1.5, ease: "sine.out" }, 1.8)
      // 1.65-2.45s: crystal burns into fine gold dust.
      .to(shardU.uDissolve, { value: 1, duration: 0.85, ease: "sine.inOut" }, 1.4)
      // 1.95-3.2s: the dust is drawn into a silk ribbon that sweeps the shadow away.
      .to(dustU.uGather, { value: 1, duration: 1.05, ease: "power2.inOut" }, 1.85)
      .fromTo(sweep, { value: 0.2 }, { value: 1.0, duration: 1.35, ease: "sine.inOut" }, 1.9)
      .to(dustU.uFade, { value: 0, duration: 0.45, ease: "sine.in" }, 2.85)
      .to(veilU.uVeil, { value: 0, duration: 0.3, ease: "sine.out" }, 2.95);
    if (import.meta.env.DEV) Object.assign(window, { __welcomeTl: tl });
    return tl;
  }

  if (import.meta.env.DEV) Object.assign(window, { __welcome: { renderer, silkU, compU, shardU, dustU, veilU, cam } });

  return {
    /** Pointer in NDC (-1..1): key light, parallax and the cursor glow. */
    setPointer(x: number, y: number) { ptrTarget.set(x, y); },
    paintTitle,
    /** The painted title takes over from the DOM title. */
    showTitle() {
      compU.uTextAlpha.value = 1;
      gsap.to(compU.uTextPar, { value: 1, duration: 1.6, ease: "sine.inOut" });
    },
    resize,
    shatter,
    dispose() {
      gsap.ticker.remove(frame);
      window.clearTimeout(warm);
      disposed = true;
      intro.kill();
      gsap.killTweensOf([compU.uTextPar, light, cam, sweep]);
      screenGeo.dispose();
      silkMat.dispose(); compMat.dispose(); moteMat.dispose(); moteGeo.dispose();
      silkRT.dispose(); snapRT?.dispose(); textTex.dispose();
      shards?.geometry.dispose();
      dust?.geometry.dispose();
      shardMat.dispose(); dustMat.dispose(); veilMat.dispose();
      renderer.dispose();
    },
  };
}
