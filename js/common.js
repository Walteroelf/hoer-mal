'use strict';
/* Hör mal!: gemeinsame Hilfen (Speicher, Aufnahmen, QR, Ton) */
window.FT = window.FT || {};
(function (FT) {
  FT.VERSION = '1.0.0';
  FT.PREFIX = 'hoer-mal-kme-';
  FT.qs = new URLSearchParams(location.search);
  // ?net=bc: Testbetrieb ohne Internet, alle Seiten im selben Browser (BroadcastChannel)
  FT.NET = FT.qs.get('net') === 'bc' ? 'bc' : 'peer';
  FT.netQuery = FT.NET === 'bc' ? '?net=bc' : '';

  FT.rid = function (n) {
    n = n || 8;
    const c = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(n));
    let s = '';
    for (let i = 0; i < n; i++) s += c[r[i] % c.length];
    return s;
  };
  // Der Raum-Code steht nur im QR-Code. Er ist lang, damit ihn niemand erraten kann.
  FT.roomFrom = text => { const m = /[#&]r=([a-z0-9]{12})(?![a-z0-9])/.exec(String(text || '')); return m ? m[1] : ''; };

  FT.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  FT.Emitter = class {
    constructor() { this._h = {}; }
    on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; }
    emit(e, ...a) { (this._h[e] || []).slice().forEach(f => { try { f(...a); } catch (err) { console.error(err); } }); }
  };

  /* ---------- Aufnahmen (IndexedDB, bleiben auf dem Gerät) ---------- */
  // name: 'lehrer' oder 'schueler', damit sich beide Seiten im selben Browser nicht stören
  FT.audioDB = function (name) {
    let dbp = null;
    // Safari beendet die Verbindung zum Speicher gern, wenn die App im Hintergrund war. Dann gibt es eine neue.
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('hoer-mal-' + name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'id' });
      r.onsuccess = () => {
        const db = r.result;
        db.onclose = db.onversionchange = () => { dbp = null; try { db.close(); } catch (e) { /* egal */ } };
        res(db);
      };
      r.onerror = () => { dbp = null; rej(r.error); };
    }));
    const once = (mode, fn) => open().then(db => new Promise((res, rej) => {
      try {
        const t = db.transaction('q', mode), q = fn(t.objectStore('q'));
        t.oncomplete = () => res(q && q.result);
        t.onerror = t.onabort = () => rej(t.error || new Error('Speicher abgebrochen'));
      } catch (e) { rej(e); }
    }));
    // Antwortet der Speicher nicht in 4 s oder meldet einen Fehler, wird einmal mit neuer Verbindung wiederholt.
    // Alle Aufträge (lesen, schreiben, löschen) sind gefahrlos wiederholbar.
    const run = async (mode, fn) => {
      for (let versuch = 0; ; versuch++) {
        let timer;
        try {
          return await Promise.race([once(mode, fn), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('Speicher antwortet nicht')), 4000); })]);
        } catch (e) {
          dbp = null;
          if (versuch >= 1) throw e;
        } finally { clearTimeout(timer); }
      }
    };
    return {
      get: id => run('readonly', s => s.get(id)),
      put: rec => run('readwrite', s => s.put(rec)),
      del: id => run('readwrite', s => s.delete(id)),
      keys: () => run('readonly', s => s.getAllKeys())
    };
  };

  /* ---------- Ton ---------- */
  let actx = null;
  // iPadOS: 'playback' spielt auch bei stumm geschaltetem iPad, 'play-and-record' erlaubt das Mikrofon
  FT.audioMode = m => { try { if (navigator.audioSession) navigator.audioSession.type = m; } catch (e) { /* egal */ } };
  FT.unlock = function () {
    try {
      if (!actx || actx.state === 'closed') actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state !== 'running') actx.resume();
    } catch (e) { console.error(e); }
    return actx;
  };
  // Ein festgefahrener Ton-Baustein (iPad nach Ruhezustand oder Anruf) wird verworfen. Der nächste Druck legt einen neuen an.
  FT.resetAudio = function () { const c = actx; actx = null; try { c && c.close(); } catch (e) { /* egal */ } };
  FT.audioRunning = () => !!actx && actx.state === 'running'; 
  // Spielt eine Aufnahme ab. Gibt { stop() } zurück, onEnd kommt genau einmal.
  FT.play = function (rec, onEnd, onError) {
    let src = null, done = false, wache = null;
    const finish = cb => { if (done) return; done = true; clearTimeout(wache); cb && cb(); };
    const end = () => finish(onEnd);
    const fail = e => { console.error(e); finish(() => onError && onError(e)); };
    FT.audioMode('playback');
    const ctx = FT.unlock();
    // Wächter 1: Startet der Ton nicht binnen 6 s (Entschlüsseln hängt, Ton gesperrt), ist der Taster wieder frei
    wache = setTimeout(() => { FT.resetAudio(); fail(new Error('Ton startet nicht')); }, 6000);
    new Promise((res, rej) => ctx.decodeAudioData(rec.data.slice(0), res, rej)).then(async buf => {
      // Nach dem Ruhezustand oder einer Aufnahme braucht das iPad einen Moment, bis der Ton wieder läuft
      if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 800))]);
      if (done) return;
      if (ctx.state !== 'running') { FT.resetAudio(); return fail(new Error('Ton ist gesperrt')); }
      src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.onended = end; src.start();
      // Wächter 2: meldet das iPad das Ende nicht, bleibt der Taster trotzdem nicht blockiert
      clearTimeout(wache); wache = setTimeout(end, buf.duration * 1000 + 1500);
    }).catch(fail);
    return { stop() { finish(); try { src && src.stop(); } catch (e) { /* egal */ } } };
  };

  // Aufnahmen vom Laptop müssen auch auf dem iPad laufen: AAC (mp4) bleibt, alles andere wird zu WAV.
  FT.recorder = stream => {
    const aac = 'audio/mp4;codecs=mp4a.40.2';
    return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(aac) ? new MediaRecorder(stream, { mimeType: aac }) : new MediaRecorder(stream);
  };
  FT.portable = async function (data, type) {
    if (/^audio\/(mp4|x-m4a|aac|wav)/.test(type) && !/opus/i.test(type)) return { data, type };
    const ctx = FT.unlock(), rate = 22050;
    const buf = await new Promise((res, rej) => ctx.decodeAudioData(data.slice(0), res, rej));
    const off = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate), src = off.createBufferSource();
    src.buffer = buf; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const text = (at, t) => { for (let i = 0; i < t.length; i++) out.setUint8(at + i, t.charCodeAt(i)); };
    text(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
    text(36, 'data'); out.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return { data: out.buffer, type: 'audio/wav' };
  };

  FT.makeQR = function (url) {
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    const n = qr.getModuleCount(), cell = 8, q = 4, size = (n + q * 2) * cell;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#0D2B4E';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect((k + q) * cell, (r + q) * cell, cell, cell);
    return c;
  };

  /* ---------- Offline ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})(window.FT);
