/* Beispiel-Objekte (als Dreiecksliste, Aussenseite gegen den Uhrzeigersinn) */
const Shapes = (function () {
  function quad(out, a, b, c, d) { out.push(...a, ...b, ...c, ...a, ...c, ...d); }
  /* Quader aus 8 Ecken: unten p0..p3 (CCW von oben), oben p4..p7 */
  function hexa(out, p, noBottom) {
    if (!noBottom) quad(out, p[0], p[3], p[2], p[1]); // unten (Normale -z)
    quad(out, p[4], p[5], p[6], p[7]); // oben
    quad(out, p[0], p[1], p[5], p[4]);
    quad(out, p[1], p[2], p[6], p[5]);
    quad(out, p[2], p[3], p[7], p[6]);
    quad(out, p[3], p[0], p[4], p[7]);
  }
  function box(out, x0, y0, z0, x1, y1, z1) {
    hexa(out, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
  }
  function cylinder(out, cx, cy, z0, z1, r, n) {
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n;
      const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
      out.push(cx, cy, z1, p0[0], p0[1], z1, p1[0], p1[1], z1);
      out.push(cx, cy, z0, p1[0], p1[1], z0, p0[0], p0[1], z0);
      quad(out, [p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1]);
    }
  }
  /* Kegelstumpf (unten r0, oben r1) */
  function frustum(out, cx, cy, z0, z1, r0, r1, n) {
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      out.push(cx, cy, z1, cx + r1 * c0, cy + r1 * s0, z1, cx + r1 * c1, cy + r1 * s1, z1);
      out.push(cx, cy, z0, cx + r0 * c1, cy + r0 * s1, z0, cx + r0 * c0, cy + r0 * s0, z0);
      quad(out, [cx + r0 * c0, cy + r0 * s0, z0], [cx + r0 * c1, cy + r0 * s1, z0], [cx + r1 * c1, cy + r1 * s1, z1], [cx + r1 * c0, cy + r1 * s0, z1]);
    }
  }

  /* Drehkörper aus einem Profil (r, z), von unten Mitte bis oben Mitte */
  function lathe(out, cx, cy, prof, n) {
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      for (let q = 0; q + 1 < prof.length; q++) {
        const [r0, z0] = prof[q], [r1, z1] = prof[q + 1];
        const A = [cx + r0 * c0, cy + r0 * s0, z0], B = [cx + r0 * c1, cy + r0 * s1, z0];
        const C = [cx + r1 * c1, cy + r1 * s1, z1], D = [cx + r1 * c0, cy + r1 * s0, z1];
        if (r0 < 1e-9) out.push(...A, ...C, ...D);
        else if (r1 < 1e-9) out.push(...A, ...B, ...C);
        else quad(out, A, B, C, D);
      }
    }
  }

  const list = {
    wuerfel: {
      name: 'Würfel 20 mm', hint: 'Keine Überhänge – druckt ohne Support.',
      make() { const o = []; box(o, 0, 0, 0, 20, 20, 20); return o; }
    },
    bruecke: {
      name: 'Brücke', hint: 'Die Unterseite der Brücke hängt in der Luft.',
      make() { const o = []; box(o, 0, 0, 0, 8, 12, 18); box(o, 36, 0, 0, 44, 12, 18); box(o, 0, 0, 18, 44, 12, 24); return o; }
    },
    pilz: {
      name: 'Pilz', hint: 'Der Hut ist breiter als der Stiel.',
      make() { const o = []; lathe(o, 0, 0, [[0, 0], [5, 0], [5, 16], [16, 16], [16, 18], [13, 22], [8, 25], [0, 26.5]], 48); return o; }
    },
    test: {
      name: 'Überhang-Test', hint: 'Drei Schrägen: 30°, 50° und 70° von der Senkrechten.',
      make() {
        const o = [];
        box(o, 0, 0, 0, 46, 14, 3);
        const fins = [[1, 30], [16, 50], [36, 70]];
        for (const [x, deg] of fins) {
          const hgt = 10, w = 6, dx = Math.tan(deg * Math.PI / 180) * hgt;
          const z0 = 3, z1 = 3 + hgt;
          hexa(o, [[x, 4, z0], [x + w, 4, z0], [x + w, 10, z0], [x, 10, z0],
            [x + dx, 4, z1], [x + w + dx, 4, z1], [x + w + dx, 10, z1], [x + dx, 10, z1]], true);
        }
        return o;
      }
    },
    t: {
      name: 'Buchstabe T', hint: 'Die Arme des T stehen weit hinaus.',
      make() { const o = []; box(o, 14, 0, 0, 22, 8, 26); box(o, 0, 0, 26, 36, 8, 34); return o; }
    }
  };
  return { list };
})();
if (typeof module !== 'undefined') module.exports = Shapes;
