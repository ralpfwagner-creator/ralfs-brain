// "App key" aus der Dropbox App Console (https://www.dropbox.com/developers/apps).
// Der App key ist nicht geheim – das "App secret" wird NICHT benötigt (PKCE).
// Dropbox-App „Ralfs BRAIN“ (Einrichtung: docs/ANLEITUNG-Dropbox.md)
export const DROPBOX_APP_KEY = '27uppwlsknq13hj';

// Dateien im App-Ordner Dropbox/Apps/Ralfs BRAIN App/
//   index.json                       alle Einträge + Bild-Versionen + gelöschte (schreiben App und PC)
//   eintraege/<id>/eintrag.json       einzelner Eintrag
//   eintraege/<id>/b1.jpg, b1_k.jpg   Bilder und Vorschaubilder
//   eintraege/<id>/<anhang>           angehängte Dateien (PDF …)
export const DBX_INDEX = '/index.json';
export const dbxDatei = (id: string, datei: string) => `/eintraege/${id}/${datei}`;
