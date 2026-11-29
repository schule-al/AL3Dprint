# Changelog

Alle wichtigen Änderungen an AL3Dprint. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

## [0.7.2] – 2026-11-29
### Geändert
- **Schlichte Symbole statt Schriftzeichen:** Die Knöpfe «Fähnchen setzen», «Stütze setzen», «Zeichnung bearbeiten» und Abspielen/Pause bei «Schichten ansehen» zeigen jetzt gezeichnete Linien-Symbole statt Zeichen wie ⚑, ✚, ✎ oder ❚❚. So sehen sie auf allen Geräten gleich aus.

## [0.7.1] – 2026-11-28
### Geändert (CAD-Software)
- **Kritzeln ist leichter zu finden:** eigener Knopf «Kritzeln» in der Werkzeugleiste oben. In der Formen-Liste steht «Kritzeln» jetzt gleich in der zweiten Reihe (neben «Text»), damit man auf Laptops nicht nach unten scrollen muss.

## [0.7.0] – 2026-11-26
### Geändert (CAD-Software)
- **Kritzeln funktioniert jetzt wie «Scribble» in Tinkercad:** Die Zeichnung öffnet sich als eigener, grosser Zeichenbereich statt als kleines Fenster.
  - Werkzeugleiste unten: **Zurück**, **Vor**, **Zeichnen**, **Radieren**, **Form zeichnen** (Umriss wird gefüllt), **Form radieren** (alles innerhalb des Umrisses wird weggeschnitten, z. B. für ein Loch), **Dicke** (1–15 mm), **Einpassen** (Taste F), **Alles löschen**.
  - **Vorschau** oben rechts zeigt laufend, wie die Form in 3D aussieht.
  - Zeichenfläche 200 × 200 mm, Zoomen mit dem Mausrad, Verschieben mit der rechten Maustaste, Massstab 10 mm.
  - Tastenkürzel Strg+Z / Strg+Y, Esc zum Abbrechen.
- **Glatte Ränder:** Die 3D-Form folgt dem Umriss der Zeichnung statt Pixel-Treppen; Löcher werden sauber ausgespart.

### Behoben
- Flächen mit Löchern (Kritzeln, Text) wurden teilweise nicht geschlossen.

## [0.6.0] – 2026-11-26
### Hinzugefügt (CAD-Software)
- **Kritzeln** (wie «Scribble» in Tinkercad): eigene Form von Hand zeichnen. Zeichenfenster mit Raster (1 Kästchen = 10 mm, Fläche 120 × 120 mm), Werkzeuge **Stift**, **Füllen** (Umriss wird gefüllt) und **Radierer** (auch für Löcher), Dicke 1–12 mm, Zurück, Alles löschen. Grösse wird beim Zeichnen angezeigt.
- Aus der Zeichnung entsteht eine 3D-Form (Höhe 5 mm, frei änderbar). Sie lässt sich wie jede Form skalieren, drehen, als Loch verwenden und gruppieren.
- «Zeichnung bearbeiten» im Formfenster öffnet die Zeichnung wieder; Grösse und Lage bleiben erhalten.

## [0.5.0] – 2026-11-26
### Hinzugefügt (CAD-Software)
- **Magnet** (Standard: an): Formen rasten beim Verschieben an Kanten und Mitten anderer Formen ein (rote Hilfslinie). Zieht man eine Form über eine andere, setzt sie sich oben darauf.
- **Messen** (Taste R): Abstand zwischen zwei Punkten in mm, mit Teilstrecken links–rechts, vorne–hinten, oben–unten. Ecken und Kantenmitten rasten ein. Messungen bleiben stehen, bis man sie löscht.
- **Masslinien:** Die ausgewählte Form zeigt immer Breite (B), Tiefe (T) und Höhe (H) in mm, dazu «schwebt … mm» oder «liegt auf …».
- **Grösse beim Darüberfahren:** Name und Masse jeder Form erscheinen, wenn man mit der Maus darüberfährt.
- **Ganzes Projekt:** Gesamtgrösse aller Formen unten links.
- **Massstab:** zeigt, wie lang 10 oder 25 mm gerade auf dem Bildschirm sind.
- **Grössenvergleich:** ein 1-Franken-Stück (Ø 23,2 mm) neben dem Objekt, wird nicht gedruckt.

## [0.4.0] – 2026-11-26
### Hinzugefügt
- **Startfenster «Wer arbeitet?»:** Vorname und Projektname sind Pflicht, bevor es losgeht. Auf einem geteilten Computer kann man am letzten Projekt weiterarbeiten oder neu beginnen.
- **Knopf «Name und Projekt»** oben rechts, um beides später zu ändern.
- **Speichern direkt auf den Stick:** Einmal pro Computer den Ordner wählen, in dem AL3Dprint.html liegt. Danach landen Dateien automatisch in den Unterordnern **STL**, **G-Code** und **Projekte**. Ohne gewählten Ordner oder in Browsern ohne diese Möglichkeit wie bisher im Download-Ordner.
- **Dateinamen mit Datum und Namen:** `Datum_Uhrzeit_Vorname_Projekt`, z. B. `2026-11-26_1430_Lea_Schluesselanhaenger_K2.gcode`. Umlaute werden umgeschrieben, damit die Drucker die Namen sicher anzeigen.
- Nach dem Speichern zeigt der Slicer, wo die Datei liegt; die USB-Anleitung verweist auf den Ordner G-Code.

