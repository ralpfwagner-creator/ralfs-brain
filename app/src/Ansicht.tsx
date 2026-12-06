import { useEffect, useState, type CSSProperties } from "react";
import type { Eintrag } from "../../shared/eintrag.ts";
import { themaInfo } from "../../shared/themen.ts";
import { anhangOeffnen, speichereEintrag } from "./daten.ts";
import { Bild, Grossbild } from "./Bild.tsx";
import { Markdown, type Einbettung } from "./Markdown.tsx";

type Props = { eintrag: Eintrag; bildVersion: string | undefined };

export function Ansicht({ eintrag: e, bildVersion }: Props) {
  useEffect(() => { scrollTo(0, 0); }, [e.id]);
  const [gross, setGross] = useState<number | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const info = themaInfo(e.thema);

  // Bilder, die im Text stehen, zeigt der Text; die übrigen kommen als Galerie darunter
  const imText = new Set([...e.text.matchAll(/!\[[^\]]*\]\((b\d+\.jpg)\)/g)].map(m => m[1]));
  const galerie = e.bilder.filter(b => !imText.has(b));
  const version = bildVersion ?? "0";

  const ein: Einbettung = {
    bild: (datei, alt, key) => e.bilder.includes(datei)
      ? <Bild key={key} className="textbild" id={e.id} datei={datei} version={version} klein={false} alt={alt} onClick={() => setGross(e.bilder.indexOf(datei))} />
      : <span key={key} className="leise">[Bild {datei} fehlt]</span>,
    anhang: (datei, text, key) => <button key={key} className="anhang" onClick={() => void oeffne(datei)}>📎 {text}</button>,
  };

  async function oeffne(datei: string) {
    setFehler(null);
    try { await anhangOeffnen(e.id, datei); } catch (x) { setFehler(x instanceof Error ? x.message : String(x)); }
  }
  async function favorit() {
    setFehler(null);
    try { await speichereEintrag({ ...e, favorit: !e.favorit }, {}, e.bilder); } catch (x) { setFehler(x instanceof Error ? x.message : String(x)); }
  }

  const imTextAnhang = new Set([...e.text.matchAll(/\(datei:([^)]+)\)/g)].map(m => m[1]));
  const datum = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });

  return (
    <article className="seite eintrag" style={{ "--farbe": info.farbe } as CSSProperties}>
      <nav className="eintrag-nav">
        <a href="#/" className="zurueck">‹ Übersicht</a>
        <span className="nav-rechts">
          <button className={`knopf leise herz${e.favorit ? " an" : ""}`} onClick={() => void favorit()} title={e.favorit ? "Kein Favorit mehr" : "Als Favorit merken"}>{e.favorit ? "♥" : "♡"}</button>
          <a href={`#/e/${e.id}/bearbeiten`} className="knopf leise">✎ Bearbeiten</a>
        </span>
      </nav>
      {fehler && <p className="fehler">{fehler}</p>}

      <p className="thema-zeile"><span className="thema-marke">{info.zeichen} {e.thema}</span>{e.bereich && <span className="leise"> › {e.bereich}</span>}</p>
      <h1>{e.titel}</h1>
      {e.schlagworte.length > 0 && <p className="schlagworte">{e.schlagworte.map(s => <span key={s} className="marke">#{s}</span>)}</p>}

      <Markdown text={e.text} ein={ein} />

      {galerie.length > 0 && (
        <section className="galerie">
          {galerie.map(b => <Bild key={b} className="galeriebild" id={e.id} datei={b} version={version} klein alt="" onClick={() => setGross(e.bilder.indexOf(b))} />)}
        </section>
      )}

      {e.anhaenge.some(a => !imTextAnhang.has(a)) && (
        <section className="anhaenge">
          <h2>Anhänge</h2>
          {e.anhaenge.filter(a => !imTextAnhang.has(a)).map(a => <button key={a} className="anhang" onClick={() => void oeffne(a)}>📎 {a}</button>)}
        </section>
      )}

      <footer className="quelle">
        {e.quelle.url && <p>Quelle: <a href={e.quelle.url} target="_blank" rel="noreferrer">{(() => { try { return new URL(e.quelle.url).hostname.replace(/^www\./, ""); } catch { return e.quelle.url; } })()}</a></p>}
        <p className="klein">Angelegt {datum(e.erstellt)}{e.geaendert.slice(0, 10) !== e.erstellt.slice(0, 10) && ` · geändert ${datum(e.geaendert)}`}</p>
        {e.quelle.importiertAus && <p className="klein">Importiert aus {e.quelle.importiertAus}</p>}
      </footer>

      {gross !== null && <Grossbild id={e.id} bilder={e.bilder} version={version} start={gross} schliessen={() => setGross(null)} />}
    </article>
  );
}
