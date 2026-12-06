import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Eintrag } from "../../shared/eintrag.ts";
import { THEMEN, themaInfo, themaSortierung } from "../../shared/themen.ts";
import { loescheEintrag, neueId, speichereEintrag, type NeuesBild } from "./daten.ts";
import { Bild } from "./Bild.tsx";
import { Markdown, type Einbettung } from "./Markdown.tsx";

// Foto vorbereiten: groß max. 1600 px, Vorschau 480×480 (mittig zugeschnitten) – wie tools/onenote-import.ts
async function bildVorbereiten(datei: Blob): Promise<NeuesBild> {
  const bmp = await createImageBitmap(datei, { imageOrientation: "from-image" });
  const jpeg = (c: HTMLCanvasElement, q: number) =>
    new Promise<Blob>((ok, nein) => c.toBlob(b => (b ? ok(b) : nein(new Error("Bild konnte nicht umgewandelt werden"))), "image/jpeg", q));
  const f = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const gross = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * f), height: Math.round(bmp.height * f) });
  const g = gross.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, gross.width, gross.height);
  g.drawImage(bmp, 0, 0, gross.width, gross.height);
  const klein = Object.assign(document.createElement("canvas"), { width: 480, height: 480 });
  const k = klein.getContext("2d")!;
  k.fillStyle = "#fff"; k.fillRect(0, 0, 480, 480);
  const s = Math.max(480 / bmp.width, 480 / bmp.height);
  k.drawImage(bmp, (480 - bmp.width * s) / 2, (480 - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
  return { gross: await jpeg(gross, 0.82), klein: await jpeg(klein, 0.76) };
}

type Props = { eintrag: Eintrag | null; bildVersion: string | undefined; alle: Eintrag[]; startThema?: string | null };

export function Bearbeiten({ eintrag, bildVersion, alle, startThema }: Props) {
  useEffect(() => { scrollTo(0, 0); }, []);
  const neu = !eintrag;
  const [titel, setTitel] = useState(eintrag?.titel ?? "");
  const [thema, setThema] = useState(eintrag?.thema ?? startThema ?? "");
  const [bereich, setBereich] = useState(eintrag?.bereich ?? "");
  const [text, setText] = useState(eintrag?.text ?? "");
  const [bilder, setBilder] = useState<string[]>(eintrag?.bilder ?? []);
  const [neueBilder, setNeueBilder] = useState<Record<string, NeuesBild & { url: string }>>({});
  const [schlagworte, setSchlagworte] = useState((eintrag?.schlagworte ?? []).join(", "));
  const [url, setUrl] = useState(eintrag?.quelle.url ?? "");
  const [favorit, setFavorit] = useState(eintrag?.favorit ?? false);
  const [vorschau, setVorschau] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [arbeitet, setArbeitet] = useState<string | null>(null);
  const textfeld = useRef<HTMLTextAreaElement>(null);
  const zurueck = eintrag ? `#/e/${eintrag.id}` : "#/";

  const themen = useMemo(() => [...new Set([...Object.keys(THEMEN), ...alle.map(e => e.thema)])].sort(themaSortierung), [alle]);
  const bereiche = useMemo(() => [...new Set(alle.filter(e => e.thema === thema && e.bereich).map(e => e.bereich!))].sort((a, b) => a.localeCompare(b, "de")), [alle, thema]);
  useEffect(() => () => Object.values(neueBilder).forEach(b => URL.revokeObjectURL(b.url)), []);

  // Textfeld wächst mit dem Inhalt
  useEffect(() => {
    const t = textfeld.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = Math.min(Math.max(t.scrollHeight + 4, 200), innerHeight * 0.75) + "px";
  }, [text, vorschau]);

  // ---------- Text-Werkzeuge ----------
  function setzeEin(vorne: string, hinten = "", platzhalter = "") {
    const t = textfeld.current;
    const a = t?.selectionStart ?? text.length, b = t?.selectionEnd ?? text.length;
    const markiert = text.slice(a, b) || platzhalter;
    const neuText = text.slice(0, a) + vorne + markiert + hinten + text.slice(b);
    setText(neuText);
    requestAnimationFrame(() => { t?.focus(); t?.setSelectionRange(a + vorne.length, a + vorne.length + markiert.length); });
  }
  function zeilenAnfang(praefix: string) {
    const t = textfeld.current;
    const a = t?.selectionStart ?? text.length, b = t?.selectionEnd ?? text.length;
    const start = text.lastIndexOf("\n", a - 1) + 1;
    const block = text.slice(start, b).split("\n").map((z, i) => (praefix === "1. " ? `${i + 1}. ` : praefix) + z.replace(/^(#+\s|[-*]\s|\d+\.\s|>\s)/, "")).join("\n");
    setText(text.slice(0, start) + block + text.slice(b));
    requestAnimationFrame(() => t?.focus());
  }

  // ---------- Bilder ----------
  async function bilderDazu(dateien: Blob[]) {
    if (!dateien.length) return;
    setFehler(null); setArbeitet("Bereite Bilder vor …");
    const t = textfeld.current;
    const pos = t && document.activeElement === t ? t.selectionStart : text.length;
    try {
      let nr = Math.max(0, ...[...bilder, ...Object.keys(neueBilder)].map(b => Number(/\d+/.exec(b)?.[0] ?? 0)));
      const dazu: Record<string, NeuesBild & { url: string }> = {};
      const namen: string[] = [];
      for (const d of dateien) {
        const fertig = await bildVorbereiten(d);
        const name = `b${++nr}.jpg`;
        dazu[name] = { ...fertig, url: URL.createObjectURL(fertig.gross) };
        namen.push(name);
      }
      setNeueBilder(x => ({ ...x, ...dazu }));
      setBilder(x => [...x, ...namen]);
      const einfuegen = namen.map(n => `![](${n})`).join("\n\n");
      setText(x => {
        const vor = x.slice(0, pos), nach = x.slice(pos);
        return vor + (vor && !vor.endsWith("\n\n") ? (vor.endsWith("\n") ? "\n" : "\n\n") : "") + einfuegen + (nach.startsWith("\n") ? "" : "\n\n") + nach;
      });
    } catch (e) {
      setFehler(`Ein Bild ließ sich nicht öffnen (${e instanceof Error ? e.message : e}). JPG oder PNG verwenden.`);
    } finally { setArbeitet(null); }
  }
  function bildWeg(name: string) {
    setBilder(x => x.filter(b => b !== name));
    setText(x => x.replace(new RegExp(`\\n?!\\[[^\\]]*\\]\\(${name.replace(".", "\\.")}\\)\\n?`, "g"), "\n"));
    const n = neueBilder[name];
    if (n) { URL.revokeObjectURL(n.url); setNeueBilder(x => { const y = { ...x }; delete y[name]; return y; }); }
  }
  // Bilder aus der Zwischenablage (Screenshot am PC: Strg+V im Textfeld)
  function einfuegen(e: React.ClipboardEvent) {
    const dateien = [...e.clipboardData.items].filter(i => i.type.startsWith("image/")).map(i => i.getAsFile()).filter(Boolean) as File[];
    if (dateien.length) { e.preventDefault(); void bilderDazu(dateien); }
  }

  const bildUrl = (name: string) => neueBilder[name]?.url;
  const ein: Einbettung = {
    bild: (datei, alt, key) => bildUrl(datei) ? <img key={key} className="textbild" src={bildUrl(datei)} alt={alt} />
      : eintrag && bilder.includes(datei) ? <Bild key={key} className="textbild" id={eintrag.id} datei={datei} version={bildVersion ?? "0"} klein={false} alt={alt} />
      : <span key={key} className="leise">[Bild {datei} fehlt]</span>,
    anhang: (datei, t, key) => <span key={key} className="anhang">📎 {t || datei}</span>,
  };

  // ---------- Speichern / Löschen ----------
  async function speichern() {
    setFehler(null);
    try {
      if (!titel.trim()) throw new Error("Bitte eine Überschrift eintragen.");
      if (!thema.trim()) throw new Error("Bitte ein Thema wählen oder ein neues eintragen.");
      const jetzt = new Date().toISOString();
      const u = url.trim();
      if (u && !/^https?:\/\//.test(u)) throw new Error("Die Quelle muss mit http:// oder https:// beginnen.");
      const e: Eintrag = {
        id: eintrag?.id ?? neueId(titel),
        formatVersion: 1,
        titel: titel.trim(),
        thema: thema.trim(),
        bereich: bereich.trim() || null,
        text: text.replace(/\s+$/, ""),
        bilder,
        anhaenge: eintrag?.anhaenge ?? [],
        schlagworte: [...new Set(schlagworte.split(/[,;]/).map(s => s.trim().replace(/^#/, "")).filter(Boolean))],
        favorit,
        quelle: { url: u || null, importiertAus: eintrag?.quelle.importiertAus ?? null },
        erstellt: eintrag?.erstellt ?? jetzt,
        geaendert: jetzt,
      };
      setArbeitet("Speichert …");
      const neuB = Object.fromEntries(Object.entries(neueBilder).filter(([n]) => bilder.includes(n)).map(([n, b]) => [n, { gross: b.gross, klein: b.klein }]));
      const fertig = await speichereEintrag(e, neuB, eintrag?.bilder ?? []);
      location.hash = `#/e/${fertig.id}`;
    } catch (x) {
      setFehler(x instanceof Error ? x.message : String(x));
      setArbeitet(null);
    }
  }
  async function loeschen() {
    if (!eintrag || !confirm(`„${eintrag.titel}“ wirklich löschen? Text, Bilder und Anhänge sind danach auf allen Geräten weg.`)) return;
    setArbeitet("Löscht …");
    try { await loescheEintrag(eintrag.id); location.hash = "#/"; }
    catch (x) { setFehler(x instanceof Error ? x.message : String(x)); setArbeitet(null); }
  }

  const info = themaInfo(thema || "?");
  return (
    <article className="seite bearbeiten" style={{ "--farbe": info.farbe } as CSSProperties}
      onDragOver={e => e.preventDefault()}
      onDrop={e => { const d = [...e.dataTransfer.files].filter(f => f.type.startsWith("image/")); if (d.length) { e.preventDefault(); void bilderDazu(d); } }}>
      <nav className="bearbeiten-kopf">
        <a href={zurueck} className="zurueck">‹ Abbrechen</a>
        <strong>{neu ? "Neuer Eintrag" : "Bearbeiten"}</strong>
        <button className="knopf" onClick={() => void speichern()} disabled={!!arbeitet}>{arbeitet ?? "Speichern"}</button>
      </nav>
      {fehler && <p className="fehler">{fehler}</p>}

      <label className="feld"><span>Überschrift</span>
        <input value={titel} onChange={e => setTitel(e.target.value)} autoFocus={neu} placeholder="Worum geht es?" />
      </label>

      <div className="feld"><span>Thema</span>
        <div className="wahl">{themen.map(t => (
          <button key={t} type="button" className={`thema klein${thema === t ? " an" : ""}`} style={{ "--farbe": themaInfo(t).farbe } as CSSProperties}
            onClick={() => { setThema(t); if (t !== thema) setBereich(""); }}>{themaInfo(t).zeichen} {t}</button>
        ))}</div>
        <input value={themen.includes(thema) ? "" : thema} onChange={e => setThema(e.target.value)} placeholder="… oder neues Thema eintragen" />
      </div>

      <label className="feld"><span>Bereich <small>(optional)</small></span>
        <input value={bereich} list="bereiche" onChange={e => setBereich(e.target.value)} placeholder={bereiche.length ? `z. B. ${bereiche.slice(0, 3).join(", ")}` : "Unterthema"} />
        <datalist id="bereiche">{bereiche.map(b => <option key={b} value={b} />)}</datalist>
      </label>

      <div className="feld">
        <span className="text-kopf">Text
          <span className="werkzeuge" role="toolbar">
            <button type="button" title="Fett" onClick={() => setzeEin("**", "**", "fett")}><b>F</b></button>
            <button type="button" title="Kursiv" onClick={() => setzeEin("*", "*", "kursiv")}><i>K</i></button>
            <button type="button" title="Zwischenüberschrift" onClick={() => zeilenAnfang("## ")}>H</button>
            <button type="button" title="Aufzählung" onClick={() => zeilenAnfang("- ")}>•</button>
            <button type="button" title="Nummerierte Liste" onClick={() => zeilenAnfang("1. ")}>1.</button>
            <button type="button" title="Zitat" onClick={() => zeilenAnfang("> ")}>❝</button>
            <button type="button" title="Link" onClick={() => setzeEin("[", "](https://)", "Linktext")}>🔗</button>
            <label className="datei-knopf" title="Bild oder Foto einfügen">📷
              <input type="file" accept="image/*" multiple onChange={e => { void bilderDazu([...(e.target.files ?? [])]); e.target.value = ""; }} />
            </label>
            <button type="button" className={vorschau ? "an" : ""} onClick={() => setVorschau(!vorschau)}>{vorschau ? "Schreiben" : "Vorschau"}</button>
          </span>
        </span>
        {vorschau
          ? <div className="vorschau-text"><Markdown text={text} ein={ein} /></div>
          : <textarea ref={textfeld} value={text} onChange={e => setText(e.target.value)} onPaste={einfuegen}
              placeholder={"Text … \n\n**fett**, *kursiv*, ## Zwischenüberschrift, - Aufzählung, [Link](https://…)\nBilder mit 📷, per Strg+V oder hineinziehen."} />}
      </div>

      {bilder.length > 0 && (
        <div className="feld"><span>Bilder</span>
          <div className="bild-liste">
            {bilder.map(b => (
              <div key={b} className="bild-kachel">
                {neueBilder[b] ? <img src={neueBilder[b].url} alt="" />
                  : eintrag ? <Bild id={eintrag.id} datei={b} version={bildVersion ?? "0"} klein /> : null}
                <button type="button" onClick={() => bildWeg(b)} aria-label="Bild entfernen" title="Bild entfernen">✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="feld-reihe">
        <label className="feld"><span>Schlagworte <small>(mit Komma getrennt)</small></span>
          <input value={schlagworte} onChange={e => setSchlagworte(e.target.value)} placeholder="z. B. Psychologie, Effekt" />
        </label>
        <label className="feld"><span>Quelle (Link)</span>
          <input value={url} onChange={e => setUrl(e.target.value)} inputMode="url" placeholder="https://…" />
        </label>
      </div>
      <label className="feld haken"><input type="checkbox" checked={favorit} onChange={e => setFavorit(e.target.checked)} /> ♥ Favorit</label>
      {eintrag && eintrag.anhaenge.length > 0 && <p className="leise klein">Anhänge: {eintrag.anhaenge.join(", ")}</p>}

      <div className="knoepfe">
        <button className="knopf" onClick={() => void speichern()} disabled={!!arbeitet}>{arbeitet ?? "Speichern"}</button>
        <a className="knopf leise" href={zurueck}>Abbrechen</a>
        {eintrag && <button className="knopf gefahr" onClick={() => void loeschen()} disabled={!!arbeitet}>Löschen</button>}
      </div>
    </article>
  );
}
