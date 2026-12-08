import type { ReactNode } from "react";

/** Section number + name, then a large display heading revealed line by line. */
export function SectionHeading({ index, label, children, id }: { index: string; label: string; children: ReactNode; id?: string }) {
  return (
    <header className="max-w-[52rem]">
      <p className="flex items-center gap-4 text-[0.85rem] text-gold-soft" data-rise>
        <span className="font-semibold tabular-nums">{index}</span>
        <span className="h-px w-10 bg-gold/60" aria-hidden="true" />
        <span className="text-ivory/75">{label}</span>
      </p>
      <h2 id={id} data-split className="display-lg mt-6 text-ivory">{children}</h2>
    </header>
  );
}
