import { useRef } from "react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { riseIn, splitReveal } from "../motion/reveals";
import { expertise, profile } from "../data/profile";
import { SectionHeading } from "../components/SectionHeading";

const STATEMENT =
  "Four years of Node.js — from REST APIs and real-time systems to production AI agents on a visual workflow platform, and PostgreSQL tuned for high-volume financial data.";

const FACTS = [
  { k: "Experience", v: `${profile.yearsOfExperience} years in backend engineering` },
  { k: "Based in", v: profile.location },
  { k: "Education", v: `${profile.education.degree}, GTU · ${profile.education.year}` },
  { k: "Grade", v: profile.education.grade },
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
        gsap.fromTo("[data-expertise] > li", { clipPath: "inset(0% 0% 100% 0%)", y: 30 }, {
          clipPath: "inset(0% 0% 0% 0%)",
          y: 0,
          duration: 1,
          ease: "power3.out",
          stagger: 0.12,
          scrollTrigger: { trigger: "[data-expertise]", start: "top 82%", once: true },
        });
      });
    },
    { scope: root },
  );

  return (
    <section id="about" ref={root} tabIndex={-1} aria-labelledby="about-title" className="relative z-[2] py-[clamp(6rem,14vw,12rem)] outline-none">
      <div className="shell">
        <SectionHeading index="02" label="About me" id="about-title">
          Backend engineer for the systems behind AI.
        </SectionHeading>

        <p data-statement className="mt-14 max-w-[58rem] font-display text-[clamp(1.7rem,3vw,2.75rem)] font-light leading-[1.25] text-ivory">
          {STATEMENT.split(" ").map((w, i) => (
            <span key={i} data-word className="inline">{w}{" "}</span>
          ))}
        </p>

        <div data-rule className="mt-16 h-px origin-left bg-gradient-to-r from-gold via-gold/40 to-transparent" aria-hidden="true" />

        <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-20">
          <div>
            <p data-rise className="lede">{profile.summary}</p>
            <dl data-rise className="mt-10 grid grid-cols-1 gap-x-10 gap-y-6 sm:grid-cols-2">
              {FACTS.map((f) => (
                <div key={f.k} className="border-t border-ivory/10 pt-4">
                  <dt className="text-[0.8rem] text-sage-2">{f.k}</dt>
                  <dd className="mt-1 text-ivory/90">{f.v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <h3 data-rise className="text-[0.95rem] font-medium text-ivory/80">Areas of expertise</h3>
            <ul data-expertise className="mt-6 space-y-8">
              {expertise.map((e) => (
                <li key={e.title} className="grid grid-cols-[auto_1fr] gap-5">
                  <span className="mt-2.5 h-2 w-2 rotate-45 bg-gold" aria-hidden="true" />
                  <div>
                    <h4 className="font-display text-[1.75rem] leading-tight text-ivory">{e.title}</h4>
                    <p className="mt-2 text-[0.98rem] leading-relaxed text-ivory/72">{e.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
