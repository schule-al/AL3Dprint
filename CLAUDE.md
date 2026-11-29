# AL3Dprint – Arbeitsregeln für Claude

- **Keine Emojis** – weder in der App (Knöpfe, Meldungen, Texte) noch in Doku, Changelog, Commits oder Antworten –, ausser Nic erlaubt es ausdrücklich. Auch keine Symbol-Schriftzeichen wie ⚑ ✚ ✎ ❚❚ als Ersatz-Icons (Entscheid 29.11.2026).
  - Nachfragen ist erlaubt: «Darf ich hier Emojis verwenden?»
  - Sonst **eigene Icons zeichnen**: Inline-SVG im Stil der bestehenden Icons (`viewBox="0 0 24 24"`, `stroke="currentColor"`, `stroke-width="2"`, ohne Füllung).
  - Auch erlaubt: fragen «Soll ich Icons generieren?» und darauf hinweisen, dass eigene Icons mehr Ressourcen brauchen als Emojis.
- Schweizer Rechtschreibung (ss statt ß), Sprache Deutsch.
- Versionen nach Semantic Versioning, Einträge in `CHANGELOG.md` (Keep a Changelog). Vor dem Hochladen: `python3 build.py` und `node tests/run.js`.
