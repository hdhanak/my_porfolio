import { DISPLAY_FONT, SANS_FONT, drawMonogram, goldGradient, mulberry32, wrapLines } from "../../scene/gl";
import { experience, profile, type Role } from "../../data/profile";

/**
 * Paints every page of the experience book onto 2D canvases (later used as textures).
 * All copy comes from data/profile.ts: nothing here is new content.
 */

export const PAGE_W = 1100;
export const PAGE_H = 1500;

const INK = "#1d2a23";
const INK_SOFT = "#4a5a50";
const GOLD = "#a8742a";
const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

function canvas(w = PAGE_W, h = PAGE_H) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
}

/** Ivory paper: warm base, soft fibre noise, darker towards the gutter. */
function paper(ctx: CanvasRenderingContext2D, gutterLeft: boolean, seed: number) {
  const w = PAGE_W, h = PAGE_H;
  ctx.fillStyle = "#efe6d3";
  ctx.fillRect(0, 0, w, h);
  const rand = mulberry32(seed);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(120,95,50,0.035)" : "rgba(255,255,255,0.05)";
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2.5, 1);
  }
  const g = ctx.createLinearGradient(gutterLeft ? 0 : w, 0, gutterLeft ? w * 0.22 : w * 0.78, 0);
  g.addColorStop(0, "rgba(60,40,10,0.22)");
  g.addColorStop(1, "rgba(60,40,10,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const e = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.8);
  e.addColorStop(0, "rgba(0,0,0,0)");
  e.addColorStop(1, "rgba(80,60,20,0.12)");
  ctx.fillStyle = e;
  ctx.fillRect(0, 0, w, h);
}

function folio(ctx: CanvasRenderingContext2D, text: string, n: number, gutterLeft: boolean) {
  ctx.font = `italic 400 30px ${DISPLAY_FONT}`;
  ctx.fillStyle = INK_SOFT;
  ctx.textAlign = gutterLeft ? "right" : "left";
  ctx.fillText(text, gutterLeft ? PAGE_W - 110 : 110, 120);
  ctx.textAlign = "center";
  ctx.font = `400 30px ${DISPLAY_FONT}`;
  ctx.fillText(String(n), PAGE_W / 2, PAGE_H - 80);
  ctx.textAlign = "left";
}

function ornament(ctx: CanvasRenderingContext2D, cx: number, y: number, w = 220) {
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx - 14, y); ctx.moveTo(cx + 14, y); ctx.lineTo(cx + w / 2, y); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(cx, y - 8); ctx.lineTo(cx + 8, y); ctx.lineTo(cx, y + 8); ctx.lineTo(cx - 8, y); ctx.closePath(); ctx.fill();
}

function paragraph(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, font: string, lh: number, color = INK) {
  ctx.font = font;
  ctx.fillStyle = color;
  const lines = wrapLines(ctx, text, width);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + lines.length * lh;
}

