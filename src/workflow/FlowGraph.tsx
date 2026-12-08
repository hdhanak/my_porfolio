import { memo, type RefObject } from "react";
import type { FlowNode } from "./flows";
import { flowIcons } from "./icons";
import type { Point, RunState } from "./useFlowRunner";

type Props = {
  nodes: FlowNode[];
  layout: Point[];
  run: RunState;
  selected: string | null;
  onSelect: (id: string) => void;
  graphRef: RefObject<HTMLDivElement | null>;
  size: "compact" | "full";
  label: string;
};

function nodeStatus(i: number, run: RunState) {
  if (run.active === i) return "active";
  if (i <= run.done) return "done";
  return "idle";
}

/**
 * Nodes are real buttons laid over an SVG of edges, both positioned in percent
 * of the same box so the graph scales with its container.
 */
export const FlowGraph = memo(function FlowGraph({ nodes, layout, run, selected, onSelect, graphRef, size, label }: Props) {
  const compact = size === "compact";
  return (
    <div ref={graphRef} className="relative h-full w-full" role="group" aria-label={label}>
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`edge-${size}`} x1="0" x2="1">
            <stop offset="0" stopColor="#DFA94E" stopOpacity="0.9" />
            <stop offset="1" stopColor="#F4EEE3" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        {layout.slice(0, -1).map((p, i) => {
          const q = layout[i + 1];
          const lit = i < run.done || (i === run.done && run.status !== "idle");
          const flowing = run.status === "running" && i === run.done && run.active === i;
          return (
            <g key={i}>
              <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="rgb(244 238 227 / 0.16)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              <line
                x1={p.x} y1={p.y} x2={q.x} y2={q.y}
                stroke={`url(#edge-${size})`}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
                className={flowing ? "edge-active" : ""}
                style={{ opacity: lit ? 1 : 0, transition: "opacity .4s" }}
              />
            </g>
          );
        })}
      </svg>

      {/* Data particles: positioned by the runner in px from the box origin */}
      {[0, 1, 2].map((j) => (
        <span
          key={j}
          data-particle
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 -ml-[5px] -mt-[5px] h-[10px] w-[10px] rounded-full opacity-0"
          style={{ background: "radial-gradient(circle, #fff6df 0%, #f0c77e 40%, rgb(223 169 78 / 0) 72%)", boxShadow: "0 0 18px 6px rgb(223 169 78 / .45)" }}
        />
      ))}

      {nodes.map((n, i) => {
        const Icon = flowIcons[n.icon];
        const st = nodeStatus(i, run);
        const isSel = selected === n.id;
        const skipped = n.skipped && i <= run.done;
        return (
          <button
            key={n.id}
            type="button"
            onClick={() => onSelect(n.id)}
            aria-pressed={isSel}
            aria-label={`${n.title}${n.subtitle ? `, ${n.subtitle}` : ""}. Step ${i + 1} of ${nodes.length}${st === "active" ? ", running" : st === "done" ? (skipped ? ", skipped" : ", done") : ""}. Show details`}
            className={[
              "group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2.5 rounded-2xl border text-left transition-[border-color,background-color,box-shadow,opacity] duration-300",
              compact ? "min-h-[44px] w-[44%] px-2.5 py-2" : "min-h-[56px] w-[min(46%,12rem)] px-3 py-2.5 md:w-[min(27%,12.5rem)]",
              st === "active"
                ? "border-gold bg-[rgb(223_169_78/0.16)] shadow-[0_0_0_1px_rgb(223_169_78/.4),0_0_34px_-4px_rgb(223_169_78/.65)]"
                : st === "done"
                  ? skipped
                    ? "border-[rgb(244_238_227/0.12)] bg-[rgb(8_14_11/0.5)] opacity-60"
                    : "border-[rgb(223_169_78/0.45)] bg-[rgb(18_41_31/0.7)]"
                  : "border-[rgb(244_238_227/0.16)] bg-[rgb(8_14_11/0.55)] hover:border-[rgb(244_238_227/0.4)]",
              isSel ? "ring-1 ring-ivory/70" : "",
            ].join(" ")}
            style={{ left: `${layout[i].x}%`, top: `${layout[i].y}%` }}
          >
            <span
              className={[
                "relative grid shrink-0 place-items-center rounded-xl",
                compact ? "h-7 w-7" : "h-9 w-9",
                st === "idle" ? "bg-[rgb(244_238_227/0.06)] text-ivory/80" : "bg-[rgb(223_169_78/0.18)] text-gold-soft",
              ].join(" ")}
            >
              {st === "active" ? (
                <span className="absolute inset-0 rounded-xl border border-gold" style={{ animation: "pulse-ring 1.1s ease-out infinite" }} />
              ) : null}
              <Icon size={compact ? 15 : 18} strokeWidth={1.6} />
            </span>
            <span className="min-w-0">
              <span className={`block font-medium text-ivory ${compact ? "text-[0.78rem] leading-tight" : "text-[0.86rem] leading-snug"}`}>{n.title}</span>
              {n.subtitle ? (
                <span className={`block truncate text-ivory/60 ${compact ? "text-[0.7rem]" : "text-[0.75rem]"}`}>
                  {skipped ? "Skipped" : n.subtitle}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
});
