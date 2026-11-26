/* =====================================================================
   Schul-CAD · Kern: Formen, CSG (Löcher, Gruppieren), Transformationen
   ===================================================================== */
const CadCore = (function () {
  'use strict';

  /* ---------- Vektoren ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- 3x3-Matrizen (zeilenweise) ---------- */
  const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
  function m3mul(a, b) {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    return o;
  }
  const m3v = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const m3T = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const det3 = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  function rotAxis(axis, deg) {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    const [x, y, z] = axis;
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }
  function cleanRot(m) { return m.map(v => Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v); }

  /* =====================================================================
     CSG mit BSP-Bäumen (Verfahren nach Evan Wallace, csg.js)
     ===================================================================== */
  const EPS = 1e-5;
  const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;
  function Plane(n, w) { this.n = n; this.w = w; }
  Plane.fromPoints = function (a, b, c) {
    const n = cross(sub(b, a), sub(c, a)), l = len(n);
    if (l < 1e-12) return null;
    const nn = [n[0] / l, n[1] / l, n[2] / l];
    return new Plane(nn, dot(nn, a));
  };
  Plane.prototype.clone = function () { return new Plane(this.n.slice(), this.w); };
  Plane.prototype.flip = function () { this.n = [-this.n[0], -this.n[1], -this.n[2]]; this.w = -this.w; };
  Plane.prototype.split = function (poly, cf, cb, f, b) {
    let type = 0; const types = [];
    for (const v of poly.v) { const t = dot(this.n, v) - this.w; const ty = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR; type |= ty; types.push(ty); }
    switch (type) {
      case COPLANAR: (dot(this.n, poly.p.n) > 0 ? cf : cb).push(poly); break;
      case FRONT: f.push(poly); break;
      case BACK: b.push(poly); break;
      default: {
        const fv = [], bv = [];
        for (let i = 0; i < poly.v.length; i++) {
          const j = (i + 1) % poly.v.length, ti = types[i], tj = types[j], vi = poly.v[i], vj = poly.v[j];
          if (ti !== BACK) fv.push(vi);
          if (ti !== FRONT) bv.push(ti !== BACK ? vi.slice() : vi);
          if ((ti | tj) === SPANNING) {
            const t = (this.w - dot(this.n, vi)) / dot(this.n, sub(vj, vi));
            const v = lerp(vi, vj, t);
            fv.push(v); bv.push(v.slice());
          }
        }
        if (fv.length >= 3) { const p = new Poly(fv, poly.p); if (p.ok) f.push(p); }
        if (bv.length >= 3) { const p = new Poly(bv, poly.p); if (p.ok) b.push(p); }
      }
    }
  };
  function Poly(v, plane) { this.v = v; this.p = plane || Plane.fromPoints(v[0], v[1], v[2]); this.ok = !!this.p; }
  Poly.prototype.clone = function () { return new Poly(this.v.map(x => x.slice()), this.p.clone()); };
  Poly.prototype.flip = function () { this.v.reverse(); this.p = this.p.clone(); this.p.flip(); };

  function Node(polys) { this.plane = null; this.front = null; this.back = null; this.polys = []; if (polys) this.build(polys); }
  Node.prototype.clone = function () {
    const n = new Node(); n.plane = this.plane && this.plane.clone(); n.front = this.front && this.front.clone(); n.back = this.back && this.back.clone(); n.polys = this.polys.map(p => p.clone()); return n;
  };
  Node.prototype.invert = function () {
    const stack = [this];
    while (stack.length) {
      const n = stack.pop();
      for (const p of n.polys) p.flip();
      if (n.plane) n.plane.flip();
      const t = n.front; n.front = n.back; n.back = t;
      if (n.front) stack.push(n.front); if (n.back) stack.push(n.back);
    }
  };
  Node.prototype.clipPolygons = function (polys) {
    if (!this.plane) return polys.slice();
    let f = [], b = [];
    for (const p of polys) this.plane.split(p, f, b, f, b);
    if (this.front) f = this.front.clipPolygons(f);
    if (this.back) b = this.back.clipPolygons(b); else b = [];
    return f.concat(b);
  };
  Node.prototype.clipTo = function (bsp) {
    const stack = [this];
    while (stack.length) {
      const n = stack.pop();
      n.polys = bsp.clipPolygons(n.polys);
      if (n.front) stack.push(n.front); if (n.back) stack.push(n.back);
    }
  };
  Node.prototype.allPolygons = function () {
    const out = [], stack = [this];
    while (stack.length) { const n = stack.pop(); for (const p of n.polys) out.push(p); if (n.front) stack.push(n.front); if (n.back) stack.push(n.back); }
    return out;
  };
  Node.prototype.build = function (polys) {
    if (!polys.length) return;
    const work = [[this, polys]];
    while (work.length) {
      const [node, list] = work.pop();
      if (!node.plane) node.plane = list[0].p.clone();
      const f = [], b = [];
      for (const p of list) node.plane.split(p, node.polys, node.polys, f, b);
      if (f.length) { if (!node.front) node.front = new Node(); work.push([node.front, f]); }
      if (b.length) { if (!node.back) node.back = new Node(); work.push([node.back, b]); }
    }
  };

  function toPolys(tris) {
    const out = [];
    for (let i = 0; i < tris.length; i += 9) {
      const p = new Poly([[tris[i], tris[i + 1], tris[i + 2]], [tris[i + 3], tris[i + 4], tris[i + 5]], [tris[i + 6], tris[i + 7], tris[i + 8]]]);
      if (p.ok) out.push(p);
    }
    return out;
  }
  function toTris(polys) {
    const out = [];
    for (const p of polys) for (let k = 1; k + 1 < p.v.length; k++) out.push(...p.v[0], ...p.v[k], ...p.v[k + 1]);
    return new Float32Array(out);
  }
  function bboxOf(t) {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const v = t[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
    return { mn, mx };
  }
  const overlap = (a, b) => a.mn[0] <= b.mx[0] + EPS && a.mx[0] >= b.mn[0] - EPS && a.mn[1] <= b.mx[1] + EPS && a.mx[1] >= b.mn[1] - EPS && a.mn[2] <= b.mx[2] + EPS && a.mx[2] >= b.mn[2] - EPS;

  function union(A, B) {
    if (!A.length) return B; if (!B.length) return A;
    if (!overlap(bboxOf(A), bboxOf(B))) { const o = new Float32Array(A.length + B.length); o.set(A); o.set(B, A.length); return o; }
    const a = new Node(toPolys(A)), b = new Node(toPolys(B));
    a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.allPolygons());
    return toTris(a.allPolygons());
  }
  function subtract(A, B) {
    if (!A.length || !B.length) return A;
    if (!overlap(bboxOf(A), bboxOf(B))) return A;
    const a = new Node(toPolys(A)), b = new Node(toPolys(B));
    a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.allPolygons()); a.invert();
    return toTris(a.allPolygons());
  }
  function unionAll(list) { let r = new Float32Array(0); for (const m of list) r = union(r, m); return r; }

  /* =====================================================================
     Formen (alle auf [-0.5, 0.5]³ normiert)
     ===================================================================== */
  function tri(out, a, b, c) { out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
  function quad(out, a, b, c, d) { tri(out, a, b, c); tri(out, a, c, d); }
  function quadOut(out, a, b, c, d, outward) {
    const n = cross(sub(b, a), sub(d, a));
    if (dot(n, outward) < 0) quad(out, a, d, c, b); else quad(out, a, b, c, d);
  }
  function signedVolume(t) {
    let v = 0;
    for (let i = 0; i < t.length; i += 9) v += t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6]);
    return v / 6;
  }
  function flipAll(t) { for (let i = 0; i < t.length; i += 9) for (let k = 0; k < 3; k++) { const a = t[i + 3 + k]; t[i + 3 + k] = t[i + 6 + k]; t[i + 6 + k] = a; } return t; }
  function normalize(arr) {
    const t = arr instanceof Float32Array ? arr : new Float32Array(arr);
    const { mn, mx } = bboxOf(t);
    const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
    for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) t[i + k] = ext[k] > 1e-9 ? (t[i + k] - mn[k]) / ext[k] - 0.5 : 0;
    if (signedVolume(t) < 0) flipAll(t);
    return { tris: t, nat: ext };
  }

  /* Drehkörper: Profil (r, z) gegen den Uhrzeigersinn in der r-z-Ebene */
  function lathe(prof, n, off, closed) {
    const out = [];
    off = off || 0;
    const m = closed ? prof.length : prof.length - 1;
    for (let k = 0; k < n; k++) {
      const a0 = off + 2 * Math.PI * k / n, a1 = off + 2 * Math.PI * (k + 1) / n;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      for (let q = 0; q < m; q++) {
        const [r0, z0] = prof[q], [r1, z1] = prof[(q + 1) % prof.length];
        const A = [r0 * c0, r0 * s0, z0], B = [r0 * c1, r0 * s1, z0], C = [r1 * c1, r1 * s1, z1], D = [r1 * c0, r1 * s0, z1];
        if (r0 < 1e-9 && r1 < 1e-9) continue;
        if (r0 < 1e-9) tri(out, A, C, D);
        else if (r1 < 1e-9) tri(out, A, B, C);
        else quad(out, A, B, C, D);
      }
    }
    return out;
  }
  function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return a / 2; }
  function earcut(p) {
    const n = p.length, idx = [], out = [];
    for (let i = 0; i < n; i++) idx.push(i);
    const cr = (a, b, c) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
    const same = (q, a) => p[q][0] === p[a][0] && p[q][1] === p[a][1];
    const inside = (a, b, c, q) => cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0;
    let guard = 0, start = 0;
    while (idx.length > 3 && guard++ < 4 * n + 100) {
      let found = false;
      for (let s2 = 0; s2 < idx.length; s2++) {
        const i = (start + s2) % idx.length;
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (cr(a, b, c) <= 1e-12) continue;
        let ok = true;
        // Punkte mit gleicher Lage wie a, b, c (Brücken zu Löchern) blockieren nicht
        for (const q of idx) { if (q === a || q === b || q === c || same(q, a) || same(q, b) || same(q, c)) continue; if (inside(a, b, c, q)) { ok = false; break; } }
        if (!ok) continue;
        out.push([a, b, c]); idx.splice(i, 1); start = i % Math.max(1, idx.length); found = true; break;
      }
      if (!found) {
        // Notlösung: entartete (gerade) Ecke entfernen, sonst die erste konvexe Ecke abschneiden
        let k = idx.findIndex((b, i) => Math.abs(cr(idx[(i + idx.length - 1) % idx.length], b, idx[(i + 1) % idx.length])) <= 1e-12);
        if (k >= 0) { idx.splice(k, 1); continue; }
        k = idx.findIndex((b, i) => cr(idx[(i + idx.length - 1) % idx.length], b, idx[(i + 1) % idx.length]) > 0);
        if (k < 0) break;
        out.push([idx[(k + idx.length - 1) % idx.length], idx[k], idx[(k + 1) % idx.length]]); idx.splice(k, 1);
      }
    }
    if (idx.length === 3 && cr(idx[0], idx[1], idx[2]) > 0) out.push([idx[0], idx[1], idx[2]]);
    return out;
  }
  function extrude(poly) {
    if (polyArea(poly) < 0) poly = poly.slice().reverse();
    const out = [];
    for (const [a, b, c] of earcut(poly)) {
      tri(out, [poly[a][0], poly[a][1], 0.5], [poly[b][0], poly[b][1], 0.5], [poly[c][0], poly[c][1], 0.5]);
      tri(out, [poly[a][0], poly[a][1], -0.5], [poly[c][0], poly[c][1], -0.5], [poly[b][0], poly[b][1], -0.5]);
    }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      quadOut(out, [a[0], a[1], -0.5], [b[0], b[1], -0.5], [b[0], b[1], 0.5], [a[0], a[1], 0.5], [b[1] - a[1], -(b[0] - a[0]), 0]);
    }
    return out;
  }
  /* Querschnitt in der x-z-Ebene, entlang y ausgezogen */
  function extrudeXZ(poly) {
    const t = extrude(poly);
    for (let i = 0; i < t.length; i += 3) { const y = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = y; }
    const f = new Float32Array(t); flipAll(f); return f;
  }
  function boxTris() {
    const out = [], h = 0.5;
    const P = (x, y, z) => [x * h, y * h, z * h];
    quadOut(out, P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), [0, 0, -1]);
    quadOut(out, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [0, 0, 1]);
    quadOut(out, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0, -1, 0]);
    quadOut(out, P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), [0, 1, 0]);
    quadOut(out, P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1), [-1, 0, 0]);
    quadOut(out, P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), [1, 0, 0]);
    return out;
  }

  /* Text: Buchstaben als Pixelbild, dann zu einem geschlossenen Körper ausgezogen */
  function textTris(str) {
    str = (str || '').slice(0, 24) || ' ';
    const fs = 72, pad = 4;
    if (typeof document === 'undefined') return boxTris();
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const font = '900 ' + fs + 'px "Arial Black", "Segoe UI Black", "Helvetica Neue", Arial, sans-serif';
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(str).width) + pad * 2, H = Math.ceil(fs * 1.25) + pad * 2;
    cv.width = Math.max(8, w); cv.height = H;
    ctx.font = font; ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, pad, pad + fs);
    const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const scale = 0.5;   // Pixelbild halb so fein (36 px Buchstabenhöhe)
    const W2 = Math.ceil(cv.width * scale), H2 = Math.ceil(cv.height * scale);
    const g = new Uint8Array(W2 * H2);
    let minx = W2, maxx = -1, miny = H2, maxy = -1;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const sx = Math.min(cv.width - 1, Math.floor((x + 0.5) / scale)), sy = Math.min(cv.height - 1, Math.floor((y + 0.5) / scale));
      if (img[(sy * cv.width + sx) * 4 + 3] > 110) { g[y * W2 + x] = 1; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; }
    }
    if (maxx < 0) return boxTris();
    const out = gridTris(g, W2, minx, maxx, miny, maxy);
    // Pixel → Millimeter-Verhältnis: Höhe des Pixelbildes = Buchstabenhöhe, Dicke 1 Einheit
    const t = new Float32Array(out);
    const pxH = (maxy - miny + 1);
    for (let i = 0; i < t.length; i += 3) { t[i] /= pxH; t[i + 1] /= pxH; t[i + 2] *= 0.25; }
    return t;
  }

  function scribbleBounds(strokes) {
    let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
    for (const st of strokes || []) { if (st.t === 'erase' || st.t === 'eraseFill') continue; const r = st.t === 'fill' ? 0 : st.w / 2; for (let i = 0; i < st.pts.length; i += 2) { mnx = Math.min(mnx, st.pts[i] - r); mxx = Math.max(mxx, st.pts[i] + r); mny = Math.min(mny, st.pts[i + 1] - r); mxy = Math.max(mxy, st.pts[i + 1] + r); } }
    return isFinite(mnx) ? { mnx, mny, mxx, mxy } : null;
  }
  /* Pixelbild (1 = gefüllt) → geschlossener, ausgezogener Körper (z von -0.5 bis 0.5, Einheit = Pixel) */
  function gridTris(g, W2, minx, maxx, miny, maxy) {
    const at = (x, y) => (x >= minx && x <= maxx && y >= miny && y <= maxy) ? g[y * W2 + x] : 0;
    const out = [];
    const X = (x) => x, Y = (y) => -y; // Bildzeilen nach unten → y nach oben
    // Deck- und Bodenflächen: Läufe je Zeile, senkrecht zusammengelegt
    const rects = [];
    let prevRuns = new Map();
    for (let y = miny; y <= maxy + 1; y++) {
      const runs = new Map();
      if (y <= maxy) {
        let x = minx;
        while (x <= maxx) {
          if (at(x, y)) { const s = x; while (x <= maxx && at(x, y)) x++; runs.set(s + ':' + x, { x0: s, x1: x, y0: y }); }
          else x++;
        }
      }
      for (const [k, r] of prevRuns) {
        if (runs.has(k)) runs.get(k).y0 = r.y0;
        else rects.push({ x0: r.x0, x1: r.x1, y0: r.y0, y1: y });
      }
      prevRuns = runs;
    }
    for (const r of rects) {
      quadOut(out, [X(r.x0), Y(r.y0), 0.5], [X(r.x1), Y(r.y0), 0.5], [X(r.x1), Y(r.y1), 0.5], [X(r.x0), Y(r.y1), 0.5], [0, 0, 1]);
      quadOut(out, [X(r.x0), Y(r.y0), -0.5], [X(r.x1), Y(r.y0), -0.5], [X(r.x1), Y(r.y1), -0.5], [X(r.x0), Y(r.y1), -0.5], [0, 0, -1]);
    }
    // Seitenwände: waagrechte Kanten
    for (let y = miny; y <= maxy + 1; y++) {
      let x = minx;
      while (x <= maxx) {
        const a = at(x, y - 1), b = at(x, y);
        if (a !== b) {
          const s = x, up = a; // up=1: Pixel darüber gefüllt → Wand zeigt nach unten (Bild) = -y Welt
          while (x <= maxx && at(x, y - 1) === a && at(x, y) === b) x++;
          const yy = Y(y);
          quadOut(out, [X(s), yy, -0.5], [X(x), yy, -0.5], [X(x), yy, 0.5], [X(s), yy, 0.5], [0, up ? -1 : 1, 0]);
        } else x++;
      }
    }
    // Seitenwände: senkrechte Kanten
    for (let x = minx; x <= maxx + 1; x++) {
      let y = miny;
      while (y <= maxy) {
        const a = at(x - 1, y), b = at(x, y);
        if (a !== b) {
          const s = y, left = a;
          while (y <= maxy && at(x - 1, y) === a && at(x, y) === b) y++;
          quadOut(out, [X(x), Y(s), -0.5], [X(x), Y(y), -0.5], [X(x), Y(y), 0.5], [X(x), Y(s), 0.5], [left ? 1 : -1, 0, 0]);
        } else y++;
      }
    }
    return out;
  }

  /* Kritzeln: Striche (in mm) auf ein Pixelbild zeichnen (2 Pixel pro mm) und ausziehen */
  const SCRIBBLE_MM = 200, SCRIBBLE_PX = 4;
  function drawStrokes(ctx, strokes, k, color) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of strokes || []) {
      const p = s.pts; if (!p || p.length < 2) continue;
      const er = s.t === 'erase' || s.t === 'eraseFill';
      ctx.globalCompositeOperation = er ? 'destination-out' : 'source-over';
      ctx.fillStyle = ctx.strokeStyle = color || '#000';
      ctx.beginPath(); ctx.moveTo(p[0] * k, p[1] * k);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * k, p[i + 1] * k);
      if (s.t === 'fill' || s.t === 'eraseFill') { ctx.closePath(); ctx.fill(); ctx.lineWidth = 0.6 * k; ctx.stroke(); }
      else { ctx.lineWidth = s.w * k; if (p.length === 2) { ctx.lineTo(p[0] * k + 0.01, p[1] * k); } ctx.stroke(); }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function scribbleTris(strokes) {
    if (typeof document === 'undefined' || !strokes || !strokes.length) return boxTris();
    // Grenzen der Zeichnung (nur dieser Ausschnitt wird gerastert)
    let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
    for (const st of strokes) { if (st.t === 'erase' || st.t === 'eraseFill') continue; const r = st.t === 'fill' ? 0.5 : st.w / 2 + 0.5; for (let i = 0; i < st.pts.length; i += 2) { mnx = Math.min(mnx, st.pts[i] - r); mxx = Math.max(mxx, st.pts[i] + r); mny = Math.min(mny, st.pts[i + 1] - r); mxy = Math.max(mxy, st.pts[i + 1] + r); } }
    if (!isFinite(mnx)) return boxTris();
    const K = SCRIBBLE_PX, pad = 2;
    const W = Math.ceil((mxx - mnx) * K) + pad * 2, H = Math.ceil((mxy - mny) * K) + pad * 2;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.translate(pad - mnx * K, pad - mny * K);
    drawStrokes(ctx, strokes, K);
    const img = ctx.getImageData(0, 0, W, H).data;
    // Feld aus der Deckkraft (geglättet durch die Kantenglättung des Canvas)
    const F = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) F[i] = img[i * 4 + 3] / 255;
    const loops = marchLoops(F, W, H, 0.5);
    // Pixel → mm, Bildzeilen nach unten → y nach oben
    const polys = loops.map(lp => simplify(lp.map(([x, y]) => [mnx + (x - pad) / K, -(mny + (y - pad) / K)]), 0.06)).filter(p => p.length >= 3 && Math.abs(polyArea(p)) > 0.3);
    if (!polys.length) return boxTris();
    // Verschachtelung: gerade Tiefe = Aussenrand, ungerade = Loch; Richtung danach festlegen
    const depth = polys.map((p, i) => polys.reduce((n, q, j) => n + (j !== i && pointIn(p[0], q) ? 1 : 0), 0));
    polys.forEach((p, i) => { const ccw = polyArea(p) > 0; if ((depth[i] % 2 === 0) !== ccw) p.reverse(); });
    const outers = polys.filter((p, i) => depth[i] % 2 === 0), holes = polys.filter((p, i) => depth[i] % 2 === 1);
    const out = [];
    for (const outer of outers) {
      const od = depth[polys.indexOf(outer)];
      const mine = holes.filter(h => depth[polys.indexOf(h)] === od + 1 && pointIn(h[0], outer));
      const merged = bridgeHoles(outer, mine.map(h => h.slice()));
      for (const [i, j, k] of earcut(merged)) {
        tri(out, [merged[i][0], merged[i][1], 0.5], [merged[j][0], merged[j][1], 0.5], [merged[k][0], merged[k][1], 0.5]);
        tri(out, [merged[i][0], merged[i][1], -0.5], [merged[k][0], merged[k][1], -0.5], [merged[j][0], merged[j][1], -0.5]);
      }
    }
    for (const p of polys) for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      quadOut(out, [a[0], a[1], -0.5], [b[0], b[1], -0.5], [b[0], b[1], 0.5], [a[0], a[1], 0.5], [b[1] - a[1], -(b[0] - a[0]), 0]);
    }
    return new Float32Array(out);
  }
  /* Marching Squares auf einem Feld: geschlossene Umrisse (aussen gegen, Löcher im Uhrzeigersinn) */
  function marchLoops(F, W, H, lv) {
    const v = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : F[y * W + x];
    const key = (x, y, e) => (y * (W + 2) + x) * 2 + e, pts = new Map(), next = new Map();
    const P = (x, y, e) => { // e=0: waagrechte Kante (x,y)-(x+1,y), e=1: senkrechte (x,y)-(x,y+1)
      const k = key(x + 1, y + 1, e); if (pts.has(k)) return k;
      const a = v(x, y), b = e ? v(x, y + 1) : v(x + 1, y), t = (lv - a) / (b - a);
      pts.set(k, e ? [x + 0.5, y + 0.5 + t] : [x + 0.5 + t, y + 0.5]); return k;
    };
    const seg = (a, b) => next.set(a, b);
    for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
      const a = v(x, y) > lv, b = v(x + 1, y) > lv, c = v(x + 1, y + 1) > lv, d = v(x, y + 1) > lv;
      const cs = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (cs === 0 || cs === 15) continue;
      // Kanten: T=oben (y), R=rechts (x+1), B=unten (y+1), L=links (x); Bildkoordinaten (y nach unten)
      const T = () => P(x, y, 0), R = () => P(x + 1, y, 1), B = () => P(x, y + 1, 0), L = () => P(x, y, 1);
      const ctr = (v(x, y) + v(x + 1, y) + v(x + 1, y + 1) + v(x, y + 1)) / 4 > lv;
      switch (cs) {
        case 1: seg(L(), T()); break; case 2: seg(T(), R()); break; case 3: seg(L(), R()); break;
        case 4: seg(R(), B()); break; case 6: seg(T(), B()); break; case 7: seg(L(), B()); break;
        case 8: seg(B(), L()); break; case 9: seg(B(), T()); break; case 11: seg(B(), R()); break;
        case 12: seg(R(), L()); break; case 13: seg(R(), T()); break; case 14: seg(T(), L()); break;
        case 5: if (ctr) { seg(L(), B()); seg(R(), T()); } else { seg(L(), T()); seg(R(), B()); } break;
        case 10: if (ctr) { seg(T(), L()); seg(B(), R()); } else { seg(T(), R()); seg(B(), L()); } break;
      }
    }
    const loops = [], seen = new Set();
    for (const s of next.keys()) {
      if (seen.has(s)) continue;
      const lp = []; let k = s, guard = 0;
      while (k !== undefined && !seen.has(k) && guard++ < 1e6) { seen.add(k); lp.push(pts.get(k)); k = next.get(k); }
      if (k === s && lp.length >= 3) loops.push(lp);
    }
    return loops;
  }
  function simplify(p, tol) {
    if (p.length < 6) return p;
    const keep = new Uint8Array(p.length); keep[0] = 1;
    let far = 0, fd = -1; for (let i = 1; i < p.length; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
    keep[far] = 1;
    const st = [[0, far], [far, p.length]];
    while (st.length) {
      const [a, b] = st.pop(); if (b - a < 2) continue;
      const A = p[a], Bp = p[b % p.length], dx = Bp[0] - A[0], dy = Bp[1] - A[1], L2 = dx * dx + dy * dy;
      let md = -1, mi = -1;
      for (let i = a + 1; i < b; i++) { const px = p[i][0] - A[0], py = p[i][1] - A[1]; const d = L2 < 1e-12 ? px * px + py * py : (px * dy - py * dx) ** 2 / L2; if (d > md) { md = d; mi = i; } }
      if (md > tol * tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return p.filter((_, i) => keep[i]);
  }
  function pointIn(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function segCross(a, b, c, d) {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  /* Löcher über eine Brücke mit dem Aussenrand verbinden, damit earcut eine einzige Kontur bekommt */
  function bridgeHoles(outer, holes) {
    let poly = outer.slice();
    holes.sort((h1, h2) => Math.max(...h2.map(p => p[0])) - Math.max(...h1.map(p => p[0])));
    for (const h of holes) {
      let hi = 0; for (let i = 1; i < h.length; i++) if (h[i][0] > h[hi][0]) hi = i;
      const hp = h[hi];
      let best = -1, bd = Infinity;
      const edgesOk = (q) => {
        for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (a === q || b === q) continue; if (segCross(hp, q, a, b)) return false; }
        for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; if (a === hp || b === hp) continue; if (segCross(hp, q, a, b)) return false; }
        return true;
      };
      const order = poly.map((q, i) => [i, (q[0] - hp[0]) ** 2 + (q[1] - hp[1]) ** 2]).sort((a, b) => a[1] - b[1]);
      for (const [i] of order) { if (edgesOk(poly[i])) { best = i; break; } }
      if (best < 0) best = order[0][0];
      const ring = h.slice(hi).concat(h.slice(0, hi + 1));
      poly = poly.slice(0, best + 1).concat(ring.map(p => p.slice()), [poly[best].slice()], poly.slice(best + 1));
      void bd;
    }
    return poly;
  }

  function heartPoly() {
    const p = [];
    for (let i = 0; i < 64; i++) {
      const t = 2 * Math.PI * i / 64, s = Math.sin(t);
      p.push([16 * s * s * s, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]);
    }
    return p;
  }
  function starPoly(n, inner) {
    const p = [];
    for (let i = 0; i < 2 * n; i++) {
      const a = Math.PI / 2 + Math.PI * i / n, r = i % 2 ? inner : 1;
      p.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return p;
  }

  /* Formen-Katalog: name, Standardgrösse (mm), Parameter für Kinder */
  const KINDS = {
    box: { name: 'Würfel', size: [20, 20, 20], params: [], gen: () => boxTris() },
    cyl: {
      name: 'Zylinder', size: [20, 20, 20],
      params: [{ k: 'sides', label: 'Seiten', min: 3, max: 64, step: 1, def: 32, tip: 'Wenige Seiten machen ein Prisma, viele Seiten machen es rund.' }],
      gen: (p) => lathe([[0, -0.5], [0.5, -0.5], [0.5, 0.5], [0, 0.5]], p.sides)
    },
    sphere: {
      name: 'Kugel', size: [20, 20, 20],
      params: [{ k: 'steps', label: 'Rundheit', min: 6, max: 48, step: 1, def: 24, tip: 'Mehr Rundheit macht die Kugel glatter.' }],
      gen: (p) => { const prof = [], m = Math.max(3, Math.round(p.steps / 2)); for (let i = 0; i <= m; i++) { const a = Math.PI * i / m; prof.push([0.5 * Math.sin(a), -0.5 * Math.cos(a)]); } prof[0][0] = 0; prof[m][0] = 0; return lathe(prof, p.steps); }
    },
    half: {
      name: 'Halbkugel', size: [20, 20, 10],
      params: [{ k: 'steps', label: 'Rundheit', min: 6, max: 48, step: 1, def: 24, tip: 'Mehr Rundheit macht die Halbkugel glatter.' }],
      gen: (p) => { const prof = [[0, 0]], m = Math.max(2, Math.round(p.steps / 4)); for (let i = 0; i <= m; i++) { const a = Math.PI / 2 * i / m; prof.push([0.5 * Math.cos(a), 0.5 * Math.sin(a)]); } prof[prof.length - 1][0] = 0; return lathe(prof, p.steps); }
    },
    cone: {
      name: 'Kegel', size: [20, 20, 20],
      params: [{ k: 'sides', label: 'Seiten', min: 3, max: 64, step: 1, def: 32, tip: 'Wenige Seiten machen eine Pyramide.' },
        { k: 'top', label: 'Spitze', min: 0, max: 0.9, step: 0.05, def: 0, tip: '0 = spitz. Grösser = oben abgeschnitten.' }],
      gen: (p) => p.top > 0.001 ? lathe([[0, -0.5], [0.5, -0.5], [0.5 * p.top, 0.5], [0, 0.5]], p.sides) : lathe([[0, -0.5], [0.5, -0.5], [0, 0.5]], p.sides)
    },
    pyr: {
      name: 'Pyramide', size: [20, 20, 20],
      params: [{ k: 'sides', label: 'Seiten unten', min: 3, max: 10, step: 1, def: 4, tip: '4 Seiten = quadratischer Boden.' }],
      gen: (p) => lathe([[0, -0.5], [0.5, -0.5], [0, 0.5]], p.sides, Math.PI / p.sides)
    },
    roof: { name: 'Dach', size: [20, 20, 20], params: [], gen: () => extrudeXZ([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]) },
    wedge: { name: 'Keil', size: [20, 20, 20], params: [], gen: () => extrudeXZ([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]) },
    torus: {
      name: 'Ring', size: [30, 30, 8],
      params: [{ k: 'thick', label: 'Dicke', min: 0.1, max: 0.45, step: 0.01, def: 0.25, tip: 'Wie dick der Ring ist.' },
        { k: 'steps', label: 'Rundheit', min: 8, max: 48, step: 1, def: 32, tip: 'Mehr Rundheit macht den Ring glatter.' }],
      gen: (p) => { const r = p.thick * 0.5, R = 0.5 - r, prof = [], m = Math.max(8, Math.round(p.steps / 2)); for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / m; prof.push([R + r * Math.cos(a), r * Math.sin(a)]); } return lathe(prof, p.steps, 0, true); }
    },
    tube: {
      name: 'Rohr', size: [20, 20, 20],
      params: [{ k: 'wall', label: 'Wanddicke', min: 0.04, max: 0.45, step: 0.01, def: 0.12, tip: 'Wie dick die Wand des Rohrs ist.' },
        { k: 'sides', label: 'Seiten', min: 3, max: 64, step: 1, def: 32, tip: 'Wenige Seiten machen das Rohr eckig.' }],
      gen: (p) => { const ri = 0.5 - p.wall; return lathe([[ri, -0.5], [0.5, -0.5], [0.5, 0.5], [ri, 0.5]], p.sides, 0, true); }
    },
    star: {
      name: 'Stern', size: [24, 24, 6],
      params: [{ k: 'points', label: 'Zacken', min: 3, max: 12, step: 1, def: 5, tip: 'Anzahl Zacken des Sterns.' },
        { k: 'inner', label: 'Innen', min: 0.2, max: 0.85, step: 0.05, def: 0.45, tip: 'Klein = spitze Zacken, gross = dicke Zacken.' }],
      gen: (p) => extrude(starPoly(p.points, p.inner))
    },
    heart: { name: 'Herz', size: [24, 22, 6], params: [], gen: () => extrude(heartPoly()) },
    scribble: {
      name: 'Kritzeln', size: [40, 40, 5],
      params: [{ k: 'strokes', label: 'Zeichnung', type: 'drawing', def: [] }],
      gen: (p) => scribbleTris(p.strokes)
    },
    text: {
      name: 'Text', size: [40, 12, 4],
      params: [{ k: 'text', label: 'Text', type: 'text', def: 'Hallo', tip: 'Schreibe hier dein Wort. Höchstens 24 Zeichen.' }],
      gen: (p) => textTris(p.text)
    }
  };

  const baseCache = new Map();
  function defaults(kind) { const o = {}; for (const p of KINDS[kind].params) o[p.k] = p.def; return o; }
  function baseFor(kind, params) {
    const key = kind + '|' + JSON.stringify(params);
    let b = baseCache.get(key);
    if (!b) {
      b = normalize(KINDS[kind].gen(params));
      if (baseCache.size > 200) baseCache.clear();
      baseCache.set(key, b);
    }
    return b;
  }

  /* ---------- Objekte ---------- */
  let nextId = 1;
  function newId() { return nextId++; }
  function bumpId(id) { if (id >= nextId) nextId = id + 1; }

  function create(kind, opts) {
    opts = opts || {};
    const K = KINDS[kind];
    const params = Object.assign(defaults(kind), opts.params || {});
    let size = (opts.size || K.size).slice();
    if (kind === 'text') { const b = baseFor(kind, params); size = [size[1] * b.nat[0] / Math.max(1e-6, b.nat[1]), size[1], size[2]]; }
    if (kind === 'scribble') { const b = baseFor(kind, params); size = [Math.max(0.5, b.nat[0]), Math.max(0.5, b.nat[1]), size[2]]; }
    return {
      id: newId(), kind, name: K.name, params, hole: !!opts.hole, color: opts.color || '#e8483b', slot: 1,
      size, c: [opts.x == null ? 130 : opts.x, opts.y == null ? 130 : opts.y, size[2] / 2], rot: I3()
    };
  }
  function base(o) {
    if (o.kind === 'group' || o.kind === 'mesh') return o.base;
    return baseFor(o.kind, o.params).tris;
  }
  function worldTris(o) {
    const b = base(o);
    if (!b) return new Float32Array(0);
    const R = o.rot, s = o.size, c = o.c, flip = det3(R) < 0;
    const out = new Float32Array(b.length);
    for (let i = 0; i < b.length; i += 3) {
      const x = b[i] * s[0], y = b[i + 1] * s[1], z = b[i + 2] * s[2];
      out[i] = R[0] * x + R[1] * y + R[2] * z + c[0];
      out[i + 1] = R[3] * x + R[4] * y + R[5] * z + c[1];
      out[i + 2] = R[6] * x + R[7] * y + R[8] * z + c[2];
    }
    if (flip) flipAll(out);
    return out;
  }
  function worldBox(o) {
    // Ecken des lokalen Quaders → schnell und ausreichend genau
    const t = worldTris(o);
    return bboxOf(t);
  }

  /* Gruppieren: Körper vereinigen, Löcher abziehen */
  function group(objs) {
    const solids = objs.filter(o => !o.hole), holes = objs.filter(o => o.hole);
    let res;
    if (solids.length) {
      res = unionAll(solids.map(worldTris));
      if (holes.length) res = subtract(res, unionAll(holes.map(worldTris)));
    } else res = unionAll(holes.map(worldTris));
    if (!res.length) return null;
    const { mn, mx } = bboxOf(res);
    const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.max(v, 1e-6));
    const c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    const b = new Float32Array(res.length);
    for (let i = 0; i < res.length; i += 3) for (let k = 0; k < 3; k++) b[i + k] = (res[i + k] - c[k]) / ext[k];
    // Farbe: vom grössten Körper
    let col = (solids[0] || holes[0]).color, best = -1, slot = (solids[0] || holes[0]).slot || 1;
    for (const s of solids) { const v = s.size[0] * s.size[1] * s.size[2]; if (v > best) { best = v; col = s.color; slot = s.slot || 1; } }
    return {
      id: newId(), kind: 'group', name: 'Gruppe', params: {}, hole: solids.length === 0, color: col, slot,
      size: ext, c, rot: I3(), base: b, children: objs.map(cloneObj), g0: { c: c.slice(), size: ext.slice() }
    };
  }
  /* Gruppe auflösen: Änderungen an der Gruppe auf die Teile übertragen */
  function ungroup(g) {
    const S = [g.size[0] / g.g0.size[0], g.size[1] / g.g0.size[1], g.size[2] / g.g0.size[2]];
    const R = g.rot;
    return g.children.map(ch => {
      const o = cloneObj(ch); o.id = newId();
      const rel = sub(ch.c, g.g0.c);
      const scaled = [rel[0] * S[0], rel[1] * S[1], rel[2] * S[2]];
      const w = m3v(R, scaled);
      o.c = [g.c[0] + w[0], g.c[1] + w[1], g.c[2] + w[2]];
      const f = [0, 1, 2].map(i => Math.hypot(S[0] * ch.rot[i], S[1] * ch.rot[3 + i], S[2] * ch.rot[6 + i]));
      o.size = ch.size.map((v, i) => v * f[i]);
      o.rot = cleanRot(m3mul(R, ch.rot));
      return o;
    });
  }

  function cloneObj(o) {
    const c = { id: o.id, kind: o.kind, name: o.name, params: Object.assign({}, o.params), hole: o.hole, color: o.color, slot: o.slot || 1, size: o.size.slice(), c: o.c.slice(), rot: o.rot.slice() };
    if (o.base) c.base = o.base;
    if (o.children) c.children = o.children.map(cloneObj);
    if (o.g0) c.g0 = { c: o.g0.c.slice(), size: o.g0.size.slice() };
    return c;
  }
  /* Für Datei: Gruppen ohne Netz (wird beim Laden neu berechnet), importierte Netze als Zahlen */
  function serialize(o) {
    const c = { id: o.id, kind: o.kind, name: o.name, params: o.params, hole: o.hole, color: o.color, slot: o.slot || 1, size: o.size.map(r4), c: o.c.map(r4), rot: o.rot.map(r6) };
    if (o.kind === 'mesh') c.mesh = Array.from(o.base, r4);
    if (o.children) { c.children = o.children.map(serialize); c.g0 = { c: o.g0.c.map(r4), size: o.g0.size.map(r4) }; }
    return c;
  }
  function deserialize(d) {
    const o = { id: d.id, kind: d.kind, name: d.name, params: d.params || {}, hole: !!d.hole, color: d.color || '#e8483b', slot: d.slot || 1, size: d.size, c: d.c, rot: d.rot || I3() };
    bumpId(d.id);
    if (d.kind === 'mesh') o.base = new Float32Array(d.mesh || []);
    if (d.children) {
      o.children = d.children.map(deserialize);
      o.g0 = d.g0;
      const g = group(o.children);
      o.base = g ? g.base : new Float32Array(0);
    }
    if (o.kind !== 'group' && o.kind !== 'mesh' && !KINDS[o.kind]) o.kind = 'box';
    return o;
  }
  const r4 = (v) => Math.round(v * 1e4) / 1e4, r6 = (v) => Math.round(v * 1e6) / 1e6;

  function fromMesh(tris, name) {
    const { mn, mx } = bboxOf(tris);
    const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.max(v, 1e-6));
    const b = new Float32Array(tris.length);
    for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) b[i + k] = (tris[i + k] - (mn[k] + mx[k]) / 2) / ext[k];
    if (signedVolume(b) < 0) flipAll(b);
    return { id: newId(), kind: 'mesh', name: name || 'Import', params: {}, hole: false, color: '#3a8dde', slot: 1, size: ext, c: [130, 130, ext[2] / 2], rot: I3(), base: b };
  }

  function stlBinary(tris) {
    const n = tris.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
    const head = 'AL3Dprint STL';
    for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, n, true);
    let o = 84;
    for (let t = 0; t < n; t++) {
      const b = t * 9;
      const nn = cross(sub([tris[b + 3], tris[b + 4], tris[b + 5]], [tris[b], tris[b + 1], tris[b + 2]]), sub([tris[b + 6], tris[b + 7], tris[b + 8]], [tris[b], tris[b + 1], tris[b + 2]]));
      const l = len(nn) || 1;
      dv.setFloat32(o, nn[0] / l, true); dv.setFloat32(o + 4, nn[1] / l, true); dv.setFloat32(o + 8, nn[2] / l, true); o += 12;
      for (let k = 0; k < 9; k++) { dv.setFloat32(o, tris[b + k], true); o += 4; }
      o += 2;
    }
    return buf;
  }

  return {
    KINDS, drawStrokes, SCRIBBLE_MM, scribbleBounds, create, base, worldTris, worldBox, group, ungroup, cloneObj, serialize, deserialize, fromMesh, stlBinary,
    baseFor, defaults, newId, bumpId, union, subtract, unionAll, signedVolume, bboxOf,
    m3mul, m3v, m3T, det3, rotAxis, cleanRot, I3, sub, dot, cross, len
  };
})();
if (typeof module !== 'undefined') module.exports = CadCore;
