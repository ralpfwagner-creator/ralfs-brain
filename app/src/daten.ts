// Datenquelle der App:
//   - mit Dropbox verbunden: Einträge, Bilder und Anhänge aus dem Dropbox-App-Ordner
//   - beim Entwickeln am PC ohne Dropbox: Einträge aus data/ über den Dev-Server (/daten/…)
// Alles Geladene landet im Zwischenspeicher des Browsers (Cache API), damit die App offline läuft.
import { useEffect, useState, useSyncExternalStore } from "react";
import { kleinVon, kurzname, type Eintrag } from "../../shared/eintrag.ts";
import * as dbx from "./dropbox.ts";
import { DBX_INDEX, dbxDatei } from "./config.ts";

export type Index = { formatVersion: 1; eintraege: Eintrag[]; bilder: Record<string, string>; geloescht: Record<string, string> };
const LEER: Index = { formatVersion: 1, eintraege: [], bilder: {}, geloescht: {} };
export type Quelle = "dropbox" | "lokal" | "keine";
export const quelle = (): Quelle => (dbx.isConnected() ? "dropbox" : import.meta.env.DEV ? "lokal" : "keine");

// ---------- kleiner Speicher mit Abo ----------
function speicher<T>(start: T) {
  let wert = start;
  const abos = new Set<() => void>();
  return {
    get: () => wert,
    set: (neu: T) => { wert = neu; abos.forEach(f => f()); },
    abo: (f: () => void) => { abos.add(f); return () => abos.delete(f); },
  };
}

export type SyncStatus = { zustand: "lokal" | "laeuft" | "synchron" | "offline" | "fehler" | "getrennt"; meldung?: string; zeit?: number };
const status = speicher<SyncStatus>({ zustand: quelle() === "dropbox" ? "laeuft" : quelle() === "lokal" ? "lokal" : "getrennt" });
export const useSyncStatus = () => useSyncExternalStore(status.abo, status.get);
const fehlerStatus = (e: unknown): SyncStatus =>
  navigator.onLine ? { zustand: "fehler", meldung: e instanceof Error ? e.message : String(e) } : { zustand: "offline" };

// ---------- Zwischenspeicher (Cache API) ----------
const CACHE = "brain-daten-v1";
const schluessel = (name: string) => `${location.origin}/__zwischenspeicher/${name}`;
const offen = () => ("caches" in window ? caches.open(CACHE) : Promise.resolve(null));
async function cacheJson<T>(name: string): Promise<T | null> {
  const r = await (await offen())?.match(schluessel(name));
  return r ? r.json() : null;
}
async function cacheSchreibe(name: string, inhalt: BodyInit, typ = "application/json") {
  await (await offen())?.put(schluessel(name), new Response(inhalt, { headers: { "Content-Type": typ } }));
}

// ---------- Index ----------
const index = speicher<Index | null>(null);
const mitStandard = (d: Partial<Index>): Index => ({ ...LEER, ...d });

async function ladeIndex() {
  const q = quelle();
  if (q === "lokal") {
    const r = await fetch("/daten/index.json", { cache: "no-store" });
    if (!r.ok) throw new Error(`Einträge nicht gefunden (HTTP ${r.status})`);
    index.set(mitStandard(await r.json()));
    return;
  }
  if (q !== "dropbox") return;
  // Erst sofort den gespeicherten Stand zeigen, dann bei Dropbox nachsehen, ob es Neues gibt
  const alt = await cacheJson<{ rev: string; daten: Index }>("index.json");
  if (alt && !index.get()) index.set(mitStandard(alt.daten));
  const rev = await dbx.getRev(DBX_INDEX);
  if (!rev) { if (!alt) index.set(LEER); return; }
  if (alt?.rev === rev) return;
  const text = await dbx.download(DBX_INDEX);
  if (!text) return;
  const daten = mitStandard(JSON.parse(text));
  await cacheSchreibe("index.json", JSON.stringify({ rev, daten }));
  index.set(daten);
  void raeumeBilderAuf(daten);
}

export function useIndex() {
  const daten = useSyncExternalStore(index.abo, index.get);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    const lade = () => synchronisiere().then(() => setFehler(null), e => setFehler(String(e?.message ?? e)));
    void lade();
    const sichtbar = () => { if (document.visibilityState === "visible") void lade(); };
    document.addEventListener("visibilitychange", sichtbar);
    const takt = setInterval(lade, 60_000);
    return () => { document.removeEventListener("visibilitychange", sichtbar); clearInterval(takt); };
  }, []);
  return { daten, fehler: daten ? null : fehler };
}

// ---------- Bilder und Anhänge ----------
// Lokal direkt per URL; aus Dropbox als Datei geladen, im Zwischenspeicher abgelegt und als blob:-URL angezeigt.
const blobUrls = new Map<string, string>();
const warteschlange: (() => Promise<void>)[] = [];
let laufend = 0;
function einreihen(aufgabe: () => Promise<void>) {
  warteschlange.push(aufgabe);
  const weiter = () => {
    while (laufend < 4 && warteschlange.length) {
      laufend++;
      warteschlange.shift()!().finally(() => { laufend--; weiter(); });
    }
  };
  weiter();
}

