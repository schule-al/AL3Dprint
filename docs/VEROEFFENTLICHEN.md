# AL3Dprint veröffentlichen – Checkliste

Alles ist vorbereitet. Diese Schritte macht die Projektleitung selbst, wenn es losgehen soll. Reihenfolge einhalten.

## Vorher (einmalig)

- [ ] **Lizenz prüfen:** Vorgeschlagen ist die [MIT-Lizenz](../LICENSE) (alle dürfen die App frei nutzen, verändern und weitergeben, solange der Lizenztext dabei bleibt). Wer etwas anderes möchte, ersetzt `LICENSE` vor dem Veröffentlichen.
- [ ] **Name im Copyright** in `LICENSE` prüfen («Nic und Mitwirkende von AL3Dprint»).
- [ ] Optional: **Probedruck** auf K2 und SPARKX i7 (siehe [LEHRPERSONEN.md](LEHRPERSONEN.md)). Ohne Probedruck bleibt der Hinweis «noch nicht auf den echten Druckern geprüft» im README stehen.

## Veröffentlichen

1. **Pull Request zusammenführen**
   Auf GitHub unter *Pull requests* den PR «Veröffentlichung vorbereiten» öffnen → *Merge pull request* → *Confirm merge*.

2. **Repository öffentlich machen**
   *Settings* → ganz unten *Danger Zone* → *Change repository visibility* → *Make public* → bestätigen.

3. **GitHub Pages einschalten** (App online öffnen)
   *Settings* → *Pages* → *Source*: «Deploy from a branch» → Branch `main`, Ordner `/ (root)` → *Save*.
   Nach 1–2 Minuten läuft die App unter https://mrprimeminister6.github.io/AL3Dprint/

4. **Release veröffentlichen** (Download für Schulen)
   *Releases* → Entwurf **«AL3Dprint 0.7.0»** öffnen → *Edit* → bei *Attach binaries* die Datei `dist/AL3Dprint.html` hineinziehen → *Publish release*.
   Damit entsteht auch das Tag `v0.7.0`, und die Links im CHANGELOG funktionieren.

5. **Website-Link eintragen**
   Startseite des Repos → Zahnrad neben *About* → *Website*: «Use your GitHub Pages website» anhaken → *Save changes*.

## Danach kurz prüfen

- [ ] https://mrprimeminister6.github.io/AL3Dprint/ öffnet die App
- [ ] Unter *Actions* ist der Lauf «Tests» grün
- [ ] Release-Seite zeigt `AL3Dprint.html` zum Herunterladen
- [ ] README zeigt die Bilder

## Spätere Versionen

1. Änderungen in `src/`, `python3 build.py`, `node tests/run.js`
2. In `CHANGELOG.md` den Abschnitt «Unveröffentlicht» in `[x.y.z] – Datum` umbenennen und unten einen Link ergänzen
3. Versionsnummer in `src/engine.js` (G-Code-Kopfzeile) und im README-Status anpassen
4. Neues Release mit Tag `vx.y.z` und angehängter `AL3Dprint.html`
