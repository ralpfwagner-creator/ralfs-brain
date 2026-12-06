// Wandelt die exportierten OneNote-Seiten (tools/onenote-export.ps1 → import/onenote/) in Einträge um:
//   data/eintraege/<id>/eintrag.json, Bilder b1.jpg (max. 1600 px) + b1_k.jpg (Vorschau 480×480), Anhänge
// Text wird einfaches Markdown (Überschriften, Listen, fett/kursiv, Links, Tabellen, Bilder an ihrer Stelle).
// Schon importierte Seiten (data/import-status.json) werden übersprungen, damit in der App Bearbeitetes bleibt.
// Aufruf: npx tsx tools/onenote-import.ts [--neu] [Filter]
//   --neu    bereits importierte Seiten nochmal umwandeln (überschreibt diese Einträge!)
//   Filter   nur Seiten, deren Ordner diesen Text enthält, z. B. "Bibelflash/Zitate"
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { XMLParser } from "fast-xml-parser";
import { Eintrag, kurzname } from "../shared/eintrag.ts";
import { baueIndex } from "./index.ts";
import { nachDropbox } from "./nach-dropbox.ts";

const IMPORT = path.resolve("import/onenote");
const ZIEL = path.resolve("data/eintraege");
const STATUS = path.resolve("data/import-status.json");

/** Notizbuch → Thema der App */
const THEMA: Record<string, string> = { "Important 2 Know": "Important to Know" };
/** Abschnitte, die kein eigener Bereich sind */
const KEIN_BEREICH = new Set(["Pages", "Seiten", "Neuer Abschnitt 1"]);

type Seite = { notizbuch: string; abschnitt: string; titel: string; ordner: string; bilder: number; textZeichen: number; erstellt: string; geaendert: string; ebene: number };

// ---------- XML ----------
type Knoten = Record<string, any>;
const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "", cdataPropName: "#cdata", trimValues: false });
const name = (k: Knoten) => Object.keys(k).find(x => x !== ":@")!;
const kinder = (k: Knoten): Knoten[] => k[name(k)] ?? [];
const attr = (k: Knoten, a: string): string | undefined => k[":@"]?.[a];
const lokal = (n: string) => n.replace(/^one:/, "");
const finde = (liste: Knoten[], n: string) => liste.filter(k => lokal(name(k)) === n);
const textVon = (k: Knoten): string => kinder(k).map(c => c["#cdata"] ? c["#cdata"].map((x: Knoten) => x["#text"]).join("") : c["#text"] ?? "").join("");

// ---------- HTML aus <one:T> → Markdown-Zeile ----------
const ENTITAETEN: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", shy: "" };
const entities = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITAETEN[e] ?? m);

function htmlZuMd(html: string, stil: string): string {
  let s = html.replace(/\r?\n/g, " ");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<a\s+href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, url: string, t: string) => {
    const txt = t.replace(/<[^>]+>/g, "").trim();
    const u = entities(url).trim();
    return !txt ? "" : txt === u || txt === u.replace(/^https?:\/\//, "") ? `<${u}>` : `[${txt}](${u})`;
  });
  // Fett/kursiv aus span-Stilen; ein ganzer fetter Absatz als Ganzes
  s = s.replace(/<span\s+style='([^']*)'>([\s\S]*?)<\/span>/gi, (_, st: string, t: string) => {
    if (!t.replace(/<[^>]+>/g, "").trim()) return t;
    const fett = /font-weight:\s*bold/i.test(st), kursiv = /font-style:\s*italic/i.test(st);
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t)!;
    const z = (fett ? "**" : "") + (kursiv ? "*" : "");
    return z ? `${m[1]}${z}${m[2]}${[...z].reverse().join("")}${m[3]}` : t;
  });
  s = entities(s.replace(/<[^>]+>/g, ""));
  s = s.replace(/\*\*\s*\*\*/g, "").replace(/\*\*\*\*/g, "");
  if (/font-weight:\s*bold/i.test(stil) && s.trim() && !s.includes("**")) s = `**${s.trim()}**`;
  return s.replace(/[ \t]+$/gm, "").replace(/ /g, " ");
}

// ---------- Seite umwandeln ----------
type Ergebnis = { zeilen: string[]; bilder: string[]; anhaenge: string[]; url: string | null };