export function bildLaden(id: string, bild: string, version: string, klein: boolean): Promise<string | null> {
  const datei = klein ? kleinVon(bild) : bild;
  if (quelle() === "lokal") return Promise.resolve(`/daten/eintraege/${id}/${datei}?v=${version}`);
  if (quelle() !== "dropbox") return Promise.resolve(null);
  const name = `bilder/${id}/${datei}?v=${version}`;
  const fertig = blobUrls.get(name);
  if (fertig) return Promise.resolve(fertig);
  return new Promise(ok => einreihen(async () => {
    try {
      let blob = await (await (await offen())?.match(schluessel(name)))?.blob();
      if (!blob) {
        blob = (await dbx.downloadBlob(dbxDatei(id, datei))) ?? undefined;
        if (blob) await cacheSchreibe(name, blob, "image/jpeg");
      }
      const url = blob ? URL.createObjectURL(blob) : null;
      if (url) blobUrls.set(name, url);
      ok(url);
    } catch { ok(null); }
  }));
}

/** Öffnet einen Anhang (PDF …) in einem neuen Fenster bzw. lädt ihn herunter. */
export async function anhangOeffnen(id: string, datei: string) {
  if (quelle() === "lokal") { open(`/daten/eintraege/${id}/${encodeURIComponent(datei)}`, "_blank"); return; }
  const fenster = open("", "_blank"); // sofort öffnen, sonst blockt Safari das Fenster
  const blob = await dbx.downloadBlob(dbxDatei(id, datei));
  if (!blob) { fenster?.close(); throw new Error("Anhang nicht gefunden"); }
  const typ = /\.pdf$/i.test(datei) ? "application/pdf" : blob.type;
  const url = URL.createObjectURL(new Blob([blob], { type: typ }));
  if (fenster) fenster.location.href = url;
  else { const a = Object.assign(document.createElement("a"), { href: url, download: datei }); a.click(); }
}

// Bilder alter Versionen und gelöschter Einträge aus dem Zwischenspeicher entfernen
async function raeumeBilderAuf(daten: Index) {
  const c = await offen();
  if (!c) return;
  for (const req of await c.keys()) {
    const m = /\/__zwischenspeicher\/bilder\/([^/]+)\/[^?]+\?v=(.+)$/.exec(req.url);
    if (m && daten.bilder[decodeURIComponent(m[1])] !== m[2]) await c.delete(req);
  }
}

// ---------- Abgleich ----------
let laeuft: Promise<void> | null = null;
export function synchronisiere(): Promise<void> {
  if (laeuft) return laeuft;
  laeuft = (async () => {
    const q = quelle();
    if (q === "dropbox") status.set({ ...status.get(), zustand: "laeuft" });
    try {
      await ladeIndex();
      if (q === "dropbox") status.set({ zustand: "synchron", zeit: Date.now() });
    } catch (e) {
      if (q === "dropbox") status.set(fehlerStatus(e));
      if (!index.get()) throw e;
    } finally {
      laeuft = null;
    }
  })();
  return laeuft;
}
addEventListener("online", () => { if (quelle() === "dropbox") void synchronisiere().catch(() => {}); });

