import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Network, ScrollText } from "lucide-react";
import { gsap, useGSAP } from "../motion/gsap";
import { MQ_MOTION } from "../motion/tokens";
import { riseIn, splitReveal } from "../motion/reveals";
import { featuredProjects, moreProjects, type MoreProject, type Project } from "../data/projects";
import { SectionHeading } from "../components/SectionHeading";
import { ArchitectureDiagram } from "./projects/ArchitectureDiagram";
import { CaseStudyDialog, type CaseItem } from "./projects/CaseStudyDialog";
import { Magnetic } from "../components/Magnetic";
import { useDesktop, useReducedMotion } from "../hooks/useMedia";
import { webglAvailable } from "../scene/gl";

const ProjectGallery = lazy(() => import("./projects/ProjectGallery"));
const EXHIBIT_NAMES = [...featuredProjects.map((p) => p.name), "More backend work"];

const HORIZONTAL = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";
const panelSize = "lg:motion-safe:h-[min(80svh,47rem)] lg:motion-safe:w-[min(86vw,82rem)] lg:motion-safe:shrink-0 max-lg:carousel-card max-lg:w-[min(86vw,36rem)] max-lg:shrink-0 max-lg:snap-start";

const ProjectPanel = memo(function ProjectPanel({ p, onOpen }: { p: Project; onOpen: (p: Project) => void }) {
  const desktop = useDesktop();
  const [view, setView] = useState<"story" | "arch">("story");
  const body = useRef<HTMLDivElement>(null);
  const switchTo = (v: "story" | "arch") => {
    if (v === view) return;
    setView(v);
    if (body.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.fromTo(body.current, { autoAlpha: 0, x: v === "arch" ? 24 : -24 }, { autoAlpha: 1, x: 0, duration: 0.55, ease: "power3.out" });
    }
  };
  const showStory = desktop || view === "story";
  const showArch = desktop || view === "arch";
  return (
    <article data-panel aria-labelledby={`p-${p.id}`} className={`relative overflow-hidden rounded-[2rem] border border-ivory/12 bg-[linear-gradient(150deg,rgb(18_41_31/0.82),rgb(8_14_11/0.88))] ${panelSize}`}>
      {/* Phones: a big ghost numeral behind the card's title */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-3 -top-8 font-display text-[9rem] leading-none text-ivory/[0.045] lg:hidden">{p.index}</span>
      <div className="relative grid h-full content-start gap-6 p-6 lg:content-stretch sm:gap-10 sm:p-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-14 lg:p-12">
        {!desktop ? (
          <div>
            <p className="text-[0.8rem] text-gold-soft">{p.index} · {p.kind}</p>
            <h3 id={`p-${p.id}`} className="mt-2 font-display text-[clamp(2.4rem,11vw,3.4rem)] leading-[0.95] text-ivory">{p.name}</h3>
            <p className="mt-2 text-[0.88rem] text-ivory/65">{p.role}{p.duration ? ` · ${p.duration}` : ""}</p>
            <div role="group" aria-label={`${p.name} view`} className="relative mt-5 grid grid-cols-2 rounded-full border border-ivory/12 bg-[rgb(8_14_11/0.5)] p-1 text-sm">
              <span aria-hidden="true" className="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-gold transition-transform duration-500 ease-[var(--ease-out-expo)]" style={{ transform: view === "arch" ? "translateX(100%)" : "none" }} />
              {(["story", "arch"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => switchTo(v)}
                  className={`relative z-10 inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full transition-colors duration-300 ${view === v ? "text-obsidian font-medium" : "text-ivory/75"}`}>
                  {v === "story" ? <ScrollText size={15} aria-hidden="true" /> : <Network size={15} aria-hidden="true" />}
                  {v === "story" ? "Story" : "Architecture"}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div ref={body} className={desktop ? "contents" : "min-w-0"}>
        {showStory ? (
        <div data-panel-copy className="flex min-w-0 flex-col">
          {desktop ? (
            <>
              <p className="text-sm text-gold-soft">{p.index} · {p.kind}</p>
              <h3 id={`p-${p.id}`} className="display-lg mt-3 text-ivory">{p.name}</h3>
              <p className="mt-2 text-[0.95rem] text-ivory/70">{p.role}{p.duration ? ` · ${p.duration}` : ""}</p>
            </>
          ) : null}
          <p className="text-[1rem] leading-relaxed text-ivory/85 lg:mt-6 lg:text-[1.02rem]">{p.overview}</p>
          <dl className="mt-5 space-y-4 text-[0.95rem] leading-relaxed">
            <div className="max-lg:hidden [@media(min-width:1024px)_and_(max-height:820px)]:hidden">
              <dt className="text-sage-2">Problem</dt>
              <dd className="mt-0.5 text-ivory/75">{p.problem}</dd>
            </div>
            <div>
              <dt className="text-sage-2">Solution</dt>
              <dd className="mt-0.5 text-ivory/75">{p.solution}</dd>
            </div>
          </dl>
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Technology stack">
            {p.stack.map((s) => <li key={s} className="chip">{s}</li>)}
          </ul>
          <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-7 lg:pt-8">
            <Magnetic>
              <button type="button" onClick={() => onOpen(p)} className="btn btn-gold">
                <span data-magnetic-inner className="inline-flex items-center gap-2"><BookOpen size={17} aria-hidden="true" /> Read case study</span>
              </button>
            </Magnetic>
            {p.links.slice(0, 1).map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="link-underline inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ivory/85">
                {l.label} <ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only">(YouTube, opens in a new tab)</span>
              </a>
            ))}
          </div>
        </div>
        ) : null}
        {showArch ? (
        <div data-panel-visual className="min-w-0 rounded-[1.5rem] sm:min-h-[22rem] border border-ivory/10 bg-[rgb(8_14_11/0.55)] p-4 sm:p-6"
          style={{ backgroundImage: "radial-gradient(rgb(244 238 227 / 0.06) 1px, transparent 1px)", backgroundSize: "20px 20px" }}>
          <p className="mb-2 text-xs text-ivory/55">Architecture · select a part</p>
          <ArchitectureDiagram project={p} />
        </div>
        ) : null}
        </div>
      </div>
    </article>
  );
});

function MorePanel({ onOpen }: { onOpen: (p: MoreProject) => void }) {
  return (
    <article data-panel aria-labelledby="more-title" className={`relative rounded-[2rem] border border-ivory/12 bg-[rgb(8_14_11/0.7)] p-6 sm:p-10 lg:p-12 ${panelSize}`}>
      <h3 id="more-title" className="display-md text-ivory">More backend work</h3>
      <p className="mt-3 max-w-[40rem] text-ivory/75">Six more projects from the résumé, across e-commerce, finance, billing, payments and real-time apps.</p>
      <ul className="mt-8 grid gap-x-10 sm:grid-cols-2">
        {moreProjects.map((m) => (
          <li key={m.name} className="border-t border-ivory/10">
            <button type="button" onClick={() => onOpen(m)} className="group flex w-full items-start justify-between gap-4 py-4 text-left">
              <span>
                <span className="block font-display text-[1.3rem] leading-tight sm:text-[1.45rem] text-ivory transition-colors group-hover:text-gold-soft">{m.name}</span>
                <span className="mt-1 block text-sm text-ivory/60">{m.stack.join(", ")}</span>
              </span>
              <ArrowUpRight size={18} className="mt-1.5 shrink-0 text-ivory/50 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold" aria-hidden="true" />
              <span className="sr-only">Open details</span>
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function Projects() {
  const root = useRef<HTMLElement>(null);
  const [item, setItem] = useState<CaseItem | null>(null);
  const openFeatured = useCallback((project: Project) => setItem({ type: "featured", project }), []);
  const openMore = useCallback((project: MoreProject) => setItem({ type: "more", project }), []);
  const close = useCallback(() => setItem(null), []);
  const desktop = useDesktop();
  const reduced = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const count = featuredProjects.length + 1;
  // Desktop with motion and WebGL walks through a 3D gallery; everything else keeps the panels.
  const gallery = desktop && !reduced && webglAvailable();
  const renderDetail = useCallback((i: number) => (
    i < featuredProjects.length ? <ProjectPanel p={featuredProjects[i]} onOpen={openFeatured} /> : <MorePanel onOpen={openMore} />
  ), [openFeatured, openMore]);

  const goTo = useCallback((i: number) => {
    const el = track.current;
    const card = el?.querySelectorAll<HTMLElement>("[data-panel]")[Math.max(0, Math.min(count - 1, i))];
    if (!el || !card) return;
    el.scrollTo({ left: card.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft), behavior: reduced ? "auto" : "smooth" });
  }, [count, reduced]);

  // Carousel: track the current card, and give off-centre cards depth (scale + dim) as they slide.
  useEffect(() => {
    const el = track.current;
    if (!el || desktop || gallery) return;
    const cards = [...el.querySelectorAll<HTMLElement>("[data-panel]")];
    let raf = 0;
    const update = () => {
      raf = 0;
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0, bestD = Infinity;
      cards.forEach((c, i) => {
        const center = c.offsetLeft - el.offsetLeft + c.offsetWidth / 2;
        const d = (center - mid) / c.offsetWidth;
        if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
        if (!reduced) c.style.setProperty("--d", String(Math.min(1, Math.abs(d))));
      });
      // At the very end, the last card can't reach the centre.
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) best = cards.length - 1;
      setIdx(best);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
      cards.forEach((c) => c.style.removeProperty("--d"));
    };
  }, [desktop, reduced, gallery]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ_MOTION, () => {
        splitReveal(root.current!);
        riseIn(root.current!);
      });

      mm.add(HORIZONTAL, () => {
        const wrap = root.current!.querySelector<HTMLElement>("[data-hwrap]");
        if (!wrap) return;
        const track = root.current!.querySelector<HTMLElement>("[data-track]")!;
        const bar = root.current!.querySelector<HTMLElement>("[data-hbar]")!;
        const counter = root.current!.querySelector<HTMLElement>("[data-hcount]")!;
        const panels = gsap.utils.toArray<HTMLElement>("[data-panel]", track);
        const distance = () => track.scrollWidth - window.innerWidth;

        const scrollTween = gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: wrap,
            pin: true,
            scrub: 1,
            start: "top top",
            end: () => `+=${distance()}`,
            invalidateOnRefresh: true,
            anticipatePin: 1,
            onUpdate: (s) => {
              bar.style.transform = `scaleX(${s.progress})`;
              const i = Math.min(panels.length, Math.round(s.progress * (panels.length - 1)) + 1);
              counter.textContent = String(i).padStart(2, "0");
            },
          },
        });

        // Each panel: a curtain reveal and a counter-moving numeral as it crosses the frame.
        panels.forEach((panel, i) => {
          if (i > 0) gsap.fromTo(panel, { clipPath: "inset(6% 4% 6% 18% round 2rem)", autoAlpha: 0.4 }, {
            clipPath: "inset(0% 0% 0% 0% round 2rem)", autoAlpha: 1, ease: "none",
            scrollTrigger: { trigger: panel, containerAnimation: scrollTween, start: "left 95%", end: "left 40%", scrub: true },
          });
          const nodes = panel.querySelectorAll("[data-arch-node]");
          if (nodes.length) {
            // The first panel is already in frame when pinning starts, so it keys off the wrapper instead.
            const st = i === 0
              ? { trigger: wrap, start: "top 55%", toggleActions: "play none none reverse" }
              : { trigger: panel, containerAnimation: scrollTween, start: "left 72%", toggleActions: "play none none reverse" };
            gsap.timeline({ scrollTrigger: st })
              .fromTo(panel.querySelectorAll("[data-arch-edge]"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, stagger: 0.04, ease: "power2.out" })
              .fromTo(nodes, { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.6, stagger: 0.06, ease: "back.out(2)", clearProps: "opacity,visibility" }, 0.1);
          }
        });
      });

      // Phones/tablets: the carousel deals its cards in from the right.
      mm.add("(max-width: 1023px) and (prefers-reduced-motion: no-preference)", () => {
        if (!root.current!.querySelector("[data-hwrap]")) return;
        gsap.fromTo("[data-panel]", { x: 120, autoAlpha: 0, rotationY: -12, transformPerspective: 1000 }, {
          x: 0, autoAlpha: 1, rotationY: 0, duration: 1.1, stagger: 0.12, ease: "power3.out",
          scrollTrigger: { trigger: "[data-hwrap]", start: "top 80%", once: true },
        });
        gsap.fromTo("[data-carousel-ui]", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.8, delay: 0.5, ease: "power3.out", scrollTrigger: { trigger: "[data-hwrap]", start: "top 80%", once: true } });
      });
    },
    { scope: root, dependencies: [gallery], revertOnUpdate: true },
  );

  return (
    <section id="projects" ref={root} tabIndex={-1} aria-labelledby="projects-title" className="relative z-[2] pt-[clamp(6rem,12vw,10rem)] outline-none">
      <div className="shell">
        <SectionHeading index="04" label="Featured projects" id="projects-title">
          Selected work, drawn as systems.
        </SectionHeading>
        <p data-rise className="lede mt-6">
          Three long-form projects with interactive architecture views, then six more from the résumé.
          <span className="hidden lg:motion-safe:inline"> {gallery ? "Keep scrolling to walk through the gallery, and open any exhibit." : "Keep scrolling to move through them."}</span>
          <span className="lg:hidden"> Swipe through them.</span>
        </p>
      </div>

      {gallery ? (
        <Suspense fallback={<div className="mt-10 h-[100svh]" />}>
          <ProjectGallery names={EXHIBIT_NAMES} renderDetail={renderDetail} />
        </Suspense>
      ) : (
      <div data-hwrap className="relative mt-10 lg:mt-16 lg:motion-safe:mt-10 lg:motion-safe:h-[100svh] lg:motion-safe:overflow-hidden">
        <div data-track ref={track} tabIndex={desktop ? undefined : 0} aria-label={desktop ? undefined : "Projects carousel, scroll sideways"}
          className="snap-track flex gap-4 px-[var(--gutter)] max-lg:snap-x max-lg:snap-mandatory max-lg:scroll-px-[var(--gutter)] max-lg:overflow-x-auto max-lg:pb-6 max-lg:pt-2 max-lg:outline-none lg:flex-col lg:gap-8 lg:pb-[clamp(6rem,12vw,10rem)] lg:motion-safe:h-full lg:motion-safe:w-max lg:motion-safe:flex-row lg:motion-safe:items-center lg:motion-safe:gap-10 lg:motion-safe:pb-0"
          style={{ perspective: "1200px" }}>
          {featuredProjects.map((p) => <ProjectPanel key={p.id} p={p} onOpen={openFeatured} />)}
          <MorePanel onOpen={openMore} />
        </div>

        {/* Carousel controls (phones/tablets) */}
        {!desktop ? (
          <div data-carousel-ui className="shell flex items-center gap-4 pb-[clamp(5rem,12vw,8rem)] pt-2">
            <p className="w-14 font-display text-xl text-ivory" aria-live="polite">
              <span className="text-gold-soft">{String(idx + 1).padStart(2, "0")}</span><span className="text-ivory/40"> / {String(count).padStart(2, "0")}</span>
            </p>
            <div className="flex flex-1 items-center gap-1.5">
              {Array.from({ length: count }, (_, i) => (
                <button key={i} type="button" onClick={() => goTo(i)} aria-label={`Go to project ${i + 1}`} aria-current={i === idx ? "true" : undefined}
                  className="group relative flex h-10 flex-1 items-center">
                  <span className={`h-[3px] w-full rounded-full transition-colors duration-500 ${i === idx ? "bg-gold shadow-[0_0_10px_rgb(223_169_78/.7)]" : i < idx ? "bg-gold/45" : "bg-ivory/15"}`} />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => goTo(idx - 1)} disabled={idx === 0} aria-label="Previous project" className="grid h-11 w-11 place-items-center rounded-full border border-ivory/20 text-ivory transition-opacity disabled:opacity-30"><ArrowLeft size={18} aria-hidden="true" /></button>
              <button type="button" onClick={() => goTo(idx + 1)} disabled={idx === count - 1} aria-label="Next project" className="grid h-11 w-11 place-items-center rounded-full border border-gold/60 bg-[rgb(223_169_78/0.12)] text-ivory transition-opacity disabled:opacity-30"><ArrowRight size={18} aria-hidden="true" /></button>
            </div>
          </div>
        ) : null}
        <div className="absolute bottom-7 left-[var(--gutter)] hidden items-center gap-4 text-sm text-ivory/70 lg:motion-safe:flex" aria-hidden="true">
          <span><span data-hcount className="text-gold-soft">01</span> / {String(featuredProjects.length + 1).padStart(2, "0")}</span>
          <span className="relative h-px w-48 bg-ivory/15">
            <span data-hbar className="absolute inset-0 origin-left scale-x-0 bg-gold" />
          </span>
        </div>
      </div>
      )}

      <CaseStudyDialog item={item} onClose={close} />
    </section>
  );
}
