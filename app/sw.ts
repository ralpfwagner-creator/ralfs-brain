/// <reference lib="webworker" />
// Service Worker: App ohne Netz starten (Workbox-Precache) – mit Selbstheilung.
// iOS hat die Offline-Kopie nach einem Update schon einmal geleert, ohne den Service Worker
// zu entfernen. Workbox holt fehlende Dateien dann zwar aus dem Netz, legt sie aber nicht
// wieder ab: Im Flugmodus kam „FetchEvent.respondWith received an error“. Deshalb wird bei
// jedem Start mit Netz geprüft, ob alles da ist, und Fehlendes nachgeladen.
import { cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { cacheNames, clientsClaim } from "workbox-core";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

const manifest = self.__WB_MANIFEST;

// wie zuvor (registerType "autoUpdate"): neue Version sofort übernehmen
self.skipWaiting();
clientsClaim();

// Bei jedem Seitenaufruf im Hintergrund prüfen (nie zweimal gleichzeitig; ist alles da, sind
// das nur ein paar Nachschläge im Cache). Muss VOR precacheAndRoute registriert werden:
// Hinter dem Workbox-Router wird dieser Listener nicht mehr aufgerufen (im Test belegt).
let running: Promise<number> | null = null;
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate" || running) return;
  running = repair().catch(() => 0).finally(() => { running = null; });
  event.waitUntil(running);
});

precacheAndRoute(manifest);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html"), { denylist: [/^\/daten\//] }));

/** Fehlende Dateien der Offline-Kopie nachladen; ohne Netz sofort aufhören */
async function repair(): Promise<number> {
  const cache = await caches.open(cacheNames.precache);
  let added = 0;
  for (const entry of manifest) {
    const url = typeof entry === "string" ? entry : entry.url;
    const key = getCacheKeyForURL(url);
    if (!key || (await cache.match(key))) continue;
    try {
      const res = await fetch(url, { cache: "reload" });
      if (res.ok && !res.redirected) {
        await cache.put(key, res);
        added++;
      }
    } catch {
      break; // kein Netz – beim nächsten Start
    }
  }
  return added;
}
