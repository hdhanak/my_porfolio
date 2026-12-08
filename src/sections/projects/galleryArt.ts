import { DISPLAY_FONT, SANS_FONT, goldGradient, wrapLines } from "../../scene/gl";
import { featuredProjects, moreProjects } from "../../data/projects";

/** Exhibit faces, painted from the project data. Transparent so the smoked glass shows through. */

export const ART_W = 1600;
export const ART_H = 1000;

function face() {
  const c = document.createElement("canvas");
  c.width = ART_W; c.height = ART_H;
  const ctx = c.getContext("2d")!;
  // A faint inner vignette so type sits on a darker pool of glass.
  const g = ctx.createRadialGradient(ART_W * 0.35, ART_H * 0.45, 50, ART_W * 0.5, ART_H * 0.5, ART_W * 0.75);
  g.addColorStop(0, "rgba(6,14,10,0.55)");
  g.addColorStop(1, "rgba(6,14,10,0.15)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ART_W, ART_H);
  return [c, ctx] as const;
}

function stackRow(ctx: CanvasRenderingContext2D, items: string[], x: number, y: number, maxW: number) {
  ctx.font = `400 30px ${SANS_FONT}`;
  let cx = x;
  items.forEach((s) => {
    const w = ctx.measureText(s).width + 44;
    if (cx + w > x + maxW) { cx = x; y += 60; }
    ctx.strokeStyle = "rgba(223,169,78,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(cx, y - 36, w, 50, 25); ctx.stroke();
    ctx.fillStyle = "rgba(244,238,227,0.85)";
    ctx.fillText(s, cx + 22, y - 1);
    cx += w + 14;
  });
}

export type ExhibitArt = { canvas: HTMLCanvasElement; name: string };

export function paintExhibits(): ExhibitArt[] {
  const out: ExhibitArt[] = featuredProjects.map((p) => {
    const [c, ctx] = face();
    const x = 110;
    ctx.fillStyle = goldGradient(ctx, x, 0, x + 300, 0);
    ctx.font = `400 150px ${DISPLAY_FONT}`;
    ctx.fillText(p.index, x - 6, 230);
    ctx.font = `500 30px ${SANS_FONT}`;
    ctx.fillStyle = "#ecc47f";
    ctx.fillText(p.kind, x, 300);
    ctx.fillStyle = "#f4eee3";
    ctx.font = `400 124px ${DISPLAY_FONT}`;
    ctx.fillText(p.name, x - 4, 430);
    ctx.font = `italic 400 42px ${DISPLAY_FONT}`;
    ctx.fillStyle = "rgba(244,238,227,0.7)";
    ctx.fillText(`${p.role}${p.duration ? ` · ${p.duration}` : ""}`, x, 495);
    ctx.font = `400 40px ${DISPLAY_FONT}`;
    ctx.fillStyle = "rgba(244,238,227,0.88)";
    const lines = wrapLines(ctx, p.overview, ART_W - 2 * x);
    lines.slice(0, 4).forEach((l, i) => ctx.fillText(l, x, 590 + i * 54));
    stackRow(ctx, p.stack.slice(0, 7), x, 590 + Math.min(4, lines.length) * 54 + 70, ART_W - 2 * x);
    return { canvas: c, name: p.name };
  });
  const [c, ctx] = face();
  const x = 110;
  ctx.fillStyle = "#f4eee3";
  ctx.font = `400 116px ${DISPLAY_FONT}`;
  ctx.fillText("More backend work", x, 250);
  ctx.font = `400 40px ${DISPLAY_FONT}`;
  ctx.fillStyle = "rgba(244,238,227,0.75)";
  wrapLines(ctx, "Six more projects from the résumé, across e-commerce, finance, billing, payments and real-time apps.", ART_W - 2 * x)
    .forEach((l, i) => ctx.fillText(l, x, 330 + i * 52));
  moreProjects.forEach((m, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const px = x + col * 700, py = 520 + row * 140;
    ctx.fillStyle = "rgba(223,169,78,0.45)";
    ctx.fillRect(px, py - 60, 620, 2);
    ctx.fillStyle = "#f4eee3";
    ctx.font = `400 46px ${DISPLAY_FONT}`;
    ctx.fillText(m.name, px, py);
    ctx.font = `400 26px ${SANS_FONT}`;
    ctx.fillStyle = "rgba(244,238,227,0.55)";
    ctx.fillText(m.stack.join(", "), px, py + 40);
  });
  out.push({ canvas: c, name: "More backend work" });
  return out;
}
