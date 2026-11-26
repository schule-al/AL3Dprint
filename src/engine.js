/* =====================================================================
   Schul-Slicer · Engine
   Läuft im Hauptfenster (Profile, Überhang-Analyse) und im Web Worker
   (Slicing + G-Code). Keine externen Bibliotheken, keine Netzwerkzugriffe.
   ===================================================================== */

const FIL_D = 1.75;
const FIL_AREA = Math.PI * (FIL_D / 2) * (FIL_D / 2);

/* Material: nur PLA (fest eingestellt) */
const MAT = { name: 'PLA', nozzle: 220, nozzleHigh: 230, bed: 60, maxVol: 18, density: 1.24 };

/* Überhang-Grenzen, gemessen von der Senkrechten.
   Creality Print: Support ab 30° zur Horizontalen = 60° von der Senkrechten. */
const OVH_OK = 45;
const OVH_RED = 60;

const QUALITY = {
  fein:    { label: 'Fein',    h: 0.12, sp: { outer: 90,  inner: 140, solid: 130, sparse: 180, support: 110, iface: 70 } },
  normal:  { label: 'Normal',  h: 0.20, sp: { outer: 140, inner: 200, solid: 170, sparse: 240, support: 150, iface: 90 } },
  schnell: { label: 'Schnell', h: 0.28, sp: { outer: 160, inner: 220, solid: 180, sparse: 260, support: 170, iface: 100 } }
};
const INFILL = { wenig: 0.10, mittel: 0.20, viel: 0.40 };

const LW = 0.42;          // Linienbreite
const LW0 = 0.46;         // Linienbreite erste Schicht (etwas mehr Haftung)
const H0 = 0.20;          // Höhe erste Schicht
const WALLS = 2;
const FIRST_SPEED = 40;
const BRIM_WIDTH = 5;
const MIN_LAYER_TIME = 6;

const PROFILES = {
  k2: {
    id: 'k2', name: 'Creality K2', short: 'K2',
    bed: [260, 260], height: 260,
    retract: 0.8, retractF: 2400, zhop: 0.4, travel: 450, accel: 8000, accel0: 2000,
    thumbs: [[96, 96], [300, 300]],
    start(c) {
      return [
        '; SET PRINT AREA MIN AND MAX COORDINATES TO ENABLE ADAPTIVE PROBING',
        '; MINX = ' + c.minx.toFixed(2),
        '; MINY = ' + c.miny.toFixed(2),
        '; MAXX = ' + c.maxx.toFixed(2),
        '; MAXY = ' + c.maxy.toFixed(2),
        'M140 S0',
        'M104 S0',
        'START_PRINT EXTRUDER_TEMP=' + MAT.nozzle + ' BED_TEMP=' + MAT.bed,
        'T' + (c.tool || 0),
        'M109 S' + MAT.nozzle,
        'M204 S2000',
        'G1 Z3 F600',
        'M83',
        'G1 Y150 F12000',
        'G1 X0 F12000',
        'G1 Z0.2 F600',
        'G1 X0 Y150 F6000',
        'G1 X0 Y0 E15 F6000',
        'G1 X150 Y0 E15 F6000',
        'G92 E0',
        'G1 Z1 F600'
      ].join('\n');
    },
    end(c) {
      return [
        'G1 E-0.8 F2400',
        'G92 E0',
        'END_PRINT'
      ].join('\n');
    },
    /* Farbwechsel wie im Creality-Profil; Schneiden, Laden und Spülen macht die K2-Firmware beim T-Befehl */
    toolchange(c) {
      return {
        lines: [
          'G2 Z' + (c.z + 0.4).toFixed(3) + ' I0.86 J0.86 P1 F10000 ; spiral lift',
          'G1 X0 Y140 F30000',
          'G1 Z' + c.z.toFixed(3) + ' F600',
          'T' + c.next
        ],
        pos: [0, 140], retracted: false, seconds: 60
      };
    }
  },
  i7: {
    id: 'i7', name: 'Creality SPARKX i7', short: 'i7',
    bed: [260, 260], height: 255,
    retract: 0.8, retractF: 1800, zhop: 0.4, travel: 400, accel: 6000, accel0: 2000,
    thumbs: [[140, 140], [260, 260]],
    start(c) {
      const fPurge = Math.round(MAT.maxVol / 0.3 * 60 * 0.1);
      const ow = 16.8; // Volumenstrom Aussenwand (mm³/s), wie im Creality-Profil verwendet
      const fSlow = Math.round(ow / (0.3 * 0.5) / 4 * 60);
      const fFast = Math.round(ow / (0.3 * 0.5) * 60);
      return [
        'M140 S0',
        'M104 S0',
        'START_PRINT EXTRUDER_TEMP=' + MAT.nozzle + ' BED_TEMP=' + MAT.bed,
        'M83',
        'M8200 P S' + (c.tool || 0),
        'M220 S100',
        'SET_VELOCITY_LIMIT ACCEL=5000 ACCEL_TO_DECEL=5000',
        'G0 X267 F18000',
        'G0 X278 F2400',
        'M109 S' + MAT.nozzle,
        'M106 S0',
        'T' + (c.tool || 0),
        'M8200 O',
        'M204 S2000',
        'G1 Z3 F600',
        'M83',
        'G1 Y0 F12000',
        'G1 X150 F30000',
        'G1 Z0.2 F600',
        'G1 X120 Y0 E15 F' + fPurge,
        'G1 X115 E.3742 F' + fSlow,
        'G1 X110 E.3742 F' + fFast,
        'G1 X105 E.3742 F' + fSlow,
        'G1 X100 E.3742 F' + fFast,
        'G1 X95 E.3742 F' + fSlow,
        'G91',
        '; Korrektur: Original-Profil fährt hier Z-0.3 (kratzt aufs Bett, OrcaSlicer Issue #15201)',
        'G1 X-1 Z0.1',
        'G1 X-4',
        'G90',
        'G92 E0'
      ].join('\n');
    },
    end(c) {
      return [
        'G1 E-0.8 F2400',
        'G2 Z' + (c.lastZ + 3).toFixed(2) + ' I0.86 J0.86 P1 F10000',
        'G92 E0',
        'G1 X0 Y180 F8000',
        'END_PRINT'
      ].join('\n');
    },
    /* Farbwechsel nach dem Creality-Profil des SPARKX i7: abschneiden, laden, in den Abfallschacht spülen */
    toolchange(c) {
      const fl = TC_FLUSH_MM, oldF = Math.round(MAT.maxVol / FIL_AREA * 60), rem = fl - 32, r = 0.8;
      const L = [];
      if (c.count > 1) L.push('G17', 'G2 Z' + (c.z + 0.4).toFixed(3) + ' I0.86 J0.86 P1 F10000');
      L.push('G1 X0 F18000', 'M106 S120', 'M8200 P S' + c.next, 'M220 S100', 'M400', 'G1 X5 F10000',
        'SET_VELOCITY_LIMIT ACCEL=5000 ACCEL_TO_DECEL=500', 'G0 F500', 'M8200 C S0', 'SET_VELOCITY_LIMIT ACCEL=5000 ACCEL_TO_DECEL=5000',
        'G0 Y255 F18000', 'G0 X267 F18000', 'G0 Y130 F18000', 'G0 X278 F2400', 'M8200 R', 'M106 S30', 'M104 S' + MAT.nozzleHigh,
        'M8200 L I' + c.next, 'T' + c.next, ';flush_length_1=' + fl, '; FLUSH_START', 'M106 S70', 'M104 S' + MAT.nozzle,
        'G1 F60', 'M400', 'G1 E32 F' + oldF);
      for (let k = 0; k < 4; k++) L.push('G1 E' + (rem * 0.02).toFixed(3) + ' F60', 'G1 E' + (rem * 0.23).toFixed(3) + ' F' + oldF);
      L.push('M400', 'M106 S255', 'G4 P2500', 'M106 S30', 'G1 E-' + r + ' F1800', '; FLUSH_END', '; WIPE',
        'SET_VELOCITY_LIMIT ACCEL=10000 ACCEL_TO_DECEL=10000', 'G0 X267 F24000', 'G0 X278 F2400', 'G0 X267 F24000', 'G0 X278 F2400',
        'SET_VELOCITY_LIMIT ACCEL=5000 ACCEL_TO_DECEL=5000', 'G0 X267 F2400', 'M8200 O');
      return { lines: L, pos: [267, 130], retracted: true, seconds: 90, zUp: c.count > 1 ? 0.4 : 0 };
    }
  }
};
const TC_FLUSH_MM = 130;   // Spül-Länge pro Farbwechsel (ca. 310 mm³)

