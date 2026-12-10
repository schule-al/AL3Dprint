# Veröffentlichen – Checkliste

Stand: 10.12.2026. Alles ist vorbereitet; veröffentlicht wird erst nach Nics Entscheid. Die Version bleibt in der Alpha.

## Was schon bereit ist
- `index.html`: Startseite mit «App öffnen», «Herunterladen», Bildern und Hinweisen. Liest die Version automatisch aus dem Changelog.
- `dist/AL3Dprint.html`: die App selbst, direkt verlinkbar.
- `.nojekyll`: GitHub liefert alle Dateien unverändert aus.
- `docs/bilder/`: Bildschirmfotos für die Startseite.
- `LICENSE`: CC BY-NC 4.0 (frei nutzbar für Schulen).

## Vor dem Veröffentlichen klären
- **Lehrpersonen-Passwort:** Das Standard-Passwort steht in `docs/LEHRPERSONEN.md` und im Code. Es lässt sich in der App ändern; nach dem Veröffentlichen auf jedem Gerät ein eigenes setzen.
- **Probedruck** auf K2 und SPARKX i7 (die App ist noch nicht auf den echten Druckern geprüft).

## Wenn wir veröffentlichen (ca. 5 Minuten)
1. GitHub: **Settings → General → Danger Zone → Change visibility → Make public**.
2. **Settings → Pages**: *Source* «Deploy from a branch», Branch `main`, Ordner `/ (root)`, *Save*.
3. 1–2 Minuten warten, dann https://mrprimeminister6.github.io/AL3Dprint/ öffnen und testen.
