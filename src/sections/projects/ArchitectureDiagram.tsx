import { memo, useMemo, useState } from "react";
import type { Project } from "../../data/projects";
import { useMediaQuery } from "../../hooks/useMedia";

const TONE = {
  gold: "border-gold/70 text-ivory bg-[rgb(223_169_78/0.12)]",
  emerald: "border-sage/70 text-ivory bg-[rgb(18_41_31/0.85)]",
  ivory: "border-ivory/30 text-ivory/90 bg-[rgb(8_14_11/0.7)]",
} as const;

/**
 * Interactive, simplified architecture view. Selecting a node highlights its
 * connections and shows a one-line note.
 */
export const ArchitectureDiagram = memo(function ArchitectureDiagram({ project }: { project: Project }) {
  const { nodes, edges } = project.arch;
  const [sel, setSel] = useState<string>(nodes[0].id);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const linked = useMemo(() => {
    const s = new Set<string>([sel]);
    edges.forEach(([a, b]) => { if (a === sel) s.add(b); if (b === sel) s.add(a); });
    return s;
  }, [sel, edges]);
  const current = byId.get(sel)!;
  const spatial = useMediaQuery("(min-width: 640px)");

  if (!spatial) {
    // Phones: the same parts as a selectable grid; links are listed instead of drawn.
    const links = [...linked].filter((id) => id !== sel).map((id) => byId.get(id)!.label);
    return (
      <figure data-arch>
        <div className="grid grid-cols-2 gap-2">
          {nodes.map((n) => {
            const on = n.id === sel;
            return (
              <button key={n.id} type="button" data-arch-node onClick={() => setSel(n.id)} aria-pressed={on}
                className={`min-h-[48px] rounded-xl border px-3 py-2 text-left text-[0.82rem] leading-tight transition-[opacity,box-shadow] duration-300 ${TONE[n.tone ?? "ivory"]} ${on ? "ring-1 ring-gold" : linked.has(n.id) ? "" : "opacity-60"}`}>
                {n.label}
              </button>
            );
          })}
        </div>
        <figcaption className="mt-4 border-t border-ivory/10 pt-3 text-sm text-ivory/80" aria-live="polite">
          <span className="font-medium text-gold-soft">{current.label}</span> — {current.note}
          {links.length ? <span className="mt-1 block text-ivory/65">Connects to: {links.join(", ")}</span> : null}
          <span className="mt-1 block text-xs text-ivory/50">Simplified view based on the stack and responsibilities listed on my résumé.</span>
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="flex h-full flex-col" data-arch>
      <div className="relative min-h-[20rem] flex-1">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {edges.map(([a, b]) => {
            const A = byId.get(a)!, B = byId.get(b)!;
            const on = a === sel || b === sel;
            const mx = (A.x + B.x) / 2;
            return (
              <path
                key={`${a}-${b}`}
                data-arch-edge
                d={`M${A.x} ${A.y} C ${mx} ${A.y}, ${mx} ${B.y}, ${B.x} ${B.y}`}
                fill="none"
                stroke={on ? "#DFA94E" : "rgb(244 238 227 / 0.18)"}
                strokeWidth={on ? 1.6 : 1}
                vectorEffect="non-scaling-stroke"
                className="transition-[stroke] duration-300"
              />
            );
          })}
        </svg>
        {nodes.map((n) => {
          const on = n.id === sel;
          const near = linked.has(n.id);
          return (
            <button
              key={n.id}
              type="button"
              data-arch-node
              onClick={() => setSel(n.id)}
              onMouseEnter={() => setSel(n.id)}
              onFocus={() => setSel(n.id)}
              aria-pressed={on}
              className={`absolute w-max max-w-[10.5rem] -translate-x-1/2 -translate-y-1/2 rounded-xl border px-3 py-2 text-center text-[0.78rem] leading-tight backdrop-blur-sm transition-[opacity,box-shadow,border-color] duration-300 sm:text-[0.82rem] ${TONE[n.tone ?? "ivory"]} ${
                on ? "shadow-[0_0_30px_-4px_rgb(223_169_78/.7)] ring-1 ring-gold" : ""
              } ${near ? "opacity-100" : "opacity-45"}`}
              style={{ left: `${n.x}%`, top: `${n.y}%` }}
            >
              {n.label}
            </button>
          );
        })}
      </div>
      <figcaption className="mt-4 min-h-[3.2rem] border-t border-ivory/10 pt-3 text-sm text-ivory/80" aria-live="polite">
        <span className="font-medium text-gold-soft">{current.label}</span> — {current.note}
        <span className="mt-1 block text-xs text-ivory/50">Simplified view based on the stack and responsibilities listed on my résumé.</span>
      </figcaption>
    </figure>
  );
});