/* ---------------------------------------------------------------------
   Überhang-Analyse pro Dreieck
   Klasse: 0 = ok (grün), 1 = kritisch (gelb), 2 = braucht Support (rot), 3 = liegt auf dem Bett
   --------------------------------------------------------------------- */
function classifyFaces(tris, zmin) {
  const n = tris.length / 9;
  const cls = new Uint8Array(n);
  const cosRed = Math.cos((90 - OVH_RED) * Math.PI / 180);   // Winkel Normale↔unten < 30°
  const cosOk = Math.cos((90 - OVH_OK) * Math.PI / 180);     // < 45°
  for (let t = 0; t < n; t++) {
    const b = t * 9;
    const ax = tris[b], ay = tris[b + 1], az = tris[b + 2];
    const bx = tris[b + 3], by = tris[b + 4], bz = tris[b + 5];
    const cx = tris[b + 6], cy = tris[b + 7], cz = tris[b + 8];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-12) { cls[t] = 0; continue; }
    const down = -nz / len; // cos(Winkel zwischen Normale und "nach unten")
    if (down <= cosOk) { cls[t] = 0; continue; }
    const zmax = Math.max(az, bz, cz);
    if (zmax < zmin + 0.15 && down > 0.5) { cls[t] = 3; continue; }
    cls[t] = down > cosRed ? 2 : 1;
  }
  return cls;
}

/* =====================================================================
   Slicer
   ===================================================================== */

