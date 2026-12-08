import { useEffect, useRef, useState } from "react";
import { gsap } from "../motion/gsap";
import { lenisRef } from "../motion/lenis";
import { INTRO_KEY, introGate } from "../motion/introGate";
import { fontsReady, pickQuality, prefersReducedMotion, webglAvailable } from "../scene/gl";
import type { TitleLine, WelcomeScene } from "./welcomeScene";

function shouldPlay() {
  if (typeof window === "undefined") return false;
  return !prefersReducedMotion()
    && webglAvailable()
    && sessionStorage.getItem(INTRO_KEY) !== "1"
    && window.location.hash.length <= 1;
}

/** True when this visit would have played the welcome (used to pick the hero's entrance). */
function shouldPlayFresh() {
  return !prefersReducedMotion() && sessionStorage.getItem(INTRO_KEY) !== "1" && window.location.hash.length <= 1;
}

/** Shown for the first frames, before the cloth is drawn. */
const POSTER = "radial-gradient(120% 90% at 28% 8%, #1d4734 0%, #0c2118 46%, #040a07 100%)";

/** Reads the DOM title so the canvas can paint it at exactly the same place and size. */
function readTitle(root: HTMLElement): TitleLine[] {
  return Array.from(root.querySelectorAll<HTMLElement>("[data-line]")).map((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const pl = parseFloat(cs.paddingLeft) || 0;
    const ls = parseFloat(cs.letterSpacing) || 0;
    const raw = el.textContent ?? "";
    return {
      text: cs.textTransform === "uppercase" ? raw.toUpperCase() : raw,
      left: r.left + pl,
      top: r.top,
      width: r.width,
      height: r.height,
      font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
      letterSpacing: ls,
      fill: el.classList.contains("gold-text") ? "gold" : cs.color,
    };
  });
}

/**
 * Welcome: emerald silk, gold light and floating dust behind the title. Nothing happens
 * until the visitor clicks (or presses Enter): the frame then breaks from that exact
 * point into hundreds of crystal shards that become a ribbon of gold dust, which sweeps
 * across and lets the homepage through. Escape or "Skip intro" leaves straight away.
 * The overlay paints on the first frame so the page never flashes underneath, and it
 * swallows every pointer event until it has gone.
 */
