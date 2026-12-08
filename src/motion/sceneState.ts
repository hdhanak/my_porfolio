/**
 * Shared, mutable state read by the WebGL scene every frame.
 * GSAP tweens these numbers; nothing here triggers React renders.
 */
export const sceneState = {
  /** 0 → 1, ribbons drawn in during the intro. */
  reveal: 0,
  /** 0 → 1 scroll progress over the whole page. */
  scroll: 0,
  /** Target ribbon opacity for the current section. */
  intensity: 1,
  /** Section-driven offset of the ribbon field, in viewport heights. */
  lift: 0,
  /** Normalised pointer, -1 → 1. */
  pointerX: 0,
  pointerY: 0,
};