function sliceModel(tris, S, progress) {
  const P = PROFILES[S.printer];
  const Q = QUALITY[S.quality];
  const h = Q.h;
  const density = INFILL[S.infill];
  const nTri = tris.length / 9;
  progress = progress || function () {};

  /* --- Grenzen --- */
  let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
  for (let i = 0; i < tris.length; i += 3) {
    const x = tris[i], y = tris[i + 1], z = tris[i + 2];
    if (x < minx) minx = x; if (x > maxx) maxx = x;
    if (y < miny) miny = y; if (y > maxy) maxy = y;
    if (z < minz) minz = z; if (z > maxz) maxz = z;
  }
  if (maxz - minz < H0) throw new Error('Das Objekt ist zu flach (weniger als 0,2 mm hoch).');

  /* --- Schichten --- */
  const layers = [{ z: H0, h: H0 }];
  const nUp = Math.max(0, Math.round((maxz - H0) / h));
  for (let k = 1; k <= nUp; k++) layers.push({ z: +(H0 + k * h).toFixed(4), h: h });
  const L = layers.length;
  const sliceZ = layers.map(l => l.z - l.h / 2);
  function layerOfZ(z) {
    if (z <= H0) return 0;
    return Math.min(L - 1, 1 + Math.floor((z - H0) / h - 1e-9));
  }

  /* --- Raster --- */
  const margin = (S.brim ? BRIM_WIDTH + 2.5 : S.supportBrim ? 5.5 : 2.5);
  const extX = maxx - minx + 2 * margin, extY = maxy - miny + 2 * margin;
  const ext = Math.max(extX, extY);
  const res = Math.max(0.06, ext / 1000);
  const G = makeGrid(minx - margin, miny - margin, res, Math.ceil(extX / res) + 2, Math.ceil(extY / res) + 2);
  const cres = Math.max(0.25, ext / 420);
  const C = makeGrid(minx - margin, miny - margin, cres, Math.ceil(extX / cres) + 2, Math.ceil(extY / cres) + 2);

  /* --- Dreiecke nach z sortieren --- */
  const tzmin = new Float32Array(nTri), tzmax = new Float32Array(nTri);
  for (let t = 0; t < nTri; t++) {
    const b = t * 9;
    tzmin[t] = Math.min(tris[b + 2], tris[b + 5], tris[b + 8]);
    tzmax[t] = Math.max(tris[b + 2], tris[b + 5], tris[b + 8]);
  }
  const makeSweep = () => makeSweeper(tris);
  const segmentsAt = (sw, z) => sw.at(z);
  /* Mehrfarbig: jedes Filament-Fach wird einzeln geschnitten */
  const parts = (S.parts && S.parts.length > 1) ? S.parts.slice().sort((a, b) => a.slot - b.slot) : null;
  const multi = !!parts;

  /* --- Durchgang A: grobe Masken jeder Schicht --- */
  const cmask = new Uint8Array(C.N);
  const Mc = new Array(L);
  {
    const sw = makeSweep();
    for (let i = 0; i < L; i++) {
      rasterize(segmentsAt(sw, sliceZ[i]), C, cmask);
      Mc[i] = pack(cmask);
      if (i % 20 === 0) progress(0.02 + 0.13 * i / L, 'Schichten vorbereiten');
    }
  }

  /* --- Support berechnen (von oben nach unten) --- */
  const supB = new Array(L).fill(null), ifB = new Array(L).fill(null);
  let hasSupport = false;
  const manual = (S.manual || []).filter(m => m && m.r > 0);
  if (S.support > 0 || manual.length) {
    const events = new Array(L);
    for (let i = 0; i < L; i++) events[i] = [];
    const zMinSupport = H0 + h * 0.6;
    if (S.support > 0) {
      const cls = classifyFaces(tris, minz);
      const need = S.support === 2 ? 1 : 2;
      for (let t = 0; t < nTri; t++) {
        const c = cls[t];
        if (c === 3 || c < need) continue;
        if (tzmax[t] < zMinSupport) continue;
        projectTriangle(tris, t, C, (cell, z) => {
          if (z < zMinSupport) return;
          events[layerOfZ(z)].push(cell);
        });
      }
    }
    /* Eigene Stützen der Kinder: Kreis unter dem angeklickten Punkt.
       Pro Zelle wird die Unterseite des Modells gesucht, damit die Stütze genau darunter endet. */
    for (const m of manual) {
      const r2 = m.r * m.r, best = new Map();
      const i0 = Math.max(0, Math.floor((m.x - m.r - C.ox) / cres)), i1 = Math.min(C.W - 1, Math.ceil((m.x + m.r - C.ox) / cres));
      const j0 = Math.max(0, Math.floor((m.y - m.r - C.oy) / cres)), j1 = Math.min(C.H - 1, Math.ceil((m.y + m.r - C.oy) / cres));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cx = C.ox + (i + 0.5) * cres - m.x, cy = C.oy + (j + 0.5) * cres - m.y;
        if (cx * cx + cy * cy <= r2) best.set(j * C.W + i, -Infinity);
      }
      if (!best.size) { const i = Math.floor((m.x - C.ox) / cres), j = Math.floor((m.y - C.oy) / cres); best.set(j * C.W + i, -Infinity); }
      const zLo = m.z - 4 * m.r - 2, zHi = m.z + 0.5;
      for (let t = 0; t < nTri; t++) {
        if (tzmax[t] < zLo || tzmin[t] > zHi) continue;
        const b = t * 9;
        const xmn = Math.min(tris[b], tris[b + 3], tris[b + 6]), xmx = Math.max(tris[b], tris[b + 3], tris[b + 6]);
        const ymn = Math.min(tris[b + 1], tris[b + 4], tris[b + 7]), ymx = Math.max(tris[b + 1], tris[b + 4], tris[b + 7]);
        if (xmx < m.x - m.r - cres || xmn > m.x + m.r + cres || ymx < m.y - m.r - cres || ymn > m.y + m.r + cres) continue;
        const ux = tris[b + 3] - tris[b], uy = tris[b + 4] - tris[b + 1], vx = tris[b + 6] - tris[b], vy = tris[b + 7] - tris[b + 1];
        if (ux * vy - uy * vx >= 0) continue; // nur Flächen, die nach unten zeigen
        projectTriangle(tris, t, C, (cell, z) => {
          if (!best.has(cell) || z < zLo || z > zHi) return;
          if (z > best.get(cell)) best.set(cell, z);
        });
      }
      for (const [cell, z] of best) {
        const zz = z === -Infinity ? m.z : z;
        if (zz < zMinSupport) continue;
        events[layerOfZ(zz)].push(cell);
      }
    }
    const gap = Math.max(1, Math.round(0.2 / h));
    const xyGap = Math.ceil(0.55 / cres);
    const sup = new Uint8Array(C.N), age = new Uint16Array(C.N);
    const mi = new Uint8Array(C.N), mprev = new Uint8Array(C.N), mdil = new Uint8Array(C.N), tmp = new Uint8Array(C.N);
    const ifaceLayers = Math.max(2, Math.round(0.4 / h));
    const CW = C.W;
    const growEvery = Math.max(2, Math.round(cres / (h * Math.tan(12 * Math.PI / 180))));
    const grow = new Uint8Array(C.N);
    for (let i = L - 1; i >= 0; i--) {
      // nach unten leicht breiter werden: steht stabiler
      if (i % growEvery === 0) {
        boxDilate(sup, grow, tmp, C.W, C.H, 1);
        for (let c = 0; c < C.N; c++) if (grow[c] && !sup[c]) { sup[c] = 1; age[c] = 65000; }
      }
      const k = i + 1 + gap;
      if (k < L) {
        const ev = events[k];
        for (let e = 0; e < ev.length; e++) {
          const c = ev[e];
          sup[c] = 1; age[c] = 0;
          // 1 Zelle Rand dazu, damit die Kante sicher gestützt wird
          const n4 = [c - 1, c + 1, c - CW, c + CW];
          for (let q = 0; q < 4; q++) { const d = n4[q]; if (d >= 0 && d < C.N && !sup[d]) { sup[d] = 1; age[d] = 0; } }
        }
      }
      unpack(Mc[i], mi);
      boxDilate(mi, mdil, tmp, C.W, C.H, xyGap);
      if (i > 0) unpack(Mc[i - 1], mprev); else mprev.fill(0);
      let any = false;
      const ifm = new Uint8Array(C.N);
      for (let c = 0; c < C.N; c++) {
        if (!sup[c]) continue;
        if (mdil[c] || mprev[c]) { sup[c] = 0; continue; }
        any = true;
        if (age[c] < ifaceLayers) ifm[c] = 1;
        if (age[c] < 65000) age[c]++;
      }
      if (any) { supB[i] = pack(sup); ifB[i] = pack(ifm); hasSupport = true; }
      if (i % 20 === 0) progress(0.15 + 0.1 * (L - i) / L, 'Support berechnen');
    }
  }

  /* --- Durchgang B: Bahnen pro Schicht --- */
  const fmask = new Uint8Array(G.N);
  const F = new Float32Array(G.N), F2 = new Float32Array(G.N);
  const edt = makeEDT(Math.max(G.W, G.H), G.N);
  const edgeIdx = new Int32Array(2 * G.N).fill(-1);
  const solidMask = new Uint8Array(G.N), sparseMask = new Uint8Array(G.N), tmpMask = new Uint8Array(G.N);
  const solidC = new Uint8Array(C.N), solidTmp = new Uint8Array(C.N), solidDil = new Uint8Array(C.N);
  const andB = new Uint8Array(Mc[0].length);
  const colMap = new Int32Array(G.W), rowMap = new Int32Array(G.H);
  for (let i = 0; i < G.W; i++) colMap[i] = Math.min(C.W - 1, Math.floor(((i + 0.5) * res) / cres));
  for (let j = 0; j < G.H; j++) rowMap[j] = Math.min(C.H - 1, Math.floor(((j + 0.5) * res) / cres));
  const nBot = Math.max(3, Math.ceil(0.6 / h - 1e-9));
  const nTop = Math.max(4, Math.ceil(0.8 / h - 1e-9));
  const supC = new Uint8Array(C.N), ifC = new Uint8Array(C.N), supAll = new Uint8Array(C.N);
  const Fc = new Float32Array(C.N), edtC = makeEDT(Math.max(C.W, C.H), C.N), edgeIdxC = new Int32Array(2 * C.N).fill(-1);
  const pattern = PATTERNS[S.pattern] ? S.pattern : 'linien';
  const partSweeps = multi ? parts.map(p => ({ slot: p.slot, sw: makeSweeper(p.tris), mask: new Uint8Array(G.N) })) : null;

  const layerPaths = new Array(L);
  const sw = makeSweep();
  for (let i = 0; i < L; i++) {
    const paths = [];
    const z = sliceZ[i];
    rasterize(segmentsAt(sw, z), G, fmask);
    // Bereiche pro Filament
    let regions;
    if (multi) {
      tmpMask.fill(0);
      regions = [];
      for (const ps of partSweeps) {
        rasterize(ps.sw.at(z), G, ps.mask);
        let any = false;
        for (let c = 0; c < G.N; c++) { if (ps.mask[c]) { if (tmpMask[c]) ps.mask[c] = 0; else { tmpMask[c] = 1; any = true; } } }
        if (any) regions.push({ tool: ps.slot - 1, mask: ps.mask });
      }
    } else {
      let any = false;
      for (let c = 0; c < G.N; c++) if (fmask[c]) { any = true; break; }
      regions = any ? [{ tool: 0, mask: fmask }] : [];
    }

    if (regions.length) {
      /* Massiv-Bereiche (für alle Farben gemeinsam) */
      if (i < nBot || i >= L - nTop) {
        unpack(Mc[i], solidC);
      } else {
        andB.set(Mc[i - nBot]);
        for (let k = i - nBot + 1; k <= i + nTop; k++) {
          if (k === i) continue;
          const mk = Mc[k];
          for (let b = 0; b < andB.length; b++) andB[b] &= mk[b];
        }
        unpack(andB, solidTmp);
        unpack(Mc[i], solidC);
        for (let c = 0; c < C.N; c++) solidC[c] = solidC[c] && !solidTmp[c] ? 1 : 0;
        boxDilate(solidC, solidDil, solidTmp, C.W, C.H, 1);
        solidC.set(solidDil);
      }
      for (const reg of regions) {
        signedField(reg.mask, G, F, edt, false);
        const tool = reg.tool;
        /* Wände: innen zuerst, dann aussen */
        const wallSets = [];
        for (let k = 0; k < WALLS; k++) wallSets.push(contours(F, G, (k + 0.5) * LW, edgeIdx));
        for (let k = WALLS - 1; k >= 0; k--) {
          for (const lp of wallSets[k]) {
            const pts = simplifyLoop(lp.pts, 0.015);
            if (pts.length < 6 || loopLength(pts) < 1.2) continue;
            paths.push({ type: k === 0 ? 'outer' : 'inner', pts, closed: true, tool });
          }
        }
        const lvSolid = (WALLS - 0.15) * LW, lvSparse = (WALLS - 0.25) * LW;
        let nSolid = 0, nSparse = 0;
        for (let j = 0; j < G.H; j++) {
          const rowC = rowMap[j] * C.W, rowF = j * G.W;
          for (let ii = 0; ii < G.W; ii++) {
            const c = rowF + ii, f = F[c];
            const isSolid = solidC[rowC + colMap[ii]] === 1;
            solidMask[c] = (isSolid && f >= lvSolid) ? 1 : 0;
            sparseMask[c] = (!isSolid && f >= lvSparse) ? 1 : 0;
            nSolid += solidMask[c]; nSparse += sparseMask[c];
          }
        }
        const ang = (i % 2 === 0) ? Math.PI / 4 : -Math.PI / 4;
        if (nSolid) for (const ln of lineRuns(solidMask, G, ang, LW, 0, LW * 0.8)) paths.push({ type: 'solid', pts: ln, closed: false, tool });
        if (nSparse && density > 0) for (const ln of infillLines(sparseMask, G, pattern, density, i)) paths.push({ type: 'sparse', pts: ln, closed: false, tool });
      }
    }

    /* Support: Rand + Gitter + dichtes Dach */
    if (supB[i]) {
      unpack(supB[i], supC);
      unpack(ifB[i], ifC);
      supAll.set(supC);
      for (let c = 0; c < C.N; c++) if (ifC[c]) supC[c] = 0;
      signedField(supAll, C, Fc, edtC, false);
      for (const lp of contours(Fc, C, Math.min(LW / 2, cres * 0.45), edgeIdxC)) {
        const pts = simplifyLoop(lp.pts, 0.05);
        if (pts.length >= 6 && loopLength(pts) > 1) paths.push({ type: 'support', pts, closed: true });
      }
      const sp = 3.0;
      for (const ln of lineRuns(supC, C, 0, sp, 0, 0.8)) paths.push({ type: 'support', pts: ln, closed: false });
      for (const ln of lineRuns(supC, C, Math.PI / 2, sp, sp / 2, 0.8)) paths.push({ type: 'support', pts: ln, closed: false });
      for (const ln of lineRuns(ifC, C, i % 2 ? 0 : Math.PI / 2, 0.75, 0, 0.6)) paths.push({ type: 'iface', pts: ln, closed: false });
    }

    /* Haftrand: um das Objekt und/oder um die Stützen */
    if (i === 0 && (S.brim || (S.supportBrim && supB[0]))) {
      tmpMask.fill(0);
      if (S.brim) tmpMask.set(fmask);
      if (S.supportBrim && supB[0]) {
        unpack(supB[0], supAll);
        for (let j = 0; j < G.H; j++) { const rowC = rowMap[j] * C.W, rowF = j * G.W; for (let ii = 0; ii < G.W; ii++) if (supAll[rowC + colMap[ii]]) tmpMask[rowF + ii] = 1; }
      }
      signedField(tmpMask, G, F2, edt, true);
      // Haftrand darf nicht durch das Objekt laufen
      signedField(fmask, G, F, edt, true);
      for (let c = 0; c < G.N; c++) solidMask[c] = F[c] < -LW * 0.6 ? 1 : 0;
      const width = S.brim ? BRIM_WIDTH : 3;
      const nb = Math.round(width / LW);
      for (let k = nb - 1; k >= 0; k--) {
        const loops = contours(F2, G, -(k + 0.5) * LW, edgeIdx);
        for (const lp of loops) {
          if (lp.area <= 0) continue;
          const pts = simplifyLoop(lp.pts, 0.02);
          if (S.brim) { paths.push({ type: 'brim', pts, closed: true }); continue; }
          const closedPts = pts.concat([pts[0], pts[1]]);
          for (const piece of clipPoly(solidMask, G, closedPts, 1)) paths.push({ type: 'brim', pts: piece, closed: false });
        }
      }
    }

    layerPaths[i] = paths;
    if (i % 3 === 0) progress(0.25 + 0.6 * i / L, 'Schicht ' + (i + 1) + ' von ' + L);
  }

  progress(0.86, 'G-Code schreiben');
  return writeGcode(layerPaths, layers, P, Q, S, { minx, miny, maxx, maxy, maxz, hasSupport }, progress);
}