export function GlassIntro() {
  const [active, setActive] = useState(shouldPlay);
  const [run, setRun] = useState(0);
  const [coarse] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const overlay = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const strikeBtn = useRef<HTMLButtonElement>(null);
  const skipRef = useRef<() => void>(() => {});
  const strikeRef = useRef<(x: number, y: number) => void>(() => {});
  const moveRef = useRef<(x: number, y: number, fine: boolean) => void>(() => {});

  // Nothing to play: hand over to the hero straight away.
  useEffect(() => {
    if (!active) introGate.reveal(shouldPlayFresh() ? "full" : "instant");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => introGate.onReplay(() => {
    if (prefersReducedMotion() || !webglAvailable()) { introGate.reveal("instant"); return; }
    setActive(true);
    setRun((r) => r + 1);
  }), []);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let finished = false;
    let struck = false;
    let scene: WelcomeScene | null = null;
    let tl: gsap.core.Timeline | null = null;
    let pending: [number, number] | null = null;
    let failSafe = 0;
    let handedOver = false;
    let canvasIn = false;
    let textSwapped = false;
    const handOver = () => { if (!handedOver) { handedOver = true; introGate.reveal("full"); } };
    const el = overlay.current!;
    const cv = canvas.current!;
    const titleEl = title.current!;
    const lines = titleEl.querySelectorAll("[data-line]");
    lenisRef.current?.stop();
    el.style.background = POSTER;
    gsap.set(el, { autoAlpha: 1 });
    gsap.set(cv, { opacity: 0 });
    gsap.set(titleEl, { opacity: 1 });
    gsap.set(hint.current, { autoAlpha: 0, y: 8 });
    gsap.set(cursor.current, { autoAlpha: 0, scale: 1 });
    strikeBtn.current?.focus({ preventScroll: true });

    // The title settles in line by line; the invitation follows once it has.
    const entrance = gsap.timeline()
      .fromTo(lines, { autoAlpha: 0, y: 22, filter: "blur(8px)" }, {
        autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 1.5, stagger: 0.2, ease: "expo.out", clearProps: "filter,transform",
      }, 0.3)
      .to(hint.current, { autoAlpha: 1, y: 0, duration: 1.1, ease: "power2.out" }, 1.5);

    // The painted title takes over once the DOM title has landed and the cloth is up,
    // in a single frame, so nothing visibly changes.
    const swapText = () => {
      if (textSwapped || !scene || !canvasIn || entrance.progress() < 1) return;
      textSwapped = true;
      scene.paintTitle(readTitle(titleEl));
      scene.showTitle();
      gsap.set(titleEl, { opacity: 0 });
    };
    entrance.eventCallback("onComplete", swapText);

    // Circular cursor: eases after the pointer; on touch it rests above the hint.
    const cur = cursor.current!;
    const cx = gsap.quickTo(cur, "x", { duration: 0.35, ease: "power3.out" });
    const cy = gsap.quickTo(cur, "y", { duration: 0.35, ease: "power3.out" });
    const r = hint.current?.getBoundingClientRect();
    gsap.set(cur, { x: window.innerWidth / 2, y: r ? r.top - 44 : window.innerHeight * 0.78 });
    gsap.to(cur, { autoAlpha: 1, duration: 0.8, delay: 1.6 });
    moveRef.current = (x, y, fine) => {
      if (!struck && fine) { cx(x); cy(y); }
      scene?.setPointer((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    };

    const finish = (skipped: boolean) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(failSafe);
      sessionStorage.setItem(INTRO_KEY, "1");
      lenisRef.current?.start();
      handOver();
      gsap.to(el, {
        autoAlpha: 0,
        duration: skipped ? 0.45 : 0.25,
        ease: "sine.out",
        onComplete: () => { tl?.kill(); scene?.dispose(); scene = null; setActive(false); },
      });
    };
    const skip = () => finish(true);
    skipRef.current = skip;

    const play = (x: number, y: number) => {
      if (!scene || tl || finished) return;
      // Whatever is still arriving lands now, so the frozen frame is the finished one.
      entrance.progress(1);
      gsap.killTweensOf(cv);
      gsap.set(cv, { opacity: 1 });
      canvasIn = true;
      swapText();
      tl = scene.shatter((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1, {
        onReveal: handOver,
        onDone: () => finish(false),
      });
      if (!tl) { skip(); return; }
      // The shards carry the frame now: the page behind shows through the gaps.
      el.style.background = "transparent";
    };

    // One strike only: the first touch, click or key wins.
    strikeRef.current = (x, y) => {
      if (struck || finished) return;
      struck = true;
      gsap.killTweensOf(hint.current);
      gsap.to(hint.current, { autoAlpha: 0, y: -6, duration: 0.3, ease: "power2.in" });
      gsap.set(cur, { x, y });
      gsap.timeline()
        .to(cur, { scale: 0.5, duration: 0.08, ease: "power2.in" })
        .to(cur, { scale: 2.6, autoAlpha: 0, duration: 0.5, ease: "power2.out" });
      if (scene) play(x, y);
      else {
        // The 3D chunk is still on its way: strike as soon as it lands, or let the visitor in.
        pending = [x, y];
        failSafe = window.setTimeout(skip, 2500);
      }
    };

    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") skip(); };
    const onResize = () => {
      if (!scene) return;
      scene.resize();
      if (textSwapped && !struck) scene.paintTitle(readTitle(titleEl));
    };
    // The page underneath must not scroll while the welcome is up.
    const block = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize, { passive: true });
    el.addEventListener("wheel", block, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });

    (async () => {
      try {
        const [{ createWelcomeScene }] = await Promise.all([import("./welcomeScene"), fontsReady()]);
        if (disposed || finished) return;
        scene = createWelcomeScene(cv, { quality: pickQuality() });
        if (pending) { window.clearTimeout(failSafe); play(pending[0], pending[1]); return; }
        gsap.to(cv, { opacity: 1, duration: 1.1, ease: "sine.inOut", onComplete: () => { canvasIn = true; swapText(); } });
      } catch {
        // No 3D: the title stays on the poster, and a touch simply lets the visitor in.
        if (struck) skip();
        else strikeRef.current = () => skip();
      }
    })();

    return () => {
      disposed = true;
      window.clearTimeout(failSafe);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      el.removeEventListener("wheel", block);
      el.removeEventListener("touchmove", block);
      entrance.kill();
      gsap.killTweensOf([cur, hint.current, cv, titleEl]);
      tl?.kill();
      scene?.dispose();
      lenisRef.current?.start();
    };
  }, [active, run]);

  if (!active) return null;

  return (
    <div
      ref={overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
      className="fixed inset-0 z-[70] touch-none select-none [@media(hover:hover)_and_(pointer:fine)]:cursor-none"
      style={{ background: POSTER }}
      onPointerMove={(e) => moveRef.current(e.clientX, e.clientY, e.pointerType === "mouse")}
    >
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full opacity-0" />

      {/* The real title: accessible, and the template the canvas paints from. */}
      <div
        ref={title}
        id="welcome-title"
        className="pointer-events-none absolute inset-x-0 top-[47%] flex -translate-y-1/2 flex-col items-center px-4 text-center"
        style={{ filter: "drop-shadow(0 2px 9px rgb(2 10 6 / 0.6))" }}
      >
        <span data-line className="font-display pl-[0.6em] text-[clamp(0.74rem,1.05vw,0.98rem)] font-medium uppercase leading-[1.2] tracking-[0.6em] text-ivory/75 opacity-0">
          Welcome to
        </span>
        <span data-line className="gold-text font-display mt-[clamp(0.6rem,2.2svh,1.5rem)] text-[clamp(3rem,min(12.5svh,12vw),9.5rem)] font-light leading-[1.2] opacity-0">
          Harshita Dhanak
        </span>
        <span data-line className="font-display -mt-[0.1em] text-[clamp(1.55rem,min(5svh,5.4vw),3.8rem)] italic leading-[1.2] text-ivory/90 opacity-0">
          Résumé
        </span>
      </div>

      {/* The whole frame is the control: pointer strikes where it lands, keys strike the centre. */}
      <button
        ref={strikeBtn}
        type="button"
        aria-label="Enter Harshita Dhanak's résumé"
        className="group absolute inset-0 h-full w-full cursor-[inherit] outline-none"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          strikeRef.current(e.clientX, e.clientY);
        }}
        onClick={(e) => {
          // Keyboard activation (Enter / Space) has no pointer position.
          if (e.detail === 0) strikeRef.current(window.innerWidth / 2, window.innerHeight / 2);
        }}
      >
        <div ref={hint} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[13svh] flex flex-col items-center gap-2 opacity-0">
          <span className="font-display text-[1.05rem] italic tracking-[0.06em] text-ivory/70">
            {coarse ? "Tap anywhere to enter" : "Click anywhere to enter"}
          </span>
          <span className="h-px w-16 bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
          <span className="text-[0.7rem] tracking-[0.18em] text-ivory/0 transition-colors duration-500 group-focus-visible:text-ivory/55">
            or press Enter
          </span>
        </div>
      </button>

      {/* Circular cursor indicator */}
      <div ref={cursor} aria-hidden="true" className="intro-cursor pointer-events-none absolute left-0 top-0 h-14 w-14 -translate-x-1/2 -translate-y-1/2 opacity-0">
        <span className="absolute inset-0 rounded-full border border-gold/45" />
        <svg viewBox="0 0 56 56" className="intro-cursor-arc absolute inset-0 h-full w-full">
          <circle cx="28" cy="28" r="27" fill="none" stroke="rgb(233 200 140 / 0.9)" strokeWidth="1" strokeDasharray="22 148" strokeLinecap="round" />
        </svg>
        <span className="intro-cursor-pulse absolute inset-0 rounded-full border border-gold-soft/40" />
        <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-soft" />
      </div>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => skipRef.current()}
        className="absolute bottom-6 right-6 z-10 min-h-[44px] cursor-pointer rounded-full border border-ivory/25 bg-obsidian/50 px-5 text-sm text-ivory/80 backdrop-blur transition-colors hover:border-gold hover:text-ivory focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-gold"
      >
        Skip intro
      </button>
    </div>
  );
}
