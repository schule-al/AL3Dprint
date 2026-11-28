# Datenschutz bei AL3Dprint

AL3Dprint wurde so gebaut, dass Schülerinnen und Schüler 3D-Druck lernen können, **ohne dass Daten die Schule verlassen**.

## Kurz gesagt

| Frage | Antwort |
|---|---|
| Braucht man ein Konto? | Nein. |
| Werden Daten ins Internet geschickt? | Nein. Die App lädt nichts nach und sendet nichts. |
| Gibt es Werbung, Tracking oder Statistiken? | Nein. |
| Verbindet sich die App mit dem Drucker? | Nein. Der G-Code kommt per USB-Stick zum Drucker. |
| Wo liegen die Dateien? | Auf dem Schulcomputer bzw. dem USB-Stick, sonst nirgends. |

## Welche Daten die App verarbeitet

- **Vorname und Projektname** des Kindes. Sie stehen im Dateinamen (z. B. `2026-11-26_1435_Lea_Rakete_K2.gcode`) und in der Kopfzeile der gespeicherten Dateien. Als aktive Anmeldung werden sie nur für die laufende Browser-Sitzung gemerkt (`sessionStorage`) und beim Schliessen des Tabs vergessen.
- **Zwischenspeicher der CAD-Arbeit** (das zuletzt bearbeitete Projekt mit Vorname und Projektname, damit man auf einem geteilten Computer weiterarbeiten kann) und **Einstellungen** (Kontrast, Speicherort, Lehrpersonen-Einstellungen) liegen im Speicher des Browsers auf diesem Computer (`localStorage`). Sie verlassen den Computer nicht.
- **Gespeicherte Dateien** (`.schulcad`, `.stl`, `.gcode`) landen im gewählten Ordner auf dem Stick oder im Download-Ordner.

Es empfiehlt sich, dass Kinder **nur ihren Vornamen** (oder ein Kürzel) eingeben.

## Online-Version (GitHub Pages)

Wird die App über GitHub Pages im Browser geöffnet, lädt der Browser die Datei einmal von den Servern von GitHub. Dabei sieht GitHub technisch bedingt die IP-Adresse und den Browser, wie bei jeder Webseite. Danach läuft alles lokal, auch die Arbeit der Kinder wird nicht an GitHub übertragen.

**Für den Unterricht empfohlen** ist trotzdem die Datei `AL3Dprint.html` auf dem USB-Stick oder dem Schulcomputer: Dann findet überhaupt keine Verbindung ins Internet statt.

## Lehrpersonen-Passwort

Das Passwort schützt die Freischaltung des Mehrfarbendrucks vor Kindern. Es ist **keine echte Zugangssicherung**, weil die App vollständig im Browser läuft. Bitte kein Passwort verwenden, das auch anderswo genutzt wird.
