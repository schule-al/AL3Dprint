# Hinweise zu fremden Inhalten

AL3Dprint verwendet **keine externen Bibliotheken** und lädt beim Start nichts aus dem Internet. Einige Teile beruhen aber auf Arbeiten anderer. Sie sind hier aufgeführt.

## CSG-Verfahren (Löcher und Gruppieren in der CAD-Software)

`src/cad-core.js` setzt das BSP-Baum-Verfahren für Körper-Operationen (Vereinigen, Ausschneiden) neu um. Vorbild ist **csg.js** von Evan Wallace.

- Projekt: https://github.com/evanw/csg.js
- Lizenz: MIT
- Copyright (c) 2011 Evan Wallace (http://madebyevan.com/)

## Start-, End- und Farbwechsel-G-Code

Die Druckerbefehle für **Creality K2** und **Creality SPARKX i7** in `src/engine.js` sind den offiziellen Creality-Druckerprofilen nachgebildet, wie sie in OrcaSlicer veröffentlicht sind:

- Quelle: https://github.com/OrcaSlicer/OrcaSlicer/tree/main/resources/profiles/Creality/machine
- OrcaSlicer steht unter der GNU Affero General Public License v3.0.
- Übernommen wurden nur kurze, technisch bedingte Befehlsfolgen (Aufheizen, Reinigungslinie, Farbwechsel, Abschluss), die für den Betrieb dieser Drucker nötig sind.
- Korrektur beim SPARKX i7 nach OrcaSlicer Issue #15201: https://github.com/OrcaSlicer/OrcaSlicer/issues/15201

## Marken

«Creality», «K2», «SPARKX» und «CFS» sind Marken ihrer jeweiligen Inhaber. AL3Dprint ist ein unabhängiges Schulprojekt und steht in keiner Verbindung zu Creality. «Tinkercad» ist eine Marke von Autodesk; die CAD-Software von AL3Dprint ist davon nur in der Bedienidee angeregt.
