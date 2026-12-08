import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { gsap, ScrollTrigger } from "../../motion/gsap";
import { lenisRef } from "../../motion/lenis";
import { fontsReady, pickQuality } from "../../scene/gl";
import type { GalleryApi } from "./galleryScene";

/**
 * Desktop Projects: a walk through a gallery of smoked-glass exhibits. Scrolling moves
 * the camera along the hall; opening an exhibit flies up to it and unfolds the full
 * project panel (story, architecture, case study, links) over the glass.
 */
export default function ProjectGallery({ names, renderDetail }: { names: string[]; renderDetail: (i: number) => ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const api = useRef<GalleryApi | null>(null);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const openRef = useRef<number | null>(null);
  openRef.current = open;
  const n = names.length;

  const openExhibit = useCallback(async (i: number) => {
    if (busy.current || openRef.current !== null || !api.current) return;
    busy.current = true;
    returnFocus.current = document.activeElement as HTMLElement | null;
    lenisRef.current?.stop();
    await api.current.focus(i);
    setOpen(i);
    busy.current = false;
  }, []);

  const closeExhibit = useCallback(() => {
    const el = detail.current;
    if (busy.current || openRef.current === null || !el) return;
    busy.current = true;
    gsap.to(el, {
      autoAlpha: 0, scale: 0.97, duration: 0.45, ease: "power2.in",
      onComplete: async () => {
        setOpen(null);
        await api.current?.unfocus();
        lenisRef.current?.start();
        busy.current = false;
        returnFocus.current?.focus?.({ preventScroll: true });
      },
    });
  }, []);

  // Build the scene once fonts are in (exhibit faces are painted type).
  useEffect(() => {
    let cancelled = false;
    let st: ScrollTrigger | null = null;
    (async () => {
      const [{ createGallery }, { paintExhibits }] = await Promise.all([import("./galleryScene"), import("./galleryArt"), fontsReady()]);
      if (cancelled || !canvas.current || !wrap.current) return;
      try {
        api.current = createGallery(canvas.current, wrap.current, paintExhibits(), {
          quality: pickQuality(),
          onHover: setHover,
          onPick: (i) => { void openExhibit(i); },
        });
      } catch {
        return;
      }
      setReady(true);
      const bar = wrap.current.querySelector<HTMLElement>("[data-gbar]");
      st = ScrollTrigger.create({
        trigger: wrap.current,
        pin: true,
        start: "top top",
        end: () => `+=${(n - 1) * window.innerHeight * 0.9}`,
        scrub: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        // Measured before every other trigger: the pin changes the page length around it.
        refreshPriority: 1,
        snap: { snapTo: 1 / (n - 1), duration: { min: 0.3, max: 0.9 }, delay: 0.12, ease: "power2.inOut" },
        onUpdate: (s) => {
          api.current?.setProgress(s.progress * (n - 1));
          setActive(Math.round(s.progress * (n - 1)));
          if (bar) bar.style.transform = `scaleX(${s.progress})`;
        },
      });
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    })();
    return () => { cancelled = true; st?.kill(); api.current?.dispose(); api.current = null; };
  }, [n, openExhibit]);

  // Unfold the panel once it mounts; keep the page still while it is open.
  useEffect(() => {
    if (open === null || !detail.current || !api.current) return;
    const el = detail.current;
    const r = api.current.screenRect(open);
    const W = el.clientWidth, H = el.clientHeight;
    const inset = `inset(${Math.max(0, r.top)}px ${Math.max(0, W - r.right)}px ${Math.max(0, H - r.bottom)}px ${Math.max(0, r.left)}px round 1rem)`;
    gsap.fromTo(el, { autoAlpha: 0, scale: 1, clipPath: inset }, { autoAlpha: 1, clipPath: "inset(0px 0px 0px 0px round 0rem)", duration: 0.85, ease: "expo.out", clearProps: "clipPath" });
    gsap.fromTo(el.querySelector("[data-panel]"), { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, delay: 0.15, ease: "power3.out" });
    closeBtn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) closeExhibit(); };
    // The case-study dialog restarts scrolling when it closes; keep it held while an exhibit is open.
    const onDialogClose = () => { if (openRef.current !== null) lenisRef.current?.stop(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("close", onDialogClose, true);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("close", onDialogClose, true); };
  }, [open, closeExhibit]);

  const shown = hover ?? active;

  return (
    // React owns the outer div; ScrollTrigger wraps the inner one in its pin spacer.
    <div className="mt-10">
    <div ref={wrap} data-gallery className="relative h-[100svh] overflow-hidden">
      <canvas ref={canvas} aria-hidden="true" className={`absolute inset-0 h-full w-full transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`} />
      {/* Edges melt into the page */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, #080e0b 0%, transparent 14%, transparent 80%, #080e0b 100%)" }} />

      {/* Wall label for the exhibit in view */}
      <div className="pointer-events-none absolute bottom-10 left-[var(--gutter)] max-w-[30rem]">
        <p className="text-sm text-gold-soft tabular-nums">{String(shown + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</p>
        <p className="mt-1 font-display text-[2.2rem] leading-tight text-ivory">{names[shown]}</p>
        <button type="button" onClick={() => openExhibit(shown)} disabled={!ready}
          className="btn btn-gold pointer-events-auto mt-4 disabled:opacity-40">
          <span className="inline-flex items-center gap-2">View project <ArrowUpRight size={16} aria-hidden="true" /></span>
        </button>
        <div className="relative mt-6 h-px w-48 bg-ivory/15" aria-hidden="true">
          <span data-gbar className="absolute inset-0 origin-left scale-x-0 bg-gold" />
        </div>
      </div>

      {/* Plaques: every exhibit, reachable by keyboard */}
      <nav aria-label="Project exhibits" className="absolute bottom-10 right-[var(--gutter)]">
        <ul className="flex flex-col items-end gap-1.5">
          {names.map((name, i) => (
            <li key={name}>
              <button type="button" onClick={() => openExhibit(i)} disabled={!ready}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                className={`group inline-flex min-h-[36px] items-center gap-3 text-sm transition-colors ${i === shown ? "text-ivory" : "text-ivory/55 hover:text-ivory"}`}>
                <span>{name}</span>
                <span aria-hidden="true" className={`h-px transition-all duration-500 ${i === shown ? "w-10 bg-gold" : "w-5 bg-ivory/30 group-hover:w-8"}`} />
                <span className="sr-only">: open project</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {open !== null ? (
        <div ref={detail} role="dialog" aria-modal="true" aria-label={names[open]} data-lenis-prevent
          className="absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-[rgb(4_8_6/0.78)] py-10 backdrop-blur-md"
          onClick={(e) => { if (e.target === e.currentTarget) closeExhibit(); }}>
          <div className="relative">
            {renderDetail(open)}
            <button ref={closeBtn} type="button" onClick={closeExhibit} aria-label="Close project and return to the gallery"
              className="absolute right-5 top-5 z-10 grid h-11 w-11 place-items-center rounded-full border border-gold/50 bg-obsidian/70 text-ivory backdrop-blur hover:border-gold">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
    </div>
  );
}
