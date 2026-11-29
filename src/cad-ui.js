/* =====================================================================
   Schul-CAD · Oberfläche
   ===================================================================== */
const SchulCAD = (function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const C = CadCore;
  const PLANE = 260, PC = 130;               // Arbeitsebene = Druckbett, Mitte bei 130/130
  const COLORS = ['#e8483b', '#f28c28', '#f7c948', '#3cb371', '#2bb5a8', '#3a8dde', '#3949ab', '#8e5bd1', '#e66ba8', '#8d6e63', '#9aa3ad', '#f4f4f4', '#333840'];

  const st = {
    objs: [], sel: new Set(), grid: 1, name: 'Mein Projekt',
    hist: [], fut: [], clip: null, dirty: true,
    magnet: true, dims: true, coin: false, measures: []
  };
  let measureMode = false, measureA = null, measureHover = null, hoverObj = null, guides = [];

  /* ---------------- Historie ---------------- */
  function snap() { return st.objs.map(C.cloneObj); }
  function commit() {
    st.hist.push(snap()); if (st.hist.length > 80) st.hist.shift(); st.fut = [];
    autosave(); refresh();
  }
  /* Vor einer Änderung aufrufen: Zustand merken */
  let pending = null;
  function begin() { pending = snap(); }
  function end() {
    if (!pending) return;
    st.hist.push(pending); if (st.hist.length > 80) st.hist.shift(); st.fut = []; pending = null;
    autosave(); refresh();
  }
  function undo() { if (!st.hist.length) return toast('Nichts mehr rückgängig zu machen.'); st.fut.push(snap()); st.objs = st.hist.pop(); fixSel(); meshAll(); refresh(); autosave(); }
  function redo() { if (!st.fut.length) return; st.hist.push(snap()); st.objs = st.fut.pop(); fixSel(); meshAll(); refresh(); autosave(); }
  function fixSel() { const ids = new Set(st.objs.map(o => o.id)); for (const id of [...st.sel]) if (!ids.has(id)) st.sel.delete(id); }

  /* ---------------- Speichern ---------------- */
  let saveT = 0;
  function autosave() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem('schulcad-autosave', JSON.stringify(projectData())); } catch (e) { /* kein Platz */ } }, 400);
  }
  function projectData() { const w = SchulSettings.session(); return { type: 'schulcad', version: 1, name: st.name, kid: w ? w.kid : '', grid: st.grid, objs: st.objs.map(C.serialize) }; }
  function loadProject(d) {
    if (!d || d.type !== 'schulcad') throw new Error('kein Projekt');
    st.objs = (d.objs || []).map(C.deserialize); st.name = d.name || 'Mein Projekt'; st.grid = d.grid || 1;
    $('cName').value = st.name; $('cGrid').value = String(st.grid);
    st.sel.clear(); st.hist = []; st.fut = []; meshAll(); refresh(); fitAll();
  }

  /* ---------------- Hilfen ---------------- */
  const sel = () => st.objs.filter(o => st.sel.has(o.id));
  const snapV = (v) => Math.round(v / st.grid) * st.grid;
  const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString('de-CH');
  function box(o) { if (!o._box) o._box = C.bboxOf(o._tris || (o._tris = C.worldTris(o))); return o._box; }
  function invalidate(o) { o._tris = null; o._box = null; o._vbo = null; }
  function meshAll() { st.objs.forEach(invalidate); }
  function selBox(list) {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const o of list) { const b = box(o); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], b.mn[k]); mx[k] = Math.max(mx[k], b.mx[k]); } }
    return { mn, mx };
  }
  let toastT = 0;
  function toast(msg) { const t = $('cToast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4200); }

  /* ---------------- WebGL ---------------- */
  const cv = $('cgl'), ov = $('cov'), octx = ov.getContext('2d');
  const gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: false });
  function sh(t, s) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }
  function prog(v, f) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); return p; }
  const pMesh = prog('attribute vec3 aP;attribute vec3 aN;uniform mat4 uM;uniform mat4 uW;varying vec3 vN;void main(){gl_Position=uM*uW*vec4(aP,1.0);vN=aN;}',
    'precision mediump float;varying vec3 vN;uniform vec4 uC;uniform float uL;void main(){vec3 n=normalize(vN);float d=max(dot(n,normalize(vec3(0.35,-0.5,0.8))),0.0);float d2=max(dot(n,normalize(vec3(-0.6,0.6,-0.1))),0.0);float l=mix(1.0,0.42+0.5*d+0.2*d2,uL);gl_FragColor=vec4(uC.rgb*l,uC.a);}');
  const pLine = prog('attribute vec3 aP;uniform mat4 uM;void main(){gl_Position=uM*vec4(aP,1.0);}', 'precision mediump float;uniform vec4 uC;void main(){gl_FragColor=uC;}');
  const LM = { aP: gl.getAttribLocation(pMesh, 'aP'), aN: gl.getAttribLocation(pMesh, 'aN'), uM: gl.getUniformLocation(pMesh, 'uM'), uW: gl.getUniformLocation(pMesh, 'uW'), uC: gl.getUniformLocation(pMesh, 'uC'), uL: gl.getUniformLocation(pMesh, 'uL') };
  const LL = { aP: gl.getAttribLocation(pLine, 'aP'), uM: gl.getUniformLocation(pLine, 'uM'), uC: gl.getUniformLocation(pLine, 'uC') };
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const FLAT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 1]);

  const bufPlane = gl.createBuffer(), bufMinor = gl.createBuffer(), bufMajor = gl.createBuffer(), bufTmp = gl.createBuffer();
  let nMinor = 0, nMajor = 0;
  (function buildPlane() {
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPlane);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 0, 0, 1, PLANE, 0, 0, 0, 0, 1, PLANE, PLANE, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, PLANE, PLANE, 0, 0, 0, 1, 0, PLANE, 0, 0, 0, 1]), gl.STATIC_DRAW);
    const mi = [], ma = [];
    for (let v = 0; v <= PLANE; v += 1) { const a = v % 10 === 0 ? ma : mi; a.push(v, 0, 0.02, v, PLANE, 0.02, 0, v, 0.02, PLANE, v, 0.02); }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMinor); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mi), gl.STATIC_DRAW); nMinor = mi.length / 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMajor); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ma), gl.STATIC_DRAW); nMajor = ma.length / 3;
  })();

  function vbo(o) {
    if (o._vbo) return o._vbo;
    const t = o._tris || (o._tris = C.worldTris(o));
    const n = t.length / 9, d = new Float32Array(n * 18);
    for (let i = 0; i < n; i++) {
      const b = i * 9;
      const ux = t[b + 3] - t[b], uy = t[b + 4] - t[b + 1], uz = t[b + 5] - t[b + 2], vx = t[b + 6] - t[b], vy = t[b + 7] - t[b + 1], vz = t[b + 8] - t[b + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) { const o2 = i * 18 + k * 6; d[o2] = t[b + k * 3]; d[o2 + 1] = t[b + k * 3 + 1]; d[o2 + 2] = t[b + k * 3 + 2]; d[o2 + 3] = nx; d[o2 + 4] = ny; d[o2 + 5] = nz; }
    }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    if (o._oldbuf) gl.deleteBuffer(o._oldbuf);
    o._vbo = { buf, n: n * 3 }; o._oldbuf = buf;
    return o._vbo;
  }
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  /* Kamera */
  const cam = { t: [PC, PC, 0], d: 300, yaw: -Math.PI / 2 + 0.6, pitch: 0.62 };
  let VP = null, IVP = null;
  function eye() { return [cam.t[0] + cam.d * Math.cos(cam.pitch) * Math.cos(cam.yaw), cam.t[1] + cam.d * Math.cos(cam.pitch) * Math.sin(cam.yaw), cam.t[2] + cam.d * Math.sin(cam.pitch)]; }
  function persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2), o = new Float32Array(16); o[0] = t / a; o[5] = t; o[10] = (fa + n) / (n - fa); o[11] = -1; o[14] = 2 * fa * n / (n - fa); return o; }
  function look(e, c) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = -zy, xy = zx, xz = 0; l = Math.hypot(xx, xy) || 1; xx /= l; xy /= l;
    if (Math.abs(zz) > 0.999) { xx = 1; xy = 0; }
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
  function inv(m) {
    const a = m, o = new Float32Array(16);
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; if (!det) return o; det = 1 / det;
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * det; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * det; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * det; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * det;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * det; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * det; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * det; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * det;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * det; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * det; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * det; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * det;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * det; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * det; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * det; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * det;
    return o;
  }
  function project(p) {
    const m = VP, x = p[0], y = p[1], z = p[2];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0) return null;
    return [(cx / cw * 0.5 + 0.5) * cv.width, (1 - (cy / cw * 0.5 + 0.5)) * cv.height];
  }
  function ray(clientX, clientY) {
    const r = cv.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((clientY - r.top) / r.height) * 2;
    const un = (z) => { const m = IVP; const w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; };
    const o = un(-1), f = un(1);
    return { o, d: C.sub(f, o) };
  }
  function rayPlaneZ(R, z) { if (Math.abs(R.d[2]) < 1e-9) return null; const t = (z - R.o[2]) / R.d[2]; if (t < 0) return null; return [R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t, z]; }
  function rayPlane(R, p0, n) { const den = C.dot(n, R.d); if (Math.abs(den) < 1e-9) return null; const t = C.dot(n, C.sub(p0, R.o)) / den; return [R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t, R.o[2] + R.d[2] * t]; }
  /* Abstand entlang einer Linie (p0 + s*d), der dem Mausstrahl am nächsten ist */
  function rayLineParam(R, p0, d) {
    const w0 = C.sub(R.o, p0), a = C.dot(R.d, R.d), b = C.dot(R.d, d), c = C.dot(d, d), dd = C.dot(R.d, w0), e = C.dot(d, w0);
    const den = a * c - b * b; if (Math.abs(den) < 1e-12) return 0;
    return (a * e - b * dd) / den;
  }
  function pickObj(clientX, clientY, exclude) {
    const R = ray(clientX, clientY); let best = Infinity, hit = null, hp = null, hn = null;
    for (const o of st.objs) {
      if (exclude && exclude.has(o.id)) continue;
      const b = box(o);
      // grober Test mit dem Quader
      const t = o._tris;
      for (let i = 0; i < t.length; i += 9) {
        const e1 = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]], e2 = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]];
        const p = C.cross(R.d, e2), det = C.dot(e1, p); if (Math.abs(det) < 1e-12) continue;
        const iv = 1 / det, tv = [R.o[0] - t[i], R.o[1] - t[i + 1], R.o[2] - t[i + 2]];
        const u = C.dot(tv, p) * iv; if (u < 0 || u > 1) continue;
        const q = C.cross(tv, e1), v = C.dot(R.d, q) * iv; if (v < 0 || u + v > 1) continue;
        const tt = C.dot(e2, q) * iv; if (tt > 0 && tt < best) { best = tt; hit = o; hn = C.cross(e1, e2); }
      }
      void b;
    }
    if (hit) hp = [R.o[0] + R.d[0] * best, R.o[1] + R.d[1] * best, R.o[2] + R.d[2] * best];
    if (hn) { const l = C.len(hn) || 1; hn = [hn[0] / l, hn[1] / l, hn[2] / l]; }
    return hit ? { o: hit, p: hp, n: hn } : null;
  }

  function theme() {
    const hc = typeof SchulSettings !== 'undefined' && SchulSettings.isHigh();
    const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (hc) return { bg: [1, 1, 1], plane: [1, 1, 1], minor: [0.75, 0.75, 0.75, 1], major: [0, 0, 0, 1], sel: [0, 0.2, 0.9, 1], hole: [0.3, 0.3, 0.3, 0.55] };
    if (dark) return { bg: [0.07, 0.09, 0.12], plane: [0.12, 0.19, 0.26], minor: [0.17, 0.26, 0.34, 1], major: [0.27, 0.42, 0.55, 1], sel: [0.35, 0.65, 1, 1], hole: [0.62, 0.68, 0.75, 0.42] };
    return { bg: [0.95, 0.97, 0.98], plane: [0.82, 0.91, 0.96], minor: [0.73, 0.84, 0.92, 1], major: [0.52, 0.70, 0.83, 1], sel: [0.12, 0.48, 0.88, 1], hole: [0.55, 0.6, 0.66, 0.45] };
  }

  let queued = false;
  function draw() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } }
  function render() {
    if ($('cadView').hidden) return;
    const W = cv.width, H = cv.height, th = theme();
    gl.viewport(0, 0, W, H);
    gl.clearColor(th.bg[0], th.bg[1], th.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    const e = eye();
    VP = mul(persp(0.7, W / H, Math.max(0.5, cam.d * 0.01), cam.d * 8 + 2000), look(e, cam.t)); IVP = inv(VP);

    // Ebene
    gl.useProgram(pMesh);
    gl.uniformMatrix4fv(LM.uM, false, VP); gl.uniformMatrix4fv(LM.uW, false, ID);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPlane);
    gl.enableVertexAttribArray(LM.aP); gl.vertexAttribPointer(LM.aP, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(LM.aN); gl.vertexAttribPointer(LM.aN, 3, gl.FLOAT, false, 24, 12);
    gl.uniform4f(LM.uC, th.plane[0], th.plane[1], th.plane[2], 1); gl.uniform1f(LM.uL, 0);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disableVertexAttribArray(LM.aN);
    gl.useProgram(pLine); gl.uniformMatrix4fv(LL.uM, false, VP);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMinor); gl.enableVertexAttribArray(LL.aP); gl.vertexAttribPointer(LL.aP, 3, gl.FLOAT, false, 12, 0);
    if (cam.d < 420) { gl.uniform4fv(LL.uC, th.minor); gl.drawArrays(gl.LINES, 0, nMinor); }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMajor); gl.vertexAttribPointer(LL.aP, 3, gl.FLOAT, false, 12, 0);
    gl.uniform4fv(LL.uC, th.major); gl.drawArrays(gl.LINES, 0, nMajor);

    // Schatten
    gl.useProgram(pMesh); gl.uniformMatrix4fv(LM.uM, false, VP);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.uniformMatrix4fv(LM.uW, false, FLAT); gl.uniform1f(LM.uL, 0); gl.uniform4f(LM.uC, 0, 0.05, 0.15, 0.13);
    for (const o of st.objs) { if (o.hole) continue; const v = vbo(o); bindObj(v); gl.drawArrays(gl.TRIANGLES, 0, v.n); }
    gl.depthMask(true); gl.disable(gl.BLEND);

    // Körper
    gl.uniformMatrix4fv(LM.uW, false, ID); gl.uniform1f(LM.uL, 1);
    for (const o of st.objs) {
      if (o.hole) continue; const v = vbo(o); bindObj(v);
      const c = hex(displayColor(o)); gl.uniform4f(LM.uC, c[0], c[1], c[2], 1); gl.drawArrays(gl.TRIANGLES, 0, v.n);
    }
    // Löcher (durchsichtig)
    gl.enable(gl.BLEND); gl.depthMask(false);
    for (const o of st.objs) {
      if (!o.hole) continue; const v = vbo(o); bindObj(v);
      gl.uniform4f(LM.uC, th.hole[0], th.hole[1], th.hole[2], st.sel.has(o.id) ? th.hole[3] + 0.15 : th.hole[3]); gl.drawArrays(gl.TRIANGLES, 0, v.n);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(LM.aN);

    // Grössenvergleich: 1-Franken-Stück (wird nicht gedruckt)
    if (st.coin) {
      const cp = coinPos();
      if (!coinBuf.buf) { const t = C.baseFor('cyl', { sides: 48 }).tris; const n = t.length / 9, d = new Float32Array(n * 18); for (let i = 0; i < n; i++) { const b = i * 9; const u = [t[b + 3] - t[b], t[b + 4] - t[b + 1], t[b + 5] - t[b + 2]], v = [t[b + 6] - t[b], t[b + 7] - t[b + 1], t[b + 8] - t[b + 2]], nn = C.cross(u, v), l = C.len(nn) || 1; for (let k = 0; k < 3; k++) { const o2 = i * 18 + k * 6; d[o2] = t[b + k * 3]; d[o2 + 1] = t[b + k * 3 + 1]; d[o2 + 2] = t[b + k * 3 + 2]; d[o2 + 3] = nn[0] / l; d[o2 + 4] = nn[1] / l; d[o2 + 5] = nn[2] / l; } } coinBuf.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, coinBuf.buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); coinBuf.n = n * 3; }
      const M = new Float32Array([COIN.d, 0, 0, 0, 0, COIN.d, 0, 0, 0, 0, COIN.h, 0, cp[0], cp[1], COIN.h / 2, 1]);
      gl.useProgram(pMesh); gl.uniformMatrix4fv(LM.uM, false, VP); gl.uniformMatrix4fv(LM.uW, false, M); gl.uniform1f(LM.uL, 1);
      gl.uniform4f(LM.uC, 0.78, 0.78, 0.8, 1); bindObj(coinBuf); gl.drawArrays(gl.TRIANGLES, 0, coinBuf.n);
      gl.disableVertexAttribArray(LM.aN); gl.uniformMatrix4fv(LM.uW, false, ID);
    }
    // Auswahl-Rahmen
    gl.useProgram(pLine); gl.uniformMatrix4fv(LL.uM, false, VP); gl.uniform4fv(LL.uC, th.sel);
    gl.disable(gl.DEPTH_TEST);
    const lines = [];
    for (const o of sel()) {
      const P = corners(o);
      const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
      for (const [a, b] of E) lines.push(...P[a], ...P[b]);
    }
    if (lines.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, bufTmp); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(LL.aP); gl.vertexAttribPointer(LL.aP, 3, gl.FLOAT, false, 12, 0);
      gl.drawArrays(gl.LINES, 0, lines.length / 3);
    }
    gl.enable(gl.DEPTH_TEST);
    overlay();
  }
  function bindObj(v) {
    gl.bindBuffer(gl.ARRAY_BUFFER, v.buf);
    gl.enableVertexAttribArray(LM.aP); gl.vertexAttribPointer(LM.aP, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(LM.aN); gl.vertexAttribPointer(LM.aN, 3, gl.FLOAT, false, 24, 12);
  }
  function displayColor(o) {
    const S = typeof SchulSettings !== 'undefined' && SchulSettings.get();
    if (S && S.multicolor && st.showSlots) return S.slots[(o.slot || 1) - 1].color;
    return o.color;
  }
  /* Ecken des lokalen Quaders in Weltkoordinaten */
  function corners(o) {
    const out = [];
    for (const [x, y, z] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) out.push(local(o, [x * 0.5, y * 0.5, z * 0.5]));
    return out;
  }
  function local(o, l) { const w = C.m3v(o.rot, [l[0] * o.size[0], l[1] * o.size[1], l[2] * o.size[2]]); return [o.c[0] + w[0], o.c[1] + w[1], o.c[2] + w[2]]; }

  /* ---------------- Griffe ---------------- */
  let handles = [];
  function overlay() {
    const W = ov.width, H = ov.height, dpr = W / (ov.getBoundingClientRect().width || 1);
    octx.clearRect(0, 0, W, H);
    handles = [];
    const s = sel();
    const hc = typeof SchulSettings !== 'undefined' && SchulSettings.isHigh();
    if (s.length === 1) {
      const o = s[0];
      const hs = (hc ? 8 : 6) * dpr;
      const add = (type, l, extra) => { const p = project(local(o, l)); if (p) handles.push(Object.assign({ type, l, x: p[0], y: p[1] }, extra || {})); };
      for (const x of [-0.5, 0, 0.5]) for (const y of [-0.5, 0, 0.5]) { if (x === 0 && y === 0) continue; add('size', [x, y, -0.5]); }
      add('size', [0, 0, 0.5]);
      // Heben: über der Oberseite
      const top = project(local(o, [0, 0, 0.5]));
      if (top) handles.push({ type: 'lift', x: top[0], y: top[1] - 34 * dpr });
      // Drehen: rund um das Objekt auf dem Bildschirm
      const pts = corners(o).map(project).filter(Boolean);
      if (pts.length) {
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const minx = Math.min(...xs), maxx = Math.max(...xs), maxy = Math.max(...ys), midy = (Math.min(...ys) + maxy) / 2, midx = (minx + maxx) / 2;
        handles.push({ type: 'rot', axis: 2, x: midx, y: maxy + 30 * dpr });
        handles.push({ type: 'rot', axis: 0, x: maxx + 30 * dpr, y: midy });
        handles.push({ type: 'rot', axis: 1, x: minx - 30 * dpr, y: midy });
      }
      for (const h of handles) {
        const hot = hoverH === h || (drag && drag.h && drag.h.type === h.type && drag.h.axis === h.axis && (!h.l || (drag.h.l && drag.h.l.join() === h.l.join())));
        if (h.type === 'size') {
          octx.fillStyle = hot ? (hc ? '#000' : '#1d2733') : '#ffffff'; octx.strokeStyle = hc ? '#000' : '#1d2733'; octx.lineWidth = (hc ? 2.5 : 1.5) * dpr;
          octx.fillRect(h.x - hs, h.y - hs, hs * 2, hs * 2); octx.strokeRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
        } else if (h.type === 'lift') {
          octx.fillStyle = hot ? '#1f7ae0' : '#1d2733';
          octx.beginPath(); octx.moveTo(h.x, h.y - 11 * dpr); octx.lineTo(h.x - 8 * dpr, h.y + 7 * dpr); octx.lineTo(h.x + 8 * dpr, h.y + 7 * dpr); octx.closePath(); octx.fill();
        } else {
          const col = ['#d14343', '#2c9a4b', '#1f7ae0'][h.axis];
          octx.strokeStyle = col; octx.lineWidth = (hot ? 5 : 3.5) * dpr;
          octx.beginPath(); octx.arc(h.x, h.y, 10 * dpr, Math.PI * 0.15, Math.PI * 1.6); octx.stroke();
          const a = Math.PI * 1.6, ex = h.x + 10 * dpr * Math.cos(a), ey = h.y + 10 * dpr * Math.sin(a);
          octx.fillStyle = col; octx.beginPath(); octx.moveTo(ex + 6 * dpr, ey - 1 * dpr); octx.lineTo(ex - 3 * dpr, ey - 6 * dpr); octx.lineTo(ex - 2 * dpr, ey + 5 * dpr); octx.closePath(); octx.fill();
        }
      }
    }
    // Masslinien der Auswahl
    if (st.dims && s.length && !(drag && (drag.mode === 'orbit' || drag.mode === 'pan'))) drawDims(selBox(s), dpr, hc);
    // Hilfslinien des Magnets
    for (const g of guides) {
      const a = project(g.a), b = project(g.b); if (!a || !b) continue;
      octx.strokeStyle = '#e8483b'; octx.lineWidth = 1.5 * dpr; octx.setLineDash([5 * dpr, 4 * dpr]);
      octx.beginPath(); octx.moveTo(a[0], a[1]); octx.lineTo(b[0], b[1]); octx.stroke(); octx.setLineDash([]);
    }
    // Messungen
    for (const m of st.measures) drawMeasure(m.a, m.b, dpr, hc, false);
    if (measureMode && measureA && measureHover) drawMeasure(measureA, measureHover, dpr, hc, true);
    if (measureMode && measureHover) { const p = project(measureHover); if (p) { octx.fillStyle = '#e8483b'; octx.beginPath(); octx.arc(p[0], p[1], 5 * dpr, 0, Math.PI * 2); octx.fill(); } }
    // Name und Grösse beim Darüberfahren
    if (hoverObj && !drag && !st.sel.has(hoverObj.id) && !measureMode) {
      const b = box(hoverObj), p = project([(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, b.mx[2]]);
      if (p) pill(hoverObj.name + ': ' + fmt(b.mx[0] - b.mn[0]) + ' × ' + fmt(b.mx[1] - b.mn[1]) + ' × ' + fmt(b.mx[2] - b.mn[2]) + ' mm', p[0], p[1] - 22 * dpr, dpr, hc, true);
    }
    // Münze beschriften
    if (st.coin) { const cp = coinPos(), p = project([cp[0], cp[1], COIN.h]); if (p) pill('1 Franken · Ø 23,2 mm', p[0], p[1] - 24 * dpr, dpr, hc, true); }
    // Massstab
    scaleBar(dpr, hc);
    // Auswahlrahmen mit Shift
    if (drag && drag.mode === 'rect') {
      octx.strokeStyle = '#1f7ae0'; octx.lineWidth = 1.5 * dpr; octx.setLineDash([6 * dpr, 4 * dpr]);
      octx.strokeRect(drag.x0, drag.y0, drag.x1 - drag.x0, drag.y1 - drag.y0); octx.setLineDash([]);
      octx.fillStyle = 'rgba(31,122,224,.08)'; octx.fillRect(drag.x0, drag.y0, drag.x1 - drag.x0, drag.y1 - drag.y0);
    }
    // Masse beim Ziehen
    if (drag && drag.label) {
      octx.font = '600 ' + Math.round(13 * dpr) + 'px system-ui, sans-serif';
      const w = octx.measureText(drag.label).width + 14 * dpr;
      const x = drag.lx + 16 * dpr, y = drag.ly - 30 * dpr;
      octx.fillStyle = hc ? '#000' : 'rgba(29,39,51,.92)'; octx.fillRect(x, y, w, 24 * dpr);
      octx.fillStyle = hc ? '#ff0' : '#fff'; octx.textBaseline = 'middle'; octx.fillText(drag.label, x + 7 * dpr, y + 12 * dpr);
    }
  }
  function handleAt(clientX, clientY) {
    const r = cv.getBoundingClientRect(), dpr = cv.width / r.width;
    const x = (clientX - r.left) * dpr, y = (clientY - r.top) * dpr;
    let best = null, bd = 14 * dpr;
    for (const h of handles) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
    return best;
  }

  /* ---------------- Masse, Messen, Münze ---------------- */
  const COIN = { d: 23.2, h: 1.55 };
  const coinBuf = { buf: null, n: 0 };
  function coinPos() {
    if (!st.objs.length) return [PC + 30, PC - 30];
    const b = selBox(st.objs);
    return [b.mx[0] + 6 + COIN.d / 2, b.mn[1] + COIN.d / 2];
  }
  function pill(text, x, y, dpr, hc, center) {
    octx.font = '700 ' + Math.round((hc ? 15 : 12) * dpr) + 'px system-ui, sans-serif';
    const w = octx.measureText(text).width + 12 * dpr, h = (hc ? 24 : 20) * dpr;
    const x0 = center ? x - w / 2 : x;
    octx.fillStyle = hc ? '#000' : 'rgba(255,255,255,.95)'; octx.strokeStyle = hc ? '#ff0' : 'rgba(29,39,51,.35)'; octx.lineWidth = 1 * dpr;
    octx.beginPath(); if (octx.roundRect) octx.roundRect(x0, y - h / 2, w, h, 6 * dpr); else octx.rect(x0, y - h / 2, w, h); octx.fill(); octx.stroke();
    octx.fillStyle = hc ? '#ff0' : '#1d2733'; octx.textBaseline = 'middle'; octx.textAlign = 'left'; octx.fillText(text, x0 + 6 * dpr, y + 0.5 * dpr);
  }
  function dimLine(a, b, label, dpr, hc, col) {
    const p = project(a), q = project(b); if (!p || !q) return;
    octx.strokeStyle = col; octx.fillStyle = col; octx.lineWidth = (hc ? 2.5 : 1.6) * dpr;
    octx.beginPath(); octx.moveTo(p[0], p[1]); octx.lineTo(q[0], q[1]); octx.stroke();
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]), L = 7 * dpr;
    for (const [pt, s] of [[p, 1], [q, -1]]) {
      octx.beginPath(); octx.moveTo(pt[0], pt[1]);
      octx.lineTo(pt[0] + s * L * Math.cos(ang - 0.4), pt[1] + s * L * Math.sin(ang - 0.4));
      octx.lineTo(pt[0] + s * L * Math.cos(ang + 0.4), pt[1] + s * L * Math.sin(ang + 0.4)); octx.closePath(); octx.fill();
    }
    pill(label, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, dpr, hc, true);
  }
  /* Breite, Tiefe, Höhe als Masslinien am Auswahl-Quader */
  function drawDims(b, dpr, hc) {
    const off = Math.max(3, Math.min(12, cam.d * 0.025));
    const e = eye();
    const yF = e[1] < (b.mn[1] + b.mx[1]) / 2 ? b.mn[1] - off : b.mx[1] + off;   // Seite zur Kamera
    const xS = e[0] > (b.mn[0] + b.mx[0]) / 2 ? b.mx[0] + off : b.mn[0] - off;
    const z0 = b.mn[2];
    dimLine([b.mn[0], yF, z0], [b.mx[0], yF, z0], 'B ' + fmt(b.mx[0] - b.mn[0]) + ' mm', dpr, hc, hc ? '#000' : '#c0392b');
    dimLine([xS, b.mn[1], z0], [xS, b.mx[1], z0], 'T ' + fmt(b.mx[1] - b.mn[1]) + ' mm', dpr, hc, hc ? '#000' : '#23843f');
    dimLine([xS, yF, z0], [xS, yF, b.mx[2]], 'H ' + fmt(b.mx[2] - b.mn[2]) + ' mm', dpr, hc, hc ? '#000' : '#1f6fd0');
    if (z0 > 0.05) {
      const p = project([(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, 0]), q = project([(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, z0]);
      if (p && q) {
        octx.strokeStyle = hc ? '#000' : '#8e5bd1'; octx.lineWidth = 1.5 * dpr; octx.setLineDash([4 * dpr, 3 * dpr]);
        octx.beginPath(); octx.moveTo(p[0], p[1]); octx.lineTo(q[0], q[1]); octx.stroke(); octx.setLineDash([]);
        const ids = st.sel;
        const base = st.objs.find(o => { if (ids.has(o.id)) return false; const c = box(o); return Math.abs(c.mx[2] - z0) < 0.05 && c.mn[0] < b.mx[0] && c.mx[0] > b.mn[0] && c.mn[1] < b.mx[1] && c.mx[1] > b.mn[1]; });
        pill(base ? 'liegt auf ' + base.name + ' (' + fmt(z0) + ' mm hoch)' : 'schwebt ' + fmt(z0) + ' mm', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, dpr, hc, true);
      }
    }
  }
  function drawMeasure(a, b, dpr, hc, live) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    dimLine(a, b, fmt(d) + ' mm', dpr, hc, hc ? '#000' : (live ? '#e8483b' : '#d35400'));
    const q = project(b), p = project(a);
    if (p && q && !live) {
      const parts = [];
      if (Math.abs(b[0] - a[0]) > 0.05) parts.push('↔ ' + fmt(Math.abs(b[0] - a[0])));
      if (Math.abs(b[1] - a[1]) > 0.05) parts.push('↕ ' + fmt(Math.abs(b[1] - a[1])));
      if (Math.abs(b[2] - a[2]) > 0.05) parts.push('⇅ ' + fmt(Math.abs(b[2] - a[2])));
      if (parts.length > 1) pill(parts.join('  '), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 22 * dpr, dpr, hc, true);
    }
    for (const pt of [p, q]) if (pt) { octx.fillStyle = hc ? '#000' : '#d35400'; octx.beginPath(); octx.arc(pt[0], pt[1], 4 * dpr, 0, Math.PI * 2); octx.fill(); }
  }
  /* Massstab unten links: wie lang sind 10 mm auf dem Bildschirm */
  function scaleBar(dpr, hc) {
    const a = project(cam.t), b = project([cam.t[0] + 10, cam.t[1], cam.t[2]]), c = project([cam.t[0], cam.t[1] + 10, cam.t[2]]);
    if (!a || !b || !c) return;
    let px = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
    let mm = 10;
    while (px < 50 * dpr && mm < 100) { mm *= mm === 10 ? 2.5 : 2; px *= mm === 25 ? 2.5 : 2; }
    while (px > 160 * dpr && mm > 1) { mm /= 2; px /= 2; }
    const x = 70 * dpr, y = ov.height - 96 * dpr;
    octx.strokeStyle = hc ? '#000' : '#1d2733'; octx.lineWidth = 3 * dpr;
    octx.beginPath(); octx.moveTo(x, y - 6 * dpr); octx.lineTo(x, y); octx.lineTo(x + px, y); octx.lineTo(x + px, y - 6 * dpr); octx.stroke();
    octx.font = '700 ' + Math.round(12 * dpr) + 'px system-ui, sans-serif'; octx.fillStyle = hc ? '#000' : '#1d2733'; octx.textAlign = 'center'; octx.textBaseline = 'bottom';
    octx.fillText(fmt(mm) + ' mm (ungefähr)', x + px / 2, y - 8 * dpr); octx.textAlign = 'left';
  }
  /* Messpunkt: auf Objekt oder Ebene, rastet an Ecken und Kantenmitten ein */
  function measurePoint(e) {
    const r = cv.getBoundingClientRect(), dpr = cv.width / r.width, sx = (e.clientX - r.left) * dpr, sy = (e.clientY - r.top) * dpr;
    let best = null, bd = 14 * dpr;
    for (const o of st.objs) {
      const b = box(o), xs = [b.mn[0], (b.mn[0] + b.mx[0]) / 2, b.mx[0]], ys = [b.mn[1], (b.mn[1] + b.mx[1]) / 2, b.mx[1]], zs = [b.mn[2], b.mx[2]];
      for (const x of xs) for (const y of ys) for (const z of zs) { const p = project([x, y, z]); if (p) { const d = Math.hypot(p[0] - sx, p[1] - sy); if (d < bd) { bd = d; best = [x, y, z]; } } }
    }
    if (best) return best;
    const hit = pickObj(e.clientX, e.clientY);
    if (hit) return hit.p.map(v => Math.round(v * 10) / 10);
    const p = rayPlaneZ(ray(e.clientX, e.clientY), 0);
    return p ? [snapV(p[0]), snapV(p[1]), 0] : null;
  }
  function setMeasure(on) {
    measureMode = on; measureA = null; measureHover = null;
    $('cMeasure').classList.toggle('on', on); $('cMeasure').setAttribute('aria-pressed', on);
    $('cMeasureClear').hidden = !st.measures.length && !on;
    if (on) toast('Messen: Klicke auf zwei Punkte. Ecken und Kantenmitten rasten ein. Esc beendet das Messen.');
    hint(); draw();
  }
  /* Magnet: an Kanten anderer Formen einrasten */
  function magnetSnap(list, ddx, ddy) {
    guides = [];
    if (!st.magnet) return [ddx, ddy];
    const ids = new Set(list.map(s => s.o.id));
    const others = st.objs.filter(o => !ids.has(o.id)); if (!others.length) return [ddx, ddy];
    const mb = selBox(list.map(s => s.o));
    const thr = Math.max(0.8, cam.d * 0.006);
    const res = [ddx, ddy];
    for (const ax of [0, 1]) {
      const mine = [mb.mn[ax], (mb.mn[ax] + mb.mx[ax]) / 2, mb.mx[ax]];
      let bestD = thr, corr = 0, line = null;
      for (const o of others) {
        const b = box(o), theirs = [b.mn[ax], (b.mn[ax] + b.mx[ax]) / 2, b.mx[ax]];
        for (const m of mine) for (const t of theirs) {
          const d = t - m; if (Math.abs(d) < bestD) { bestD = Math.abs(d); corr = d; line = { v: t, b }; }
        }
      }
      if (line) {
        res[ax] += corr;
        const o2 = 1 - ax, lo = Math.min(mb.mn[o2], line.b.mn[o2]) - 5, hi = Math.max(mb.mx[o2], line.b.mx[o2]) + 5;
        guides.push(ax === 0 ? { a: [line.v, lo, 0.1], b: [line.v, hi, 0.1] } : { a: [lo, line.v, 0.1], b: [hi, line.v, 0.1] });
      }
    }
    return res;
  }

  /* ---------------- Maus ---------------- */
  let drag = null, hoverH = null;
  const ptrs = new Map();
  function screenXY(e) { const r = cv.getBoundingClientRect(), dpr = cv.width / r.width; return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; }
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    Tips.hide(); closePops();
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), cd: cam.d }; return; }
    const [sx, sy] = screenXY(e);
    if (e.button === 2 || e.button === 1) { drag = { mode: 'pan', x: e.clientX, y: e.clientY }; return; }
    if (measureMode && e.button === 0) {
      const p = measurePoint(e); if (!p) return;
      if (!measureA) measureA = p;
      else { st.measures.push({ a: measureA, b: p }); measureA = null; $('cMeasureClear').hidden = false; }
      draw(); return;
    }
    const h = handleAt(e.clientX, e.clientY);
    if (h) { startHandle(h, e); return; }
    const hit = pickObj(e.clientX, e.clientY);
    if (hit) {
      if (e.shiftKey) { if (st.sel.has(hit.o.id)) st.sel.delete(hit.o.id); else st.sel.add(hit.o.id); refresh(); return; }
      if (!st.sel.has(hit.o.id)) { st.sel.clear(); st.sel.add(hit.o.id); refresh(); }
      const list = sel();
      drag = { mode: 'move', z: hit.p[2], p0: hit.p, starts: list.map(o => ({ o, c: o.c.slice() })), zmin0: selBox(list).mn[2], moved: false, x: e.clientX, y: e.clientY };
      begin();
      return;
    }
    if (e.shiftKey) { drag = { mode: 'rect', x0: sx, y0: sy, x1: sx, y1: sy }; return; }
    drag = { mode: 'orbit', x: e.clientX, y: e.clientY, moved: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag && measureMode) { measureHover = measurePoint(e); cv.style.cursor = 'crosshair'; draw(); return; }
    if (!drag) {
      const ho = pickObj(e.clientX, e.clientY); const hoNew = ho ? ho.o : null;
      if (hoNew !== hoverObj) { hoverObj = hoNew; draw(); }
      const h = handleAt(e.clientX, e.clientY);
      if (h !== hoverH) { hoverH = h; draw(); }
      cv.style.cursor = h ? (h.type === 'rot' ? 'grab' : h.type === 'lift' ? 'ns-resize' : 'nwse-resize') : (pickObj(e.clientX, e.clientY) ? 'move' : 'default');
      Tips.hoverAt(h ? (h.type === 'size' ? 'hSize' : h.type === 'lift' ? 'hLift' : ['hRotX', 'hRotY', 'hRotZ'][h.axis]) : null, e.clientX, e.clientY);
      return;
    }
    Tips.hide();
    const dx = e.clientX - (drag.x || 0), dy = e.clientY - (drag.y || 0);
    switch (drag.mode) {
      case 'pinch': { const [a, b] = [...ptrs.values()]; if (!b) break; cam.d = Math.max(15, Math.min(1500, drag.cd * drag.d0 / Math.hypot(a.x - b.x, a.y - b.y))); break; }
      case 'orbit': cam.yaw -= dx * 0.008; cam.pitch = Math.max(0.03, Math.min(1.55, cam.pitch + dy * 0.008)); drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); break;
      case 'pan': {
        const s = cam.d * 0.0015, rx = -Math.sin(cam.yaw), ry = Math.cos(cam.yaw);
        cam.t[0] -= dx * rx * s; cam.t[1] -= dx * ry * s;
        cam.t[0] += dy * Math.cos(cam.yaw) * s * Math.sin(cam.pitch); cam.t[1] += dy * Math.sin(cam.yaw) * s * Math.sin(cam.pitch);
        drag.x = e.clientX; drag.y = e.clientY; break;
      }
      case 'rect': { const [sx, sy] = screenXY(e); drag.x1 = sx; drag.y1 = sy; break; }
      case 'move': {
        const p = rayPlaneZ(ray(e.clientX, e.clientY), drag.z); if (!p) break;
        let ddx = snapV(p[0] - drag.p0[0]), ddy = snapV(p[1] - drag.p0[1]);
        if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 3) drag.moved = true;
        for (const s of drag.starts) { s.o.c[0] = s.c[0] + ddx; s.o.c[1] = s.c[1] + ddy; s.o.c[2] = s.c[2]; invalidate(s.o); }
        [ddx, ddy] = magnetSnap(drag.starts, ddx, ddy);
        // Magnet: auf andere Formen aufsetzen
        let ddz = 0, onTop = '';
        if (st.magnet) {
          const under = pickObj(e.clientX, e.clientY, new Set(drag.starts.map(s => s.o.id)));
          if (under && under.n && under.n[2] > 0.5) { ddz = under.p[2] - drag.zmin0; onTop = '   auf ' + under.o.name; }
        }
        for (const s of drag.starts) { s.o.c[0] = s.c[0] + ddx; s.o.c[1] = s.c[1] + ddy; s.o.c[2] = s.c[2] + ddz; invalidate(s.o); }
        const [lx, ly] = screenXY(e); drag.lx = lx; drag.ly = ly; drag.label = '↔ ' + fmt(ddx) + ' mm   ↕ ' + fmt(ddy) + ' mm' + onTop;
        refreshInsp(); break;
      }
      case 'size': moveSize(e); break;
      case 'lift': moveLift(e); break;
      case 'rot': moveRot(e); break;
    }
    draw();
  });
  function finish(e) {
    ptrs.delete(e.pointerId);
    if (!drag) return;
    const d = drag; drag = null; guides = [];
    hint();
    if (d.mode === 'orbit' && d.moved < 4) { st.sel.clear(); refresh(); }
    if (d.mode === 'rect') {
      const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
      for (const o of st.objs) { const b = box(o); const p = project([(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, (b.mn[2] + b.mx[2]) / 2]); if (p && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) st.sel.add(o.id); }
      refresh();
    }
    if (d.mode === 'move') { if (d.moved) end(); else { pending = null; } }
    if (d.mode === 'size' || d.mode === 'lift' || d.mode === 'rot') end();
    draw();
  }
  cv.addEventListener('pointerup', finish);
  cv.addEventListener('pointercancel', finish);
  cv.addEventListener('pointerleave', () => { Tips.hoverAt(null); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.d = Math.max(15, Math.min(1500, cam.d * Math.exp(e.deltaY * 0.0012))); draw(); }, { passive: false });

  function startHandle(h, e) {
    const o = sel()[0];
    begin();
    const base = { o, c0: o.c.slice(), s0: o.size.slice(), r0: o.rot.slice(), h, x: e.clientX, y: e.clientY };
    if (h.type === 'size') {
      const p0 = local(o, h.l);
      drag = Object.assign(base, { mode: 'size', p0, nz: C.m3v(o.rot, [0, 0, 1]) });
    } else if (h.type === 'lift') {
      const b = box(o);
      drag = Object.assign(base, { mode: 'lift', t0: rayLineParam(ray(e.clientX, e.clientY), o.c, [0, 0, 1]), zmin: b.mn[2] });
    } else {
      const ctr = project(o.c);
      drag = Object.assign(base, { mode: 'rot', ctr, a0: null });
    }
  }
  function moveSize(e) {
    const d = drag, o = d.o, l = d.h.l, R = ray(e.clientX, e.clientY);
    const ns = d.s0.slice();
    const shift = e.shiftKey;
    if (l[2] > 0 && l[0] === 0 && l[1] === 0) {
      const axis = C.m3v(o.rot, [0, 0, 1]);
      const t = rayLineParam(R, d.p0, axis);
      ns[2] = Math.max(0.2, snapV(d.s0[2] + t));
      if (shift) { const f = ns[2] / d.s0[2]; ns[0] = d.s0[0] * f; ns[1] = d.s0[1] * f; }
    } else {
      const p = rayPlane(R, d.p0, d.nz); if (!p) return;
      const loc = C.m3v(C.m3T(o.rot), C.sub(p, d.p0));
      for (let i = 0; i < 2; i++) if (l[i] !== 0) ns[i] = Math.max(0.2, snapV(d.s0[i] + loc[i] * Math.sign(l[i])));
      if (shift) {
        const i = l[0] !== 0 ? 0 : 1, f = ns[i] / d.s0[i];
        for (let k = 0; k < 3; k++) ns[k] = d.s0[k] * f;
      }
    }
    // gegenüberliegende Seite bleibt stehen, Boden bleibt unten
    const shiftL = [0, 0, 0];
    for (let i = 0; i < 2; i++) if (l[i] !== 0) shiftL[i] = (ns[i] - d.s0[i]) / 2 * Math.sign(l[i]); else if (shift) shiftL[i] = 0;
    shiftL[2] = (ns[2] - d.s0[2]) / 2;
    const w = C.m3v(o.rot, shiftL);
    o.size = ns; o.c = [d.c0[0] + w[0], d.c0[1] + w[1], d.c0[2] + w[2]];
    if (o.kind === 'text' && !shift) { /* Text darf frei gestaucht werden */ }
    invalidate(o);
    const [lx, ly] = screenXY(e); d.lx = lx; d.ly = ly;
    d.label = 'B ' + fmt(ns[0]) + ' × T ' + fmt(ns[1]) + ' × H ' + fmt(ns[2]) + ' mm';
    refreshInsp();
  }
  function moveLift(e) {
    const d = drag, o = d.o;
    const t = rayLineParam(ray(e.clientX, e.clientY), d.c0, [0, 0, 1]);
    let dz = t - d.t0;
    const newMin = snapV(d.zmin + dz); dz = newMin - d.zmin;
    o.c = [d.c0[0], d.c0[1], d.c0[2] + dz]; invalidate(o);
    const [lx, ly] = screenXY(e); d.lx = lx; d.ly = ly; d.label = 'Höhe über Ebene: ' + fmt(newMin) + ' mm';
    refreshInsp();
  }
  function moveRot(e) {
    const d = drag, o = d.o; if (!d.ctr) return;
    const [sx, sy] = screenXY(e);
    const a = Math.atan2(-(sy - d.ctr[1]), sx - d.ctr[0]);
    if (d.a0 === null) d.a0 = a;
    let deg = (a - d.a0) * 180 / Math.PI;
    while (deg > 180) deg -= 360; while (deg < -180) deg += 360;
    const axis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][d.h.axis];
    const toEye = C.sub(eye(), o.c); if (C.dot(axis, toEye) < 0) deg = -deg;
    deg = e.shiftKey ? Math.round(deg) : Math.round(deg / 15) * 15;
    o.rot = C.cleanRot(C.m3mul(C.rotAxis(axis, deg), d.r0)); o.c = d.c0.slice(); invalidate(o);
    d.lx = sx; d.ly = sy; d.label = ['Kippen X', 'Kippen Y', 'Drehen Z'][d.h.axis] + ': ' + deg + '°';
    refreshInsp();
  }

  /* ---------------- Befehle ---------------- */
  async function addScribble(opts, at) {
    const strokes = await openScribble([]);
    if (!strokes || !strokes.length) return null;
    return addShape('scribble', Object.assign({}, opts, { params: { strokes } }), at);
  }
  function addShape(kind, opts, at) {
    opts = opts || {};
    if (kind === 'scribble' && !(opts.params && opts.params.strokes && opts.params.strokes.length)) { addScribble(opts, at); return null; }
    const o = C.create(kind, Object.assign({ color: opts.color || COLORS[(st.objs.length * 5) % 9] }, opts));
    if (at) { o.c[0] = snapV(at[0]); o.c[1] = snapV(at[1]); }
    else {
      // freien Platz in der Mitte suchen
      let k = 0; const step = 25;
      const spots = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0], [0, -2]];
      while (k < spots.length) {
        o.c[0] = PC + spots[k][0] * step; o.c[1] = PC + spots[k][1] * step; invalidate(o);
        const b = box(o);
        if (!st.objs.some(p => { const q = box(p); return q.mn[0] < b.mx[0] && q.mx[0] > b.mn[0] && q.mn[1] < b.mx[1] && q.mx[1] > b.mn[1]; })) break;
        k++;
      }
    }
    o.c[2] = o.size[2] / 2;
    invalidate(o);
    begin(); st.objs.push(o); st.sel.clear(); st.sel.add(o.id); end();
    if (st.objs.length === 1) fitAll();
    return o;
  }
  function del() { const s = sel(); if (!s.length) return toast('Wähle zuerst etwas aus.'); begin(); st.objs = st.objs.filter(o => !st.sel.has(o.id)); st.sel.clear(); end(); }
  function dup() {
    const s = sel(); if (!s.length) return toast('Wähle zuerst etwas aus.');
    begin(); st.sel.clear();
    for (const o of s) { const c = C.cloneObj(o); c.id = C.newId(); reId(c); c.c[0] += 5; c.c[1] += 5; invalidate(c); st.objs.push(c); st.sel.add(c.id); }
    end();
  }
  function reId(o) { if (o.children) o.children.forEach(ch => { ch.id = C.newId(); reId(ch); }); }
  function copy() { const s = sel(); if (s.length) { st.clip = s.map(C.cloneObj); toast(s.length + (s.length === 1 ? ' Form kopiert.' : ' Formen kopiert.')); } }
  function paste() {
    if (!st.clip) return; begin(); st.sel.clear();
    for (const o of st.clip) { const c = C.cloneObj(o); c.id = C.newId(); reId(c); c.c[0] += 10; c.c[1] += 10; invalidate(c); st.objs.push(c); st.sel.add(c.id); }
    st.clip = st.clip.map(o => { const c = C.cloneObj(o); c.c[0] += 10; c.c[1] += 10; return c; });
    end();
  }
  function doGroup() {
    const s = sel(); if (s.length < 2) return toast('Wähle mindestens zwei Formen aus. Tipp: Shift gedrückt halten und klicken.');
    setBusy(true);
    setTimeout(() => {
      try {
        const g = C.group(s);
        if (!g) { toast('Das Loch ist grösser als der Körper. Es bleibt nichts übrig.'); return; }
        begin(); st.objs = st.objs.filter(o => !st.sel.has(o.id)); st.objs.push(g); st.sel.clear(); st.sel.add(g.id); end();
        if (s.some(o => o.hole) && s.some(o => !o.hole)) toast('Gruppiert. Das Loch ist jetzt in den Körper geschnitten.');
      } catch (err) { toast('Gruppieren hat nicht geklappt. Versuche es mit weniger Formen.'); }
      finally { setBusy(false); }
    }, 20);
  }
  function doUngroup() {
    const g = sel().filter(o => o.kind === 'group'); if (!g.length) return toast('Wähle eine Gruppe aus.');
    begin(); st.sel.clear();
    for (const grp of g) { const parts = C.ungroup(grp); st.objs = st.objs.filter(o => o !== grp); for (const p of parts) { invalidate(p); st.objs.push(p); st.sel.add(p.id); } }
    end();
  }
  function setHole(flag) { const s = sel(); if (!s.length) return toast('Wähle zuerst etwas aus.'); begin(); s.forEach(o => { o.hole = flag; }); end(); }
  function setColor(c) { const s = sel(); if (!s.length) return; begin(); s.forEach(o => { o.color = c; o.hole = false; }); end(); }
  function dropDown() { const s = sel(); if (!s.length) return toast('Wähle zuerst etwas aus.'); begin(); s.forEach(o => { const b = box(o); o.c[2] -= b.mn[2]; invalidate(o); }); end(); toast('Liegt jetzt auf der Arbeitsebene.'); }
  function rotate(axis, deg) {
    const s = sel(); if (!s.length) return toast('Wähle zuerst etwas aus.');
    begin(); const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][axis];
    s.forEach(o => { const b0 = box(o); const zmin0 = b0.mn[2]; o.rot = C.cleanRot(C.m3mul(C.rotAxis(ax, deg), o.rot)); invalidate(o); const b = box(o); o.c[2] += zmin0 - b.mn[2]; invalidate(o); });
    end();
  }
  function mirror(axis) {
    const s = sel(); if (!s.length) return toast('Wähle zuerst etwas aus.');
    begin();
    const sb = selBox(s), mid = (sb.mn[axis] + sb.mx[axis]) / 2;
    const M = C.I3(); M[axis * 4] = -1;
    s.forEach(o => { o.rot = C.m3mul(M, o.rot); o.c[axis] = 2 * mid - o.c[axis]; invalidate(o); });
    end(); closePops();
  }
  function align(axis, where) {
    const s = sel(); if (s.length < 2) return toast('Wähle mindestens zwei Formen zum Ausrichten aus.');
    begin(); const sb = selBox(s);
    s.forEach(o => {
      const b = box(o); let d = 0;
      if (where === 'min') d = sb.mn[axis] - b.mn[axis];
      else if (where === 'max') d = sb.mx[axis] - b.mx[axis];
      else d = (sb.mn[axis] + sb.mx[axis]) / 2 - (b.mn[axis] + b.mx[axis]) / 2;
      o.c[axis] += d; invalidate(o);
    });
    end();
  }
  function nudge(dx, dy, dz) { const s = sel(); if (!s.length) return; begin(); s.forEach(o => { o.c[0] += dx; o.c[1] += dy; o.c[2] += dz; invalidate(o); }); end(); }
  function selectAll() { st.objs.forEach(o => st.sel.add(o.id)); refresh(); }

  /* ---------------- Export ---------------- */
  function exportTris() {
    const solids = st.objs.filter(o => !o.hole), holes = st.objs.filter(o => o.hole);
    return { solids, holes };
  }
  function checkExport() {
    const { solids, holes } = exportTris();
    if (!solids.length) { toast('Es gibt noch keinen Körper zum Drucken.'); return null; }
    if (holes.length) toast('Achtung: ' + holes.length + (holes.length === 1 ? ' Loch ist' : ' Löcher sind') + ' nicht gruppiert und werden weggelassen. Markiere Loch und Körper und klicke «Gruppieren».');
    const float = solids.filter(o => box(o).mn[2] > 0.05);
    const minz = Math.min(...solids.map(o => box(o).mn[2]));
    if (float.length && minz <= 0.05) toast('Achtung: Etwas schwebt über der Ebene. Es braucht Support. Mit «Ablegen» liegt es auf.');
    return solids;
  }
  function allTris(list) {
    const parts = list.map(o => o._tris || (o._tris = C.worldTris(o)));
    const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n); let k = 0;
    for (const p of parts) { out.set(p, k); k += p.length; }
    return out;
  }
  function fileBase() { return (st.name || 'projekt').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'projekt'; }
  async function exportSTL() {
    const s = checkExport(); if (!s) return;
    if (!(await ensureWho())) return;
    const fn = SchulSettings.fileName('stl');
    const r = await SchulSettings.saveFile('stl', fn, new Blob([C.stlBinary(allTris(s))], { type: 'model/stl' }));
    toast(r.where === 'folder' ? 'Gespeichert: ' + r.folder + '/' + fn : 'STL heruntergeladen als «' + fn + '».');
  }
  async function sendToSlicer() {
    const s = checkExport(); if (!s) return;
    const slots = new Set(s.map(o => o.slot || 1));
    const S = SchulSettings.get();
    const multi = S.multicolor && slots.size > 1;
    if (multi) await SchulSettings.notice('Mehrfarbiger Druck', 'Dein Objekt verwendet ' + slots.size + ' Filament-Fächer. Am Schluss muss deine Lehrperson den Druck mit ihrem Passwort freigeben.');
    const parts = multi ? [...slots].sort().map(sl => ({ slot: sl, tris: allTris(s.filter(o => (o.slot || 1) === sl)) })) : [{ slot: 1, tris: allTris(s) }];
    if (window.SchulSlicer) SchulSlicer.loadFromCad(parts, st.name || 'CAD-Projekt');
  }
  async function saveProject() {
    if (!(await ensureWho())) return;
    const fn = SchulSettings.fileName('schulcad');
    const r = await SchulSettings.saveFile('projects', fn, JSON.stringify(projectData()), 'application/json');
    toast(r.where === 'folder' ? 'Gespeichert: ' + r.folder + '/' + fn : 'Projekt heruntergeladen als «' + fn + '».');
  }
  async function openProject() {
    const f = await SchulSettings.openFile('projects', ['.schulcad', '.json', '.stl', '.obj']); if (!f) return;
    const ext = f.name.toLowerCase().split('.').pop();
    try {
      if (ext === 'stl' || ext === 'obj') {
        const buf = await f.arrayBuffer();
        const tris = ext === 'stl' ? parseSTL(buf) : parseOBJ(buf);
        if (!tris.length) throw new Error();
        const o = C.fromMesh(tris, f.name.replace(/\.[^.]+$/, ''));
        const ext2 = Math.max(...o.size); if (ext2 > 250) { const k = 200 / ext2; o.size = o.size.map(v => v * k); o.c[2] = o.size[2] / 2; }
        begin(); st.objs.push(o); st.sel.clear(); st.sel.add(o.id); end(); fitAll();
        toast('«' + f.name + '» wurde als Form eingefügt.');
      } else {
        if (st.objs.length && !confirm('Das geöffnete Projekt ersetzt dein jetziges Projekt. Weiter?')) return;
        loadProject(JSON.parse(await f.text()));
        toast('Projekt geöffnet.');
      }
    } catch (e) { toast('Diese Datei konnte nicht geöffnet werden.'); }
  }
  function parseSTL(buf) {
    const dv = new DataView(buf);
    if (buf.byteLength >= 84 && 84 + dv.getUint32(80, true) * 50 === buf.byteLength) {
      const n = dv.getUint32(80, true), out = new Float32Array(n * 9); let o = 84;
      for (let t = 0; t < n; t++) { o += 12; for (let k = 0; k < 9; k++) { out[t * 9 + k] = dv.getFloat32(o, true); o += 4; } o += 2; }
      return out;
    }
    const txt = new TextDecoder().decode(new Uint8Array(buf)), re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g, v = []; let m;
    while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
    return new Float32Array(v.slice(0, v.length - v.length % 9));
  }
  function parseOBJ(buf) {
    const txt = new TextDecoder().decode(new Uint8Array(buf)), vs = [], out = [];
    for (const raw of txt.split(/\r?\n/)) {
      const l = raw.trim();
      if (l.startsWith('v ')) { const p = l.split(/\s+/); vs.push([+p[1], +p[2], +p[3]]); }
      else if (l.startsWith('f ')) { const idx = l.split(/\s+/).slice(1).map(s => { const i = parseInt(s, 10); return i < 0 ? vs.length + i : i - 1; }); for (let k = 1; k + 1 < idx.length; k++) { const a = vs[idx[0]], b = vs[idx[k]], c = vs[idx[k + 1]]; if (a && b && c) out.push(...a, ...b, ...c); } }
    }
    return new Float32Array(out);
  }
  async function newProject() {
    if (st.objs.length && !confirm('Neues Projekt beginnen? Speichere vorher, wenn du dein Projekt behalten willst.')) return;
    const w = SchulSettings.session();
    const r = await SchulSettings.askWho({ title: 'Neues Projekt', kid: w ? w.kid : '', cancel: true });
    if (!r) return;
    begin(); st.objs = []; st.sel.clear(); end(); home();
  }
  /* Name und Projekt müssen vor dem Speichern bekannt sein */
  async function ensureWho() {
    if (SchulSettings.session()) return true;
    return !!(await SchulSettings.askWho({ cancel: true }));
  }
  function applySession(w) { if (!w) return; st.name = w.project; $('cName').value = w.project; autosave(); }
  /* Start: Wer arbeitet? */
  async function startWho() {
    let last = null;
    if (st.objs.length) { try { const d = JSON.parse(localStorage.getItem('schulcad-autosave') || 'null'); if (d) last = { name: d.name, kid: d.kid }; } catch (e) { /* egal */ } }
    if (SchulSettings.session()) { applySession(SchulSettings.session()); return; }
    const r = await SchulSettings.askWho({ lastProject: last });
    if (r && !r.cont) { st.objs = []; st.sel.clear(); st.hist = []; st.fut = []; meshAll(); refresh(); home(); }
  }

  /* ---------------- Ansicht ---------------- */
  function home() { cam.t = [PC, PC, 0]; cam.d = 300; cam.yaw = -Math.PI / 2 + 0.6; cam.pitch = 0.62; draw(); }
  function fitAll() {
    if (!st.objs.length) return home();
    const b = selBox(st.objs);
    cam.t = [(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, (b.mn[2] + b.mx[2]) / 2];
    const r = Math.max(15, Math.hypot(b.mx[0] - b.mn[0], b.mx[1] - b.mn[1], b.mx[2] - b.mn[2]) / 2);
    cam.d = Math.min(1200, r / Math.tan(0.35) * 1.5); draw();
  }
  function viewTop() { cam.yaw = -Math.PI / 2; cam.pitch = 1.55; draw(); }
  function viewFront() { cam.yaw = -Math.PI / 2; cam.pitch = 0.05; draw(); }

  /* ---------------- Inspektor ---------------- */
  function refresh() {
    meshAllDirty();
    refreshInsp(true);
    const n = st.objs.length;
    $('cEmpty').hidden = n > 0;
    $('cUndo').disabled = !st.hist.length; $('cRedo').disabled = !st.fut.length;
    const s = sel();
    $('cGroup').disabled = s.length < 2; $('cUngroup').disabled = !s.some(o => o.kind === 'group');
    ['cDup', 'cDel', 'cMirror', 'cDrop'].forEach(id => { $(id).disabled = !s.length; });
    $('cAlign').disabled = s.length < 2;
    const S = SchulSettings.get();
    const slots = new Set(st.objs.filter(o => !o.hole).map(o => o.slot || 1));
    $('cMultiNote').hidden = !(S.multicolor && slots.size > 1);
    hint();
    draw();
  }
  function meshAllDirty() { for (const o of st.objs) if (!o._tris) { o._box = null; o._vbo = null; } }
  function hint() {
    const s = sel(), h = $('cHint');
    if (st.objs.length) { const b = selBox(st.objs); $('cTotal').textContent = 'Ganzes Projekt: ' + fmt(b.mx[0] - b.mn[0]) + ' × ' + fmt(b.mx[1] - b.mn[1]) + ' × ' + fmt(b.mx[2] - b.mn[2]) + ' mm'; $('cTotal').hidden = false; } else $('cTotal').hidden = true;
    if (measureMode) h.textContent = 'Messen: Klicke auf den ersten Punkt, dann auf den zweiten. Ecken und Kantenmitten rasten ein. Esc oder R beendet das Messen.';
    else if (!st.objs.length) h.textContent = 'Ziehe eine Form von rechts auf die Arbeitsebene oder klicke darauf.';
    else if (!s.length) h.textContent = 'Klicke eine Form an, um sie zu bearbeiten. Ziehen auf dem leeren Feld dreht die Ansicht. Rechte Maustaste verschiebt die Ansicht.';
    else if (s.length === 1) h.textContent = 'Ziehe die Form zum Verschieben. Weisse Quadrate = Grösse, schwarzer Kegel = anheben, farbige Bögen = drehen. Shift + Klick wählt mehrere aus.';
    else h.textContent = s.length + ' Formen ausgewählt. Jetzt kannst du sie gruppieren, ausrichten oder gemeinsam verschieben.';
  }
  function refreshInsp(full) {
    const s = sel(), box2 = $('cInsp');
    if (!s.length) { box2.hidden = true; return; }
    box2.hidden = false;
    const active = document.activeElement && box2.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
    if (!full && active) return;
    if (!full && box2.dataset.for === s.map(o => o.id).join(',')) { updateNums(s); return; }
    box2.dataset.for = s.map(o => o.id).join(',');
    const o = s[0], multi = s.length > 1;
    const S = SchulSettings.get();
    let h = '<div class="ih"><input id="iName" value="' + (multi ? s.length + ' Formen' : esc(o.name)) + '"' + (multi ? ' disabled' : '') + ' aria-label="Name"></div>';
    h += '<div class="iseg"><button data-tip="solid" id="iSolid" class="' + (!o.hole ? 'on' : '') + '"><span class="sw" style="background:' + o.color + '"></span>Körper</button><button data-tip="hole" id="iHole" class="' + (o.hole ? 'on' : '') + '"><span class="sw hole"></span>Loch</button></div>';
    h += '<div class="ipal" data-tip="color">' + COLORS.map(c => '<button class="pc' + (c === o.color && !o.hole ? ' on' : '') + '" data-col="' + c + '" style="background:' + c + '" aria-label="Farbe ' + c + '"></button>').join('') + '</div>';
    if (S.multicolor) {
      h += '<div class="ilab" data-tip="cfs">Filament-Fach (CFS)</div><div class="islots">' + S.slots.map((sl, i) => '<button data-slot="' + (i + 1) + '" class="' + ((o.slot || 1) === i + 1 ? 'on' : '') + '" title="' + esc(sl.name) + '"><span class="sw" style="background:' + sl.color + '"></span>' + (i + 1) + '</button>').join('') + '</div>' +
        '<label class="icheck"><input type="checkbox" id="iShowSlots"' + (st.showSlots ? ' checked' : '') + '> Filamentfarben anzeigen</label>';
    }
    if (!multi) {
      h += '<div class="ilab" data-tip="sizein">Grösse (mm)</div><div class="igrid3"><label>B<input type="number" step="0.1" min="0.2" id="iW"></label><label>T<input type="number" step="0.1" min="0.2" id="iD"></label><label>H<input type="number" step="0.1" min="0.2" id="iH"></label></div>';
      h += '<div class="ilab" data-tip="posin">Position (mm)</div><div class="igrid3"><label>X<input type="number" step="0.5" id="iX"></label><label>Y<input type="number" step="0.5" id="iY"></label><label>Z<input type="number" step="0.5" id="iZ"></label></div>';
    }
    h += '<div class="ilab" data-tip="rot90">90° drehen</div><div class="irot"><button data-rot="0" class="rx">↻ X</button><button data-rot="1" class="ry">↻ Y</button><button data-rot="2" class="rz">↻ Z</button></div>';
    if (!multi && o.kind !== 'group' && o.kind !== 'mesh' && C.KINDS[o.kind].params.length) {
      h += '<div class="ilab" data-tip="params">Form anpassen</div>';
      for (const p of C.KINDS[o.kind].params) {
        if (p.type === 'drawing') h += '<button class="btn" id="iScribble" data-tip="scEdit"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/></svg>Zeichnung bearbeiten</button>';
        else if (p.type === 'text') h += '<label class="iparam">' + p.label + '<input type="text" maxlength="24" data-p="' + p.k + '" value="' + esc(String(o.params[p.k])) + '"></label>';
        else h += '<label class="iparam" title="' + esc(p.tip) + '">' + p.label + ' <b data-pv="' + p.k + '">' + fmtP(o.params[p.k], p) + '</b><input type="range" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '" data-p="' + p.k + '" value="' + o.params[p.k] + '"></label>';
      }
    }
    if (multi) h += '<div class="ibtns"><button class="btn" id="iGroup">Gruppieren</button><button class="btn" id="iAlign">Ausrichten</button></div>';
    box2.innerHTML = h;
    bindInsp(s);
    updateNums(s);
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fmtP = (v, p) => p.step < 1 ? Math.round(v * 100) + ' %' : String(v);
  function updateNums(s) {
    if (s.length !== 1 || !$('iW')) return;
    const o = s[0], b = box(o);
    const set = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = Math.round(v * 10) / 10; };
    set('iW', o.size[0]); set('iD', o.size[1]); set('iH', o.size[2]);
    set('iX', (b.mn[0] + b.mx[0]) / 2 - PC); set('iY', (b.mn[1] + b.mx[1]) / 2 - PC); set('iZ', b.mn[2]);
  }
  function bindInsp(s) {
    const o = s[0];
    const nm = $('iName'); if (nm && !nm.disabled) nm.onchange = () => { begin(); o.name = nm.value || o.name; end(); };
    $('iSolid').onclick = () => setHole(false);
    $('iHole').onclick = () => setHole(true);
    $('cInsp').querySelectorAll('[data-col]').forEach(b => b.onclick = () => setColor(b.dataset.col));
    $('cInsp').querySelectorAll('[data-slot]').forEach(b => b.onclick = async () => {
      const v = +b.dataset.slot;
      const before = new Set(st.objs.filter(x => !x.hole).map(x => x.slot || 1));
      begin(); s.forEach(x => { x.slot = v; }); end();
      const after = new Set(st.objs.filter(x => !x.hole).map(x => x.slot || 1));
      if (after.size > 1 && before.size <= 1) SchulSettings.notice('Mehrfarbig drucken', 'Du verwendest jetzt mehrere Filament-Fächer. Ein mehrfarbiger Druck braucht am Schluss die <b>Freigabe deiner Lehrperson</b>. Frag sie am besten schon jetzt, ob das für dein Projekt passt.');
    });
    const ss = $('iShowSlots'); if (ss) ss.onchange = () => { st.showSlots = ss.checked; draw(); };
    const num = (id, fn) => { const el = $(id); if (!el) return; el.onchange = () => { const v = parseFloat(el.value); if (!isFinite(v)) return; begin(); fn(v); invalidate(o); end(); }; };
    num('iW', v => { o.size[0] = Math.max(0.2, v); });
    num('iD', v => { o.size[1] = Math.max(0.2, v); });
    num('iH', v => { const b = box(o), z0 = b.mn[2]; o.size[2] = Math.max(0.2, v); invalidate(o); const b2 = box(o); o.c[2] += z0 - b2.mn[2]; });
    num('iX', v => { const b = box(o); o.c[0] += v + PC - (b.mn[0] + b.mx[0]) / 2; });
    num('iY', v => { const b = box(o); o.c[1] += v + PC - (b.mn[1] + b.mx[1]) / 2; });
    num('iZ', v => { const b = box(o); o.c[2] += v - b.mn[2]; });
    $('cInsp').querySelectorAll('[data-rot]').forEach(b => b.onclick = () => rotate(+b.dataset.rot, 90));
    $('cInsp').querySelectorAll('[data-p]').forEach(inp => {
      const p = C.KINDS[o.kind].params.find(q => q.k === inp.dataset.p);
      if (!p || p.type === 'drawing') return;
      const apply = () => {
        let v = p.type === 'text' ? inp.value : parseFloat(inp.value);
        if (p.type === 'text' && !v.trim()) return;
        const b0 = box(o), z0 = b0.mn[2];
        o.params[p.k] = v;
        if (o.kind === 'text') { const bb = C.baseFor('text', o.params); o.size[0] = o.size[1] * bb.nat[0] / Math.max(1e-6, bb.nat[1]); }
        invalidate(o); const b1 = box(o); o.c[2] += z0 - b1.mn[2]; invalidate(o);
        const pv = $('cInsp').querySelector('[data-pv="' + p.k + '"]'); if (pv) pv.textContent = fmtP(v, p);
        draw(); updateNums([o]);
      };
      if (p.type === 'text') { inp.oninput = () => { if (!inp._b) { begin(); inp._b = 1; } apply(); }; inp.onchange = () => { inp._b = 0; end(); }; }
      else { inp.oninput = () => { if (!inp._b) { begin(); inp._b = 1; } apply(); }; inp.onchange = () => { inp._b = 0; end(); }; }
    });
    const isc = $('iScribble'); if (isc) isc.onclick = async () => {
      const strokes = await openScribble(o.params.strokes);
      if (!strokes) return;
      begin(); const b0 = box(o), z0 = b0.mn[2], cx = (b0.mn[0] + b0.mx[0]) / 2, cy = (b0.mn[1] + b0.mx[1]) / 2;
      const oldNat = C.baseFor('scribble', o.params).nat, fx = o.size[0] / Math.max(0.5, oldNat[0]), fy = o.size[1] / Math.max(0.5, oldNat[1]);
      o.params = Object.assign({}, o.params, { strokes });
      const nat = C.baseFor('scribble', o.params).nat; o.size[0] = Math.max(0.5, nat[0] * fx); o.size[1] = Math.max(0.5, nat[1] * fy);
      invalidate(o); const b1 = box(o); o.c[0] += cx - (b1.mn[0] + b1.mx[0]) / 2; o.c[1] += cy - (b1.mn[1] + b1.mx[1]) / 2; o.c[2] += z0 - b1.mn[2]; invalidate(o); end();
      refreshInsp(true);
    };
    const ig = $('iGroup'); if (ig) ig.onclick = doGroup;
    const ia = $('iAlign'); if (ia) ia.onclick = () => togglePop('popAlign', $('cAlign'));
  }

  /* ---------------- Kritzeln: eigener Zeichenbereich wie in Tinkercad ---------------- */
  function openScribble(initial) {
    return new Promise((resolve) => {
      const MM = C.SCRIBBLE_MM, COL = '#8e5bd1';
      let strokes = (initial || []).map(x => ({ t: x.t, w: x.w, pts: x.pts.slice() }));
      const undoSt = [], redoSt = [];
      let tool = 'pen', width = 3, cur = null, view = { k: 4, ox: 0, oy: 0 }, pan = null;
      const ws = document.createElement('div');
      ws.className = 'scws'; ws.setAttribute('role', 'dialog'); ws.setAttribute('aria-label', 'Kritzeln');
      const tb = (id, tip, label, icon) => '<button class="tb" id="' + id + '" data-tip="' + tip + '">' + icon + '<span>' + label + '</span></button>';
      const ic = (d) => '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
      ws.innerHTML =
        '<div class="scws-top"><b>Kritzeln</b><span class="muted" id="scHint"></span><span class="tspacer"></span><span class="scsize" id="scSize"></span>' +
        '<button class="btn" id="scNo">Abbrechen</button><button class="btn primary" id="scOk">Fertig</button></div>' +
        '<div class="scws-main" id="scMain"><canvas id="scBg"></canvas><canvas id="scCv"></canvas>' +
        '<div class="scprev" data-tip="scPreview"><span>Vorschau</span><canvas id="scPrev" width="440" height="300"></canvas></div></div>' +
        '<div class="scws-bar" role="toolbar" aria-label="Werkzeuge zum Kritzeln">' +
          tb('scUndo', 'scUndo', 'Zurück', ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>')) +
          tb('scRedo', 'scRedo', 'Vor', ic('<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>')) +
          '<span class="scsep"></span>' +
          tb('scT_pen', 'scPen', 'Zeichnen', ic('<path d="M4 20c4-1 6-5 9-9s5-6 7-7"/><path d="M3 21l2-1"/>')) +
          tb('scT_erase', 'scErase', 'Radieren', ic('<path d="M16 3l5 5-11 11H5l-2-2z"/><path d="M14 19h7"/>')) +
          tb('scT_fill', 'scFill', 'Form zeichnen', ic('<path d="M5 15c-2-5 3-11 9-9s8 8 3 11-10 3-12-2z" fill="currentColor" opacity=".35"/><path d="M5 15c-2-5 3-11 9-9s8 8 3 11-10 3-12-2z"/>')) +
          tb('scT_eraseFill', 'scEraseFill', 'Form radieren', ic('<path d="M5 15c-2-5 3-11 9-9s8 8 3 11-10 3-12-2z" stroke-dasharray="3 2"/><path d="M8 8l8 8M16 8l-8 8"/>')) +
          '<span class="scsep"></span>' +
          '<label class="scw" data-tip="scWidth">Dicke <b id="scWv">3 mm</b><input type="range" id="scW" min="1" max="15" step="0.5" value="3"></label>' +
          '<span class="scsep"></span>' +
          tb('scFit', 'scFit', 'Einpassen', ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')) +
          tb('scClear', 'scClear', 'Alles löschen', ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>')) +
        '</div>';
      $('cadView').appendChild(ws);
      const bg = ws.querySelector('#scBg'), cvS = ws.querySelector('#scCv'), main = ws.querySelector('#scMain'), prev = ws.querySelector('#scPrev');
      const ctx = cvS.getContext('2d'), bctx = bg.getContext('2d'), pctx = prev.getContext('2d');
      let dpr = 1;
      const toMM = (e) => { const r = cvS.getBoundingClientRect(); return [view.ox + (e.clientX - r.left) * dpr / view.k, view.oy + (e.clientY - r.top) * dpr / view.k]; };
      function resize() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        const r = main.getBoundingClientRect();
        for (const c of [bg, cvS]) { c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr)); }
        render();
      }
      function fit() {
        const b = C.scribbleBounds(strokes) || { mnx: 40, mny: 40, mxx: 160, mxy: 160 };
        const w = Math.max(40, b.mxx - b.mnx), h = Math.max(40, b.mxy - b.mny);
        const k = Math.min(cvS.width / (w * 1.3), cvS.height / (h * 1.3));
        view.k = Math.max(1, Math.min(40, k));
        view.ox = (b.mnx + b.mxx) / 2 - cvS.width / view.k / 2; view.oy = (b.mny + b.mxy) / 2 - cvS.height / view.k / 2;
        render();
      }
      function grid() {
        const W = bg.width, H = bg.height, k = view.k;
        bctx.setTransform(1, 0, 0, 1, 0, 0);
        bctx.fillStyle = '#e4e9ee'; bctx.fillRect(0, 0, W, H);
        bctx.setTransform(k, 0, 0, k, -view.ox * k, -view.oy * k);
        bctx.fillStyle = '#ffffff'; bctx.fillRect(0, 0, MM, MM);
        const step = k < 2.5 ? 10 : k < 8 ? 5 : 1;
        for (let v = 0; v <= MM; v += step) {
          const major = v % 10 === 0, big = v % 50 === 0;
          bctx.strokeStyle = big ? '#7fa6c4' : major ? '#b5cde0' : '#e6eef5'; bctx.lineWidth = (big ? 1.4 : 1) / k;
          bctx.beginPath(); bctx.moveTo(v, 0); bctx.lineTo(v, MM); bctx.moveTo(0, v); bctx.lineTo(MM, v); bctx.stroke();
        }
        bctx.strokeStyle = '#7fa6c4'; bctx.lineWidth = 2 / k; bctx.strokeRect(0, 0, MM, MM);
        bctx.setTransform(1, 0, 0, 1, 0, 0);
        // Massstab: 10 mm
        const px = 10 * k; bctx.strokeStyle = '#1d2733'; bctx.lineWidth = 3 * dpr;
        bctx.beginPath(); bctx.moveTo(16 * dpr, H - 20 * dpr); bctx.lineTo(16 * dpr + px, H - 20 * dpr); bctx.stroke();
        bctx.fillStyle = '#1d2733'; bctx.font = '700 ' + Math.round(12 * dpr) + 'px system-ui'; bctx.fillText('10 mm', 16 * dpr, H - 28 * dpr);
      }
      function render() {
        grid();
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cvS.width, cvS.height);
        ctx.setTransform(1, 0, 0, 1, -view.ox * view.k, -view.oy * view.k);
        const all = cur ? strokes.concat([cur]) : strokes;
        C.drawStrokes(ctx, all, view.k, COL);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        // Umriss der gerade gezeichneten Form
        if (cur && (cur.t === 'fill' || cur.t === 'eraseFill')) {
          ctx.setTransform(view.k, 0, 0, view.k, -view.ox * view.k, -view.oy * view.k);
          ctx.strokeStyle = cur.t === 'fill' ? '#5a3590' : '#d14343'; ctx.lineWidth = 1.5 / view.k; ctx.setLineDash([4 / view.k, 3 / view.k]);
          ctx.beginPath(); ctx.moveTo(cur.pts[0], cur.pts[1]); for (let i = 2; i < cur.pts.length; i += 2) ctx.lineTo(cur.pts[i], cur.pts[i + 1]); ctx.closePath(); ctx.stroke();
          ctx.setLineDash([]); ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        const b = C.scribbleBounds(strokes);
        ws.querySelector('#scSize').textContent = b ? 'ca. ' + Math.round(b.mxx - b.mnx) + ' × ' + Math.round(b.mxy - b.mny) + ' mm' : '';
        ws.querySelector('#scOk').disabled = !b;
        ws.querySelector('#scUndo').disabled = !undoSt.length; ws.querySelector('#scRedo').disabled = !redoSt.length;
        ws.querySelector('#scHint').textContent = {
          pen: 'Zeichnen: Halte die Maustaste gedrückt und zeichne Linien.',
          erase: 'Radieren: Fahre über Stellen, die weg sollen.',
          fill: 'Form zeichnen: Fahre einmal rundherum. Die Fläche innen wird gefüllt.',
          eraseFill: 'Form radieren: Fahre rundherum. Alles innen wird weggeschnitten, zum Beispiel für ein Loch.'
        }[tool] + ' Mausrad = zoomen, rechte Maustaste = verschieben.';
        preview();
      }
      /* Vorschau: die Zeichnung als ausgezogene Form, schräg von vorne */
      let pT = 0;
      function preview() {
        clearTimeout(pT);
        pT = setTimeout(() => {
          const W = prev.width, H = prev.height;
          pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, W, H);
          pctx.fillStyle = '#cfe6f5'; pctx.fillRect(0, 0, W, H);
          const b = C.scribbleBounds(strokes); if (!b) { pctx.fillStyle = '#4a5868'; pctx.font = '22px system-ui'; pctx.textAlign = 'center'; pctx.fillText('Noch leer', W / 2, H / 2); return; }
          const depth = 26, w = b.mxx - b.mnx, h = b.mxy - b.mny;
          const k = Math.min((W - 60) / w, (H - 60 - depth) / (h * 0.75));
          const m = document.createElement('canvas'); m.width = W; m.height = H;
          const mc = m.getContext('2d');
          mc.setTransform(k, 0, 0, k * 0.75, W / 2 - (b.mnx + w / 2) * k, H / 2 + depth / 2 - (b.mny + h / 2) * k * 0.75);
          C.drawStrokes(mc, strokes, 1, '#000');
          const tint = (col) => { const t = document.createElement('canvas'); t.width = W; t.height = H; const tc = t.getContext('2d'); tc.drawImage(m, 0, 0); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = col; tc.fillRect(0, 0, W, H); return t; };
          const side = tint('#5a3590'), top = tint(COL), shadow = tint('rgba(0,0,0,.18)');
          pctx.drawImage(shadow, 6, 4);
          for (let i = 0; i < depth; i++) pctx.drawImage(side, 0, -i);
          pctx.drawImage(top, 0, -depth);
        }, 60);
      }
      // Zeichnen
      cvS.addEventListener('contextmenu', (e) => e.preventDefault());
      cvS.addEventListener('pointerdown', (e) => {
        cvS.setPointerCapture(e.pointerId); Tips.hide();
        if (e.button === 1 || e.button === 2) { pan = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }; return; }
        const p = toMM(e); cur = { t: tool, w: width, pts: [+p[0].toFixed(2), +p[1].toFixed(2)] }; render();
      });
      cvS.addEventListener('pointermove', (e) => {
        if (pan) { view.ox = pan.ox - (e.clientX - pan.x) * dpr / view.k; view.oy = pan.oy - (e.clientY - pan.y) * dpr / view.k; render(); return; }
        if (!cur) return;
        const p = toMM(e), n = cur.pts.length;
        if (Math.hypot(p[0] - cur.pts[n - 2], p[1] - cur.pts[n - 1]) > Math.max(0.15, 1.5 / view.k)) { cur.pts.push(+p[0].toFixed(2), +p[1].toFixed(2)); render(); }
      });
      const up = () => {
        pan = null;
        if (!cur) return;
        const isFill = cur.t === 'fill' || cur.t === 'eraseFill';
        if (!isFill || cur.pts.length >= 6) { undoSt.push(strokes.map(x => x)); redoSt.length = 0; strokes.push(cur); }
        cur = null; render();
      };
      cvS.addEventListener('pointerup', up); cvS.addEventListener('pointercancel', up);
      cvS.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = cvS.getBoundingClientRect(), mx = (e.clientX - r.left) * dpr, my = (e.clientY - r.top) * dpr;
        const wx = view.ox + mx / view.k, wy = view.oy + my / view.k;
        view.k = Math.max(1, Math.min(40, view.k * Math.exp(-e.deltaY * 0.0015)));
        view.ox = wx - mx / view.k; view.oy = wy - my / view.k; render();
      }, { passive: false });
      // Werkzeuge
      const tools = ['pen', 'erase', 'fill', 'eraseFill'];
      const syncT = () => tools.forEach(t => { const b = ws.querySelector('#scT_' + t); b.classList.toggle('on', t === tool); b.setAttribute('aria-pressed', t === tool); });
      tools.forEach(t => { ws.querySelector('#scT_' + t).onclick = () => { tool = t; syncT(); render(); }; }); syncT();
      ws.querySelector('#scW').oninput = (e) => { width = +e.target.value; ws.querySelector('#scWv').textContent = width.toLocaleString('de-CH') + ' mm'; };
      const undo2 = () => { if (!undoSt.length) return; redoSt.push(strokes); strokes = undoSt.pop(); render(); };
      const redo2 = () => { if (!redoSt.length) return; undoSt.push(strokes); strokes = redoSt.pop(); render(); };
      ws.querySelector('#scUndo').onclick = undo2; ws.querySelector('#scRedo').onclick = redo2;
      ws.querySelector('#scFit').onclick = fit;
      ws.querySelector('#scClear').onclick = () => { if (!strokes.length) return; undoSt.push(strokes); redoSt.length = 0; strokes = []; render(); };
      const close = (val) => { ro.disconnect(); document.removeEventListener('keydown', keys, true); ws.remove(); Tips.hide(); resolve(val); };
      ws.querySelector('#scNo').onclick = () => { if (strokes.length && !(initial && initial.length) && !confirm('Zeichnung verwerfen?')) return; close(null); };
      ws.querySelector('#scOk').onclick = () => close(strokes);
      function keys(e) {
        if (e.target && e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
        const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
        let used = true;
        if (ctrl && k === 'z' && !e.shiftKey) undo2();
        else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) redo2();
        else if (k === 'f') fit();
        else if (k === 'escape') ws.querySelector('#scNo').click();
        else used = false;
        if (used) { e.preventDefault(); e.stopPropagation(); }
        else e.stopPropagation();
      }
      document.addEventListener('keydown', keys, true);
      const ro = new ResizeObserver(resize); ro.observe(main);
      requestAnimationFrame(() => { resize(); fit(); });
    });
  }

  /* ---------------- Popups ---------------- */
  function togglePop(id, anchor) {
    const p = $(id), open = p.hidden;
    closePops();
    if (!open) return;
    p.hidden = false;
    const r = anchor.getBoundingClientRect(), sr = $('cStage').getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(sr.width - p.offsetWidth - 8, r.left - sr.left)) + 'px';
    p.style.top = '8px';
  }
  function closePops() { ['popAlign', 'popMirror'].forEach(id => { $(id).hidden = true; }); }

  /* ---------------- Bibliothek ---------------- */
  function buildLibrary() {
    const V = Tips.V;
    const icons = {
      box: V.box(18, 16, 18, 18, 18, '#e8483b'), cyl: V.cyl(32, 46, 14, 26, '#f28c28'), sphere: V.sphere(32, 32, 19, '#f7c948'),
      half: V.half(32, 44, 21, '#3cb371'), cone: V.cone(32, 50, 17, 38, '#3a8dde'), pyr: V.pyr(16, 30, 26, 32, '#8e5bd1'),
      roof: V.roof(16, 18, 20, 24, 20, '#e8483b'), wedge: V.wedge(14, 18, 24, 18, 22, '#f28c28'), torus: V.torus(32, 32, 16, '#f7c948'),
      tube: V.tube(32, 48, 14, 26, '#3cb371'), scribble: '<path d="M10 44 C 16 18, 28 18, 30 34 S 46 52, 54 20" fill="none" stroke="#8e5bd1" stroke-width="7" stroke-linecap="round"/><path d="M10 50 C 16 24, 28 24, 30 40 S 46 58, 54 26" fill="none" stroke="#5a3590" stroke-width="3" stroke-linecap="round" opacity=".5"/>', star: V.star(32, 32, 22, '#f7c948'), heart: V.heart(32, 28, 16, '#e8483b'), text: V.text(4, 42, 24, '#3a8dde', 'Abc'),
      hbox: V.box(18, 16, 18, 18, 18, '#9aa3ad', true), hcyl: V.cyl(32, 46, 14, 26, '#9aa3ad', true)
    };
    const tile = (key, kind, label, opts) => {
      const b = document.createElement('button');
      b.className = 'ctile'; b.dataset.tip = 'lib_' + key; b.draggable = true;
      b.innerHTML = '<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">' + icons[key] + '</svg><span>' + label + '</span>';
      b.onclick = () => { addShape(kind, Object.assign({}, opts)); };
      b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/schulcad', JSON.stringify({ kind, opts })); e.dataTransfer.effectAllowed = 'copy'; Tips.hide(); });
      return b;
    };
    const t = $('cTiles');
    for (const k of ['box', 'cyl', 'text', 'scribble', 'sphere', 'half', 'cone', 'pyr', 'roof', 'wedge', 'torus', 'tube', 'star', 'heart']) t.appendChild(tile(k, k, C.KINDS[k].name));
    const h = $('cHoles');
    h.appendChild(tile('hbox', 'box', 'Loch-Würfel', { hole: true }));
    h.appendChild(tile('hcyl', 'cyl', 'Loch-Zylinder', { hole: true }));
    cv.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/schulcad')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    cv.addEventListener('drop', (e) => {
      const raw = e.dataTransfer.getData('text/schulcad'); if (!raw) return;
      e.preventDefault();
      const d = JSON.parse(raw); const p = rayPlaneZ(ray(e.clientX, e.clientY), 0);
      addShape(d.kind, d.opts || {}, p && p[0] > -20 && p[0] < PLANE + 20 && p[1] > -20 && p[1] < PLANE + 20 ? p : null);
    });
  }

  /* ---------------- Tastatur ---------------- */
  document.addEventListener('keydown', (e) => {
    if ($('cadView').hidden) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (document.querySelector('.modal-back') || document.querySelector('.scws')) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    const g = e.shiftKey ? st.grid * 10 : st.grid;
    let used = true;
    if (ctrl && k === 'z' && !e.shiftKey) undo();
    else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) redo();
    else if (ctrl && k === 'd') dup();
    else if (ctrl && k === 'c') copy();
    else if (ctrl && k === 'v') paste();
    else if (ctrl && k === 'a') selectAll();
    else if (ctrl && k === 'g' && e.shiftKey) doUngroup();
    else if (ctrl && k === 'g') doGroup();
    else if (ctrl && k === 's') saveProject();
    else if (k === 'delete' || k === 'backspace') del();
    else if (k === 'escape') { if (measureMode) setMeasure(false); else { st.sel.clear(); closePops(); refresh(); } }
    else if (k === 'r' && !ctrl) setMeasure(!measureMode);
    else if (k === 'h' && !ctrl) setHole(true);
    else if (k === 's' && !ctrl) setHole(false);
    else if (k === 'd' && !ctrl) dropDown();
    else if (k === 'l' && !ctrl) togglePop('popAlign', $('cAlign'));
    else if (k === 'm' && !ctrl) togglePop('popMirror', $('cMirror'));
    else if (k === 'arrowleft') nudge(-g, 0, 0);
    else if (k === 'arrowright') nudge(g, 0, 0);
    else if (k === 'arrowup' && ctrl) nudge(0, 0, g);
    else if (k === 'arrowdown' && ctrl) nudge(0, 0, -g);
    else if (k === 'arrowup') nudge(0, g, 0);
    else if (k === 'arrowdown') nudge(0, -g, 0);
    else if (k === 'pageup') nudge(0, 0, g);
    else if (k === 'pagedown') nudge(0, 0, -g);
    else used = false;
    if (used) e.preventDefault();
  });

  /* ---------------- Start ---------------- */
  function busyEl() { return $('cBusy'); }
  function setBusy(b) { busyEl().hidden = !b; }
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; ov.width = w; ov.height = h; }
    draw();
  }
  function init() {
    buildLibrary();
    const on = (id, f) => { $(id).onclick = f; };
    on('cNew', newProject); on('cOpen', openProject); on('cSave', saveProject);
    on('cUndo', undo); on('cRedo', redo); on('cDup', dup); on('cDel', del);
    on('cGroup', doGroup); on('cUngroup', doUngroup); on('cDrop', dropDown);
    const tog = (id, key, msgOn, msgOff) => { const b = $(id); const sync = () => { b.classList.toggle('on', st[key]); b.setAttribute('aria-pressed', st[key]); }; sync(); b.onclick = () => { st[key] = !st[key]; sync(); toast(st[key] ? msgOn : msgOff); draw(); }; };
    tog('cMagnet', 'magnet', 'Magnet an: Formen rasten an Kanten ein und setzen sich auf andere Formen.', 'Magnet aus: Formen bewegen sich frei im Raster.');
    tog('cDims', 'dims', 'Masse werden angezeigt.', 'Masse ausgeblendet.');
    $('cScribble').onclick = () => { Tips.hide(); addShape('scribble'); };
    tog('cCoin', 'coin', 'Zum Vergleich liegt ein 1-Franken-Stück neben deinem Objekt. Es wird nicht gedruckt.', 'Münze ausgeblendet.');
    on('cMeasure', () => setMeasure(!measureMode));
    on('cMeasureClear', () => { st.measures = []; setMeasure(false); toast('Messungen gelöscht.'); });
    on('cAlign', () => togglePop('popAlign', $('cAlign'))); on('cMirror', () => togglePop('popMirror', $('cMirror')));
    on('cStl', exportSTL); on('cSend', sendToSlicer);
    on('cHome', home); on('cFit', fitAll); on('cTop', viewTop); on('cFront', viewFront);
    on('cZin', () => { cam.d = Math.max(15, cam.d / 1.25); draw(); }); on('cZout', () => { cam.d = Math.min(1500, cam.d * 1.25); draw(); });
    $('popAlign').querySelectorAll('[data-al]').forEach(b => b.onclick = () => { const [a, w] = b.dataset.al.split(':'); align(+a, w); });
    $('popMirror').querySelectorAll('[data-mi]').forEach(b => b.onclick = () => mirror(+b.dataset.mi));
    $('cGrid').onchange = () => { st.grid = +$('cGrid').value; autosave(); };
    $('cName').onchange = () => { const v = $('cName').value.trim(); if (!v) { $('cName').value = st.name; return; } st.name = v; SchulSettings.setProject(v); autosave(); };
    SchulSettings.onSession(applySession);
    new ResizeObserver(resize).observe($('cStage'));
    window.addEventListener('schul-contrast', () => { refreshInsp(true); draw(); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
    SchulSettings.onChange(() => { refreshInsp(true); refresh(); });
    // letztes Projekt wiederherstellen
    try { const raw = localStorage.getItem('schulcad-autosave'); if (raw) { loadProject(JSON.parse(raw)); } } catch (e) { /* leer starten */ }
    refresh(); resize();
    SchulSettings.updateWhoChip();
    setTimeout(startWho, 50);
  }
  init();
  return { _client: (p) => { const q = project(p); const r = cv.getBoundingClientRect(), dpr = cv.width / r.width; return q ? [r.left + q[0] / dpr, r.top + q[1] / dpr] : null; }, ensureWho, onShow: () => { resize(); draw(); }, state: st, addShape, doGroup, sel, select: (ids) => { st.sel = new Set(ids); refresh(); }, sendToSlicer, dropDown, setHole, rotate };
})();
