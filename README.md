# AL3Dprint

[![Tests](https://github.com/mrprimeminister6/AL3Dprint/actions/workflows/tests.yml/badge.svg)](https://github.com/mrprimeminister6/AL3Dprint/actions/workflows/tests.yml)
[![Version](https://img.shields.io/badge/Version-0.7.0-c47f17)](CHANGELOG.md)
[![Lizenz: frei für Schulen](https://img.shields.io/badge/Lizenz-frei%20f%C3%BCr%20Schulen-blue)](LICENSE.md)
![Offline](https://img.shields.io/badge/l%C3%A4uft-offline-2e8b57)

Kindgerechte 3D-Druck-App für die Schule: **CAD-Software** zum Konstruieren und **Slicer** zum Vorbereiten des Drucks in einer einzigen HTML-Datei. Gemacht für die Creality-Drucker **K2** und **SPARKX i7**.

- Läuft komplett **offline** im Browser (Chrome oder Edge empfohlen)
- **Kein Konto, keine Cloud, keine Netzwerkverbindung zum Drucker**: Datenschutzfreundlich, alles bleibt auf dem Schulcomputer
- Der fertige G-Code kommt per **USB-Stick** zum Drucker

> **Status:** Version 0.7.0, im Browser getestet, **noch nicht auf den echten Druckern geprüft**. Bitte vor dem Einsatz in der Klasse einen Probedruck pro Drucker machen (siehe [Lehrpersonen-Anleitung](docs/LEHRPERSONEN.md)).

![CAD-Software von AL3Dprint mit Würfel, Zylinder-Loch, Stern und Herz](docs/bilder/cad-software.png)

<table>
<tr>
<td><img src="docs/bilder/slicer-ueberhang-check.png" alt="Slicer: Überhang-Check färbt die Unterseite eines Pilzes rot"></td>
<td><img src="docs/bilder/slicer-schichten.png" alt="Slicer: Schichtvorschau mit Support"></td>
</tr>
<tr>
<td align="center"><sub>Überhang-Check: Wo hängt das Objekt in der Luft?</sub></td>
<td align="center"><sub>Schichten ansehen und Stützen kontrollieren</sub></td>
</tr>
</table>

## Schnellstart

1. Die neueste [`AL3Dprint.html` unter *Releases*](https://github.com/mrprimeminister6/AL3Dprint/releases/latest) herunterladen (oder [`dist/AL3Dprint.html`](dist/AL3Dprint.html)) und auf einen USB-Stick (oder den Schulcomputer) kopieren.
2. Doppelklick: Die Datei öffnet sich im Browser.
3. Die Kinder geben zuerst ihren Vornamen und den Projektnamen ein.
4. Einmal pro Computer unter Einstellungen den Ordner wählen, in dem AL3Dprint.html liegt. Dann speichert die App automatisch so:

```
USB-Stick/
  AL3Dprint.html
  STL/        2026-11-26_1430_Lea_Rakete.stl
  G-Code/     2026-11-26_1435_Lea_Rakete_K2.gcode
  Projekte/   2026-11-26_1432_Lea_Rakete.schulcad
```

## Online ausprobieren

**https://mrprimeminister6.github.io/AL3Dprint/**

Die App wird einmal von GitHub geladen und läuft danach ganz im Browser. Für den Unterricht ist die Datei auf dem USB-Stick empfohlen, weil dann gar keine Internetverbindung nötig ist (siehe [Datenschutz](docs/DATENSCHUTZ.md)).

## Was die App kann

### 1 · CAD-Software (an Tinkercad angelehnt)
- **Formen:** Würfel, Zylinder, Kugel, Halbkugel, Kegel, Pyramide, Dach, Keil, Ring, Rohr, Stern, Herz, Text, **Kritzeln** (eigene Form von Hand zeichnen, wie Scribble in Tinkercad: Zeichnen, Radieren, Form zeichnen, Form radieren, Live-Vorschau) sowie Loch-Würfel und Loch-Zylinder
- **Werkzeuge:** Körper/Loch, 13 Farben, Gruppieren (Löcher werden ausgeschnitten), Gruppierung lösen, Ausrichten, Spiegeln, Ablegen, Kopie, Löschen, Rückgängig/Wiederholen, Raster 0,1 bis 10 mm
- **Grössen immer sichtbar:** Masslinien (B, T, H), Grösse beim Darüberfahren, Gesamtgrösse, Massstab, 1-Franken-Stück zum Vergleich
- **Magnet** (Einrasten an Kanten, Aufsetzen auf andere Formen) und **Messen** zwischen zwei Punkten
- **Griffe im 3D-Fenster:** Grösse ändern, anheben, drehen (in 15°-Schritten, mit Shift in 1°-Schritten)
- **Dateien:** Projekte speichern und öffnen (`.schulcad`), STL importieren und exportieren, automatisches Zwischenspeichern
- **«An den Slicer»** übergibt das Objekt direkt in den Slicer
- **Hilfe beim Darüberfahren:** Name nach 0,6 s, Erklärung mit Bild nach 3 s

### 2 · Slicer – acht Schritte, einer nach dem anderen
1. Objekt laden (STL/OBJ, aus der CAD-Software oder ein Übungsbeispiel)
2. Drucker wählen
3. Lage und Grösse: drehen, kippen, Fläche aufs Bett legen, skalieren, mehrere Objekte verschieben und anordnen
4. Überhänge prüfen: zuerst selbst Fähnchen setzen, dann färbt der Check grün / gelb / rot
5. Druckeinstellungen – nichts ist vorgewählt, die Kinder entscheiden selbst:
   Qualität, Füllung, Füllmuster (Linien, Gitter, Dreiecke, Waben), Support, Haftrand, Haftrand für Stützen
6. Slicen und Schichten ansehen
7. Stützen kontrollieren und eigene Stützen setzen
8. G-Code speichern, mit USB-Anleitung für den jeweiligen Drucker

### Für alle
- **Kontrast-Knopf:** Schwarz-Weiss, kräftige Rahmen, grössere Schrift
- **Name und Projekt** zu Beginn, beides steht in jedem Dateinamen (mit Datum und Uhrzeit)
- **Speichern auf den Stick** in die Ordner STL, G-Code und Projekte neben der HTML-Datei (Chrome/Edge)
- **Einstellungen:** Stick-Ordner, Einstellungsdatei zum Übertragen auf andere Computer
- **Mehrfarbiger Druck (CFS, bis 4 Farben):** nur nach Freischaltung durch eine Lehrperson. Kinder sehen den Hinweis schon beim Planen. Ein mehrfarbiger G-Code lässt sich nur mit dem Passwort der Lehrperson speichern.

## Für Lehrpersonen
- [Anleitung für Lehrpersonen](docs/LEHRPERSONEN.md): Einrichten, Passwort, Mehrfarbendruck, feste Druckeinstellungen, Probedruck, Druck per USB-Stick
- [Datenschutz](docs/DATENSCHUTZ.md): Welche Daten die App verarbeitet und wo sie bleiben

## Entwicklung

```
src/            Quelldateien
  index.html    Seitengerüst und Grund-CSS (mit Platzhaltern für die Skripte)
  engine.js     Slicing-Engine und G-Code (läuft auch im Web Worker)
  shapes.js     Übungsbeispiele des Slicers
  settings.js   Einstellungen, Speicherorte, Kontrast, Lehrpersonen-Bereich
  tips.js       Erklär-Tooltips mit Bildern
  cad-core.js   CAD-Formen, CSG (Löcher/Gruppieren), Transformationen
  cad-ui.js     CAD-Oberfläche
  app.js        Slicer-Oberfläche
  cad.css       Stile für CAD, Tooltips, Dialoge und Kontrastmodus
build.py        baut dist/AL3Dprint.html
tests/run.js    Schnelltests (Engine, Support, Füllmuster, CSG, Mehrfarbig)
dist/           fertige Einzeldatei
docs/           Anleitungen, Datenschutz, Bilder, Release-Notizen
.github/        automatische Tests, Vorlagen für Issues und Pull Requests
```

```bash
python3 build.py      # dist/AL3Dprint.html neu bauen
node tests/run.js     # Tests ausführen
```

Keine externen Bibliotheken, keine Abhängigkeiten. Nach jeder Änderung in `src/` neu bauen und `dist/AL3Dprint.html` mit einchecken.

## Mitmachen und Rückmeldungen
Fehler, Ideen und vor allem **Rückmeldungen zu Probedrucken** auf K2 und SPARKX i7 sind sehr willkommen: [Issue erstellen](https://github.com/mrprimeminister6/AL3Dprint/issues/new/choose). Wer am Code mitarbeiten möchte, findet alles Nötige in [CONTRIBUTING.md](CONTRIBUTING.md).

## Quellen
- Start-, End- und Farbwechsel-G-Code: offizielle Creality-Profile in [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer/tree/main/resources/profiles/Creality/machine)
- Korrektur SPARKX i7 Start-G-Code: [OrcaSlicer Issue #15201](https://github.com/OrcaSlicer/OrcaSlicer/issues/15201)
- USB-Druck SPARKX i7: [Creality Wiki](https://wiki.creality.com/en/sparkx/i7/usb-drive-printing)
- CSG-Verfahren nach Evan Wallace (csg.js)

Details: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Änderungen: [CHANGELOG.md](CHANGELOG.md).

## Lizenz
**Frei nutzbar für Schulen.** AL3Dprint steht unter der [PolyForm Noncommercial License 1.0.0](LICENSE.md):

- ✅ **Schulen und andere Bildungseinrichtungen** dürfen die App kostenlos nutzen, kopieren, an andere Schulen weitergeben und anpassen, auch öffentliche Schulen und Verwaltungen.
- ✅ Auch **private, nicht-kommerzielle Nutzung** (z. B. zu Hause, Hobby, Forschung) ist erlaubt.
- ❌ **Kommerzielle Nutzung** ist nicht erlaubt, z. B. die App verkaufen oder in ein kostenpflichtiges Produkt oder einen bezahlten Kurs einbauen. Wer das möchte, fragt bitte nach.
- Beim Weitergeben müssen der Lizenztext (oder der Link darauf) und die Zeile «Required Notice» mitgegeben werden.

Rechtlich verbindlich ist nur der englische Lizenztext in [LICENSE.md](LICENSE.md). AL3Dprint ist ein unabhängiges Schulprojekt und steht in keiner Verbindung zu Creality oder Autodesk.
