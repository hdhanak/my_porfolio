import { useEffect, useRef } from "react";
import { pickQuality, prefersReducedMotion, webglAvailable } from "./gl";

/**
 * Interactive silk behind the hero. Decorative: aria-hidden, no pointer capture.
 * Loads after first paint; without WebGL the hero keeps its painted gradient.
 */
export default function HeroSilk() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    const host = c?.parentElement;
    if (!c || !host || !webglAvailable()) return;
    let scene: { dispose: () => void } | null = null;
    let cancelled = false;
    import("./silkCloth").then(({ createHeroSilk }) => {
      if (cancelled) return;
      try {
        scene = createHeroSilk(c, host, { quality: pickQuality(), still: prefersReducedMotion() });
        c.style.opacity = "1";
      } catch { /* keep the painted gradient */ }
    });
    return () => { cancelled = true; scene?.dispose(); };
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-0 transition-opacity duration-[1600ms]"
    />
  );
}
