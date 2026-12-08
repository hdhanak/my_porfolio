---
name: creative-motion-design
description: Cinematic motion and 3D interaction for React/TypeScript sites (Awwwards-style portfolios). Use when building or reviewing scroll animations, GSAP timelines and ScrollTrigger scenes, Lenis smooth scrolling, Three.js / React Three Fiber scenes, GLSL shaders (flowing silk, noise, distortion), masked text reveals and cinematic entrances, mouse parallax and 3D tilt, glass/transmission materials, lighting, particles, magnetic buttons, custom cursors and micro-interactions, or when fixing animation jank and adding prefers-reduced-motion support.
---

# Creative Motion Design

Motion should direct attention, explain hierarchy and give the page a sense of physical weight. It is never decoration for its own sake. Every effect must survive three checks: it reads on a mid-range phone, it degrades to a calm static layout under `prefers-reduced-motion`, and it never blocks content or input.

Pairs with: `frontend-design` (aesthetic direction), `ui-ux-pro-max` (tokens, type, layout), `vercel-react-best-practices` (React performance), `webapp-testing` (verifying it in a browser).

## Stack (versions verified on npm, Dec 2026)

| Concern | Package | Notes |
|---|---|---|
| Timelines, scroll scenes | `gsap` 3.15 + `@gsap/react` 2.1 | All GSAP plugins (ScrollTrigger, SplitText, Flip, Observer, CustomEase, MorphSVG...) ship free in the `gsap` package. Always use `useGSAP()` in React. |
| Smooth scroll | `lenis` 1.3 | Import from `lenis` / `lenis/react` (the old `@studio-freight/*` names are deprecated). |
| 3D | `three` r187, `@react-three/fiber` 9 (React 19), `@react-three/drei` 10 | Postprocessing: `@react-three/postprocessing` 3. |
| Shaders | GLSL via `shaderMaterial` (drei) or `THREE.ShaderMaterial` | Keep noise functions in shared chunks. |

Install only what the current feature needs. Do not add Framer Motion alongside GSAP for the same job.

## Workflow

1. **Storyboard first.** List each section, its entrance, its scroll behaviour and its idle state before writing code. Decide where the one "hero moment" is; everything else is quieter.
2. **Set the motion tokens** (durations, eases, stagger) once, in a single module, and reuse them. See `references/gsap-scrolltrigger.md#motion-tokens`.
3. **Wire the scroll engine**: Lenis drives GSAP's ticker; ScrollTrigger reads Lenis. Pattern in `references/gsap-scrolltrigger.md#lenis--scrolltrigger`.
4. **Build static, then animate.** The final layout must be correct with all animation removed. Animations move *from* an offset *to* the natural state (`gsap.from` / `fromTo`), so failure leaves content visible.
5. **Add reduced-motion branches** at the same time as the animation, using `gsap.matchMedia()`. Not later.
6. **Profile** in Chrome Performance panel with 4x CPU throttle; check the budget in `references/performance-a11y.md`.
7. **Verify** with the `webapp-testing` skill: screenshots at key scroll positions, mobile viewport, reduced-motion emulation.

## Non-negotiable rules

- Animate only `transform` and `opacity` (and `clip-path` / CSS variables sparingly). Never animate `top/left/width/height/margin` or `filter: blur` on large areas.
- All GSAP in React goes through `useGSAP(() => {...}, { scope: ref, dependencies: [...] })` so it is reverted on unmount. Use `contextSafe` for event-handler animations.
- One `requestAnimationFrame` loop: GSAP's ticker. Lenis and custom pointer smoothing hook into it; R3F has its own loop via `useFrame` (do not call `setState` inside `useFrame`).
- Pointer effects use `gsap.quickTo` or lerped refs, never React state per mouse move.
- Disable pointer-driven effects on touch (`(hover: hover) and (pointer: fine)`).
- Text reveals must keep text accessible: SplitText with `aria: "auto"` (default in 3.13+), and `autoSplit` + `onSplit` so lines re-split after font load / resize.
- WebGL is progressive enhancement: render a poster image/gradient fallback, lazy-load the canvas, cap DPR at `[1, 2]`, and pause rendering when off-screen (`frameloop="demand"` or `IntersectionObserver`).
- Under `prefers-reduced-motion: reduce`: no smooth-scroll hijack, no parallax, no scrubbed scenes, no autoplaying shader motion; keep short opacity fades (≤200ms) only.

## References (read the one you need)

- `references/gsap-scrolltrigger.md` — motion tokens, useGSAP, Lenis sync, pinned/scrubbed scenes, horizontal scroll, SplitText masked reveals, cinematic intro/preloader timeline, Flip page transitions.
- `references/r3f-shaders.md` — Canvas setup, flowing silk shader (vertex displacement + fresnel sheen), scroll/mouse uniforms, glass with `MeshTransmissionMaterial`, lighting/environment, instanced particles, postprocessing.
- `references/interactions.md` — magnetic buttons, custom cursor, mouse parallax layers, 3D tilt cards, hover distortions, micro-interaction timing.
- `references/performance-a11y.md` — frame budget, GPU/memory checklist, adaptive quality, reduced-motion strategy, focus/keyboard, testing checklist.

## Official documentation

- GSAP: https://gsap.com/docs/v3/ · ScrollTrigger: https://gsap.com/docs/v3/Plugins/ScrollTrigger/ · SplitText: https://gsap.com/docs/v3/Plugins/SplitText/ · React: https://gsap.com/resources/React/
- Lenis: https://github.com/darkroomengineering/lenis
- Three.js: https://threejs.org/docs/ · R3F: https://r3f.docs.pmnd.rs/ · drei: https://drei.docs.pmnd.rs/
- The Book of Shaders: https://thebookofshaders.com/
- MDN prefers-reduced-motion: https://developer.mozilla.org/docs/Web/CSS/@media/prefers-reduced-motion

When an API detail is uncertain, check these docs (or `npm view <pkg> version`) rather than guessing; APIs above were current as of gsap 3.15, lenis 1.3, R3F 9, drei 10, three r187.
