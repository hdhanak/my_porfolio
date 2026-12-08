import { useCallback, useMemo, useRef, useState } from "react";
import { Play, RotateCcw, Sparkles, X, CircleCheck } from "lucide-react";
import { receptionistFlow } from "./flows";
import { FlowGraph } from "./FlowGraph";
import { useFlowRunner, type Point } from "./useFlowRunner";
import { useReducedMotion } from "../hooks/useMedia";
import { WhatsAppIcon } from "../components/BrandIcons";
import { Mic } from "lucide-react";

const SNAKE: Point[] = [
  { x: 25, y: 13 }, { x: 75, y: 13 },
  { x: 75, y: 50 }, { x: 25, y: 50 },
  { x: 25, y: 87 }, { x: 75, y: 87 },
];

/** Compact, fully interactive AI-receptionist simulation shown on the hero glass panel. */
export function WorkflowPanel() {
  const flow = receptionistFlow;
  const reduced = useReducedMotion();
  const [scenarioId, setScenarioId] = useState(flow.scenarios[0].id);
  const [selected, setSelected] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const graph = useRef<HTMLDivElement>(null);
  const scenario = useMemo(() => flow.scenarios.find((s) => s.id === scenarioId)!, [flow, scenarioId]);
  const { state, start, reset } = useFlowRunner({ scope: root, graph, layout: SNAKE, reduced });

  const choose = useCallback((id: string) => {
    reset();
    setSelected(null);
    setScenarioId(id);
  }, [reset]);

  const onSelect = useCallback((id: string) => setSelected((cur) => (cur === id ? null : id)), []);

  const activeNode = state.active >= 0 ? scenario.nodes[state.active] : null;
  const selNode = selected ? scenario.nodes.find((n) => n.id === selected) ?? null : null;
  const status =
    state.status === "running" && activeNode
      ? `${activeNode.title}: ${activeNode.detail.output.split("\n")[0]}`
      : state.status === "done"
        ? `${scenario.result.title}. Select any step to inspect it.`
        : "Choose a request, then run the agent.";

  return (
    <div ref={root} className="relative flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sparkles size={20} className="text-gold" strokeWidth={1.5} aria-hidden="true" />
          <h2 className="font-display text-[1.65rem] leading-none text-ivory">AI Agent</h2>
        </div>
        <span className="rounded-full border border-[rgb(223_169_78/0.45)] px-2.5 py-1 text-[0.68rem] font-medium tracking-wide text-gold-soft">
          Interactive simulation
        </span>
      </div>
      <p className="mt-1.5 text-[0.8rem] text-ivory/65">AI receptionist · scripted, runs in your browser</p>

      <div className="mt-4 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Sample customer request">
        {flow.scenarios.map((s) => {
          const on = s.id === scenarioId;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(s.id)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[0.72rem] leading-tight transition-colors ${
                on ? "border-gold/70 bg-[rgb(223_169_78/0.14)] text-ivory" : "border-ivory/15 text-ivory/70 hover:border-ivory/35"
              }`}
            >
              {s.channel === "WhatsApp" ? <WhatsAppIcon size={13} /> : <Mic size={13} aria-hidden="true" />}
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      <p className="mt-3 rounded-xl rounded-tl-sm border border-ivory/10 bg-[rgb(8_14_11/0.55)] px-3 py-2 text-[0.8rem] leading-snug text-ivory/85">
        <span className="sr-only">Customer says: </span>“{scenario.message}”
      </p>

      <div className="relative mt-3 h-[210px]">
        <FlowGraph
          nodes={scenario.nodes}
          layout={SNAKE}
          run={state}
          selected={selected}
          onSelect={onSelect}
          graphRef={graph}
          size="compact"
          label="AI receptionist workflow"
        />
      </div>

      <p className="mt-3 min-h-[2.6em] text-[0.78rem] leading-snug text-ivory/75" aria-live="polite">{status}</p>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => { setSelected(null); start(); }}
          disabled={state.status === "running"}
          className="btn btn-solid min-h-[44px] flex-1 px-4 text-[0.86rem] disabled:cursor-wait disabled:opacity-70"
        >
          {state.status === "done" ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {state.status === "running" ? "Running…" : state.status === "done" ? "Replay" : "Run the agent"}
        </button>
        <button type="button" onClick={() => { reset(); setSelected(null); }} className="btn btn-ghost min-h-[44px] px-4 text-[0.86rem]">
          Reset
        </button>
      </div>

      {/* Inspector / confirmation sheet */}
      {selNode ? (
        <div className="absolute inset-x-3 bottom-3 z-30 rounded-2xl border border-gold/40 bg-[rgb(8_14_11/0.94)] p-4 shadow-2xl" role="region" aria-label={`${selNode.title} details`}>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-xl leading-tight text-ivory">{selNode.title}</h3>
            <button type="button" onClick={() => setSelected(null)} className="-m-2 grid h-11 w-11 place-items-center rounded-full text-ivory/70 hover:text-ivory" aria-label="Close details">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-[0.8rem] leading-snug text-ivory/75">{selNode.detail.what}</p>
          <dl className="mt-3 space-y-2 text-[0.74rem]">
            <div><dt className="text-sage-2">Input</dt><dd className="whitespace-pre-line text-ivory/85">{selNode.detail.input}</dd></div>
            <div><dt className="text-sage-2">Output</dt><dd className="whitespace-pre-line text-gold-soft">{selNode.detail.output}</dd></div>
          </dl>
        </div>
      ) : state.status === "done" ? (
        <div className="absolute inset-x-3 bottom-[4.6rem] z-30 flex items-center gap-3 rounded-2xl border border-gold/50 bg-[rgb(18_41_31/0.95)] p-3.5 shadow-2xl">
          <CircleCheck size={26} className="shrink-0 text-gold" strokeWidth={1.5} aria-hidden="true" />
          <div className="min-w-0 text-[0.78rem] leading-snug">
            <p className="font-semibold text-ivory">{scenario.result.title}</p>
            <p className="text-ivory/75">{scenario.result.lines.join(" · ")}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
