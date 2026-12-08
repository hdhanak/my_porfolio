# Performance and accessibility

## Budget

| Metric | Target |
|---|---|
| Frame time during scroll | < 16.7ms on desktop, no long tasks > 50ms on 4× CPU throttle |
| LCP | < 2.5s (hero text/poster must not wait for WebGL or the intro timeline) |
| CLS | < 0.1 (reserve space for canvas, media and split text) |
| INP | < 200ms (no heavy work in pointer/scroll handlers) |
| JS for motion | gsap core+ScrollTrigger+SplitText ≈ 45 KB gz; three+R3F+drei loaded lazily, off the critical path |
| 3D assets | < 2 MB total, Draco/Meshopt + KTX2/WebP textures |

## Checklist

- Animate `transform`/`opacity`; use `will-change: transform` only during an animation (GSAP's `force3D` handles most cases).
- No layout reads inside animation loops; cache `getBoundingClientRect` on resize/refresh.
- `gsap.quickTo`/`quickSetter` for high-frequency updates.
- Passive listeners for `scroll`/`pointermove`/`touchmove`.
- WebGL: `dpr={[1, 2]}`, `antialias: false` + FXAA/SMAA only if needed, `PerformanceMonitor` to drop quality, pause off-screen, single canvas per page where possible.
- Fonts: `font-display: swap`, preload the display face, `ScrollTrigger.refresh()` after `document.fonts.ready`.
- Images: AVIF/WebP, explicit width/height, `loading="lazy"` below the fold, `fetchpriority="high"` on the hero poster.
- Test with Chrome DevTools Performance (4× CPU, Fast 4G) and on a real mid-range Android phone.

## Adaptive quality

```ts
const quality =
  navigator.hardwareConcurrency <= 4 || (navigator as any).deviceMemory <= 4 || matchMedia("(max-width: 768px)").matches
    ? "low" : "high";
```

Low: fewer shader segments/particles, no transmission or postprocessing, `frameloop="demand"`, static poster if WebGL2 is unavailable.

## Reduced motion

Detect once and share via context:

```ts
export function usePrefersReducedMotion() {
  const [reduced, set] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    set(mq.matches);
    const on = () => set(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
```

In GSAP prefer `gsap.matchMedia()` with conditions:

```ts
mm.add({ motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
  const { motion } = ctx.conditions!;
  if (motion) { /* full timelines, scrub, pin */ }
  else { gsap.from(".reveal", { autoAlpha: 0, duration: 0.2 }); }
});
```

| Effect | Reduced-motion behaviour |
|---|---|
| Lenis smooth scroll | Off (native scroll) |
| Scrubbed / pinned scenes | Unpinned, final state shown |
| Parallax, tilt, magnetic, custom cursor | Off |
| Text reveals | Instant or ≤200ms fade |
| Shader backgrounds | Single still frame |
| Intro / preloader | Skipped |
| Autoplay video / marquee | Paused, with a play control |

Also offer an in-page motion toggle that persists in `localStorage` and overrides the OS setting toward less motion.

## Other accessibility rules

- Content is in the DOM and readable before and without animation; never rely on JS to reveal essential text without a fallback.
- Keyboard: every hover effect has a `:focus-visible` equivalent; focus order follows the visual order even in horizontal/pinned sections.
- Do not trap scroll; `data-lenis-prevent` on scrollable modals; Escape closes overlays.
- Nothing flashes more than 3 times per second; avoid large, fast full-screen colour flashes.
- Decorative canvases: `aria-hidden="true"`; meaningful 3D gets a text description.
- Respect `prefers-color-scheme` and contrast (WCAG AA 4.5:1) on text over animated backgrounds; add a scrim if the background can get bright.

## Verification (with the webapp-testing skill)

1. Screenshots at top, each pinned scene midpoint and footer, desktop 1440×900 and mobile 390×844.
2. Re-run with reduced motion emulated (Playwright `page.emulateMedia({ reducedMotion: "reduce" })`): content fully visible, no pinning.
3. Console free of errors and WebGL warnings; no ScrollTrigger left over after route change.
4. Tab through the page: visible focus, magnetic/tilt elements still operable.
5. Lighthouse performance and accessibility ≥ 90 on mobile.
