// Kleiner Markdown-Anzeiger für Einträge (ohne innerHTML, also sicher):
//   # … #### Überschriften · **fett** · *kursiv* · [Text](url) · <url> · - / 1. Listen (eingerückt = verschachtelt)
//   > Zitat · | Tabelle | · --- Linie · ![](b1.jpg) Bild · [Name](datei:x.pdf) Anhang
// Aufeinanderfolgende Textzeilen bleiben Zeilen (wichtig für Gedichte), Leerzeile = neuer Absatz.
import type { ReactNode } from "react";

export type Einbettung = {
  bild: (datei: string, alt: string, key: string) => ReactNode;
  anhang: (datei: string, text: string, key: string) => ReactNode;
};

// ---------- Zeilen-Inhalt ----------
const INLINE = /(!\[([^\]]*)\]\(([^)\s]+)\))|(\[([^\]]+)\]\(([^)\s]+)\))|(<(https?:\/\/[^>\s]+)>)|(\*\*([\s\S]+?)\*\*)|(\*([^*\s][^*]*?)\*)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?"'])|(<br>)/g;

export function inline(text: string, ein: Einbettung, k = "i"): ReactNode[] {
  const aus: ReactNode[] = [];
  let pos = 0, n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > pos) aus.push(text.slice(pos, m.index));
    const key = `${k}-${n++}`;
    if (m[1]) aus.push(ein.bild(m[3], m[2], key));
    else if (m[4]) {
      aus.push(m[6].startsWith("datei:")
        ? ein.anhang(m[6].slice(6), m[5], key)
        : <a key={key} href={m[6]} target="_blank" rel="noreferrer">{inline(m[5], ein, key)}</a>);
    }
    else if (m[7]) aus.push(<a key={key} href={m[8]} target="_blank" rel="noreferrer">{kurzeUrl(m[8])}</a>);
    else if (m[9]) aus.push(<strong key={key}>{inline(m[10], ein, key)}</strong>);
    else if (m[11]) aus.push(<em key={key}>{inline(m[12], ein, key)}</em>);
    else if (m[13]) aus.push(<a key={key} href={m[13]} target="_blank" rel="noreferrer">{kurzeUrl(m[13])}</a>);
    else if (m[14]) aus.push(<br key={key} />);
    pos = m.index! + m[0].length;
  }
  if (pos < text.length) aus.push(text.slice(pos));
  return aus;
}

const kurzeUrl = (u: string) => {
  const s = u.replace(/^https?:\/\/(www\.)?/, "");
  return s.length > 60 ? s.slice(0, 57) + "…" : s;
};

// ---------- Blöcke ----------
type Block =
  | { art: "h"; ebene: number; text: string }
  | { art: "p"; zeilen: string[] }
  | { art: "zitat"; zeilen: string[] }
  | { art: "liste"; punkte: { tiefe: number; nummer: boolean; text: string }[] }
  | { art: "tabelle"; reihen: string[][]; kopf: boolean }
  | { art: "bild"; datei: string; alt: string }
  | { art: "linie" };

const LISTE = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
const NUR_BILD = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const zellen = (z: string) => z.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|"));

export function bloecke(text: string): Block[] {
  const aus: Block[] = [];
  const zeilen = text.replace(/\r/g, "").split("\n");
  for (let i = 0; i < zeilen.length; i++) {
    const z = zeilen[i];
    const t = z.trim();
    if (!t) continue;
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,4})\s+(.*)$/.exec(t))) { aus.push({ art: "h", ebene: m[1].length, text: m[2] }); continue; }
    if (/^(-{3,}|_{3,}|\*{3,})$/.test(t)) { aus.push({ art: "linie" }); continue; }
    if ((m = NUR_BILD.exec(t))) { aus.push({ art: "bild", alt: m[1], datei: m[2] }); continue; }
    if (t.startsWith(">")) {
      const b: string[] = [];
      while (i < zeilen.length && zeilen[i].trim().startsWith(">")) b.push(zeilen[i++].trim().replace(/^>\s?/, ""));
      i--; aus.push({ art: "zitat", zeilen: b }); continue;
    }
    if (t.startsWith("|")) {
      const reihen: string[][] = [];
      let kopf = false;
      while (i < zeilen.length && zeilen[i].trim().startsWith("|")) {
        const r = zellen(zeilen[i++]);
        if (r.every(c => /^:?-{2,}:?$/.test(c))) { if (reihen.length === 1) kopf = true; continue; }
        reihen.push(r);
      }
      i--; aus.push({ art: "tabelle", reihen, kopf }); continue;
    }
    if (LISTE.test(z)) {
      const punkte: { tiefe: number; nummer: boolean; text: string }[] = [];
      const basis = LISTE.exec(z)![1].length;
      while (i < zeilen.length && zeilen[i].trim()) {
        const l = LISTE.exec(zeilen[i]);
        if (l) punkte.push({ tiefe: Math.max(0, Math.round((l[1].length - basis) / 2)), nummer: /\d/.test(l[2]), text: l[3] });
        else if (/^\s+/.test(zeilen[i]) && punkte.length) punkte[punkte.length - 1].text += "<br>" + zeilen[i].trim();
        else break;
        i++;
      }
      i--; aus.push({ art: "liste", punkte }); continue;
    }
    const b: string[] = [];
    while (i < zeilen.length && zeilen[i].trim() && !/^(#{1,4}\s|>|\||(-{3,}|_{3,})$)/.test(zeilen[i].trim())
      && !LISTE.test(zeilen[i]) && !NUR_BILD.test(zeilen[i].trim())) b.push(zeilen[i++].trim());
    i--; aus.push({ art: "p", zeilen: b });
  }
  return aus;
}

