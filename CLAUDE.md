# Ralfs BRAIN App – Projektwissen für Claude

Persönliche Wissenssammlung (Einträge mit Thema, Bereich, Markdown-Text, Bildern, Anhängen): PWA auf GitHub Pages,
Daten in Dropbox `Apps/Ralfs BRAIN App`. Adresse: https://ralpfwagner-creator.github.io/ralfs-brain/
Anleitungen: `docs/ANLEITUNG-Installation.md`, `docs/ANLEITUNG-Dropbox.md`, `docs/IMPORT.md`. Übersicht: `..\PROJEKTE.md`.
Geschwister der WHISKY App (gleicher Aufbau).

## Technik und Ablauf
- `app/` Oberfläche (Vite, Dev-Port 5182), `shared/` Datenformat, `tools/` Import und Windows-Starter.
- Import aus OneNote („Important 2 Know“, „PC“, „Bibelflash“, „Fototechnik“, „Restaurants“; offen: „Gedichte“, „Autos“):
  `tools\onenote-export.ps1`, dann `npm run onenote` (nur neue Seiten; `data/import-status.json`).
- `npm run nach-dropbox` gleicht `data/` mit Dropbox ab (inkl. in der App Angelegtem und Löschungen).
- `git push` auf `main` veröffentlicht.

## Regeln
- `data/` und `import/` sind privat und nicht im Git; das Repository ist öffentlich.

## Stand (18.12.2026)
- Sauber committet und gepusht.
