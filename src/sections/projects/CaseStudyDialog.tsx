import { useEffect, useRef } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { gsap } from "../../motion/gsap";
import { lenisRef } from "../../motion/lenis";
import type { MoreProject, Project } from "../../data/projects";

export type CaseItem = { type: "featured"; project: Project } | { type: "more"; project: MoreProject };

/** Native <dialog>: focus trap, Escape and top-layer for free. */
export function CaseStudyDialog({ item, onClose }: { item: CaseItem | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (item && !d.open) {
      d.showModal();
      lenisRef.current?.stop();
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.fromTo(d, { autoAlpha: 0, y: 40, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: "expo.out" });
      }
    }
    if (!item && d.open) d.close();
  }, [item]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onDialogClose = () => { lenisRef.current?.start(); onClose(); };
    d.addEventListener("close", onDialogClose);
    return () => d.removeEventListener("close", onDialogClose);
  }, [onClose]);

  const p = item?.project;
  const featured = item?.type === "featured" ? item.project : null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="case-title"
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      className="m-auto max-h-[min(88svh,56rem)] w-[min(92vw,52rem)] overflow-hidden rounded-[2rem] border border-gold/30 bg-[#0b1611] p-0 text-ivory shadow-[0_40px_120px_-20px_rgb(0_0_0/.9)] backdrop:bg-[rgb(4_8_6/0.78)] backdrop:backdrop-blur-sm"
    >
      {p ? (
        <div className="max-h-[min(88svh,56rem)] overflow-y-auto overscroll-contain p-7 sm:p-10" data-lenis-prevent>
          <div className="flex items-start justify-between gap-6">
            <div>
              {featured ? <p className="text-sm text-gold-soft">{featured.kind}</p> : null}
              <h2 id="case-title" className="display-md mt-2">{p.name}</h2>
              <p className="mt-2 text-ivory/75">{p.role}{p.duration ? ` · ${p.duration}` : ""}</p>
            </div>
            <button type="button" onClick={() => ref.current?.close()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ivory/20 hover:border-gold" aria-label="Close case study">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {featured ? (
            <dl className="mt-8 grid gap-6 sm:grid-cols-2">
              <div><dt className="text-sm text-sage-2">Overview</dt><dd className="mt-1.5 text-ivory/85">{featured.overview}</dd></div>
              <div><dt className="text-sm text-sage-2">The problem</dt><dd className="mt-1.5 text-ivory/85">{featured.problem}</dd></div>
              <div className="sm:col-span-2"><dt className="text-sm text-sage-2">Technical solution</dt><dd className="mt-1.5 text-ivory/85">{featured.solution}</dd></div>
            </dl>
          ) : null}

          <h3 className="mt-9 text-sm font-medium text-ivory/80">{featured ? "My responsibilities" : "What I did"}</h3>
          <ul className="mt-3 space-y-3 border-l border-gold/35 pl-5">
            {(featured ? featured.responsibilities : (p as MoreProject).points).map((r) => (
              <li key={r} className="leading-relaxed text-ivory/85">{r}</li>
            ))}
          </ul>

          {featured?.agents ? (
            <>
              <h3 className="mt-9 text-sm font-medium text-ivory/80">Production agents</h3>
              <ul className="mt-3 grid gap-3 sm:grid-cols-3">
                {featured.agents.map((a) => (
                  <li key={a.name} className="rounded-2xl border border-ivory/12 bg-[rgb(18_41_31/0.5)] p-4">
                    <p className="font-display text-xl leading-tight">{a.name}</p>
                    <p className="mt-2 text-sm text-ivory/75">{a.body}</p>
                    <a href={a.href} target="_blank" rel="noreferrer" className="link-underline mt-3 inline-flex min-h-[32px] items-center gap-1 text-sm text-gold-soft">
                      Watch demo <ArrowUpRight size={14} aria-hidden="true" /><span className="sr-only">(YouTube, opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <h3 className="mt-9 text-sm font-medium text-ivory/80">Technology</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {p.stack.map((s) => <li key={s} className="chip">{s}</li>)}
          </ul>
        </div>
      ) : null}
    </dialog>
  );
}
