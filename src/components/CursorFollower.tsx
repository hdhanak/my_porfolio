import { useRef } from "react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_FINE } from "../motion/tokens";

/** A soft gold ring that trails the pointer and swells over interactive elements. Fine pointers only. */
export function CursorFollower() {
  const ring = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ_FINE, () => {
      const r = ring.current!, g = glow.current!;
      gsap.set([r, g], { xPercent: -50, yPercent: -50, autoAlpha: 0 });
      const rx = gsap.quickTo(r, "x", { duration: 0.35, ease: "power3" });
      const ry = gsap.quickTo(r, "y", { duration: 0.35, ease: "power3" });
      const gx = gsap.quickTo(g, "x", { duration: 1.1, ease: "power3" });
      const gy = gsap.quickTo(g, "y", { duration: 1.1, ease: "power3" });
      let shown = false;
      const move = (e: PointerEvent) => {
        if (!shown) { shown = true; gsap.to([r, g], { autoAlpha: 1, duration: 0.4 }); }
        rx(e.clientX); ry(e.clientY); gx(e.clientX); gy(e.clientY);
      };
      const over = (e: PointerEvent) => {
        const hit = (e.target as Element | null)?.closest?.("a, button, [role='tab']");
        gsap.to(r, { scale: hit ? 1.9 : 1, borderColor: hit ? "rgba(223,169,78,.9)" : "rgba(244,238,227,.45)", duration: 0.35, ease: "power3.out" });
      };
      const leave = () => { shown = false; gsap.to([r, g], { autoAlpha: 0, duration: 0.3 }); };
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerover", over, { passive: true });
      document.documentElement.addEventListener("pointerleave", leave);
      return () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerover", over);
        document.documentElement.removeEventListener("pointerleave", leave);
      };
    });
  });

  return (
    <>
      <div ref={glow} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[1] hidden h-[34rem] w-[34rem] rounded-full opacity-0 mix-blend-screen [@media(hover:hover)_and_(pointer:fine)]:block"
        style={{ background: "radial-gradient(circle, rgb(223 169 78 / .07), transparent 60%)" }} />
      <div ref={ring} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[70] hidden h-8 w-8 rounded-full border border-ivory/45 opacity-0 [@media(hover:hover)_and_(pointer:fine)]:block" />
    </>
  );
}
