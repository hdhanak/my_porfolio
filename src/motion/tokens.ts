export const ease = {
  out: "power3.out",
  inOut: "power4.inOut",
  expo: "expo.out",
  soft: "sine.inOut",
  spring: "elastic.out(1, 0.45)",
} as const;

export const dur = { xs: 0.2, sm: 0.4, md: 0.8, lg: 1.2, xl: 1.8 } as const;
export const stagger = { chars: 0.02, words: 0.05, lines: 0.1, items: 0.08 } as const;

/** Media query that gates every pointer-driven and decorative effect. */
export const MQ_MOTION = "(prefers-reduced-motion: no-preference)";
export const MQ_FINE = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";
export const MQ_DESKTOP = "(min-width: 1024px)";
