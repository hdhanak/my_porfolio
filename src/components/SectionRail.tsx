import { useRef } from "react";
import { SECTIONS, useActiveSection } from "../motion/activeSection";
import { scrollToTarget } from "../motion/lenis";
import { gsap, ScrollTrigger, useGSAP } from "../motion/gsap";

/** Vertical section index with a gold progress line that fills with page scroll. */
export function SectionRail() {
  const active = useActiveSection();
  const fill = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLElement>(null);

  useGSAP(() => {
    const set = gsap.quickSetter(fill.current, "scaleY");
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => set(s.progress) });
  }, { scope: root });

  return (
    <nav ref={root} aria-label="Sections" className="section-rail fixed right-[clamp(1rem,2.2vw,2.5rem)] top-1/2 z-40 hidden -translate-y-1/2 xl:block" data-intro-nav>
      <div className="relative">
        <span className="absolute bottom-3 right-[0.875rem] top-3 w-px bg-ivory/15" aria-hidden="true" />
        <span ref={fill} className="absolute bottom-3 right-[0.875rem] top-3 w-px origin-top scale-y-0 bg-gradient-to-b from-gold to-gold-soft" aria-hidden="true" />
        <ol className="relative space-y-3">
          {SECTIONS.map((s, i) => {
            const on = active === s.id;
            return (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  onClick={(e) => { e.preventDefault(); scrollToTarget(`#${s.id}`); }}
                  aria-current={on ? "true" : undefined}
                  className="group flex min-h-[36px] flex-row-reverse items-center gap-3"
                >
                  <span className={`relative grid h-7 w-7 place-items-center rounded-full text-[0.68rem] font-semibold transition-colors duration-300 ${on ? "bg-obsidian text-gold" : "bg-obsidian text-ivory/55 group-hover:text-ivory"}`}>
                    <span className={`absolute inset-0 rounded-full border transition-[border-color,transform] duration-500 ${on ? "scale-100 border-gold" : "scale-75 border-transparent"}`} />
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={`text-[0.85rem] transition-[color,opacity,transform] duration-300 ${on ? "translate-x-0 text-ivory opacity-100" : "translate-x-1 text-ivory/60 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
                    {s.label}
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
