import { useEffect, useRef, useState } from "react";
import { bildLaden } from "./daten.ts";

// Bild eines Eintrags. Lädt erst, wenn es in die Nähe des sichtbaren Bereichs kommt.
type Props = { id: string; datei: string; version: string; klein: boolean; alt?: string; className?: string; onClick?: () => void };

export function Bild({ id, datei, version, klein, alt = "", className, onClick }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [sichtbar, setSichtbar] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setSichtbar(true); io.disconnect(); } }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!sichtbar) return;
    let aktiv = true;
    void bildLaden(id, datei, version, klein).then(u => { if (aktiv) setUrl(u); });
    return () => { aktiv = false; };
  }, [sichtbar, id, datei, version, klein]);

  return url
    ? <img className={className} src={url} alt={alt} onClick={onClick} loading="lazy" />
    : <div ref={ref} className={`${className ?? ""} bild-laedt`} aria-label={alt} />;
}

/** Großansicht eines Bildes über der Seite; Pfeiltasten/Wischen blättern, Esc schließt. */
export function Grossbild({ id, bilder, version, start, schliessen }: { id: string; bilder: string[]; version: string; start: number; schliessen: () => void }) {
  const [nr, setNr] = useState(start);
  const [x0, setX0] = useState<number | null>(null);
  const weiter = (d: number) => setNr(n => (n + d + bilder.length) % bilder.length);
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") schliessen();
      if (e.key === "ArrowRight") weiter(1);
      if (e.key === "ArrowLeft") weiter(-1);
    };
    addEventListener("keydown", taste);
    return () => removeEventListener("keydown", taste);
  }, [schliessen]);
  return (
    <div className="grossbild" onClick={schliessen}
      onTouchStart={e => setX0(e.touches[0].clientX)}
      onTouchEnd={e => { if (x0 !== null) { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) weiter(d < 0 ? 1 : -1); } setX0(null); }}>
      <Bild key={bilder[nr]} id={id} datei={bilder[nr]} version={version} klein={false} className="grossbild-bild" />
      <button className="dialog-zu hell" onClick={schliessen} aria-label="Schließen">✕</button>
      {bilder.length > 1 && <>
        <button className="blaettern links" onClick={e => { e.stopPropagation(); weiter(-1); }} aria-label="Vorheriges Bild">‹</button>
        <button className="blaettern rechts" onClick={e => { e.stopPropagation(); weiter(1); }} aria-label="Nächstes Bild">›</button>
        <span className="bildnummer">{nr + 1} / {bilder.length}</span>
      </>}
    </div>
  );
}
