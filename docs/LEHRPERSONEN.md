# AL3Dprint – Anleitung für Lehrpersonen

## Einrichten
1. `dist/AL3Dprint.html` auf jeden Schulcomputer kopieren (z. B. auf den Desktop).
2. Mit **Chrome oder Edge** öffnen. Andere Browser gehen auch, können aber keine festen Speicherorte.
3. **Einstellungen** (Zahnrad oben rechts):
   - Ordner für Projekte und Ordner für G-Code wählen (z. B. direkt den USB-Stick)
   - Einstellungen als **Einstellungsdatei** speichern und auf den anderen Computern laden
   - Die Ordner muss man auf jedem Computer einmal neu wählen. Das verlangt der Browser.

## Passwort
- Standard-Passwort: **`Filament-2026`**
- Bitte sofort ändern: Einstellungen → Lehrpersonen-Bereich öffnen → «Neues Passwort».
- Das Passwort ist ein Hindernis für Kinder, keine echte Sicherheit: Die App läuft vollständig im Browser.

## Mehrfarbiger Druck (CFS)
1. Einstellungen → Lehrpersonen-Bereich → «Mehrfarbigen Druck freischalten».
2. Die Farben eintragen, die tatsächlich in den vier CFS-Fächern geladen sind.
3. Die Kinder sehen dann in der CAD-Software die Filament-Fächer 1–4. Sobald sie ein zweites Fach verwenden, erscheint der Hinweis, dass eine Freigabe nötig ist.
4. Beim Speichern des G-Codes fragt die App nach dem Passwort. Vorher prüfen: richtige Filamente geladen, Druckzeit sinnvoll.

**Experimentell:** Farbwechsel ist auf echten Druckern noch nicht getestet. Es gibt keinen Spülturm, an Farbübergängen kann sich etwas mischen.
- K2: Schneiden, Laden und Spülen übernimmt die Druckerfirmware beim T-Befehl.
- SPARKX i7: Der G-Code steuert Schneiden, Laden und Spülen (130 mm pro Wechsel) wie das Creality-Profil.

## Feste Druckeinstellungen
| | |
|---|---|
| Material | PLA, Düse 0,4 mm, Filament 1,75 mm |
| Temperatur | Düse 220 °C, Bett 60 °C |
| Erste Schicht | 0,2 mm, 40 mm/s, Lüfter aus |
| Wände | 2 Linien à 0,42 mm |
| Boden / Deckel | mind. 0,6 / 0,8 mm massiv |
| Qualität | Fein 0,12 · Normal 0,20 · Schnell 0,28 mm |
| Füllung | 10 / 20 / 40 %, Linien, Gitter, Dreiecke oder Waben |
| Support | ab 30° zur Horizontalen (Creality-Standard), bei «Rot + Gelb» ab 45°; Rand + Gitter 3 mm, nach unten breiter, dichtes Dach, 0,2 mm Abstand |
| Haftrand | Objekt 5 mm, Stützen 3 mm |
| Rückzug | 0,8 mm, Z-Hop 0,4 mm |
| Mindestzeit pro Schicht | 6 s (kleine Objekte werden langsamer gedruckt) |

Start- und End-G-Code stammen aus den offiziellen Creality-Profilen (via OrcaSlicer). Beim SPARKX i7 ist ein bekannter Fehler korrigiert: Das Originalprofil fährt nach der Reinigungslinie 0,3 mm nach unten und kann das Bett zerkratzen.

## Vor dem Einsatz in der Klasse
1. **Würfel 20 mm** (Übungsbeispiel) auf beiden Druckern drucken und dabeibleiben.
2. **Brücke** mit Support «Rote Stellen» drucken: Lassen sich die Stützen gut entfernen?
3. Falls freigeschaltet: kleines **zweifarbiges Teil** auf jedem Drucker testen.
4. Rückmeldungen (Haftung, Stützen, Farbwechsel) notieren; die Werte lassen sich in `src/engine.js` anpassen.

## Druck per USB-Stick
- Stick: FAT32 oder exFAT, USB 2.0 oder neuer.
- **K2:** Stick einstecken → Bildschirm: Druckdateien → USB → Datei → Drucken.
- **SPARKX i7:** Stick in den Anschluss **links** (nur ein Stick gleichzeitig) → Druckdateien → USB → Datei → Drucken.