// ---------- Verbinden / Trennen ----------
export async function nachAnmeldung(): Promise<string | null> {
  try {
    if (await dbx.handleRedirect()) { status.set({ zustand: "laeuft" }); index.set(null); }
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
export async function trennen() {
  await dbx.logout();
  const c = await offen();
  if (c) await caches.delete(CACHE);
  blobUrls.clear();
  index.set(null);
  status.set({ zustand: quelle() === "lokal" ? "lokal" : "getrennt" });
  void synchronisiere().catch(() => {});
}

// ---------- Anlegen, Bearbeiten, Löschen ----------
// Mit Dropbox: Dateien in den Eintragsordner, dann index.json aktualisieren (mit rev gegen gleichzeitige
// Änderungen auf anderen Geräten). Am PC holt tools/nach-dropbox.ts die Änderungen zurück nach data/.
// Lokal (Dev-Server): direkt nach data/, der Dev-Server baut den Index neu.
export type NeuesBild = { gross: Blob; klein: Blob };

async function lokalSchicke(url: string, methode: "PUT" | "DELETE", inhalt?: BodyInit) {
  const r = await fetch(url, { method: methode, body: inhalt });
  if (!r.ok) throw new Error(`Speichern fehlgeschlagen (HTTP ${r.status}): ${await r.text()}`);
}

/** Ändert die index.json in Dropbox; versucht es bei gleichzeitiger Änderung eines anderen Geräts erneut. */
async function aendereIndex(aenderung: (d: Index) => void) {
  for (let versuch = 0; versuch < 4; versuch++) {
    const rev = await dbx.getRev(DBX_INDEX);
    const text = rev ? await dbx.download(DBX_INDEX) : null;
    const daten = mitStandard(text ? JSON.parse(text) : {});
    aenderung(daten);
    try {
      const neuRev = await dbx.upload(DBX_INDEX, JSON.stringify(daten), rev);
      await cacheSchreibe("index.json", JSON.stringify({ rev: neuRev, daten }));
      index.set(daten);
      return;
    } catch (e) {
      if (e instanceof dbx.ConflictError) continue;
      throw e;
    }
  }
  throw new Error("Zu viele gleichzeitige Änderungen, bitte nochmal speichern.");
}

/** Freier Kurzname für einen neuen Eintrag */
export function neueId(titel: string): string {
  const d = index.get() ?? LEER;
  const vergeben = new Set(d.eintraege.map(e => e.id));
  const basis = kurzname(titel);
  let id = basis;
  for (let i = 2; vergeben.has(id); i++) id = `${basis}-${i}`;
  return id;
}

/**
 * Speichert einen Eintrag. `neu` = Bilder, die dazukommen oder ersetzt werden (Dateiname → Bild),
 * `vorher` = Bilder vor dem Bearbeiten (nicht mehr verwendete werden gelöscht).
 */
export async function speichereEintrag(eintrag: Eintrag, neu: Record<string, NeuesBild>, vorher: string[]): Promise<Eintrag> {
  const e: Eintrag = { ...eintrag, geaendert: new Date().toISOString() };
  const id = e.id;
  const json = JSON.stringify(e, null, 2);
  const weg = vorher.filter(b => !e.bilder.includes(b));
  const q = quelle();
  if (q === "lokal") {
    for (const [b, bild] of Object.entries(neu)) {
      await lokalSchicke(`/daten/eintraege/${id}/${b}`, "PUT", bild.gross);
      await lokalSchicke(`/daten/eintraege/${id}/${kleinVon(b)}`, "PUT", bild.klein);
    }
    for (const b of weg) { await lokalSchicke(`/daten/eintraege/${id}/${b}`, "DELETE"); await lokalSchicke(`/daten/eintraege/${id}/${kleinVon(b)}`, "DELETE"); }
    await lokalSchicke(`/daten/eintraege/${id}/eintrag.json`, "PUT", json);
    await ladeIndex();
    return e;
  }
  if (q !== "dropbox") throw new Error("Zum Speichern erst mit Dropbox verbinden.");
  const version = Object.keys(neu).length || weg.length ? `app-${Date.now().toString(36)}` : null;
  for (const [b, bild] of Object.entries(neu)) {
    await dbx.uploadBlob(dbxDatei(id, b), bild.gross);
    await dbx.uploadBlob(dbxDatei(id, kleinVon(b)), bild.klein);
    // gleich in den Zwischenspeicher, damit die App das neue Bild nicht erst herunterladen muss
    await cacheSchreibe(`bilder/${id}/${b}?v=${version}`, bild.gross, "image/jpeg");
    await cacheSchreibe(`bilder/${id}/${kleinVon(b)}?v=${version}`, bild.klein, "image/jpeg");
  }
  for (const b of weg) { await dbx.remove(dbxDatei(id, b)); await dbx.remove(dbxDatei(id, kleinVon(b))); }
  await dbx.uploadBlob(dbxDatei(id, "eintrag.json"), new Blob([json], { type: "application/json" }));
  await aendereIndex(d => {
    d.eintraege = [...d.eintraege.filter(x => x.id !== id), e].sort((a, b) => a.titel.localeCompare(b.titel, "de"));
    if (version) {
      if (e.bilder.length) d.bilder = { ...d.bilder, [id]: version };
      else delete d.bilder[id];
    }
    delete d.geloescht[id];
  });
  return e;
}

export async function loescheEintrag(id: string): Promise<void> {
  const q = quelle();
  if (q === "lokal") { await lokalSchicke(`/daten/eintraege/${id}`, "DELETE"); await ladeIndex(); return; }
  if (q !== "dropbox") throw new Error("Zum Löschen erst mit Dropbox verbinden.");
  await aendereIndex(d => {
    d.eintraege = d.eintraege.filter(x => x.id !== id);
    delete d.bilder[id];
    d.geloescht = { ...d.geloescht, [id]: new Date().toISOString() };
  });
  await dbx.remove(`/eintraege/${id}`);
}

// ---------- Suche ----------
// klein, ohne Akzente, ß → ss ("Café" findet man auch mit "cafe")
export const normal = (s: string) =>
  s.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "");

export function suchtext(e: Eintrag) {
  return normal([e.titel, e.thema, e.bereich, e.text.replace(/!\[[^\]]*\]\([^)]*\)|\]\([^)]*\)/g, " "), ...e.schlagworte, ...e.anhaenge].filter(Boolean).join(" "));
}
