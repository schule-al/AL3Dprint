# Mitmachen bei AL3Dprint

Danke, dass du AL3Dprint besser machen möchtest! Das Projekt ist für den Unterricht mit Kindern gedacht. Darum gilt bei jeder Änderung: **einfach, verständlich, offline**.

## Rückmeldungen

- **Fehler gefunden?** Bitte ein [Issue «Fehler melden»](../../issues/new/choose) öffnen.
- **Probedruck gemacht?** Rückmeldungen zu K2 und SPARKX i7 sind besonders wertvoll: Vorlage «Probedruck-Rückmeldung».
- **Idee für den Unterricht?** Vorlage «Idee / Wunsch».

Bitte keine Namen oder Fotos von Kindern in Issues hochladen.

## Grundsätze

1. **Kindgerecht:** kurze Sätze, Du-Form, Schweizer Schreibweise (ss statt ß), Masse in mm.
2. **Offline und datenschutzfreundlich:** keine externen Bibliotheken, keine CDNs, keine Schriften aus dem Internet, keine Analyse- oder Tracking-Dienste.
3. **Eine Datei:** Am Ende muss alles in `dist/AL3Dprint.html` stecken und per Doppelklick laufen.
4. **Sicher für die Drucker:** Änderungen am G-Code nur mit Begründung und, wenn möglich, mit Probedruck.

## Entwickeln

Voraussetzungen: Python 3 und Node.js (ab Version 18). Sonst nichts.

```bash
# Quellen bearbeiten in src/, dann:
python3 build.py      # baut dist/AL3Dprint.html
node tests/run.js     # Schnelltests
```

- `dist/AL3Dprint.html` **immer neu bauen und mit einchecken**. Die automatische Prüfung auf GitHub meldet sonst einen Fehler.
- Neue Funktionen in [CHANGELOG.md](CHANGELOG.md) unter «Unveröffentlicht» eintragen.
- Versionen nach [Semantic Versioning](https://semver.org/lang/de/). Die Versionsnummer steht in `src/engine.js` (G-Code-Kopfzeile) und in `CHANGELOG.md`.

## Lizenz von Beiträgen

Mit einem Beitrag (Pull Request) erklärst du dich einverstanden, dass er unter derselben Lizenz wie AL3Dprint steht ([LICENSE.md](LICENSE.md), frei für Schulen) und dass die Projektleitung die Lizenz des Projekts später ändern darf.

## Neue Version veröffentlichen

Siehe [docs/VEROEFFENTLICHEN.md](docs/VEROEFFENTLICHEN.md).
