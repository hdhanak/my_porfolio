import { CodeXml, Cpu, Database, Layers, Rocket, Share2 } from "lucide-react";
import { heroExpertise } from "../data/profile";

const icons = { code: CodeXml, database: Database, cpu: Cpu, integration: Share2 } as const;

/**
 * Hero glass-panel content: a 2 × 2 summary of engineering expertise.
 * Phones (max-md) get a tighter version: equal-height cards, balanced two-line
 * titles, and a single column only on very narrow screens (< 300px).
 */
export function HeroExpertise() {
  return (
    <div className="relative flex h-full flex-col p-5 sm:p-6 max-md:p-3.5">
      <div className="flex items-center gap-3 max-md:gap-2.5 max-md:px-1 max-md:pt-0.5">
        <Layers size={24} className="shrink-0 text-gold max-md:size-5" strokeWidth={1.5} aria-hidden="true" />
        <h2 className="font-display text-[1.65rem] leading-none text-ivory max-md:text-[clamp(1.3rem,6vw,1.55rem)]">Engineering Expertise</h2>
      </div>

      <ul className="mt-5 grid grid-cols-2 gap-3 max-md:mt-3.5 max-md:auto-rows-fr max-md:gap-2 max-[299px]:grid-cols-1">
        {heroExpertise.map(({ icon, title, body }) => {
          const Icon = icons[icon];
          // Phones: every title breaks at its last space, so all four cards share one rhythm.
          const cut = title.lastIndexOf(" ");
          return (
            <li key={title} className="rounded-2xl border border-ivory/15 bg-[rgb(8_14_11/0.35)] p-4 max-md:rounded-xl max-md:px-3 max-md:py-3">
              <Icon size={26} className="text-gold max-md:size-5" strokeWidth={1.5} aria-hidden="true" />
              <h3 className="mt-3 text-[0.98rem] font-semibold leading-tight text-ivory max-md:mt-2 max-md:text-[clamp(0.8rem,3.6vw,0.9rem)]">{title.slice(0, cut)}<br className="md:hidden" /><span className="max-md:hidden"> </span>{title.slice(cut + 1)}</h3>
              <p className="mt-1.5 text-[0.8rem] leading-snug text-ivory/70 max-md:mt-1 max-md:text-[clamp(0.7rem,3.1vw,0.78rem)] max-md:text-ivory/75">{body}</p>
            </li>
          );
        })}
      </ul>

      <p className="mt-5 flex items-center justify-center gap-2.5 border-t border-ivory/10 pt-4 font-display text-[1.15rem] italic text-gold-soft max-md:mt-3.5 max-md:pt-3 max-md:text-[1.05rem]">
        <Rocket size={18} className="shrink-0 text-gold max-md:size-4" strokeWidth={1.5} aria-hidden="true" />
        From architecture to production.
      </p>
    </div>
  );
}
