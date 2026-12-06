import { useLayoutEffect, useMemo, type CSSProperties, type ReactNode } from "react";
import type { Eintrag } from "../../shared/eintrag.ts";
import { THEMEN, themaInfo, themaSortierung } from "../../shared/themen.ts";
import { normal, suchtext, type Index } from "./daten.ts";
import { Bild } from "./Bild.tsx";
import { klartext } from "./Markdown.tsx";
import { Logo } from "./App.tsx";

export type Filter = {
  suche: string;
  thema: string | null;
  bereich: string | null;
  favoriten: boolean;
  sortierung: "titel" | "neu" | "geaendert";
};
export const OHNE_FILTER: Filter = { suche: "", thema: null, bereich: null, favoriten: false, sortierung: "titel" };

// Anführungszeichen, Sternchen usw. am Anfang zählen beim Sortieren nicht
const sortTitel = (t: string) => t.replace(/^[^\p{L}\p{N}]+/u, "");

type Props = { index: Index; kopfLeiste: ReactNode; filter: Filter; setFilter: (f: Filter) => void; scroll: number; merkeScroll: (y: number) => void };

export function Liste({ index: { eintraege, bilder }, kopfLeiste, filter, setFilter, scroll, merkeScroll }: Props) {
  useLayoutEffect(() => { scrollTo(0, scroll); }, []);
  const suchIndex = useMemo(() => new Map(eintraege.map(e => [e.id, suchtext(e)])), [eintraege]);
  const woerter = normal(filter.suche).split(/\s+/).filter(Boolean);
  const passtSuche = (e: Eintrag) => (!filter.favoriten || e.favorit) && woerter.every(w => suchIndex.get(e.id)!.includes(w));

  // Themen: feste immer zeigen, dazu alle, die in Einträgen vorkommen. Anzahl berücksichtigt die Suche.
  const themenZahl = new Map<string, number>(Object.keys(THEMEN).map(t => [t, 0]));
  for (const e of eintraege) if (passtSuche(e)) themenZahl.set(e.thema, (themenZahl.get(e.thema) ?? 0) + 1);
  for (const e of eintraege) if (!themenZahl.has(e.thema)) themenZahl.set(e.thema, 0);
  const themen = [...themenZahl.keys()].sort(themaSortierung);

  const imThema = eintraege.filter(e => passtSuche(e) && (!filter.thema || e.thema === filter.thema));
  const bereichZahl = new Map<string, number>();
  if (filter.thema) for (const e of imThema) if (e.bereich) bereichZahl.set(e.bereich, (bereichZahl.get(e.bereich) ?? 0) + 1);
  const ohneBereich = imThema.filter(e => !e.bereich).length;

  const treffer = imThema
    .filter(e => !filter.bereich || (filter.bereich === "-" ? !e.bereich : e.bereich === filter.bereich))
    .sort((a, b) => {
      if (filter.sortierung === "neu") return b.erstellt.localeCompare(a.erstellt);
      if (filter.sortierung === "geaendert") return b.geaendert.localeCompare(a.geaendert);
      return sortTitel(a.titel).localeCompare(sortTitel(b.titel), "de", { numeric: true });
    });

  const ausgewaehlt = !!(filter.suche || filter.thema || filter.bereich || filter.favoriten);
  const datum = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { year: "numeric", month: "short" });

  return (
    <div className="seite">
      <header className="kopf">
        <div className="titelzeile"><h1><Logo />Ralfs Brain</h1>{kopfLeiste}</div>
        <div className="suchzeile">
          <input className="suche" type="search" placeholder="Suchen in Titel, Text, Schlagworten …" value={filter.suche}
            onChange={e => setFilter({ ...filter, suche: e.target.value })} />
          <button className={ausgewaehlt ? "zuruecksetzen" : "zuruecksetzen ruhig"} title="Suche und Filter zurücksetzen"
            onClick={() => setFilter({ ...OHNE_FILTER, sortierung: filter.sortierung })}>Alle</button>
        </div>

        <div className="themen" role="group" aria-label="Thema">
          {themen.map(t => {
            const n = themenZahl.get(t) ?? 0;
            const an = filter.thema === t;
            const info = themaInfo(t);
            return (
              <button key={t} className={`thema${an ? " an" : ""}`} style={{ "--farbe": info.farbe } as CSSProperties}
                disabled={!n && !an} onClick={() => setFilter({ ...filter, thema: an ? null : t, bereich: null })}>
                <span aria-hidden>{info.zeichen}</span> {t} <small>{n}</small>
              </button>
            );
          })}
        </div>

        {filter.thema && bereichZahl.size > 0 && (
          <div className="bereiche" role="group" aria-label="Bereich">
            {[...bereichZahl].sort((a, b) => a[0].localeCompare(b[0], "de")).map(([b, n]) => (
              <button key={b} className={`chip${filter.bereich === b ? " an" : ""}`}
                onClick={() => setFilter({ ...filter, bereich: filter.bereich === b ? null : b })}>{b} <small>{n}</small></button>
            ))}
            {ohneBereich > 0 && (
              <button className={`chip${filter.bereich === "-" ? " an" : ""}`}
                onClick={() => setFilter({ ...filter, bereich: filter.bereich === "-" ? null : "-" })}>Sonstiges <small>{ohneBereich}</small></button>
            )}
          </div>
        )}

        <div className="leiste">
          <p className="anzahl">{treffer.length} von {eintraege.length} Einträgen</p>
          <button className={`chip${filter.favoriten ? " an" : ""}`} onClick={() => setFilter({ ...filter, favoriten: !filter.favoriten })}>♥ Favoriten</button>
          <select value={filter.sortierung} onChange={e => setFilter({ ...filter, sortierung: e.target.value as Filter["sortierung"] })}>
            <option value="titel">A–Z</option>
            <option value="neu">Neueste</option>
            <option value="geaendert">Zuletzt geändert</option>
          </select>
        </div>
      </header>

      <ul className="raster">
        {treffer.map(e => {
          const info = themaInfo(e.thema);
          const vorschau = klartext(e.text, bilder[e.id] ? 110 : 220);
          return (
            <li key={e.id}>
              <a className="karte" href={`#/e/${e.id}`} onClick={() => merkeScroll(scrollY)} style={{ "--farbe": info.farbe } as CSSProperties}>
                {bilder[e.id] && e.bilder[0] && <Bild className="vorschau" id={e.id} datei={e.bilder[0]} version={bilder[e.id]} klein />}
                <div className="karte-text">
                  <span className="karte-thema">{info.zeichen} {e.thema}{e.bereich && ` › ${e.bereich}`}</span>
                  <strong>{e.titel}{e.favorit && <span className="favorit"> ♥</span>}</strong>
                  {vorschau && <span className="karte-vorschau">{vorschau}</span>}
                  <span className="karte-meta">
                    <span>{datum(e.erstellt)}</span>
                    <span>{[e.bilder.length > 1 && `🖼 ${e.bilder.length}`, e.anhaenge.length > 0 && `📎 ${e.anhaenge.length}`].filter(Boolean).join("  ")}</span>
                  </span>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
      {treffer.length === 0 && <p className="hinweis">Nichts gefunden.</p>}
    </div>
  );
}
