'use strict';
/*
  Lern-Gerät.
  Der Taster spielt immer nur die aktuelle Frage ab. Zur nächsten Frage führt ausschließlich
  ein Antippen von „Weiter“ (hier oder auf dem Lehrkraft-Gerät), nie eine Taste.
*/
(function () {
  const $ = id => document.getElementById(id);
  const DB = FT.audioDB('schueler');
  const MOD = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'Unidentified'];
  const LABELS = { ' ': 'Leertaste', Enter: 'Enter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts', ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', Tab: 'Tab', Escape: 'Escape', Backspace: 'Löschtaste', PageUp: 'Bild hoch', PageDown: 'Bild runter' };
  const keyLabel = k => LABELS[k] || (k.length === 1 ? k.toUpperCase() : k);

  let room = FT.store.get('ft.s.room', '');
  let list = FT.store.get('ft.s.list', []);          // Ids der Fragen in Reihenfolge
  let pos = FT.store.get('ft.s.pos', 0);             // aktuelle Frage, pos === list.length heißt fertig
  let heard = FT.store.get('ft.s.heard', false);     // aktuelle Frage schon ganz gehört
  const cfg = Object.assign({ keys: [], lockMs: 400 }, FT.store.get('ft.s.cfg', {}));   // keys leer: jede Taste zählt
  let link = null, online = false, incoming = null;  // incoming: neue Fragenliste, deren Töne noch fehlen
  let player = null, lastPress = 0, started = false, settings = false, learning = false, scanning = null, note = '';

  const savePos = () => { FT.store.set('ft.s.pos', pos); FT.store.set('ft.s.heard', heard); };
  const report = () => { if (link) link.send({ t: 'pos', i: pos, n: list.length, heard, playing: !!player }); };

  /* ---------- Anzeige ---------- */
  function render() {
    const view = !room ? 'vKoppeln' : !list.length ? 'vWarten' : pos >= list.length ? 'vFertig' : 'vFrage';
    ['vKoppeln', 'vWarten', 'vFertig', 'vFrage'].forEach(v => { $(v).hidden = v !== view; });
    $('start').hidden = !room || started;
    $('gear').hidden = !room;
    $('nummer').textContent = view === 'vFrage' ? 'Frage ' + (pos + 1) + ' von ' + list.length : '';
    $('stand').textContent = !room ? '' : online ? 'verbunden' : 'nicht verbunden';
    $('play').classList.toggle('spielt', !!player);
    $('hinweis').textContent = note || (player ? 'Hör gut zu …' : heard ? 'Noch einmal hören: Taster oder Bildschirm.' : 'Drücke den Taster oder tippe auf den Bildschirm.');
    $('weiter').style.visibility = heard && !player ? 'visible' : 'hidden';
    report();                                           // das Lehrkraft-Gerät zeigt denselben Stand
  }

  /* ---------- Fragen ---------- */
  function stopPlay() { if (player) player.stop(); player = null; }

  async function playCurrent() {
    if (player || pos >= list.length) return;          // während der Frage passiert nichts
    const id = list[pos], token = {};
    note = '';
    player = { stop() { token.off = true; } };          // sofort belegt, damit Doppeldrücke nichts auslösen
    FT.unlock(); render();
    let rec = null;
    try { rec = await DB.get(id); } catch (e) { console.error(e); }
    if (token.off) return;
    const fail = () => { player = null; note = 'Ton ging nicht. Bitte noch einmal drücken oder den Bildschirm antippen.'; render(); };
    if (!rec) return fail();
    player = FT.play(rec, () => { player = null; heard = true; savePos(); render(); }, fail);
    render();
  }

  function goTo(i) { stopPlay(); pos = i; heard = false; note = ''; savePos(); render(); }

  // Nur echtes Antippen zählt. Ein durch eine Taste ausgelöster Klick hat detail === 0.
  const touchOnly = (el, fn) => el.addEventListener('click', e => { if (e.detail === 0) return; el.blur(); fn(); });
  touchOnly($('weiter'), () => { if (heard && !player && pos < list.length) goTo(pos + 1); });
  touchOnly($('vonVorne'), () => goTo(0));
  // Die ganze Fläche spielt ab. Der Streifen um „Weiter“ zählt nicht, damit Doppeltippen dort nichts abspielt.
  $('vFrage').addEventListener('click', e => {
    if (e.target.closest('.weiterplatz')) return;
    if (e.target.closest('#play') && e.detail === 0) return;   // durch eine Taste ausgelöst
    playCurrent();
  });
  touchOnly($('startBtn'), () => { started = true; FT.audioMode('playback'); FT.unlock(); render(); });

  /* ---------- Taster ---------- */
  const counts = key => !cfg.keys.length || cfg.keys.includes(key);
  const saveCfg = () => FT.store.set('ft.s.cfg', cfg);

  document.addEventListener('keydown', e => {
    if (MOD.includes(e.key) || e.metaKey || e.ctrlKey) return;
    if (e.target.id === 'linkFeld') return;            // hier darf getippt werden
    if (e.target.matches && e.target.matches('select') && !learning) return;
    e.preventDefault();                                 // keine Taste darf je einen Knopf auslösen
    if (e.repeat) return;
    if (learning) {
      learning = false;
      if (!cfg.keys.includes(e.key)) cfg.keys.push(e.key);
      saveCfg(); paintSettings();
      $('test').textContent = 'Angelernt: ' + keyLabel(e.key);
      return;
    }
    if (settings) {
      $('test').textContent = 'Angekommen: ' + keyLabel(e.key) + (counts(e.key) ? ' (zählt)' : ' (zählt nicht)');
      return;
    }
    if (!room || !started || !counts(e.key)) return;
    const now = performance.now();
    if (now - lastPress < cfg.lockMs) return;
    lastPress = now;
    playCurrent();
  }, true);
  document.addEventListener('keyup', e => {
    if (!(e.target.matches && e.target.matches('select,#linkFeld'))) e.preventDefault();
  }, true);

  /* ---------- Einstellungen (Zahnrad 1 Sekunde halten) ---------- */
  function paintSettings() {
    $('tasten').textContent = cfg.keys.length ? cfg.keys.map(keyLabel).join(', ') : 'jede Taste';
    $('sperre').value = String(cfg.lockMs);
    $('anlernen').textContent = learning ? 'Jetzt den Taster drücken …' : 'Taster anlernen';
  }
  let gearT = null;
  $('gear').addEventListener('pointerdown', () => {
    clearTimeout(gearT);
    gearT = setTimeout(() => {
      stopPlay(); settings = true; learning = false;
      $('test').textContent = 'Taster testen: jetzt drücken …';
      paintSettings(); $('einst').hidden = false; render();
    }, 900);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('gear').addEventListener(ev, () => clearTimeout(gearT)));
  function closeSettings() { settings = learning = false; $('einst').hidden = true; render(); }
  touchOnly($('fertig'), closeSettings);
  touchOnly($('anlernen'), () => { learning = true; paintSettings(); });
  touchOnly($('loeschen'), () => { cfg.keys = []; learning = false; saveCfg(); paintSettings(); });
  touchOnly($('neustart'), () => { goTo(0); closeSettings(); });
  touchOnly($('neuKoppeln'), () => { closeSettings(); couple(''); });
  $('sperre').addEventListener('change', () => { cfg.lockMs = Number($('sperre').value); saveCfg(); $('sperre').blur(); });

  /* ---------- Neue Fragen vom Lehrkraft-Gerät ---------- */
  async function takeSet(items) {
    const job = incoming = { ids: items.map(q => q.id), missing: new Set() };
    const have = new Set(await DB.keys());
    if (incoming !== job) return;
    job.ids.forEach(id => { if (!have.has(id)) job.missing.add(id); });
    if (job.missing.size) link.send({ t: 'want', ids: [...job.missing] });
    else apply(job);
  }
  async function takeAudio(d) {
    const data = new Uint8Array(d.data).slice().buffer;
    await DB.put({ id: d.id, type: d.type, data });
    if (incoming && incoming.missing.delete(d.id) && !incoming.missing.size) apply(incoming);
  }
  // Erst wenn alle Töne da sind, wird die Liste getauscht
  function apply(job) {
    incoming = null;
    const cur = list[pos], old = list;
    const same = job.ids.join() === old.join();
    if (!same) {
      let next;
      if (cur && job.ids.includes(cur)) next = job.ids.indexOf(cur);
      else if (!old.some(id => job.ids.includes(id))) next = 0;       // lauter neue Fragen
      else next = Math.min(pos, job.ids.length);
      if (job.ids[next] !== cur) { stopPlay(); heard = false; note = ''; }
      list = job.ids; pos = next;
      FT.store.set('ft.s.list', list); savePos();
      old.filter(id => !list.includes(id)).forEach(id => DB.del(id));
    }
    render();
  }

  function connect() {
    if (link) link.close();
    link = null; online = false; incoming = null;
    if (!room) return;
    link = FT.joinRoom(room, {
      onStatus(s) { const on = s === 'open'; if (on !== online) { online = on; render(); } },
      onOpen() { online = true; link.send({ t: 'hello' }); render(); },
      onData(d) {
        if (!d) return;
        if (d.t === 'set' && Array.isArray(d.list)) takeSet(d.list).catch(console.error);
        else if (d.t === 'audio') takeAudio(d).catch(e => { console.error(e); note = 'Speichern ging nicht.'; render(); });
        else if (d.t === 'restart') goTo(0);
        // „Weiter“ vom Lehrkraft-Gerät: nur wenn hier noch dieselbe Frage dran ist, sonst würde eine übersprungen
        else if (d.t === 'next' && d.i === pos && pos < list.length && !player) goTo(pos + 1);
      }
    });
  }

  /* ---------- Koppeln ---------- */
  function couple(r) {
    if (r !== room) {
      stopPlay();
      list.forEach(id => DB.del(id));
      room = r; list = []; pos = 0; heard = false; note = '';
      FT.store.set('ft.s.room', room); FT.store.set('ft.s.list', list); savePos();
    }
    render(); connect();
  }

  function scanMsg(t) { $('scanMeldung').textContent = t || ''; $('scanMeldung').hidden = !t; }
  function stopScan() {
    if (!scanning) return;
    scanning.stop = true; clearTimeout(scanning.timer);
    if (scanning.stream) scanning.stream.getTracks().forEach(t => t.stop());
    scanning = null;
    $('video').srcObject = null; $('video').hidden = true; $('scanStop').hidden = true; $('scanBtn').hidden = false;
  }
  async function startScan() {
    if (scanning) return;
    scanMsg('');
    const job = scanning = {}, video = $('video');
    $('scanBtn').hidden = true; $('scanStop').hidden = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (job.stop) return stream.getTracks().forEach(t => t.stop());
      job.stream = stream; video.srcObject = stream; video.muted = true; video.hidden = false;
      await video.play();
    } catch (e) {
      if (job.stop) return;
      stopScan(); return scanMsg('Die Kamera ist nicht freigegeben. Bitte in den Einstellungen erlauben.');
    }
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    (function look() {
      if (job.stop) return;
      if (video.videoWidth) {
        const k = Math.min(1, 800 / video.videoWidth);
        c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
        g.drawImage(video, 0, 0, c.width, c.height);
        const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (hit) {
          const r = FT.roomFrom(hit.data);
          if (r) { stopScan(); scanMsg(''); started = true; FT.unlock(); return couple(r); }
          scanMsg('Das ist nicht der QR-Code vom Lehrkraft-Gerät.');
        }
      }
      job.timer = setTimeout(look, 150);
    })();
  }
  $('scanBtn').onclick = () => { FT.unlock(); startScan(); };
  $('scanStop').onclick = stopScan;
  $('linkForm').addEventListener('submit', e => {
    e.preventDefault();
    const r = FT.roomFrom($('linkFeld').value.trim());
    if (!r) return scanMsg('Das ist nicht der Link vom Lehrkraft-Gerät.');
    stopScan(); scanMsg(''); $('linkFeld').value = ''; $('linkFeld').blur(); started = true; FT.unlock(); couple(r);
  });

  // iPad war im Ruhezustand oder die App im Hintergrund: Verbindung neu aufbauen, hängende Wiedergabe lösen.
  // Ein nicht mehr laufender Ton-Baustein wird verworfen, der nächste Druck oder Tipp legt einen neuen an.
  function wiederda() {
    if (document.visibilityState !== 'visible') return;
    stopPlay(); note = '';
    if (!FT.audioRunning()) FT.resetAudio();
    render();
    if (room && !online) connect();
  }
  document.addEventListener('visibilitychange', wiederda);
  addEventListener('pageshow', wiederda);
  FT.audioMode('playback');

  // Aufruf über den QR-Code mit der Kamera-App
  const fromUrl = FT.roomFrom(location.hash);
  if (fromUrl) history.replaceState(null, '', location.pathname + location.search);
  couple(fromUrl || room);
})();
