#!/usr/bin/env python3
"""Baut aus den Quelldateien in src/ die fertige Einzeldatei dist/AL3Dprint.html."""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
OUT = ROOT / 'dist' / 'AL3Dprint.html'

PARTS = [
    ('ENGINE', 'engine.js'), ('SHAPES', 'shapes.js'), ('SETTINGS', 'settings.js'), ('TIPS', 'tips.js'),
    ('CADCORE', 'cad-core.js'), ('APP', 'app.js'), ('CADUI', 'cad-ui.js'), ('CADCSS', 'cad.css'),
]

html = (SRC / 'index.html').read_text(encoding='utf-8')
for key, name in PARTS:
    marker = '/*' + key + '*/'
    if marker not in html:
        raise SystemExit('Platzhalter fehlt in index.html: ' + marker)
    html = html.replace(marker, (SRC / name).read_text(encoding='utf-8'))
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(html, encoding='utf-8')
print('Gebaut:', OUT.relative_to(ROOT), f'({len(html) / 1024:.0f} KB)')