function wandle(seite: Seite): Ergebnis {
  const ordner = path.join(IMPORT, seite.ordner);
  const xml = parser.parse(fs.readFileSync(path.join(ordner, "page.xml"), "utf8"));
  const page = xml.find((k: Knoten) => lokal(name(k)) === "Page")!;
  const stile = new Map<string, string>();
  for (const q of finde(kinder(page), "QuickStyleDef")) stile.set(attr(q, "index")!, attr(q, "name")!);

  const e: Ergebnis = { zeilen: [], bilder: [], anhaenge: [], url: null };
  const bildZeile = (img: Knoten): string | null => {
    const daten = finde(kinder(img), "Data")[0];
    const datei = daten ? textVon(daten).trim() : "";
    // leere Bilddateien: OneNote hatte das Bild nicht lokal
    if (!datei || !fs.existsSync(path.join(ordner, datei)) || fs.statSync(path.join(ordner, datei)).size === 0) return null;
    e.bilder.push(datei);
    return `![](b${e.bilder.length}.jpg)`;
  };
  const dateiZeile = (f: Knoten): string | null => {
    const d = attr(f, "exportiert");
    if (!d) return null;
    e.anhaenge.push(d);
    return `📎 [${attr(f, "preferredName") ?? d}](datei:${d})`;
  };

  // Ein Absatz (OE) mit allem, was darin steckt
  const oe = (k: Knoten, ebene: number, liste: boolean) => {
    const teile = kinder(k);
    const stilName = stile.get(attr(k, "quickStyleIndex") ?? "") ?? "p";
    const listen = finde(teile, "List")[0];
    let praefix = "";
    if (listen && liste) {
      const nummer = finde(kinder(listen), "Number")[0];
      praefix = "  ".repeat(Math.max(0, ebene)) + (nummer ? `${attr(nummer, "text")?.replace(/[^\d]/g, "") || "1"}. ` : "- ");
    }
    for (const t of teile) {
      const n = lokal(name(t));
      if (n === "T") {
        let md = htmlZuMd(textVon(t), attr(k, "style") ?? "");
        const quelle = /^\s*(?:Aus|Eingefügt aus|Pasted from)\s*<(https?:[^>\s]+)>\s*$/.exec(md);
        if (quelle) { e.url ??= quelle[1]; continue; }
        const h = /^h([1-6])$/.exec(stilName);
        if (h && md.trim()) md = `${"#".repeat(Math.min(4, Number(h[1]) + 1))} ${md.trim().replace(/^\*\*(.*)\*\*$/, "$1")}`;
        else if (stilName === "cite" && md.trim()) md = `> ${md.trim()}`;
        const zeilen = md.split("\n");
        e.zeilen.push(praefix + zeilen[0], ...zeilen.slice(1).map(z => (praefix ? " ".repeat(praefix.length) : "") + z));
        praefix = praefix ? " ".repeat(praefix.length) : "";
      } else if (n === "Image") {
        const z = bildZeile(t); if (z) e.zeilen.push("", z, "");
      } else if (n === "InsertedFile") {
        const z = dateiZeile(t); if (z) e.zeilen.push(z);
      } else if (n === "Table") {
        tabelle(t);
      } else if (n === "OEChildren") {
        children(t, ebene + 1);
      }
    }
  };
  const children = (k: Knoten, ebene: number) => {
    for (const c of finde(kinder(k), "OE")) {
      const istListe = finde(kinder(c), "List").length > 0;
      oe(c, istListe ? ebene : ebene, istListe);
    }
  };
  // Tabellen: Zellinhalt in eine Zeile (Zeilenumbrüche als <br>), Bilder in Zellen als Bild-Markdown
  const tabelle = (t: Knoten) => {
    const reihen = finde(kinder(t), "Row").map(r => finde(kinder(r), "Cell").map(c => {
      const vorher = e.zeilen.length;
      for (const ch of finde(kinder(c), "OEChildren")) children(ch, 0);
      const inhalt = e.zeilen.splice(vorher).map(z => z.trim()).filter(Boolean).join("<br>");
      return inhalt.replace(/\|/g, "\\|");
    }));
    if (!reihen.length) return;
    const breite = Math.max(...reihen.map(r => r.length));
    const zeile = (r: string[]) => "| " + Array.from({ length: breite }, (_, i) => r[i] ?? "").join(" | ") + " |";
    e.zeilen.push("", zeile(reihen[0]), "|" + " --- |".repeat(breite), ...reihen.slice(1).map(zeile), "");
  };

  // Gliederungen und frei liegende Bilder in der Reihenfolge auf der Seite (von oben nach unten)
  const y = (k: Knoten) => Number(attr(finde(kinder(k), "Position")[0] ?? {}, "y") ?? 0);
  const x = (k: Knoten) => Number(attr(finde(kinder(k), "Position")[0] ?? {}, "x") ?? 0);
  const bloecke = kinder(page).filter(k => ["Outline", "Image", "InsertedFile"].includes(lokal(name(k))))
    .sort((a, b) => y(a) - y(b) || x(a) - x(b));
  for (const b of bloecke) {
    const n = lokal(name(b));
    if (n === "Outline") { for (const c of finde(kinder(b), "OEChildren")) children(c, 0); e.zeilen.push(""); }
    else if (n === "Image") { const z = bildZeile(b); if (z) e.zeilen.push("", z, ""); }
    else { const z = dateiZeile(b); if (z) e.zeilen.push(z); }
  }
  return e;
}