/** Emerald leather with an embossed gold frame, monogram and title. Also returns a bump map. */
export function paintCover() {
  const [c, ctx] = canvas();
  const [b, bctx] = canvas(PAGE_W / 2, PAGE_H / 2);
  const w = PAGE_W, h = PAGE_H;
  const base = ctx.createRadialGradient(w * 0.45, h * 0.4, 50, w / 2, h / 2, h * 0.75);
  base.addColorStop(0, "#1a4231"); base.addColorStop(0.6, "#0f2a1f"); base.addColorStop(1, "#08170f");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // Leather grain
  const rand = mulberry32(77);
  for (let i = 0; i < 26000; i++) {
    const x = rand() * w, y = rand() * h, r = 0.6 + rand() * 1.8;
    ctx.fillStyle = rand() > 0.5 ? "rgba(0,0,0,0.16)" : "rgba(120,170,140,0.05)";
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Bump + metalness map: black leather, white raised gold work.
  bctx.fillStyle = "#000000";
  bctx.fillRect(0, 0, b.width, b.height);
  bctx.scale(0.5, 0.5);

  const frame = (ctx2: CanvasRenderingContext2D, stroke: string | CanvasGradient) => {
    ctx2.strokeStyle = stroke;
    ctx2.lineWidth = 4;
    ctx2.strokeRect(70, 70, w - 140, h - 140);
    ctx2.lineWidth = 1.5;
    ctx2.strokeRect(90, 90, w - 180, h - 180);
    // Corner flourishes
    [[90, 90], [w - 90, 90], [90, h - 90], [w - 90, h - 90]].forEach(([x, y]) => {
      ctx2.beginPath(); ctx2.arc(x, y, 22, 0, Math.PI * 2); ctx2.stroke();
    });
  };
  const gold = goldGradient(ctx, 0, 0, w, h);
  frame(ctx, gold);
  frame(bctx, "#ffffff");

  const mono = (ctx2: CanvasRenderingContext2D, fill?: string) => {
    ctx2.save();
    ctx2.translate(0, -h * 0.2);
    drawMonogram(ctx2, w, h, { size: 260, fill });
    ctx2.restore();
  };
  mono(ctx);
  mono(bctx, "#ffffff");

  const title = (ctx2: CanvasRenderingContext2D, fill: string | CanvasGradient) => {
    ctx2.textAlign = "center";
    ctx2.fillStyle = fill;
    ctx2.font = `400 92px ${DISPLAY_FONT}`;
    ctx2.fillText("Professional", w / 2, h * 0.56);
    ctx2.font = `italic 400 92px ${DISPLAY_FONT}`;
    ctx2.fillText("Experience", w / 2, h * 0.56 + 104);
    ctx2.font = `400 34px ${SANS_FONT}`;
    ctx2.fillText(profile.name.toUpperCase().split("").join(" "), w / 2, h * 0.84);
    ctx2.textAlign = "left";
  };
  title(ctx, goldGradient(ctx, w * 0.25, 0, w * 0.75, 0));
  title(bctx, "#ffffff");
  ornament(ctx, w / 2, h * 0.47, 300);
  return { map: c, bump: b };
}

/** Inside cover: emerald endpaper with a fine gold lattice and the section's line. */
export function paintEndpaper(heading: string) {
  const [c, ctx] = canvas();
  const w = PAGE_W, h = PAGE_H;
  ctx.fillStyle = "#10281d";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(223,169,78,0.16)";
  ctx.lineWidth = 1;
  for (let x = -h; x < w + h; x += 46) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h * 0.6, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h * 0.6, 0); ctx.stroke();
  }
  const v = ctx.createRadialGradient(w / 2, h / 2, 100, w / 2, h / 2, h * 0.7);
  v.addColorStop(0, "rgba(16,40,29,0.92)"); v.addColorStop(0.55, "rgba(16,40,29,0.6)"); v.addColorStop(1, "rgba(5,12,8,0.4)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = goldGradient(ctx, w * 0.2, 0, w * 0.8, 0);
  ctx.font = `400 74px ${DISPLAY_FONT}`;
  const lines = wrapLines(ctx, heading, w * 0.62);
  lines.forEach((l, i) => ctx.fillText(l, w / 2, h * 0.45 + i * 84));
  ornament(ctx, w / 2, h * 0.45 + lines.length * 84 + 10, 260);
  ctx.textAlign = "left";
  return c;
}

/** Right-hand chapter opener for one role. */
export function paintChapter(role: Role, n: number, page: number) {
  const [c, ctx] = canvas();
  paper(ctx, true, 100 + n);
  const x = 130, width = PAGE_W - 260;
  folio(ctx, role.company, page, true);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `500 34px ${SANS_FONT}`;
  ctx.fillText(`CHAPTER ${ROMAN[n]}`.split("").join(" "), PAGE_W / 2, 300);
  ornament(ctx, PAGE_W / 2, 345, 240);
  ctx.fillStyle = INK;
  ctx.font = `400 96px ${DISPLAY_FONT}`;
  const nameLines = wrapLines(ctx, role.company, width);
  nameLines.forEach((l, i) => ctx.fillText(l, PAGE_W / 2, 470 + i * 100));
  let y = 470 + nameLines.length * 100 + 10;
  ctx.font = `italic 400 46px ${DISPLAY_FONT}`;
  ctx.fillStyle = INK_SOFT;
  wrapLines(ctx, role.title, width).forEach((l) => { ctx.fillText(l, PAGE_W / 2, y); y += 56; });
  y += 30;
  ctx.font = `400 30px ${SANS_FONT}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(`${role.start} – ${role.end}  ·  ${role.location}`, PAGE_W / 2, y);
  ctx.textAlign = "left";
  y += 110;
  // Drop cap
  const first = role.summary[0];
  ctx.font = `400 150px ${DISPLAY_FONT}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(first, x, y + 54);
  const capW = ctx.measureText(first).width + 18;
  ctx.font = `400 44px ${DISPLAY_FONT}`;
  ctx.fillStyle = INK;
  const words = wrapLines(ctx, role.summary.slice(1), width - capW);
  let yy = y;
  words.slice(0, 2).forEach((l) => { ctx.fillText(l, x + capW, yy); yy += 58; });
  const rest = words.slice(2).join(" ");
  if (rest) paragraph(ctx, rest, x, yy, width, `400 44px ${DISPLAY_FONT}`, 58);
  return c;
}

