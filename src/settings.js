/* =====================================================================
   Einstellungen, Speicherorte, Kontrast und Lehrpersonen-Bereich
   ===================================================================== */
const SchulSettings = (function () {
  'use strict';
  const KEY = 'schulslicer-settings-v1';
  const DEFAULT_PASSWORD = 'Filament-2026';
  const DEFAULTS = {
    contrast: false,
    tipDelay: 3,
    multicolor: false,
    slots: [
      { name: 'Fach 1', color: '#e8483b' },
      { name: 'Fach 2', color: '#3a8dde' },
      { name: 'Fach 3', color: '#f7c948' },
      { name: 'Fach 4', color: '#f4f4f4' }
    ],
    pwHash: null,
    folderNames: { projects: '', gcode: '' }
  };
  let S = load();
  const listeners = [];
  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) return Object.assign({}, DEFAULTS, JSON.parse(raw)); } catch (e) { /* ohne Speicher weiter */ }
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* egal */ } listeners.forEach(f => f(S)); }
  function get() { return S; }
  function set(patch) { Object.assign(S, patch); persist(); applyContrast(); }
  function onChange(f) { listeners.push(f); }

  /* ---------- Passwort (einfaches Hindernis, keine echte Sicherheit) ---------- */
  async function hash(pw) {
    const txt = 'schulslicer:' + pw;
    try {
      if (window.crypto && crypto.subtle) {
        const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
        return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) { /* Fallback unten */ }
    let h1 = 0x811c9dc5, h2 = 0x1234567;
    for (let i = 0; i < txt.length; i++) { h1 = Math.imul(h1 ^ txt.charCodeAt(i), 16777619); h2 = Math.imul(h2 + txt.charCodeAt(i), 2654435761); }
    return 'f' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
  async function checkPassword(pw) {
    const h = await hash(pw);
    if (S.pwHash) return h === S.pwHash;
    return h === await hash(DEFAULT_PASSWORD);
  }
  async function setPassword(pw) { S.pwHash = await hash(pw); persist(); }

  /* ---------- Dialoge ---------- */
  function modal(html, onMount) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    if (onMount) onMount(back.querySelector('.modal'), close);
    const f = back.querySelector('input, button'); if (f) setTimeout(() => f.focus(), 30);
    return close;
  }
  /* Fragt das Lehrpersonen-Passwort ab. reason = Text, warum. */
  function askTeacher(reason) {
    return new Promise((resolve) => {
      modal('<h2>Freigabe durch Lehrperson</h2><p>' + reason + '</p>' +
        '<label class="mfield">Passwort der Lehrperson<input type="password" id="tpw" autocomplete="off"></label>' +
        '<p class="merr" id="tpwErr" hidden>Das Passwort stimmt nicht.</p>' +
        '<div class="mbtns"><button class="btn" id="tpwNo">Abbrechen</button><button class="btn primary" id="tpwOk">Freigeben</button></div>', (m, close) => {
        const go = async () => {
          if (await checkPassword(m.querySelector('#tpw').value)) { close(); resolve(true); }
          else { m.querySelector('#tpwErr').hidden = false; m.querySelector('#tpw').select(); }
        };
        m.querySelector('#tpwOk').onclick = go;
        m.querySelector('#tpw').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        m.querySelector('#tpwNo').onclick = () => { close(); resolve(false); };
      });
    });
  }
  function notice(title, text, btn) {
    return new Promise((resolve) => {
      modal('<h2>' + title + '</h2><p>' + text + '</p><div class="mbtns"><button class="btn primary" id="nOk">' + (btn || 'Verstanden') + '</button></div>', (m, close) => {
        m.querySelector('#nOk').onclick = () => { close(); resolve(true); };
      });
    });
  }

  /* ---------- Speicherorte (File System Access API, nur Chrome/Edge) ---------- */
  const canPickDir = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  function idb() {
    return new Promise((res, rej) => {
      try {
        const r = indexedDB.open('schulslicer', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('handles');
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
  }
  async function putHandle(kind, h) { const db = await idb(); return new Promise((res) => { const tx = db.transaction('handles', 'readwrite'); tx.objectStore('handles').put(h, kind); tx.oncomplete = res; tx.onerror = res; }); }
  async function getHandle(kind) {
    try { const db = await idb(); return await new Promise((res) => { const r = db.transaction('handles').objectStore('handles').get(kind); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }
    catch (e) { return null; }
  }
  async function chooseDir(kind) {
    if (!canPickDir) return null;
    try {
      const h = await window.showDirectoryPicker({ id: 'schulslicer-' + kind, mode: 'readwrite' });
      await putHandle(kind, h);
      S.folderNames[kind] = h.name; persist();
      return h;
    } catch (e) { return null; }
  }
  async function clearDir(kind) { await putHandle(kind, null); S.folderNames[kind] = ''; persist(); }
  async function permitted(h) {
    try {
      if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
      return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
    } catch (e) { return false; }
  }
  /* Speichert eine Datei: in den gewählten Ordner, sonst als normaler Download */
  async function saveFile(kind, name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    const h = canPickDir ? await getHandle(kind) : null;
    if (h && await permitted(h)) {
      try {
        const fh = await h.getFileHandle(name, { create: true });
        const w = await fh.createWritable(); await w.write(blob); await w.close();
        return { where: 'folder', folder: h.name };
      } catch (e) { /* weiter mit Download */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return { where: 'download' };
  }
  /* Datei öffnen: wenn möglich direkt im Projektordner beginnen */
  async function openFile(kind, accept) {
    if ('showOpenFilePicker' in window) {
      try {
        const h = await getHandle(kind);
        const opts = { types: [{ description: 'Dateien', accept: { 'application/octet-stream': accept } }], multiple: false };
        if (h) opts.startIn = h;
        const [fh] = await window.showOpenFilePicker(opts);
        return await fh.getFile();
      } catch (e) { if (e && e.name === 'AbortError') return null; }
    }
    return new Promise((resolve) => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept.join(',');
      inp.onchange = () => resolve(inp.files[0] || null);
      inp.click();
    });
  }

  /* ---------- Kontrast ---------- */
  function applyContrast() {
    document.documentElement.dataset.contrast = S.contrast ? 'high' : 'normal';
    const b = document.getElementById('contrastBtn');
    if (b) b.setAttribute('aria-pressed', S.contrast ? 'true' : 'false');
    window.dispatchEvent(new Event('schul-contrast'));
  }
  const isHigh = () => !!S.contrast;

  /* ---------- Einstellungs-Dialog ---------- */
  function openDialog() {
    const fn = S.folderNames;
    const dirRow = (kind, label, help) => '<div class="mrow"><div><b>' + label + '</b><div class="muted">' + help + '</div><div class="mfolder" id="f_' + kind + '">' + (fn[kind] ? 'Gewählt: «' + fn[kind] + '»' : 'Kein Ordner gewählt – Dateien landen im Download-Ordner.') + '</div></div>' +
      (canPickDir ? '<div class="mbtns"><button class="btn" data-dir="' + kind + '">Ordner wählen</button><button class="btn" data-clear="' + kind + '">Zurücksetzen</button></div>' : '') + '</div>';
    modal('<h2>Einstellungen</h2>' +
      '<h3>Ansicht</h3>' +
      '<label class="mcheck"><input type="checkbox" id="sContrast"' + (S.contrast ? ' checked' : '') + '> Hoher Kontrast und grössere Schrift</label>' +
      '<label class="mfield"><span>Erklärung mit Bild erscheint nach <b id="sDelayV">' + S.tipDelay + '</b> Sekunden</span><input type="range" id="sDelay" min="1" max="6" step="0.5" value="' + S.tipDelay + '"></label>' +
      '<h3>Speicherorte</h3>' +
      (canPickDir ? '' : '<p class="note warn">Dieser Browser erlaubt keine festen Speicherorte. Dateien landen im Download-Ordner. In Chrome oder Edge geht es.</p>') +
      dirRow('projects', 'Projekte (CAD)', 'Hier werden CAD-Projekte gespeichert und geöffnet.') +
      dirRow('gcode', 'G-Code (z. B. USB-Stick)', 'Hier wird die fertige Druckdatei gespeichert.') +
      '<h3>Einstellungsdatei</h3><p class="muted">Speichert diese Einstellungen als Datei, um sie auf andere Schul-Computer zu übertragen. Die Ordner selbst muss man auf jedem Computer neu wählen, das verlangt der Browser so.</p>' +
      '<div class="mbtns left"><button class="btn" id="sExport">Einstellungsdatei speichern</button><button class="btn" id="sImport">Einstellungsdatei laden</button></div>' +
      '<h3>Lehrperson</h3><div id="teacherZone"><p class="muted">Mehrfarbiger Druck (CFS), Filamentfarben und Passwort. Geschützt mit dem Passwort der Lehrperson.</p><div class="mbtns left"><button class="btn" id="sUnlock">Lehrpersonen-Bereich öffnen</button></div></div>' +
      '<div class="mbtns"><button class="btn primary" id="sClose">Fertig</button></div>', (m, close) => {
      m.querySelector('#sContrast').onchange = (e) => set({ contrast: e.target.checked });
      m.querySelector('#sDelay').oninput = (e) => { m.querySelector('#sDelayV').textContent = e.target.value; set({ tipDelay: +e.target.value }); };
      m.querySelectorAll('[data-dir]').forEach(b => b.onclick = async () => { const h = await chooseDir(b.dataset.dir); if (h) m.querySelector('#f_' + b.dataset.dir).textContent = 'Gewählt: «' + h.name + '»'; });
      m.querySelectorAll('[data-clear]').forEach(b => b.onclick = async () => { await clearDir(b.dataset.clear); m.querySelector('#f_' + b.dataset.clear).textContent = 'Kein Ordner gewählt – Dateien landen im Download-Ordner.'; });
      m.querySelector('#sExport').onclick = () => saveFile('projects', 'al3dprint-einstellungen.json', JSON.stringify({ type: 'schulslicer-settings', version: 1, settings: S }, null, 2), 'application/json');
      m.querySelector('#sImport').onclick = async () => {
        const f = await openFile('projects', ['.json']); if (!f) return;
        try {
          const d = JSON.parse(await f.text());
          if (d.type !== 'schulslicer-settings') throw new Error();
          const n = d.settings || {};
          const prot = (n.multicolor !== S.multicolor) || JSON.stringify(n.slots) !== JSON.stringify(S.slots) || (n.pwHash && n.pwHash !== S.pwHash);
          if (prot && !(await askTeacher('Diese Einstellungsdatei ändert geschützte Einstellungen (Mehrfarbendruck, Farben oder Passwort).'))) return;
          set({ contrast: !!n.contrast, tipDelay: n.tipDelay || 3, multicolor: !!n.multicolor, slots: n.slots || S.slots, pwHash: n.pwHash || S.pwHash });
          close(); openDialog();
        } catch (e) { notice('Datei nicht lesbar', 'Das ist keine Einstellungsdatei von AL3Dprint.'); }
      };
      m.querySelector('#sUnlock').onclick = async () => { if (await askTeacher('Hier kannst du den Mehrfarbendruck freischalten und die Filamentfarben festlegen.')) teacherZone(m.querySelector('#teacherZone')); };
      m.querySelector('#sClose').onclick = close;
    });
  }
  function teacherZone(z) {
    z.innerHTML = '<label class="mcheck"><input type="checkbox" id="tMulti"' + (S.multicolor ? ' checked' : '') + '> Mehrfarbigen Druck mit CFS für Kinder freischalten</label>' +
      '<p class="muted">Kinder sehen dann im CAD die Filament-Fächer 1 bis 4. Den fertigen mehrfarbigen G-Code muss eine Lehrperson mit dem Passwort freigeben.</p>' +
      '<div class="slots">' + S.slots.map((s, i) => '<label class="slot"><span>Fach ' + (i + 1) + '</span><input type="color" data-slot="' + i + '" value="' + s.color + '"><input type="text" data-sname="' + i + '" value="' + s.name.replace(/"/g, '&quot;') + '" aria-label="Name Fach ' + (i + 1) + '"></label>').join('') + '</div>' +
      '<p class="muted">Stelle hier die Farben ein, die im CFS des Druckers geladen sind.</p>' +
      '<label class="mfield">Neues Passwort (leer lassen = unverändert)<input type="password" id="tNewPw" autocomplete="new-password"></label>' +
      '<div class="mbtns left"><button class="btn" id="tSave">Lehrpersonen-Einstellungen speichern</button></div><p class="muted" id="tMsg"></p>';
    z.querySelector('#tSave').onclick = async () => {
      const slots = S.slots.map((s, i) => ({ name: z.querySelector('[data-sname="' + i + '"]').value || ('Fach ' + (i + 1)), color: z.querySelector('[data-slot="' + i + '"]').value }));
      set({ multicolor: z.querySelector('#tMulti').checked, slots });
      const np = z.querySelector('#tNewPw').value;
      if (np) { await setPassword(np); z.querySelector('#tNewPw').value = ''; }
      z.querySelector('#tMsg').textContent = 'Gespeichert.' + (np ? ' Das neue Passwort gilt ab sofort.' : '');
    };
  }

  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', applyContrast);
  return { get, set, onChange, askTeacher, notice, modal, saveFile, openFile, chooseDir, openDialog, isHigh, applyContrast, canPickDir, DEFAULT_PASSWORD };
})();
