/* =====================================================================
   Schul-Slicer · Oberfläche, 3D-Ansicht, Überhang-Check
   ===================================================================== */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  /* ---------------- Zustand ---------------- */
  const state = {
    printer: null, quality: null, infill: null, support: null, brim: null, pattern: null, supportBrim: null,
    items: [], cur: 0,
    manual: [], supMode: false, supR: 3, step: 1, done: new Set(),
    name: '', base: null,            // Float32Array, um Ursprung zentriert
    rot: [1, 0, 0, 0, 1, 0, 0, 0, 1], scale: 1,
    placed: null, size: [0, 0, 0],
    cls: null, checkOn: false, comps: null,
    pins: [], pinMode: false, layFlat: false,
    view: 'model', result: null, stale: false, slicing: false
  };
  const BED_C = [130, 130];

  const COL = {
    model: [0.27, 0.55, 0.82],
    ok: [0.20, 0.66, 0.33], warn: [0.92, 0.72, 0.10], bad: [0.86, 0.26, 0.26], bed: [0.48, 0.57, 0.70]
  };
  const PATH_COL = [
    [0.43, 0.81, 0.59],  // 0 Haftrand
    [0.95, 0.55, 0.16],  // 1 Aussenwand
    [0.98, 0.80, 0.35],  // 2 Innenwand
    [0.78, 0.36, 0.62],  // 3 massiv
    [0.35, 0.62, 0.95],  // 4 Füllung
    [0.80, 0.83, 0.88],  // 5 Support
    [0.55, 0.60, 0.68]   // 6 Support-Dach
  ];
  const PATH_NAME = ['Haftrand', 'Aussenwand', 'Innenwand', 'Boden und Deckel (massiv)', 'Füllung innen', 'Support', 'Support-Dach'];

  /* ---------------- Mathe ---------------- */
  function mat3mul(a, b) {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    return o;
  }
  function rotAxis(ax, ay, az, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    return [t * ax * ax + c, t * ax * ay - s * az, t * ax * az + s * ay,
      t * ax * ay + s * az, t * ay * ay + c, t * ay * az - s * ax,
      t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c];
  }
  function m4mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }
  function perspective(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  }
  function lookAt(e, c, u) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  function invert4(m) {
    const inv = new Float32Array(16);
    inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
    inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
    inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
    inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
    inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
    inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
    inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
    inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
    inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
    inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
    inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
    inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
    inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
    inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
    inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
    inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
    let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
    if (!det) return inv;
    det = 1 / det;
    for (let i = 0; i < 16; i++) inv[i] *= det;
    return inv;
  }

  /* ---------------- Dateien lesen ---------------- */
  function parseSTL(buf) {
    const dv = new DataView(buf);
    let isBinary = false;
    if (buf.byteLength >= 84) {
      const n = dv.getUint32(80, true);
      if (84 + n * 50 === buf.byteLength) isBinary = true;
    }
    if (!isBinary) {
      const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(512, buf.byteLength)));
      if (!/^\s*solid/i.test(head) || !/facet|vertex/i.test(new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(4096, buf.byteLength))))) isBinary = buf.byteLength >= 84;
    }
    if (isBinary) {
      const n = dv.getUint32(80, true);
      const out = new Float32Array(n * 9);
      let o = 84;
      for (let t = 0; t < n; t++) {
        o += 12;
        for (let k = 0; k < 9; k++) { out[t * 9 + k] = dv.getFloat32(o, true); o += 4; }
        o += 2;
      }
      return out;
    }
    const txt = new TextDecoder().decode(new Uint8Array(buf));
    const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
    const v = [];
    let m;
    while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
    return new Float32Array(v.slice(0, v.length - (v.length % 9)));
  }
  function parseOBJ(buf) {
    const txt = new TextDecoder().decode(new Uint8Array(buf));
    const vs = [], out = [];
    for (const raw of txt.split(/\r?\n/)) {
      const line = raw.trim();
      if (line.startsWith('v ')) { const p = line.split(/\s+/); vs.push([+p[1], +p[2], +p[3]]); }
      else if (line.startsWith('f ')) {
        const idx = line.split(/\s+/).slice(1).map(s => { const i = parseInt(s.split('/')[0], 10); return i < 0 ? vs.length + i : i - 1; });
        for (let k = 1; k + 1 < idx.length; k++) {
          const a = vs[idx[0]], b = vs[idx[k]], c = vs[idx[k + 1]];
          if (a && b && c) out.push(...a, ...b, ...c);
        }
      }
    }
    return new Float32Array(out);
  }

  function makeItem(tris, name, slots) {
    // Aussenseite nach aussen? (Volumen positiv)
    let vol = 0;
    for (let i = 0; i < tris.length; i += 9) {
      vol += tris[i] * (tris[i + 4] * tris[i + 8] - tris[i + 5] * tris[i + 7]) - tris[i + 1] * (tris[i + 3] * tris[i + 8] - tris[i + 5] * tris[i + 6]) + tris[i + 2] * (tris[i + 3] * tris[i + 7] - tris[i + 4] * tris[i + 6]);
    }
    if (vol < 0) {
      for (let i = 0; i < tris.length; i += 9) for (let k = 0; k < 3; k++) { const a = tris[i + 3 + k]; tris[i + 3 + k] = tris[i + 6 + k]; tris[i + 6 + k] = a; }
    }
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { const v = tris[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
    const c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    const base = new Float32Array(tris.length);
    for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) base[i + k] = tris[i + k] - c[k];
    const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
    let scale = 1, msg = '';
    if (ext < 2) { scale = 25.4; msg = 'Das Objekt war winzig. Es war wohl in Zoll gespeichert und wurde umgerechnet.'; }
    if (ext * scale > 255) { scale = 200 / ext; msg = 'Das Objekt war zu gross für den Drucker und wurde verkleinert.'; }
    return { item: { name, base, rot: [1, 0, 0, 0, 1, 0, 0, 0, 1], scale, x: BED_C[0], y: BED_C[1], slots: slots || null }, msg };
  }
  const cur = () => state.items[state.cur];

  function loadMesh(tris, name, opts) {
    opts = opts || {};
    if (!tris || tris.length < 9) { toast('In dieser Datei wurde kein 3D-Objekt gefunden.'); return; }
    const { item, msg } = makeItem(tris, name, opts.slots);
    if (opts.add && state.items.length) {
      state.items.push(item); state.cur = state.items.length - 1;
      placeFree(item);
      state.pins = []; state.manual = []; buildManualBuffer();
      updatePlacement();
      toast('«' + name + '» liegt jetzt auch auf dem Druckbett. Du kannst es mit der Maus verschieben.');
      if (msg) toast(msg);
      return;
    }
    state.items = [item]; state.cur = 0;
    state.base = item.base; state.name = name;
    state.pins = []; state.checkOn = false; $('checkResult').hidden = true;
    $('emptyMsg').hidden = true;
    // Neues Objekt: alle Entscheidungen neu treffen
    state.printer = null; state.quality = null; state.infill = null; state.support = null; state.brim = null; state.pattern = null; state.supportBrim = null;
    state.manual = []; state.result = null; pathOff = null; state.checked = false;
    document.querySelectorAll('.pcard').forEach(x => x.setAttribute('aria-checked', 'false'));
    syncSeg(); setPinMode(false); setLayFlat(false); setSupMode(false);
    $('vLayers').disabled = true; if (state.view !== 'model') setView('model');
    updatePlacement(true);
    state.done = new Set([1]);
    buildBed(); buildManualBuffer();
    frameCamera('iso');
    openStep(2);
    if (msg) toast(msg);
  }

  /* Freien Platz auf dem Bett suchen */
  function itemBox(it) {
    const b = it.base, R = it.rot, s = it.scale;
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < b.length; i += 3) {
      const x = b[i], y = b[i + 1], z = b[i + 2];
      const v = [(R[0] * x + R[1] * y + R[2] * z) * s, (R[3] * x + R[4] * y + R[5] * z) * s, (R[6] * x + R[7] * y + R[8] * z) * s];
      for (let k = 0; k < 3; k++) { if (v[k] < mn[k]) mn[k] = v[k]; if (v[k] > mx[k]) mx[k] = v[k]; }
    }
    return { w: mx[0] - mn[0], d: mx[1] - mn[1], h: mx[2] - mn[2] };
  }
  function placeFree(it) {
    const me = itemBox(it), gap = 6;
    const others = state.items.filter(o => o !== it).map(o => { const b = itemBox(o); return { x0: o.x - b.w / 2, x1: o.x + b.w / 2, y0: o.y - b.d / 2, y1: o.y + b.d / 2 }; });
    const free = (x, y) => others.every(o => x + me.w / 2 + gap <= o.x0 || x - me.w / 2 - gap >= o.x1 || y + me.d / 2 + gap <= o.y0 || y - me.d / 2 - gap >= o.y1) && x - me.w / 2 > 3 && x + me.w / 2 < 257 && y - me.d / 2 > 3 && y + me.d / 2 < 257;
    for (let r = 0; r < 130; r += 4) {
      for (let k = 0; k < Math.max(1, Math.round(r / 2)); k++) {
        const a = 2 * Math.PI * k / Math.max(1, Math.round(r / 2));
        const x = BED_C[0] + r * Math.cos(a), y = BED_C[1] + r * Math.sin(a);
        if (free(x, y)) { it.x = Math.round(x); it.y = Math.round(y); return true; }
      }
    }
    return false;
  }
  function arrange() {
    const boxes = state.items.map(it => ({ it, b: itemBox(it) }));
    boxes.sort((a, b) => b.b.d - a.b.d);
    const gap = 6, maxW = 240;
    const rows = []; let row = { items: [], w: 0, d: 0 };
    for (const o of boxes) {
      if (row.items.length && row.w + gap + o.b.w > maxW) { rows.push(row); row = { items: [], w: 0, d: 0 }; }
      row.w += (row.items.length ? gap : 0) + o.b.w; row.d = Math.max(row.d, o.b.d); row.items.push(o);
    }
    rows.push(row);
    const totalD = rows.reduce((a, r) => a + r.d, 0) + gap * (rows.length - 1);
    let y = BED_C[1] + totalD / 2;
    for (const r of rows) {
      let x = BED_C[0] - r.w / 2;
      for (const o of r.items) { o.it.x = x + o.b.w / 2; o.it.y = y - r.d / 2; x += o.b.w + gap; }
      y -= r.d + gap;
    }
    updatePlacement();
  }

  /* ---------------- Platzierung ---------------- */
  function updatePlacement(resetView) {
    if (!state.items.length) return;
    let total = 0; for (const it of state.items) total += it.base.length;
    const p = new Float32Array(total), owner = new Uint16Array(total / 9), slot = new Uint8Array(total / 9);
    let off = 0;
    const gmn = [Infinity, Infinity, Infinity], gmx = [-Infinity, -Infinity, -Infinity];
    state.itemBoxes = [];
    state.items.forEach((it, idx) => {
      const b = it.base, R = it.rot, s = it.scale;
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < b.length; i += 3) {
        const x = b[i], y = b[i + 1], z = b[i + 2];
        const X = (R[0] * x + R[1] * y + R[2] * z) * s, Y = (R[3] * x + R[4] * y + R[5] * z) * s, Z = (R[6] * x + R[7] * y + R[8] * z) * s;
        p[off + i] = X; p[off + i + 1] = Y; p[off + i + 2] = Z;
        if (X < mn[0]) mn[0] = X; if (X > mx[0]) mx[0] = X;
        if (Y < mn[1]) mn[1] = Y; if (Y > mx[1]) mx[1] = Y;
        if (Z < mn[2]) mn[2] = Z; if (Z > mx[2]) mx[2] = Z;
      }
      const dx = it.x - (mn[0] + mx[0]) / 2, dy = it.y - (mn[1] + mx[1]) / 2, dz = -mn[2];
      for (let i = 0; i < b.length; i += 3) { p[off + i] += dx; p[off + i + 1] += dy; p[off + i + 2] += dz; }
      const box = { mn: [mn[0] + dx, mn[1] + dy, 0], mx: [mx[0] + dx, mx[1] + dy, mx[2] - mn[2]] };
      state.itemBoxes.push(box);
      for (let k = 0; k < 3; k++) { gmn[k] = Math.min(gmn[k], box.mn[k]); gmx[k] = Math.max(gmx[k], box.mx[k]); }
      const t0 = off / 9, nt = b.length / 9;
      owner.fill(idx, t0, t0 + nt);
      if (it.slots) slot.set(it.slots, t0); else slot.fill(1, t0, t0 + nt);
      off += b.length;
    });
    state.placed = p; state.placedOwner = owner; state.placedSlot = slot;
    state.bounds = { mn: gmn, mx: gmx };
    state.size = [gmx[0] - gmn[0], gmx[1] - gmn[1], gmx[2] - gmn[2]];
    state.base = cur().base; state.rot = cur().rot; state.scale = cur().scale;
    $('scale').value = Math.round(cur().scale * 100);
    state.cls = classifyFaces(p, 0);
    state.comps = overhangComponents(p, state.cls);
    state.pins = [];
    if (state.checkOn) showCheck(); else updateLegend();
    markStale();
    updateSizeUI();
    updateHints();
    updateItemsUI();
    buildMeshBuffer();
    requestDraw();
  }
  function usedSlots() { return state.placedSlot ? [...new Set(state.placedSlot)].sort() : [1]; }
  function isMulti() { return SchulSettings.get().multicolor && usedSlots().length > 1; }
  function updateItemsUI() {
    const list = $('itemList'), n = state.items.length;
    list.hidden = n < 2;
    list.innerHTML = state.items.map((it, i) => '<button class="chip' + (i === state.cur ? ' active' : '') + '" data-item="' + i + '">' + (i + 1) + ' · ' + it.name.replace(/</g, '&lt;').slice(0, 18) + '</button>').join('');
    list.querySelectorAll('[data-item]').forEach(b => b.onclick = () => { state.cur = +b.dataset.item; updatePlacement(); });
    $('delObj').disabled = n < 2; $('arrange').disabled = n < 2;
    // Überlappungen
    let overlap = false;
    const B = state.itemBoxes || [];
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      if (B[i].mn[0] < B[j].mx[0] - 0.5 && B[i].mx[0] > B[j].mn[0] + 0.5 && B[i].mn[1] < B[j].mx[1] - 0.5 && B[i].mx[1] > B[j].mn[1] + 0.5) overlap = true;
    }
    $('overlapNote').innerHTML = overlap ? '<div class="note warn">Zwei Objekte liegen übereinander. Verschiebe sie oder klicke «Anordnen».</div>' : '';
    const m = isMulti();
    $('multiNote').hidden = !m;
    if (m) $('multiNote').innerHTML = '<b>Mehrfarbiger Druck (' + usedSlots().length + ' Filamente).</b> Am Schluss braucht es die Freigabe deiner Lehrperson mit Passwort.';
    const mi = $('multiInfo');
    if (mi) mi.innerHTML = m ? '<div class="note warn"><b>Filamente im CFS:</b> ' + usedSlots().map(sl => { const S = SchulSettings.get().slots[sl - 1]; return '<span class="sw" style="background:' + S.color + '"></span> ' + sl + ' ' + S.name.replace(/</g, '&lt;'); }).join(' · ') + '<br>Der Drucker wechselt die Farbe automatisch. Das braucht mehr Zeit und Filament.</div>' : '';
  }
  function updateSizeUI() {
    const P = PROFILES[state.printer || 'k2'];
    $('scaleVal').textContent = Math.round((state.items.length ? cur().scale : 1) * 100) + ' %';
    if (!state.placed) { $('sizeTxt').textContent = '–'; $('fitPill').innerHTML = ''; return; }
    const ib = itemBox(cur());
    $('sizeTxt').textContent = ib.w.toFixed(1) + ' × ' + ib.d.toFixed(1) + ' × ' + ib.h.toFixed(1) + ' mm';
    const B = state.bounds;
    const fits = B.mn[0] >= 1 && B.mn[1] >= 1 && B.mx[0] <= P.bed[0] - 1 && B.mx[1] <= P.bed[1] - 1 && state.size[2] <= P.height;
    $('fitPill').innerHTML = fits ? '<span class="pill ok">passt aufs Bett</span>' : (state.size[0] > P.bed[0] - 2 || state.size[1] > P.bed[1] - 2 || state.size[2] > P.height ? '<span class="pill bad">zu gross</span>' : '<span class="pill bad">ragt über den Rand</span>');
    $('sliceBtn').disabled = !fits || state.slicing || !unlocked(6);
    $('next3').disabled = !fits;
    $('bedLabel').textContent = (state.printer ? P.name + ' · ' : '') + 'Druckbett ' + P.bed[0] + ' × ' + P.bed[1] + ' mm';
  }

  /* Zusammenhängende rote Stellen finden (gemeinsame Ecken) */
  function overhangComponents(p, cls) {
    const n = cls.length, parent = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const key = (i) => Math.round(p[i] * 100) + ',' + Math.round(p[i + 1] * 100) + ',' + Math.round(p[i + 2] * 100);
    const vmap = new Map();
    for (let t = 0; t < n; t++) {
      if (cls[t] !== 2) continue;
      for (let k = 0; k < 3; k++) {
        const kk = key(t * 9 + k * 3);
        const o = vmap.get(kk);
        if (o === undefined) vmap.set(kk, t); else { const a = find(t), b = find(o); if (a !== b) parent[a] = b; }
      }
    }
    const area = new Map(), compOf = new Int32Array(n).fill(-1);
    for (let t = 0; t < n; t++) {
      if (cls[t] !== 2) continue;
      const r = find(t);
      const b = t * 9;
      const ux = p[b + 3] - p[b], uy = p[b + 4] - p[b + 1], uz = p[b + 5] - p[b + 2], vx = p[b + 6] - p[b], vy = p[b + 7] - p[b + 1], vz = p[b + 8] - p[b + 2];
      const a = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      area.set(r, (area.get(r) || 0) + a);
      compOf[t] = r;
    }
    const big = new Map();
    let id = 0;
    for (const [r, a] of area) if (a >= 2) big.set(r, id++);
    for (let t = 0; t < n; t++) compOf[t] = compOf[t] >= 0 && big.has(compOf[t]) ? big.get(compOf[t]) : -1;
    let bedArea = 0;
    for (let t = 0; t < n; t++) if (cls[t] === 3) {
      const b = t * 9;
      const ux = p[b + 3] - p[b], uy = p[b + 4] - p[b + 1], vx = p[b + 6] - p[b], vy = p[b + 7] - p[b + 1];
      bedArea += Math.abs(ux * vy - uy * vx) / 2;
    }
    let yellow = 0; for (let t = 0; t < n; t++) if (cls[t] === 1) yellow++;
    return { count: id, compOf, bedArea, yellowFaces: yellow };
  }

  /* ---------------- WebGL ---------------- */
  const canvas = $('gl'), ov = $('ov'), octx = ov.getContext('2d');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) { $('emptyMsg').textContent = 'Dieser Browser kann keine 3D-Grafik (WebGL) anzeigen.'; }
  function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function program(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return p; }
  const progMesh = program(
    'attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;uniform mat4 uM;varying vec3 vN;varying vec3 vC;void main(){gl_Position=uM*vec4(aP,1.0);vN=aN;vC=aC;}',
    'precision mediump float;varying vec3 vN;varying vec3 vC;uniform float uA;void main(){vec3 n=normalize(vN);float d=max(dot(n,normalize(vec3(0.35,-0.55,0.85))),0.0);float d2=max(dot(n,normalize(vec3(-0.6,0.6,-0.2))),0.0);float l=0.34+0.58*d+0.22*d2;gl_FragColor=vec4(vC*l,uA);}');
  const progLine = program(
    'attribute vec3 aP;attribute vec3 aC;uniform mat4 uM;uniform float uD;varying vec3 vC;void main(){gl_Position=uM*vec4(aP,1.0);vC=aC*uD;}',
    'precision mediump float;varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.0);}');
  const locM = { aP: gl.getAttribLocation(progMesh, 'aP'), aN: gl.getAttribLocation(progMesh, 'aN'), aC: gl.getAttribLocation(progMesh, 'aC'), uM: gl.getUniformLocation(progMesh, 'uM'), uA: gl.getUniformLocation(progMesh, 'uA') };
  const locL = { aP: gl.getAttribLocation(progLine, 'aP'), aC: gl.getAttribLocation(progLine, 'aC'), uM: gl.getUniformLocation(progLine, 'uM'), uD: gl.getUniformLocation(progLine, 'uD') };

  const bufMesh = gl.createBuffer(); let meshCount = 0;
  const bufBed = gl.createBuffer(); let bedCount = 0;
  const bufGrid = gl.createBuffer(); let gridCount = 0;
  const bufPath = gl.createBuffer(); let pathOff = null;

  function buildBed() {
    const P = PROFILES[state.printer || 'k2'], W = P.bed[0], H = P.bed[1];
    const c = [0.30, 0.27, 0.20];
    const z = -0.05;
    const v = [0, 0, z, W, 0, z, W, H, z, 0, 0, z, W, H, z, 0, H, z];
    const data = [];
    for (let i = 0; i < 6; i++) data.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2], 0, 0, 1, c[0], c[1], c[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufBed); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); bedCount = 6;
    const g = [];
    const push = (x1, y1, x2, y2, col) => g.push(x1, y1, 0, ...col, x2, y2, 0, ...col);
    for (let x = 0; x <= W; x += 10) push(x, 0, x, H, x % 50 === 0 ? [0.62, 0.53, 0.34] : [0.43, 0.38, 0.27]);
    for (let y = 0; y <= H; y += 10) push(0, y, W, y, y % 50 === 0 ? [0.62, 0.53, 0.34] : [0.43, 0.38, 0.27]);
    // Achsen: X rot, Y grün
    push(0, 0, 40, 0, [0.95, 0.3, 0.3]); push(0, 0, 0, 40, [0.3, 0.85, 0.4]);
    // Bauraum-Kanten
    const Z = P.height, e = [[0, 0], [W, 0], [W, H], [0, H]], bc = [0.33, 0.40, 0.50];
    for (let i = 0; i < 4; i++) {
      const [x, y] = e[i], [x2, y2] = e[(i + 1) % 4];
      g.push(x, y, Z, ...bc, x2, y2, Z, ...bc);
      g.push(x, y, 0, ...bc, x, y, Z, ...bc);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufGrid); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW); gridCount = g.length / 6;
  }

  function faceColor(t) {
    if (!state.checkOn) {
      let c = COL.model;
      if (isMulti()) c = hexToRgb(SchulSettings.get().slots[state.placedSlot[t] - 1].color);
      if (state.items.length > 1 && state.step === 3 && state.placedOwner[t] === state.cur) c = [Math.min(1, c[0] * 0.7 + 0.3), Math.min(1, c[1] * 0.7 + 0.3), Math.min(1, c[2] * 0.7 + 0.3)];
      return c;
    }
    const c = state.cls[t];
    return c === 0 ? COL.ok : c === 1 ? COL.warn : c === 2 ? COL.bad : COL.bed;
  }
  function buildMeshBuffer() {
    const p = state.placed;
    if (!p) { meshCount = 0; return; }
    const n = p.length / 9, d = new Float32Array(n * 27);
    for (let t = 0; t < n; t++) {
      const b = t * 9;
      const ux = p[b + 3] - p[b], uy = p[b + 4] - p[b + 1], uz = p[b + 5] - p[b + 2], vx = p[b + 6] - p[b], vy = p[b + 7] - p[b + 1], vz = p[b + 8] - p[b + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const c = faceColor(t);
      for (let k = 0; k < 3; k++) {
        const o = t * 27 + k * 9;
        d[o] = p[b + k * 3]; d[o + 1] = p[b + k * 3 + 1]; d[o + 2] = p[b + k * 3 + 2];
        d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz;
        d[o + 6] = c[0]; d[o + 7] = c[1]; d[o + 8] = c[2];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMesh); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    meshCount = n * 3;
  }

  function buildPathBuffer() {
    const pv = state.result.preview;
    const nSeg = pv.type.length;
    const d = new Float32Array(nSeg * 12);
    const multiPrev = state.result.stats.tools > 1, toolCol = SchulSettings.get().slots.map(x => hexToRgb(x.color));
    for (let L = 0; L < pv.z.length; L++) {
      const z = pv.z[L];
      for (let s = pv.off[L]; s < pv.off[L + 1]; s++) {
        const c = (multiPrev && pv.type[s] !== 5 && pv.type[s] !== 6 && pv.type[s] !== 0) ? toolCol[pv.tool[s]] : PATH_COL[pv.type[s]], o = s * 12;
        d[o] = pv.seg[s * 4]; d[o + 1] = pv.seg[s * 4 + 1]; d[o + 2] = z; d[o + 3] = c[0]; d[o + 4] = c[1]; d[o + 5] = c[2];
        d[o + 6] = pv.seg[s * 4 + 2]; d[o + 7] = pv.seg[s * 4 + 3]; d[o + 8] = z; d[o + 9] = c[0]; d[o + 10] = c[1]; d[o + 11] = c[2];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPath); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    pathOff = pv.off;
  }

  /* Kamera */
  const cam = { target: [130, 130, 10], dist: 320, yaw: -Math.PI / 2 + 0.55, pitch: 0.55 };
  let VP = null, IVP = null;
  function eye() {
    return [cam.target[0] + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw), cam.target[1] + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw), cam.target[2] + cam.dist * Math.sin(cam.pitch)];
  }
  function frameCamera(kind) {
    const z = state.placed ? state.size[2] : 20;
    const r = state.placed ? Math.max(30, Math.hypot(...state.size) * 0.5) : 140;
    cam.target = state.bounds ? [(state.bounds.mn[0] + state.bounds.mx[0]) / 2, (state.bounds.mn[1] + state.bounds.mx[1]) / 2, z / 2] : [BED_C[0], BED_C[1], z / 2];
    cam.dist = Math.min(650, r * 3.2 + 30);
    if (kind === 'front') { cam.yaw = -Math.PI / 2; cam.pitch = 0.12; }
    else if (kind === 'top') { cam.yaw = -Math.PI / 2; cam.pitch = 1.53; }
    else if (kind === 'bottom') { cam.yaw = -Math.PI / 2 + 0.55; cam.pitch = -0.6; }
    else { cam.yaw = -Math.PI / 2 + 0.55; cam.pitch = 0.55; }
    requestDraw();
  }

  let drawQueued = false;
  function requestDraw() { if (!drawQueued) { drawQueued = true; requestAnimationFrame(() => { drawQueued = false; draw(); }); } }

  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; ov.width = w; ov.height = h; }
    requestDraw();
  }

  function bindMesh(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(locM.aP); gl.vertexAttribPointer(locM.aP, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(locM.aN); gl.vertexAttribPointer(locM.aN, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(locM.aC); gl.vertexAttribPointer(locM.aC, 3, gl.FLOAT, false, 36, 24);
  }
  function bindLine(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(locL.aP); gl.vertexAttribPointer(locL.aP, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(locL.aC); gl.vertexAttribPointer(locL.aC, 3, gl.FLOAT, false, 24, 12);
  }
  function disableAll() { for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); }

  function draw(opts) {
    opts = opts || {};
    const W = canvas.width, H = canvas.height;
    gl.viewport(0, 0, W, H);
    if (opts.thumb) gl.clearColor(0, 0, 0, 0);
    else { const bg = getComputedStyle(document.body).getPropertyValue('--stage').trim(); const c = hexToRgb(bg); gl.clearColor(c[0], c[1], c[2], 1); }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const e = eye();
    const proj = perspective(0.75, W / H, Math.max(1, cam.dist * 0.02), cam.dist * 6 + 1000);
    const view = lookAt(e, cam.target, [0, 0, 1]);
    VP = m4mul(proj, view); IVP = invert4(VP);

    if (!opts.thumb) {
      if (e[2] > 0) { disableAll(); gl.useProgram(progMesh); bindMesh(bufBed); gl.uniformMatrix4fv(locM.uM, false, VP); gl.uniform1f(locM.uA, 1); gl.drawArrays(gl.TRIANGLES, 0, bedCount); }
      disableAll(); gl.useProgram(progLine); bindLine(bufGrid); gl.uniformMatrix4fv(locL.uM, false, VP); gl.uniform1f(locL.uD, 1); gl.drawArrays(gl.LINES, 0, gridCount);
    }
    if (state.view === 'layers' && pathOff && !opts.thumb) {
      const cur = +$('layer').value - 1;
      disableAll(); gl.useProgram(progLine); bindLine(bufPath); gl.uniformMatrix4fv(locL.uM, false, VP);
      if (!$('onlyLayer').checked && cur > 0) { gl.uniform1f(locL.uD, 0.55); gl.drawArrays(gl.LINES, 0, pathOff[cur] * 2); }
      gl.uniform1f(locL.uD, 1.0); gl.drawArrays(gl.LINES, pathOff[cur] * 2, (pathOff[cur + 1] - pathOff[cur]) * 2);
    } else if (meshCount) {
      disableAll(); gl.useProgram(progMesh); bindMesh(bufMesh); gl.uniformMatrix4fv(locM.uM, false, VP); gl.uniform1f(locM.uA, 1); gl.drawArrays(gl.TRIANGLES, 0, meshCount);
      if (manualCount && !opts.thumb) { disableAll(); gl.useProgram(progLine); bindLine(bufManual); gl.uniformMatrix4fv(locL.uM, false, VP); gl.uniform1f(locL.uD, 1); gl.drawArrays(gl.LINES, 0, manualCount); }
    }
    drawOverlay();
  }
  function hexToRgb(h) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(h || '');
    return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.1, 0.13, 0.17];
  }
  function project(x, y, z) {
    const m = VP;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0) return null;
    return [(cx / cw * 0.5 + 0.5) * canvas.width, (1 - (cy / cw * 0.5 + 0.5)) * canvas.height];
  }
  function drawOverlay() {
    octx.clearRect(0, 0, ov.width, ov.height);
    rotHandles = [];
    if (state.view !== 'model') return;
    const dpr = canvas.width / canvas.getBoundingClientRect().width || 1;
    if (arrangeMode() && state.itemBoxes && state.itemBoxes[state.cur]) {
      const b = state.itemBoxes[state.cur];
      const pts = [];
      for (const x of [b.mn[0], b.mx[0]]) for (const y of [b.mn[1], b.mx[1]]) for (const z of [0, b.mx[2]]) { const q = project(x, y, z); if (q) pts.push(q); }
      if (pts.length) {
        const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
        const minx = Math.min(...xs), maxx = Math.max(...xs), maxy = Math.max(...ys), midy = (Math.min(...ys) + maxy) / 2, midx = (minx + maxx) / 2;
        rotHandles = [{ axis: 2, x: midx, y: maxy + 28 * dpr }, { axis: 0, x: maxx + 28 * dpr, y: midy }, { axis: 1, x: minx - 28 * dpr, y: midy }];
        octx.strokeStyle = 'rgba(255,255,255,.55)'; octx.setLineDash([5 * dpr, 4 * dpr]); octx.lineWidth = 1.2 * dpr;
        octx.strokeRect(minx, Math.min(...ys), maxx - minx, maxy - Math.min(...ys)); octx.setLineDash([]);
        for (const h of rotHandles) {
          const col = ['#ff6b6b', '#4cd37a', '#5aa6ff'][h.axis], hot = hoverRot && hoverRot.axis === h.axis;
          octx.strokeStyle = col; octx.lineWidth = (hot ? 5 : 3.5) * dpr;
          octx.beginPath(); octx.arc(h.x, h.y, 11 * dpr, Math.PI * 0.15, Math.PI * 1.6); octx.stroke();
          const a = Math.PI * 1.6, ex = h.x + 11 * dpr * Math.cos(a), ey = h.y + 11 * dpr * Math.sin(a);
          octx.fillStyle = col; octx.beginPath(); octx.moveTo(ex + 6 * dpr, ey - 1 * dpr); octx.lineTo(ex - 3 * dpr, ey - 6 * dpr); octx.lineTo(ex - 2 * dpr, ey + 5 * dpr); octx.closePath(); octx.fill();
        }
      }
      if (state.dragLabel && state.dragXY) {
        const r = canvas.getBoundingClientRect(), x = (state.dragXY[0] - r.left) * dpr + 16 * dpr, y = (state.dragXY[1] - r.top) * dpr - 30 * dpr;
        octx.font = '600 ' + Math.round(13 * dpr) + 'px system-ui, sans-serif';
        const w = octx.measureText(state.dragLabel).width + 14 * dpr;
        octx.fillStyle = 'rgba(0,0,0,.8)'; octx.fillRect(x, y, w, 24 * dpr);
        octx.fillStyle = '#fff'; octx.textBaseline = 'middle'; octx.textAlign = 'left'; octx.fillText(state.dragLabel, x + 7 * dpr, y + 12 * dpr);
      }
    }
    state.pins.forEach((pin, i) => {
      const s = project(pin.p[0], pin.p[1], pin.p[2]);
      if (!s) return;
      let col = '#2f6fd6';
      if (state.checkOn) { const c = state.cls[pin.face]; col = c === 2 ? '#d14343' : c === 1 ? '#d9a514' : c === 3 ? '#6f86a6' : '#2c9a4b'; }
      const x = s[0], y = s[1], r = 11 * dpr;
      octx.lineWidth = 2 * dpr; octx.strokeStyle = '#ffffff';
      octx.beginPath(); octx.moveTo(x, y); octx.lineTo(x, y - 26 * dpr); octx.stroke();
      octx.fillStyle = col; octx.beginPath(); octx.arc(x, y - 26 * dpr - r * 0.6, r, 0, Math.PI * 2); octx.fill(); octx.stroke();
      octx.fillStyle = '#ffffff'; octx.font = 'bold ' + Math.round(12 * dpr) + 'px system-ui, sans-serif'; octx.textAlign = 'center'; octx.textBaseline = 'middle';
      octx.fillText(String(i + 1), x, y - 26 * dpr - r * 0.6);
      octx.beginPath(); octx.arc(x, y, 3 * dpr, 0, Math.PI * 2); octx.fillStyle = '#ffffff'; octx.fill();
    });
  }

  /* Strahl-Treffer auf dem Modell */
  function pick(clientX, clientY) {
    if (!state.placed || !IVP) return null;
    const r = canvas.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((clientY - r.top) / r.height) * 2;
    const un = (x, y, z) => { const m = IVP; const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w]; };
    const o = un(nx, ny, -1), f = un(nx, ny, 1);
    const d = [f[0] - o[0], f[1] - o[1], f[2] - o[2]];
    const p = state.placed;
    let best = Infinity, bt = -1;
    for (let t = 0; t < p.length / 9; t++) {
      const b = t * 9;
      const e1x = p[b + 3] - p[b], e1y = p[b + 4] - p[b + 1], e1z = p[b + 5] - p[b + 2];
      const e2x = p[b + 6] - p[b], e2y = p[b + 7] - p[b + 1], e2z = p[b + 8] - p[b + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det;
      const tx = o[0] - p[b], ty = o[1] - p[b + 1], tz = o[2] - p[b + 2];
      const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < 0 || u + v > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (tt > 0 && tt < best) { best = tt; bt = t; }
    }
    if (bt < 0) return null;
    return { face: bt, p: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best] };
  }

  /* Maus / Touch */
  const ptrs = new Map();
  let dragMoved = 0, pinchDist = 0;
  let itemDrag = null, rotHandles = [], hoverRot = null;
  function arrangeMode() { return state.step === 3 && state.view === 'model' && !state.layFlat && state.items.length; }
  function rayAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((clientY - r.top) / r.height) * 2;
    const un = (z) => { const m = IVP; const w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; };
    const o = un(-1), f = un(1); return { o, d: [f[0] - o[0], f[1] - o[1], f[2] - o[2]] };
  }
  function onPlane(clientX, clientY, z) { const R = rayAt(clientX, clientY); if (Math.abs(R.d[2]) < 1e-9) return null; const t = (z - R.o[2]) / R.d[2]; return t > 0 ? [R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t] : null; }
  function rotHandleAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width, x = (clientX - r.left) * dpr, y = (clientY - r.top) * dpr;
    for (const h of rotHandles) if (Math.hypot(h.x - x, h.y - y) < 16 * dpr) return h;
    return null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, btn: e.button, shift: e.shiftKey }); dragMoved = 0;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); itemDrag = null; return; }
    if (e.button !== 0 || !arrangeMode()) return;
    const rh = rotHandleAt(e.clientX, e.clientY);
    if (rh) { const it = cur(); const bx = state.itemBoxes[state.cur]; itemDrag = { mode: 'rot', axis: rh.axis, it, r0: it.rot.slice(), ctr: project(it.x, it.y, (bx.mx[2]) / 2), a0: null }; return; }
    const h = pick(e.clientX, e.clientY);
    if (h) {
      const idx = state.placedOwner[h.face];
      if (idx !== state.cur) { state.cur = idx; updateItemsUI(); buildMeshBuffer(); requestDraw(); state.base = cur().base; $('scale').value = Math.round(cur().scale * 100); updateSizeUI(); }
      const p0 = onPlane(e.clientX, e.clientY, 0) || [cur().x, cur().y];
      itemDrag = { mode: 'move', it: cur(), x0: cur().x, y0: cur().y, p0 };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptrs.size && arrangeMode()) {
      const h = rotHandleAt(e.clientX, e.clientY);
      if (h !== hoverRot) { hoverRot = h; requestDraw(); }
      canvas.style.cursor = h ? 'grab' : '';
      Tips.hoverAt(h ? ['hRotX', 'hRotY', 'hRotZ'][h.axis] : null, e.clientX, e.clientY);
    }
    const pp = ptrs.get(e.pointerId); if (!pp) return;
    if (itemDrag && ptrs.size === 1) {
      dragMoved += Math.abs(e.clientX - pp.x) + Math.abs(e.clientY - pp.y); pp.x = e.clientX; pp.y = e.clientY;
      const it = itemDrag.it;
      if (itemDrag.mode === 'move') {
        const q = onPlane(e.clientX, e.clientY, 0); if (!q) return;
        it.x = Math.round(itemDrag.x0 + q[0] - itemDrag.p0[0]); it.y = Math.round(itemDrag.y0 + q[1] - itemDrag.p0[1]);
        state.dragLabel = 'X ' + (it.x - 130) + ' mm · Y ' + (it.y - 130) + ' mm';
      } else if (itemDrag.ctr) {
        const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width, sx = (e.clientX - r.left) * dpr, sy = (e.clientY - r.top) * dpr;
        const a = Math.atan2(-(sy - itemDrag.ctr[1]), sx - itemDrag.ctr[0]);
        if (itemDrag.a0 === null) itemDrag.a0 = a;
        let deg = (a - itemDrag.a0) * 180 / Math.PI; while (deg > 180) deg -= 360; while (deg < -180) deg += 360;
        const axis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][itemDrag.axis], E = eye();
        const toEye = [E[0] - it.x, E[1] - it.y, E[2]]; if (axis[0] * toEye[0] + axis[1] * toEye[1] + axis[2] * toEye[2] < 0) deg = -deg;
        deg = e.shiftKey ? Math.round(deg) : Math.round(deg / 15) * 15;
        it.rot = mat3mul(rotAxis(axis[0], axis[1], axis[2], deg * Math.PI / 180), itemDrag.r0);
        state.dragLabel = ['Kippen X', 'Kippen Y', 'Drehen'][itemDrag.axis] + ': ' + deg + '°';
      }
      state.dragXY = [e.clientX, e.clientY];
      clearTimeout(state.dragT); state.dragT = setTimeout(() => updatePlacement(), 0);
      return;
    }
    const dx = e.clientX - pp.x, dy = e.clientY - pp.y;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 2) {
      pp.x = e.clientX; pp.y = e.clientY;
      const [a, b] = [...ptrs.values()]; const dd = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0) { cam.dist = Math.max(20, Math.min(900, cam.dist * pinchDist / dd)); }
      pinchDist = dd; requestDraw(); return;
    }
    pp.x = e.clientX; pp.y = e.clientY;
    if (pp.btn === 2 || pp.btn === 1 || pp.shift) {
      const s = cam.dist * 0.0016;
      const rx = -Math.sin(cam.yaw), ry = Math.cos(cam.yaw);
      cam.target[0] -= (dx * rx) * s; cam.target[1] -= (dx * ry) * s;
      cam.target[2] += dy * s;
    } else {
      cam.yaw -= dx * 0.008;
      cam.pitch = Math.max(-1.4, Math.min(1.55, cam.pitch + dy * 0.008));
    }
    requestDraw();
  });
  canvas.addEventListener('pointerup', (e) => {
    const pp = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
    if (itemDrag) { itemDrag = null; state.dragLabel = null; updatePlacement(); if (dragMoved >= 5) return; }
    if (pp && dragMoved < 5 && pp.btn === 0 && state.view === 'model') onClick(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', (e) => ptrs.delete(e.pointerId));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(20, Math.min(900, cam.dist * Math.exp(e.deltaY * 0.0012))); requestDraw(); }, { passive: false });

  function onClick(x, y) {
    if (state.supMode) { supportClick(x, y); return; }
    if (state.layFlat) {
      const h = pick(x, y);
      if (!h) return;
      state.cur = state.placedOwner[h.face];
      const p = state.placed, b = h.face * 9;
      const ux = p[b + 3] - p[b], uy = p[b + 4] - p[b + 1], uz = p[b + 5] - p[b + 2], vx = p[b + 6] - p[b], vy = p[b + 7] - p[b + 1], vz = p[b + 8] - p[b + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      // Drehung: Normale → (0,0,-1)
      const dot = -nz;
      let R;
      if (dot > 0.9999) R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      else if (dot < -0.9999) R = rotAxis(1, 0, 0, Math.PI);
      else { let ax = -ny, ay = nx, az = 0; const al = Math.hypot(ax, ay); ax /= al; ay /= al; R = rotAxis(ax, ay, az, Math.acos(dot)); }
      // R ist so gewählt, dass n auf -z dreht: Achse = n × (0,0,-1)
      cur().rot = mat3mul(R, cur().rot);
      setLayFlat(false);
      updatePlacement();
      toast('Die Fläche liegt jetzt auf dem Druckbett.');
      return;
    }
    if (state.pinMode) {
      const h = pick(x, y);
      if (!h) { toast('Tippe direkt auf das Objekt.'); return; }
      state.pins.push(h);
      if (state.checkOn) showCheck();
      requestDraw();
    }
  }

  /* ---------------- Überhang-Check ---------------- */
  function showCheck() {
    state.checkOn = true;
    buildMeshBuffer();
    const C = state.comps;
    const box = $('checkResult');
    let html = '';
    if (C.count === 0 && C.yellowFaces === 0) html += '<div class="note good"><b>Keine roten Stellen.</b> Dein Objekt kann ohne Support gedruckt werden.</div>';
    else if (C.count === 0) html += '<div class="note warn"><b>Keine roten, aber gelbe Stellen.</b> Das geht meistens ohne Support, kann aber unten etwas unschön werden.</div>';
    else html += '<div class="note bad"><b>' + C.count + (C.count === 1 ? ' rote Stelle' : ' rote Stellen') + ' gefunden.</b> Dort hängt das Objekt in der Luft und braucht Support.</div>';
    if (state.pins.length) {
      const found = new Set();
      const items = state.pins.map((pin, i) => {
        const c = state.cls[pin.face];
        const comp = C.compOf[pin.face];
        if (comp >= 0) found.add(comp);
        const txt = c === 2 ? '<b style="color:var(--bad)">Richtig!</b> Hier braucht es Support.' : c === 1 ? '<b style="color:var(--warn)">Fast.</b> Diese Stelle ist kritisch, klappt aber oft noch.' : c === 3 ? 'Diese Fläche liegt auf dem Druckbett.' : '<b style="color:var(--ok)">Hält von selbst.</b> Diese Wand ist steil genug.';
        return '<li>Fähnchen ' + (i + 1) + ': ' + txt + '</li>';
      });
      html += '<div class="note" style="margin-top:8px">';
      if (C.count) html += '<b>Du hast ' + found.size + ' von ' + C.count + (C.count === 1 ? ' roten Stelle' : ' roten Stellen') + ' gefunden.</b>';
      else html += '<b>Deine Fähnchen:</b>';
      html += '<ul>' + items.join('') + '</ul></div>';
    } else if (C.count) {
      html += '<p class="muted" style="margin-top:6px">Tipp: Setze das nächste Mal zuerst Fähnchen und prüfe dann.</p>';
    }
    if (C.count) html += '<p class="muted" style="margin-top:6px">Probiere aus: Drehe oder kippe das Objekt (Schritt 3). Je weniger Rot, desto weniger Support braucht es.</p>';
    box.innerHTML = html; box.hidden = false;
    state.checked = true; $('next4').disabled = false; renderSteps();
    updateLegend();
    updateHints();
    requestDraw();
  }

  function updateLegend() {
    const lg = $('legend');
    if (state.view === 'layers' && state.result) {
      const used = new Set(state.result.preview.type);
      if (state.result.stats.tools > 1) {
        const SL = SchulSettings.get().slots;
        lg.innerHTML = '<b>Filamente</b>' + state.result.stats.toolGrams.map((g, k) => g > 0.005 ? '<div class="row"><span class="sw" style="background:' + SL[k].color + '"></span><span>Fach ' + (k + 1) + ' · ' + SL[k].name.replace(/</g, '&lt;') + '</span></div>' : '').join('') +
          [0, 5, 6].map(i => used.has(i) ? '<div class="row"><span class="sw" style="background:rgb(' + PATH_COL[i].map(v => Math.round(v * 255)).join(',') + ')"></span><span>' + PATH_NAME[i] + '</span></div>' : '').join('');
        lg.style.bottom = '64px'; lg.hidden = false; return;
      }
      lg.innerHTML = '<b>Bahnen</b>' + PATH_COL.map((c, i) => used.has(i) ? '<div class="row"><span class="sw" style="background:rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')"></span><span>' + PATH_NAME[i] + '</span></div>' : '').join('');
      lg.style.bottom = '64px'; lg.hidden = false; return;
    }
    lg.style.bottom = '12px';
    if (!state.checkOn || !state.placed) { lg.hidden = true; return; }
    const rgb = (c) => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')';
    lg.innerHTML = '<b>Überhang-Check</b>' +
      '<div class="row"><span class="sw" style="background:' + rgb(COL.ok) + '"></span><span><b>Grün:</b> steil genug, druckt ohne Support (bis 45°)</span></div>' +
      '<div class="row"><span class="sw" style="background:' + rgb(COL.warn) + '"></span><span><b>Gelb:</b> kritisch, klappt meistens noch (45° bis 60°)</span></div>' +
      '<div class="row"><span class="sw" style="background:' + rgb(COL.bad) + '"></span><span><b>Rot:</b> hängt in der Luft, braucht Support (über 60°)</span></div>' +
      '<div class="row"><span class="sw" style="background:' + rgb(COL.bed) + '"></span><span><b>Blau-grau:</b> liegt auf dem Druckbett</span></div>' +
      '<div class="muted" style="color:inherit;opacity:.75">Winkel gemessen von der senkrechten Wand.</div>';
    lg.hidden = false;
  }

  function updateHints() {
    const sh = $('supportHint'), bh = $('brimHint');
    sh.innerHTML = ''; bh.innerHTML = '';
    if (!state.placed) return;
    const C = state.comps;
    if (state.support === 0 && C.count > 0) sh.innerHTML = '<div class="note bad">Achtung: Dein Objekt hat ' + C.count + (C.count === 1 ? ' rote Stelle' : ' rote Stellen') + '. Ohne Support misslingt der Druck dort wahrscheinlich.</div>';
    else if (state.support > 0 && C.count === 0 && (state.support === 1 || C.yellowFaces === 0)) sh.innerHTML = '<div class="note">Dein Objekt braucht keinen Support. Es wird auch keiner gedruckt.</div>';
    const foot = C.bedArea, tall = state.size[2];
    if (!state.brim && (foot < 150 || tall > 2.5 * Math.sqrt(Math.max(foot, 1)))) bh.innerHTML = '<div class="note warn">Tipp: Dein Objekt steht auf einer kleinen Fläche. Mit Haftrand fällt es nicht um.</div>';
  }

  /* ---------------- Slicen ---------------- */
  let worker = null;
  function getWorker() {
    if (worker) return worker;
    try {
      const src = $('engine-src').textContent;
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    } catch (e) { worker = null; }
    return worker;
  }
  function settings() {
    const S = { printer: state.printer, quality: state.quality, infill: state.infill, support: state.support, brim: !!state.brim, pattern: state.pattern, supportBrim: !!state.supportBrim, manual: state.manual.map(m => ({ x: m.x, y: m.y, z: m.z, r: m.r })) };
    if (isMulti()) {
      S.parts = usedSlots().map(sl => {
        let n = 0; for (let t = 0; t < state.placedSlot.length; t++) if (state.placedSlot[t] === sl) n++;
        const tr = new Float32Array(n * 9); let k = 0;
        for (let t = 0; t < state.placedSlot.length; t++) if (state.placedSlot[t] === sl) { tr.set(state.placed.subarray(t * 9, t * 9 + 9), k); k += 9; }
        return { slot: sl, tris: tr };
      });
    }
    return S;
  }

  function startSlice() {
    if (!state.placed || state.slicing) return;
    state.slicing = true;
    $('sliceBtn').disabled = true; $('sliceBtn').textContent = 'Wird geslict …';
    $('progWrap').hidden = false; $('reslice').disabled = true;
    setProg(0, 'Start');
    const tris = new Float32Array(state.placed);
    const S = settings();
    const done = (res) => {
      state.slicing = false; state.stale = false;
      $('sliceBtn').textContent = 'Neu slicen'; updateSizeUI();
      $('progWrap').hidden = true;
      state.result = res; state.resultSettings = S;
      $('reslice').disabled = false;
      showResult();
      state.done.add(6);
      if (state.step === 7) renderSteps(); else openStep(7);
    };
    const fail = (msg) => {
      state.slicing = false; $('sliceBtn').textContent = 'Slicen'; updateSizeUI(); $('reslice').disabled = false;
      $('progWrap').hidden = true;
      toast('Slicen hat nicht geklappt: ' + msg);
    };
    const w = getWorker();
    if (w) {
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === 'progress') setProg(m.p, m.msg);
        else if (m.type === 'done') done(m);
        else if (m.type === 'error') fail(m.msg);
      };
      w.onerror = (e) => { worker = null; fail(e.message || 'Fehler im Hintergrund'); };
      w.postMessage({ cmd: 'slice', tris, settings: S }, [tris.buffer]);
    } else {
      setTimeout(() => {
        try { done(sliceModel(tris, S, setProg)); } catch (e) { fail(e.message); }
      }, 30);
    }
  }
  function setProg(p, msg) { $('progBar').style.width = Math.round(p * 100) + '%'; $('progTxt').textContent = msg || ''; }

  function showResult() {
    const r = state.result, st = r.stats;
    $('sTime').textContent = fmtDur(st.seconds);
    $('sGram').textContent = st.grams.toFixed(1) + ' g';
    $('sLayers').textContent = st.layers;
    const S2 = SchulSettings.get();
    $('toolStats').innerHTML = st.tools > 1 ? '<div class="note warn"><b>Mehrfarbig:</b> ' + st.toolGrams.map((g, k) => g > 0.005 ? '<span class="sw" style="background:' + S2.slots[k].color + '"></span> Fach ' + (k + 1) + ': ' + g.toFixed(1) + ' g' : '').filter(Boolean).join(' · ') + '<br>' + st.toolchanges + ' Farbwechsel. Zum Speichern braucht es das Passwort der Lehrperson.</div>' : '';
    const P = PROFILES[state.resultSettings.printer];
    const steps = state.resultSettings.printer === 'i7' ? [
      'G-Code speichern. Läuft AL3Dprint vom Stick, liegt die Datei schon im Ordner <b>G-Code</b>. Sonst aus dem Download-Ordner auf den Stick kopieren.',
      'Stick in den USB-Anschluss <b>links</b> am SPARKX i7 stecken. Immer nur ein Stick.',
      'Am Bildschirm: <b>Druckdateien → USB → G-Code</b> tippen und warten, bis der Stick geladen ist.',
      'Deine Datei wählen (Datum_Uhrzeit_Vorname_Projekt), Kalibrierung eingeschaltet lassen und <b>Drucken</b> tippen.'
    ] : [
      'G-Code speichern. Läuft AL3Dprint vom Stick, liegt die Datei schon im Ordner <b>G-Code</b>. Sonst aus dem Download-Ordner auf den Stick kopieren.',
      'Stick in den USB-Anschluss am K2 stecken.',
      'Am Bildschirm: <b>Druckdateien → USB → G-Code</b> wählen.',
      'Deine Datei wählen (Datum_Uhrzeit_Vorname_Projekt), Fach zuordnen (falls gefragt) und <b>Drucken</b> tippen.'
    ];
    $('usbSteps').innerHTML = steps.map(s => '<li>' + s + '</li>').join('');
    toast(st.hasSupport ? 'Fertig! Die hellgrauen Linien sind der Support. Schiebe den Regler, um durch die Schichten zu gehen.' : 'Fertig! Schiebe den Regler, um durch die Schichten zu gehen.');
    $('layer').max = st.layers; $('layer').value = st.layers;
    $('vLayers').disabled = false;
    buildPathBuffer();
    setView('layers');
    void P;
  }
  function fmtDur(sec) {
    const m = Math.round(sec / 60);
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  }

  function markStale(kind) {
    if (state.result && !state.slicing) {
      $('vLayers').disabled = true; state.result = null; pathOff = null;
      if (state.view === 'layers') setView('model');
      if (kind !== 'manual') toast('Du hast etwas geändert. Bitte danach neu slicen.');
    }
    state.done.delete(7); state.done.delete(8);
    if (kind !== 'manual') state.done.delete(6);
    renderSteps();
  }

  /* ---------------- Schritt für Schritt ---------------- */
  const NSTEPS = 8;
  function unlocked(n) {
    for (let k = 1; k < n; k++) if (!state.done.has(k)) return false;
    if (n === 8 && !state.result) return false;
    return true;
  }
  function firstOpen() { for (let k = 1; k <= NSTEPS; k++) if (!state.done.has(k)) return k; return NSTEPS; }
  function complete(n) { state.done.add(n); openStep(firstOpen()); }
  function openStep(n) {
    if (!unlocked(n)) { toast('Erledige zuerst Schritt ' + firstOpen() + '.'); return; }
    const prev = state.step;
    state.step = n;
    if (n !== 3) setLayFlat(false);
    if (n !== 4) setPinMode(false);
    if (n !== 7) setSupMode(false);
    if (n === 7 && state.result && prev !== 7) setView('layers');
    renderSteps();
    if (state.placed) { buildMeshBuffer(); requestDraw(); }
    const el = $('st' + n);
    if (el && el.scrollIntoView) setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
  }
  const LABEL = {
    quality: { fein: 'Fein', normal: 'Normal', schnell: 'Schnell' },
    infill: { wenig: '10 %', mittel: '20 %', viel: '40 %' },
    support: { 0: 'kein Support', 1: 'Support rot', 2: 'Support rot+gelb' },
    brim: { 0: 'ohne Rand', 1: 'mit Rand' },
    pattern: { linien: 'Linien', gitter: 'Gitter', dreiecke: 'Dreiecke', waben: 'Waben' },
    supportBrim: { 0: '', 1: 'Stützen-Rand' }
  };
  function renderSteps() {
    for (let n = 1; n <= NSTEPS; n++) {
      const el = $('st' + n);
      el.classList.toggle('open', n === state.step);
      el.classList.toggle('done', state.done.has(n));
      el.classList.toggle('locked', !unlocked(n));
    }
    const C = state.comps;
    $('sum1').textContent = state.base ? state.name : '';
    $('sum2').textContent = state.printer ? PROFILES[state.printer].name : '';
    $('sum3').textContent = state.done.has(3) ? state.size.map(v => v.toFixed(0)).join(' × ') + ' mm' : '';
    $('sum4').textContent = state.done.has(4) && C ? (C.count ? C.count + (C.count === 1 ? ' rote Stelle' : ' rote Stellen') : 'keine roten Stellen') : '';
    $('sum5').textContent = state.done.has(5) ? [LABEL.quality[state.quality], LABEL.infill[state.infill] + ' ' + LABEL.pattern[state.pattern], LABEL.support[state.support], LABEL.brim[state.brim], LABEL.supportBrim[state.supportBrim]].filter(Boolean).join(' · ') : '';
    $('sum6').textContent = state.result ? fmtDur(state.result.stats.seconds) + ' · ' + state.result.stats.grams.toFixed(1) + ' g' : '';
    $('sum7').textContent = state.done.has(7) ? (state.manual.length ? state.manual.length + ' eigene' : 'keine eigenen') : '';
    $('sum8').textContent = '';
    const allSet = state.quality && state.infill && state.support !== null && state.brim !== null && state.pattern && state.supportBrim !== null;
    $('next5').disabled = !allSet;
    $('next4').disabled = !state.checked;
    $('reslice').hidden = !!state.result;
    $('next7').disabled = !state.result || state.slicing;
    $('supInfo').textContent = state.manual.length
      ? 'Du hast ' + state.manual.length + (state.manual.length === 1 ? ' eigene Stütze' : ' eigene Stützen') + ' gesetzt. Ein Klick auf eine Stütze entfernt sie wieder.'
      : 'Klicke auf die Unterseite einer Stelle, die in der Luft hängt. Tipp: Ansicht «Unten» wählen. Ein Klick auf eine Stütze entfernt sie wieder.';
    updateSizeUI();
  }

  /* ---------------- Eigene Stützen ---------------- */
  const bufManual = gl.createBuffer(); let manualCount = 0;
  function floorBelow(x, y, z) {
    const p = state.placed; let best = 0;
    if (!p) return 0;
    for (let t = 0; t < p.length / 9; t++) {
      const b = t * 9;
      const ax = p[b], ay = p[b + 1], bx = p[b + 3], by = p[b + 4], cx = p[b + 6], cy = p[b + 7];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-12) continue;
      if (((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) <= 0) continue; // nur Flächen nach oben
      const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const zz = l1 * p[b + 2] + l2 * p[b + 5] + l3 * p[b + 8];
      if (zz < z - 0.4 && zz > best) best = zz;
    }
    return best;
  }
  function buildManualBuffer() {
    const d = [], col = [0.93, 0.95, 0.98], seg = 24;
    for (const m of state.manual) {
      const zb = m.bottom, zt = m.z;
      for (const z of [zt, zb]) for (let k = 0; k < seg; k++) {
        const a0 = 2 * Math.PI * k / seg, a1 = 2 * Math.PI * (k + 1) / seg;
        d.push(m.x + m.r * Math.cos(a0), m.y + m.r * Math.sin(a0), z, ...col, m.x + m.r * Math.cos(a1), m.y + m.r * Math.sin(a1), z, ...col);
      }
      for (let k = 0; k < 8; k++) {
        const a = 2 * Math.PI * k / 8, x = m.x + m.r * Math.cos(a), y = m.y + m.r * Math.sin(a);
        d.push(x, y, zb, ...col, x, y, zt, ...col);
      }
      d.push(m.x, m.y, zb, ...col, m.x, m.y, zt, ...col);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufManual); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d.length ? d : [0, 0, 0, 0, 0, 0]), gl.STATIC_DRAW);
    manualCount = d.length / 6;
  }
  function setSupMode(on) {
    if (on && !state.base) return;
    state.supMode = on;
    if (on) {
      state.pinMode = false; state.layFlat = false;
      $('pinMode').classList.remove('on'); $('layFlat').classList.remove('on');
      setView('model');
      state.checkOn = true; buildMeshBuffer(); updateLegend();
      toast('Klicke auf die Unterseite, wo eine Stütze hin soll.');
    }
    $('supMode').setAttribute('aria-pressed', on); $('supMode').classList.toggle('on', on);
    canvas.classList.toggle('picking', on || state.pinMode || state.layFlat);
  }
  function supportClick(x, y) {
    const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width;
    const sx = (x - r.left) * dpr, sy = (y - r.top) * dpr;
    for (let i = state.manual.length - 1; i >= 0; i--) {
      const m = state.manual[i];
      for (const z of [m.z, (m.z + m.bottom) / 2, m.bottom]) {
        const s = project(m.x, m.y, z);
        if (s && Math.hypot(s[0] - sx, s[1] - sy) < 16 * dpr) {
          state.manual.splice(i, 1); buildManualBuffer(); markStale('manual'); requestDraw();
          toast('Stütze entfernt.'); return;
        }
      }
    }
    const h = pick(x, y);
    if (!h) { toast('Klicke direkt auf das Objekt.'); return; }
    const p = state.placed, b = h.face * 9;
    const ux = p[b + 3] - p[b], uy = p[b + 4] - p[b + 1], uz = p[b + 5] - p[b + 2], vx = p[b + 6] - p[b], vy = p[b + 7] - p[b + 1], vz = p[b + 8] - p[b + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const cz = nz / (Math.hypot(nx, ny, nz) || 1);
    if (cz > 0.3) { toast('Das ist eine Oberseite. Eine Stütze gehört unter eine Stelle, die in der Luft hängt. Tipp: Ansicht «Unten».'); return; }
    if (h.p[2] < 0.6) { toast('Diese Stelle liegt schon auf dem Druckbett.'); return; }
    const m = { x: h.p[0], y: h.p[1], z: h.p[2], r: state.supR };
    m.bottom = floorBelow(m.x, m.y, m.z);
    state.manual.push(m);
    buildManualBuffer(); markStale('manual'); requestDraw();
    toast('Stütze gesetzt. Danach «Mit meinen Stützen neu slicen».');
  }

  /* Vorschaubild für den Druckerbildschirm */
  function thumbnails(sizes) {
    const save = { target: cam.target.slice(), dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch, view: state.view, check: state.checkOn };
    state.view = 'model'; state.checkOn = false; buildMeshBuffer();
    const r = Math.max(10, Math.hypot(...state.size) * 0.5);
    cam.target = [(state.bounds.mn[0] + state.bounds.mx[0]) / 2, (state.bounds.mn[1] + state.bounds.mx[1]) / 2, state.size[2] / 2]; cam.dist = r / Math.tan(0.375) * 1.15; cam.yaw = -Math.PI / 2 + 0.6; cam.pitch = 0.5;
    draw({ thumb: true });
    const out = [];
    const sq = Math.min(canvas.width, canvas.height);
    for (const [w, h] of sizes) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(canvas, (canvas.width - sq) / 2, (canvas.height - sq) / 2, sq, sq, 0, 0, w, h);
      const b64 = c.toDataURL('image/png').split(',')[1];
      const lines = [';', '; thumbnail begin ' + w + 'x' + h + ' ' + b64.length];
      for (let i = 0; i < b64.length; i += 78) lines.push('; ' + b64.slice(i, i + 78));
      lines.push('; thumbnail end', ';');
      out.push(lines.join('\n'));
    }
    Object.assign(cam, { target: save.target, dist: save.dist, yaw: save.yaw, pitch: save.pitch });
    state.view = save.view; state.checkOn = save.check; buildMeshBuffer();
    draw();
    return out.join('\n');
  }

  async function saveGcode() {
    if (!state.result) return;
    const st = state.result.stats;
    if (st.tools > 1) {
      const ok = await SchulSettings.askTeacher('Dieser Druck ist <b>mehrfarbig</b> (' + st.tools + ' Filamente, ' + st.toolchanges + ' Farbwechsel, ca. ' + fmtDur(st.seconds) + '). Bitte prüfe, ob die richtigen Filamente im CFS geladen sind, und gib den Druck frei.');
      if (!ok) { toast('Ohne Freigabe der Lehrperson wird der mehrfarbige Druck nicht gespeichert.'); return; }
    }
    const P = PROFILES[state.resultSettings.printer];
    let thumbs = '';
    try { thumbs = thumbnails(P.thumbs); } catch (e) { thumbs = ''; }
    const text = state.result.head + '\n' + thumbs + '\n' + state.result.main;
    if (!SchulSettings.session() && !(await SchulSettings.askWho({ cancel: true }))) return;
    const fname = SchulSettings.fileName('gcode', P.short + (st.tools > 1 ? '-mehrfarbig' : ''));
    const r = await SchulSettings.saveFile('gcode', fname, new Blob([text], { type: 'text/plain' }));
    toast(r.where === 'folder' ? 'Gespeichert: ' + r.folder + '/' + fname : 'Gespeichert als «' + fname + '» im Download-Ordner. Jetzt auf den USB-Stick kopieren.');
    $('savedAs').innerHTML = 'Gespeichert: <b>' + (r.where === 'folder' ? r.folder + '/' : 'Download-Ordner/') + fname + '</b>';
    state.done.add(8); renderSteps();
  }

  /* ---------------- Ansicht ---------------- */
  function setView(v) {
    state.view = v;
    $('vModel').setAttribute('aria-pressed', v === 'model');
    $('vLayers').setAttribute('aria-pressed', v === 'layers');
    $('layerbar').hidden = v !== 'layers';
    updateLayerLabel(); updateLegend(); requestDraw();
  }
  function updateLayerLabel() {
    if (!state.result) return;
    const i = +$('layer').value, z = state.result.preview.z[i - 1];
    $('layerLbl').textContent = 'Schicht ' + i + ' von ' + state.result.stats.layers + ' · ' + z.toFixed(2) + ' mm';
  }
  let playT = null;
  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l13 8-13 8z"/></svg>', ICON_PAUSE = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h3v16H7zM14 4h3v16h-3z"/></svg>';
  function togglePlay() {
    if (playT) { clearInterval(playT); playT = null; $('play').innerHTML = ICON_PLAY; return; }
    const el = $('layer');
    if (+el.value >= +el.max) el.value = 1;
    $('play').innerHTML = ICON_PAUSE;
    playT = setInterval(() => {
      if (+el.value >= +el.max || state.view !== 'layers') { togglePlay(); return; }
      el.value = +el.value + Math.max(1, Math.round(+el.max / 150));
      updateLayerLabel(); requestDraw();
    }, 50);
  }

  let toastT = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4200);
  }

  function setLayFlat(on) {
    state.layFlat = on;
    if (on) setPinMode(false);
    $('layFlat').setAttribute('aria-pressed', on); $('layFlat').classList.toggle('on', on);
    canvas.classList.toggle('picking', on || state.pinMode);
    if (on) toast('Klicke auf die Fläche, die unten aufs Druckbett soll.');
  }
  function setPinMode(on) {
    state.pinMode = on;
    if (on) { state.layFlat = false; $('layFlat').classList.remove('on'); $('layFlat').setAttribute('aria-pressed', false); }
    $('pinMode').setAttribute('aria-pressed', on); $('pinMode').classList.toggle('on', on);
    canvas.classList.toggle('picking', on || state.layFlat);
    if (on) { setView('model'); toast('Klicke auf Stellen, die deiner Meinung nach Support brauchen.'); }
  }

  /* ---------------- Lehrpersonen-Info ---------------- */
  function teacherInfo() {
    const rows = [
      ['Material', 'PLA, Düse 0,4 mm, Filament 1,75 mm'],
      ['Temperatur', 'Düse ' + MAT.nozzle + ' °C, Bett ' + MAT.bed + ' °C'],
      ['Erste Schicht', H0 + ' mm, Linie ' + LW0 + ' mm, ' + FIRST_SPEED + ' mm/s, Lüfter aus'],
      ['Wände', WALLS + ' Linien à ' + LW + ' mm'],
      ['Boden / Deckel', 'mind. 0,6 mm / 0,8 mm massiv'],
      ['Füllung', '10 / 20 / 40 %, Muster Linien, Gitter, Dreiecke oder Waben'],
      ['Support', 'ab 30° zur Horizontalen (Creality-Standard) bzw. ab 45° bei «Rot + Gelb». Rand + Gitter (3 mm), wird nach unten breiter, dichtes Dach, Abstand 0,2 mm, wahlweise Haftrand 3 mm'],
      ['Mehrfarbig (CFS)', 'Nur wenn freigeschaltet. Farbwechsel nach Creality-Profil, i7: 130 mm Spülen pro Wechsel. Speichern nur mit Passwort.'],
      ['Haftrand', BRIM_WIDTH + ' mm'],
      ['Geschwindigkeit', 'Normal: Aussenwand 140, Füllung 240 mm/s, max. ' + MAT.maxVol + ' mm³/s, min. ' + MIN_LAYER_TIME + ' s pro Schicht'],
      ['Rückzug', '0,8 mm, Z-Hop 0,4 mm']
    ];
    const pre = (s) => '<pre>' + s.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>';
    const c = { minx: 120, miny: 120, maxx: 140, maxy: 140, lastZ: 20 };
    $('teacherBody').innerHTML = '<table>' + rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>' +
      '<p class="muted" style="margin-top:8px">Start- und End-Befehle stammen aus den offiziellen Creality-Profilen (Creality Print, via OrcaSlicer). Beim SPARKX i7 ist ein bekannter Fehler korrigiert: Das Originalprofil fährt nach der Reinigungslinie 0,3 mm nach unten und kann das Bett zerkratzen. Die Kinder können nur Qualität, Füllung, Support und Haftrand wählen.</p>' +
      '<p><b>Start K2</b></p>' + pre(PROFILES.k2.start(c)) + '<p><b>Start SPARKX i7</b></p>' + pre(PROFILES.i7.start(c));
  }

  /* ---------------- Bedienelemente ---------------- */
  function syncSeg() {
    document.querySelectorAll('.seg[data-key]').forEach(seg => {
      const key = seg.dataset.key;
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(state[key]) === b.dataset.v));
    });
  }
  document.querySelectorAll('.seg[data-key]').forEach(seg => {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const key = seg.dataset.key;
      state[key] = (key === 'support' || key === 'brim' || key === 'supportBrim') ? +b.dataset.v : b.dataset.v;
      syncSeg(); updateHints(); markStale();
    });
  });
  function syncSupSize() { $('supSize').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === state.supR)); }
  $('supSize').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.supR = +b.dataset.v; syncSupSize(); });
  $('supMode').onclick = () => setSupMode(!state.supMode);
  $('supUndo').onclick = () => { if (!state.manual.length) return; state.manual.pop(); buildManualBuffer(); markStale('manual'); requestDraw(); };
  $('supClear').onclick = () => { if (!state.manual.length) return; state.manual = []; buildManualBuffer(); markStale('manual'); requestDraw(); };
  $('reslice').onclick = () => { setSupMode(false); startSlice(); };
  $('next3').onclick = () => complete(3);
  $('next4').onclick = () => complete(4);
  $('next5').onclick = () => complete(5);
  $('next7').onclick = () => complete(7);
  document.querySelectorAll('.step .head').forEach(h => h.addEventListener('click', () => openStep(+h.dataset.open)));
  document.querySelectorAll('.pcard').forEach(c => c.addEventListener('click', () => {
    state.printer = c.dataset.p;
    document.querySelectorAll('.pcard').forEach(x => x.setAttribute('aria-checked', x === c));
    buildBed(); markStale(); requestDraw();
    if (state.step === 2) complete(2); else { state.done.add(2); renderSteps(); }
  }));
  $('rotX').onclick = () => { if (!state.items.length) return; cur().rot = mat3mul(rotAxis(1, 0, 0, Math.PI / 2), cur().rot); updatePlacement(); };
  $('rotY').onclick = () => { if (!state.items.length) return; cur().rot = mat3mul(rotAxis(0, 1, 0, Math.PI / 2), cur().rot); updatePlacement(); };
  $('rotZ').onclick = () => { if (!state.items.length) return; cur().rot = mat3mul(rotAxis(0, 0, 1, Math.PI / 2), cur().rot); updatePlacement(); };
  $('resetT').onclick = () => { if (!state.items.length) return; cur().rot = [1, 0, 0, 0, 1, 0, 0, 0, 1]; cur().scale = 1; $('scale').value = 100; updatePlacement(); frameCamera('iso'); };
  $('addObj').onclick = () => $('fileAdd').click();
  $('fileAdd').onchange = () => { readFile($('fileAdd').files[0], true); $('fileAdd').value = ''; };
  $('dupObj').onclick = () => { if (!state.items.length) return; const c = cur(); const n = { name: c.name, base: c.base, rot: c.rot.slice(), scale: c.scale, x: c.x, y: c.y, slots: c.slots }; state.items.push(n); state.cur = state.items.length - 1; if (!placeFree(n)) toast('Kein Platz mehr auf dem Druckbett.'); state.manual = []; buildManualBuffer(); updatePlacement(); };
  $('delObj').onclick = () => { if (state.items.length < 2) return; state.items.splice(state.cur, 1); state.cur = Math.max(0, state.cur - 1); state.manual = []; buildManualBuffer(); updatePlacement(); };
  $('arrange').onclick = () => { state.manual = []; buildManualBuffer(); arrange(); toast('Alle Objekte stehen jetzt nebeneinander.'); };
  $('layFlat').onclick = () => { if (!state.base) return; setLayFlat(!state.layFlat); };
  let scaleT = null;
  $('scale').oninput = () => {
    if (!state.items.length) return;
    cur().scale = +$('scale').value / 100; $('scaleVal').textContent = $('scale').value + ' %';
    clearTimeout(scaleT); scaleT = setTimeout(() => updatePlacement(), 60);
  };
  $('pinMode').onclick = () => { if (!state.base) return; setPinMode(!state.pinMode); };
  $('pinClear').onclick = () => { state.pins = []; if (state.checkOn) showCheck(); requestDraw(); };
  $('checkBtn').onclick = () => {
    if (!state.base) { toast('Lade zuerst ein Objekt.'); return; }
    setPinMode(false); setView('model'); showCheck();
    if (state.comps.count && cam.pitch > 0) { frameCamera('bottom'); toast('Du schaust jetzt von unten. Rote Flächen hängen in der Luft. Mit «3D» kommst du zurück.'); }
  };
  $('sliceBtn').onclick = startSlice;
  $('saveBtn').onclick = saveGcode;
  $('vModel').onclick = () => setView('model');
  $('vLayers').onclick = () => { if (state.result) setView('layers'); };
  $('vFront').onclick = () => frameCamera('front');
  $('vTop').onclick = () => frameCamera('top');
  $('vIso').onclick = () => frameCamera('iso');
  $('vBottom').onclick = () => frameCamera('bottom');
  $('layer').oninput = () => { updateLayerLabel(); requestDraw(); };
  $('onlyLayer').onchange = requestDraw;
  $('play').onclick = togglePlay;
  $('tabCad').onclick = () => setTab('cad');
  $('tabSlicer').onclick = () => setTab('slicer');
  function setTab(t) {
    $('tabCad').setAttribute('aria-selected', t === 'cad'); $('tabSlicer').setAttribute('aria-selected', t === 'slicer');
    $('cadView').hidden = t !== 'cad'; $('slicerView').hidden = t !== 'slicer';
    if (t === 'slicer') resize();
    if (t === 'cad' && typeof SchulCAD !== 'undefined') SchulCAD.onShow();
    Tips.hide();
  }

  // Datei laden
  const fileIn = $('file'), drop = $('drop');
  function readFile(f, add) {
    if (!f) return;
    const ext = f.name.toLowerCase().split('.').pop();
    if (ext !== 'stl' && ext !== 'obj') { toast('Bitte eine .STL- oder .OBJ-Datei wählen.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      try { loadMesh(ext === 'obj' ? parseOBJ(rd.result) : parseSTL(rd.result), f.name, { add: !!add }); if (!add) document.querySelectorAll('#examples .chip').forEach(c => c.classList.remove('active')); }
      catch (e) { toast('Die Datei konnte nicht gelesen werden.'); }
    };
    rd.readAsArrayBuffer(f);
  }
  fileIn.onchange = () => { readFile(fileIn.files[0]); fileIn.value = ''; };
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => readFile(e.dataTransfer.files[0]));
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => { e.preventDefault(); if (!$('cadView').hidden) return; if (e.target.closest && !e.target.closest('#drop') && e.dataTransfer.files.length) readFile(e.dataTransfer.files[0], state.items.length && state.step === 3); });

  // Beispiele
  const ex = $('examples');
  Object.entries(Shapes.list).forEach(([k, s]) => {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = s.name; b.title = s.hint;
    b.onclick = () => { loadMesh(new Float32Array(s.make()), s.name); document.querySelectorAll('#examples .chip').forEach(c => c.classList.toggle('active', c === b)); toast(s.hint); };
    ex.appendChild(b);
  });

  // Kontrast, Einstellungen, Hilfe
  $('contrastBtn').onclick = () => SchulSettings.set({ contrast: !SchulSettings.get().contrast });
  $('settingsBtn').onclick = () => SchulSettings.openDialog();
  $('whoBtn').onclick = async () => { const w = SchulSettings.session(); await SchulSettings.askWho({ title: 'Name und Projekt', kid: w ? w.kid : '', project: w ? w.project : '', cancel: true }); };
  window.addEventListener('schul-contrast', () => { buildBed(); buildMeshBuffer(); if (state.result) buildPathBuffer(); requestDraw(); });
  Tips.attach(document.body);
  SchulSettings.applyContrast();

  /* Übergabe aus der CAD-Software */
  window.SchulSlicer = {
    loadFromCad(parts, name) {
      setTab('slicer');
      const n = parts.reduce((a, p) => a + p.tris.length, 0), all = new Float32Array(n), slots = new Uint8Array(n / 9);
      let k = 0; for (const p of parts) { all.set(p.tris, k); slots.fill(p.slot, k / 9, (k + p.tris.length) / 9); k += p.tris.length; }
      loadMesh(all, name, { slots: parts.length > 1 ? slots : null });
      toast('Dein CAD-Objekt ist im Slicer. Mach jetzt die Schritte 2 bis 8.');
    }
  };

  // Start
  syncSeg(); syncSupSize(); buildBed(); buildManualBuffer(); teacherInfo(); renderSteps(); updateSizeUI();
  new ResizeObserver(resize).observe($('stage'));
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', requestDraw);
  resize();
})();