/** Left-hand page: responsibilities and technologies for one role. */
export function paintDetails(role: Role, page: number) {
  const [c, ctx] = canvas();
  paper(ctx, false, 200 + page);
  const x = 130, width = PAGE_W - 260;
  folio(ctx, role.title, page, false);
  ctx.fillStyle = GOLD;
  ctx.font = `500 28px ${SANS_FONT}`;
  ctx.fillText("R E S P O N S I B I L I T I E S", x, 260);
  ctx.fillRect(x, 282, 120, 2);
  let y = 360;
  role.points.forEach((p) => {
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(x + 8, y - 12, 6, 0, Math.PI * 2); ctx.fill();
    y = paragraph(ctx, p, x + 40, y, width - 40, `400 43px ${DISPLAY_FONT}`, 55) + 24;
  });
  y = Math.max(y + 40, 1060);
  ctx.fillStyle = GOLD;
  ctx.font = `500 28px ${SANS_FONT}`;
  ctx.fillText("T E C H N O L O G I E S", x, y);
  ctx.fillRect(x, y + 22, 120, 2);
  y += 80;
  ctx.font = `400 30px ${SANS_FONT}`;
  let cx = x;
  role.stack.forEach((s) => {
    const tw = ctx.measureText(s).width + 44;
    if (cx + tw > x + width) { cx = x; y += 64; }
    ctx.strokeStyle = "rgba(168,116,42,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(cx, y - 36, tw, 50, 25); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(s, cx + 22, y - 2);
    cx += tw + 14;
  });
  return c;
}

/** Closing chapter: education. */
export function paintEducation(n: number, page: number) {
  const [c, ctx] = canvas();
  paper(ctx, true, 300);
  const e = profile.education;
  folio(ctx, "Education", page, true);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `500 34px ${SANS_FONT}`;
  ctx.fillText(`CHAPTER ${ROMAN[n]}`.split("").join(" "), PAGE_W / 2, 300);
  ornament(ctx, PAGE_W / 2, 345, 240);
  ctx.fillStyle = INK;
  ctx.font = `400 92px ${DISPLAY_FONT}`;
  ctx.fillText("Education", PAGE_W / 2, 480);
  ctx.font = `400 200px ${DISPLAY_FONT}`;
  ctx.fillStyle = goldGradient(ctx, PAGE_W * 0.3, 0, PAGE_W * 0.7, 0);
  ctx.fillText(e.year, PAGE_W / 2, 760);
  ctx.fillStyle = INK;
  let y = 880;
  ctx.font = `italic 400 50px ${DISPLAY_FONT}`;
  wrapLines(ctx, e.degree, PAGE_W - 260).forEach((l) => { ctx.fillText(l, PAGE_W / 2, y); y += 62; });
  y += 20;
  ctx.font = `400 36px ${DISPLAY_FONT}`;
  ctx.fillStyle = INK_SOFT;
  wrapLines(ctx, e.school, PAGE_W - 260).forEach((l) => { ctx.fillText(l, PAGE_W / 2, y); y += 48; });
  y += 30;
  ctx.font = `400 30px ${SANS_FONT}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(e.grade, PAGE_W / 2, y);
  ornament(ctx, PAGE_W / 2, y + 90, 300);
  ctx.textAlign = "left";
  return c;
}

export function paintBlank(seed: number, gutterLeft: boolean) {
  const [c, ctx] = canvas();
  paper(ctx, gutterLeft, seed);
  return c;
}

export type SheetArt = { front: HTMLCanvasElement; back: HTMLCanvasElement; frontBump?: HTMLCanvasElement; caption: string };

/**
 * Sheets in reading order. Turning sheet k reveals its back on the left and
 * sheet k+1's front on the right.
 */
export function paintBook(heading: string): SheetArt[] {
  const cover = paintCover();
  const sheets: SheetArt[] = [{ front: cover.map, frontBump: cover.bump, back: paintEndpaper(heading), caption: "Cover" }];
  let page = 1;
  experience.forEach((role, i) => {
    sheets.push({ front: paintChapter(role, i, page), back: paintDetails(role, page + 1), caption: `Chapter ${ROMAN[i]}: ${role.company}` });
    page += 2;
  });
  sheets.push({ front: paintEducation(experience.length, page), back: paintBlank(999, false), caption: `Chapter ${ROMAN[experience.length]}: Education` });
  return sheets;
}
