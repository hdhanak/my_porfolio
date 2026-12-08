/**
 * Hand-off between the glass-shatter welcome and the hero.
 * The welcome calls `reveal()`; the hero listens with `onReveal`.
 * `glass`: the welcome is breaking. The hero is already complete underneath, so the
 *   visitor sees the real page through the gaps, and it only settles into focus.
 * `full`: plays the hero's own entrance (a first visit with no welcome to break).
 * `instant`: settles it (skipped, repeat visit, deep link, reduced motion).
 */
export type RevealMode = "glass" | "full" | "instant";

type RevealListener = (mode: RevealMode) => void;

let revealed: RevealMode | null = null;
const revealListeners = new Set<RevealListener>();
const replayListeners = new Set<() => void>();

export const INTRO_KEY = "hd-intro-seen";

/**
 * Playback speed of the glass break (1 = original pace, lower = slower).
 * The welcome's shatter timeline and the hero's settle both scale by it, so they stay in step.
 */
export const SHATTER_PACE = 0.7;

export const introGate = {
  reveal(mode: RevealMode) {
    revealed = mode;
    revealListeners.forEach((l) => l(mode));
  },
  /** Fires now if the welcome already handed over, and again on every replay. */
  onReveal(l: RevealListener) {
    revealListeners.add(l);
    if (revealed) l(revealed);
    return () => { revealListeners.delete(l); };
  },
  /** "Replay intro": the welcome plays again, then reveals the hero again. */
  replay() {
    revealed = null;
    replayListeners.forEach((l) => l());
  },
  onReplay(l: () => void) {
    replayListeners.add(l);
    return () => { replayListeners.delete(l); };
  },
};
