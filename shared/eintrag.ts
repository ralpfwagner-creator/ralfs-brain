// Einheitliches Format eines Eintrags – gilt für App, Import und Speicherung (Dropbox).
// Jeder Eintrag liegt als eigener Ordner: eintraege/<id>/eintrag.json + Bilder (b1.jpg, b1_k.jpg …) + Anhänge
import { z } from "zod";

export const Eintrag = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),          // Kurzname, z. B. „dunning-kruger-effekt“
  formatVersion: z.literal(1),
  titel: z.string().min(1),
  thema: z.string().min(1),                       // „Bibelflash“, „PC“ … (siehe shared/themen.ts)
  bereich: z.string().nullable(),                 // Unterthema, z. B. „Zitate“; null = keins
  // Text in einfachem Markdown: # Überschrift, **fett**, *kursiv*, - Liste, 1. Liste, [Link](url), > Zitat,
  // Tabellen mit |, und ![Beschriftung](b1.jpg) für ein Bild an dieser Stelle.
  text: z.string(),
  bilder: z.array(z.string().regex(/^b\d+\.jpg$/)),  // „b1.jpg“ …; Vorschau dazu heißt „b1_k.jpg“
  anhaenge: z.array(z.string()),                  // Dateinamen im Ordner (PDF …)
  schlagworte: z.array(z.string()),
  favorit: z.boolean(),
  quelle: z.object({
    url: z.string().nullable(),
    importiertAus: z.string().nullable(),         // „OneNote: Bibelflash / Zitate / Luther Zitate“
  }),
  erstellt: z.string(),                           // ISO-Datum (aus OneNote: Erstellungsdatum der Seite)
  geaendert: z.string(),
});
export type Eintrag = z.infer<typeof Eintrag>;

/** Vorschaubild zu einem Bild: b1.jpg → b1_k.jpg */
export const kleinVon = (bild: string) => bild.replace(/\.jpg$/, "_k.jpg");

/** Kurzname aus einem Titel */
export function kurzname(titel: string): string {
  const s = titel.toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return s || "eintrag";
}