/* Schnittlinien eines Dreiecksnetzes auf Höhe z (Schicht für Schicht aufsteigend) */
function makeSweeper(tris) {
  const nTri = tris.length / 9;
  const tzmin = new Float32Array(nTri), tzmax = new Float32Array(nTri);
  for (let t = 0; t < nTri; t++) {
    const b = t * 9;
    tzmin[t] = Math.min(tris[b + 2], tris[b + 5], tris[b + 8]);
    tzmax[t] = Math.max(tris[b + 2], tris[b + 5], tris[b + 8]);
  }
  const order = new Uint32Array(nTri);
  for (let t = 0; t < nTri; t++) order[t] = t;
  order.sort((a, b) => tzmin[a] - tzmin[b]);
  let ptr = 0; const active = [];
  return {
    at(z) {
      while (ptr < nTri && tzmin[order[ptr]] <= z) { active.push(order[ptr]); ptr++; }
      const segs = [];
      let w = 0;
      for (let a = 0; a < active.length; a++) {
        const t = active[a];
        if (tzmax[t] < z) continue;
        active[w++] = t;
        const b = t * 9;
        const ax = tris[b], ay = tris[b + 1], az = tris[b + 2];
        const bx = tris[b + 3], by = tris[b + 4], bz = tris[b + 5];
        const cx = tris[b + 6], cy = tris[b + 7], cz = tris[b + 8];
        const sa = az > z, sb = bz > z, sc = cz > z;
        if (sa === sb && sb === sc) continue;
        let x1, y1, x2, y2, got = 0;
        if (sa !== sb) { const k = (z - az) / (bz - az); x1 = ax + k * (bx - ax); y1 = ay + k * (by - ay); got = 1; }
        if (sb !== sc) { const k = (z - bz) / (cz - bz); const x = bx + k * (cx - bx), y = by + k * (cy - by); if (got) { x2 = x; y2 = y; } else { x1 = x; y1 = y; } got++; }
        if (got < 2 && sc !== sa) { const k = (z - cz) / (az - cz); x2 = cx + k * (ax - cx); y2 = cy + k * (ay - cy); got++; }
        if (got < 2) continue;
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz;
        if ((x2 - x1) * (-ny) + (y2 - y1) * nx < 0) segs.push(x2, y2, x1, y1);
        else segs.push(x1, y1, x2, y2);
      }
      active.length = w;
      return segs;
    }
  };
}

/* Füllmuster: Linien, Gitter, Dreiecke oder Waben (alle weltweit ausgerichtet) */
const PATTERNS = { linien: 'Linien', gitter: 'Gitter', dreiecke: 'Dreiecke', waben: 'Waben' };
function infillLines(mask, g, pattern, density, layerIdx) {
  const out = [];
  const push = (arr) => { for (const a of arr) out.push(a); };
  if (pattern === 'gitter') {
    const sp = 2 * LW / density;
    push(lineRuns(mask, g, Math.PI / 4, sp, 0, LW * 1.2));
    push(lineRuns(mask, g, -Math.PI / 4, sp, 0, LW * 1.2));
  } else if (pattern === 'dreiecke') {
    const sp = 3 * LW / density;
    for (const a of [0, Math.PI / 3, 2 * Math.PI / 3]) push(lineRuns(mask, g, a, sp, 0, LW * 1.2));
  } else if (pattern === 'waben') {
    // Wabenzeilen: Trapezwellen, die sich zu Sechsecken ergänzen
    const Hh = Math.max(0.6, 4 * LW / (3 * density) - LW), a = 2 * Hh / Math.sqrt(3);
    const per = 3 * a, rowH = Hh + LW;
    const x0 = g.ox, x1 = g.ox + g.W * g.res, y0 = g.oy, y1 = g.oy + g.H * g.res;
    const kStart = Math.floor(x0 / per) - 1, kEnd = Math.ceil(x1 / per) + 1;
    const flip = layerIdx % 2 === 1;
    for (let r = Math.floor(y0 / (2 * rowH)) - 1; r * 2 * rowH <= y1 + 2 * rowH; r++) {
      for (const half of [0, 1]) {
        const yb = r * 2 * rowH + half * rowH;
        const xs = 0;
        const pts = [];
        for (let k = kStart; k <= kEnd; k++) {
          const bx = k * per + xs;
          if (!half) { pts.push(bx, yb, bx + a, yb, bx + 1.5 * a, yb + Hh, bx + 2.5 * a, yb + Hh); }
          else { pts.push(bx, yb + Hh, bx + a, yb + Hh, bx + 1.5 * a, yb, bx + 2.5 * a, yb); }
        }
        if (flip) { const rp = []; for (let q = pts.length - 2; q >= 0; q -= 2) rp.push(pts[q], pts[q + 1]); push(clipPoly(mask, g, rp, LW * 1.2)); }
        else push(clipPoly(mask, g, pts, LW * 1.2));
      }
    }
  } else {
    const ang = (layerIdx % 2 === 0) ? Math.PI / 4 : -Math.PI / 4;
    push(lineRuns(mask, g, ang, LW / density, 0, LW * 1.2));
  }
  return out;
}

