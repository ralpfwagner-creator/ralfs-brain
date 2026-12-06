import { useEffect, useState } from "react";
import { useIndex, nachAnmeldung, quelle } from "./daten.ts";
import { Liste, OHNE_FILTER, type Filter } from "./Liste.tsx";
import { Ansicht } from "./Ansicht.tsx";
import { Bearbeiten } from "./Bearbeiten.tsx";
import { Einstellungen, SyncAnzeige } from "./Einstellungen.tsx";

// Navigation über den Hash: #/ = Übersicht, #/e/<id> = Eintrag, #/e/<id>/bearbeiten, #/neu = neuer Eintrag
const route = () => decodeURIComponent(location.hash.replace(/^#\/?/, ""));

export function App() {
  const [anmeldung, setAnmeldung] = useState<{ fertig: boolean; fehler: string | null }>({ fertig: false, fehler: null });
  useEffect(() => { void nachAnmeldung().then(fehler => setAnmeldung({ fertig: true, fehler })); }, []);
  if (!anmeldung.fertig) return <p className="hinweis">Einen Moment …</p>;
  return <Haupt anmeldeFehler={anmeldung.fehler} />;
}

export const Logo = () => <img className="logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />;

function Haupt({ anmeldeFehler }: { anmeldeFehler: string | null }) {
  const { daten, fehler } = useIndex();
  const [pfad, setPfad] = useState(route);
  const [filter, setFilter] = useState<Filter>(OHNE_FILTER);
  const [scrollListe, setScrollListe] = useState(0);
  const [einstellungen, setEinstellungen] = useState(!!anmeldeFehler || quelle() === "keine");

  useEffect(() => {
    const f = () => setPfad(route());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);

  const dialog = einstellungen && <Einstellungen fehler={anmeldeFehler} schliessen={() => setEinstellungen(false)} />;
  const kopfLeiste = (
    <div className="kopf-knoepfe">
      {quelle() !== "keine" && <a className="plus-knopf" href="#/neu" title="Neuer Eintrag" aria-label="Neuer Eintrag">+</a>}
      <SyncAnzeige oeffnen={() => setEinstellungen(true)} />
    </div>
  );

  if (!daten) {
    return (
      <div className="seite">
        <header className="titelzeile"><h1><Logo />Ralfs Brain</h1>{kopfLeiste}</header>
        <p className="hinweis">{fehler ? `Einträge konnten nicht geladen werden: ${fehler}` : quelle() === "keine" ? "Noch nicht mit Dropbox verbunden." : "Lade Einträge …"}</p>
        {dialog}
      </div>
    );
  }

  const [, id = null, aktion = null] = /^e\/([^/]+)(?:\/(bearbeiten))?$/.exec(pfad) ?? [];
  const eintrag = id ? daten.eintraege.find(e => e.id === id) : null;

  let seite;
  if (pfad === "neu") seite = <Bearbeiten key="neu" eintrag={null} bildVersion={undefined} alle={daten.eintraege} startThema={filter.thema} />;
  else if (eintrag && aktion) seite = <Bearbeiten key={eintrag.id} eintrag={eintrag} bildVersion={daten.bilder[eintrag.id]} alle={daten.eintraege} />;
  else if (eintrag) seite = <Ansicht eintrag={eintrag} bildVersion={daten.bilder[eintrag.id]} />;
  else seite = <Liste index={daten} filter={filter} setFilter={setFilter} scroll={scrollListe} merkeScroll={setScrollListe} kopfLeiste={kopfLeiste} />;

  return <>{seite}{dialog}</>;
}
