import { useMemo, useRef, useState } from "react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { riseIn, splitReveal } from "../motion/reveals";
import { relations, skillGroups, usedIn } from "../data/skills";
import { SectionHeading } from "../components/SectionHeading";
import { useMediaQuery } from "../hooks/useMedia";

type Pos = { x: number; y: number };

/** Group hubs: AI at the heart, the rest in a ring. Percent units of the network box. */
const HUBS: Record<string, Pos> = {
  ai: { x: 50, y: 50 },
  lang: { x: 20, y: 22 },
  backend: { x: 50, y: 21 },
  tools: { x: 80, y: 22 },
  db: { x: 80, y: 78 },
  cloud: { x: 50, y: 80 },
  integrations: { x: 20, y: 78 },
};

/** Hand-placed exceptions where the fan would collide with a hub label or the edge. */
const NUDGE: Record<string, Pos> = {
  "Google Services": { x: 8.5, y: 71 },
  "OAuth 2.0": { x: 31, y: 90 },
  PM2: { x: 36.5, y: 82 },
  "Claude Code": { x: 88.5, y: 31 },
  "Unit Testing": { x: 90.5, y: 15 },
  ChatGPT: { x: 77.5, y: 36 },
};

/** Skills fan outward from their hub, away from the centre, alternating two radii. */
function layoutSkills() {
  const pos = new Map<string, Pos>();
  const group = new Map<string, string>();
  for (const g of skillGroups) {
    const hub = HUBS[g.id];
    const n = g.skills.length;
    const central = hub.x === 50 && hub.y === 50;
    const out = Math.atan2((hub.y - 50) * 0.62, hub.x - 50);
    const spread = central ? Math.PI * 2 : hub.x === 50 || n >= 7 ? Math.PI * 1.3 : Math.PI * 1.05;
    g.skills.forEach((s, i) => {
      const t = central ? i / n : n === 1 ? 0.5 : i / (n - 1);
      const a = central ? t * spread - Math.PI / 2 + 0.4 : out - spread / 2 + spread * t;
      const r = central ? 1 : 1 + (i % 2) * 0.34;
      const x = hub.x + Math.cos(a) * ((central ? 12 : 12) + 3 * Math.abs(Math.cos(a))) * r;
      const y = hub.y + Math.sin(a) * (central ? 14 : 13.5) * r;
      pos.set(s, NUDGE[s] ?? { x: Math.min(94, Math.max(6, x)), y: Math.min(96, Math.max(4, y)) });
      group.set(s, g.id);
    });
  }
  return { pos, group };
}

const { pos: SKILL_POS, group: SKILL_GROUP } = layoutSkills();
const GROUP_BY_ID = new Map(skillGroups.map((g) => [g.id, g]));

function relatedTo(skill: string) {
  const out: string[] = [];
  for (const [a, b] of relations) {
    if (a === skill) out.push(b);
    else if (b === skill) out.push(a);
  }
  return out;
}

