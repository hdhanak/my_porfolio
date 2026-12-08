import { useEffect, useRef } from "react";
import { ScrollTrigger } from "../../motion/gsap";
import { fontsReady, pickQuality, prefersReducedMotion, webglAvailable } from "../../scene/gl";

/**
 * Canvas for the closing gold-dust monogram. `slot` is the element the monogram
 * should land in; `onFormed` fires as it settles (used to reveal the heading).
 */
export default function GoldDust({ host, slot, onReady, onFormed }: {
  host: React.RefObject<HTMLElement | null>;
  slot: React.RefObject<HTMLElement | null>;
  onReady: () => void;
  onFormed: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const formed = useRef(onFormed);
  formed.current = onFormed;
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    const c = canvas.current, h = host.current, s = slot.current;
    if (!c || !h || !s || !webglAvailable()) return;
    let cancelled = false;
    let dispose = () => {};
    (async () => {
      const [{ createDust }] = await Promise.all([import("./dustScene"), fontsReady()]);
      if (cancelled) return;
      let dust: ReturnType<typeof createDust>;
      const still = prefersReducedMotion();
      try { dust = createDust(c, h, s, { quality: pickQuality(), still }); } catch { return; }
      ready.current();
      if (still) { formed.current(); dispose = () => dust.dispose(); return; }
      const st = ScrollTrigger.create({
        trigger: s,
        start: "top 78%",
        once: true,
        onEnter: () => dust.assemble(() => formed.current()),
      });
      dispose = () => { st.kill(); dust.dispose(); };
    })();
    return () => { cancelled = true; dispose(); };
  }, [host, slot]);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
