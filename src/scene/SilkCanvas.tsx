import { useEffect, useRef } from "react";
import { createSilkScene, type SilkQuality } from "./silkScene";

function pickQuality(): SilkQuality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  return weak || window.matchMedia("(max-width: 768px)").matches ? "low" : "high";
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Fixed, full-viewport WebGL layer: silk ribbons + golden dust.
 * Decorative only: aria-hidden, no pointer events. Loaded lazily after first paint.
 */
export default function SilkCanvas({ still }: { still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !hasWebGL()) return;
    let scene: ReturnType<typeof createSilkScene> | null = null;
    try {
      scene = createSilkScene(canvas, { quality: pickQuality(), still });
      document.documentElement.dataset.webgl = "ready";
    } catch {
      return;
    }
    return () => {
      scene?.dispose();
      delete document.documentElement.dataset.webgl;
    };
  }, [still]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] h-full w-full"
    />
  );
}
