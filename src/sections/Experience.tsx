import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { ChevronDown, GraduationCap } from "lucide-react";
import { gsap, ScrollTrigger, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { riseIn, splitReveal } from "../motion/reveals";
import { experience, profile, type Role } from "../data/profile";
import { SectionHeading } from "../components/SectionHeading";
import { useDesktop, useReducedMotion } from "../hooks/useMedia";
import { webglAvailable } from "../scene/gl";

const ExperienceBook = lazy(() => import("./experience/ExperienceBook"));
const HEADING = "Four years, two teams, one craft.";

function RoleItem({ role, open, onToggle }: { role: Role; open: boolean; onToggle: (id: string) => void }) {
  const panelId = `role-${role.id}`;
  return (
    <li data-milestone className="relative grid gap-6 pl-12 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-12 md:pl-0">
      <div className="md:pr-10 md:text-right">
        <p className="font-display text-[1.7rem] leading-none text-gold-soft md:text-[2.1rem]">{role.end.split(" ")[1]}</p>
        <p className="mt-2 text-sm text-ivory/70">
          <time>{role.start}</time> – <time>{role.end}</time>
        </p>
      </div>

      {/* milestone node, sitting on the timeline */}
      <span data-node aria-hidden="true" className="absolute left-[0.6rem] top-2 grid h-5 w-5 -translate-x-1/2 place-items-center md:left-[12rem]">
        <span className="absolute inset-0 rounded-full border border-gold/60" />
        <span data-node-core className="h-2 w-2 rounded-full bg-gold shadow-[0_0_16px_4px_rgb(223_169_78/.6)]" />
      </span>

      <article className="md:pl-10">
        <h3 className="font-display text-[clamp(1.9rem,3vw,2.6rem)] leading-tight text-ivory">{role.company}</h3>
        <p className="mt-1 text-[1.02rem] text-ivory/85">{role.title}</p>
        <p className="text-sm text-ivory/60">{role.location}</p>
        <p className="mt-4 max-w-[46rem] text-ivory/75">{role.summary}</p>
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Technologies">
          {role.stack.map((s) => <li key={s} className="chip">{s}</li>)}
        </ul>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onToggle(role.id)}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ivory/20 px-5 text-sm text-ivory/90 transition-colors hover:border-gold/70"
        >
          {open ? "Hide responsibilities" : "Show responsibilities"}
          <ChevronDown size={16} aria-hidden="true" className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
        <div
          id={panelId}
          className="grid transition-[grid-template-rows,opacity] duration-500 ease-[var(--ease-out-expo)]"
          style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}
          onTransitionEnd={(e) => { if (e.propertyName === "grid-template-rows") ScrollTrigger.refresh(); }}
        >
          <div className="overflow-hidden" inert={!open}>
            <ul className="mt-5 max-w-[46rem] space-y-3 border-l border-gold/30 pl-5">
              {role.points.map((p) => (
                <li key={p} className="text-[0.98rem] leading-relaxed text-ivory/85">{p}</li>
              ))}
            </ul>
          </div>
        </div>
      </article>
    </li>
  );
}

export function Experience() {
  const root = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<string | null>(experience[0].id);
  const toggle = useCallback((id: string) => setOpen((cur) => (cur === id ? null : id)), []);
  const desktop = useDesktop();
  const reduced = useReducedMotion();
  // Desktop with motion and WebGL reads the career as a book; everything else keeps the timeline.
  const asBook = desktop && !reduced && webglAvailable();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ_MOTION, () => {
        splitReveal(root.current!);
        riseIn(root.current!);
        if (!root.current!.querySelector("[data-timeline]")) return;
        // The golden line draws with scroll; each milestone ignites as the line reaches it.
        gsap.fromTo("[data-line]", { scaleY: 0 }, {
          scaleY: 1, ease: "none",
          scrollTrigger: { trigger: "[data-timeline]", start: "top 70%", end: "bottom 60%", scrub: 0.8 },
        });
        gsap.utils.toArray<HTMLElement>("[data-milestone]").forEach((m) => {
          const core = m.querySelector("[data-node-core]");
          const node = m.querySelector("[data-node]");
          const content = m.querySelectorAll("article > *, div:first-child > *");
          gsap.timeline({ scrollTrigger: { trigger: m, start: "top 68%", toggleActions: "play none none reverse" } })
            .fromTo(node, { scale: 0.4, autoAlpha: 0.3 }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: "back.out(3)" })
            .fromTo(core, { scale: 0 }, { scale: 1, duration: 0.4, ease: "back.out(4)" }, "<0.1")
            .fromTo(content, { x: 30, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.8, stagger: 0.06, ease: "power3.out" }, "<");
        });
      });
    },
    { scope: root, dependencies: [asBook], revertOnUpdate: true },
  );

  return (
    <section id="experience" ref={root} tabIndex={-1} aria-labelledby="exp-title" className="relative z-[2] py-[clamp(6rem,12vw,10rem)] outline-none">
      <div className="shell">
        <SectionHeading index="03" label="Professional experience" id="exp-title">
          {HEADING}
        </SectionHeading>

        {asBook ? (
          <Suspense fallback={<div className="mt-14 h-[min(74svh,46rem)]" />}>
            <ExperienceBook heading={HEADING} />
          </Suspense>
        ) : (
        <div data-timeline className="relative mt-20">
          <span className="absolute bottom-0 left-[0.6rem] top-2 w-px bg-ivory/10 md:left-[12rem]" aria-hidden="true" />
          <span data-line className="absolute bottom-0 left-[0.6rem] top-2 w-px origin-top bg-gradient-to-b from-gold via-gold-soft to-gold/20 shadow-[0_0_12px_rgb(223_169_78/.6)] md:left-[12rem]" aria-hidden="true" />

          <ol className="space-y-24">
            {experience.map((r) => (
              <RoleItem key={r.id} role={r} open={open === r.id} onToggle={toggle} />
            ))}
            <li data-milestone className="relative grid gap-6 pl-12 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-12 md:pl-0">
              <div className="md:pr-10 md:text-right">
                <p className="font-display text-[1.7rem] leading-none text-gold-soft md:text-[2.1rem]">{profile.education.year}</p>
                <p className="mt-2 text-sm text-ivory/70">Graduated</p>
              </div>
              <span data-node aria-hidden="true" className="absolute left-[0.6rem] top-2 grid h-5 w-5 -translate-x-1/2 place-items-center md:left-[12rem]">
                <span className="absolute inset-0 rounded-full border border-gold/60" />
                <span data-node-core className="h-2 w-2 rounded-full bg-gold shadow-[0_0_16px_4px_rgb(223_169_78/.6)]" />
              </span>
              <article className="md:pl-10">
                <h3 className="flex items-center gap-3 font-display text-[clamp(1.9rem,3vw,2.6rem)] leading-tight text-ivory">
                  <GraduationCap size={26} className="text-gold" strokeWidth={1.4} aria-hidden="true" />
                  {profile.education.degree}
                </h3>
                <p className="mt-1 text-ivory/80">{profile.education.school} · {profile.education.grade}</p>
              </article>
            </li>
          </ol>
        </div>
        )}
      </div>
    </section>
  );
}