/* Schneidet eine Polylinie an einer Maske zu: Teilstücke innerhalb */
function clipPoly(mask, g, pts, minLen) {
  const out = [], step = g.res * 0.8, W = g.W, H = g.H, r = g.res;
  let cur = null, curLen = 0, px = 0, py = 0;
  const inside = (x, y) => { const i = Math.floor((x - g.ox) / r), j = Math.floor((y - g.oy) / r); return i >= 0 && j >= 0 && i < W && j < H && mask[j * W + i] === 1; };
  const close = () => { if (cur && cur.length >= 4 && curLen >= minLen) out.push(cur); cur = null; curLen = 0; };
  for (let q = 0; q + 3 < pts.length; q += 2) {
    const ax = pts[q], ay = pts[q + 1], bx = pts[q + 2], by = pts[q + 3];
    const L = Math.hypot(bx - ax, by - ay); if (L < 1e-9) continue;
    const n = Math.max(1, Math.ceil(L / step));
    for (let s = (q === 0 ? 0 : 1); s <= n; s++) {
      const t = s / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      if (inside(x, y)) {
        if (!cur) { cur = [x, y]; px = x; py = y; }
        else if (s === n) { cur.push(x, y); curLen += Math.hypot(x - px, y - py); px = x; py = y; }
        else { // letzten Punkt fortschreiben, solange gerade
          if (cur.length >= 4 && cur._seg === q) { cur[cur.length - 2] = x; cur[cur.length - 1] = y; }
          else cur.push(x, y);
          curLen += Math.hypot(x - px, y - py); px = x; py = y;
        }
        cur._seg = q;
      } else close();
    }
  }
  close();
  return out;
}

/* ---------------------------------------------------------------------
   Raster-Werkzeuge
   --------------------------------------------------------------------- */
function makeGrid(ox, oy, res, W, H) { return { ox, oy, res, W, H, N: W * H, rows: null }; }

/* Füllt die Maske mit der Nonzero-Regel (überlappende Körper werden vereinigt) */
function rasterize(segs, g, mask) {
  mask.fill(0);
  if (!g.rows) { g.rows = new Array(g.H); for (let j = 0; j < g.H; j++) g.rows[j] = []; }
  const rows = g.rows;
  const touched = [];
  const r = g.res, oy = g.oy, ox = g.ox;
  for (let s = 0; s < segs.length; s += 4) {
    const x1 = segs[s], y1 = segs[s + 1], x2 = segs[s + 2], y2 = segs[s + 3];
    if (y1 === y2) continue;
    const dir = y2 > y1 ? 1 : -1;
    const ylo = Math.min(y1, y2), yhi = Math.max(y1, y2);
    let j0 = Math.ceil((ylo - oy) / r - 0.5), j1 = Math.ceil((yhi - oy) / r - 0.5) - 1;
    if (j0 < 0) j0 = 0; if (j1 > g.H - 1) j1 = g.H - 1;
    const k = (x2 - x1) / (y2 - y1);
    for (let j = j0; j <= j1; j++) {
      const cy = oy + (j + 0.5) * r;
      const row = rows[j];
      if (row.length === 0) touched.push(j);
      row.push(x1 + (cy - y1) * k, dir);
    }
  }
  const W = g.W;
  for (let t = 0; t < touched.length; t++) {
    const j = touched[t], row = rows[j], n = row.length;
    for (let a = 2; a < n; a += 2) {          // Insertion-Sort auf Paaren
      const x = row[a], d = row[a + 1];
      let b = a - 2;
      while (b >= 0 && row[b] > x) { row[b + 2] = row[b]; row[b + 3] = row[b + 1]; b -= 2; }
      row[b + 2] = x; row[b + 3] = d;
    }
    let wind = 0;
    const base = j * W;
    for (let a = 0; a < n - 2; a += 2) {
      wind += row[a + 1];
      if (wind !== 0) {
        let i0 = Math.ceil((row[a] - ox) / r - 0.5), i1 = Math.ceil((row[a + 2] - ox) / r - 0.5) - 1;
        if (i0 < 0) i0 = 0; if (i1 > W - 1) i1 = W - 1;
        for (let i = i0; i <= i1; i++) mask[base + i] = 1;
      }
    }
    row.length = 0;
  }
}

function pack(mask) {
  const out = new Uint8Array((mask.length + 7) >> 3);
  for (let i = 0; i < mask.length; i++) if (mask[i]) out[i >> 3] |= 1 << (i & 7);
  return out;
}
function unpack(bits, mask) {
  const n = mask.length;
  for (let i = 0; i < n; i++) mask[i] = (bits[i >> 3] >> (i & 7)) & 1;
}

/* Quadratische Dilatation um r Zellen (separierbar) */
function boxDilate(src, dst, tmp, W, H, r) {
  if (r <= 0) { dst.set(src); return; }
  for (let j = 0; j < H; j++) {
    const b = j * W;
    let cnt = 0;
    for (let i = 0; i < Math.min(r, W); i++) cnt += src[b + i];
    for (let i = 0; i < W; i++) {
      if (i + r < W) cnt += src[b + i + r];
      if (i - r - 1 >= 0) cnt -= src[b + i - r - 1];
      tmp[b + i] = cnt > 0 ? 1 : 0;
    }
  }
  for (let i = 0; i < W; i++) {
    let cnt = 0;
    for (let j = 0; j < Math.min(r, H); j++) cnt += tmp[j * W + i];
    for (let j = 0; j < H; j++) {
      if (j + r < H) cnt += tmp[(j + r) * W + i];
      if (j - r - 1 >= 0) cnt -= tmp[(j - r - 1) * W + i];
      dst[j * W + i] = cnt > 0 ? 1 : 0;
    }
  }
}

/* Exakte euklidische Distanztransformation (Felzenszwalb & Huttenlocher) */
function makeEDT(maxDim, N) {
  return {
    f: new Float64Array(maxDim), d: new Float64Array(maxDim),
    v: new Int32Array(maxDim), z: new Float64Array(maxDim + 1),
    a: new Float64Array(N), b: new Float64Array(N)
  };
}
const INF = 1e20;
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dq = q - v[k];
    d[q] = dq * dq + f[v[k]];
  }
}
function edt2d(arr, W, H, E) {
  const f = E.f, d = E.d, v = E.v, z = E.z;
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) f[j] = arr[j * W + i];
    edt1d(f, H, d, v, z);
    for (let j = 0; j < H; j++) arr[j * W + i] = d[j];
  }
  for (let j = 0; j < H; j++) {
    const b = j * W;
    for (let i = 0; i < W; i++) f[i] = arr[b + i];
    edt1d(f, W, d, v, z);
    for (let i = 0; i < W; i++) arr[b + i] = d[i];
  }
}
/* Vorzeichenbehaftetes Abstandsfeld in mm: innen positiv, aussen negativ */
function signedField(mask, g, F, E, withOutside) {
  const N = g.N, r = g.res, a = E.a;
  for (let c = 0; c < N; c++) a[c] = mask[c] ? INF : 0;
  edt2d(a, g.W, g.H, E);
  if (withOutside) {
    const b = E.b;
    for (let c = 0; c < N; c++) b[c] = mask[c] ? 0 : INF;
    edt2d(b, g.W, g.H, E);
    for (let c = 0; c < N; c++) F[c] = mask[c] ? Math.sqrt(a[c]) * r - r / 2 : -(Math.sqrt(b[c]) * r - r / 2);
  } else {
    for (let c = 0; c < N; c++) F[c] = mask[c] ? Math.sqrt(a[c]) * r - r / 2 : -r;
  }
}

