// Gleicht data/ mit dem Dropbox-App-Ordner am PC ab. Den Upload erledigt der Dropbox-Client.
//   1. In der App angelegte oder bearbeitete Einträge (eintrag.json dort neuer) samt Bildern nach data/ holen
//   2. In der App gelöschte Einträge (Liste „geloescht“ in der index.json dort) auch in data/ löschen
//   3. Index neu bauen und alles Geänderte nach Dropbox kopieren (index.json zuletzt)
// Aufruf: npx tsx tools/nach-dropbox.ts   (läuft auch automatisch am Ende des Imports)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { baueIndex, liesGeloescht, GELOESCHT } from "./index.ts";

// Entsteht, sobald die App zum ersten Mal mit Dropbox verbunden wurde (Name = Name der Dropbox-App)
export const DROPBOX_APP_ORDNER = process.env.BRAIN_DROPBOX ?? "T:/Cloudspace/Dropbox/Apps/Ralfs BRAIN App";

const zeitVon = (p: string) => { try { return JSON.parse(fs.readFileSync(p, "utf8")).geaendert ?? ""; } catch { return ""; } };

export function nachDropbox(): string {
  if (!fs.existsSync(DROPBOX_APP_ORDNER)) {
    return `Dropbox-Ordner ${DROPBOX_APP_ORDNER} gibt es noch nicht – erst die App einmal mit Dropbox verbinden.`;
  }
  const quelle = path.resolve("data");
  const hier = path.join(quelle, "eintraege");
  const dort = path.join(DROPBOX_APP_ORDNER, "eintraege");
  const meldungen: string[] = [];

  // 2. Löschungen aus der App übernehmen
  const geloescht = liesGeloescht();
  try {
    const fern = JSON.parse(fs.readFileSync(path.join(DROPBOX_APP_ORDNER, "index.json"), "utf8")).geloescht ?? {};
    Object.assign(geloescht, fern);
  } catch { /* noch keine index.json */ }
  const entfernt: string[] = [];
  for (const [id, zeit] of Object.entries(geloescht)) {
    const datei = path.join(hier, id, "eintrag.json");
    if (fs.existsSync(datei) && zeitVon(datei) <= zeit) { fs.rmSync(path.join(hier, id), { recursive: true, force: true }); entfernt.push(id); }
  }
  fs.writeFileSync(GELOESCHT, JSON.stringify(geloescht, null, 2), "utf8");
  if (entfernt.length) meldungen.push(`In der App gelöscht, auch in data/ entfernt: ${entfernt.join(", ")}`);

  // 1. Neues und Bearbeitetes aus der App holen (der ganze Ordner, damit entfernte Bilder auch hier verschwinden)
  const geholt: string[] = [];
  if (fs.existsSync(dort)) {
    for (const id of fs.readdirSync(dort)) {
      const fern = path.join(dort, id, "eintrag.json");
      if (!fs.existsSync(fern) || geloescht[id] && zeitVon(fern) <= geloescht[id]) continue;
      const lokal = path.join(hier, id, "eintrag.json");
      if (fs.existsSync(lokal) && zeitVon(fern) <= zeitVon(lokal)) continue;
      fs.rmSync(path.join(hier, id), { recursive: true, force: true });
      fs.cpSync(path.join(dort, id), path.join(hier, id), { recursive: true });
      geholt.push(id);
    }
  }
  if (geholt.length) meldungen.push(`In der App angelegt/bearbeitet, nach data/ übernommen: ${geholt.join(", ")}`);

  // 3. Index bauen und nach Dropbox kopieren
  baueIndex();
  let kopiert = 0;
  const kopiere = (rel: string) => {
    const von = path.join(quelle, rel), nach = path.join(DROPBOX_APP_ORDNER, rel);
    if (fs.existsSync(nach) && fs.statSync(nach).size === fs.statSync(von).size && fs.readFileSync(von).equals(fs.readFileSync(nach))) return;
    fs.mkdirSync(path.dirname(nach), { recursive: true });
    fs.copyFileSync(von, nach);
    kopiert++;
  };
  const ids = fs.existsSync(hier) ? fs.readdirSync(hier, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [];
  for (const id of ids) for (const f of fs.readdirSync(path.join(hier, id))) kopiere(path.join("eintraege", id, f));
  kopiere("index.json"); // zuletzt, damit die App nie auf Bilder verweist, die noch fehlen
  meldungen.push(`${kopiert} Dateien nach Dropbox kopiert`);
  return meldungen.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(nachDropbox());
}
