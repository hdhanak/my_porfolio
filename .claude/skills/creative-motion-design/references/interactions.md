# Pointer interactions and micro-interactions

All pointer effects: enable only under `(hover: hover) and (pointer: fine)` and when motion is allowed. Use `gsap.matchMedia()` so they are torn down automatically when conditions change.

```ts
useGSAP(() => {
  const mm = gsap.matchMedia();
  mm.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
    // set up pointer effects here; returned cleanup runs when the query stops matching
  });
}, { scope: root });
```

## Magnetic button

```tsx
export function Magnetic({ children, strength = 0.35 }: { children: React.ReactElement; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const el = ref.current!;
    const mm = gsap.matchMedia();
    mm.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * strength);
        yTo((e.clientY - (r.top + r.height / 2)) * strength);
      };
      const leave = () => { xTo(0); yTo(0); };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
    });
  }, { scope: ref });
  return <div ref={ref} className="inline-block">{children}</div>;
}
```

Move the inner label at ~1.5× the button for depth. Keep the real `<button>`/`<a>` inside so focus, keyboard and hit-area stay intact; never shrink the hit area below 44×44px.

## Custom cursor

- A fixed `div` with `pointer-events: none`, positioned with `gsap.quickTo(el, "x"/"y", { duration: 0.2–0.4 })`.
- States via `data-cursor="view|drag|link"` on targets, read with event delegation (`pointerover`), not per-element listeners.
- `mix-blend-mode: difference` for an inverted dot; keep the native cursor visible on inputs and text.
- Hide entirely on touch and reduced motion.

## Mouse parallax layers

```ts
const layers = gsap.utils.toArray<HTMLElement>("[data-depth]");
const setters = layers.map((el) => ({
  x: gsap.quickTo(el, "x", { duration: 0.8, ease: "power3.out" }),
  y: gsap.quickTo(el, "y", { duration: 0.8, ease: "power3.out" }),
  d: parseFloat(el.dataset.depth!),
}));
const onMove = (e: PointerEvent) => {
  const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
  setters.forEach(({ x, y, d }) => { x(nx * d * 40); y(ny * d * 40); });
};
window.addEventListener("pointermove", onMove, { passive: true });
```

Depth 0.2–1.0; foreground moves most. Keep total travel ≤ 40px or it feels seasick.

## 3D tilt card

```ts
gsap.set(card, { transformPerspective: 900 });
const rx = gsap.quickTo(card, "rotationX", { duration: 0.5, ease: "power3" });
const ry = gsap.quickTo(card, "rotationY", { duration: 0.5, ease: "power3" });
card.addEventListener("pointermove", (e) => {
  const r = card.getBoundingClientRect();
  ry(((e.clientX - r.left) / r.width - 0.5) * 12);
  rx(-((e.clientY - r.top) / r.height - 0.5) * 12);
  card.style.setProperty("--gx", `${((e.clientX - r.left) / r.width) * 100}%`);   // glare position
  card.style.setProperty("--gy", `${((e.clientY - r.top) / r.height) * 100}%`);
});
card.addEventListener("pointerleave", () => { rx(0); ry(0); });
```

Glare: a `::after` with `radial-gradient(circle at var(--gx) var(--gy), rgb(255 255 255 / .25), transparent 40%)` and `mix-blend-mode: overlay`. Max ±12°.

## Hover image distortion / reveal

- Cheap: image inside an `overflow: hidden` wrapper, scale 1 → 1.08 and `clip-path` reveal on hover.
- Rich: a single shared R3F plane that follows the pointer over a project list, swapping texture per hovered item and bending UVs by pointer velocity in the fragment shader. One canvas for the whole list, never one per item.

## Micro-interaction timing

| Interaction | Duration | Ease |
|---|---|---|
| Hover colour / underline | 150–250ms | `power2.out` |
| Button press | 100ms down, 250ms release | `power3.out` / `back.out(2)` |
| Toggle, checkbox | 200–300ms | `power3.inOut` |
| Menu open | 500–700ms with staggered items | `power4.inOut` |
| Toast / tooltip | 200ms in, 150ms out | `power2.out` |

Underline reveal: `background-size: 0% 1px` → `100% 1px` with `background-position: left bottom` (and `right bottom` on leave) in plain CSS; no JS needed.

## Scroll-velocity effects

```ts
const skewTo = gsap.quickTo(".marquee", "skewX", { duration: 0.4, ease: "power3" });
ScrollTrigger.create({ onUpdate: (s) => skewTo(gsap.utils.clamp(-8, 8, s.getVelocity() / -300)) });
```

Use for marquees and image strips; clamp hard, return to 0 when still.
