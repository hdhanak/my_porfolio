import { useRef } from "react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { riseIn, splitReveal } from "../motion/reveals";
import { profile } from "../data/profile";
import { SectionHeading } from "../components/SectionHeading";

/** The hero already says who and what; this section adds how, and the facts HR scans for. */
const STATEMENT =
  "I take ownership of backend systems from architecture to deployment, with a focus on reliability, performance and solving complex business problems.";

const FACTS = [
  { k: "Based in", v: profile.location },
  { k: "Education", v: `B.E. Computer Science, GTU · ${profile.education.year}` },
  { k: "Academic achievement", v: "CGPA 9/10" },
  { k: "Engineering approach", v: "Architecture, reliability & performance" },
];

export function About() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ_MOTION, () => {
        splitReveal(root.current!);
        riseIn(root.current!);
        // Words light up as they pass through the reading line.
        gsap.fromTo(
          "[data-word]",
          { opacity: 0.16 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.05,
            scrollTrigger: { trigger: "[data-statement]", start: "top 78%", end: "bottom 45%", scrub: 0.6 },
          },
        );
        // Gold rule draws across as the section settles.
        gsap.fromTo("[data-rule]", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: "[data-rule]", start: "top 90%", end: "top 55%", scrub: true } });
      });
    },
    { scope: root },
  );

  return (
    <section id="about" ref={root} tabIndex={-1} aria-labelledby="about-title" className="relative z-[2] py-[clamp(6rem,14vw,12rem)] outline-none max-md:pb-16 max-md:pt-20">
      <div className="shell">
        <SectionHeading index="02" label="About me" id="about-title">
          Beyond the Code.
        </SectionHeading>

        <p data-statement className="mt-14 max-w-[58rem] font-display text-[clamp(1.7rem,3vw,2.75rem)] font-light leading-[1.25] text-ivory max-md:mt-6 max-md:text-[clamp(1.3rem,5.6vw,1.6rem)] max-md:leading-[1.3]">
          {STATEMENT.split(" ").map((w, i) => (
            <span key={i} data-word className="inline">{w}{" "}</span>
          ))}
        </p>

        <div data-rule className="mt-16 h-px origin-left bg-gradient-to-r from-gold via-gold/40 to-transparent max-md:mt-9" aria-hidden="true" />

        <dl data-rise className="mt-14 grid grid-cols-1 gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-4 max-md:mt-7 max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-5 max-[339px]:grid-cols-1">
          {FACTS.map((f) => (
            <div key={f.k} className="border-t border-ivory/10 pt-4 max-md:pt-3">
              <dt className="text-[0.8rem] text-sage-2 max-md:text-[0.72rem] max-md:uppercase max-md:tracking-[0.12em]">{f.k}</dt>
              <dd className="mt-1 text-ivory/90 max-md:text-[0.92rem] max-md:leading-snug">{f.v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
