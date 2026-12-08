import { useEffect, useRef } from "react";
import { ScrollTrigger } from "../motion/gsap";
import { pickQuality, webglAvailable } from "./gl";
import type { CurtainMode } from "./curtainScene";

/** Which boundaries get a curtain, and how each is staged. Scrubbed, never pinned. */
const BOUNDARIES: { next: string; mode: CurtainMode }[] = [
  { next: "#experience", mode: "part" },
  { next: "#expertise", mode: "lift" },
  { next: "#contact", mode: "sweep" },
];

/**
 * Silk curtain transitions at three major section boundaries. A fixed, click-through
 * layer above the content that draws only while a boundary is crossing the screen.
 */
export default function Curtains() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !webglAvailable()) return;
    let cancelled = false;
    let dispose = () => {};
    import("./curtainScene").then(({ createCurtains }) => {
      if (cancelled) return;
      let scene: ReturnType<typeof createCurtains>;
      try { scene = createCurtains(c, { quality: pickQuality() }); } catch { return; }
      const triggers = BOUNDARIES.map(({ next, mode }) => ScrollTrigger.create({
        trigger: next,
        start: "top bottom",
        end: "top 12%",
        // After pinned sections have measured, so boundaries below a pin line up.
        refreshPriority: -1,
        onUpdate: (s) => scene.setProgress(mode, s.progress, s.getVelocity()),
        onLeave: () => scene.setProgress(mode, 1, 0),
        onLeaveBack: () => scene.setProgress(mode, 0, 0),
      }));
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      dispose = () => { triggers.forEach((t) => t.kill()); scene.dispose(); };
    });
    return () => { cancelled = true; dispose(); };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[5] h-full w-full" />;
}
