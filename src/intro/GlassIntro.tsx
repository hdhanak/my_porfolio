import { useEffect, useRef, useState } from "react";
import { gsap } from "../motion/gsap";
import { lenisRef } from "../motion/lenis";
import { INTRO_KEY, introGate } from "../motion/introGate";
import { fontsReady, pickQuality, prefersReducedMotion, webglAvailable } from "../scene/gl";
import type { PaintItem, WelcomeScene } from "./welcomeScene";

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

/** Reads every painted element of the welcome so the canvas can draw it at exactly the same place. */
function readPaint(root: HTMLElement): PaintItem[] {
  return Array.from(root.querySelectorAll<HTMLElement | SVGElement>("[data-paint]")).map((el): PaintItem => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const box = { left: r.left, top: r.top, width: r.width, height: r.height };
    switch (el.dataset.paint) {
      case "rule":
        return { kind: "rule", ...box, fade: (el.dataset.fade as "left" | "right" | "both") ?? "both" };
      case "diamond":
        return { kind: "diamond", ...box };
      case "frame":
        return {
          kind: "frame", ...box,
          radius: parseFloat(cs.borderTopLeftRadius) || 0,
          stroke: cs.borderTopColor,
          lineWidth: parseFloat(cs.borderTopWidth) || 1,
          fill: cs.backgroundColor,
        };
      case "arrow":
        return { kind: "arrow", ...box, stroke: cs.color, lineWidth: 1.5 };
      default: {
        const pl = parseFloat(cs.paddingLeft) || 0;
        const raw = el.textContent ?? "";
        return {
          kind: "text",
          text: cs.textTransform === "uppercase" ? raw.toUpperCase() : raw,
          left: r.left + pl,
          top: r.top,
          width: r.width,
          height: r.height,
          font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
          letterSpacing: parseFloat(cs.letterSpacing) || 0,
          fill: el.dataset.fill === "gold" ? "gold" : cs.color,
        };
      }
    }
  });
}

/**
 * Welcome: emerald silk folding around the frame, gold light running along it, floating
 * dust, and the title card in the clear centre. Nothing happens until the visitor clicks,
 * taps or presses Enter: the whole frame then breaks like a thin pane of glass from that
 * exact point, every shard carrying its piece of the welcome, and the pieces fly past
 * the lens while the homepage builds behind them. Escape or "Skip intro" leaves at once.
 * The overlay paints on the first frame so the page never flashes underneath, and it
 * swallows every pointer event until the last shard has gone.
 */
