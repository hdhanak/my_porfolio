import { useCallback, useMemo, useRef, useState } from "react";
import { ArrowUpRight, CircleCheck, Mic, Play, RotateCcw } from "lucide-react";
import type { Flow } from "./flows";
import { FlowGraph } from "./FlowGraph";
import { useFlowRunner, type Point } from "./useFlowRunner";
import { useMediaQuery, useReducedMotion } from "../hooks/useMedia";
import { WhatsAppIcon } from "../components/BrandIcons";
import { flowIcons } from "./icons";
import { lenisRef } from "../motion/lenis";

function rowLayout(n: number): Point[] {
  return Array.from({ length: n }, (_, i) => ({ x: 12 + (i * 76) / (n - 1), y: 50 + (i % 2 ? 22 : -22) }));
}
function columnLayout(n: number): Point[] {
  return Array.from({ length: n }, (_, i) => ({ x: i % 2 ? 62 : 38, y: 6 + (i * 88) / (n - 1) }));
}

/** Full-size simulator used in the playground. Remount (key) per flow. */
export function FlowSimulator({ flow }: { flow: Flow }) {
  const reduced = useReducedMotion();
  const wide = useMediaQuery("(min-width: 768px)");
  const [scenarioId, setScenarioId] = useState(flow.scenarios[0].id);
  const [selected, setSelected] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const graph = useRef<HTMLDivElement>(null);
  const scenario = useMemo(() => flow.scenarios.find((s) => s.id === scenarioId)!, [flow, scenarioId]);
  const n = scenario.nodes.length;
  const layout = useMemo(() => (wide ? rowLayout(n) : columnLayout(n)), [wide, n]);
  const { state, start, reset } = useFlowRunner({ scope: root, graph, layout, reduced });

  const choose = useCallback((id: string) => { reset(); setSelected(null); setScenarioId(id); }, [reset]);
  const onSelect = useCallback((id: string) => setSelected((cur) => (cur === id ? null : id)), []);

  // Inspector shows the user's selection, else the node currently running.
  const shownIndex = selected ? scenario.nodes.findIndex((x) => x.id === selected) : state.active;
  const shown = shownIndex >= 0 ? scenario.nodes[shownIndex] : null;
  const ShownIcon = shown ? flowIcons[shown.icon] : null;

  return (
    <div ref={root} className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-10">
      <div className="flex flex-col">
        <fieldset>
          <legend className="text-sm font-medium text-ivory/80">Sample input</legend>
          <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Sample input">
            {flow.scenarios.map((s) => {
              const on = s.id === scenarioId;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => choose(s.id)}
                  className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 py-2.5 text-left text-sm transition-colors ${
                    on ? "border-gold/70 bg-[rgb(223_169_78/0.12)] text-ivory" : "border-ivory/15 text-ivory/75 hover:border-ivory/35"
                  }`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${on ? "bg-gold text-obsidian" : "bg-ivory/8 text-ivory/70"}`}>
                    {s.channel === "WhatsApp" ? <WhatsAppIcon size={15} /> : s.channel === "Voice call" ? <Mic size={15} aria-hidden="true" /> : <span className="text-xs font-semibold" aria-hidden="true">{flow.scenarios.indexOf(s) + 1}</span>}
                  </span>
                  <span>
                    <span className="block font-medium">{s.label}</span>
                    <span className="block text-xs text-ivory/60">{s.channel}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <figure className="mt-5">
          <figcaption className="text-xs text-sage-2">{scenario.from}</figcaption>
          <blockquote className="mt-1.5 rounded-2xl rounded-tl-sm border border-ivory/10 bg-[rgb(8_14_11/0.6)] px-4 py-3 text-[0.95rem] leading-snug text-ivory/90">
            {scenario.message}
          </blockquote>
        </figure>

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={() => {
            setSelected(null);
            start();
            // Phones: the graph sits below the controls, so bring it into view as the run begins.
            const g = graph.current;
            if (!wide && g) {
              if (lenisRef.current) lenisRef.current.scrollTo(g, { offset: -96, duration: 1 });
              else g.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
            }
          }} disabled={state.status === "running"} className="btn btn-solid flex-1 disabled:cursor-wait disabled:opacity-70">
            {state.status === "done" ? <RotateCcw size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
            {state.status === "running" ? "Running…" : state.status === "done" ? "Replay" : "Run simulation"}
          </button>
          <button type="button" onClick={() => { reset(); setSelected(null); }} className="btn btn-ghost">Reset</button>
        </div>
        <p className="sr-only" aria-live="polite">
          {state.status === "running" && state.active >= 0 ? `Running ${scenario.nodes[state.active].title}` : state.status === "done" ? scenario.result.title : ""}
        </p>
      </div>

      <div className="min-w-0">
        <div className="relative rounded-[1.75rem] border border-ivory/10 bg-[radial-gradient(ellipse_at_center,rgb(18_41_31/0.65),rgb(8_14_11/0.4))] p-3"
          style={{ backgroundImage: "radial-gradient(rgb(244 238 227 / 0.07) 1px, transparent 1px)", backgroundSize: "22px 22px" }}>
          <div className={wide ? "h-[280px]" : ""} style={wide ? undefined : { height: `${n * 84}px` }}>
            <FlowGraph nodes={scenario.nodes} layout={layout} run={state} selected={selected} onSelect={onSelect} graphRef={graph} size="full" label={`${flow.title} workflow`} />
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
          <div className="min-h-[9.5rem] rounded-2xl border border-ivory/10 bg-[rgb(8_14_11/0.55)] p-5" aria-live="polite">
            {shown && ShownIcon ? (
              <>
                <div className="flex items-center gap-2.5">
                  <ShownIcon size={18} className="text-gold" strokeWidth={1.6} />
                  <h4 className="font-display text-2xl leading-none text-ivory">{shown.title}</h4>
                  <span className="ml-auto text-xs text-ivory/55">Step {shownIndex + 1} of {n}</span>
                </div>
                <p className="mt-2 text-sm text-ivory/75">{shown.detail.what}</p>
                <dl className="mt-3 grid gap-3 text-[0.82rem] sm:grid-cols-2">
                  <div><dt className="text-sage-2">Input</dt><dd className="mt-0.5 whitespace-pre-line break-words text-ivory/85">{shown.detail.input}</dd></div>
                  <div><dt className="text-sage-2">Output</dt><dd className="mt-0.5 whitespace-pre-line break-words text-gold-soft">{shown.detail.output}</dd></div>
                </dl>
              </>
            ) : (
              <p className="text-sm text-ivory/65">Run the simulation, or select any node to see what it does, what it receives and what it passes on.</p>
            )}
          </div>
          <div className={`rounded-2xl border p-5 transition-colors duration-500 ${state.status === "done" ? "border-gold/60 bg-[rgb(223_169_78/0.1)]" : "border-ivory/10 bg-[rgb(8_14_11/0.35)]"}`}>
            <div className="flex items-center gap-2">
              <CircleCheck size={18} className={state.status === "done" ? "text-gold" : "text-ivory/35"} aria-hidden="true" />
              <h4 className="text-sm font-semibold text-ivory">{state.status === "done" ? scenario.result.title : "Result"}</h4>
            </div>
            {state.status === "done" ? (
              <ul className="mt-2 space-y-1 text-[0.85rem] text-ivory/85">
                {scenario.result.lines.map((l) => <li key={l}>{l}</li>)}
              </ul>
            ) : (
              <p className="mt-2 text-[0.85rem] text-ivory/55">Appears when the run finishes.</p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.8rem] text-ivory/60">
          <p>{flow.disclaimer}</p>
          {flow.demo ? (
            <a href={flow.demo.href} target="_blank" rel="noreferrer" className="link-underline inline-flex items-center gap-1 text-gold-soft">
              {flow.demo.label} <ArrowUpRight size={14} aria-hidden="true" /><span className="sr-only">(opens YouTube in a new tab)</span>
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
