# Dropbox einrichten

**Adresse der App:** https://ralpfwagner-creator.github.io/ralfs-brain/ (sobald veröffentlicht)

Die App speichert Einträge, Bilder und Anhänge in deiner Dropbox im Ordner `Dropbox/Apps/Ralfs BRAIN/`.
Dafür braucht es einmalig eine eigene „Dropbox-App“ – genau wie bei Rezepte, Whisky und ToDo.

## 1. Dropbox-App anlegen (einmalig, ca. 3 Minuten)

1. https://www.dropbox.com/developers/apps öffnen und anmelden.
2. **„Create app“** klicken.
   - **Choose an API:** „Scoped access“
   - **Choose the type of access:** **„App folder“**
   - **Name your app:** `Ralfs BRAIN` (ist der Name vergeben, einen ähnlichen wählen und Claude Bescheid geben)
3. Reiter **„Permissions“**: diese Haken setzen und unten **„Submit“** klicken:
   `files.metadata.read`, `files.content.read`, `files.content.write`
4. Reiter **„Settings“**:
   - Unter **„OAuth 2 → Redirect URIs“** eintragen und jeweils **„Add“** klicken:
     `http://localhost:5182/` (am PC) und `https://ralpfwagner-creator.github.io/ralfs-brain/` (veröffentlichte App)
   - **„Allow public clients (Implicit Grant & PKCE)“** auf **„Allow“**.
   - Den **„App key“** kopieren (das „App secret“ wird nicht gebraucht).
5. Den App key in `app/src/config.ts` bei `DROPBOX_APP_KEY` eintragen – oder Claude geben.

## 2. Verbinden und Einträge hochladen

1. App öffnen → oben rechts auf die Statusanzeige (⚙) → **„Mit Dropbox verbinden“** → **„Zulassen“**.
   Dropbox legt dabei den Ordner `Apps/Ralfs BRAIN` an.
2. Am PC: `npm run nach-dropbox` kopiert alle Einträge und Bilder in diesen Ordner; der Dropbox-Client lädt sie hoch.

## Gut zu wissen

| Thema | Erklärung |
|---|---|
| **Abgleich** | Beim Öffnen der App, beim Zurückwechseln zur App und jede Minute. |
| **Neu / Bearbeiten / Löschen** | Geht auf jedem Gerät und landet sofort in Dropbox. Die anderen Geräte sehen es beim nächsten Abgleich. |
| **PC-Projektordner** | `npm run nach-dropbox` holt in der App Angelegtes/Bearbeitetes nach `data/` und übernimmt Löschungen. |
| **Offline** | Einmal angesehene Einträge und Bilder bleiben auf dem Gerät. |
| **Datenschutz** | Die veröffentlichte App enthält keine Einträge. Ohne Dropbox-Anmeldung zeigt sie nichts an. |
