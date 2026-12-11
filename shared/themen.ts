// Themen der App (ohne zod, damit die App sie klein einbinden kann).
// Ein Eintrag hat genau ein Thema und optional einen Bereich darin (z. B. Bibelflash › Zitate).
// Neue Themen entstehen einfach, indem man beim Bearbeiten einen neuen Namen einträgt.

export type ThemaInfo = { farbe: string; zeichen: string };

/** Feste Themen mit Farbe und Symbol, in dieser Reihenfolge in der App. */
export const THEMEN: Record<string, ThemaInfo> = {
  "Important to Know": { farbe: "#2f5d9e", zeichen: "💡" },
  "PC": { farbe: "#3a7d6b", zeichen: "💻" },
  "Bibelflash": { farbe: "#8a5a1c", zeichen: "✝" },
  "Fototechnik": { farbe: "#4b4f58", zeichen: "📷" },
  "Gedichte": { farbe: "#8e3b6e", zeichen: "✒" },
  "Autos": { farbe: "#b2412b", zeichen: "🚗" },
  "Restaurants": { farbe: "#a8721a", zeichen: "🍽" },
  "Witze": { farbe: "#c2662d", zeichen: "😄" },
};

const WEITERE = ["#5b6b2e", "#6a4c93", "#1f7a8c", "#9c4f2e", "#47607a", "#7a5c3e"];

export function themaInfo(name: string): ThemaInfo {
  if (THEMEN[name]) return THEMEN[name];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { farbe: WEITERE[h % WEITERE.length], zeichen: "📁" };
}

/** Reihenfolge: feste Themen zuerst, dann weitere alphabetisch. */
export function themaSortierung(a: string, b: string) {
  const namen = Object.keys(THEMEN);
  const ia = namen.indexOf(a), ib = namen.indexOf(b);
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  return a.localeCompare(b, "de");
}
