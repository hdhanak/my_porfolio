import { gsap, SplitText } from "./gsap";
import { ease, stagger } from "./tokens";

/**
 * Masked line reveal for every [data-split] heading inside `scope`.
 * Call inside useGSAP. Text stays in the DOM and readable without JS.
 */
export function splitReveal(scope: Element, opts: { start?: string } = {}) {
  const els = scope.querySelectorAll<HTMLElement>("[data-split]");
  els.forEach((el) => {
    SplitText.create(el, {
      type: "lines",
      mask: "lines",
      autoSplit: true,
      onSplit(self) {
        return gsap.fromTo(self.lines, { yPercent: 110, y: 0, rotate: 1.5 }, {
          yPercent: 0,
          y: 0,
          rotate: 0,
          duration: 1.15,
          ease: ease.expo,
          stagger: stagger.lines,
          scrollTrigger: { trigger: el, start: opts.start ?? "top 85%", once: true },
        });
      },
    });
  });
}

/** Soft rise for supporting copy marked [data-rise]. */
export function riseIn(scope: Element) {
  const els = gsap.utils.toArray<HTMLElement>(scope.querySelectorAll("[data-rise]"));
  els.forEach((el) => {
    gsap.fromTo(el, { y: 26, autoAlpha: 0 }, {
      y: 0,
      autoAlpha: 1,
      duration: 0.9,
      ease: ease.out,
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
  });
}
