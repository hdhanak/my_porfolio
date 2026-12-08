import { useSyncExternalStore } from "react";

export const SECTIONS = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "expertise", label: "Expertise" },
  // { id: "playground", label: "Playground" }, // hidden with the Playground section
  { id: "contact", label: "Contact" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

let current: SectionId = "home";
const listeners = new Set<() => void>();

export function setActiveSection(id: SectionId) {
  if (id === current) return;
  current = id;
  listeners.forEach((l) => l());
}

export function useActiveSection() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => current,
    () => current,
  );
}
