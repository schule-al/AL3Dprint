/* Schnelltests für Slicing-Engine und CAD-Kern (Node.js, ohne Browser)
   Aufruf: node tests/run.js */
const path = require('path');
const E = require(path.join(__dirname, '../src/engine.js'));
const Shapes = require(path.join(__dirname, '../src/shapes.js'));
const C = require(path.join(__dirname, '../src/cad-core.js'));

let fails = 0;
function check(name, ok, info) { console.log((ok ? 'OK    ' : 'FEHLER') + '  ' + name + (info ? '  (' + info + ')' : '')); if (!ok) fails++; }
function place(arr) {
  let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9;
  for (let i = 0; i < arr.length; i += 3) { mnx = Math.min(mnx, arr[i]); mxx = Math.max(mxx, arr[i]); mny = Math.min(mny, arr[i + 1]); mxy = Math.max(mxy, arr[i + 1]); mnz = Math.min(mnz, arr[i + 2]); }
  const f = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i += 3) { f[i] = arr[i] - (mnx + mxx) / 2 + 130; f[i + 1] = arr[i + 1] - (mny + mxy) / 2 + 130; f[i + 2] = arr[i + 2] - mnz; }
  return f;
}
const base = { quality: 'normal', infill: 'mittel', support: 1, brim: false, pattern: 'linien' };
const supportSegs = (r) => { let n = 0; for (const t of r.preview.type) if (t === 5 || t === 6) n++; return n; };

// 1) Würfel: kein Support, plausibles Gewicht, beide Drucker
const cube = place(Shapes.list.wuerfel.make());
for (const printer of ['k2', 'i7']) {
  const r = E.sliceModel(cube, Object.assign({ printer }, base));
  check('Würfel ' + printer + ': 100 Schichten', r.stats.layers === 100, r.stats.layers);
  check('Würfel ' + printer + ': kein Support', supportSegs(r) === 0);
  check('Würfel ' + printer + ': Gewicht 2–5 g', r.stats.grams > 2 && r.stats.grams < 5, r.stats.grams.toFixed(2) + ' g');
  const g = r.main;
  check('Würfel ' + printer + ': START_PRINT und END_PRINT', g.includes('START_PRINT') && g.includes('END_PRINT'));
  check('Würfel ' + printer + ': keine negative Z-Höhe', !/G1 [^\n]*Z-\d/.test(g));
}
// 2) Brücke braucht Support, eigene Stütze wirkt auch ohne Auto-Support
const bridge = place(Shapes.list.bruecke.make());
check('Brücke: Support wird erzeugt', supportSegs(E.sliceModel(bridge, Object.assign({ printer: 'k2' }, base))) > 0);
check('Brücke: ohne Support keiner', supportSegs(E.sliceModel(bridge, Object.assign({ printer: 'k2' }, base, { support: 0 }))) === 0);
check('Brücke: eigene Stütze', supportSegs(E.sliceModel(bridge, Object.assign({ printer: 'k2' }, base, { support: 0, manual: [{ x: 130, y: 130, z: 18, r: 3 }] }))) > 0);
const rb = E.sliceModel(bridge, Object.assign({ printer: 'i7' }, base, { supportBrim: true }));
let brim0 = 0; for (let s = rb.preview.off[0]; s < rb.preview.off[1]; s++) if (rb.preview.type[s] === 0) brim0++;
check('Brücke: Haftrand für Stützen', brim0 > 0);
// 3) Überhang-Test: 30° ohne, 70° mit Support
const ovh = Shapes.list.test.make(); const t = new Float32Array(ovh.length);
for (let i = 0; i < ovh.length; i += 3) { t[i] = ovh[i] + 100; t[i + 1] = ovh[i + 1] + 120; t[i + 2] = ovh[i + 2]; }
const fins = (mode) => { const r = E.sliceModel(t, Object.assign({ printer: 'k2' }, base, { support: mode })); const b = [0, 0, 0]; for (let s = 0; s < r.preview.type.length; s++) if (r.preview.type[s] >= 5) { const x = (r.preview.seg[s * 4] + r.preview.seg[s * 4 + 2]) / 2 - 100; b[x < 14 ? 0 : x < 36 ? 1 : 2]++; } return b; };
const red = fins(1), all = fins(2);
check('Überhang 30°: nie Support', red[0] === 0 && all[0] === 0);
check('Überhang 50°: nur bei «Rot + Gelb»', red[1] === 0 && all[1] > 0);
check('Überhang 70°: immer Support', red[2] > 0 && all[2] > 0);
// 4) Füllmuster
for (const p of ['linien', 'gitter', 'dreiecke', 'waben']) {
  const r = E.sliceModel(cube, Object.assign({ printer: 'k2' }, base, { pattern: p }));
  check('Füllmuster ' + p, r.stats.grams > 2 && r.main.includes('sparse_infill_pattern'), r.stats.grams.toFixed(2) + ' g');
}
// 5) CAD: Würfel minus Zylinder-Loch
const box = C.create('box'); const hole = C.create('cyl', { hole: true, size: [10, 10, 30] }); hole.c = [130, 130, 10];
const grp = C.group([box, hole]);
const vol = C.signedVolume(C.worldTris(grp)), exp = 8000 - Math.PI * 25 * 20;
check('CAD: Loch wird ausgeschnitten', Math.abs(vol - exp) / exp < 0.02, vol.toFixed(0) + ' mm³');
for (const k of Object.keys(C.KINDS)) { if (k === 'text') continue; check('CAD-Form ' + k + ' ist geschlossen', C.signedVolume(C.baseFor(k, C.defaults(k)).tris) > 0); }
// 6) Mehrfarbig
const a = C.create('box'), b = C.create('box', { size: [10, 10, 5] }); b.c = [130, 130, 22.5];
const pa = C.worldTris(a), pb = C.worldTris(b), both = new Float32Array(pa.length + pb.length); both.set(pa); both.set(pb, pa.length);
for (const printer of ['k2', 'i7']) {
  const r = E.sliceModel(both, Object.assign({ printer }, base, { parts: [{ slot: 1, tris: pa }, { slot: 2, tris: pb }] }));
  check('Mehrfarbig ' + printer + ': 2 Filamente, 1 Wechsel', r.stats.tools === 2 && r.stats.toolchanges === 1, r.stats.toolchanges + ' Wechsel');
  check('Mehrfarbig ' + printer + ': Befehl T1', /\nT1\n/.test(r.main));
}

console.log(fails ? '\n' + fails + ' Test(s) fehlgeschlagen.' : '\nAlle Tests bestanden.');
process.exit(fails ? 1 : 0);
