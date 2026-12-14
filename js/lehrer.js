'use strict';
/* Lehrerinnen-iPad: Fragen aufnehmen, sortieren und an die Schüler-iPads schicken */
(function () {
  const $ = id => document.getElementById(id);
  const DB = FT.audioDB('lehrer');
  const MAX_MS = 120000;

  let list = FT.store.get('ft.l.list', []);    // [{id, type, sek}] in der Reihenfolge der Fragen
  let room = FT.store.get('ft.l.room', '');
  if (!room) { room = FT.rid(12); FT.store.set('ft.l.room', room); }
  let rec = null;       // laufende Aufnahme
  let player = null, playing = '';
  const kids = new Map();   // Verbindung -> { pos, n }
  let netState = 'connecting';

  const save = () => FT.store.set('ft.l.list', list);
  const meta = () => ({ t: 'set', list: list.map(q => ({ id: q.id, type: q.type })) });
  const broadcast = o => kids.forEach((_, c) => c.send(o));
  const changed = () => { save(); render(); broadcast(meta()); };

  function say(text) { const m = $('meldung'); m.textContent = text || ''; m.hidden = !text; }

  /* ---------- Aufnehmen ---------- */
  // replaceId: diese Frage neu einsprechen, sonst hinten anhängen
  async function record(replaceId) {
    if (rec) return;
    say(''); stopPlay();
    if (!navigator.mediaDevices || !window.MediaRecorder) return say('Aufnehmen geht in diesem Browser nicht. Bitte Safari verwenden.');
    const me = rec = { replaceId: replaceId || '', mr: null, keep: true };
    render();
    let stream;
    try {
      FT.audioMode('play-and-record');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      rec = null; FT.audioMode('playback'); render();
      return say('Das Mikrofon ist nicht freigegeben. Bitte in den Einstellungen für Safari erlauben und die Seite neu laden.');
    }
    const chunks = [], t0 = performance.now();
    const mr = me.mr = new MediaRecorder(stream);
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      clearTimeout(me.timer); clearInterval(me.tick);
      stream.getTracks().forEach(t => t.stop());
      FT.audioMode('playback');
      try {
        const sek = Math.max(1, Math.round((performance.now() - t0) / 1000));
        const type = mr.mimeType || (chunks[0] && chunks[0].type) || 'audio/mp4';
        const data = await new Blob(chunks, { type }).arrayBuffer();
        if (!me.keep) return;
        if (!data.byteLength) return say('Die Aufnahme war leer. Bitte noch einmal.');
        const q = { id: FT.rid(10), type, sek };
        await DB.put({ id: q.id, type, data });
        const i = list.findIndex(x => x.id === me.replaceId);
        if (i >= 0) { DB.del(list[i].id); list[i] = q; } else list.push(q);
        save(); broadcast(meta());
      } catch (e) {
        console.error(e); say('Die Aufnahme konnte nicht gespeichert werden.');
      } finally { rec = null; render(); }
    };
    mr.start();
    me.timer = setTimeout(stopRecord, MAX_MS);
    me.tick = setInterval(() => { me.sek = Math.round((performance.now() - t0) / 1000); paintRecBtn(); }, 500);
    render();
  }
  function stopRecord() { if (rec && rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); }

  function paintRecBtn() {
    const b = $('recBtn');
    b.classList.toggle('laeuft', !!rec);
    if (!rec) { b.textContent = 'Neue Frage aufnehmen'; return; }
    if (!rec.mr) { b.textContent = 'Mikrofon wird gestartet …'; return; }
    const n = list.findIndex(x => x.id === rec.replaceId);
    b.textContent = '■ Fertig: Frage ' + (n >= 0 ? n + 1 : list.length + 1) + ' läuft (' + (rec.sek || 0) + ' s)';
  }

  /* ---------- Anhören ---------- */
  function stopPlay() { if (player) player.stop(); player = null; playing = ''; }
  async function preview(id) {
    if (playing === id) { stopPlay(); return render(); }
    stopPlay();
    FT.unlock();
    const r = await DB.get(id);
    if (!r) return say('Diese Aufnahme fehlt. Bitte neu einsprechen.');
    playing = id;
    const done = () => { if (playing === id) { player = null; playing = ''; render(); } };
    player = FT.play(r, done, () => { done(); say('Abspielen ging nicht.'); });
    render();
  }

  /* ---------- Liste ---------- */
  function btn(text, label, fn, cls) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'knopf klein-knopf ' + (cls || ''); b.textContent = text; b.setAttribute('aria-label', label);
    b.onclick = fn; b.disabled = !!rec;
    return b;
  }
  function move(i, d) {
    const j = i + d; if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; changed();
  }
  function remove(i) {
    if (!confirm('Frage ' + (i + 1) + ' löschen?')) return;
    stopPlay(); DB.del(list[i].id); list.splice(i, 1); changed();
  }
  function render() {
    const ul = $('liste'); ul.textContent = '';
    list.forEach((q, i) => {
      const li = document.createElement('li'); li.className = 'karte frage';
      const name = document.createElement('span'); name.className = 'name'; name.textContent = 'Frage ' + (i + 1) + ' · ' + q.sek + ' s';
      const up = btn('↑', 'Frage ' + (i + 1) + ' nach oben', () => move(i, -1)); up.disabled = !!rec || i === 0;
      const down = btn('↓', 'Frage ' + (i + 1) + ' nach unten', () => move(i, 1)); down.disabled = !!rec || i === list.length - 1;
      li.append(name,
        btn(playing === q.id ? 'Stopp' : 'Anhören', 'Frage ' + (i + 1) + ' anhören', () => preview(q.id)),
        btn('Neu', 'Frage ' + (i + 1) + ' neu einsprechen', () => record(q.id)),
        up, down,
        btn('Löschen', 'Frage ' + (i + 1) + ' löschen', () => remove(i)));
      ul.appendChild(li);
    });
    $('leer').hidden = list.length > 0;
    $('neustart').disabled = !kids.size;
    paintRecBtn(); paintState();
  }
  function paintState() {
    let t;
    if (netState === 'taken') t = 'Diese Seite ist schon einmal offen. Bitte nur ein Fenster verwenden.';
    else if (netState !== 'open') t = 'verbinde … (Internet nötig)';
    else if (!kids.size) t = 'bereit, noch kein Schüler-iPad verbunden';
    else {
      const info = [...kids.values()].map(k => !k.n ? 'verbunden' : k.pos >= k.n ? 'fertig' : 'bei Frage ' + (k.pos + 1) + ' von ' + k.n);
      t = (kids.size === 1 ? 'Schüler-iPad: ' : kids.size + ' Schüler-iPads: ') + info.join(', ');
    }
    $('stand').textContent = t;
  }

  /* ---------- Verbindung ---------- */
  async function sendAudio(c, ids) {
    for (const id of ids) {
      if (!list.some(q => q.id === id)) continue;
      const r = await DB.get(id);
      if (r) c.send({ t: 'audio', id: r.id, type: r.type, data: r.data });
    }
  }
  FT.hostRoom(room, {
    onStatus(s) { netState = s === 'open' ? 'open' : 'connecting'; paintState(); },
    onTaken() { netState = 'taken'; paintState(); },
    onConn(c) {
      c.on('data', d => {
        if (!d) return;
        if (d.t === 'hello') {
          const fresh = !kids.has(c);
          kids.set(c, { pos: 0, n: 0 });
          c.send(meta());
          if (fresh) { $('qrBox').hidden = true; paintQrBtn(); }
          render();
        } else if (d.t === 'want' && Array.isArray(d.ids)) sendAudio(c, d.ids);
        else if (d.t === 'pos' && kids.has(c)) { kids.set(c, { pos: d.i | 0, n: d.n | 0 }); paintState(); }
      });
      c.on('close', () => { kids.delete(c); render(); });
    }
  });

  /* ---------- Knöpfe ---------- */
  function paintQrBtn() { $('qrBtn').textContent = $('qrBox').hidden ? 'QR-Code zeigen' : 'QR-Code ausblenden'; }
  $('qr').appendChild(FT.makeQR(new URL('schueler.html' + FT.netQuery + '#r=' + room, location.href).href));
  $('qrBtn').onclick = () => { $('qrBox').hidden = !$('qrBox').hidden; paintQrBtn(); };
  $('recBtn').onclick = () => { if (rec) stopRecord(); else record(); };
  $('neustart').onclick = () => { broadcast({ t: 'restart' }); say(''); };
  addEventListener('pagehide', () => { if (rec) { rec.keep = false; stopRecord(); } });

  // Beim allerersten Start gleich den QR-Code zeigen
  if (!list.length) $('qrBox').hidden = false;
  paintQrBtn(); render();
})();