function aufraeumen(zeilen: string[]): string {
  return zeilen.join("\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------- Speichern ----------
async function bildSpeichern(von: string, ordner: string, nr: number) {
  const buf = await sharp(von).rotate().toBuffer();
  await sharp(buf).resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(ordner, `b${nr}.jpg`));
  await sharp(buf).resize({ width: 480, height: 480, fit: "cover", position: "attention", withoutEnlargement: false })
    .flatten({ background: "#ffffff" }).jpeg({ quality: 76, mozjpeg: true }).toFile(path.join(ordner, `b${nr}_k.jpg`));
}

const args = process.argv.slice(2);
const neu = args.includes("--neu");
const filter = args.find(a => !a.startsWith("--"))?.replace(/\//g, "\\");
const seiten: Seite[] = JSON.parse(fs.readFileSync(path.join(IMPORT, "index.json"), "utf8").replace(/^﻿/, ""));
const status: Record<string, string> = fs.existsSync(STATUS) ? JSON.parse(fs.readFileSync(STATUS, "utf8")) : {};
fs.mkdirSync(ZIEL, { recursive: true });
const vergeben = new Set(fs.readdirSync(ZIEL));
let neuAngelegt = 0, uebersprungen = 0, leer = 0;

for (const s of seiten) {
  if (filter && !s.ordner.includes(filter)) continue;
  if (status[s.ordner] && !neu) { uebersprungen++; continue; }
  const e = wandle(s);
  const text = aufraeumen(e.zeilen);
  if (!text && !e.bilder.length && !e.anhaenge.length) { status[s.ordner] = "leer"; leer++; continue; }

  // Kurzname: beim erneuten Umwandeln denselben behalten
  let id = status[s.ordner] && status[s.ordner] !== "leer" ? status[s.ordner] : kurzname(s.titel);
  if (!status[s.ordner]) { const basis = id; for (let i = 2; vergeben.has(id); i++) id = `${basis}-${i}`; }
  vergeben.add(id);
  const ordner = path.join(ZIEL, id);
  fs.rmSync(ordner, { recursive: true, force: true });
  fs.mkdirSync(ordner, { recursive: true });

  for (let i = 0; i < e.bilder.length; i++) await bildSpeichern(path.join(IMPORT, s.ordner, e.bilder[i]), ordner, i + 1);
  const anhaenge = e.anhaenge.map(a => {
    const ziel = a.replace(/^datei_\d+_/, "");
    fs.copyFileSync(path.join(IMPORT, s.ordner, a), path.join(ordner, ziel));
    return ziel;
  });
  const thema = THEMA[s.notizbuch] ?? s.notizbuch;
  const bereich = KEIN_BEREICH.has(s.abschnitt) || s.abschnitt === thema ? null : s.abschnitt;
  const url = e.url ?? (/^https?:\/\/\S+$/.test(s.titel.trim()) ? s.titel.trim() : null);
  const eintrag: Eintrag = {
    id, formatVersion: 1,
    titel: s.titel.trim() || "Ohne Titel",
    thema, bereich,
    text: e.anhaenge.reduce((t, a, i) => t.replaceAll(`datei:${a}`, `datei:${anhaenge[i]}`), text),
    bilder: e.bilder.map((_, i) => `b${i + 1}.jpg`),
    anhaenge,
    schlagworte: [],
    favorit: false,
    quelle: { url, importiertAus: `OneNote: ${s.notizbuch} / ${s.abschnitt} / ${s.titel.trim()}` },
    erstellt: s.erstellt,
    geaendert: s.geaendert ?? s.erstellt,
  };
  const geprueft = Eintrag.parse(eintrag);
  fs.writeFileSync(path.join(ordner, "eintrag.json"), JSON.stringify(geprueft, null, 2), "utf8");
  status[s.ordner] = id;
  neuAngelegt++;
  process.stdout.write(`OK ${id}${e.bilder.length ? ` (${e.bilder.length} Bilder)` : ""}\n`);
}
fs.writeFileSync(STATUS, JSON.stringify(status, null, 2), "utf8");
console.log(`${neuAngelegt} umgewandelt, ${uebersprungen} schon importiert, ${leer} leere Seiten`);
console.log(`${baueIndex()} Einträge im Index`);
console.log(nachDropbox());