function SkillInfo({ skill }: { skill: string | null }) {
  if (!skill) {
    return <p className="text-ivory/65">Select a technology to see where it appears in my work and what it connects to.</p>;
  }
  const g = GROUP_BY_ID.get(SKILL_GROUP.get(skill)!)!;
  const used = usedIn[skill];
  const rel = relatedTo(skill);
  return (
    <div>
      <p className="text-sm text-sage-2">{g.label}</p>
      <h3 className="mt-1 font-display text-[2.2rem] leading-none text-ivory">{skill}</h3>
      <p className="mt-3 text-sm text-ivory/70">{g.blurb}</p>
      {used ? (
        <>
          <p className="mt-5 text-sm font-medium text-ivory/85">Where it appears on my résumé</p>
          <ul className="mt-2 space-y-1 text-[0.92rem] text-ivory/80">
            {used.map((u) => <li key={u} className="flex gap-2"><span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-gold" aria-hidden="true" />{u}</li>)}
          </ul>
        </>
      ) : (
        <p className="mt-5 text-sm text-ivory/70">Listed in my technical skills.</p>
      )}
      {rel.length ? (
        <p className="mt-5 text-sm text-ivory/70"><span className="text-ivory/85">Connects with: </span>{rel.join(", ")}</p>
      ) : null}
    </div>
  );
}

export function Expertise() {
  const root = useRef<HTMLElement>(null);
  const [sel, setSel] = useState<string | null>("Node.js");
  const [hover, setHover] = useState<string | null>(null);
  const wide = useMediaQuery("(min-width: 1024px)");
  const focus = hover ?? sel;
  const lit = useMemo(() => new Set(focus ? [focus, ...relatedTo(focus)] : []), [focus]);
  const focusGroup = focus ? SKILL_GROUP.get(focus) : null;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ_MOTION, () => {
        splitReveal(root.current!);
        riseIn(root.current!);
        const net = root.current!.querySelector("[data-net]");
        if (!net) {
          // Phones: each group card slides up and its chips pop in one after another.
          gsap.utils.toArray<HTMLElement>("[data-group]").forEach((g) => {
            gsap.timeline({ scrollTrigger: { trigger: g, start: "top 88%", once: true } })
              .fromTo(g, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out" })
              .fromTo(g.querySelectorAll("[data-chip]"), { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.5, stagger: 0.04, ease: "back.out(2.5)" }, 0.2);
          });
          return;
        }
        // The network assembles out of the centre, then its threads draw in.
        const tl = gsap.timeline({ scrollTrigger: { trigger: net, start: "top 80%", end: "top 25%", scrub: 1 } });
        tl.fromTo("[data-hub]", { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, stagger: 0.04, ease: "back.out(2)" }, 0)
          .fromTo("[data-skill]", {
            x: (_i: number, el: HTMLElement) => (50 - parseFloat(el.style.left)) * 6,
            y: (_i: number, el: HTMLElement) => (50 - parseFloat(el.style.top)) * 4,
            scale: 0.3, autoAlpha: 0,
          }, { x: 0, y: 0, scale: 1, autoAlpha: 1, stagger: 0.01, ease: "power3.out" }, 0.1)
          .fromTo("[data-thread]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, stagger: 0.01, ease: "none" }, 0.35);
      });
    },
    { scope: root, dependencies: [wide], revertOnUpdate: true },
  );

  return (
    <section id="expertise" ref={root} tabIndex={-1} aria-labelledby="exp2-title" className="relative z-[2] py-[clamp(6rem,12vw,10rem)] outline-none">
      <div className="shell">
        <SectionHeading index="05" label="Technical expertise" id="exp2-title">
          A connected stack, not a list.
        </SectionHeading>
        <p data-rise className="lede mt-6">
          Technologies from my résumé, grouped by discipline. Lines show which ones work together; select one to see where I have used it.
        </p>

        {wide ? (
          <div className="mt-14 grid grid-cols-[minmax(0,1fr)_19rem] gap-10">
            <div data-net className="relative aspect-[16/11] w-full" role="group" aria-label="Technology network">
              <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 160 110" preserveAspectRatio="none" aria-hidden="true">
                {skillGroups.flatMap((g) =>
                  g.skills.map((s) => {
                    const a = HUBS[g.id], b = SKILL_POS.get(s)!;
                    const on = focusGroup === g.id;
                    return (
                      <line key={`${g.id}-${s}`} data-thread x1={a.x * 1.6} y1={a.y * 1.1} x2={b.x * 1.6} y2={b.y * 1.1} pathLength={1} strokeDasharray={1}
                        stroke={on ? "rgb(223 169 78 / .6)" : "rgb(244 238 227 / .14)"} strokeWidth={0.18} style={{ transition: "stroke .3s" }} />
                    );
                  }),
                )}
                {relations.map(([a, b]) => {
                  const A = SKILL_POS.get(a), B = SKILL_POS.get(b);
                  if (!A || !B) return null;
                  const on = lit.has(a) && lit.has(b) && (a === focus || b === focus);
                  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 - 6;
                  return (
                    <path key={`${a}-${b}`} data-thread d={`M${A.x * 1.6} ${A.y * 1.1} Q ${mx * 1.6} ${my * 1.1} ${B.x * 1.6} ${B.y * 1.1}`} fill="none" pathLength={1} strokeDasharray={1}
                      stroke={on ? "#DFA94E" : "rgb(105 143 123 / .26)"} strokeWidth={on ? 0.32 : 0.18}
                      style={{ transition: "stroke .3s" }} />
                  );
                })}
              </svg>

              {skillGroups.map((g) => (
                <span key={g.id} data-hub aria-hidden="true"
                  className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-3.5 py-1.5 font-display text-[1.15rem] leading-none transition-colors duration-300 ${focusGroup === g.id ? "border-gold bg-[rgb(223_169_78/0.15)] text-ivory" : "border-ivory/20 bg-obsidian/80 text-ivory/80"}`}
                  style={{ left: `${HUBS[g.id].x}%`, top: `${HUBS[g.id].y}%` }}>
                  {g.label}
                </span>
              ))}

              {skillGroups.flatMap((g) =>
                g.skills.map((s) => {
                  const p = SKILL_POS.get(s)!;
                  const on = s === focus;
                  const near = lit.has(s);
                  return (
                    <button key={s} type="button" data-skill
                      onClick={() => setSel(s)}
                      onPointerEnter={() => setHover(s)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover(s)}
                      onBlur={() => setHover(null)}
                      aria-pressed={sel === s}
                      className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-2.5 py-1 text-[0.78rem] transition-[background-color,border-color,color,box-shadow,opacity] duration-300 ${
                        on ? "border-gold bg-gold text-obsidian shadow-[0_0_24px_rgb(223_169_78/.6)]"
                          : near ? "border-gold/70 bg-[rgb(18_41_31/0.95)] text-ivory"
                          : focus ? "border-ivory/15 bg-[rgb(8_14_11/0.9)] text-ivory/60" : "border-ivory/20 bg-[rgb(8_14_11/0.9)] text-ivory/85"
                      }`}
                      style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    >
                      {s}
                    </button>
                  );
                }),
              )}
            </div>
            <aside className="self-center rounded-[1.5rem] border border-ivory/12 bg-[rgb(8_14_11/0.65)] p-6" aria-live="polite">
              <SkillInfo skill={focus} />
            </aside>
          </div>
        ) : (
          <div className="mt-10">
            <p className="flex items-center gap-2 text-[0.82rem] text-ivory/60">
              <span className="h-2 w-2 rounded-full bg-gold shadow-[0_0_10px_rgb(223_169_78)]" aria-hidden="true" /> selected
              <span className="ml-3 h-2 w-2 rounded-full border border-gold/70" aria-hidden="true" /> works with it
            </p>
            <div className="mt-6 space-y-3">
              {skillGroups.map((g) => {
                const hasSel = sel != null && SKILL_GROUP.get(sel) === g.id;
                const litCount = g.skills.filter((s) => s !== sel && lit.has(s)).length;
                return (
                  <div key={g.id} data-group className={`rounded-[1.5rem] border p-4 transition-colors duration-500 ${hasSel ? "border-gold/50 bg-[rgb(18_41_31/0.7)]" : "border-ivory/10 bg-[rgb(8_14_11/0.45)]"}`}>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-[1.6rem] leading-tight text-ivory">{g.label}</h3>
                      {litCount && !hasSel ? <span className="text-xs text-gold-soft">{litCount} linked</span> : null}
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {g.skills.map((s) => {
                        const on = sel === s;
                        const near = !on && lit.has(s);
                        return (
                          <li key={s} data-chip>
                            <button type="button" onClick={() => setSel(s)} aria-pressed={on}
                              className={`min-h-[40px] rounded-full border px-3.5 text-sm transition-[background-color,border-color,color,box-shadow,transform] duration-300 active:scale-95 ${
                                on ? "border-gold bg-gold text-obsidian shadow-[0_0_22px_rgb(223_169_78/.55)]"
                                  : near ? "border-gold/70 bg-[rgb(223_169_78/0.1)] text-ivory"
                                  : "border-ivory/20 text-ivory/80"
                              }`}>
                              {s}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {hasSel ? (
                      <div key={sel} className="mt-4 animate-[label-in_.6s_var(--ease-out-expo)_both] rounded-2xl border border-ivory/12 bg-[rgb(8_14_11/0.7)] p-5" aria-live="polite">
                        <SkillInfo skill={sel} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
