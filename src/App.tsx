import { lazy, Suspense, useEffect, useState } from "react";
import { gsap, ScrollTrigger, useGSAP } from "./motion/gsap";
import { sceneState } from "./motion/sceneState";
import { SECTIONS, setActiveSection } from "./motion/activeSection";
import { SmoothScroll } from "./components/SmoothScroll";
import { Nav } from "./components/Nav";
import { SectionRail } from "./components/SectionRail";
import { CursorFollower } from "./components/CursorFollower";
import { Hero } from "./sections/Hero";
import { About } from "./sections/About";
import { Experience } from "./sections/Experience";
import { Projects } from "./sections/Projects";
import { Expertise } from "./sections/Expertise";
// Playground (06) is hidden for now. Uncomment this and <Playground /> below to bring it back.
// import { Playground } from "./sections/Playground";
import { Contact } from "./sections/Contact";
import { useMediaQuery, useReducedMotion } from "./hooks/useMedia";
import { GlassIntro } from "./intro/GlassIntro";

const SilkCanvas = lazy(() => import("./scene/SilkCanvas"));
const Curtains = lazy(() => import("./scene/Curtains"));

/** How the ribbons and ambient light sit behind each section. */
const MOOD: Record<string, { intensity: number; lift: number; tint: string }> = {
  home: { intensity: 1, lift: 0, tint: "rgb(23 58 42 / 0)" },
  about: { intensity: 0.2, lift: -0.45, tint: "rgb(23 58 42 / .35)" },
  experience: { intensity: 0.18, lift: 0.55, tint: "rgb(60 45 20 / .25)" },
  projects: { intensity: 0.14, lift: -0.6, tint: "rgb(23 58 42 / .4)" },
  expertise: { intensity: 0.16, lift: 0.55, tint: "rgb(18 41 31 / .45)" },
  playground: { intensity: 0.16, lift: -0.55, tint: "rgb(60 45 20 / .22)" },
  contact: { intensity: 0.85, lift: -0.1, tint: "rgb(80 58 22 / .35)" },
};

export default function App() {
  const reduced = useReducedMotion();
  const wide = useMediaQuery("(min-width: 768px)");
  const [showSilk, setShowSilk] = useState(false);

  // Load WebGL after first paint so it never delays content.
  useEffect(() => {
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const id = ric(() => setShowSilk(true));
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
  }, []);

  // Fonts change line breaks: re-measure every trigger once they are in.
  useEffect(() => {
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    // Any change in page height (expanding a role, switching a card view, late images)
    // moves every trigger below it, so re-measure once the layout settles.
    let last = document.body.scrollHeight;
    let t = 0;
    const ro = new ResizeObserver(() => {
      const h = document.body.scrollHeight;
      if (Math.abs(h - last) < 2) return;
      last = h;
      clearTimeout(t);
      t = window.setTimeout(() => ScrollTrigger.refresh(), 200);
    });
    ro.observe(document.body);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);

  useGSAP(() => {
    // Active section → nav, rail, ribbons, ambient light.
    const ambient = document.querySelector<HTMLElement>("[data-ambient]");
    SECTIONS.forEach(({ id }) => {
      ScrollTrigger.create({
        trigger: `#${id}`,
        start: "top 55%",
        end: "bottom 55%",
        onToggle: (self) => {
          if (!self.isActive) return;
          setActiveSection(id);
          const m = MOOD[id];
          gsap.to(sceneState, { intensity: m.intensity, lift: m.lift, duration: 1.2, ease: "power2.out", overwrite: "auto" });
          if (ambient) gsap.to(ambient, { backgroundColor: m.tint, duration: 1.4, ease: "sine.inOut", overwrite: "auto" });
        },
      });
    });
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => { sceneState.scroll = s.progress; } });

    const mm = gsap.matchMedia();
    mm.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const move = (e: PointerEvent) => {
        sceneState.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
        sceneState.pointerY = -((e.clientY / window.innerHeight) * 2 - 1);
      };
      window.addEventListener("pointermove", move, { passive: true });
      return () => window.removeEventListener("pointermove", move);
    });
  });

  return (
    <SmoothScroll>
      <a href="#main" className="skip-link">Skip to content</a>
      {/* Progressive lighting: a fixed wash whose tone shifts per section */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 80% 60% at 70% 30%, #10251b 0%, #080e0b 70%)" }} />
        <div data-ambient className="absolute inset-0 mix-blend-screen" />
        <div className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: "radial-gradient(ellipse 60% 60% at 20% 100%, rgb(223 169 78 / .06), transparent 70%)" }} />
      </div>
      {showSilk ? (
        <Suspense fallback={null}>
          <SilkCanvas still={reduced} />
        </Suspense>
      ) : null}
      {/* Curtain transitions: tablets and up, and only with motion allowed */}
      {showSilk && !reduced && wide ? (
        <Suspense fallback={null}>
          <Curtains />
        </Suspense>
      ) : null}
      <Nav />
      <SectionRail />
      <main id="main">
        <Hero />
        <About />
        <Experience />
        <Projects />
        <Expertise />
        {/* <Playground /> */}
        <Contact />
      </main>
      <CursorFollower />
      <GlassIntro />
      <div className="grain" aria-hidden="true" />
    </SmoothScroll>
  );
}
