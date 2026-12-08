/**
 * Hand-off between the glass-shatter welcome and the hero.
 * The welcome calls `reveal()` as its glass dissolves; the hero listens with `onReveal`.
 * `full` plays the hero's entrance; `instant` settles it (skipped, repeat visit, reduced motion).
 */
export type RevealMode = "full" | "instant";

type RevealListener = (mode: RevealMode) => void;

let revealed: RevealMode | null = null;
const revealListeners = new Set<RevealListener>();
const replayListeners = new Set<() => void>();

export const INTRO_KEY = "hd-intro-seen";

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
