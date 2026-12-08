import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ScrollTrigger } from "../../motion/gsap";
import { experience, profile } from "../../data/profile";
import { fontsReady, pickQuality } from "../../scene/gl";
import type { BookApi } from "./bookScene";

/**
 * Desktop Experience: the career as a leather-bound book. The canvas is decorative;
 * the same content is in the DOM below for screen readers and search.
 */
export default function ExperienceBook({ heading }: { heading: string }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<BookApi | null>(null);
  const [spread, setSpread] = useState(0);
  const [captions, setCaptions] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let st: ScrollTrigger | null = null;
    (async () => {
      const [{ createBook }, { paintBook }] = await Promise.all([import("./bookScene"), import("./bookPages"), fontsReady()]);
      if (cancelled || !canvas.current || !host.current) return;
      const art = paintBook(heading);
      setCaptions(art.map((a) => a.caption));
      try {
        api.current = createBook(canvas.current, host.current, art, { quality: pickQuality(), onChange: setSpread });
      } catch {
        return;
      }
      setReady(true);
      // The book opens itself as it arrives.
      st = ScrollTrigger.create({
        trigger: host.current,
        start: "top 62%",
        once: true,
        onEnter: () => api.current?.goTo(1, { duration: 1.8 }),
      });
    })();
    return () => { cancelled = true; st?.kill(); api.current?.dispose(); api.current = null; };
  }, [heading]);

  const count = captions.length;
  const left = spread === 0 ? null : spread - 1;
  const caption = spread === 0 ? "Closed" : `${captions[left!] === "Cover" ? "" : captions[left!] + " · "}${captions[spread] ?? ""}`;

  return (
    <div className="mt-14">
      <div
        ref={host}
        className={`relative h-[min(74svh,46rem)] w-full transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); api.current?.next(); }
          if (e.key === "ArrowLeft") { e.preventDefault(); api.current?.prev(); }
        }}
      >
        {/* Soft pool of light on the "table" */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[8%] bottom-[2%] top-[10%] rounded-[50%] opacity-80"
          style={{ background: "radial-gradient(ellipse at 50% 55%, rgb(223 169 78 / .12), rgb(18 41 31 / .35) 45%, transparent 70%)" }} />
        <canvas ref={canvas} aria-hidden="true" className="relative h-full w-full touch-pan-y" />
      </div>

      <div className="mt-6 flex items-center justify-center gap-6">
        <button type="button" onClick={() => api.current?.prev()} disabled={!ready || spread === 0} aria-label="Previous page"
          className="grid h-11 w-11 place-items-center rounded-full border border-ivory/20 text-ivory transition-[opacity,border-color] hover:border-gold disabled:opacity-30">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <p className="min-w-[18rem] text-center font-display text-[1.25rem] text-ivory/85" aria-live="polite">
          {ready ? caption : "Opening the book…"}
        </p>
        <button type="button" onClick={() => api.current?.next()} disabled={!ready || spread >= count - 1} aria-label="Next page"
          className="grid h-11 w-11 place-items-center rounded-full border border-gold/60 bg-[rgb(223_169_78/0.12)] text-ivory transition-[opacity,border-color] hover:border-gold disabled:opacity-30">
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-4 flex justify-center gap-2" aria-hidden="true">
        {captions.map((c, i) => (
          <span key={c} className={`h-[3px] w-8 rounded-full transition-colors duration-500 ${i <= spread ? "bg-gold" : "bg-ivory/15"}`} />
        ))}
      </div>
      <p className="mt-4 text-center text-sm text-ivory/55">Drag a page corner, click either page or use the arrows to turn.</p>

      {/* The book's full text, for assistive technology */}
      <div className="sr-only">
        <ol>
          {experience.map((r) => (
            <li key={r.id}>
              <h3>{r.company}</h3>
              <p>{r.title}, {r.location}. {r.start} to {r.end}.</p>
              <p>{r.summary}</p>
              <ul>{r.points.map((p) => <li key={p}>{p}</li>)}</ul>
              <p>Technologies: {r.stack.join(", ")}.</p>
            </li>
          ))}
          <li>
            <h3>{profile.education.degree}</h3>
            <p>{profile.education.school}, {profile.education.grade}. Graduated {profile.education.year}.</p>
          </li>
        </ol>
      </div>
    </div>
  );
}