### Geändert
- Einstellungen: statt zwei getrennten Ordnern (Projekte, G-Code) ein Ordner auf dem Stick mit festen Unterordnern.

## [0.3.1] – 2026-11-26
### Geändert
- App heisst jetzt **AL3Dprint** (vorher «Schul-Slicer»): Titel, Logo, G-Code- und STL-Kopfzeilen, Name der Einstellungsdatei (`al3dprint-einstellungen.json`).
- Gespeicherte Projekte und Einstellungen bleiben erhalten (interne Speicher-Schlüssel unverändert).

### Hinzugefügt
- Repository-Struktur mit `src/`, `build.py`, Tests, README, Lehrpersonen-Anleitung und diesem Changelog.

## 0.3.0 – 2026-11-26
### Hinzugefügt
- **CAD-Software** (an Tinkercad angelehnt) im Reiter «1 · CAD-Software», klar getrennt vom Slicer:
  - 13 Formen plus Loch-Würfel und Loch-Zylinder, Text als Form
  - Körper/Loch, Farben, Gruppieren mit echtem Ausschneiden (CSG), Gruppierung lösen
  - Ausrichten, Spiegeln, Ablegen, Kopie, Löschen, Rückgängig/Wiederholen, Raster, Tastenkürzel
  - Griffe im 3D-Fenster für Grösse, Höhe und Drehung
  - Projekt speichern/öffnen, STL importieren/exportieren, automatisches Zwischenspeichern
  - «An den Slicer» übergibt das Objekt direkt
- **Erklär-Tooltips** mit Vorher-/Nachher-Bild nach 3 Sekunden (einstellbar 1–6 s)
- **Kontrast-Knopf** für Kinder, die schlecht sehen
- **Einstellungen:** feste Speicherorte für Projekte und G-Code (File System Access API, Chrome/Edge), Einstellungsdatei speichern/laden
- **Lehrpersonen-Bereich** mit Passwort: Mehrfarbendruck freischalten, Farben der CFS-Fächer, Passwort ändern
- **Mehrfarbiger Druck (CFS, bis 4 Filamente)** – experimentell:
  - Filament-Fach pro Form in der CAD-Software
  - Hinweis an das Kind schon beim Planen
  - Speichern des G-Codes nur mit Freigabe der Lehrperson
  - Farbwechsel-G-Code nach den Creality-Profilen (K2: Firmware-Wechsel per T-Befehl; i7: Schneiden, Laden, 130 mm Spülen)
- **Füllmuster:** Linien, Gitter, Dreiecke, Waben
- **Haftrand für Stützen** (3 mm)
- **Mehrere Objekte auf dem Druckbett:** weiteres Objekt, Kopie, Entfernen, Anordnen, Warnung bei Überlappung
- Objekte im 3D-Fenster **verschieben** und an farbigen Bögen **drehen und kippen**

### Geändert
- **Stützen deutlich stabiler:** Rand um jede Stütze, Gitter in beide Richtungen, werden nach unten breiter, dichtes Dach
- Druckeinstellungen: sechs Entscheidungen statt vier

## 0.2.0 – 2026-11-26
### Hinzugefügt
- **Schritt-für-Schritt-Führung:** acht Schritte, der nächste öffnet sich erst nach dem vorherigen; erledigte Schritte mit Zusammenfassung und «ändern»
- **Nichts ist vorgewählt:** Drucker und alle Druckeinstellungen müssen bei jedem neuen Objekt selbst gewählt werden
- **Eigene Stützen** (Schritt 7): Klick auf die Unterseite setzt eine Stütze (Ø 3, 6 oder 10 mm), Klick auf die Stütze entfernt sie

## 0.1.0 – 2026-11-26
### Hinzugefügt
- Erster offline Slicer für Creality K2 und SPARKX i7
- STL/OBJ laden, Übungsbeispiele (Würfel, Brücke, Pilz, Überhang-Test, Buchstabe T)
- Drehen, Fläche aufs Bett legen, Grösse ändern
- **Überhang-Check** mit Fähnchen: grün bis 45°, gelb 45–60°, rot über 60°
- Automatischer Support (rote oder rote + gelbe Stellen), Haftrand
- Schichtvorschau, Druckzeit- und Filamentschätzung, Vorschaubild für den Druckerbildschirm
- G-Code mit Start-/End-Befehlen aus den offiziellen Creality-Profilen; Korrektur des i7-Start-G-Codes (Düse fuhr ins Bett)

[0.7.2]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.7.2
[0.7.1]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.7.1
[0.7.0]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.7.0
[0.6.0]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.6.0
[0.5.0]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.5.0
[0.4.0]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.4.0
[0.3.1]: https://github.com/mrprimeminister6/AL3Dprint/releases/tag/v0.3.1
