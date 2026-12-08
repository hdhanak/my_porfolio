import { lazy, Suspense, useRef, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, Download, Play } from "lucide-react";
import { gsap, ScrollTrigger, useGSAP } from "../motion/gsap";
import { ease, MQ_FINE } from "../motion/tokens";
import { sceneState } from "../motion/sceneState";
import { scrollToTarget } from "../motion/lenis";
import { profile, focusAreas, heroHighlights } from "../data/profile";
import { Magnetic } from "../components/Magnetic";
import { HeroExpertise } from "./HeroExpertise";
import { useMediaQuery } from "../hooks/useMedia";
import { introGate, SHATTER_PACE } from "../motion/introGate";

/** Stage coordinates come from the 1672 × 941 reference frame. */
const HeroSilk = lazy(() => import("../scene/HeroSilk"));

const pct = (x: number, y: number, w?: number): CSSProperties => ({
  left: `${(x / 1672) * 100}%`,
  top: `${(y / 941) * 100}%`,
  ...(w ? { width: `${(w / 1672) * 100}%` } : {}),
});

/** One visual layer: scroll wrapper → pointer-parallax wrapper → animated content. */
function Layer({ style, depth, scroll, className = "", children }: { style: CSSProperties; depth: number; scroll: string; className?: string; children: ReactNode }) {
  return (
    <div className={`layer ${className}`} style={style} data-scroll-layer={scroll}>
      <div data-depth={depth} className="h-full w-full">{children}</div>
    </div>
  );
}