/* Marching Squares: geschlossene, orientierte Konturen (innen links → aussen CCW) */
function contours(F, g, level, edgeIdx) {
  const W = g.W, H = g.H, r = g.res, ox = g.ox, oy = g.oy;
  const px = [], py = [], nxt = [], touched = [];
  function pt(eid, i, j, vert) {
    let p = edgeIdx[eid];
    if (p >= 0) return p;
    let x, y;
    if (!vert) {
      const va = F[j * W + i] - level, vb = F[j * W + i + 1] - level;
      const t = va / (va - vb);
      x = ox + (i + 0.5 + t) * r; y = oy + (j + 0.5) * r;
    } else {
      const va = F[j * W + i] - level, vb = F[(j + 1) * W + i] - level;
      const t = va / (va - vb);
      x = ox + (i + 0.5) * r; y = oy + (j + 0.5 + t) * r;
    }
    p = px.length; px.push(x); py.push(y); nxt.push(-1);
    edgeIdx[eid] = p; touched.push(eid);
    return p;
  }
  function seg(a, b) { nxt[a] = b; }
  for (let j = 0; j < H - 1; j++) {
    const row = j * W, row1 = row + W;
    for (let i = 0; i < W - 1; i++) {
      const v0 = F[row + i] - level, v1 = F[row + i + 1] - level, v2 = F[row1 + i + 1] - level, v3 = F[row1 + i] - level;
      const cs = (v0 > 0 ? 1 : 0) | (v1 > 0 ? 2 : 0) | (v2 > 0 ? 4 : 0) | (v3 > 0 ? 8 : 0);
      if (cs === 0 || cs === 15) continue;
      const B = () => pt((j * W + i) * 2, i, j, false);
      const T = () => pt(((j + 1) * W + i) * 2, i, j + 1, false);
      const Lf = () => pt((j * W + i) * 2 + 1, i, j, true);
      const R = () => pt((j * W + i + 1) * 2 + 1, i + 1, j, true);
      switch (cs) {
        case 1: seg(B(), Lf()); break;
        case 2: seg(R(), B()); break;
        case 3: seg(R(), Lf()); break;
        case 4: seg(T(), R()); break;
        case 5: if ((v0 + v1 + v2 + v3) > 0) { seg(T(), Lf()); seg(B(), R()); } else { seg(B(), Lf()); seg(T(), R()); } break;
        case 6: seg(T(), B()); break;
        case 7: seg(T(), Lf()); break;
        case 8: seg(Lf(), T()); break;
        case 9: seg(B(), T()); break;
        case 10: if ((v0 + v1 + v2 + v3) > 0) { seg(Lf(), B()); seg(R(), T()); } else { seg(R(), B()); seg(Lf(), T()); } break;
        case 11: seg(R(), T()); break;
        case 12: seg(Lf(), R()); break;
        case 13: seg(B(), R()); break;
        case 14: seg(Lf(), B()); break;
      }
    }
  }
  for (let t = 0; t < touched.length; t++) edgeIdx[touched[t]] = -1;
  const n = px.length, seen = new Uint8Array(n), loops = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const pts = [];
    let p = s, guard = 0;
    while (p >= 0 && !seen[p] && guard++ < n + 2) { seen[p] = 1; pts.push(px[p], py[p]); p = nxt[p]; }
    if (p !== s || pts.length < 6) continue;
    let area = 0;
    for (let k = 0; k < pts.length; k += 2) {
      const k2 = (k + 2) % pts.length;
      area += pts[k] * pts[k2 + 1] - pts[k2] * pts[k + 1];
    }
    loops.push({ pts, area: area / 2 });
  }
  return loops;
}

function simplifyLoop(pts, tol) {
  const n = pts.length / 2;
  if (n < 8) return pts;
  // geschlossene Schleife: am weitesten entfernten Punkt vom Start aufteilen
  let far = 0, fd = -1;
  for (let k = 1; k < n; k++) { const d = (pts[2 * k] - pts[0]) ** 2 + (pts[2 * k + 1] - pts[1]) ** 2; if (d > fd) { fd = d; far = k; } }
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[far] = 1;
  rdp(pts, 0, far, tol * tol, keep, n);
  rdp(pts, far, n, tol * tol, keep, n);
  const out = [];
  for (let k = 0; k < n; k++) if (keep[k]) out.push(pts[2 * k], pts[2 * k + 1]);
  return out;
}
function rdp(pts, a, b, tol2, keep, n) {
  const stack = [[a, b]];
  while (stack.length) {
    const [s, e] = stack.pop();
    if (e - s < 2) continue;
    const ei = e % n;
    const ax = pts[2 * s], ay = pts[2 * s + 1], bx = pts[2 * ei], by = pts[2 * ei + 1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let md = -1, mi = -1;
    for (let k = s + 1; k < e; k++) {
      const px = pts[2 * k] - ax, py = pts[2 * k + 1] - ay;
      let d;
      if (L2 < 1e-12) d = px * px + py * py;
      else { const c = px * dy - py * dx; d = c * c / L2; }
      if (d > md) { md = d; mi = k; }
    }
    if (md > tol2) { keep[mi] = 1; stack.push([s, mi], [mi, e]); }
  }
}
function loopLength(pts) {
  let s = 0;
  for (let k = 0; k < pts.length; k += 2) { const k2 = (k + 2) % pts.length; s += Math.hypot(pts[k2] - pts[k], pts[k2 + 1] - pts[k + 1]); }
  return s;
}

/* Parallele Linien innerhalb einer Maske, weltweit ausgerichtet (Schichten passen aufeinander) */
function lineRuns(mask, g, ang, spacing, phase, minLen) {
  const ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux;
  const x0 = g.ox, y0 = g.oy, x1 = g.ox + g.W * g.res, y1 = g.oy + g.H * g.res;
  const cx = [x0, x1, x1, x0], cy = [y0, y0, y1, y1];
  let tmin = Infinity, tmax = -Infinity, smin = Infinity, smax = -Infinity;
  for (let k = 0; k < 4; k++) {
    const t = cx[k] * vx + cy[k] * vy, s = cx[k] * ux + cy[k] * uy;
    if (t < tmin) tmin = t; if (t > tmax) tmax = t; if (s < smin) smin = s; if (s > smax) smax = s;
  }
  const step = g.res * 0.8, W = g.W, H = g.H, r = g.res;
  const out = [];
  let flip = false;
  const k0 = Math.ceil((tmin - phase) / spacing), k1 = Math.floor((tmax - phase) / spacing);
  for (let k = k0; k <= k1; k++) {
    const t = phase + k * spacing;
    const bx = t * vx, by = t * vy;
    const runs = [];
    let inRun = false, sStart = 0, sLast = 0;
    for (let s = smin; s <= smax; s += step) {
      const x = bx + s * ux, y = by + s * uy;
      const i = Math.floor((x - x0) / r), j = Math.floor((y - y0) / r);
      const inside = i >= 0 && j >= 0 && i < W && j < H && mask[j * W + i] === 1;
      if (inside) { if (!inRun) { inRun = true; sStart = s; } sLast = s; }
      else if (inRun) { inRun = false; if (sLast - sStart >= minLen) runs.push(sStart, sLast); }
    }
    if (inRun && sLast - sStart >= minLen) runs.push(sStart, sLast);
    if (!runs.length) continue;
    const segs = [];
    for (let q = 0; q < runs.length; q += 2) {
      const a = runs[q], b = runs[q + 1];
      segs.push([bx + a * ux, by + a * uy, bx + b * ux, by + b * uy]);
    }
    if (flip) { segs.reverse(); for (const sg of segs) { const t0 = sg[0], t1 = sg[1]; sg[0] = sg[2]; sg[1] = sg[3]; sg[2] = t0; sg[3] = t1; } }
    for (const sg of segs) out.push(sg);
    flip = !flip;
  }
  return out;
}

/* Projiziert ein Dreieck senkrecht auf das grobe Raster und meldet (Zelle, z) */
function projectTriangle(tris, t, C, cb) {
  const b = t * 9;
  const ax = tris[b], ay = tris[b + 1], az = tris[b + 2];
  const bx = tris[b + 3], by = tris[b + 4], bz = tris[b + 5];
  const cx = tris[b + 6], cy = tris[b + 7], cz = tris[b + 8];
  const r = C.res;
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - C.ox) / r - 0.5));
  const i1 = Math.min(C.W - 1, Math.ceil((Math.max(ax, bx, cx) - C.ox) / r - 0.5));
  const j0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - C.oy) / r - 0.5));
  const j1 = Math.min(C.H - 1, Math.ceil((Math.max(ay, by, cy) - C.oy) / r - 0.5));
  const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(det) < 1e-12) return;
  let hit = false;
  for (let j = j0; j <= j1; j++) {
    const py = C.oy + (j + 0.5) * r;
    for (let i = i0; i <= i1; i++) {
      const px = C.ox + (i + 0.5) * r;
      const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det;
      const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
      hit = true;
      cb(j * C.W + i, l1 * az + l2 * bz + l3 * cz);
    }
  }
  if (!hit) { // sehr kleines Dreieck: Schwerpunkt verwenden
    const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3;
    const i = Math.floor((mx - C.ox) / r), j = Math.floor((my - C.oy) / r);
    if (i >= 0 && j >= 0 && i < C.W && j < C.H) cb(j * C.W + i, (az + bz + cz) / 3);
  }
}

