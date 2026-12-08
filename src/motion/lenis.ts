import type Lenis from "lenis";

/** The active Lenis instance (null when smooth scrolling is off). */
export const lenisRef: { current: Lenis | null } = { current: null };

/** Scroll to an in-page target, through Lenis when it is running. */
export function scrollToTarget(target: string | number, offset = 0) {
  const lenis = lenisRef.current;
  if (lenis) {
    lenis.scrollTo(target as string, { offset, duration: 1.4 });
    return;
  }
  if (typeof target === "number") {
    window.scrollTo({ top: target, behavior: "auto" });
    return;
  }
  const el = document.querySelector(target);
  el?.scrollIntoView({ behavior: "auto", block: "start" });
}

if (import.meta.env.DEV) (window as unknown as { __lenis: typeof lenisRef }).__lenis = lenisRef;