export function Hero() {
  const root = useRef<HTMLElement>(null);
  const desktop = useMediaQuery("(min-width: 1280px)");
  const intro = useRef<gsap.core.Timeline | null>(null);

  const { contextSafe } = useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const navEls = gsap.utils.toArray<HTMLElement>("[data-intro-nav]");
      const mm = gsap.matchMedia();

      mm.add(
        { motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)", desktop: "(min-width: 1280px)" },
        (ctx) => {
          const { reduce } = ctx.conditions as { reduce: boolean; desktop: boolean };
          if (reduce) {
            sceneState.reveal = 1;
            return;
          }

          /* ---------------- Entrance: plays as the welcome glass dissolves ---------------- */
          const haloPaths = q("[data-intro='halo-path']");
          const lines = q("[data-intro='line']");
          const tl = gsap.timeline({
            paused: true,
            defaults: { ease: ease.out },
            onComplete: () => settle(),
          });

          tl.set(sceneState, { reveal: 0 })
            .fromTo(q("[data-intro='env']"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, ease: "sine.out" }, 0)
            .fromTo(q("[data-intro='light']"), { autoAlpha: 0, scale: 0.55 }, { autoAlpha: 1, scale: 1, duration: 1.8, ease: ease.expo }, 0.15)
            .fromTo(haloPaths, { strokeDashoffset: 1000 }, { strokeDashoffset: 0, duration: 1.5, ease: "power2.inOut", stagger: 0.06 }, 0.8)
            .fromTo(q("[data-intro='halo']"), { rotate: -70, scale: 0.94, transformOrigin: "50% 50%" }, { rotate: 0, scale: 1, duration: 1.8, ease: ease.expo }, 0.8)
            .fromTo(
              q("[data-intro='character']"),
              { clipPath: "inset(100% 0% 0% 0%)", scale: 1.08, filter: "brightness(0.25)" },
              { clipPath: "inset(0% 0% 0% 0%)", scale: 1, filter: "brightness(1)", duration: 1.6, ease: "power3.inOut", clearProps: "filter,clipPath" },
              1.05,
            )
            .to(sceneState, { reveal: 1, duration: 2.0, ease: "power2.inOut" }, 1.4)
            .fromTo(q("[data-intro='kicker']"), { autoAlpha: 0, letterSpacing: "0.7em" }, { autoAlpha: 1, letterSpacing: "0.38em", duration: 1.2, ease: ease.expo, clearProps: "letterSpacing" }, 1.95)
            .fromTo(lines, { yPercent: 115, y: 0, rotate: 2 }, { yPercent: 0, y: 0, rotate: 0, duration: 1.1, stagger: 0.12, ease: ease.expo }, 2.0)
            .fromTo(
              q("[data-intro='panel']"),
              { autoAlpha: 0, rotationY: -38, rotationX: 14, z: -260, transformPerspective: 1200 },
              { autoAlpha: 1, rotationY: 0, rotationX: 0, z: 0, duration: 1.5, ease: ease.expo },
              2.25,
            )
            .fromTo(q("[data-intro='rocks']"), { autoAlpha: 0, yPercent: 18, y: 0 }, { autoAlpha: 1, yPercent: 0, y: 0, duration: 1.6, ease: ease.expo }, 1.9)
            .fromTo(q("[data-intro='meta']"), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08 }, 2.55)
            .fromTo(navEls, { autoAlpha: 0, y: -14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.05 }, 2.7);

          /** Final state, whether the sequence played out or was skipped. */
          function settle() {
            sceneState.reveal = 1;
            detach();
          }
          const finish = () => { if (tl.progress() < 1) { tl.progress(1); settle(); } };
          const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === " " || e.key === "Enter" || e.key === "ArrowDown" || e.key === "PageDown") finish(); };
          const listeners: [string, EventListener][] = [["wheel", finish], ["touchmove", finish], ["keydown", onKey as EventListener]];
          const attach = () => listeners.forEach(([n, f]) => window.addEventListener(n, f, { passive: true }));
          function detach() { listeners.forEach(([n, f]) => window.removeEventListener(n, f)); }
          intro.current = tl;
          // Hold the hero at its first frame until the welcome hands over.
          tl.progress(0).pause();
          const offReveal = introGate.onReveal((mode) => {
            if (mode === "instant") {
              // Repeat visit, deep link or no welcome: a brief settle instead of the full sequence.
              tl.progress(1);
              settle();
              gsap.fromTo(q("[data-intro='light'], [data-intro='character'], [data-intro='panel']"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, stagger: 0.1, ease: "sine.out" });
              return;
            }
            if (mode === "glass") {
              // The welcome is breaking: the page is complete from the first crack, so the
              // gaps show the real headline, portrait and panel. It only settles into focus,
              // in step with the camera pushing through the glass (welcomeScene, ~2.3s).
              tl.progress(1);
              settle();
              gsap.fromTo(root.current, { scale: 0.965, transformOrigin: "50% 45%" }, { scale: 1, duration: 2.4 / SHATTER_PACE, ease: "power2.inOut", clearProps: "transform,transformOrigin" });
              gsap.fromTo(q("[data-glass-dim]"), { autoAlpha: 0.5 }, { autoAlpha: 0, duration: 2.1 / SHATTER_PACE, ease: "sine.inOut", delay: 0.2 / SHATTER_PACE });
              return;
            }
            // No welcome to break (a first visit that skipped it): the hero's own entrance.
            attach();
            tl.timeScale(1).play(0.4);
          });

          /* ---------------- Idle life after the intro ---------------- */
          const idle = [
            gsap.to(q("[data-idle='breathe']"), { scale: 1.012, y: -5, duration: 5.5, ease: ease.soft, yoyo: true, repeat: -1, transformOrigin: "50% 80%" }),
            gsap.to(q("[data-idle='float']"), { y: -10, rotationZ: 0.6, duration: 4.8, ease: ease.soft, yoyo: true, repeat: -1 }),
            gsap.to(q("[data-idle='flicker']"), { opacity: 0.82, duration: 3.3, ease: ease.soft, yoyo: true, repeat: -1 }),
            gsap.to(q("[data-idle='camera']"), { scale: 1.025, xPercent: -0.6, duration: 16, ease: ease.soft, yoyo: true, repeat: -1 }),
            gsap.fromTo(q("[data-idle='sheen']"), { xPercent: -160 }, { xPercent: 260, duration: 2.4, ease: "power2.inOut", repeat: -1, repeatDelay: 5.5 }),
            gsap.to(q("[data-idle='mist']"), { xPercent: 6, yPercent: -4, duration: 14, ease: ease.soft, yoyo: true, repeat: -1, stagger: 3 }),
          ];
          ScrollTrigger.create({
            trigger: root.current,
            start: "top top",
            end: "bottom top",
            onToggle: (self) => idle.forEach((t) => (self.isActive ? t.resume() : t.pause())),
          });

          /* ---------------- Scroll: the camera pulls up and away ---------------- */
          const exit = gsap.timeline({
            scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: 1 },
            defaults: { ease: "none" },
          });
          exit
            .to(q("[data-scroll-layer='far']"), { yPercent: -6 }, 0)
            .to(q("[data-scroll-layer='halo']"), { yPercent: -14, scale: 1.12, autoAlpha: 0.4 }, 0)
            .to(q("[data-scroll-layer='character']"), { yPercent: -10 }, 0)
            .to(q("[data-scroll-layer='near']"), { yPercent: -45 }, 0)
            .to(q("[data-scroll-layer='panel']"), { yPercent: -30, rotationX: 12, autoAlpha: 0 }, 0)
            .to(q("[data-hero-copy]"), { y: -90, autoAlpha: 0 }, 0.15);

          return () => { detach(); offReveal(); };
        },
      );

      /* ---------------- Pointer: multi-layer parallax, panel tilt, light ---------------- */
      mm.add(MQ_FINE, () => {
        const layers = q("[data-depth]").map((el) => ({
          x: gsap.quickTo(el, "x", { duration: 1.1, ease: "power3.out" }),
          y: gsap.quickTo(el, "y", { duration: 1.1, ease: "power3.out" }),
          d: parseFloat((el as HTMLElement).dataset.depth ?? "0"),
        }));
        const light = q("[data-cursor-light]")[0] as HTMLElement | undefined;
        const onMove = (e: PointerEvent) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          layers.forEach(({ x, y, d }) => { x(nx * d * 44); y(ny * d * 30); });
          if (light) { light.style.setProperty("--lx", `${e.clientX}px`); light.style.setProperty("--ly", `${e.clientY}px`); }
        };
        window.addEventListener("pointermove", onMove, { passive: true });

        const panel = q("[data-tilt]")[0] as HTMLElement | undefined;
        if (!panel) return () => window.removeEventListener("pointermove", onMove);
        gsap.set(panel, { transformPerspective: 1100 });
        const rx = gsap.quickTo(panel, "rotationX", { duration: 0.6, ease: "power3" });
        const ry = gsap.quickTo(panel, "rotationY", { duration: 0.6, ease: "power3" });
        const tilt = (e: PointerEvent) => {
          const r = panel.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          ry((px - 0.5) * 9);
          rx(-(py - 0.5) * 9);
          panel.style.setProperty("--gx", `${px * 100}%`);
          panel.style.setProperty("--gy", `${py * 100}%`);
        };
        const untilt = () => { rx(0); ry(0); };
        panel.addEventListener("pointermove", tilt);
        panel.addEventListener("pointerleave", untilt);
        return () => {
          window.removeEventListener("pointermove", onMove);
          panel.removeEventListener("pointermove", tilt);
          panel.removeEventListener("pointerleave", untilt);
        };
      });

      /* ---------------- Touch: device tilt + finger drag drive the same depth field ---------------- */
      mm.add("(pointer: coarse) and (prefers-reduced-motion: no-preference)", () => {
        const layers = q("[data-depth]").map((el) => ({
          x: gsap.quickTo(el, "x", { duration: 1.4, ease: "power3.out" }),
          y: gsap.quickTo(el, "y", { duration: 1.4, ease: "power3.out" }),
          d: parseFloat((el as HTMLElement).dataset.depth ?? "0"),
        }));
        const clamp = gsap.utils.clamp(-0.5, 0.5);
        const drive = (nx: number, ny: number) => {
          layers.forEach(({ x, y, d }) => { x(nx * d * 36); y(ny * d * 26); });
          sceneState.pointerX = nx * 2;
          sceneState.pointerY = -ny * 2;
        };
        // Gyroscope (no permission prompt where the platform allows it; silently absent otherwise).
        let base: number | null = null;
        const onTilt = (e: DeviceOrientationEvent) => {
          if (e.gamma == null || e.beta == null) return;
          base ??= e.beta;
          drive(clamp(e.gamma / 50), clamp((e.beta - base) / 40));
        };
        window.addEventListener("deviceorientation", onTilt, { passive: true });
        // Finger drag across the hero.
        const hero = root.current!;
        const onTouch = (e: TouchEvent) => {
          const t = e.touches[0];
          if (t) drive(t.clientX / window.innerWidth - 0.5, t.clientY / window.innerHeight - 0.5);
        };
        const onEnd = () => drive(0, 0);
        hero.addEventListener("touchmove", onTouch, { passive: true });
        hero.addEventListener("touchend", onEnd, { passive: true });

        // Press the glass panel: it tips toward the finger and springs back.
        const panel = q("[data-tilt]")[0] as HTMLElement | undefined;
        const press = (e: PointerEvent) => {
          if (!panel) return;
          const r = panel.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          gsap.to(panel, { rotationY: (px - 0.5) * 8, rotationX: -(py - 0.5) * 8, scale: 0.985, transformPerspective: 900, duration: 0.25, ease: "power2.out", overwrite: "auto" });
          panel.style.setProperty("--gx", `${px * 100}%`);
          panel.style.setProperty("--gy", `${py * 100}%`);
        };
        const release = () => panel && gsap.to(panel, { rotationY: 0, rotationX: 0, scale: 1, duration: 0.9, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
        panel?.addEventListener("pointerdown", press);
        panel?.addEventListener("pointerup", release);
        panel?.addEventListener("pointercancel", release);
        return () => {
          window.removeEventListener("deviceorientation", onTilt);
          hero.removeEventListener("touchmove", onTouch);
          hero.removeEventListener("touchend", onEnd);
          panel?.removeEventListener("pointerdown", press);
          panel?.removeEventListener("pointerup", release);
          panel?.removeEventListener("pointercancel", release);
        };
      });
    },
    { scope: root, dependencies: [desktop], revertOnUpdate: true },
  );

  const replay = contextSafe(() => {
    scrollToTarget(0);
    intro.current?.progress(0).pause();
    introGate.replay();
  });

  const panel = (
    <div data-tilt className="relative" style={{ transformStyle: "preserve-3d" }}>
      <div className="glass relative overflow-hidden rounded-[28px]">
        <span className="glass-glare" aria-hidden="true" />
        <span data-idle="sheen" aria-hidden="true" className="pointer-events-none absolute -inset-y-10 left-0 w-1/3 rotate-[18deg] bg-gradient-to-r from-transparent via-[rgb(255_236_200/0.10)] to-transparent" />
        <HeroExpertise />
      </div>
    </div>
  );

  return (
    <section id="home" ref={root} tabIndex={-1} aria-label="Introduction" className="relative min-h-[100svh] overflow-clip outline-none">
      {/* ---------- Layers behind the ribbons (z-0) ---------- */}
      <div className="absolute inset-0 z-0 overflow-hidden max-md:[mask-image:linear-gradient(180deg,#000_calc(100%-7rem),transparent)]" aria-hidden="true">
        <div data-intro="env" className="absolute inset-0"
          style={{ background: "radial-gradient(ellipse 60% 70% at 66% 46%, #173a2a 0%, #0f2219 38%, #080e0b 78%), #080e0b" }} />
        {/* Interactive silk drapes over the painted gradient */}
        <div data-intro="env" className="absolute inset-0">
          <Suspense fallback={null}><HeroSilk /></Suspense>
        </div>
        <div data-idle="mist" className="absolute -left-[10%] top-[10%] h-[70%] w-[60%] rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(circle, rgb(105 143 123 / .28), transparent 65%)" }} />
        <div data-idle="mist" className="absolute right-[-10%] top-[-15%] h-[70%] w-[55%] rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(circle, rgb(40 90 65 / .45), transparent 65%)" }} />
        <div className={desktop ? "absolute inset-0" : "absolute inset-x-0 top-0 h-[66svh] [mask-image:linear-gradient(180deg,#000_70%,transparent)] max-md:h-[64svh] max-md:[mask-image:linear-gradient(180deg,#000_58%,rgb(0_0_0/.55)_80%,transparent)]"}>
          <div data-idle="camera" className="absolute inset-0">
            <div className="stage">
              <Layer style={{ ...pct(1093, 458), width: "62%", aspectRatio: "1" }} className="-translate-x-1/2 -translate-y-1/2" depth={0.15} scroll="far">
                <div data-intro="light" className="h-full w-full">
                  <div data-idle="flicker" className="h-full w-full rounded-full"
                    style={{ background: "radial-gradient(circle, rgb(255 214 140 / .42) 0%, rgb(223 169 78 / .22) 22%, rgb(160 110 40 / .08) 45%, transparent 66%)" }} />
                </div>
              </Layer>
              {/* Phones: the desktop key light sits off-frame, so a warm backlight rims her profile instead. */}
              <Layer style={{ ...pct(905, 330), width: "40%", aspectRatio: "1" }} className="hero-backlight -translate-x-1/2 -translate-y-1/2 md:hidden" depth={0.15} scroll="far">
                <div data-intro="light" className="h-full w-full">
                  <div data-idle="flicker" className="h-full w-full rounded-full"
                    style={{ background: "radial-gradient(circle, rgb(255 218 150 / .5) 0%, rgb(223 169 78 / .26) 26%, rgb(160 110 40 / .1) 48%, transparent 68%)" }} />
                </div>
              </Layer>
              <Layer style={{ ...pct(729, 94, 728), aspectRatio: "1" }} depth={0.3} scroll="halo">
                <svg data-intro="halo" viewBox="0 0 200 200" className="h-full w-full overflow-visible">
                  <defs>
                    <linearGradient id="halo-g" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#ffe3a6" />
                      <stop offset=".45" stopColor="#dfa94e" />
                      <stop offset="1" stopColor="#f6c879" />
                    </linearGradient>
                  </defs>
                  <circle data-intro="halo-path" cx="100" cy="100" r="99" fill="none" stroke="#dfa94e" strokeOpacity=".12" strokeWidth="5" pathLength={1000} strokeDasharray="1000" />
                  <circle data-intro="halo-path" cx="100" cy="100" r="99" fill="none" stroke="url(#halo-g)" strokeOpacity=".5" strokeWidth="1.6" pathLength={1000} strokeDasharray="1000" />
                  <circle data-intro="halo-path" cx="100" cy="100" r="99" fill="none" stroke="#fff1cf" strokeWidth=".55" pathLength={1000} strokeDasharray="1000" />
                  {/* Light travelling around the halo */}
                  <circle cx="100" cy="100" r="99" fill="none" stroke="#ffe7b5" strokeOpacity=".9" strokeWidth="1.4" strokeLinecap="round" pathLength={1000} strokeDasharray="70 930" style={{ animation: "halo-travel 9s linear infinite" }} />
                  <circle cx="100" cy="100" r="99" fill="none" stroke="#dfa94e" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" pathLength={1000} strokeDasharray="110 890" style={{ animation: "halo-travel 9s linear infinite" }} />
                  <circle cx="100" cy="100" r="99" fill="none" stroke="#fff3d6" strokeOpacity=".5" strokeWidth=".8" strokeLinecap="round" pathLength={1000} strokeDasharray="30 970" strokeDashoffset="500" style={{ animation: "halo-travel-rev 14s linear infinite" }} />
                </svg>
              </Layer>
              <Layer style={pct(600, 110, 490)} depth={0.45} scroll="character">
                <div data-idle="breathe" className="h-full w-full">
                  <img
                    data-intro="character"
                    src="/assets/character.webp"
                    alt=""
                    width={490}
                    height={750}
                    fetchPriority="high"
                    decoding="async"
                    className="block h-auto w-full select-none"
                    draggable={false}
                  />
                </div>
              </Layer>
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Layers in front of the ribbons (z-3) ---------- */}
      <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden max-md:[mask-image:linear-gradient(180deg,#000_calc(100%-7rem),transparent)]">
        <div className={desktop ? "absolute inset-0" : "absolute inset-x-0 top-0 h-[66svh] [mask-image:linear-gradient(180deg,#000_70%,transparent)] max-md:h-[64svh] max-md:[mask-image:linear-gradient(180deg,#000_58%,rgb(0_0_0/.55)_80%,transparent)]"}>
          <div className="stage">
            <Layer style={pct(900, 640, 772)} depth={0.9} scroll="near">
              <img data-intro="rocks" src="/assets/foreground-rocks.webp" alt="" width={772} height={301} decoding="async" className="block h-auto w-full select-none" draggable={false} />
            </Layer>
            {desktop ? (
              <div className="layer pointer-events-auto -translate-x-1/2 -translate-y-1/2" style={{ ...pct(1232, 478), width: "clamp(360px, 24%, 430px)" }} data-scroll-layer="panel">
                <div data-depth={0.6}>
                  <div data-intro="panel">
                    <div data-idle="float">{panel}</div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        {/* Cursor-responsive warm light */}
        <div data-cursor-light aria-hidden="true" className="absolute inset-0 mix-blend-soft-light"
          style={{ background: "radial-gradient(520px circle at var(--lx, 70%) var(--ly, 40%), rgb(255 210 140 / .16), transparent 60%)" }} />
        {/* Scrim keeps the copy readable above the image */}
        <div aria-hidden="true" className="absolute inset-0"
          style={desktop
            ? { background: "linear-gradient(90deg, rgb(8 14 11 / .62) 0%, rgb(8 14 11 / .32) 30%, transparent 50%)", maskImage: "linear-gradient(180deg, #000 0%, #000 62%, transparent 88%)", WebkitMaskImage: "linear-gradient(180deg, #000 0%, #000 62%, transparent 88%)" }
            : undefined}
          data-hero-scrim={desktop ? undefined : ""} />
      </div>

      {/* ---------- Copy (z-4) ---------- */}
      <div className="pointer-events-none relative z-[4] px-[var(--gutter)]">
        <div
          data-hero-copy
          className={desktop ? "pointer-events-auto flex min-h-[100svh] max-w-[46rem] flex-col justify-center pb-24 pt-28" : "pointer-events-auto mx-auto max-w-[40rem] pb-20 pt-[50svh] max-md:pb-12 max-md:pt-[clamp(17rem,47svh,26rem)]"}
        >
          <p data-intro="kicker" className="kicker hero-kicker">{profile.name}<span className="max-md:hidden"> — {profile.designation}</span></p>
          <h1 className="display-xl hero-title mt-6 text-ivory max-md:mt-3" aria-label="Backend Engineer. Building intelligent systems.">
            <span className="mask-line max-md:inline-block"><span data-intro="line" className="block">Backend</span></span>{" "}
            <span className="mask-line max-md:inline-block"><span data-intro="line" className="block">Engineer</span></span>
            <span className="mask-line mt-3 max-md:mt-1.5"><span data-intro="line" className="display-md hero-tagline block italic gold-text pr-2">Building Intelligent Systems.</span></span>
          </h1>
          <p data-intro="meta" className="lede hero-lede mt-6 max-w-[34rem] max-md:mt-4">
            <span className="max-md:hidden">{profile.heroIntro}</span>
            <span className="md:hidden">{profile.heroIntroShort}</span>
          </p>
          <dl data-intro="meta" className="mt-7 grid max-w-[37rem] grid-cols-[1fr_0.8fr_1.3fr] border-y sm:grid-cols-3 border-ivory/15 py-4 max-md:mt-5 max-md:grid-cols-3 max-md:py-3">
            {heroHighlights.map((h, i) => (
              <div key={h.label} className={`flex flex-col-reverse justify-end gap-1 ${i > 0 ? "border-l border-ivory/15 pl-3 sm:pl-6 max-md:pl-[clamp(0.6rem,3.5vw,1rem)]" : "pr-2"}`}>
                <dt className="text-[0.82rem] leading-snug text-ivory/80 sm:text-[0.95rem] max-md:text-[clamp(0.68rem,3.1vw,0.8rem)] max-md:leading-tight max-md:text-ivory/70">{h.label}</dt>
                <dd className="whitespace-nowrap font-display text-[1.45rem] leading-none text-gold-soft sm:text-[2.1rem] max-md:text-[clamp(1.45rem,7vw,1.9rem)]">
                  <span className="max-md:hidden">{h.value}</span>
                  <span className="md:hidden">{h.short}</span>
                </dd>
              </div>
            ))}
          </dl>
          <ul data-intro="meta" className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.98rem] text-ivory/90 max-md:mt-4 max-md:gap-1.5" aria-label="Technical skills">
            {focusAreas.map((f, i) => (
              <li key={f} className="flex items-center gap-3 max-md:hero-chip">
                {i > 0 ? <span className="h-1 w-1 rounded-full bg-gold max-md:hidden" aria-hidden="true" /> : null}
                {f}
              </li>
            ))}
          </ul>
          <div data-intro="meta" className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 max-md:mt-6 max-md:grid max-md:grid-cols-1 max-md:gap-2.5">
            <Magnetic className="max-md:block max-md:w-full">
              <a href="#projects" onClick={(e) => { e.preventDefault(); scrollToTarget("#projects"); }} className="btn btn-gold min-h-[56px] px-8 text-[1.02rem] max-md:w-full">
                <span data-magnetic-inner className="inline-flex items-center gap-2.5">Explore My Work <ArrowUpRight size={18} aria-hidden="true" /></span>
              </a>
            </Magnetic>
            <a href={profile.resumeUrl} download={profile.resumeFileName} className="btn btn-ghost min-h-[56px] px-7 text-[0.98rem] text-ivory/90 max-md:w-full">
              <Download size={17} aria-hidden="true" className="text-gold" /> Download Résumé <span className="text-ivory/50">(PDF)</span>
            </a>
            <button type="button" onClick={replay} className="group inline-flex min-h-[44px] items-center gap-3 text-[0.98rem] text-ivory/85 motion-reduce:hidden max-md:justify-self-center max-md:gap-2 max-md:text-[0.82rem] max-md:tracking-[0.06em] max-md:text-ivory/65">
              <span className="grid h-11 w-11 place-items-center rounded-full border border-ivory/40 transition-colors group-hover:border-gold max-md:h-8 max-md:w-8 max-md:border-ivory/25">
                <Play size={15} className="translate-x-px max-md:size-3" aria-hidden="true" />
              </span>
              Replay intro
            </button>
          </div>

          {!desktop ? (
            <div className="mt-14 max-md:mt-9" data-intro="panel">
              {panel}
            </div>
          ) : null}
        </div>

        {desktop ? (
          <div data-intro="meta" className="absolute bottom-10 left-[var(--gutter)] flex items-center gap-5 text-[0.75rem] tracking-[0.18em] text-ivory/70" aria-hidden="true">
            <span className="relative grid h-11 w-7 place-items-start justify-center rounded-full border border-ivory/50 pt-2">
              <span className="h-2 w-0.5 rounded bg-ivory" style={{ animation: "scroll-dot 1.8s ease-in-out infinite" }} />
            </span>
            SCROLL TO EXPLORE
            <span className="h-px w-16 bg-ivory/40" />
          </div>
        ) : null}
      </div>

      {/* Lifts as the welcome glass breaks away (glass hand-over only). */}
      <div data-glass-dim aria-hidden="true" className="pointer-events-none absolute inset-0 z-[60] bg-obsidian opacity-0" />
    </section>
  );
}
