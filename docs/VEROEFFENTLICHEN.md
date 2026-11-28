# AL3Dprint veröffentlichen – Checkliste

Alles ist vorbereitet. Diese Schritte macht die Projektleitung selbst, wenn es losgehen soll. Reihenfolge einhalten.

## Vorher (einmalig)

- [x] **Lizenz:** frei nutzbar für Schulen = [PolyForm Noncommercial 1.0.0](../LICENSE.md). Schulen, Bildungseinrichtungen und private Nutzung erlaubt, kommerzielle Nutzung nicht. (Hinweis: Damit gilt AL3Dprint nicht als «Open Source» im engen Sinn, sondern als «Source Available». Für Schulen macht das keinen Unterschied.)
- [ ] **Name im Copyright** in der ersten Zeile von `LICENSE.md` prüfen («Nic und Mitwirkende von AL3Dprint»).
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
   Startseite des Repos → rechts *Releases* → *Create a new release* (bzw. *Draft a new release*):
   - *Choose a tag*: `v0.7.0` eintippen → «Create new tag: v0.7.0 on publish», Ziel `main`
   - *Release title*: `AL3Dprint 0.7.0`
   - *Description*: den ganzen Text aus [`docs/releases/v0.7.0.md`](releases/v0.7.0.md) hineinkopieren (dort oben rechts auf «Raw» klicken, alles markieren, kopieren)
   - Bei *Attach binaries* die Datei `dist/AL3Dprint.html` hineinziehen
   - *Set as the latest release* angehakt lassen → *Publish release*

   Damit entsteht das Tag `v0.7.0`, und die Links im CHANGELOG funktionieren.

5. **Beschreibung, Website und Themen eintragen**
   Startseite des Repos → Zahnrad neben *About*:
   - *Description*: `Kindgerechte 3D-Druck-App für die Schule: CAD-Software und Slicer in einer HTML-Datei, offline, für Creality K2 und SPARKX i7.`
   - *Website*: «Use your GitHub Pages website» anhaken
   - *Topics*: `3d-printing` `slicer` `cad` `education` `school` `creality` `offline-first` `gcode` `german`
   - *Save changes*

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
