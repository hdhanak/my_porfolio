import { useRef, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, Download, Play } from "lucide-react";
import { gsap, ScrollTrigger, useGSAP } from "../motion/gsap";
import { ease, MQ_FINE } from "../motion/tokens";
import { sceneState } from "../motion/sceneState";
import { scrollToTarget } from "../motion/lenis";
import { profile, focusAreas } from "../data/profile";
import { Magnetic } from "../components/Magnetic";
import { WorkflowPanel } from "../workflow/WorkflowPanel";
import { useMediaQuery } from "../hooks/useMedia";

/** Stage coordinates come from the 1672 × 941 reference frame. */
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

const INTRO_KEY = "hd-intro-seen";

export function Hero() {
  const root = useRef<HTMLElement>(null);
  const desktop = useMediaQuery("(min-width: 1280px)");
  const intro = useRef<gsap.core.Timeline | null>(null);

  const { contextSafe } = useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const navEls = gsap.utils.toArray<HTMLElement>("[data-intro-nav]");
      const mono = q("[data-intro='mono']")[0] as HTMLElement;
      const skip = q("[data-intro='skip']")[0] as HTMLElement;
      const mm = gsap.matchMedia();

      mm.add(
        { motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)", desktop: "(min-width: 1280px)" },
        (ctx) => {
          const { reduce } = ctx.conditions as { reduce: boolean; desktop: boolean };
          if (reduce) {
            sceneState.reveal = 1;
            gsap.set([mono, skip], { autoAlpha: 0 });
            return;
          }

          /* ---------------- Intro: a short title sequence over the real hero ---------------- */
          // Deep links (e.g. /#contact) and repeat visits in the session skip the title sequence.
          const seen = sessionStorage.getItem(INTRO_KEY) === "1" || window.location.hash.length > 1;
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
            .fromTo(mono, { autoAlpha: 1 }, { autoAlpha: 1, duration: 0.01 }, 0)
            .fromTo(q("[data-intro='mono-char']"), { yPercent: 115, y: 0 }, { yPercent: 0, y: 0, duration: 0.9, stagger: 0.08, ease: ease.expo }, 0.25)
            .fromTo(q("[data-intro='mono-dot']"), { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.6, ease: "back.out(3)" }, 0.75)
            .fromTo(haloPaths, { strokeDashoffset: 1000 }, { strokeDashoffset: 0, duration: 1.5, ease: "power2.inOut", stagger: 0.06 }, 0.8)
            .fromTo(q("[data-intro='halo']"), { rotate: -70, scale: 0.94, transformOrigin: "50% 50%" }, { rotate: 0, scale: 1, duration: 1.8, ease: ease.expo }, 0.8)
            .fromTo(
              q("[data-intro='character']"),
              { clipPath: "inset(100% 0% 0% 0%)", scale: 1.08, filter: "brightness(0.25)" },
              { clipPath: "inset(0% 0% 0% 0%)", scale: 1, filter: "brightness(1)", duration: 1.6, ease: "power3.inOut", clearProps: "filter,clipPath" },
              1.05,
            )
            .to(sceneState, { reveal: 1, duration: 2.0, ease: "power2.inOut" }, 1.4)
            // Monogram flies into the navigation logo.
            .add(() => {
              const logo = document.querySelector<HTMLElement>(".nav-logo");
              if (!logo) return;
              const a = mono.getBoundingClientRect();
              const b = logo.getBoundingClientRect();
              gsap.to(mono, {
                x: b.left + b.width / 2 - (a.left + a.width / 2),
                y: b.top + b.height / 2 - (a.top + a.height / 2),
                scale: b.height / a.height,
                duration: 0.9,
                ease: ease.inOut,
                onComplete: () => { gsap.set(logo, { autoAlpha: 1 }); gsap.to(mono, { autoAlpha: 0, duration: 0.2 }); },
              });
            }, 1.75)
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
            .fromTo(navEls.filter((el) => !el.classList.contains("nav-logo")), { autoAlpha: 0, y: -14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.05 }, 2.7);

          // Nav logo is hidden until the monogram lands on it.
          const logo = document.querySelector<HTMLElement>(".nav-logo");
          if (logo) tl.set(logo, { autoAlpha: 0 }, 0);

          /** Final state, whether the sequence played out or was skipped. */
          function settle() {
            sessionStorage.setItem(INTRO_KEY, "1");
            sceneState.reveal = 1;
            const navLogo = document.querySelector<HTMLElement>(".nav-logo");
            if (navLogo) gsap.set(navLogo, { autoAlpha: 1 });
            gsap.to([mono, skip], { autoAlpha: 0, duration: 0.25, overwrite: true });
            detach();
          }
          const finish = () => { if (tl.progress() < 1) { tl.progress(1); settle(); } };
          const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === " " || e.key === "Enter" || e.key === "ArrowDown" || e.key === "PageDown") finish(); };
          const listeners: [string, EventListener][] = [["wheel", finish], ["touchmove", finish], ["keydown", onKey as EventListener]];
          const attach = () => listeners.forEach(([n, f]) => window.addEventListener(n, f, { passive: true }));
          function detach() { listeners.forEach(([n, f]) => window.removeEventListener(n, f)); }
          skip.addEventListener("click", finish);

          intro.current = tl;
          if (seen) {
            // Returning visitor in the same session: a brief settle instead of the full sequence.
            tl.progress(1);
            settle();
            gsap.fromTo(q("[data-intro='light'], [data-intro='character'], [data-intro='panel']"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, stagger: 0.1, ease: "sine.out" });
          } else {
            gsap.set(skip, { autoAlpha: 1 });
            attach();
            tl.play(0);
          }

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

          return () => { detach(); skip.removeEventListener("click", finish); };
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
    const logo = document.querySelector<HTMLElement>(".nav-logo");
    const mono = root.current?.querySelector<HTMLElement>("[data-intro='mono']");
    const skip = root.current?.querySelector<HTMLElement>("[data-intro='skip']");
    if (mono) gsap.set(mono, { x: 0, y: 0, scale: 1 });
    if (logo) gsap.set(logo, { autoAlpha: 0 });
    if (skip) gsap.set(skip, { autoAlpha: 1 });
    intro.current?.restart();
  });

  const panel = (
    <div data-tilt className="relative" style={{ transformStyle: "preserve-3d" }}>
      <div className="glass relative overflow-hidden rounded-[28px]">
        <span className="glass-glare" aria-hidden="true" />
        <span data-idle="sheen" aria-hidden="true" className="pointer-events-none absolute -inset-y-10 left-0 w-1/3 rotate-[18deg] bg-gradient-to-r from-transparent via-[rgb(255_236_200/0.10)] to-transparent" />
        <WorkflowPanel />
      </div>
    </div>
  );

  return (
    <section id="home" ref={root} tabIndex={-1} aria-label="Introduction" className="relative min-h-[100svh] overflow-clip outline-none">
      {/* ---------- Layers behind the ribbons (z-0) ---------- */}
      <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div data-intro="env" className="absolute inset-0"
          style={{ background: "radial-gradient(ellipse 60% 70% at 66% 46%, #173a2a 0%, #0f2219 38%, #080e0b 78%), #080e0b" }} />
        <div data-idle="mist" className="absolute -left-[10%] top-[10%] h-[70%] w-[60%] rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(circle, rgb(105 143 123 / .28), transparent 65%)" }} />
        <div data-idle="mist" className="absolute right-[-10%] top-[-15%] h-[70%] w-[55%] rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(circle, rgb(40 90 65 / .45), transparent 65%)" }} />
        <div className={desktop ? "absolute inset-0" : "absolute inset-x-0 top-0 h-[66svh] [mask-image:linear-gradient(180deg,#000_70%,transparent)]"}>
          <div data-idle="camera" className="absolute inset-0">
            <div className="stage">
              <Layer style={{ ...pct(1093, 458), width: "62%", aspectRatio: "1" }} className="-translate-x-1/2 -translate-y-1/2" depth={0.15} scroll="far">
                <div data-intro="light" className="h-full w-full">
                  <div data-idle="flicker" className="h-full w-full rounded-full"
                    style={{ background: "radial-gradient(circle, rgb(255 214 140 / .42) 0%, rgb(223 169 78 / .22) 22%, rgb(160 110 40 / .08) 45%, transparent 66%)" }} />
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
      <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden">
        <div className={desktop ? "absolute inset-0" : "absolute inset-x-0 top-0 h-[66svh] [mask-image:linear-gradient(180deg,#000_70%,transparent)]"}>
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
            : { background: "linear-gradient(180deg, transparent 0%, transparent 34svh, rgb(8 14 11 / .82) 56svh, #080e0b 70svh)" }} />
      </div>

      {/* ---------- Copy (z-4) ---------- */}
      <div className="pointer-events-none relative z-[4] px-[var(--gutter)]">
        <div
          data-hero-copy
          className={desktop ? "pointer-events-auto flex min-h-[100svh] max-w-[46rem] flex-col justify-center pb-16 pt-28" : "pointer-events-auto mx-auto max-w-[40rem] pb-20 pt-[50svh]"}
        >
          <p data-intro="kicker" className="kicker">{profile.name} — {profile.designation}</p>
          <h1 className="display-xl mt-6 text-ivory" aria-label="Building AI agents that work.">
            <span className="mask-line"><span data-intro="line" className="block">Building</span></span>
            <span className="mask-line"><span data-intro="line" className="block">AI Agents</span></span>
            <span className="mask-line"><span data-intro="line" className="block italic gold-text pr-2">That Work.</span></span>
          </h1>
          <ul data-intro="meta" className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1 text-[1.05rem] text-ivory/90" aria-label="Focus areas">
            {focusAreas.map((f, i) => (
              <li key={f} className="flex items-center gap-4">
                {i > 0 ? <span className="h-1 w-1 rounded-full bg-gold" aria-hidden="true" /> : null}
                {f}
              </li>
            ))}
          </ul>
          <p data-intro="meta" className="lede mt-5 max-w-[34rem]">{profile.heroIntro}</p>
          <div data-intro="meta" className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Magnetic>
              <a href="#projects" onClick={(e) => { e.preventDefault(); scrollToTarget("#projects"); }} className="btn btn-gold min-h-[56px] px-8 text-[1.02rem]">
                <span data-magnetic-inner className="inline-flex items-center gap-2.5">Explore my work <ArrowUpRight size={18} aria-hidden="true" /></span>
              </a>
            </Magnetic>
            <a href={profile.resumeUrl} download={profile.resumeFileName} className="link-underline inline-flex min-h-[44px] items-center gap-2 text-[0.98rem] text-ivory/90">
              <Download size={17} aria-hidden="true" className="text-gold" /> Download résumé <span className="text-ivory/50">(PDF)</span>
            </a>
            <button type="button" onClick={replay} className="group inline-flex min-h-[44px] items-center gap-3 text-[0.98rem] text-ivory/85 motion-reduce:hidden">
              <span className="grid h-11 w-11 place-items-center rounded-full border border-ivory/40 transition-colors group-hover:border-gold">
                <Play size={15} className="translate-x-px" aria-hidden="true" />
              </span>
              Replay intro
            </button>
          </div>

          {!desktop ? (
            <div className="mt-14" data-intro="panel">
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

      {/* ---------- Intro-only elements ---------- */}
      <div data-intro="mono" aria-hidden="true" className="pointer-events-none invisible fixed left-1/2 top-1/2 z-[55] -translate-x-1/2 -translate-y-1/2 font-display text-[clamp(5rem,14vw,11rem)] leading-none text-ivory">
        <span className="inline-flex overflow-clip pb-[0.1em]">
          <span data-intro="mono-char" className="inline-block">H</span>
          <span data-intro="mono-char" className="inline-block">D</span>
        </span>
        <span data-intro="mono-dot" className="inline-block text-gold">.</span>
      </div>
      <button data-intro="skip" type="button" className="invisible fixed bottom-6 right-6 z-[56] min-h-[44px] rounded-full border border-ivory/30 bg-obsidian/60 px-5 text-sm text-ivory/85 backdrop-blur hover:border-gold">
        Skip intro
      </button>
    </section>
  );
}