/* ---------------------------------------------------------------------
   G-Code
   --------------------------------------------------------------------- */
const TYPE_ORDER = ['brim', 'inner', 'outer', 'solid', 'sparse', 'support', 'iface'];
const TYPE_ID = { brim: 0, outer: 1, inner: 2, solid: 3, sparse: 4, support: 5, iface: 6 };
const TYPE_NAME = { brim: 'Skirt', outer: 'Outer wall', inner: 'Inner wall', solid: 'Internal solid infill', sparse: 'Sparse infill', support: 'Support', iface: 'Support interface' };

function orderPaths(paths, sx, sy) {
  const out = [];
  let x = sx, y = sy;
  for (const type of TYPE_ORDER) {
    const group = paths.filter(p => p.type === type);
    if (!group.length) continue;
    const used = new Uint8Array(group.length);
    const greedy = group.length <= 2500;
    for (let n = 0; n < group.length; n++) {
      let best = -1, bd = Infinity, bestK = 0, bestRev = false;
      if (greedy) {
        for (let g = 0; g < group.length; g++) {
          if (used[g]) continue;
          const p = group[g];
          if (p.closed) {
            const pts = p.pts;
            for (let k = 0; k < pts.length; k += 2) {
              const d = (pts[k] - x) ** 2 + (pts[k + 1] - y) ** 2;
              if (d < bd) { bd = d; best = g; bestK = k; }
            }
          } else {
            const pts = p.pts, m = pts.length;
            const d1 = (pts[0] - x) ** 2 + (pts[1] - y) ** 2;
            const d2 = (pts[m - 2] - x) ** 2 + (pts[m - 1] - y) ** 2;
            if (d1 < bd) { bd = d1; best = g; bestRev = false; }
            if (d2 < bd) { bd = d2; best = g; bestRev = true; }
          }
        }
      } else { best = n; }
      used[best] = 1;
      let p = group[best], pts = p.pts;
      if (p.closed) {
        if (bestK) pts = pts.slice(bestK).concat(pts.slice(0, bestK));
        pts = pts.concat([pts[0], pts[1]]);
      } else if (bestRev) {
        const rp = [];
        for (let k = pts.length - 2; k >= 0; k -= 2) rp.push(pts[k], pts[k + 1]);
        pts = rp;
      }
      out.push({ type, pts, tool: p.tool });
      x = pts[pts.length - 2]; y = pts[pts.length - 1];
    }
  }
  return out;
}

