import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { baueIndex, liesGeloescht, GELOESCHT } from "./tools/index.ts";
import { Eintrag } from "./shared/eintrag.ts";

// Beim Entwickeln am PC liefert der Dev-Server die Einträge direkt aus data/ unter /daten/ aus.
// In die gebaute App (GitHub Pages, öffentlich!) kommen KEINE Einträge – dort kommen sie aus Dropbox.
const TYPEN: Record<string, string> = { ".json": "application/json; charset=utf-8", ".jpg": "image/jpeg", ".pdf": "application/pdf" };
const DATEN = path.resolve("data");
const EINTRAEGE = path.join(DATEN, "eintraege");

const lokaleDaten = (): Plugin => ({
  name: "lokale-eintraege",
  apply: "serve",
  configureServer(server) {
    baueIndex();
    // Anlegen, Bearbeiten, Löschen aus der App (nur lokal): PUT/DELETE unter /daten/eintraege/<id>/<datei>
    server.middlewares.use("/daten/eintraege", (req, res, next) => {
      if (req.method !== "PUT" && req.method !== "DELETE") return next();
      const url = decodeURIComponent((req.url ?? "").split("?")[0]);
      const m = /^\/([a-z0-9-]+)(?:\/(eintrag\.json|b\d+(?:_k)?\.jpg))?$/.exec(url);
      const fehler = (code: number, text: string) => { res.statusCode = code; res.end(text); };
      if (!m) return fehler(400, "Unbekanntes Ziel");
      const [, id, datei] = m;
      const ordner = path.join(EINTRAEGE, id);
      if (req.method === "DELETE") {
        if (datei) fs.rmSync(path.join(ordner, datei), { force: true });
        else {
          fs.rmSync(ordner, { recursive: true, force: true });
          // merken, damit tools/nach-dropbox.ts den Eintrag nicht aus Dropbox zurückholt
          fs.writeFileSync(GELOESCHT, JSON.stringify({ ...liesGeloescht(), [id]: new Date().toISOString() }, null, 2), "utf8");
          baueIndex();
        }
        return res.end("ok");
      }
      if (!datei) return fehler(400, "Datei fehlt");
      const teile: Buffer[] = [];
      req.on("data", (t: Buffer) => teile.push(t));
      req.on("end", () => {
        const inhalt = Buffer.concat(teile);
        fs.mkdirSync(ordner, { recursive: true });
        if (datei === "eintrag.json") {
          const geprueft = Eintrag.safeParse(JSON.parse(inhalt.toString("utf8")));
          if (!geprueft.success) return fehler(422, geprueft.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; "));
          fs.writeFileSync(path.join(ordner, datei), JSON.stringify(geprueft.data, null, 2), "utf8");
          baueIndex();
        } else {
          fs.writeFileSync(path.join(ordner, datei), inhalt);
        }
        res.end("ok");
      });
    });
    server.middlewares.use("/daten", (req, res, next) => {
      const datei = path.join(DATEN, decodeURIComponent((req.url ?? "").split("?")[0]));
      if (!datei.startsWith(DATEN) || !fs.existsSync(datei) || fs.statSync(datei).isDirectory()) return next();
      res.setHeader("Content-Type", TYPEN[path.extname(datei).toLowerCase()] ?? "application/octet-stream");
      res.setHeader("Cache-Control", "no-cache");
      fs.createReadStream(datei).pipe(res);
    });
  },
});

export default defineConfig({
  root: "app",
  // Lokal '/', auf GitHub Pages '/<repo-name>/' (wird beim Veröffentlichen gesetzt)
  base: process.env.BASE_PATH ?? "/",
  publicDir: "public",
  server: { port: 5182, strictPort: true, host: true },
  build: { outDir: "../dist", emptyOutDir: true },
  plugins: [
    react(),
    lokaleDaten(),
    VitePWA({
      registerType: "autoUpdate",
      // eigener Service Worker (app/sw.ts) mit Selbstheilung der Offline-Kopie
      strategies: "injectManifest",
      srcDir: ".",
      filename: "sw.ts",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Ralfs Brain",
        short_name: "Brain",
        description: "Was ich behalten möchte – synchronisiert über Dropbox",
        lang: "de",
        theme_color: "#2b3a67",
        background_color: "#f4f3ef",
        display: "standalone",
        start_url: ".",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
});
