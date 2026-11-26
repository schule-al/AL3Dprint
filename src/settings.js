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
    folderNames: { stick: '' }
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
  function modal(html, onMount, opt) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !(opt && opt.noEsc)) close(); });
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
  /* Ablage auf dem Stick: ein Grundordner (dort, wo AL3Dprint.html liegt) mit Unterordnern */
  const SUB = { stl: 'STL', gcode: 'G-Code', projects: 'Projekte', root: '' };
  async function chooseDir() {
    if (!canPickDir) return null;
    try {
      const h = await window.showDirectoryPicker({ id: 'al3dprint-stick', mode: 'readwrite' });
      let hasApp = false;
      try { for await (const [n] of h.entries()) { if (/^al3dprint.*\.html$/i.test(n)) { hasApp = true; break; } } } catch (e) { /* egal */ }
      await putHandle('stick', h);
      S.folderNames.stick = h.name; persist();
      for (const k of ['stl', 'gcode', 'projects']) { try { await h.getDirectoryHandle(SUB[k], { create: true }); } catch (e) { /* später */ } }
      return { h, hasApp };
    } catch (e) { return null; }
  }
  async function clearDir() { await putHandle('stick', null); S.folderNames.stick = ''; persist(); }
  async function permitted(h, ask) {
    try {
      if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
      if (!ask) return false;
      return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
    } catch (e) { return false; }
  }
  /* Beim Start einmal um Erlaubnis bitten (braucht einen Klick) */
  async function unlockStick() {
    const h = canPickDir ? await getHandle('stick') : null;
    if (!h) return false;
    return permitted(h, true);
  }
  async function stickStatus() {
    const h = canPickDir ? await getHandle('stick') : null;
    if (!h) return { set: false };
    return { set: true, name: h.name, ok: await permitted(h, false) };
  }
  /* Speichert eine Datei: in den passenden Unterordner auf dem Stick, sonst als normaler Download */
  async function saveFile(kind, name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    const h = canPickDir ? await getHandle('stick') : null;
    if (h && await permitted(h, true)) {
      try {
        const sub = SUB[kind] ? await h.getDirectoryHandle(SUB[kind], { create: true }) : h;
        const fh = await sub.getFileHandle(name, { create: true });
        const w = await fh.createWritable(); await w.write(blob); await w.close();
        return { where: 'folder', folder: h.name + (SUB[kind] ? '/' + SUB[kind] : '') };
      } catch (e) {
        await notice('Stick nicht gefunden', 'Der Ordner «' + h.name + '» ist nicht erreichbar. Steckt der Stick? Die Datei wird jetzt in den Download-Ordner gespeichert. Unter Einstellungen kannst du den Ordner neu wählen.');
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return { where: 'download' };
  }
  /* Datei öffnen: wenn möglich direkt im passenden Ordner auf dem Stick beginnen */
  async function openFile(kind, accept) {
    if ('showOpenFilePicker' in window) {
      try {
        let start = null;
        const h = await getHandle('stick');
        if (h && await permitted(h, false)) { try { start = SUB[kind] ? await h.getDirectoryHandle(SUB[kind], { create: true }) : h; } catch (e) { start = null; } }
        const opts = { types: [{ description: 'Dateien', accept: { 'application/octet-stream': accept } }], multiple: false };
        if (start) opts.startIn = start;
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

  /* ---------- Wer arbeitet? Name und Projekt ---------- */
  const SKEY = 'al3dprint-session';
  let who = (() => { try { return JSON.parse(sessionStorage.getItem(SKEY)) || null; } catch (e) { return null; } })();
  const whoListeners = [];
  function session() { return who; }
  function setSession(kid, project) {
    who = { kid: kid.trim(), project: project.trim() };
    try { sessionStorage.setItem(SKEY, JSON.stringify(who)); } catch (e) { /* egal */ }
    updateWhoChip(); whoListeners.forEach(f => f(who));
  }
  function onSession(f) { whoListeners.push(f); }
  function setProject(project) { if (who) setSession(who.kid, project); }
  const clean = (t) => String(t || '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  /* Dateiname: Datum_Uhrzeit_Name_Projekt(_Zusatz).endung */
  function fileName(ext, extra) {
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
    const stamp = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes());
    const parts = [stamp, clean(who && who.kid) || 'ohne-Name', clean(who && who.project) || 'Projekt'];
    if (extra) parts.push(clean(extra));
    return parts.join('_') + '.' + ext;
  }
  function updateWhoChip() {
    const b = document.getElementById('whoBtn'); if (!b) return;
    b.querySelector('span').textContent = who ? who.kid + ' · ' + who.project : 'Wer arbeitet?';
  }
  /* Startfenster: Vorname und Projektname, Stick-Ordner freigeben */
  function askWho(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      const last = opts.lastProject;
      modal('<h2>' + (opts.title || 'Willkommen bei AL3Dprint') + '</h2>' +
        '<p>Bevor du beginnst: Wie heisst du, und wie heisst dein Projekt? Dein Name kommt in jeden Dateinamen. So weiss deine Lehrperson, wem welcher Druck gehört.</p>' +
        '<label class="mfield">Dein Vorname<input type="text" id="wKid" maxlength="30" autocomplete="off" value="' + esc(opts.kid || (who && who.kid) || '') + '" placeholder="z. B. Lea"></label>' +
        '<label class="mfield">Name deines Projekts<input type="text" id="wProj" maxlength="30" autocomplete="off" value="' + esc(opts.project || '') + '" placeholder="z. B. Schlüsselanhänger"></label>' +
        (last ? '<label class="mcheck"><input type="checkbox" id="wCont"> Am letzten Projekt auf diesem Computer weiterarbeiten: «' + esc(last.name) + '»' + (last.kid ? ' von ' + esc(last.kid) : '') + '</label>' : '') +
        '<p class="muted" id="wPreview"></p>' +
        '<div class="note" id="wStick"></div>' +
        '<p class="merr" id="wErr" hidden>Bitte gib deinen Vornamen und einen Projektnamen ein.</p>' +
        '<div class="mbtns">' + (opts.cancel ? '<button class="btn" id="wNo">Abbrechen</button>' : '') + '<button class="btn primary" id="wOk">Los geht\'s</button></div>', async (m, close) => {
        const kid = m.querySelector('#wKid'), proj = m.querySelector('#wProj'), cont = m.querySelector('#wCont');
        const prev = () => { const keep = who; who = { kid: kid.value, project: proj.value }; m.querySelector('#wPreview').textContent = 'Deine Dateien heissen dann zum Beispiel: ' + fileName('gcode', 'K2'); who = keep; };
        kid.oninput = prev; proj.oninput = prev; prev();
        if (cont) cont.onchange = () => { if (cont.checked && !proj.value.trim()) proj.value = last.name; prev(); };
        const st = await stickStatus();
        const box = m.querySelector('#wStick');
        if (!canPickDir) box.innerHTML = 'Dieser Browser kann nicht direkt auf den Stick speichern. Dateien landen im Download-Ordner.';
        else if (!st.set) box.innerHTML = '<b>Speicherort:</b> Noch kein Ordner gewählt. Dateien landen im Download-Ordner. <button class="btn" id="wPick">Ordner auf dem Stick wählen</button>';
        else box.innerHTML = '<b>Speicherort:</b> Ordner «' + esc(st.name) + '» mit den Unterordnern STL, G-Code und Projekte.' + (st.ok ? '' : ' Beim Klick auf «Los geht\'s» fragt der Browser einmal nach der Erlaubnis.');
        const pick = m.querySelector('#wPick');
        if (pick) pick.onclick = async () => { const r = await chooseDir(); if (r) box.innerHTML = '<b>Speicherort:</b> Ordner «' + esc(r.h.name) + '» gewählt.' + (r.hasApp ? '' : ' Hinweis: In diesem Ordner liegt AL3Dprint.html nicht.'); };
        const go = async () => {
          if (!kid.value.trim() || !proj.value.trim()) { m.querySelector('#wErr').hidden = false; return; }
          if (st.set && !st.ok) await unlockStick();
          setSession(kid.value, proj.value);
          close(); resolve({ kid: who.kid, project: who.project, cont: !!(cont && cont.checked) });
        };
        m.querySelector('#wOk').onclick = go;
        proj.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        const no = m.querySelector('#wNo'); if (no) no.onclick = () => { close(); resolve(null); };
      }, { noEsc: !opts.cancel });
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
    void dirRow;
    modal('<h2>Einstellungen</h2>' +
      '<h3>Ansicht</h3>' +
      '<label class="mcheck"><input type="checkbox" id="sContrast"' + (S.contrast ? ' checked' : '') + '> Hoher Kontrast und grössere Schrift</label>' +
      '<label class="mfield"><span>Erklärung mit Bild erscheint nach <b id="sDelayV">' + S.tipDelay + '</b> Sekunden</span><input type="range" id="sDelay" min="1" max="6" step="0.5" value="' + S.tipDelay + '"></label>' +
      '<h3>Speicherorte</h3>' +
      (canPickDir ? '' : '<p class="note warn">Dieser Browser erlaubt keine festen Speicherorte. Dateien landen im Download-Ordner. In Chrome oder Edge geht es.</p>') +
      dirRow('stick', 'Ordner auf dem Stick', 'Wähle den Ordner, in dem AL3Dprint.html liegt. Darin entstehen die Unterordner <b>STL</b>, <b>G-Code</b> und <b>Projekte</b>. Jede Datei heisst Datum_Uhrzeit_Vorname_Projekt, z. B. ' + fileName('gcode', 'K2') + '. Auf jedem Computer einmal wählen.') +
      '<h3>Einstellungsdatei</h3><p class="muted">Speichert diese Einstellungen als Datei, um sie auf andere Schul-Computer zu übertragen. Die Ordner selbst muss man auf jedem Computer neu wählen, das verlangt der Browser so.</p>' +
      '<div class="mbtns left"><button class="btn" id="sExport">Einstellungsdatei speichern</button><button class="btn" id="sImport">Einstellungsdatei laden</button></div>' +
      '<h3>Lehrperson</h3><div id="teacherZone"><p class="muted">Mehrfarbiger Druck (CFS), Filamentfarben und Passwort. Geschützt mit dem Passwort der Lehrperson.</p><div class="mbtns left"><button class="btn" id="sUnlock">Lehrpersonen-Bereich öffnen</button></div></div>' +
      '<div class="mbtns"><button class="btn primary" id="sClose">Fertig</button></div>', (m, close) => {
      m.querySelector('#sContrast').onchange = (e) => set({ contrast: e.target.checked });
      m.querySelector('#sDelay').oninput = (e) => { m.querySelector('#sDelayV').textContent = e.target.value; set({ tipDelay: +e.target.value }); };
      m.querySelectorAll('[data-dir]').forEach(b => b.onclick = async () => { const r = await chooseDir(); if (r) m.querySelector('#f_stick').textContent = 'Gewählt: «' + r.h.name + '»' + (r.hasApp ? '' : ' – Achtung: Hier liegt AL3Dprint.html nicht.'); });
      m.querySelectorAll('[data-clear]').forEach(b => b.onclick = async () => { await clearDir(); m.querySelector('#f_stick').textContent = 'Kein Ordner gewählt – Dateien landen im Download-Ordner.'; });
      m.querySelector('#sExport').onclick = () => saveFile('root', 'al3dprint-einstellungen.json', JSON.stringify({ type: 'schulslicer-settings', version: 1, settings: S }, null, 2), 'application/json');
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
  return { get, set, onChange, askTeacher, notice, modal, saveFile, openFile, chooseDir, openDialog, isHigh, applyContrast, canPickDir, DEFAULT_PASSWORD,
    session, setSession, setProject, onSession, fileName, askWho, unlockStick, stickStatus, updateWhoChip };
})();