function writeGcode(layerPaths, layers, P, Q, S, info, progress) {
  const L = layers.length;
  const g = [];
  const fmt = (v) => { let s = v.toFixed(3); s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
  const fmtE = (v) => v.toFixed(5).replace(/\.?0+$/, '');
  const maxSpeed = MAT.maxVol / (LW * Q.h);

  /* Reihenfolge + Zeiten vorbereiten (pro Farbe gruppiert, möglichst wenige Wechsel) */
  let px = 130, py = 130;
  const ordered = new Array(L), layerTime = new Float64Array(L), speedFactor = new Float64Array(L);
  let initTool = -1;
  for (let i = 0; i < L && initTool < 0; i++) for (const p of layerPaths[i]) if (p.tool != null) { initTool = p.tool; break; }
  if (initTool < 0) initTool = 0;
  let planTool = initTool, changes = 0;
  for (let i = 0; i < L; i++) {
    const tools = [...new Set(layerPaths[i].filter(p => p.tool != null).map(p => p.tool))].sort((a, b) => a - b);
    if (tools.includes(planTool)) { tools.splice(tools.indexOf(planTool), 1); tools.unshift(planTool); }
    if (!tools.length) tools.push(planTool);
    let ops = [];
    tools.forEach((t, k) => {
      const grp = layerPaths[i].filter(p => p.tool === t || (k === 0 && p.tool == null));
      const o = orderPaths(grp, px, py);
      for (const op of o) op.tool = t;
      if (o.length) { px = o[o.length - 1].pts[o[o.length - 1].pts.length - 2]; py = o[o.length - 1].pts[o[o.length - 1].pts.length - 1]; }
      ops = ops.concat(o);
    });
    changes += tools.filter((t, k) => k > 0 || t !== planTool).length;
    planTool = tools[tools.length - 1];
    ordered[i] = ops;
    let t = 0, cx = px, cy = py;
    for (const op of ops) {
      const sp = speedOf(op.type, i);
      const pts = op.pts;
      t += Math.hypot(pts[0] - cx, pts[1] - cy) / P.travel + 0.15;
      for (let k = 2; k < pts.length; k += 2) t += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]) / sp;
      cx = pts[pts.length - 2]; cy = pts[pts.length - 1];
    }
    let f = 1;
    if (t > 0 && t < MIN_LAYER_TIME && i > 0) f = Math.max(t / MIN_LAYER_TIME, 0.15);
    speedFactor[i] = f;
    layerTime[i] = t / f + 0.5;
  }
  function speedOf(type, i) {
    if (i === 0) return FIRST_SPEED;
    return Math.min(Q.sp[type] || 100, maxSpeed);
  }
  const startOverhead = 240; // Aufheizen, Kalibrieren, Reinigungslinie
  let total = startOverhead;
  for (let i = 0; i < L; i++) total += layerTime[i] * 1.12;
  const tcSeconds = P.toolchange({ z: 1, next: 0, count: 2 }).seconds;
  total += changes * tcSeconds;

  /* Vorschau-Daten */
  let segCount = 0;
  for (let i = 0; i < L; i++) for (const op of ordered[i]) segCount += op.pts.length / 2 - 1;
  const pSeg = new Float32Array(segCount * 4), pType = new Uint8Array(segCount), pTool = new Uint8Array(segCount), pOff = new Int32Array(L + 1), pZ = new Float32Array(L);

  /* Zustand */
  let x = 0, y = 0, z = 1, retracted = false, eTotal = 0, curF = 0, elapsed = startOverhead;
  let activeTool = initTool, tcCount = 0;
  const eTool = [0, 0, 0, 0];
  const ret = P.retract, retF = P.retractF;
  function G1(parts, F) {
    let s = parts;
    if (F && F !== curF) { s += ' F' + F; curF = F; }
    g.push(s);
  }
  function retract() { if (!retracted) { g.push('G1 E-' + ret + ' F' + retF); retracted = true; curF = retF; } }
  function unretract() { if (retracted) { g.push('G1 E' + ret + ' F' + retF); retracted = false; curF = retF; } }
  function travel(tx, ty, layerZ) {
    const d = Math.hypot(tx - x, ty - y);
    if (d < 0.01) return;
    const fT = Math.round(P.travel * 60);
    if (d > 1.5) {
      retract();
      G1('G1 Z' + fmt(layerZ + P.zhop), 900);
      G1('G1 X' + fmt(tx) + ' Y' + fmt(ty), fT);
      G1('G1 Z' + fmt(layerZ), 900);
    } else {
      G1('G1 X' + fmt(tx) + ' Y' + fmt(ty), fT);
    }
    x = tx; y = ty;
  }

  let si = 0;
  for (let i = 0; i < L; i++) {
    const lz = layers[i].z, lh = layers[i].h;
    const w = i === 0 ? LW0 : LW;
    const area = (w - lh) * lh + Math.PI * (lh / 2) * (lh / 2);
    const ePerMm = area / FIL_AREA;
    pOff[i] = si; pZ[i] = lz;

    g.push(';LAYER_CHANGE');
    g.push(';Z:' + fmt(lz));
    g.push(';HEIGHT:' + fmt(lh));
    g.push('G92 E0');
    const pct = Math.min(99, Math.round(100 * (elapsed - startOverhead) / Math.max(1, total - startOverhead)));
    g.push('M73 P' + pct + ' R' + Math.max(0, Math.round((total - elapsed) / 60)));
    if (i === 0) { g.push('M106 S0'); g.push('M204 S' + P.accel0); }
    if (i === 1) { g.push('M106 S150'); g.push('M204 S' + P.accel); }
    if (i === 2) g.push('M106 S255');

    if (lz > z) {
      if (i > 0) retract();
      G1('G1 Z' + fmt(lz + (i > 0 ? P.zhop : 0)), 900);
      z = lz;
      if (i === 0) G1('G1 Z' + fmt(lz), 900);
    }
    let lastType = '';
    let first = true;
    for (const op of ordered[i]) {
      const pts = op.pts;
      if (op.tool !== activeTool) {
        retract();
        tcCount++;
        const tc = P.toolchange({ z: lz, next: op.tool, count: tcCount });
        g.push('; ===== Farbwechsel zu Fach ' + (op.tool + 1) + ' =====');
        for (const l of tc.lines) g.push(l);
        curF = 0; retracted = tc.retracted; x = tc.pos[0]; y = tc.pos[1];
        activeTool = op.tool;
        lastType = '';
        elapsed += tc.seconds;
        // sicher zur nächsten Stelle fahren
        G1('G1 Z' + fmt(lz + P.zhop + (tc.zUp || 0)), 900);
        G1('G1 X' + fmt(pts[0]) + ' Y' + fmt(pts[1]), Math.round(P.travel * 60));
        G1('G1 Z' + fmt(lz), 900);
        x = pts[0]; y = pts[1]; first = false;
      }
      if (first && i > 0) {
        G1('G1 X' + fmt(pts[0]) + ' Y' + fmt(pts[1]), Math.round(P.travel * 60));
        G1('G1 Z' + fmt(lz), 900);
        x = pts[0]; y = pts[1];
      } else {
        travel(pts[0], pts[1], lz);
      }
      first = false;
      unretract();
      if (op.type !== lastType) { g.push(';TYPE:' + TYPE_NAME[op.type]); lastType = op.type; }
      const sp = speedOf(op.type, i) * speedFactor[i];
      const F = Math.max(600, Math.round(sp * 60));
      const tid = TYPE_ID[op.type];
      for (let k = 2; k < pts.length; k += 2) {
        const nx = pts[k], ny = pts[k + 1];
        const d = Math.hypot(nx - x, ny - y);
        if (d < 1e-4) continue;
        const e = d * ePerMm;
        eTotal += e; eTool[activeTool] += e;
        G1('G1 X' + fmt(nx) + ' Y' + fmt(ny) + ' E' + fmtE(e), F);
        pSeg[si * 4] = x; pSeg[si * 4 + 1] = y; pSeg[si * 4 + 2] = nx; pSeg[si * 4 + 3] = ny; pType[si] = tid; pTool[si] = activeTool; si++;
        x = nx; y = ny;
      }
      // kurzes Abwischen am Ende von Wänden
      if (op.type === 'outer') retract();
    }
    elapsed += layerTime[i] * 1.12;
    if (i % 10 === 0) progress(0.86 + 0.12 * i / L, 'G-Code schreiben');
  }
  pOff[L] = si;

  const lastZ = layers[L - 1].z;
  const body = g.join('\n');
  const startG = P.start({ minx: info.minx, miny: info.miny, maxx: info.maxx, maxy: info.maxy, tool: initTool });
  const endG = P.end({ lastZ });
  const grams = eTotal * FIL_AREA / 1000 * MAT.density;
  const timeStr = fmtTime(total);

  const head = [
    '; HEADER_BLOCK_START',
    '; generated by Creality_Print V7.0.1 (AL3Dprint 0.3.1)',
    '; estimated printing time (normal mode): ' + timeStr,
    '; total layer number: ' + L,
    '; filament used [mm]: ' + eTotal.toFixed(2),
    '; filament used [g]: ' + eTool.filter((e, k) => e > 0 || k === 0).map(e => (e * FIL_AREA / 1000 * MAT.density).toFixed(2)).join(','),
    '; HEADER_BLOCK_END'
  ].join('\n');
  const settings = [
    '; AL3Dprint – Einstellungen',
    '; printer_model = ' + P.name,
    '; nozzle_diameter = 0.4',
    '; filament_type = ' + MAT.name,
    '; nozzle_temperature = ' + MAT.nozzle,
    '; bed_temperature = ' + MAT.bed,
    '; layer_height = ' + Q.h,
    '; initial_layer_print_height = ' + H0,
    '; sparse_infill_density = ' + Math.round(INFILL[S.infill] * 100) + '%',
    '; wall_loops = ' + WALLS,
    '; enable_support = ' + (S.support > 0 ? 1 : 0),
    '; eigene_stuetzen = ' + ((S.manual || []).length),
    '; support_threshold_angle = ' + (S.support === 2 ? 90 - OVH_OK : 90 - OVH_RED),
    '; brim = ' + (S.brim ? BRIM_WIDTH + 'mm' : 'aus'),
    '; support_brim = ' + (S.supportBrim ? 'ein' : 'aus'),
    '; sparse_infill_pattern = ' + (PATTERNS[S.pattern] || 'Linien'),
    '; filament_slots = ' + eTool.map((e, k) => e > 0 ? (k + 1) : null).filter(Boolean).join(','),
    '; toolchanges = ' + tcCount
  ].join('\n');
  const tail = [
    'M106 S0',
    endG,
    'M73 P100 R0',
    '; Ende'
  ].join('\n');
  const main = [settings, '', '; ===== Start =====', startG, 'G90', 'M83', 'G92 E0', '', '; ===== Druck =====', body, '', '; ===== Ende =====', tail, ''].join('\n');

  return {
    head, main,
    stats: { seconds: total, timeStr, filamentMm: eTotal, grams, layers: L, hasSupport: info.hasSupport, height: lastZ,
      toolGrams: eTool.map(e => e * FIL_AREA / 1000 * MAT.density), tools: eTool.filter(e => e > 0).length, toolchanges: tcCount },
    preview: { seg: pSeg, type: pType, tool: pTool, off: pOff, z: pZ }
  };
}

function fmtTime(sec) {
  sec = Math.round(sec);
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  return (hh ? hh + 'h ' : '') + mm + 'm ' + ss + 's';
}

/* ---------------------------------------------------------------------
   Worker-Anbindung
   --------------------------------------------------------------------- */
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = function (ev) {
    const m = ev.data;
    if (m.cmd !== 'slice') return;
    try {
      const res = sliceModel(m.tris, m.settings, (p, msg) => self.postMessage({ type: 'progress', p, msg }));
      const pv = res.preview;
      self.postMessage({ type: 'done', head: res.head, main: res.main, stats: res.stats, preview: pv },
        [pv.seg.buffer, pv.type.buffer, pv.tool.buffer, pv.off.buffer, pv.z.buffer]);
    } catch (e) {
      self.postMessage({ type: 'error', msg: e && e.message ? e.message : String(e) });
    }
  };
}
if (typeof module !== 'undefined') module.exports = { PATTERNS, sliceModel, classifyFaces, PROFILES, QUALITY, INFILL, MAT, rasterize, makeGrid, contours, signedField, makeEDT };