function Liste({ punkte, ein, k }: { punkte: { tiefe: number; nummer: boolean; text: string }[]; ein: Einbettung; k: string }) {
  // flache Punkte mit Tiefe → verschachtelte Listen
  const baue = (von: number, tiefe: number): [ReactNode, number] => {
    const items: ReactNode[] = [];
    let i = von;
    const nummer = punkte[von]?.nummer;
    while (i < punkte.length && punkte[i].tiefe >= tiefe) {
      if (punkte[i].tiefe > tiefe) {
        const [unter, weiter] = baue(i, punkte[i].tiefe);
        items.push(<li key={`${k}-u${i}`} className="ohne-punkt">{unter}</li>);
        i = weiter; continue;
      }
      const p = punkte[i];
      let unter: ReactNode = null;
      if (i + 1 < punkte.length && punkte[i + 1].tiefe > tiefe) { const [u, w] = baue(i + 1, punkte[i + 1].tiefe); unter = u; items.push(<li key={`${k}-${i}`}>{inline(p.text, ein, `${k}-${i}`)}{unter}</li>); i = w; continue; }
      items.push(<li key={`${k}-${i}`}>{inline(p.text, ein, `${k}-${i}`)}</li>);
      i++;
    }
    return [nummer ? <ol key={`${k}-l${von}`}>{items}</ol> : <ul key={`${k}-l${von}`}>{items}</ul>, i];
  };
  return <>{baue(0, 0)[0]}</>;
}

export function Markdown({ text, ein }: { text: string; ein: Einbettung }) {
  return (
    <div className="md">
      {bloecke(text).map((b, n) => {
        const k = `b${n}`;
        switch (b.art) {
          case "h": { const H = (`h${Math.min(b.ebene + 1, 5)}`) as "h2"; return <H key={k}>{inline(b.text, ein, k)}</H>; }
          case "p": return <p key={k}>{b.zeilen.flatMap((z, i) => i ? [<br key={`${k}br${i}`} />, ...inline(z, ein, `${k}-${i}`)] : inline(z, ein, `${k}-${i}`))}</p>;
          case "zitat": return <blockquote key={k}>{b.zeilen.flatMap((z, i) => i ? [<br key={`${k}br${i}`} />, ...inline(z, ein, `${k}-${i}`)] : inline(z, ein, `${k}-${i}`))}</blockquote>;
          case "liste": return <Liste key={k} punkte={b.punkte} ein={ein} k={k} />;
          case "linie": return <hr key={k} />;
          case "bild": return <figure key={k}>{ein.bild(b.datei, b.alt, k)}{b.alt && <figcaption>{b.alt}</figcaption>}</figure>;
          case "tabelle": return (
            <div key={k} className="tabelle"><table><tbody>
              {b.reihen.map((r, i) => <tr key={i}>{r.map((c, j) => (b.kopf && i === 0
                ? <th key={j}>{inline(c, ein, `${k}-${i}-${j}`)}</th>
                : <td key={j}>{inline(c, ein, `${k}-${i}-${j}`)}</td>))}</tr>)}
            </tbody></table></div>
          );
        }
      })}
    </div>
  );
}

/** Klartext für Vorschau in der Liste */
export function klartext(text: string, max = 160): string {
  const s = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<https?:[^>]+>/g, " ")
    .replace(/^#+\s+|^>\s?|^\s*([-*•]|\d+[.)])\s+/gm, "")
    .replace(/\*\*|\*|\||<br>|---+/g, " ")
    .replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max).replace(/\s\S*$/, "") + " …" : s;
}
