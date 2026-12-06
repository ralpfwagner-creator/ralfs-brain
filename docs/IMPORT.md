# Import aus OneNote

Quelle sind die OneNote-Notizbücher „Important 2 Know“, „PC“, „Bibelflash“, „Fototechnik“, „Restaurants“
(und „Gedichte“, „Autos“, sobald sie in OneNote am PC geöffnet sind). Aus jeder Seite wird ein Eintrag:
Thema = Notizbuch („Important 2 Know“ → „Important to Know“), Bereich = Abschnitt (außer „Pages“).

1. `powershell -ExecutionPolicy Bypass -File tools\onenote-export.ps1` – exportiert die Notizbücher nur lesend nach `import/onenote/`
   (einzelne: `-Notebooks "Gedichte","Autos"`)
2. `npm run onenote` – wandelt alle **noch nicht importierten** Seiten um (Text → Markdown mit Überschriften, Listen,
   Tabellen, Links; Bilder an ihrer Stelle; PDF-Anhänge), baut `data/index.json` und kopiert alles nach Dropbox.

Schon importierte Seiten stehen in `data/import-status.json` und werden übersprungen, damit in der App
Bearbeitetes nicht überschrieben wird. `npm run onenote -- --neu Bibelflash/Zitate` wandelt gezielt neu um.
