import { useCallback, useReducer, useRef, type RefObject } from "react";
import { gsap, useGSAP } from "../motion/gsap";

export type RunState = { status: "idle" | "running" | "done"; active: number; done: number; runId: number };
type Action =
  | { type: "start" }
  | { type: "activate"; i: number }
  | { type: "complete"; i: number }
  | { type: "finish" }
  | { type: "reset" };

const initial: RunState = { status: "idle", active: -1, done: -1, runId: 0 };

function reducer(s: RunState, a: Action): RunState {
  switch (a.type) {
    case "start": return { status: "running", active: -1, done: -1, runId: s.runId + 1 };
    case "activate": return { ...s, active: a.i };
    case "complete": return { ...s, done: a.i };
    case "finish": return { ...s, status: "done", active: -1 };
    case "reset": return { ...initial, runId: s.runId };
  }
}

export type Point = { x: number; y: number };

/**
 * Drives one run of a workflow: highlights nodes in order and sends data
 * particles along each edge. Animation lives in a GSAP timeline; React only
 * receives one state change per step.
 */
export function useFlowRunner(opts: {
  scope: RefObject<HTMLElement | null>;
  graph: RefObject<HTMLElement | null>;
  layout: Point[];
  reduced: boolean;
  speed?: number;
}) {
  const [state, dispatch] = useReducer(reducer, initial);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const { contextSafe } = useGSAP({ scope: opts.scope });

  const reset = useCallback(() => {
    tl.current?.kill();
    tl.current = null;
    const particles = opts.graph.current?.querySelectorAll("[data-particle]");
    if (particles) gsap.set(particles, { autoAlpha: 0 });
    dispatch({ type: "reset" });
  }, [opts.graph]);

  const start = contextSafe(() => {
    tl.current?.kill();
    const graph = opts.graph.current;
    if (!graph) return;
    dispatch({ type: "start" });
    const box = graph.getBoundingClientRect();
    const pts = opts.layout.map((p) => ({ x: (p.x / 100) * box.width, y: (p.y / 100) * box.height }));
    const particles = gsap.utils.toArray<HTMLElement>(graph.querySelectorAll("[data-particle]"));
    const k = opts.speed ?? 1;
    const t = gsap.timeline({ onComplete: () => dispatch({ type: "finish" }) });
    pts.forEach((_, i) => {
      t.call(() => dispatch({ type: "activate", i }));
      t.to({}, { duration: (opts.reduced ? 0.45 : 0.8) / k });
      t.call(() => dispatch({ type: "complete", i }));
      if (i < pts.length - 1 && !opts.reduced) {
        const from = pts[i], to = pts[i + 1];
        particles.forEach((p, j) => {
          t.fromTo(
            p,
            { x: from.x, y: from.y, autoAlpha: 0, scale: 1 - j * 0.25 },
            { x: to.x, y: to.y, autoAlpha: 1 - j * 0.28, duration: 0.6 / k, ease: "power2.inOut", immediateRender: false },
            j === 0 ? ">" : `<${0.07}`,
          );
        });
        t.to(particles, { autoAlpha: 0, duration: 0.15 });
      }
    });
    tl.current = t;
  });

  return { state, start, reset };
}
