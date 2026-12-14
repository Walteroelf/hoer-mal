'use strict';
/* Lehrkraft-Gerät: Fragen aufnehmen, sortieren und an die Lern-Geräte schicken */
(function () {
  const $ = id => document.getElementById(id);
  const DB = FT.audioDB('lehrer');
  const MAX_MS = 120000;

  let list = FT.store.get('ft.l.list', []);    // [{id, type, sek}] in der Reihenfolge der Fragen
  let room = FT.store.get('ft.l.room', '');
  if (!room) { room = FT.rid(12); FT.store.set('ft.l.room', room); }
  let rec = null;       // laufende Aufnahme
  let player = null, playing = '';
  const kids = new Map();   // Verbindung -> { pos, n, heard, playing, gesendet, zeile }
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
    if (!navigator.mediaDevices || !window.MediaRecorder) return say('Aufnehmen geht in diesem Browser nicht. Bitte Safari, Chrome oder Edge verwenden.');
    const me = rec = { replaceId: replaceId || '', mr: null, keep: true };
    render();
    let stream;
    try {
      FT.audioMode('play-and-record');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      rec = null; FT.audioMode('playback'); render();
      return say('Das Mikrofon ist nicht freigegeben. Bitte im Browser erlauben und die Seite neu laden.');
    }
    const chunks = [], t0 = performance.now();
    const mr = me.mr = FT.recorder(stream);
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      clearTimeout(me.timer); clearInterval(me.tick);
      stream.getTracks().forEach(t => t.stop());
      FT.audioMode('playback');
      try {
        const sek = Math.max(1, Math.round((performance.now() - t0) / 1000));
        const raw = mr.mimeType || (chunks[0] && chunks[0].type) || 'audio/mp4';
        const bytes = await new Blob(chunks, { type: raw }).arrayBuffer();
        if (!me.keep) return;
        if (!bytes.byteLength) return say('Die Aufnahme war leer. Bitte noch einmal.');
        const { data, type } = await FT.portable(bytes, raw);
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
  // Pro verbundenem Lern-Gerät eine Zeile mit „Weiter“, falls dort niemand tippen kann
  function paintKids() {
    const box = $('fern'); let nr = 0;
    kids.forEach((k, c) => {
      nr++;
      if (!k.zeile) {
        const z = k.zeile = document.createElement('div'); z.className = 'karte fern';
        const text = document.createElement('span'); text.className = 'name';
        const b = document.createElement('button'); b.type = 'button'; b.className = 'knopf weiter riesig'; b.textContent = 'Weiter';
        b.onclick = () => {
          const now = kids.get(c);
          if (!now || now.gesendet === now.pos) return;    // zweimal schnell getippt zählt einmal
          now.gesendet = now.pos; c.send({ t: 'next', i: now.pos }); paintKids();
        };
        z.append(text, b); box.appendChild(z);
      }
      const [text, b] = k.zeile.children;
      const wer = kids.size > 1 ? 'Lern-Gerät ' + nr + ': ' : 'Lern-Gerät: ';
      const fertig = k.n > 0 && k.pos >= k.n;
      text.textContent = wer + (!k.n ? 'noch keine Frage' : fertig ? 'alle Fragen geschafft' :
        'Frage ' + (k.pos + 1) + ' von ' + k.n + (k.playing ? ', wird gerade gehört' : k.heard ? ', gehört' : ', noch nicht gehört'));
      b.disabled = !k.n || fertig || k.playing || k.gesendet === k.pos;
    });
    [...box.children].forEach(z => { if (![...kids.values()].some(k => k.zeile === z)) z.remove(); });
  }
  function paintState() {
    let t;
    if (netState === 'taken') t = 'Diese Seite ist schon einmal offen. Bitte nur ein Fenster verwenden.';
    else if (netState !== 'open') t = 'verbinde … (Internet nötig)';
    else if (!kids.size) t = 'bereit, noch kein Lern-Gerät verbunden';
    else t = kids.size === 1 ? 'Lern-Gerät verbunden' : kids.size + ' Lern-Geräte verbunden';
    $('stand').textContent = t;
    paintKids();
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
          kids.set(c, Object.assign(kids.get(c) || {}, { pos: 0, n: 0, gesendet: undefined }));
          c.send(meta());
          if (fresh) { $('qrBox').hidden = true; paintQrBtn(); }
          render();
        } else if (d.t === 'want' && Array.isArray(d.ids)) sendAudio(c, d.ids);
        else if (d.t === 'pos' && kids.has(c)) {
          const k = kids.get(c);
          Object.assign(k, { pos: d.i | 0, n: d.n | 0, heard: !!d.heard, playing: !!d.playing });
          if (k.gesendet !== k.pos) k.gesendet = undefined;
          paintState();
        }
      });
      c.on('close', () => { kids.delete(c); render(); });
    }
  });

  /* ---------- Knöpfe ---------- */
  function paintQrBtn() { $('qrBtn').textContent = $('qrBox').hidden ? 'QR-Code zeigen' : 'QR-Code ausblenden'; }
  const link = new URL('lernen.html' + FT.netQuery + '#r=' + room, location.href).href;
  $('qr').appendChild(FT.makeQR(link));
  // Für Laptops ohne Kamera: Link kopieren und auf dem Lern-Gerät einfügen
  $('kopieren').onclick = async () => {
    try { await navigator.clipboard.writeText(link); $('kopieren').textContent = 'Link kopiert'; }
    catch (e) { prompt('Diesen Link auf dem Lern-Gerät einfügen:', link); }
  };
  $('qrBtn').onclick = () => { $('qrBox').hidden = !$('qrBox').hidden; paintQrBtn(); };
  $('recBtn').onclick = () => { if (rec) stopRecord(); else record(); };
  $('neustart').onclick = () => { broadcast({ t: 'restart' }); say(''); };
  addEventListener('pagehide', () => { if (rec) { rec.keep = false; stopRecord(); } });

  // Beim allerersten Start gleich den QR-Code zeigen
  if (!list.length) $('qrBox').hidden = false;
  paintQrBtn(); render();

  // Fehlt zu einer Frage der Ton (etwa weil das iPad Speicher geleert hat), fliegt sie aus der Liste.
  // Sonst würde das Lern-Gerät ewig auf sie warten und gar keine neuen Fragen übernehmen.
  DB.keys().then(ids => {
    const da = new Set(ids), weg = list.filter(q => !da.has(q.id)).length;
    if (!weg) return;
    list = list.filter(q => da.has(q.id)); changed();
    say(weg === 1 ? 'Eine Aufnahme fehlte und wurde aus der Liste entfernt.' : weg + ' Aufnahmen fehlten und wurden aus der Liste entfernt.');
  }).catch(console.error);
})();
