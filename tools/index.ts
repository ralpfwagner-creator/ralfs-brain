// Fasst alle Einträge in data/index.json zusammen, damit die App nur eine Datei laden muss.
// Dazu je Eintrag eine Bild-Version (Prüfsumme über alle Bilder), damit die App geänderte Bilder neu lädt
// und unveränderte aus ihrem Zwischenspeicher nimmt, und die Liste gelöschter Einträge (data/geloescht.json).
// Aufruf: npx tsx tools/index.ts (läuft auch automatisch nach dem Import und beim Start der App)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const GELOESCHT = path.resolve("data/geloescht.json");
export const liesGeloescht = (): Record<string, string> =>
  fs.existsSync(GELOESCHT) ? JSON.parse(fs.readFileSync(GELOESCHT, "utf8")) : {};

export function baueIndex() {
  const ziel = path.resolve("data/eintraege");
  fs.mkdirSync(ziel, { recursive: true });
  const eintraege = fs.readdirSync(ziel, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(ziel, d.name, "eintrag.json")))
    .map(d => JSON.parse(fs.readFileSync(path.join(ziel, d.name, "eintrag.json"), "utf8")))
    .sort((a, b) => a.titel.localeCompare(b.titel, "de"));
  const bilder: Record<string, string> = {};
  for (const e of eintraege) {
    if (!e.bilder.length) continue;
    const h = crypto.createHash("sha1");
    for (const b of e.bilder) {
      const datei = path.join(ziel, e.id, b);
      if (fs.existsSync(datei)) h.update(b).update(fs.readFileSync(datei));
    }
    bilder[e.id] = h.digest("hex").slice(0, 10);
  }
  fs.writeFileSync(path.resolve("data/index.json"), JSON.stringify({ formatVersion: 1, eintraege, bilder, geloescht: liesGeloescht() }), "utf8");
  return eintraege.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`${baueIndex()} Einträge -> data/index.json`);
}
