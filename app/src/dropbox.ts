// Dropbox-Anbindung direkt aus dem Browser (OAuth 2 mit PKCE, ohne Server).
import { DROPBOX_APP_KEY } from './config.ts';

export class ConflictError extends Error {}

// Browser bitten, Anmeldung und Zwischenspeicher dieser Seite nie selbst aufzuräumen
void navigator.storage?.persist?.().catch(() => false);

const b64url = (bytes: Uint8Array) => {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const redirectUri = () => location.origin + import.meta.env.BASE_URL;

function konto(APP_KEY: string, prefix: string) {
  const LS = {
    refresh: `${prefix}.refresh`,
    access: `${prefix}.access`,
    exp: `${prefix}.exp`,
    account: `${prefix}.account`,
  };
  const PKCE = `${prefix}.pkce`;

  const isConfigured = () => APP_KEY.length > 0;
  const isConnected = () => isConfigured() && !!localStorage.getItem(LS.refresh);
  const accountName = () => localStorage.getItem(LS.account) ?? undefined;

  async function startLogin() {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, hash: location.hash }));
    const p = new URLSearchParams({
      client_id: APP_KEY,
      response_type: 'code',
      code_challenge: b64url(new Uint8Array(hash)),
      code_challenge_method: 'S256',
      token_access_type: 'offline',
      redirect_uri: redirectUri(),
      state,
    });
    location.assign('https://www.dropbox.com/oauth2/authorize?' + p);
  }

  /** Verarbeitet die Rückkehr von der Dropbox-Anmeldung. true = neu verbunden. */
  async function handleRedirect(): Promise<boolean> {
    const u = new URL(location.href);
    const code = u.searchParams.get('code');
    const error = u.searchParams.get('error');
    if (!code && !error) return false;
    const saved = JSON.parse(sessionStorage.getItem(PKCE) ?? 'null');
    if (!saved) return false; // Anmeldung gehört zum anderen Konto
    sessionStorage.removeItem(PKCE);
    history.replaceState(null, '', redirectUri() + (saved.hash ?? ''));
    if (error) throw new Error('Dropbox-Anmeldung wurde abgebrochen.');
    if (!saved || saved.state !== u.searchParams.get('state')) throw new Error('Ungültige Antwort von Dropbox.');
    const r = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        code: code!,
        grant_type: 'authorization_code',
        code_verifier: saved.verifier,
        client_id: APP_KEY,
        redirect_uri: redirectUri(),
      }),
    });
    if (!r.ok) throw new Error('Dropbox-Anmeldung fehlgeschlagen: ' + (await r.text()));
    saveTokens(await r.json());
    try {
      const acc = await rpc('users/get_current_account', null);
      localStorage.setItem(LS.account, acc.name?.display_name ?? acc.email ?? 'Dropbox');
    } catch { /* Name ist optional */ }
    return true;
  }

  function saveTokens(t: { access_token: string; expires_in: number; refresh_token?: string }) {
    if (t.refresh_token) localStorage.setItem(LS.refresh, t.refresh_token);
    localStorage.setItem(LS.access, t.access_token);
    localStorage.setItem(LS.exp, String(Date.now() + t.expires_in * 1000));
  }

  function clearTokens() {
    Object.values(LS).forEach((k) => localStorage.removeItem(k));
  }

  // Nur eine Erneuerung gleichzeitig: beim Start fragen viele Bilder und Dateien auf einmal nach dem Token
  let erneuerung: Promise<string> | null = null;

  async function token(force = false): Promise<string> {
    const access = localStorage.getItem(LS.access);
    const exp = Number(localStorage.getItem(LS.exp) ?? 0);
    if (!force && access && Date.now() < exp - 60_000) return access;
    if (!erneuerung) erneuerung = erneuern().finally(() => { erneuerung = null; });
    return erneuerung;
  }

  // Die Anmeldung wird nur gelöscht, wenn Dropbox den Schlüssel ausdrücklich ablehnt (widerrufen).
  // Bei allem anderen (kein Netz nach dem Neustart, Dropbox überlastet …) bleibt die Verbindung bestehen.
  async function erneuern(): Promise<string> {
    const refresh = localStorage.getItem(LS.refresh);
    if (!refresh) throw new Error('Nicht mit Dropbox verbunden.');
    let r: Response;
    try {
      r = await fetch('https://api.dropboxapi.com/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: APP_KEY }),
      });
    } catch {
      throw new Error('Dropbox ist gerade nicht erreichbar – die Verbindung bleibt bestehen.');
    }
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      localStorage.setItem(`${prefix}.fehler`, new Date().toISOString() + ' ' + r.status + ' ' + text.slice(0, 300));
      if (text.includes('invalid_grant') && localStorage.getItem(LS.refresh) === refresh) {
        clearTokens();
        throw new Error('Dropbox hat die Verbindung aufgehoben – bitte neu verbinden.');
      }
      throw new Error('Dropbox: ' + r.status + ' – die Verbindung bleibt bestehen, nächster Versuch beim nächsten Abgleich.');
    }
    const t = await r.json();
    saveTokens(t);
    return t.access_token;
  }

  async function call(url: string, init: (tok: string) => RequestInit): Promise<Response> {
    let r = await fetch(url, init(await token()));
    if (r.status === 401) r = await fetch(url, init(await token(true)));
    return r;
  }

  async function rpc(endpoint: string, arg: unknown) {
    const r = await call('https://api.dropboxapi.com/2/' + endpoint, (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify(arg),
    }));
    if (!r.ok) throw new Error(`Dropbox ${endpoint}: ${r.status} ${await r.text()}`);
    return r.json();
  }

  /** Liefert die Revision der Datei oder null, wenn es sie (noch) nicht gibt. */
  async function getRev(path: string): Promise<string | null> {
    const r = await call('https://api.dropboxapi.com/2/files/get_metadata', (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }));
    if (r.status === 409) return null;
    if (!r.ok) throw new Error('Dropbox get_metadata: ' + r.status);
    return (await r.json()).rev;
  }

  async function download(path: string): Promise<string | null> {
    const r = await call('https://content.dropboxapi.com/2/files/download', (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Dropbox-API-Arg': JSON.stringify({ path }) },
    }));
    if (r.status === 409) return null;
    if (!r.ok) throw new Error('Dropbox download: ' + r.status);
    return r.text();
  }

  /** Lädt hoch. Mit rev nur, wenn die Datei seitdem nicht geändert wurde (sonst ConflictError). */
  async function upload(path: string, content: string, rev: string | null): Promise<string> {
    const arg = {
      path,
      mode: rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' },
      autorename: false,
      mute: true,
    };
    const r = await call('https://content.dropboxapi.com/2/files/upload', (tok) => ({
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + tok,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify(arg),
      },
      body: content,
    }));
    if (r.status === 409) {
      const text = await r.text();
      if (text.includes('conflict')) throw new ConflictError('Konflikt');
      throw new Error('Dropbox upload: ' + text);
    }
    if (!r.ok) throw new Error('Dropbox upload: ' + r.status);
    return (await r.json()).rev;
  }

  async function logout() {
    try {
      const tok = localStorage.getItem(LS.access);
      if (tok) await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } });
    } catch { /* egal */ }
    clearTokens();
  }

  /** Lädt eine Datei als Blob (für Bilder). null, wenn es sie nicht gibt. */
  async function downloadBlob(path: string): Promise<Blob | null> {
    const r = await call('https://content.dropboxapi.com/2/files/download', (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Dropbox-API-Arg': JSON.stringify({ path }) },
    }));
    if (r.status === 409) return null;
    if (!r.ok) throw new Error('Dropbox download: ' + r.status);
    return r.blob();
  }

  /** Lädt eine Datei hoch und überschreibt eine vorhandene (Bilder, eintrag.json).
   *  Mit umbenennen=true bekommt eine gleichnamige Datei stattdessen einen neuen Namen (Eingang). */
  async function uploadBlob(path: string, inhalt: Blob, umbenennen = false): Promise<string> {
    const arg = { path, mode: umbenennen ? { '.tag': 'add' } : { '.tag': 'overwrite' }, autorename: umbenennen, mute: true };
    const r = await call('https://content.dropboxapi.com/2/files/upload', (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': JSON.stringify(arg) },
      body: inhalt,
    }));
    if (!r.ok) throw new Error('Dropbox upload: ' + r.status + ' ' + (await r.text()));
    return (await r.json()).rev;
  }

  /** Dateinamen in einem Ordner (ohne Unterordner). Leere Liste, wenn es den Ordner nicht gibt. */
  async function listFolder(path: string): Promise<string[]> {
    const r = await call('https://api.dropboxapi.com/2/files/list_folder', (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }));
    if (r.status === 409) return [];
    if (!r.ok) throw new Error('Dropbox list_folder: ' + r.status);
    const d = await r.json();
    return d.entries.filter((e: { '.tag': string }) => e['.tag'] === 'file').map((e: { name: string }) => e.name);
  }

  /** Löscht Datei oder Ordner. Gibt es sie nicht (mehr), ist das auch recht. */
  async function remove(path: string): Promise<void> {
    const r = await call('https://api.dropboxapi.com/2/files/delete_v2', (tok) => ({
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }));
    if (r.status === 409) return;
    if (!r.ok) throw new Error('Dropbox delete: ' + r.status);
  }

  return { isConfigured, isConnected, accountName, startLogin, handleRedirect, getRev, download, upload, logout, downloadBlob, uploadBlob, listFolder, remove };
}

// Eigene Dropbox-App: Einträge, Bilder, Anhänge
export const { isConfigured, isConnected, accountName, startLogin, handleRedirect, getRev, download, upload, logout, downloadBlob, uploadBlob, listFolder, remove } = konto(DROPBOX_APP_KEY, 'brain.dbx');
