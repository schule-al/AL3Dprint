/* =====================================================================
   Erklär-Tooltips mit Bildern
   Name erscheint nach kurzer Zeit, die Erklärung mit Bild nach ein paar Sekunden.
   Jedes Element mit data-tip="schlüssel" bekommt automatisch eine Hilfe.
   ===================================================================== */
const Tips = (function () {
  'use strict';

  /* ---------- Mini-Zeichnungen (isometrisch) ---------- */
  function shade(hex, f) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
    const n = parseInt(m[1], 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (f > 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  }
  const P = (ox, oy, X, Y, Z) => [ox + (X - Y) * 0.87, oy + (X + Y) * 0.5 - Z];
  const pts = (a) => a.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const HOLE = 'url(#tipHole)';
  function face(points, fill, hole) {
    return '<polygon points="' + pts(points) + '" fill="' + (hole ? HOLE : fill) + '" stroke="' + (hole ? '#6b7785' : shade(fill, -0.45)) + '" stroke-width="1"' + (hole ? ' stroke-dasharray="3 2"' : '') + ' stroke-linejoin="round"/>';
  }
  const V = {
    box(ox, oy, w, d, h, col, hole) {
      const p = (X, Y, Z) => P(ox, oy, X, Y, Z);
      return face([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)], shade(col, -0.12), hole) +
        face([p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)], shade(col, -0.3), hole) +
        face([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)], shade(col, 0.15), hole);
    },
    cyl(cx, cy, r, h, col, hole) {
      const rx = r * 1.23, ry = r * 0.71;
      const side = '<path d="M' + (cx - rx) + ',' + (cy - h) + ' L' + (cx - rx) + ',' + cy + ' A' + rx + ',' + ry + ' 0 0 0 ' + (cx + rx) + ',' + cy + ' L' + (cx + rx) + ',' + (cy - h) + ' Z" fill="' + (hole ? HOLE : shade(col, -0.2)) + '" stroke="' + (hole ? '#6b7785' : shade(col, -0.45)) + '"' + (hole ? ' stroke-dasharray="3 2"' : '') + '/>';
      const top = '<ellipse cx="' + cx + '" cy="' + (cy - h) + '" rx="' + rx + '" ry="' + ry + '" fill="' + (hole ? HOLE : shade(col, 0.18)) + '" stroke="' + (hole ? '#6b7785' : shade(col, -0.45)) + '"' + (hole ? ' stroke-dasharray="3 2"' : '') + '/>';
      return side + top;
    },
    holeTop(cx, cy, r) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r * 1.23 + '" ry="' + r * 0.71 + '" fill="#2b3440" stroke="#111"/>'; },
    sphere(cx, cy, r, col) {
      return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + col + '" stroke="' + shade(col, -0.45) + '"/><ellipse cx="' + (cx - r * 0.35) + '" cy="' + (cy - r * 0.38) + '" rx="' + r * 0.3 + '" ry="' + r * 0.2 + '" fill="#fff" opacity=".45"/>';
    },
    half(cx, cy, r, col) {
      return '<path d="M' + (cx - r) + ',' + cy + ' A' + r + ',' + r + ' 0 0 1 ' + (cx + r) + ',' + cy + ' A' + r + ',' + r * 0.45 + ' 0 0 1 ' + (cx - r) + ',' + cy + ' Z" fill="' + col + '" stroke="' + shade(col, -0.45) + '"/>';
    },
    cone(cx, cy, r, h, col) {
      const rx = r * 1.23, ry = r * 0.71;
      return '<path d="M' + (cx - rx) + ',' + cy + ' L' + cx + ',' + (cy - h) + ' L' + (cx + rx) + ',' + cy + ' A' + rx + ',' + ry + ' 0 0 1 ' + (cx - rx) + ',' + cy + ' Z" fill="' + col + '" stroke="' + shade(col, -0.45) + '"/>';
    },
    pyr(ox, oy, s, h, col) {
      const p = (X, Y, Z) => P(ox, oy, X, Y, Z), t = p(s / 2, s / 2, h);
      return face([p(s, 0, 0), p(s, s, 0), t], shade(col, -0.1)) + face([p(0, s, 0), p(s, s, 0), t], shade(col, -0.3));
    },
    roof(ox, oy, w, d, h, col) {
      const p = (X, Y, Z) => P(ox, oy, X, Y, Z);
      return face([p(w, 0, 0), p(w, d, 0), p(w, d / 2, h)], shade(col, -0.12)) + face([p(0, d, 0), p(w, d, 0), p(w, d / 2, h), p(0, d / 2, h)], shade(col, -0.28)) +
        face([p(0, 0, 0), p(w, 0, 0), p(w, d / 2, h), p(0, d / 2, h)], shade(col, 0.12));
    },
    wedge(ox, oy, w, d, h, col) {
      const p = (X, Y, Z) => P(ox, oy, X, Y, Z);
      return face([p(w, 0, 0), p(w, d, 0), p(w, 0, h)], shade(col, -0.12)) + face([p(0, d, 0), p(w, d, 0), p(w, 0, h), p(0, 0, h)], shade(col, 0.05));
    },
    torus(cx, cy, r, col) {
      return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r * 1.25 + '" ry="' + r * 0.72 + '" fill="none" stroke="' + shade(col, -0.35) + '" stroke-width="' + (r * 0.55 + 2) + '"/><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r * 1.25 + '" ry="' + r * 0.72 + '" fill="none" stroke="' + col + '" stroke-width="' + r * 0.55 + '"/>';
    },
    tube(cx, cy, r, h, col) { return V.cyl(cx, cy, r, h, col) + '<ellipse cx="' + cx + '" cy="' + (cy - h) + '" rx="' + r * 0.8 + '" ry="' + r * 0.45 + '" fill="' + shade(col, -0.55) + '"/>'; },
    star(cx, cy, r, col) {
      const a = []; for (let i = 0; i < 10; i++) { const ang = -Math.PI / 2 + Math.PI * i / 5, rr = i % 2 ? r * 0.45 : r; a.push([cx + rr * Math.cos(ang), cy + rr * Math.sin(ang) * 0.8]); }
      const b = a.map(p => [p[0], p[1] + 5]);
      return '<polygon points="' + pts(b) + '" fill="' + shade(col, -0.4) + '"/><polygon points="' + pts(a) + '" fill="' + col + '" stroke="' + shade(col, -0.45) + '"/>';
    },
    heart(cx, cy, s, col) {
      const d = 'M' + cx + ',' + (cy + s * 0.9) + ' C' + (cx - s * 1.4) + ',' + (cy) + ' ' + (cx - s * 0.9) + ',' + (cy - s * 1.1) + ' ' + cx + ',' + (cy - s * 0.4) + ' C' + (cx + s * 0.9) + ',' + (cy - s * 1.1) + ' ' + (cx + s * 1.4) + ',' + cy + ' ' + cx + ',' + (cy + s * 0.9) + ' Z';
      return '<path d="' + d + '" transform="translate(0,5)" fill="' + shade(col, -0.4) + '"/><path d="' + d + '" fill="' + col + '" stroke="' + shade(col, -0.45) + '"/>';
    },
    text(x, y, s, col, str) { return '<text x="' + x + '" y="' + (y + 3) + '" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="' + s + '" fill="' + shade(col, -0.45) + '">' + str + '</text><text x="' + x + '" y="' + y + '" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="' + s + '" fill="' + col + '">' + str + '</text>'; },
    plane(ox, oy, w, d) { const p = (X, Y) => P(ox, oy, X, Y, 0); return '<polygon points="' + pts([p(0, 0), p(w, 0), p(w, d), p(0, d)]) + '" fill="#cfe6f5" stroke="#8fb8d6"/>'; },
    arrow(x1, y1, x2, y2, col) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (col || '#2b3440') + '" stroke-width="2.5" marker-end="url(#tipArr)"/>'; },
    curved(x1, y1, x2, y2, bend, col) { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - bend; return '<path d="M' + x1 + ',' + y1 + ' Q' + mx + ',' + my + ' ' + x2 + ',' + y2 + '" fill="none" stroke="' + (col || '#2b3440') + '" stroke-width="2.5" marker-end="url(#tipArr)"/>'; },
    label(x, y, s) { return '<text x="' + x + '" y="' + y + '" font-size="11" font-family="system-ui, sans-serif" fill="#4a5868" text-anchor="middle">' + s + '</text>'; },
    handle(x, y) { return '<rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="8" height="8" fill="#fff" stroke="#1d2733" stroke-width="1.5"/>'; },
    then() { return V.arrow(92, 48, 110, 48); }
  };
  const R = '#e8483b', B = '#3a8dde', G = '#3cb371', Y = '#f7c948', O = '#f28c28', Pu = '#8e5bd1';
  const svg = (inner, w, h) => '<svg viewBox="0 0 ' + (w || 200) + ' ' + (h || 96) + '" width="' + (w || 200) + '" height="' + (h || 96) + '" aria-hidden="true">' + inner + '</svg>';

  /* ---------- Inhalte ---------- */
  const T = {
    // Werkzeugleiste
    new: ['Neu', 'Beginnt ein neues, leeres Projekt. Vorher wirst du gefragt, ob du dein jetziges Projekt wirklich verlassen willst.',
      V.box(30, 40, 22, 22, 22, R) + V.cyl(70, 70, 12, 22, B) + V.then() + V.plane(150, 40, 30, 30)],
    open: ['Öffnen', 'Öffnet ein gespeichertes Projekt. Du kannst auch eine STL-Datei öffnen, zum Beispiel aus Tinkercad. Sie wird dann eine Form in deinem Projekt.',
      '<path d="M40 30 h30 l8 8 h40 v44 h-78 z" fill="#f7c948" stroke="#a07a10"/>' + V.arrow(125, 55, 150, 55) + V.box(160, 45, 16, 16, 16, B)],
    save: ['Speichern', 'Speichert dein Projekt als Datei. So kannst du später weiterbauen. Dein Projekt wird zusätzlich automatisch auf diesem Computer gemerkt.',
      V.box(30, 40, 22, 22, 22, R) + V.then() + '<rect x="130" y="25" width="46" height="50" rx="5" fill="#3a5a80"/><rect x="138" y="25" width="30" height="16" fill="#dfe6ee"/><rect x="138" y="52" width="30" height="20" fill="#fff"/>'],
    undo: ['Rückgängig', 'Macht deinen letzten Schritt rückgängig. Du kannst mehrmals klicken.  Taste: Strg + Z',
      V.box(40, 45, 20, 20, 20, R) + V.box(130, 45, 20, 20, 20, R, true) + V.curved(140, 30, 60, 30, 18)],
    redo: ['Wiederholen', 'Holt einen rückgängig gemachten Schritt wieder zurück.  Taste: Strg + Y',
      V.box(40, 45, 20, 20, 20, R, true) + V.box(130, 45, 20, 20, 20, R) + V.curved(60, 30, 140, 30, 18)],
    dup: ['Duplizieren', 'Macht eine Kopie von allem, was ausgewählt ist. Die Kopie liegt leicht versetzt daneben.  Taste: Strg + D',
      V.box(30, 40, 22, 22, 22, B) + V.then() + V.box(125, 32, 20, 20, 20, B) + V.box(150, 48, 20, 20, 20, B)],
    del: ['Löschen', 'Entfernt alles, was ausgewählt ist.  Taste: Entf',
      V.box(30, 40, 22, 22, 22, R) + '<path d="M40 30 L80 78 M80 30 L40 78" stroke="#d14343" stroke-width="5"/>' + V.then() + V.plane(150, 45, 30, 30)],
    group: ['Gruppieren', 'Verbindet die ausgewählten Formen zu einer einzigen Form. Ein Loch schneidet dabei ein Loch in den Körper. Mindestens zwei Formen auswählen.  Taste: Strg + G',
      V.box(22, 40, 34, 34, 22, R) + V.cyl(52, 72, 9, 34, '#888', true) + V.then() + V.box(122, 40, 34, 34, 22, R) + V.holeTop(152, 50, 9)],
    ungroup: ['Gruppierung lösen', 'Nimmt eine Gruppe wieder auseinander. Die einzelnen Formen und Löcher sind dann wieder einzeln da.  Taste: Strg + Shift + G',
      V.box(22, 40, 34, 34, 22, R) + V.holeTop(52, 50, 9) + V.then() + V.box(122, 40, 34, 34, 22, R) + V.cyl(152, 72, 9, 34, '#888', true)],
    align: ['Ausrichten', 'Stellt mehrere Formen in eine Reihe: links, mittig oder rechts, vorne oder hinten, unten oder oben. Mindestens zwei Formen auswählen.  Taste: L',
      V.box(15, 22, 12, 12, 12, R) + V.box(30, 48, 12, 12, 12, B) + V.box(10, 70, 12, 12, 12, G) + V.then() +
      '<line x1="120" y1="10" x2="120" y2="92" stroke="#1f7ae0" stroke-dasharray="4 3"/>' + V.box(120, 22, 12, 12, 12, R) + V.box(120, 48, 12, 12, 12, B) + V.box(120, 74, 12, 12, 12, G)],
    mirror: ['Spiegeln', 'Dreht eine Form spiegelverkehrt um, wie in einem Spiegel. Du wählst, in welche Richtung.  Taste: M',
      V.wedge(25, 45, 30, 20, 26, O) + '<line x1="100" y1="10" x2="100" y2="90" stroke="#1f7ae0" stroke-dasharray="4 3"/>' + '<g transform="translate(200,0) scale(-1,1)">' + V.wedge(25, 45, 30, 20, 26, O) + '</g>'],
    drop: ['Ablegen', 'Lässt die ausgewählten Formen nach unten fallen, bis sie auf der Arbeitsebene liegen. Schwebende Formen kann der Drucker nicht drucken.  Taste: D',
      V.plane(30, 60, 30, 30) + V.box(40, 30, 14, 14, 14, B) + V.arrow(55, 38, 55, 58) + V.then() + V.plane(130, 60, 30, 30) + V.box(140, 62, 14, 14, 14, B)],
    magnet: ['Magnet', 'Wenn der Magnet an ist, rasten Formen beim Verschieben an den Kanten und Mitten anderer Formen ein (rote Hilfslinie). Ziehst du eine Form über eine andere, setzt sie sich oben darauf.',
      V.box(30, 40, 22, 22, 22, R) + V.box(80, 40, 22, 22, 22, B) + '<line x1="100" y1="20" x2="100" y2="80" stroke="#e8483b" stroke-dasharray="4 3" stroke-width="2"/>' + V.then() + V.box(140, 52, 22, 22, 18, R) + V.box(140, 34, 22, 22, 18, B)],
    measure: ['Messen', 'Misst den Abstand zwischen zwei Punkten. Klicke auf den ersten und dann auf den zweiten Punkt. Ecken und Kantenmitten rasten ein. Die Messungen bleiben stehen, bis du sie löschst.  Taste: R',
      V.box(40, 30, 40, 26, 22, B) + '<line x1="40" y1="78" x2="150" y2="78" stroke="#d35400" stroke-width="2.5"/><circle cx="40" cy="78" r="4" fill="#d35400"/><circle cx="150" cy="78" r="4" fill="#d35400"/><rect x="72" y="66" width="46" height="20" rx="5" fill="#fff" stroke="#999"/><text x="95" y="80" text-anchor="middle" font-size="11" font-weight="700" font-family="system-ui" fill="#2b3440">40 mm</text>'],
    dims: ['Masse anzeigen', 'Zeigt bei der ausgewählten Form immer, wie breit (B), tief (T) und hoch (H) sie ist. Schwebt sie, steht auch, wie hoch über der Ebene.',
      V.box(60, 26, 34, 34, 26, B) + '<line x1="60" y1="88" x2="120" y2="88" stroke="#c0392b" stroke-width="2"/><text x="90" y="84" text-anchor="middle" font-size="11" font-weight="700" font-family="system-ui" fill="#c0392b">B 20 mm</text><line x1="160" y1="30" x2="160" y2="70" stroke="#1f6fd0" stroke-width="2"/><text x="165" y="54" font-size="11" font-weight="700" font-family="system-ui" fill="#1f6fd0">H</text>'],
    coin: ['Grössenvergleich', 'Legt ein 1-Franken-Stück (Ø 23,2 mm) neben dein Objekt. So siehst du, wie gross es in echt wird. Die Münze wird nicht gedruckt.',
      V.box(40, 30, 30, 30, 30, R) + V.cyl(140, 62, 13, 2, '#c8c8cc') + V.label(140, 88, '1 Franken')],
    lib_scribble: ['Kritzeln', 'Zeichne eine eigene Form von Hand: zum Beispiel deinen Namenszug, ein Tier oder ein Muster. Aus der Zeichnung wird eine 3D-Form.',
      '<path d="M30 70 C 40 20, 70 20, 80 50 S 120 85, 140 30" fill="none" stroke="#8e5bd1" stroke-width="9" stroke-linecap="round"/>' + V.arrow(150, 48, 168, 48) + V.box(172, 30, 6, 30, 10, '#8e5bd1')],
    scPen: ['Zeichnen', 'Zeichnet Linien mit der eingestellten Dicke, zum Beispiel einen Namenszug, Ranken oder einen Draht.', '<path d="M30 60 C 60 20, 90 80, 170 30" fill="none" stroke="#8e5bd1" stroke-width="8" stroke-linecap="round"/>'],
    scErase: ['Radieren', 'Radiert mit der eingestellten Dicke Teile deiner Zeichnung weg.', '<path d="M30 50 H 170" stroke="#8e5bd1" stroke-width="16" stroke-linecap="round"/><path d="M100 30 V 70" stroke="#ffffff" stroke-width="12"/>'],
    scFill: ['Form zeichnen', 'Fahre einmal rundherum: Die ganze Fläche innen wird gefüllt. So entstehen Blätter, Wolken oder Inseln.', '<path d="M50 70 C 30 30, 90 10, 110 30 S 170 60, 120 80 Z" fill="#8e5bd1" stroke="#5a3590" stroke-width="2"/>'],
    scEraseFill: ['Form radieren', 'Fahre rundherum: Alles innerhalb wird weggeschnitten. So machst du Löcher, zum Beispiel für einen Schlüsselanhänger.', '<rect x="40" y="25" width="120" height="50" rx="8" fill="#8e5bd1"/><ellipse cx="100" cy="50" rx="18" ry="12" fill="#cfe6f5" stroke="#d14343" stroke-dasharray="3 2"/>'],
    scWidth: ['Dicke', 'Wie breit Zeichnen und Radieren sind, in Millimetern. Unter 1,5 mm wird es für den Drucker sehr dünn.', '<line x1="30" y1="30" x2="170" y2="30" stroke="#8e5bd1" stroke-width="2" stroke-linecap="round"/><line x1="30" y1="55" x2="170" y2="55" stroke="#8e5bd1" stroke-width="7" stroke-linecap="round"/><line x1="30" y1="80" x2="170" y2="80" stroke="#8e5bd1" stroke-width="13" stroke-linecap="round"/>'],
    scUndo: ['Zurück', 'Nimmt den letzten Schritt zurück.  Taste: Strg + Z', ''],
    scRedo: ['Vor', 'Holt einen zurückgenommenen Schritt wieder.  Taste: Strg + Y', ''],
    scFit: ['Einpassen', 'Zoomt so, dass deine ganze Zeichnung zu sehen ist.  Taste: F', ''],
    scClear: ['Alles löschen', 'Löscht die ganze Zeichnung. Mit «Zurück» kommt sie wieder.', ''],
    scPreview: ['Vorschau', 'So ungefähr sieht deine Form aus, wenn du auf «Fertig» klickst. Die Höhe stellst du danach auf der Arbeitsebene ein.', ''],
    scEdit: ['Zeichnung bearbeiten', 'Öffnet das Zeichenfenster wieder. Du kannst weiterzeichnen oder radieren.', ''],
    name: ['Projektname', 'Hier gibst du deinem Projekt einen Namen. Er wird für die Dateien verwendet.', ''],
    stl: ['STL herunterladen', 'Speichert dein Objekt als STL-Datei. Diese Datei verstehen fast alle 3D-Programme.',
      V.box(30, 40, 22, 22, 22, R) + V.then() + '<path d="M130 22 h32 l12 12 v50 h-44 z" fill="#fff" stroke="#4a5868"/><text x="152" y="66" text-anchor="middle" font-size="13" font-weight="700" font-family="system-ui" fill="#2b3440">STL</text>'],
    send: ['An den Slicer senden', 'Schickt dein fertiges Objekt direkt in den Slicer. Dort machst du daraus die Datei für den Drucker. Löcher müssen vorher mit einem Körper gruppiert sein.',
      V.box(25, 40, 22, 22, 22, R) + V.then() +
      '<g>' + [0, 1, 2, 3, 4, 5].map(i => '<line x1="128" y1="' + (70 - i * 7) + '" x2="178" y2="' + (70 - i * 7) + '" stroke="' + (i % 2 ? '#f28c28' : '#e8483b') + '" stroke-width="4"/>').join('') + '</g>' + V.label(153, 90, 'Schichten')],
    // Ansicht
    home: ['Startansicht', 'Zeigt die Arbeitsebene wieder schräg von vorne, wie am Anfang.',
      V.plane(60, 40, 40, 40) + V.box(85, 45, 14, 14, 14, R) + '<path d="M30 80 l12 -10 l12 10 v10 h-24 z" fill="#4a5868"/>'],
    fit: ['Alles zeigen', 'Zoomt so, dass alle deine Formen gut zu sehen sind.',
      '<rect x="40" y="18" width="120" height="64" fill="none" stroke="#1f7ae0" stroke-width="2" stroke-dasharray="6 4"/>' + V.box(70, 30, 16, 16, 16, R) + V.cyl(130, 70, 10, 18, B)],
    zin: ['Hineinzoomen', 'Geht näher an die Formen heran. Mit dem Mausrad geht es auch.', '<circle cx="90" cy="45" r="25" fill="none" stroke="#2b3440" stroke-width="4"/><path d="M108 63 l22 22" stroke="#2b3440" stroke-width="6"/><path d="M78 45 h24 M90 33 v24" stroke="#2b3440" stroke-width="4"/>'],
    zout: ['Herauszoomen', 'Geht weiter weg, damit du mehr siehst. Mit dem Mausrad geht es auch.', '<circle cx="90" cy="45" r="25" fill="none" stroke="#2b3440" stroke-width="4"/><path d="M108 63 l22 22" stroke="#2b3440" stroke-width="6"/><path d="M78 45 h24" stroke="#2b3440" stroke-width="4"/>'],
    vtop: ['Von oben', 'Schaut genau von oben auf die Arbeitsebene. Gut zum Ausrichten.', '<rect x="60" y="15" width="70" height="70" fill="#cfe6f5" stroke="#8fb8d6"/><rect x="80" y="35" width="28" height="28" fill="' + R + '" stroke="#7a1d15"/>'],
    vfront: ['Von vorne', 'Schaut genau von vorne. So siehst du gut, wie hoch etwas ist und ob es schwebt.', '<line x1="40" y1="78" x2="160" y2="78" stroke="#8fb8d6" stroke-width="4"/><rect x="80" y="38" width="36" height="40" fill="' + R + '" stroke="#7a1d15"/>'],
    snap: ['Raster', 'Bestimmt, in welchen Schritten sich Formen bewegen und vergrössern. 1 mm ist gut für die meisten Arbeiten. Kleine Schritte sind für feine Arbeit.',
      '<g stroke="#8fb8d6">' + [0, 1, 2, 3, 4, 5, 6].map(i => '<line x1="' + (40 + i * 20) + '" y1="15" x2="' + (40 + i * 20) + '" y2="85"/><line x1="40" y1="' + (15 + i * 11.6) + '" x2="160" y2="' + (15 + i * 11.6) + '"/>').join('') + '</g><rect x="80" y="38" width="40" height="23" fill="' + B + '" stroke="#1b4f86"/>' + V.arrow(125, 50, 158, 50)],
    // Inspektor
    solid: ['Körper', 'Macht die Form zu einem festen Körper. Der Drucker druckt sie mit Filament.  Taste: S',
      V.box(30, 40, 22, 22, 22, '#9aa3ad', true) + V.then() + V.box(130, 40, 22, 22, 22, R)],
    hole: ['Loch', 'Macht die Form zu einem Loch. Gruppierst du das Loch mit einem Körper, schneidet es ein Loch hinein.  Taste: H',
      V.box(30, 40, 22, 22, 22, R) + V.then() + V.box(130, 40, 22, 22, 22, R, true)],
    color: ['Farbe', 'Gibt der Form eine Farbe. Das hilft dir beim Bauen. Gedruckt wird in der Farbe des Filaments im Drucker.',
      [R, O, Y, G, B, Pu].map((c, i) => '<circle cx="' + (40 + i * 24) + '" cy="48" r="10" fill="' + c + '"/>').join('')],
    cfs: ['Filament-Fach (CFS)', 'Bestimmt, mit welchem Filament aus der CFS-Box diese Form gedruckt wird. Mehrere Fächer = mehrfarbiger Druck. Dafür braucht es am Schluss die Freigabe deiner Lehrperson.',
      [1, 2, 3, 4].map(i => '<rect x="' + (30 + (i - 1) * 38) + '" y="25" width="30" height="46" rx="4" fill="' + [R, B, Y, G][i - 1] + '" stroke="#2b3440"/><text x="' + (45 + (i - 1) * 38) + '" y="54" text-anchor="middle" font-size="16" font-weight="700" fill="#fff" font-family="system-ui">' + i + '</text>').join('')],
    sizein: ['Grösse in Millimetern', 'B = Breite (links–rechts), T = Tiefe (vorne–hinten), H = Höhe. Tippe eine Zahl ein und drücke Enter.',
      V.box(70, 30, 30, 30, 26, B) + V.label(60, 92, 'B') + V.label(140, 92, 'T') + V.label(170, 45, 'H')],
    posin: ['Position', 'X = nach links oder rechts, Y = nach vorne oder hinten. Die Mitte der Arbeitsebene ist 0. Z = wie hoch die Form über der Ebene schwebt.',
      V.plane(55, 30, 50, 50) + V.box(85, 40, 12, 12, 12, R) + '<line x1="30" y1="70" x2="70" y2="90" stroke="#d14343" stroke-width="3"/><line x1="170" y1="70" x2="130" y2="90" stroke="#2c9a4b" stroke-width="3"/>'],
    rot90: ['90° drehen', 'Dreht die Form um eine Vierteldrehung. Rot = um die X-Achse kippen, Grün = um die Y-Achse kippen, Blau = auf der Ebene drehen.',
      V.box(40, 40, 30, 15, 15, B) + V.then() + V.box(140, 32, 15, 15, 30, B)],
    params: ['Form anpassen', 'Hier veränderst du die Form selbst, zum Beispiel wie viele Seiten ein Zylinder hat oder wie viele Zacken ein Stern.', V.cyl(60, 70, 18, 26, B) + V.then() + V.box(135, 45, 26, 26, 26, B)],
    // Griffe im 3D-Fenster
    hSize: ['Grösse ziehen', 'Ziehe an den weissen Quadraten, um die Form breiter, tiefer oder höher zu machen. Mit gedrückter Shift-Taste bleibt die Form gleich proportioniert.',
      V.box(50, 30, 34, 34, 26, B) + V.handle(110, 47) + V.arrow(116, 50, 150, 66) + V.handle(80, 4)],
    hLift: ['Anheben', 'Ziehe am schwarzen Kegel, um die Form nach oben oder unten zu schieben. So kannst du Formen stapeln.',
      V.plane(40, 60, 40, 40) + V.box(70, 40, 16, 16, 16, B) + '<path d="M84 8 l-7 13 h14 z" fill="#1d2733"/>' + V.arrow(120, 60, 120, 20)],
    hRotX: ['Kippen (X-Achse)', 'Ziehe den roten Bogen im Kreis. Die Form kippt nach vorne oder hinten. Sie rastet alle 15° ein. Mit Shift geht es in 1°-Schritten.', V.box(60, 40, 30, 20, 20, B) + V.curved(140, 80, 140, 20, -30, '#d14343')],
    hRotY: ['Kippen (Y-Achse)', 'Ziehe den grünen Bogen im Kreis. Die Form kippt nach links oder rechts. Sie rastet alle 15° ein.', V.box(60, 40, 30, 20, 20, B) + V.curved(140, 80, 140, 20, -30, '#2c9a4b')],
    hRotZ: ['Drehen (Z-Achse)', 'Ziehe den blauen Bogen im Kreis. Die Form dreht sich auf der Arbeitsebene. Sie rastet alle 15° ein.', V.box(60, 40, 30, 20, 20, B) + V.curved(60, 90, 160, 90, 30, '#1f7ae0')],
    // Bibliothek
    lib_box: ['Würfel', 'Ein Würfel oder Quader. Ziehe ihn auf die Arbeitsebene oder klicke darauf.', V.box(70, 30, 28, 28, 28, R)],
    lib_cyl: ['Zylinder', 'Eine runde Säule. Mit wenigen Seiten wird daraus ein Prisma.', V.cyl(100, 75, 20, 36, O)],
    lib_sphere: ['Kugel', 'Eine runde Kugel. Achtung: Die Unterseite braucht oft Support.', V.sphere(100, 48, 30, Y)],
    lib_half: ['Halbkugel', 'Eine halbe Kugel. Die flache Seite liegt unten – ideal zum Drucken.', V.half(100, 70, 34, G)],
    lib_cone: ['Kegel', 'Ein Kegel mit Spitze. Die Spitze kann man auch abschneiden.', V.cone(100, 80, 26, 60, B)],
    lib_pyr: ['Pyramide', 'Eine Pyramide mit eckigem Boden.', V.pyr(80, 52, 34, 44, Pu)],
    lib_roof: ['Dach', 'Ein Dach wie auf einem Haus.', V.roof(70, 32, 30, 34, 26, R)],
    lib_wedge: ['Keil', 'Ein Keil mit schräger Fläche. Gut für Rampen.', V.wedge(70, 30, 36, 26, 30, O)],
    lib_torus: ['Ring', 'Ein runder Ring, wie ein Donut.', V.torus(100, 50, 26, Y)],
    lib_tube: ['Rohr', 'Ein Rohr: ein Zylinder mit Loch in der Mitte.', V.tube(100, 76, 20, 36, G)],
    lib_star: ['Stern', 'Ein Stern. Die Anzahl Zacken kannst du ändern.', V.star(100, 48, 34, Y)],
    lib_heart: ['Herz', 'Ein Herz.', V.heart(100, 44, 26, R)],
    lib_text: ['Text', 'Buchstaben und Zahlen. Den Text tippst du rechts oben ein, wenn er ausgewählt ist.', V.text(48, 64, 40, B, 'Abc')],
    lib_hbox: ['Loch-Würfel', 'Ein eckiges Loch. Lege es in einen Körper und gruppiere beides.', V.box(70, 30, 28, 28, 28, '#9aa3ad', true)],
    lib_hcyl: ['Loch-Zylinder', 'Ein rundes Loch. Lege es in einen Körper und gruppiere beides.', V.cyl(100, 75, 20, 36, '#9aa3ad', true)],
    // Slicer
    sAdd: ['Weiteres Objekt', 'Lädt noch ein Objekt auf das Druckbett. So druckst du mehrere Dinge auf einmal.', V.plane(40, 30, 60, 60) + V.box(55, 40, 14, 14, 14, R) + V.box(80, 60, 14, 14, 14, B)],
    sDup: ['Kopie', 'Legt eine Kopie des gewählten Objekts daneben auf das Druckbett.', V.box(30, 40, 22, 22, 22, B) + V.then() + V.box(125, 32, 20, 20, 20, B) + V.box(150, 48, 20, 20, 20, B)],
    sDel: ['Entfernen', 'Nimmt das gewählte Objekt vom Druckbett.', V.box(30, 40, 22, 22, 22, R) + '<path d="M40 30 L80 78 M80 30 L40 78" stroke="#d14343" stroke-width="5"/>'],
    sArrange: ['Anordnen', 'Stellt alle Objekte ordentlich nebeneinander in die Mitte des Druckbetts, ohne dass sie sich berühren.', V.box(20, 30, 12, 12, 12, R) + V.box(30, 50, 12, 12, 12, B) + V.box(50, 34, 12, 12, 12, G) + V.then() + V.box(118, 42, 12, 12, 12, R) + V.box(140, 42, 12, 12, 12, B) + V.box(162, 42, 12, 12, 12, G)],
    pLinien: ['Linien', 'Gerade Linien, jede Schicht quer zur vorherigen. Druckt schnell.', '<g stroke="#3a8dde" stroke-width="3">' + [0, 1, 2, 3, 4, 5, 6].map(i => '<line x1="' + (40 + i * 18) + '" y1="10" x2="' + (i * 18 - 10) + '" y2="86"/>').join('') + '</g><rect x="40" y="10" width="120" height="76" fill="none" stroke="#2b3440" stroke-width="3"/>'],
    pGitter: ['Gitter', 'Linien in zwei Richtungen in jeder Schicht. Stabil in alle Richtungen.', '<g stroke="#3a8dde" stroke-width="3">' + [0, 1, 2, 3, 4].map(i => '<line x1="' + (50 + i * 25) + '" y1="10" x2="' + (50 + i * 25) + '" y2="86"/><line x1="40" y1="' + (20 + i * 16) + '" x2="160" y2="' + (20 + i * 16) + '"/>').join('') + '</g><rect x="40" y="10" width="120" height="76" fill="none" stroke="#2b3440" stroke-width="3"/>'],
    pDreiecke: ['Dreiecke', 'Linien in drei Richtungen ergeben Dreiecke. Sehr stabil.', '<g stroke="#3a8dde" stroke-width="2.5">' + [0, 1, 2, 3, 4].map(i => '<line x1="40" y1="' + (18 + i * 17) + '" x2="160" y2="' + (18 + i * 17) + '"/><line x1="' + (20 + i * 34) + '" y1="86" x2="' + (64 + i * 34) + '" y2="10"/><line x1="' + (20 + i * 34) + '" y1="10" x2="' + (64 + i * 34) + '" y2="86"/>').join('') + '</g><rect x="40" y="10" width="120" height="76" fill="none" stroke="#2b3440" stroke-width="3"/>'],
    pWaben: ['Waben', 'Sechsecke wie bei Bienenwaben. Leicht und trotzdem stabil.', '<g fill="none" stroke="#f2a81d" stroke-width="3">' + [[60, 30], [90, 30], [120, 30], [75, 56], [105, 56], [135, 56], [60, 82], [90, 82], [120, 82]].map(([x, y]) => '<polygon points="' + [0, 1, 2, 3, 4, 5].map(k => (x + 15 * Math.cos(Math.PI / 6 + k * Math.PI / 3)).toFixed(1) + ',' + (y + 15 * Math.sin(Math.PI / 6 + k * Math.PI / 3)).toFixed(1)).join(' ') + '"/>').join('') + '</g>'],
    sbOff: ['Kein Haftrand für Stützen', 'Die Stützen stehen direkt auf dem Bett. Bei kleinen Stützen reicht das.', ''],
    sbOn: ['Haftrand für Stützen', 'Rund um die Stützen wird in der ersten Schicht ein flacher Rand gedruckt. So kippen hohe Stützen nicht um. Den Rand ziehst du nach dem Druck ab.', V.plane(40, 50, 60, 40) + '<g stroke="#9aa3ad" stroke-width="4">' + [0, 1, 2, 3].map(i => '<line x1="' + (80 + i * 10) + '" y1="' + (30 + i * 5) + '" x2="' + (80 + i * 10) + '" y2="' + (70 + i * 5) + '"/>').join('') + '</g><ellipse cx="95" cy="78" rx="38" ry="14" fill="none" stroke="#6fcf97" stroke-width="3"/>'],
    // Allgemein
    contrast: ['Kontrast', 'Schaltet starke Farben und grössere Schrift ein. Das hilft, wenn man nicht so gut sieht.',
      '<rect x="30" y="20" width="60" height="60" fill="#eee"/><text x="60" y="58" text-anchor="middle" font-size="22" fill="#999">Aa</text>' + V.then() + '<rect x="120" y="20" width="60" height="60" fill="#000"/><text x="150" y="60" text-anchor="middle" font-size="28" font-weight="700" fill="#ff0">Aa</text>'],
    who: ['Name und Projekt', 'Zeigt, wer gerade arbeitet und wie das Projekt heisst. Beides steht in jedem Dateinamen. Klicke hier, um es zu ändern.', '<rect x="20" y="28" width="160" height="40" rx="6" fill="#fff" stroke="#4a5868"/><text x="100" y="53" text-anchor="middle" font-size="11" font-family="system-ui" fill="#2b3440">2026-11-26_1430_Lea_Rakete.gcode</text>'],
    settings: ['Einstellungen', 'Speicherorte, Kontrast und Bereich für Lehrpersonen.', '<circle cx="100" cy="48" r="22" fill="none" stroke="#4a5868" stroke-width="10" stroke-dasharray="9 5"/><circle cx="100" cy="48" r="9" fill="#4a5868"/>']
  };

  /* ---------- Anzeige ---------- */
  let el = null, timer1 = 0, timer2 = 0, cur = null;
  function delay() { try { return (typeof SchulSettings !== 'undefined' && SchulSettings.get().tipDelay) || 3; } catch (e) { return 3; } }
  function ensure() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'tip'; el.setAttribute('role', 'tooltip'); el.hidden = true;
    document.body.appendChild(el);
    const defs = document.createElement('div');
    defs.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
      '<pattern id="tipHole" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#c9d0d8"/><rect width="3" height="6" fill="#aeb7c1"/></pattern>' +
      '<marker id="tipArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#2b3440"/></marker></defs></svg>';
    document.body.appendChild(defs.firstChild);
    return el;
  }
  function place(x, y, r) {
    const t = ensure();
    const W = window.innerWidth, H = window.innerHeight, tw = t.offsetWidth, th = t.offsetHeight;
    let left, top;
    if (r) { left = r.left + r.width / 2 - tw / 2; top = r.bottom + 10; if (top + th > H - 8) top = r.top - th - 10; }
    else { left = x + 16; top = y + 18; if (top + th > H - 8) top = y - th - 12; }
    left = Math.max(8, Math.min(W - tw - 8, left)); top = Math.max(8, top);
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  function show(key, anchor, full) {
    const d = T[key]; if (!d) return;
    const t = ensure();
    if (!full) t.innerHTML = '<b>' + d[0] + '</b>';
    else t.innerHTML = '<b>' + d[0] + '</b><p>' + d[1] + '</p>' + (d[2] ? '<div class="tipimg">' + svg(d[2]) + '</div>' : '');
    t.classList.toggle('full', !!full);
    t.hidden = false;
    if (anchor && anchor.getBoundingClientRect) place(0, 0, anchor.getBoundingClientRect()); else if (anchor) place(anchor.x, anchor.y);
  }
  function hide() { clearTimeout(timer1); clearTimeout(timer2); cur = null; if (el) el.hidden = true; }
  function start(key, anchor) {
    if (cur === key) return;
    hide(); cur = key;
    timer1 = setTimeout(() => show(key, anchor, false), 600);
    timer2 = setTimeout(() => show(key, anchor, true), delay() * 1000);
  }
  function attach(root) {
    ensure();
    root.addEventListener('pointerover', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t || e.pointerType === 'touch') return;
      start(t.dataset.tip, t);
    });
    root.addEventListener('pointerout', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) return;
      if (e.relatedTarget && t.contains(e.relatedTarget)) return;
      hide();
    });
    root.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) start(t.dataset.tip, t); });
    root.addEventListener('focusout', hide);
    root.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
  }
  /* Für Griffe im 3D-Fenster: Position in Bildschirmkoordinaten */
  function hoverAt(key, x, y) {
    if (!key) { if (cur && cur.startsWith('h')) hide(); return; }
    if (cur === key) { if (el && !el.hidden) place(x, y); return; }
    start(key, { x, y });
  }
  function svgFor(key, w, h) { const d = T[key]; return d ? svg(d[2], w, h) : ''; }
  return { attach, hide, hoverAt, svgFor, V, TIPS: T, shade };
})();
