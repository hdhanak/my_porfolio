import { useRef } from "react";
import { ArrowUpRight, Download, Mail } from "lucide-react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { splitReveal } from "../motion/reveals";
import { profile } from "../data/profile";
import { Magnetic } from "../components/Magnetic";
import { GitHubIcon, LinkedInIcon } from "../components/BrandIcons";

export function Contact() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ_MOTION, () => {
        splitReveal(root.current!, { start: "top 80%" });
        // Iris: the warm light opens from the centre as the closing scene arrives.
        gsap.fromTo("[data-iris]", { clipPath: "circle(0% at 50% 45%)" }, {
          clipPath: "circle(75% at 50% 45%)", ease: "none",
          scrollTrigger: { trigger: root.current, start: "top 85%", end: "top 15%", scrub: 1 },
        });
        gsap.fromTo("[data-closing-halo]", { strokeDashoffset: 1000, rotate: -90, transformOrigin: "50% 50%" }, {
          strokeDashoffset: 0, rotate: 0, ease: "none",
          scrollTrigger: { trigger: root.current, start: "top 70%", end: "top 10%", scrub: 1 },
        });
        gsap.fromTo("[data-contact-item]", { y: 30, autoAlpha: 0 }, {
          y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.08, ease: "power3.out",
          scrollTrigger: { trigger: "[data-contact-links]", start: "top 90%", once: true },
        });
      });
    },
    { scope: root },
  );

  const links = [
    { href: profile.linkedin, label: "LinkedIn", icon: <LinkedInIcon size={18} />, ext: true },
    ...(profile.github ? [{ href: profile.github, label: "GitHub", icon: <GitHubIcon size={18} />, ext: true }] : []),
  ];

  return (
    <section id="contact" ref={root} tabIndex={-1} aria-labelledby="contact-title" className="relative z-[2] overflow-clip pb-16 pt-[clamp(7rem,14vw,12rem)] outline-none">
      <div data-iris aria-hidden="true" className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 55% 50% at 50% 45%, rgb(223 169 78 / .16), rgb(18 41 31 / .55) 45%, transparent 75%)" }} />
      <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute left-1/2 top-[44%] w-[min(92vw,46rem)] -translate-x-1/2 -translate-y-1/2 overflow-visible">
        <circle cx="100" cy="100" r="98" fill="none" stroke="#dfa94e" strokeOpacity=".14" strokeWidth="4" />
        <circle data-closing-halo cx="100" cy="100" r="98" fill="none" stroke="#e9bf74" strokeOpacity=".75" strokeWidth=".7" pathLength={1000} strokeDasharray="1000" />
        <circle cx="100" cy="100" r="98" fill="none" stroke="#fff0cc" strokeWidth="1.2" strokeLinecap="round" pathLength={1000} strokeDasharray="60 940" style={{ animation: "halo-travel 11s linear infinite" }} />
      </svg>

      <div className="shell relative text-center">
        <p className="flex items-center justify-center gap-4 text-[0.85rem] text-gold-soft">
          <span className="font-semibold">07</span><span className="h-px w-10 bg-gold/60" aria-hidden="true" /><span className="text-ivory/75">Contact</span>
        </p>
        <h2 id="contact-title" data-split className="display-xl mx-auto mt-8 max-w-[15ch] text-ivory">
          Let’s build something that works.
        </h2>
        <p className="lede mx-auto mt-8 text-center">
          If you are hiring for backend, AI agent or workflow automation work, or want to talk through a system, I would be glad to hear from you.
        </p>

        <div data-contact-links className="mt-12 flex flex-col items-center gap-8">
          <div data-contact-item>
            <Magnetic strength={0.2}>
              <a href={`mailto:${profile.email}`} className="group inline-flex min-h-[56px] items-center gap-3 font-display text-[clamp(1.2rem,5.6vw,3rem)] leading-none text-ivory">
                <span data-magnetic-inner className="inline-flex items-center gap-3">
                  <Mail className="h-6 w-6 shrink-0 text-gold sm:h-[30px] sm:w-[30px]" size={30} strokeWidth={1.3} aria-hidden="true" />
                  <span className="link-underline break-all sm:break-normal">{profile.email}</span>
                </span>
              </a>
            </Magnetic>
          </div>
          <ul className="flex flex-wrap items-center justify-center gap-3">
            {links.map((l) => (
              <li key={l.label} data-contact-item>
                <Magnetic>
                  <a href={l.href} target="_blank" rel="noreferrer" className="btn btn-ghost">
                    <span data-magnetic-inner className="inline-flex items-center gap-2.5">{l.icon}{l.label}<ArrowUpRight size={15} aria-hidden="true" /></span>
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </Magnetic>
              </li>
            ))}
            <li data-contact-item>
              <Magnetic>
                <a href={profile.resumeUrl} download={profile.resumeFileName} className="btn btn-solid">
                  <span data-magnetic-inner className="inline-flex items-center gap-2.5"><Download size={17} aria-hidden="true" />Download résumé</span>
                  <span className="sr-only">(PDF)</span>
                </a>
              </Magnetic>
            </li>
          </ul>
          <p data-contact-item className="text-sm text-ivory/60">{profile.location}</p>
        </div>
      </div>

      <footer className="shell relative mt-28 flex flex-col items-center justify-between gap-4 border-t border-ivory/10 pt-8 text-sm text-ivory/60 sm:flex-row">
        <p>© {new Date().getFullYear()} {profile.name}</p>
        <p>Built with React, GSAP and Three.js.</p>
      </footer>
    </section>
  );
}
