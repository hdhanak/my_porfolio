import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Download, Menu, X } from "lucide-react";
import { SECTIONS, useActiveSection } from "../motion/activeSection";
import { lenisRef, scrollToTarget } from "../motion/lenis";
import { profile } from "../data/profile";
import { Magnetic } from "./Magnetic";
import { LinkedInIcon } from "./BrandIcons";

const NAV = SECTIONS.filter((s) => ["home", "about", "experience", "projects", "contact"].includes(s.id));

function go(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault();
  scrollToTarget(`#${id}`);
  history.replaceState(null, "", `#${id}`);
  // Move focus for keyboard and screen-reader users.
  const el = document.getElementById(id);
  el?.focus({ preventScroll: true });
}

export function Nav() {
  const active = useActiveSection();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const activeLabel = SECTIONS.find((s) => s.id === active)?.label ?? "";

  // Scrolled state + reading progress; the bar is written directly, never through React.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      setScrolled(y > 40);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress.current) progress.current.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  // Menu open: lock scrolling, close on Escape.
  useEffect(() => {
    if (!open) return;
    lenisRef.current?.stop();
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); menuBtn.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prev;
      lenisRef.current?.start();
    };
  }, [open]);

  return (
    <header className="site-nav fixed inset-x-0 top-0 z-50">
      <div className={`pointer-events-none absolute inset-0 h-28 bg-gradient-to-b from-obsidian/80 to-transparent transition-opacity duration-500 ${scrolled ? "max-lg:opacity-0" : ""}`} aria-hidden="true" />

      {/* Full-screen menu (phones and tablets) */}
      <div
        id="mobile-menu"
        data-open={open}
        inert={!open}
        className="menu-sheet fixed inset-0 flex flex-col overflow-y-auto bg-obsidian bg-[radial-gradient(ellipse_at_80%_10%,rgb(18_41_31/0.9),transparent_60%)] px-[var(--gutter)] pb-10 pt-28 lg:hidden"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-16 h-80 w-80 rounded-full border border-gold/25" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-28 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgb(223_169_78/0.22),transparent_65%)] blur-2xl" />
        <nav aria-label="Sections" className="relative">
          <ul>
            {SECTIONS.map((s, i) => (
              <li key={s.id} className="menu-item border-b border-ivory/8" style={{ "--i": i } as React.CSSProperties}>
                <a
                  href={`#${s.id}`}
                  onClick={(e) => { setOpen(false); go(e, s.id); }}
                  aria-current={active === s.id ? "true" : undefined}
                  className={`flex min-h-[60px] items-baseline gap-4 py-2 font-display text-[clamp(2rem,9vw,3rem)] leading-none ${active === s.id ? "text-gold-soft" : "text-ivory"}`}
                >
                  <span className="w-7 font-sans text-xs text-ivory/45">{String(i + 1).padStart(2, "0")}</span>
                  {s.label}
                  {active === s.id ? <span className="ml-auto h-2 w-2 self-center rounded-full bg-gold shadow-[0_0_12px_rgb(223_169_78)]" aria-hidden="true" /> : null}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="menu-item relative mt-auto flex flex-wrap gap-3 pt-10" style={{ "--i": SECTIONS.length } as React.CSSProperties}>
          <a href={profile.resumeUrl} download={profile.resumeFileName} className="btn btn-gold flex-1">
            <Download size={17} aria-hidden="true" /> Résumé <span className="sr-only">(PDF download)</span>
          </a>
          <a href={profile.linkedin} target="_blank" rel="noreferrer" className="btn btn-ghost flex-1">
            <LinkedInIcon size={16} /> LinkedIn <span className="sr-only">(opens in a new tab)</span>
          </a>
          <a href={`mailto:${profile.email}`} className="w-full pt-2 text-center text-sm text-ivory/65">{profile.email}</a>
        </div>
      </div>

      <nav
        aria-label="Main"
        className={`relative mx-auto flex items-center justify-between transition-[height,margin,padding,background-color,border-color,border-radius] duration-500 ease-[var(--ease-out-expo)] md:h-24 ${
          scrolled && !open
            ? "max-lg:mx-3 max-lg:mt-2.5 max-lg:h-[3.75rem] max-md:mx-2.5 max-md:mt-2 max-md:h-[3.25rem] max-md:pl-4 max-lg:rounded-full max-lg:border max-lg:border-ivory/12 max-lg:bg-[rgb(8_14_11/0.6)] max-lg:pl-5 max-lg:pr-2 max-lg:shadow-[0_12px_40px_-12px_rgb(0_0_0/0.8)] max-lg:backdrop-blur-xl px-[var(--gutter)]"
            : "h-20 border border-transparent px-[var(--gutter)] max-md:h-16"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <a href="#home" onClick={(e) => go(e, "home")} className="nav-logo font-display text-[2.1rem] leading-none tracking-tight text-ivory max-md:text-[1.75rem]" data-intro-nav aria-label={`${profile.name}, back to top`}>
            HD<span className="text-gold">.</span>
          </a>
          {/* Where am I — phones only, once scrolled */}
          <span
            key={activeLabel}
            aria-hidden="true"
            className={`truncate border-l border-ivory/15 pl-3 text-[0.74rem] uppercase tracking-[0.16em] text-gold-soft lg:hidden ${scrolled && !open && active !== "home" ? "animate-[label-in_.5s_var(--ease-out-expo)_both]" : "hidden"}`}
          >
            {activeLabel}
          </span>
        </div>

        <ul className="hidden items-center gap-1 lg:flex">
          {NAV.map((s) => {
            const on = active === s.id; // || (s.id === "projects" && active === "playground") — restore with the Playground section
            return (
              <li key={s.id} data-intro-nav>
                <a
                  href={`#${s.id}`}
                  onClick={(e) => go(e, s.id)}
                  aria-current={on ? "true" : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-full border px-5 text-[0.95rem] transition-colors duration-300 ${
                    on ? "border-gold/80 bg-[rgb(223_169_78/0.12)] text-ivory shadow-[0_0_24px_-8px_rgb(223_169_78/.7)]" : "border-transparent text-ivory/80 hover:text-ivory"
                  }`}
                >
                  {s.label}
                </a>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2" data-intro-nav>
          <Magnetic>
            <a href={profile.resumeUrl} download={profile.resumeFileName} aria-label="Résumé (PDF download)" data-compact={scrolled} className={`nav-resume btn btn-gold min-h-[44px] text-[0.92rem] transition-[padding] duration-500 ${open ? "max-lg:invisible" : ""} ${scrolled ? "px-5 max-sm:w-11 max-sm:px-0" : "px-5"}`}>
              <span data-magnetic-inner className="inline-flex items-center gap-2"><span className={scrolled ? "max-sm:hidden" : ""}>Résumé</span> {scrolled ? <><ArrowUpRight size={16} aria-hidden="true" className="max-sm:hidden" /><Download size={17} aria-hidden="true" className="sm:hidden" /></> : <ArrowUpRight size={16} aria-hidden="true" />}</span>
            </a>
          </Magnetic>
          <button
            ref={menuBtn}
            type="button"
            className={`grid h-11 w-11 place-items-center rounded-full border text-ivory transition-colors lg:hidden max-md:h-10 max-md:w-10 ${open ? "border-gold/70 bg-[rgb(223_169_78/0.12)]" : "border-ivory/20"}`}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <span className={`transition-transform duration-500 ${open ? "rotate-90" : ""}`}>{open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}</span>
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>

        {/* Reading progress, along the bottom edge of the floating bar */}
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-6 bottom-0 h-px overflow-hidden lg:hidden ${scrolled && !open ? "opacity-100" : "opacity-0"}`}>
          <span ref={progress} className="block h-full origin-left bg-gradient-to-r from-gold/0 via-gold to-gold-soft" style={{ transform: "scaleX(0)" }} />
        </span>
      </nav>
    </header>
  );
}
