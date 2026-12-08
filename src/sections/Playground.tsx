import { useRef, useState, type KeyboardEvent } from "react";
import { FlaskConical } from "lucide-react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { riseIn, splitReveal } from "../motion/reveals";
import { playgroundFlows } from "../workflow/flows";
import { FlowSimulator } from "../workflow/FlowSimulator";
import { SectionHeading } from "../components/SectionHeading";

export function Playground() {
  const root = useRef<HTMLElement>(null);
  const [tab, setTab] = useState(playgroundFlows[0].id);
  const flow = playgroundFlows.find((f) => f.id === tab)!;
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = playgroundFlows.findIndex((f) => f.id === tab);
    const n = playgroundFlows.length;
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % n;
    if (e.key === "ArrowLeft") next = (i - 1 + n) % n;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    setTab(playgroundFlows[next].id);
    tabs.current[next]?.focus();
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ_MOTION, () => {
        splitReveal(root.current!);
        riseIn(root.current!);
        // Phones: the console is far taller than the screen, so it rises and un-blurs instead of tilting.
        if (window.matchMedia("(max-width: 1023px)").matches) {
          gsap.fromTo("[data-console]", { y: 60, autoAlpha: 0, scale: 0.96 }, { y: 0, autoAlpha: 1, scale: 1, duration: 1, ease: "power3.out", scrollTrigger: { trigger: "[data-console]", start: "top 88%", once: true } });
          return;
        }
        // The console tilts up into place, like a screen being raised.
        gsap.fromTo("[data-console]", { rotationX: 22, yPercent: 8, scale: 0.94, transformPerspective: 1400, transformOrigin: "50% 100%" }, {
          rotationX: 0, yPercent: 0, scale: 1, ease: "none",
          scrollTrigger: { trigger: "[data-console]", start: "top 95%", end: "top 35%", scrub: 1 },
        });
      });
    },
    { scope: root },
  );

  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo("[data-tabpanel] > *", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out" });
  }, { scope: root, dependencies: [tab] });

  return (
    <section id="playground" ref={root} tabIndex={-1} aria-labelledby="play-title" className="relative z-[2] py-[clamp(6rem,12vw,10rem)] outline-none">
      <div className="shell">
        <SectionHeading index="06" label="AI & automation playground" id="play-title">
          Run the agents yourself.
        </SectionHeading>
        <p data-rise className="lede mt-6">
          Frontend simulations of the kind of systems I build. Three are modelled on production agents from the Syngentix platform; the receptionist is a concept flow. All responses are scripted and run in your browser.
        </p>

        <div data-console className="glass mt-10 -mx-2 rounded-[1.75rem] p-4 sm:mx-0 sm:mt-14 sm:rounded-[2rem] sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div role="tablist" aria-label="Simulations" onKeyDown={onKey} className="snap-track -mx-1 flex max-w-full snap-x gap-1 overflow-x-auto px-1 pb-1">
              {playgroundFlows.map((f, i) => {
                const on = f.id === tab;
                return (
                  <button
                    key={f.id}
                    ref={(el) => { tabs.current[i] = el; }}
                    role="tab"
                    id={`tab-${f.id}`}
                    aria-selected={on}
                    aria-controls={`panel-${f.id}`}
                    tabIndex={on ? 0 : -1}
                    onClick={() => setTab(f.id)}
                    className={`min-h-[44px] shrink-0 snap-start whitespace-nowrap rounded-full border px-4 text-sm transition-colors ${on ? "border-gold bg-[rgb(223_169_78/0.15)] text-ivory" : "border-transparent text-ivory/70 hover:text-ivory"}`}
                  >
                    {f.tab}
                  </button>
                );
              })}
            </div>
            <p className="inline-flex items-center gap-2 rounded-full border border-sage/50 px-3 py-1.5 text-xs text-sage-2">
              <FlaskConical size={14} aria-hidden="true" /> Simulation, not a live system
            </p>
          </div>

          <div id={`panel-${flow.id}`} role="tabpanel" aria-labelledby={`tab-${flow.id}`} data-tabpanel className="mt-8">
            <div>
              <h3 className="display-md text-ivory">{flow.title}</h3>
              <p className="mt-2 max-w-[48rem] text-ivory/75">{flow.description}</p>
            </div>
            <div className="mt-8">
              <FlowSimulator key={flow.id} flow={flow} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
