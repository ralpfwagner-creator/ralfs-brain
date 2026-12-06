import { useEffect, useState } from "react";
import * as dbx from "./dropbox.ts";
import { quelle, synchronisiere, trennen, useSyncStatus } from "./daten.ts";

const TEXT: Record<string, string> = {
  lokal: "Lokal (PC)",
  laeuft: "Gleiche ab …",
  synchron: "Mit Dropbox synchron",
  offline: "Offline",
  fehler: "Sync-Fehler",
  getrennt: "Nicht verbunden",
};

export function SyncAnzeige({ oeffnen }: { oeffnen: () => void }) {
  const s = useSyncStatus();
  return (
    <button className={`sync sync-${s.zustand}`} onClick={oeffnen} title="Einstellungen">
      <span className="punkt" />{TEXT[s.zustand]} <span aria-hidden>⚙</span>
    </button>
  );
}

export function Einstellungen({ fehler, schliessen }: { fehler: string | null; schliessen: () => void }) {
  const s = useSyncStatus();
  const [, neu] = useState(0);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") schliessen(); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [schliessen]);

  const verbunden = dbx.isConnected();
  return (
    <div className="dialog-hintergrund" onClick={schliessen}>
      <div className="dialog" role="dialog" aria-label="Einstellungen" onClick={e => e.stopPropagation()}>
        <button className="dialog-zu" onClick={schliessen} aria-label="Schließen">✕</button>
        <h2>Dropbox</h2>
        {fehler && <p className="fehler">{fehler}</p>}
        {!dbx.isConfigured() ? (
          <p>Die Dropbox-Anbindung ist noch nicht eingerichtet: In <code>app/src/config.ts</code> fehlt der App key (Anleitung: <code>docs/ANLEITUNG-Dropbox.md</code>). Am PC zeigt die App die Einträge aus dem Projektordner.</p>
        ) : verbunden ? (
          <>
            <p>Verbunden{dbx.accountName() ? ` als ${dbx.accountName()}` : ""}.</p>
            <p className="leise">
              {TEXT[s.zustand]}
              {s.zeit && ` · zuletzt ${new Date(s.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`}
            </p>
            {s.meldung && <p className="fehler">{s.meldung}</p>}
            <div className="knoepfe">
              <button className="knopf" onClick={() => void synchronisiere().catch(() => {})}>Jetzt synchronisieren</button>
              <button className="knopf leise" onClick={() => void trennen().then(() => neu(x => x + 1))}>Verbindung trennen</button>
            </div>
          </>
        ) : (
          <>
            <p>
              Einträge, Bilder und Anhänge liegen in deiner Dropbox
              (<code>Apps/Ralfs BRAIN App</code>). Nach dem Verbinden sind sie auf jedem Gerät da.
            </p>
            {quelle() === "lokal" && <p className="leise">Ohne Verbindung zeigt die App am PC die Einträge aus dem Projektordner.</p>}
            <div className="knoepfe">
              <button className="knopf" onClick={() => void dbx.startLogin()}>Mit Dropbox verbinden</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