export function GlassIntro() {
  const [active, setActive] = useState(shouldPlay);
  const [run, setRun] = useState(0);
  const overlay = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const enter = useRef<HTMLSpanElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const strikeBtn = useRef<HTMLButtonElement>(null);
  const skipBtn = useRef<HTMLButtonElement>(null);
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
    let painted = false;
    const handOver = () => { if (!handedOver) { handedOver = true; introGate.reveal("glass"); } };
    const el = overlay.current!;
    const cv = canvas.current!;
    const cardEl = card.current!;
    const parts = cardEl.querySelectorAll("[data-enter]");
    lenisRef.current?.stop();
    el.style.background = POSTER;
    gsap.set(el, { autoAlpha: 1 });
    gsap.set(cv, { opacity: 0 });
    gsap.set(cardEl, { opacity: 1 });
    gsap.set(skipBtn.current, { autoAlpha: 1 });
    gsap.set(cursor.current, { autoAlpha: 0, scale: 1 });
    strikeBtn.current?.focus({ preventScroll: true });

    // The card settles in piece by piece; the button arrives last.
    const entrance = gsap.timeline()
      .fromTo(parts, { autoAlpha: 0, y: 18, filter: "blur(6px)" }, {
        autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 1.4, stagger: 0.13, ease: "expo.out", clearProps: "filter,transform",
      }, 0.3);

    const paintNow = () => {
      if (!scene) return;
      scene.paint(readPaint(cardEl));
      painted = true;
    };
    // Paint the card into the canvas once it has settled, so a click answers instantly.
    entrance.eventCallback("onComplete", () => { if (scene && !struck) paintNow(); });

    // Circular cursor: eases after the pointer.
    const cur = cursor.current!;
    const cx = gsap.quickTo(cur, "x", { duration: 0.35, ease: "power3.out" });
    const cy = gsap.quickTo(cur, "y", { duration: 0.35, ease: "power3.out" });
    gsap.set(cur, { x: window.innerWidth / 2, y: window.innerHeight * 0.75 });
    let cursorShown = false;
    moveRef.current = (x, y, fine) => {
      if (!struck && fine) {
        if (!cursorShown) { cursorShown = true; gsap.set(cur, { x, y }); gsap.to(cur, { autoAlpha: 1, duration: 0.5 }); }
        cx(x); cy(y);
      }
      scene?.setPointer((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    };

    const finish = (skipped: boolean) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(failSafe);
      sessionStorage.setItem(INTRO_KEY, "1");
      lenisRef.current?.start();
      // Skipped before the break: settle the hero. Once the glass has handed over, the hero is already complete.
      if (!handedOver) introGate.reveal(skipped ? "instant" : "glass");
      handedOver = true;
      // After a full break nothing is left on the canvas, so this only drops the empty layer.
      gsap.to(el, {
        autoAlpha: 0,
        duration: skipped ? 0.45 : 0.15,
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
      if (!painted) paintNow();
      tl = scene.shatter((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1, {
        onReveal: handOver,
        onDone: () => finish(false),
      });
      if (!tl) { skip(); return; }
      // The glass carries the whole frame now: the DOM card hides in the same frame,
      // and the page behind shows through wherever the pieces part.
      gsap.set(cardEl, { opacity: 0 });
      el.style.background = "transparent";
      gsap.to(skipBtn.current, { autoAlpha: 0, duration: 0.25 });
    };

    // One strike only: the first touch, click or key wins.
    strikeRef.current = (x, y) => {
      if (struck || finished) return;
      struck = true;
      gsap.set(cur, { x, y });
      gsap.timeline()
        .to(cur, { scale: 0.5, duration: 0.06, ease: "power2.in" })
        .to(cur, { scale: 2.4, autoAlpha: 0, duration: 0.4, ease: "power2.out" });
      if (scene) play(x, y);
      else {
        // The 3D chunk is still on its way: strike as soon as it lands, or let the visitor in.
        pending = [x, y];
        failSafe = window.setTimeout(skip, 2500);
      }
    };

    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") skip(); };
    const onResize = () => {
      if (!scene || struck) return;
      scene.resize();
      if (entrance.progress() === 1) paintNow();
      else painted = false;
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
        if (entrance.progress() === 1) paintNow();
        if (pending) { window.clearTimeout(failSafe); play(pending[0], pending[1]); return; }
        gsap.to(cv, { opacity: 1, duration: 1.1, ease: "sine.inOut" });
      } catch {
        // No 3D: the card stays on the poster, and a touch simply lets the visitor in.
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
      gsap.killTweensOf([cur, cv, cardEl, skipBtn.current]);
      tl?.kill();
      scene?.dispose();
      lenisRef.current?.start();
    };
  }, [active, run]);

  if (!active) return null;

  const strikeAtButton = () => {
    const r = enter.current?.getBoundingClientRect();
    if (r) strikeRef.current(r.left + r.width / 2, r.top + r.height / 2);
    else strikeRef.current(window.innerWidth / 2, window.innerHeight / 2);
  };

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

      {/* The whole frame is the control: a pointer strikes where it lands, keys strike the button. */}
      <button
        ref={strikeBtn}
        type="button"
        aria-label="Enter my world: open Harshita Dhanak's résumé"
        className="group absolute inset-0 h-full w-full cursor-[inherit] outline-none"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          strikeRef.current(e.clientX, e.clientY);
        }}
        onClick={(e) => {
          // Keyboard activation (Enter / Space) has no pointer position.
          if (e.detail === 0) strikeAtButton();
        }}
      >
        {/* The title card: accessible, and the template the canvas paints from. */}
        <div
          ref={card}
          id="welcome-title"
          className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center px-5 text-center"
          style={{ filter: "drop-shadow(0 2px 9px rgb(2 10 6 / 0.6))" }}
        >
          <span data-enter className="flex items-center gap-[clamp(0.7rem,1.6vw,1.2rem)] opacity-0">
            <span data-paint="rule" data-fade="left" className="welcome-rule welcome-rule--l h-px w-[clamp(2.2rem,6vw,4.5rem)]" />
            <span data-paint="text" className="font-display pl-[0.55em] text-[clamp(0.7rem,1vw,0.92rem)] font-medium uppercase leading-[1.2] tracking-[0.55em] text-ivory/80">
              Welcome to
            </span>
            <span data-paint="rule" data-fade="right" className="welcome-rule welcome-rule--r h-px w-[clamp(2.2rem,6vw,4.5rem)]" />
          </span>

          <span data-enter data-paint="text" className="font-display mt-[clamp(0.5rem,2svh,1.3rem)] whitespace-nowrap text-[clamp(2.6rem,min(12svh,11.5vw),8.6rem)] font-light leading-[1.12] tracking-[0.01em] text-ivory opacity-0">
            Harshita Dhanak
          </span>

          <span data-enter data-paint="text" data-fill="gold" className="gold-text font-display -mt-[0.05em] text-[clamp(1.7rem,min(5.6svh,6vw),3.9rem)] italic leading-[1.2] opacity-0">
            Résumé
          </span>

          <span data-enter aria-hidden="true" className="mt-[clamp(0.7rem,2.2svh,1.4rem)] flex items-center gap-3 opacity-0">
            <span data-paint="rule" data-fade="left" className="welcome-rule welcome-rule--l h-px w-[clamp(2.5rem,7vw,5.5rem)]" />
            <span data-paint="diamond" className="welcome-diamond h-[7px] w-[7px]" />
            <span data-paint="rule" data-fade="right" className="welcome-rule welcome-rule--r h-px w-[clamp(2.5rem,7vw,5.5rem)]" />
          </span>

          <span data-enter data-paint="text" className="mt-[clamp(0.7rem,2.2svh,1.4rem)] whitespace-nowrap pl-[0.26em] text-[clamp(0.62rem,1.55vw,0.86rem)] font-medium uppercase leading-[1.3] tracking-[0.26em] text-ivory/75">
            Backend Engineer · Agentic AI Developer
          </span>

          <span data-enter className="mt-[clamp(1.6rem,5.5svh,3.2rem)] opacity-0">
            <span
              ref={enter}
              data-paint="frame"
              className="enter-btn pointer-events-auto relative inline-flex min-h-[48px] items-center gap-3 rounded-[3px] border border-gold/60 bg-obsidian/35 px-[clamp(1.4rem,3vw,2.1rem)] py-[0.85rem] group-focus-visible:outline group-focus-visible:outline-1 group-focus-visible:outline-offset-[6px] group-focus-visible:outline-gold"
            >
              <span data-paint="text" className="font-display text-[clamp(1.02rem,1.5vw,1.2rem)] italic leading-none tracking-[0.06em] text-gold-soft">
                Enter My World
              </span>
              <svg data-paint="arrow" viewBox="0 0 24 24" aria-hidden="true" className="h-[1.05rem] w-[1.05rem] text-gold-soft" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 17 17 7M8 7h9v9" />
              </svg>
            </span>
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
        ref={skipBtn}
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
