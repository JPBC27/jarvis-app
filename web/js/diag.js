/* Jarvis · Fase 0 — diagnóstico.
   Cada prueba muestra su resultado y lo registra en la hoja Fase0_Log del Sheet. */
(function () {
  'use strict';

  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plugin = (name) => (isNative ? Cap.registerPlugin(name) : null);

  const Steps = plugin('StepCounter');
  const Health = plugin('Health');
  const Geo = plugin('BackgroundGeolocation');
  const Speech = plugin('SpeechRecognition');
  const TTS = plugin('TextToSpeech');
  const Notif = plugin('LocalNotifications');
  const Device = plugin('Device');
  const Http = window.capacitorExports ? window.capacitorExports.CapacitorHttp : null;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } }
  };

  function show(id, text, kind) {
    const el = $(id);
    el.textContent = text;
    el.className = 'res' + (kind ? ' ' + kind : '');
  }

  function needNative(id) {
    if (isNative) return false;
    show(id, 'Solo funciona dentro de la app de Android.', 'err');
    return true;
  }

  // ---------- Backend ----------
  async function api(accion, datos) {
    const url = LS.get('url', '');
    const token = LS.get('token', '');
    if (!url || !token) throw new Error('Falta la URL o el token (sección Conexión).');
    const body = JSON.stringify({ token: token, accion: accion, datos: datos || {} });

    let text;
    if (isNative && Http) {
      // HTTP nativo: sin CORS y sin el freno que Android pone a la WebView en segundo plano.
      let r = await Http.post({ url: url, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: body, responseType: 'text' });
      const loc = r.headers && (r.headers.Location || r.headers.location);
      if ((r.status === 302 || r.status === 301) && loc) {
        r = await Http.get({ url: loc, responseType: 'text' });
      }
      text = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
    } else {
      // Reglas de Brío: text/plain, sin headers propios, token en el body.
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow' });
      text = await r.text();
    }
    let json;
    try { json = JSON.parse(text); } catch (e) { throw new Error('Respuesta no válida: ' + text.slice(0, 160)); }
    if (!json.ok) throw new Error(json.error || 'Error del backend');
    return json.datos;
  }

  async function logResult(prueba, resultado, detalle) {
    try { await api('log', { prueba: prueba, resultado: resultado, detalle: detalle }); } catch (e) { /* la prueba igual se muestra */ }
  }

  async function bateria() {
    try { const b = await Device.getBatteryInfo(); return b.batteryLevel != null ? Math.round(b.batteryLevel * 100) : ''; } catch (e) { return ''; }
  }

  // ---------- Conexión ----------
  function guardar() {
    LS.set('url', $('url').value.trim());
    LS.set('token', $('token').value.trim());
    show('r-ping', 'Guardado.', 'ok');
  }

  async function ping() {
    show('r-ping', 'Probando…');
    try {
      const d = await api('ping');
      show('r-ping', 'PASA · backend responde (' + d.hora + ')', 'ok');
    } catch (e) { show('r-ping', 'FALLA · ' + e.message, 'err'); }
  }

  // ---------- T1 ----------
  async function t1() {
    if (needNative('r-t1')) return;
    try {
      const i = await Device.getInfo();
      const txt = 'PASA · ' + i.manufacturer + ' ' + i.model + ' · Android ' + i.osVersion + ' · WebView ' + (i.webViewVersion || '?');
      show('r-t1', txt, 'ok');
      logResult('T1', 'PASA', txt);
    } catch (e) { show('r-t1', 'FALLA · ' + e.message, 'err'); logResult('T1', 'FALLA', e.message); }
  }

  // ---------- T2 ----------
  async function t2Perm() {
    if (needNative('r-t2')) return;
    try {
      const a = await Steps.isAvailable();
      if (!a.available) { show('r-t2', 'FALLA · este celular no tiene sensor de pasos.', 'err'); logResult('T2', 'FALLA', 'sin sensor'); return; }
      const p = await Steps.requestActivityPermission();
      show('r-t2', 'Permiso: ' + p.permission, p.permission === 'granted' ? 'ok' : 'err');
    } catch (e) { show('r-t2', 'FALLA · ' + e.message, 'err'); }
  }

  async function leerPasos() {
    const r = await Steps.read();
    const muestras = LS.get('pasos', []);
    muestras.push({ ts: r.ts, total: r.steps, boot: r.bootTime });
    LS.set('pasos', muestras.slice(-500));
    return r;
  }

  async function t2Leer() {
    if (needNative('r-t2')) return;
    try {
      const prev = LS.get('t2_base', null);
      const r = await leerPasos();
      if (!prev) {
        LS.set('t2_base', r.steps);
        show('r-t2', 'Lectura inicial: ' + r.steps + ' (pasos desde que se encendió el celular).\nAhora camina 100 pasos y vuelve a leer.', 'ok');
        return;
      }
      const diff = r.steps - prev;
      const ok = diff >= 85 && diff <= 115;
      const txt = (ok ? 'PASA' : 'REVISAR') + ' · diferencia ' + diff + ' pasos (esperado ~100).';
      show('r-t2', txt + '\nToca otra vez para una nueva medición.', ok ? 'ok' : 'err');
      LS.set('t2_base', null);
      logResult('T2', ok ? 'PASA' : 'REVISAR', 'diferencia ' + diff);
    } catch (e) {
      show('r-t2', 'FALLA · ' + e.message + (e.code === 'NO_PERMISSION' ? '\nToca "Dar permiso" primero.' : ''), 'err');
    }
  }

  // ---------- T3 ----------
  async function t3() {
    if (needNative('r-t3')) return;
    try {
      const a = await Health.isAvailable();
      if (!a.available) {
        const txt = 'NO DISPONIBLE · ' + (a.reason || 'Health Connect no está en este celular') + '\nEs lo esperado en Android 10: Jarvis usará el sensor (T2).';
        show('r-t3', txt, 'ok');
        logResult('T3', 'NO DISPONIBLE', a.reason || '');
        return;
      }
      await Health.requestAuthorization({ read: ['steps', 'distance', 'calories'] });
      const ini = new Date(); ini.setHours(0, 0, 0, 0);
      const fin = new Date();
      const q = async (dataType) => {
        const r = await Health.queryAggregated({ dataType: dataType, startDate: ini.toISOString(), endDate: fin.toISOString(), bucket: 'day', aggregation: 'sum' });
        return r.samples && r.samples.length ? Math.round(r.samples[0].value) : 0;
      };
      const pasos = await q('steps');
      let kcal = 0; try { kcal = await q('calories'); } catch (e) { /* puede no haber */ }
      const txt = 'PASA · Health Connect disponible · hoy ' + pasos + ' pasos · ' + kcal + ' kcal activas' + (pasos === 0 ? '\n(0 pasos = ninguna app escribe pasos en Health Connect)' : '');
      show('r-t3', txt, 'ok');
      logResult('T3', 'PASA', 'pasos ' + pasos + ' kcal ' + kcal);
    } catch (e) { show('r-t3', 'FALLA · ' + e.message, 'err'); logResult('T3', 'FALLA', e.message); }
  }

  // ---------- T4 ----------
  let geoActivo = false;
  let subiendo = false;

  function estadoT4(extra) {
    const buf = LS.get('buf', []);
    const st = LS.get('t4', { recibidos: 0, subidos: 0, ultimo: null, inicio: null });
    const ult = st.ultimo ? new Date(st.ultimo).toLocaleTimeString() : '—';
    show('r-t4', (geoActivo ? 'ACTIVO' : 'DETENIDO') + ' · recibidos ' + st.recibidos + ' · subidos ' + st.subidos + ' · en cola ' + buf.length + ' · último ' + ult + (extra ? '\n' + extra : ''), geoActivo ? 'ok' : '');
  }

  async function subirLote() {
    if (subiendo) return;
    const buf = LS.get('buf', []);
    if (!buf.length) return;
    subiendo = true;
    const lote = buf.slice(0, 200);
    try {
      const muestras = LS.get('pasos', []).slice(-1);
      await api('ubicacion.lote', { puntos: lote, pasos: muestras });
      LS.set('buf', LS.get('buf', []).slice(lote.length));
      const st = LS.get('t4', { recibidos: 0, subidos: 0 });
      st.subidos += lote.length; st.ultimaSubida = Date.now();
      LS.set('t4', st);
      estadoT4();
    } catch (e) { estadoT4('No subió (se reintenta): ' + e.message); }
    subiendo = false;
  }

  async function onPos(loc, err) {
    if (err) {
      if (err.code === 'NOT_AUTHORIZED') {
        show('r-t4', 'FALLA · sin permiso de ubicación. Abriendo ajustes…', 'err');
        try { await Geo.openSettings(); } catch (e) { /* nada */ }
      } else { show('r-t4', 'Error: ' + (err.message || err.code), 'err'); }
      return;
    }
    if (!loc) return;
    const bat = await bateria();
    const buf = LS.get('buf', []);
    buf.push({ ts: loc.time || Date.now(), lat: loc.latitude, lon: loc.longitude, precision_m: Math.round(loc.accuracy || 0), velocidad_mps: loc.speed == null ? '' : loc.speed, bateria_pct: bat, origen: 'fondo' });
    LS.set('buf', buf);
    const st = LS.get('t4', { recibidos: 0, subidos: 0 });
    st.recibidos += 1; st.ultimo = Date.now();
    LS.set('t4', st);
    try { await leerPasos(); } catch (e) { /* sin permiso de actividad: se ignora aquí */ }
    const hace = Date.now() - (st.ultimaSubida || 0);
    if (buf.length >= 10 || hace > 5 * 60 * 1000) subirLote();
    estadoT4();
  }

  async function t4Ini() {
    if (needNative('r-t4')) return;
    try {
      try { await Notif.requestPermissions(); } catch (e) { /* Android 10 no lo pide */ }
      await Geo.start({
        backgroundTitle: 'Jarvis · protección activa',
        backgroundMessage: 'Prueba de ubicación en segundo plano',
        requestPermissions: true,
        stale: false,
        distanceFilter: 25
      }, onPos);
      geoActivo = true;
      LS.set('t4', Object.assign(LS.get('t4', { recibidos: 0, subidos: 0 }), { inicio: Date.now() }));
      estadoT4('Bloquea la pantalla y muévete. Vuelve en 60 min.');
      logResult('T4', 'INICIO', '');
    } catch (e) { show('r-t4', 'FALLA · ' + e.message, 'err'); logResult('T4', 'FALLA', e.message); }
  }

  async function t4Fin() {
    if (needNative('r-t4')) return;
    try { await Geo.stop(); } catch (e) { /* ya detenido */ }
    geoActivo = false;
    await subirLote();
    const st = LS.get('t4', {});
    const min = st.inicio ? Math.round((Date.now() - st.inicio) / 60000) : 0;
    estadoT4('Duración ' + min + ' min. Revisa la hoja Ubicaciones: debe haber puntos repartidos en todo ese tiempo.');
    logResult('T4', 'FIN', 'min ' + min + ' recibidos ' + (st.recibidos || 0) + ' subidos ' + (st.subidos || 0));
  }

  // ---------- T5 ----------
  async function hablar(texto) {
    for (const lang of ['es-PE', 'es-US', 'es-MX', 'es-ES']) {
      try {
        const s = await TTS.isLanguageSupported({ lang: lang });
        if (s.supported) { await TTS.speak({ text: texto, lang: lang, rate: 1.0, pitch: 1.0, volume: 1.0 }); return lang; }
      } catch (e) { /* probar el siguiente */ }
    }
    await TTS.speak({ text: texto });
    return 'predeterminada';
  }

  async function t5() {
    if (needNative('r-t5')) return;
    try {
      const av = await Speech.available();
      if (!av.available) { show('r-t5', 'FALLA · el reconocimiento de voz no está disponible (¿app de Google desactivada?).', 'err'); logResult('T5', 'FALLA', 'no disponible'); return; }
      await Speech.requestPermissions();
      show('r-t5', 'Escuchando…');
      const r = await Speech.start({ language: 'es-PE', maxResults: 3, prompt: 'Di: qué tengo hoy', partialResults: false, popup: true });
      const frase = (r.matches && r.matches[0]) || '';
      if (!frase) { show('r-t5', 'No se escuchó nada. Intenta otra vez.', 'err'); return; }
      const lang = await hablar('Te escuché decir: ' + frase);
      const ok = /que tengo hoy|qué tengo hoy/i.test(frase);
      const txt = (ok ? 'PASA' : 'REVISAR') + ' · entendí: "' + frase + '" · voz: ' + lang;
      show('r-t5', txt, ok ? 'ok' : 'err');
      logResult('T5', ok ? 'PASA' : 'REVISAR', txt);
    } catch (e) { show('r-t5', 'FALLA · ' + e.message, 'err'); logResult('T5', 'FALLA', e.message); }
  }

  // ---------- T6 ----------
  async function t6() {
    if (needNative('r-t6')) return;
    try {
      const p = await Notif.requestPermissions();
      if (p.display !== 'granted') { show('r-t6', 'FALLA · sin permiso de notificaciones.', 'err'); return; }
      const at = new Date(Date.now() + 2 * 60 * 1000);
      await Notif.schedule({ notifications: [{ id: 1001, title: 'Jarvis · prueba', body: 'Si ves esto con la app cerrada, T6 PASA.', schedule: { at: at, allowWhileIdle: true } }] });
      show('r-t6', 'Programado para las ' + at.toLocaleTimeString() + '. Cierra la app ahora y espera.', 'ok');
      logResult('T6', 'PROGRAMADO', at.toISOString());
    } catch (e) { show('r-t6', 'FALLA · ' + e.message, 'err'); logResult('T6', 'FALLA', e.message); }
  }

  // ---------- T8 ----------
  function posicionActual() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('Sin geolocalización')); return; }
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  }

  async function t8() {
    show('r-t8', 'Obteniendo ubicación…');
    try {
      let lat = '', lon = '', prec = '';
      try {
        const p = await posicionActual();
        lat = p.coords.latitude; lon = p.coords.longitude; prec = Math.round(p.coords.accuracy);
      } catch (e) { /* se envía sin ubicación y se nota en el correo */ }
      const bat = isNative ? await bateria() : '';
      const d = await api('sos.prueba', { lat: lat, lon: lon, precision_m: prec, bateria_pct: bat });
      show('r-t8', 'Enviado a: ' + d.destinatarios.join(', ') + '\nRevisa que llegue y que el enlace del mapa abra bien.', 'ok');
    } catch (e) { show('r-t8', 'FALLA · ' + e.message, 'err'); }
  }

  // ---------- Arranque ----------
  const acciones = {
    guardar: guardar, ping: ping, t1: t1,
    't2-perm': t2Perm, 't2-leer': t2Leer, t3: t3,
    't4-ini': t4Ini, 't4-fin': t4Fin, 't4-subir': subirLote,
    t5: t5, t6: t6, t8: t8
  };

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const fn = acciones[b.dataset.act];
    if (fn) fn();
  });

  $('url').value = LS.get('url', '');
  $('token').value = LS.get('token', '');
  estadoT4();
  if (!isNative) show('r-t1', 'Estás en el navegador. Las pruebas T1–T6 solo funcionan en la app de Android.', '');

  // Al volver a la app, intentar subir lo pendiente.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) subirLote(); });
})();
