import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_FINE } from "../motion/tokens";

type Props = { children: ReactNode; strength?: number; className?: string };

/**
 * Wraps a real <a>/<button>. The wrapper drifts toward the pointer with a spring,
 * the inner label drifts further for depth. Pointer-fine devices only.
 */
export function Magnetic({ children, strength = 0.3, className = "" }: Props) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = ref.current!;
      const mm = gsap.matchMedia();
      mm.add(MQ_FINE, () => {
        const inner = el.querySelector<HTMLElement>("[data-magnetic-inner]");
        const xTo = gsap.quickTo(el, "x", { duration: 0.7, ease: "elastic.out(1, 0.4)" });
        const yTo = gsap.quickTo(el, "y", { duration: 0.7, ease: "elastic.out(1, 0.4)" });
        const ixTo = inner ? gsap.quickTo(inner, "x", { duration: 0.7, ease: "elastic.out(1, 0.4)" }) : null;
        const iyTo = inner ? gsap.quickTo(inner, "y", { duration: 0.7, ease: "elastic.out(1, 0.4)" }) : null;
        let rect: DOMRect | null = null;
        const enter = () => { rect = el.getBoundingClientRect(); };
        const move = (e: PointerEvent) => {
          rect ??= el.getBoundingClientRect();
          const dx = e.clientX - (rect.left + rect.width / 2);
          const dy = e.clientY - (rect.top + rect.height / 2);
          xTo(dx * strength); yTo(dy * strength);
          ixTo?.(dx * strength * 0.5); iyTo?.(dy * strength * 0.5);
        };
        const leave = () => { rect = null; xTo(0); yTo(0); ixTo?.(0); iyTo?.(0); };
        el.addEventListener("pointerenter", enter);
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        return () => {
          el.removeEventListener("pointerenter", enter);
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
        };
      });
    },
    { scope: ref },
  );

  return (
    <span ref={ref} className={`inline-block ${className}`}>
      {children}
    </span>
  );
}
