# GSAP, ScrollTrigger, SplitText and Lenis

## Motion tokens

Keep these in one module (e.g. `src/motion/tokens.ts`) and import everywhere.

```ts
export const ease = {
  out: "power3.out",        // default UI entrance
  inOut: "power4.inOut",    // section/page transitions
  expo: "expo.out",         // hero reveals, big type
  soft: "sine.inOut",       // idle loops, floating
} as const;

export const dur = { xs: 0.2, sm: 0.4, md: 0.8, lg: 1.2, xl: 1.8 } as const;
export const stagger = { chars: 0.02, words: 0.05, lines: 0.08, items: 0.1 } as const;
```

Rule of thumb: micro-interactions 150–300ms, UI entrances 400–800ms, cinematic hero 1.2–1.8s. Nothing the user waits on exceeds ~1s.

## Registration and React

```ts
// src/motion/gsap.ts — import this once, everywhere else import from here
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);
export { gsap, ScrollTrigger, SplitText, useGSAP };
```

```tsx
function Section() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.from(".card", {
      y: 60, autoAlpha: 0, duration: dur.md, ease: ease.out, stagger: stagger.items,
      scrollTrigger: { trigger: root.current, start: "top 75%" },
    });
  }, { scope: root });          // selectors scoped; everything reverted on unmount
  return <section ref={root}>…</section>;
}
```

Event handlers: `const { contextSafe } = useGSAP({ scope })` then `const onEnter = contextSafe(() => gsap.to(...))`.

Next.js / SSR: files using GSAP are client components (`"use client"`); register plugins in a client-only module.

## Lenis + ScrollTrigger

One loop, driven by GSAP's ticker:

```tsx
import { ReactLenis, type LenisRef } from "lenis/react";
import "lenis/dist/lenis.css";

export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<LenisRef>(null);
  useEffect(() => {
    const update = (time: number) => lenisRef.current?.lenis?.raf(time * 1000);
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);
    const lenis = lenisRef.current?.lenis;
    lenis?.on("scroll", ScrollTrigger.update);
    return () => { gsap.ticker.remove(update); lenis?.off("scroll", ScrollTrigger.update); };
  }, []);
  return (
    <ReactLenis root options={{ autoRaf: false, lerp: 0.1, smoothWheel: true }} ref={lenisRef}>
      {children}
    </ReactLenis>
  );
}
```

- Render `<SmoothScroll>` only when `!prefersReducedMotion`; otherwise native scroll.
- Anchor links: `lenis.scrollTo("#id", { offset: -80 })`.
- Modals / overlays with their own scroll: add `data-lenis-prevent`.
- Stop during preloader: `lenis.stop()` → `lenis.start()`.

## Pinned, scrubbed scenes

```ts
const tl = gsap.timeline({
  scrollTrigger: {
    trigger: ".scene", start: "top top", end: "+=200%",
    pin: true, scrub: 1, anticipatePin: 1, invalidateOnRefresh: true,
  },
});
tl.to(".scene__media", { scale: 1.15, ease: "none" })
  .from(".scene__copy > *", { yPercent: 100, autoAlpha: 0, stagger: 0.1 }, "<0.2");
```

- `scrub: true` = locked to scroll; `scrub: 1` = 1s catch-up (feels cinematic).
- Use `ease: "none"` inside scrubbed timelines; easing comes from scroll.
- Function-based values + `invalidateOnRefresh` for anything depending on viewport size.
- Call `ScrollTrigger.refresh()` after images/fonts that change layout load (`document.fonts.ready`).
- Debug with `markers: true`, remove before shipping.

### Horizontal scroll section

```ts
const track = trackRef.current!;
gsap.to(track, {
  x: () => -(track.scrollWidth - window.innerWidth),
  ease: "none",
  scrollTrigger: { trigger: wrapRef.current, pin: true, scrub: 1, end: () => "+=" + track.scrollWidth, invalidateOnRefresh: true },
});
```

Nested triggers inside the track use `containerAnimation: thatTween`.

## Masked text reveals (SplitText)

```ts
useGSAP(() => {
  SplitText.create(".headline", {
    type: "lines,words",
    mask: "lines",           // wraps each line in an overflow-clip mask
    autoSplit: true,          // re-split on resize / font load
    onSplit(self) {
      return gsap.from(self.words, {   // returned tween is reverted & re-created on re-split
        yPercent: 110, duration: dur.lg, ease: ease.expo, stagger: stagger.words,
        scrollTrigger: { trigger: self.elements[0], start: "top 85%" },
      });
    },
  });
}, { scope: root });
```

Variants: chars with `rotateX: -80, transformOrigin: "50% 50% -40px"` for a 3D flip; lines with `clipPath: "inset(100% 0 0 0)"` → `inset(0% 0 0 0)` for a curtain.

Avoid splitting long body copy; reserve for headings and short statements.

## Cinematic intro / preloader

```ts
const intro = gsap.timeline({ defaults: { ease: ease.inOut } });
intro
  .to(".loader__count", { textContent: 100, duration: 1.6, snap: { textContent: 1 }, ease: "power2.inOut" })
  .to(".loader", { clipPath: "inset(0 0 100% 0)", duration: 1 })
  .from(".hero__media", { scale: 1.3, duration: 1.6, ease: ease.expo }, "<0.1")
  .add(heroTextTl, "<0.3")          // nested timeline from SplitText
  .from(".nav > *", { y: -20, autoAlpha: 0, stagger: 0.05, duration: dur.sm }, "-=0.6");
```

- Tie the counter to real asset loading (fonts, hero image, GLTF via `useProgress` from drei), with a minimum display time of ~1s and maximum ~3s.
- Show the intro once per session (`sessionStorage`); repeat visits get a short fade.
- Reduced motion: skip the timeline, `gsap.set` final states.

## Flip / page transitions

`Flip.getState(els)` → change layout/DOM → `Flip.from(state, { duration: 0.8, ease: ease.inOut, absolute: true })` for shared-element transitions (project card → project hero). For route transitions in Next.js App Router consider the View Transitions API (see `vercel-react-best-practices`) and keep GSAP for in-page motion.

## Cleanup and gotchas

- Never create ScrollTriggers outside `useGSAP`/`gsap.context` in React (leaks on HMR/unmount).
- Create triggers in page order top-to-bottom, or set `refreshPriority`.
- `autoAlpha` (opacity + visibility) instead of `opacity` for hidden-on-load elements; add a CSS class to hide them before JS runs only if a no-JS fallback removes it.
- Pinning inside a flex/grid parent: set `pinSpacing` intentionally and test resize.
