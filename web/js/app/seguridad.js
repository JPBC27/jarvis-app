/* Seguridad (Fase 5): controlador de ubicación por modos (apagado, protección, caminata, SOS),
   respaldo del registro nativo, botón SOS, protección y mapa del día. */
(function () {
  'use strict';
  const J = window.J;
  const e = J.esc;
  const U = J.ui;
  const plugin = (n) => (J.esNativo ? window.Capacitor.registerPlugin(n) : null);
  const Geo = plugin('BackgroundGeolocation');
  const Device = plugin('Device');

  // ==================================================================
  // Controlador de ubicación: un solo dueño del plugin.
  // Prioridad: SOS > caminata > protección > apagado.
  // ==================================================================
  const oyentes = {};          // nombre → fn(punto)
  let aplicado = null;         // clave del modo con el que se arrancó el plugin
  let vivo = false;
  let cola = Promise.resolve();

  function deseado() {
    const sos = J.LS.get('sos_activo', null);
    const pend = J.LS.get('sos_pendiente', null);
    const prot = !!J.LS.get('prot_on', false);
    const cam = !!(J.LS.get('cam_actual', null) && J.LS.get('cam_grabando', false));
    if (sos || pend) return { modo: 'sos', sos: sos ? sos.id : '', cam: cam };
    if (cam) return { modo: 'caminata', prot: prot };
    if (prot) return { modo: 'proteccion' };
    return { modo: 'apagado' };
  }

  async function tokenUbicacion() {
    let t = J.LS.get('tok_ubi', '');
    if (!t) {
      t = (await J.api('seguridad.token')).token;
      J.LS.set('tok_ubi', t);
    }
    return t;
  }

  function urlNativa(tok, origen, sosId) {
    return J.sesion.url() + '?k=' + encodeURIComponent(tok) + '&o=' + origen + (sosId ? '&s=' + encodeURIComponent(sosId) : '');
  }

  async function opciones(d) {
    const base = { requestPermissions: true, stale: false };
    if (d.modo === 'sos') {
      const tok = d.sos ? await tokenUbicacion() : '';
      return Object.assign(base, {
        backgroundTitle: 'Jarvis · SOS activo', backgroundMessage: 'Compartiendo tu ubicación con tus contactos',
        distanceFilter: d.cam ? 5 : 15, minIntervalMs: 30000, networkFallback: true, locationLog: true,
        url: d.sos ? urlNativa(tok, 'sos', d.sos) : undefined
      });
    }
    if (d.modo === 'caminata') {
      const tok = d.prot ? await tokenUbicacion() : '';
      return Object.assign(base, {
        backgroundTitle: 'Jarvis · caminata en curso', backgroundMessage: 'Registrando tu recorrido',
        distanceFilter: 5, locationLog: !!d.prot, minIntervalMs: d.prot ? 30000 : 0,
        url: d.prot ? urlNativa(tok, 'fondo') : undefined
      });
    }
    const tok = await tokenUbicacion();
    return Object.assign(base, {
      backgroundTitle: 'Jarvis · protección activa', backgroundMessage: 'Guardando tu ubicación (solo tú la ves)',
      distanceFilter: 50, minIntervalMs: 30000, networkFallback: true, locationLog: true,
      url: urlNativa(tok, 'fondo')
    });
  }

  function alPunto(loc, err) {
    if (err) {
      if (err.code === 'NOT_AUTHORIZED') {
        J.toast('Jarvis necesita permiso de ubicación.', true);
        if (Geo) Geo.openSettings().catch(() => {});
      }
      return;
    }
    if (!loc) return;
    const p = { ts: loc.time || Date.now(), lat: loc.latitude, lon: loc.longitude, acc: Math.round(loc.accuracy || 99), speed: loc.speed };
    J.LS.set('geo_ultimo', p);
    Object.keys(oyentes).forEach((k) => { try { oyentes[k](p); } catch (x) { /* un oyente no rompe a los demás */ } });
  }

  /** Arranca el plugin con el modo que corresponde. Serializado para no pisar llamadas. */
  function aplicar(forzar) {
    cola = cola.then(async () => {
      if (!Geo) return;
      const d = deseado();
      const clave = JSON.stringify(d);
      if (!forzar && clave === aplicado && vivo) return;
      try { await Geo.stop(); } catch (x) { /* ya detenido */ }
      vivo = false;
      aplicado = clave;
      J.LS.set('geo_modo', d.modo);
      if (d.modo === 'apagado') return;
      try {
        await Geo.start(await opciones(d), alPunto);
        vivo = true;
      } catch (err) {
        J.toast('No se pudo iniciar la ubicación: ' + err.message, true);
      }
    }).catch(() => {});
    return cola;
  }

  /** Sube lo que quedó en el registro nativo (puntos que no llegaron) y lo vacía. */
  let respaldando = null;
  function respaldo(forzar) {
    if (!Geo || !J.sesion.vinculado()) return Promise.resolve(null);
    if (!forzar && Date.now() - J.LS.get('geo_resp_ts', 0) < 10 * 60000) return Promise.resolve(null);
    if (respaldando) return respaldando;
    respaldando = (async () => {
      let subidos = 0;
      try {
        let despues = J.LS.get('geo_log_id', 0);
        for (let vuelta = 0; vuelta < 6; vuelta++) {
          const r = await Geo.getLocationLog({ afterId: despues, limit: 500 });
          const ent = (r && r.entries) || [];
          if (!ent.length) break;
          const sos = J.LS.get('sos_activo', null);
          const puntos = ent.filter((x) => x.latitude != null && x.longitude != null).map((x) => {
            const enSos = sos && x.time >= sos.inicio;
            return { ts: x.time, lat: x.latitude, lon: x.longitude, precision_m: x.accuracy == null ? '' : Math.round(x.accuracy),
              velocidad_mps: x.speed == null ? '' : x.speed, origen: enSos ? 'sos' : 'fondo', sos_id: enSos ? sos.id : '' };
          });
          if (puntos.length) subidos += (await J.api('ubicacion.lote', { puntos: puntos, deduplicar: true })).puntos;
          despues = ent[ent.length - 1].id;
          J.LS.set('geo_log_id', despues);
          await Geo.clearLocationLog({ upToId: despues });
          if (ent.length < 500) break;
        }
        J.LS.set('geo_resp_ts', Date.now());
        J.LS.set('geo_resp_n', subidos);
        return subidos;
      } catch (err) { return null; } finally { respaldando = null; }
    })();
    return respaldando;
  }

  // ==================================================================
  // SOS
  // ==================================================================
  function ubicacionRapida() {
    return new Promise((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(
        (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy) }),
        () => {
          const u = J.LS.get('geo_ultimo', null); // la última conocida si no hay señal
          res(u && Date.now() - u.ts < 30 * 60000 ? { lat: u.lat, lon: u.lon, acc: u.acc } : null);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  }

  async function bateria() {
    try { const b = await Device.getBatteryInfo(); return b.batteryLevel != null ? Math.round(b.batteryLevel * 100) : ''; }
    catch (x) { return ''; }
  }

  async function enviarPendiente() {
    const p = J.LS.get('sos_pendiente', null);
    if (!p) return null;
    const r = await J.api('sos.activar', p);
    J.LS.set('sos_activo', { id: r.id, inicio: r.inicio, enlace: r.enlace, destinatarios: r.destinatarios, errorCorreo: r.errorCorreo || '' });
    J.LS.del('sos_pendiente');
    await aplicar(true);
    respaldo(true);
    return r;
  }

  async function activarSOS() {
    const pend = { cliente_id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now() };
    J.LS.set('sos_pendiente', pend);
    aplicar(true); // empieza a guardar puntos ya, aunque todavía no haya respuesta del servidor
    const [pos, bat] = await Promise.all([ubicacionRapida(), J.esNativo ? bateria() : Promise.resolve('')]);
    Object.assign(pend, { lat: pos ? pos.lat : '', lon: pos ? pos.lon : '', precision_m: pos ? pos.acc : '', bateria_pct: bat });
    J.LS.set('sos_pendiente', pend);
    try { return await enviarPendiente(); } catch (err) { return null; } // queda pendiente: se reintenta
  }

  async function cerrarSOS(tipo) {
    const s = J.LS.get('sos_activo', null);
    if (s) await J.api('sos.cerrar', { id: s.id, tipo: tipo });
    J.LS.del('sos_activo');
    J.LS.del('sos_pendiente');
    await aplicar(true);
  }

  /** Alinea el estado local con el servidor (un SOS cerrado desde la laptop, o abierto desde otro lado). */
  async function sincronizarSOS() {
    const r = await J.api('sos.estado');
    const local = J.LS.get('sos_activo', null);
    if (r.activo && (!local || local.id !== r.activo.id)) {
      J.LS.set('sos_activo', { id: r.activo.id, inicio: r.activo.inicio, enlace: r.activo.enlace, destinatarios: (r.activo.correos || '').split(',').filter(Boolean).length, errorCorreo: '' });
      J.LS.del('sos_pendiente');
      await aplicar(true);
    } else if (!r.activo && local) {
      J.LS.del('sos_activo');
      await aplicar(true);
    }
    return r.activo;
  }

  // ==================================================================
  // Vista SOS
  // ==================================================================
  const sv = { fase: 'listo', n: 5, timer: null, contactos: null };

  function contactos() {
    if (sv.contactos) return sv.contactos;
    const a = J.LS.get('cache_ajustes', null);
    return a ? a.contactos.filter((c) => c.activo) : [];
  }

  function mensajeAyuda() {
    const s = J.LS.get('sos_activo', null), p = J.LS.get('sos_pendiente', null);
    if (s) return 'Necesito ayuda. Mi ubicación en vivo: ' + s.enlace;
    if (p && p.lat !== '') return 'Necesito ayuda. Estoy aquí: https://www.google.com/maps?q=' + p.lat + ',' + p.lon;
    return 'Necesito ayuda. Llámame por favor.';
  }

  function botonesContacto(principalPrimero) {
    const cs = contactos();
    const pr = cs.find((c) => c.principal) || cs[0];
    const msg = encodeURIComponent(mensajeAyuda());
    if (!pr || !pr.celular) return '<p class="vacio">Tu contacto principal no tiene celular: agrégalo en Ajustes.</p>';
    const tel = '+' + pr.celular;
    const sms = `<a class="tel sec" href="sms:${e(tel)}?body=${msg}">Enviar SMS a ${e(pr.nombre)}</a>`;
    const wa = `<a class="tel sec" href="https://wa.me/${e(pr.celular)}?text=${msg}">WhatsApp a ${e(pr.nombre)}</a>`;
    return `<a class="tel sec" href="tel:${e(tel)}">Llamar a ${e(pr.nombre)}</a>${principalPrimero ? sms + wa : wa + sms}`;
  }

  function htmlSOS() {
    const s = J.LS.get('sos_activo', null);
    const p = J.LS.get('sos_pendiente', null);
    if (sv.fase === 'cuenta') {
      return `<div class="sos-cuenta"><p class="kicker" style="color:#ffb3b3">ENVIANDO ALERTA EN</p>
        <p class="sos-num">${sv.n}</p><p class="sub">Se avisará a tus contactos con tu ubicación.</p>
        <button type="button" class="btn sos-cancelar" data-act="cancelar">Cancelar</button></div>`;
    }
    if (sv.fase === 'enviando') return `${U.cabSimple('Emergencia', '#inicio')}<section class="card sos-on"><p class="titulo">Obteniendo tu ubicación y avisando…</p><p class="sub">Puede tardar hasta 15 s.</p></section><a class="tel" href="tel:105">Llamar al 105 · Policía</a>`;
    if (s || p) {
      const correo = s ? (s.errorCorreo ? `<p class="sub" style="color:#ffb3b3">No se pudo enviar el correo: ${e(s.errorCorreo)}. Usa los botones de abajo.</p>`
        : `<p class="sub">Correo enviado a ${U.plural(s.destinatarios || 0, 'contacto', 'contactos')}. Tu ubicación se comparte cada ~30 s.</p>`)
        : '<p class="sub" style="color:#ffb3b3">Sin conexión: el correo se enviará apenas haya internet. Manda un SMS ahora.</p>';
      return `<header class="cab"><h1 style="flex:1">Emergencia</h1><a href="#inicio" class="pill gris" style="text-decoration:none;padding:6px 12px">Inicio</a></header>
        <section class="card sos-on"><p class="kicker" style="color:#fff">● SOS ACTIVO${s ? ' DESDE LAS ' + J.hora(s.inicio) : ''}</p>${correo}
          ${s ? `<div class="form-fila"><input class="inp" readonly value="${e(s.enlace)}" aria-label="Enlace de seguimiento"><button type="button" class="btn sec" data-act="copiar">Copiar</button></div>` : ''}</section>
        <a class="tel" href="tel:105">Llamar al 105 · Policía</a>
        ${botonesContacto(!s)}
        <button type="button" class="mantener verde" data-mantener="bien"><span class="relleno"></span><b>Mantén presionado: Estoy bien</b></button>
        <button type="button" class="btn sec" data-act="falsa">Fue una falsa alarma</button>
        <p class="vacio">Al cerrar, tus contactos reciben un correo y el enlace deja de funcionar en 24 h.</p>`;
    }
    const cs = contactos();
    return `${U.cabSimple('Emergencia', '#inicio')}
      <button type="button" class="mantener rojo grande" data-mantener="sos"><span class="relleno"></span><b>SOS</b><small>Mantén presionado 2 segundos</small></button>
      <section class="card"><p class="sub" style="margin:0">Tras una cuenta de 5 s (puedes cancelar), Jarvis envía un correo a ${cs.length ? U.plural(cs.length, 'contacto', 'contactos') : '<b>tus contactos (no tienes ninguno: agrégalos en Ajustes)</b>'} con tu ubicación y un enlace de seguimiento en vivo, y comparte tu ubicación hasta que digas que estás bien.</p></section>
      <a class="tel" href="tel:105">Llamar al 105 · Policía</a>
      <a class="tel sec" href="tel:106">Llamar al 106 · SAMU</a>
      <a class="tel sec" href="tel:116">Llamar al 116 · Bomberos</a>`;
  }

  let reintento = null;
  J.vistas.sos = {
    tabs: false,
    html() { return htmlSOS(); },
    async cargar(pintar) {
      clearInterval(reintento);
      reintento = setInterval(async () => {
        if (!J.LS.get('sos_pendiente', null) || sv.fase !== 'listo') return;
        try { await enviarPendiente(); pintar(htmlSOS()); } catch (x) { /* sigue sin red */ }
      }, 15000);
      try {
        const a = await J.api('ajustes.leer');
        J.LS.set('cache_ajustes', a);
        sv.contactos = a.contactos.filter((c) => c.activo);
      } catch (x) { /* sin red: se usan los guardados */ }
      if (!J.LS.get('sos_pendiente', null)) { try { await sincronizarSOS(); } catch (x) { /* sin red */ } }
      pintar(htmlSOS());
      // "Jarvis, emergencia": arranca la cuenta de 5 s (se puede cancelar)
      if (/[?&]auto=1/.test(location.hash) && !J.seguridad.sosActivo() && sv.fase === 'listo') {
        history.replaceState(null, '', '#sos');
        J.vistas.sos.mantener.sos({ repintar() { J.$('#vista').innerHTML = htmlSOS(); } });
      }
    },
    salir() { clearInterval(reintento); clearInterval(sv.timer); sv.fase = 'listo'; },
    acciones: {
      cancelar(el, ev, ctx) { clearInterval(sv.timer); sv.fase = 'listo'; ctx.repintar(); J.toast('Alerta cancelada'); },
      async copiar() {
        const s = J.LS.get('sos_activo', null);
        try { await navigator.clipboard.writeText(s.enlace); J.toast('Enlace copiado'); } catch (x) { J.toast('Mantén presionado el enlace para copiarlo', true); }
      },
      async falsa(el, ev, ctx) {
        if (!window.confirm('¿Cerrar como falsa alarma? Tus contactos recibirán un correo.')) return;
        el.disabled = true;
        try { await cerrarSOS('falsa_alarma'); J.toast('Alerta cerrada'); ctx.repintar(); }
        catch (err) { J.toast(err.message, true); el.disabled = false; }
      }
    },
    mantener: {
      sos(ctx) {
        sv.fase = 'cuenta'; sv.n = 5; ctx.repintar();
        if (navigator.vibrate) navigator.vibrate(200);
        clearInterval(sv.timer);
        sv.timer = setInterval(async () => {
          sv.n -= 1;
          if (sv.n > 0) { if (navigator.vibrate) navigator.vibrate(80); ctx.repintar(); return; }
          clearInterval(sv.timer);
          sv.fase = 'enviando'; ctx.repintar();
          if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
          await activarSOS();
          sv.fase = 'listo'; ctx.repintar();
        }, 1000);
      },
      async bien(ctx) {
        try { await cerrarSOS('cerrado'); J.toast('Alerta cerrada. Tus contactos fueron avisados.'); }
        catch (err) { J.toast(err.message, true); }
        ctx.repintar();
      }
    }
  };

  // Botones de "mantener presionado" (2 s). main.js solo delega clics, así que esto va aparte.
  (function () {
    const vista = J.$('#vista');
    let t = null, el = null;
    const ctx = { repintar() { const v = J.vistas[(location.hash || '#inicio').slice(1).split('?')[0]]; if (v) vista.innerHTML = v.html(); } };
    function soltar() { clearTimeout(t); if (el) el.classList.remove('cargando-mantener'); el = null; }
    vista.addEventListener('pointerdown', (ev) => {
      const b = ev.target.closest('[data-mantener]');
      if (!b) return;
      const nombre = (location.hash || '#inicio').slice(1).split('?')[0];
      const v = J.vistas[nombre];
      const fn = v && v.mantener && v.mantener[b.dataset.mantener];
      if (!fn) return;
      ev.preventDefault();
      el = b; b.classList.add('cargando-mantener');
      t = setTimeout(() => { soltar(); fn(ctx); }, 2000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => vista.addEventListener(n, soltar));
    vista.addEventListener('contextmenu', (ev) => { if (ev.target.closest('[data-mantener]')) ev.preventDefault(); });
  })();

  // ==================================================================
  // Protección
  // ==================================================================
  const pv = { ocupado: false };

  function htmlProteccion() {
    const on = !!J.LS.get('prot_on', false);
    if (!J.esNativo) {
      const a = J.LS.get('cache_ajustes', null);
      return `${U.cabSimple('Protección', '#ajustes')}<section class="card"><p class="sub" style="margin:0">La protección se prende y apaga desde la app del celular. Estado según el celular: <b>${a && a.config.proteccion_activa === 'SI' ? 'activa' : 'apagada'}</b>.</p></section>
        <a href="#mapa" class="btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Ver el mapa del día</a>`;
    }
    const resp = J.LS.get('geo_resp_ts', 0);
    return `${U.cabSimple('Protección', '#ajustes')}
      <section class="card ${on ? 'sos-prot' : ''}"><p class="kicker">${on ? '● PROTECCIÓN ACTIVA' : 'PROTECCIÓN APAGADA'}</p>
        <p class="sub" style="margin:0">${on ? 'Jarvis guarda tu ubicación cada ~50 m de movimiento, aunque cierres la app. Quieto no guarda nada.' : 'Cuando la prendas, Jarvis guardará tu recorrido aunque cierres la app.'}</p></section>
      ${on ? '' : `<section class="card"><h2>Antes de prender</h2>
        <ul class="sub" style="margin:0;padding-left:18px;line-height:1.6">
          <li>Se guarda: hora, coordenadas, precisión y velocidad de cada punto.</li>
          <li>Dónde: en tu Google Sheet <b>Jarvis_DB</b> (hoja Ubicaciones). Nadie más lo ve.</li>
          <li>Cuánto tiempo: 30 días; luego se borra solo. Lo ligado a un SOS se conserva.</li>
          <li>Verás la notificación fija "Jarvis · protección activa" mientras esté prendida (Android la exige).</li>
          <li>Gasta batería: más mientras te mueves, casi nada si estás quieto.</li>
        </ul></section>`}
      <button type="button" class="btn ${on ? 'peligro' : ''}" data-act="${on ? 'apagar' : 'prender'}" style="min-height:52px"${pv.ocupado ? ' disabled' : ''}>${on ? 'Apagar protección' : 'Entiendo, prender protección'}</button>
      ${on ? `<section class="card"><h2>Para que no se corte</h2>
        <p class="sub" style="margin:0">1. Permiso de ubicación: <b>Permitir todo el tiempo</b>.<br>2. Batería de Jarvis: <b>Sin restricciones</b>.<br>3. Si reinicias el celular, abre Jarvis una vez.</p>
        <button type="button" class="btn sec" data-act="permisos">Abrir permisos de Jarvis</button></section>
      <div class="lista">
        <div class="item"><span class="grow"><span>Modo actual</span><small>${e({ proteccion: 'protección', caminata: 'caminata', sos: 'SOS', apagado: 'apagado' }[J.LS.get('geo_modo', 'apagado')] || '')}</small></span></div>
        <div class="item"><span class="grow"><span>Último respaldo</span><small>${resp ? J.cabFecha(new Date(resp)).toLowerCase() + ' ' + J.hora(resp) + ' · ' + U.plural(J.LS.get('geo_resp_n', 0), 'punto recuperado', 'puntos recuperados') : 'todavía no'}</small></span><button type="button" class="btn sec" style="min-height:36px" data-act="respaldar">Subir ahora</button></div>
      </div>` : ''}
      <a href="#mapa" class="btn sec" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Ver el mapa del día</a>`;
  }

  J.vistas.proteccion = {
    tabs: false,
    html() { return htmlProteccion(); },
    acciones: {
      async prender(el, ev, ctx) {
        pv.ocupado = true; ctx.repintar();
        try {
          await tokenUbicacion();
          J.LS.set('prot_on', true);
          J.LS.set('prot_aceptada', true);
          await aplicar(true);
          J.api('ajustes.guardar', { config: { proteccion_activa: 'SI' } }).catch(() => {});
          J.toast('Protección activa');
        } catch (err) { J.LS.set('prot_on', false); J.toast(err.message, true); }
        pv.ocupado = false; ctx.repintar();
      },
      async apagar(el, ev, ctx) {
        if (!window.confirm('¿Apagar la protección? Dejará de guardarse tu ubicación.')) return;
        pv.ocupado = true; ctx.repintar();
        J.LS.set('prot_on', false);
        await aplicar(true);
        await respaldo(true);
        J.api('ajustes.guardar', { config: { proteccion_activa: 'NO' } }).catch(() => {});
        pv.ocupado = false; ctx.repintar();
        J.toast('Protección apagada');
      },
      async permisos() { try { await Geo.openSettings(); } catch (x) { J.toast('Ábrelo en Ajustes del celular › Aplicaciones › Jarvis', true); } },
      async respaldar(el, ev, ctx) {
        el.disabled = true;
        const n = await respaldo(true);
        J.toast(n == null ? 'No se pudo subir (¿sin internet?)' : (n ? U.plural(n, 'punto recuperado', 'puntos recuperados') : 'Todo estaba al día'), n == null);
        ctx.repintar();
      }
    }
  };

  // ==================================================================
  // Mapa del día
  // ==================================================================
  const mv = { fecha: null, datos: null, mapa: null };
  let leaflet = null;
  function cargarLeaflet() {
    if (window.L) return Promise.resolve();
    if (leaflet) return leaflet;
    leaflet = new Promise((ok, mal) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      s.onload = ok; s.onerror = () => { leaflet = null; mal(new Error('No se pudo cargar el mapa (¿sin internet?)')); };
      document.head.appendChild(s);
    });
    return leaflet;
  }

  function distancia(ps) {
    let m = 0;
    for (let i = 1; i < ps.length; i++) m += haversine(ps[i - 1], ps[i]);
    return m;
  }
  function haversine(a, b) {
    const R = 6371000, r = Math.PI / 180;
    const x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function htmlMapa() {
    const f = mv.fecha || J.fechaISO(Date.now());
    const d = mv.datos;
    const hoy = f === J.fechaISO(Date.now());
    const ps = d ? d.puntos : [];
    const resumen = !d ? 'Cargando…' : ps.length
      ? `${U.plural(ps.length, 'punto', 'puntos')} · ${J.hora(ps[0].ts)}–${J.hora(ps[ps.length - 1].ts)} · ~${(distancia(ps.filter((p) => (p.acc || 0) <= 100)) / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 })} km`
      : 'Sin ubicaciones este día.';
    return `${U.cabSimple('Mapa del día', '#proteccion')}
      <div class="fila" style="gap:8px">
        <button type="button" class="icono-btn" data-act="dia" data-d="-1" aria-label="Día anterior">‹</button>
        <input type="date" class="inp grow" id="m-fecha" value="${e(f)}" max="${e(J.fechaISO(Date.now()))}" data-input="fecha">
        <button type="button" class="icono-btn" data-act="dia" data-d="1" aria-label="Día siguiente"${hoy ? ' disabled' : ''}>›</button>
      </div>
      <p class="sub" id="m-resumen" style="margin:0">${e(resumen)}</p>
      <div id="m-mapa" class="mapa"></div>
      <p class="vacio"><span class="punto" style="background:#4cc2ff"></span> protección · <span class="punto" style="background:#3ccf8e"></span> caminata · <span class="punto" style="background:#d93a3a"></span> SOS</p>`;
  }

  async function dibujar() {
    const cont = J.$('#m-mapa');
    if (!cont || !mv.datos) return;
    try { await cargarLeaflet(); } catch (err) { cont.innerHTML = `<p class="vacio" style="padding:12px">${e(err.message)}</p>`; return; }
    if (mv.mapa) { mv.mapa.remove(); mv.mapa = null; }
    const L = window.L;
    const m = L.map(cont);
    mv.mapa = m;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    const ps = mv.datos.puntos.filter((p) => (p.acc || 0) <= 100);
    if (!ps.length) { m.setView([-12.05, -77.04], 11); return; }
    const color = { fondo: '#4cc2ff', caminata: '#3ccf8e', sos: '#d93a3a' };
    L.polyline(ps.map((p) => [p.lat, p.lon]), { color: '#4cc2ff', weight: 3, opacity: 0.7 }).addTo(m);
    ps.forEach((p, i) => {
      if (p.origen === 'fondo' && i % 5 && i !== ps.length - 1) return; // no saturar
      L.circleMarker([p.lat, p.lon], { radius: 4, color: color[p.origen] || '#4cc2ff', fillOpacity: 0.9 })
        .bindPopup(J.hora(p.ts) + (p.acc ? ' · ±' + p.acc + ' m' : '') + ' · ' + p.origen).addTo(m);
    });
    m.fitBounds(L.latLngBounds(ps.map((p) => [p.lat, p.lon])).pad(0.15));
  }

  async function cargarMapa(pintar) {
    mv.datos = null;
    pintar(htmlMapa());
    mv.datos = await J.api('ubicacion.dia', { fecha: mv.fecha || J.fechaISO(Date.now()) });
    pintar(htmlMapa());
    await dibujar();
  }

  J.vistas.mapa = {
    tabs: false,
    html() { return htmlMapa(); },
    async cargar(pintar) {
      if (J.esNativo) await respaldo(false);
      await cargarMapa(pintar);
    },
    salir() { if (mv.mapa) { mv.mapa.remove(); mv.mapa = null; } },
    acciones: {
      dia(el, ev, ctx) {
        const base = new Date((mv.fecha || J.fechaISO(Date.now())) + 'T12:00:00-05:00');
        mv.fecha = J.fechaISO(base.getTime() + Number(el.dataset.d) * 86400000);
        ctx.recargar();
      }
    },
    entradas: {
      fecha(el, ev, ctx) { if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) { mv.fecha = el.value; ctx.recargar(); } }
    }
  };

  // ==================================================================
  // Arranque y vuelta a la app
  // ==================================================================
  async function arrancar() {
    if (!Geo || !J.sesion.vinculado()) return;
    J.LS.set('cam_grabando', false); // el callback de la caminata no sobrevive a cerrar la app
    if (J.LS.get('sos_pendiente', null)) { try { await enviarPendiente(); } catch (x) { /* sin red */ } }
    await aplicar(true);
    respaldo(false);
  }

  function alVolver() {
    if (!Geo || !J.sesion.vinculado()) return;
    if (J.LS.get('sos_pendiente', null)) enviarPendiente().catch(() => {});
    aplicar(false);
    respaldo(false);
  }

  /** Prender o apagar la protección sin pasar por la pantalla (lo usa la voz). */
  async function proteccion(on) {
    if (on) { await tokenUbicacion(); J.LS.set('prot_on', true); }
    else J.LS.set('prot_on', false);
    await aplicar(true);
    if (!on) respaldo(true);
    J.api('ajustes.guardar', { config: { proteccion_activa: on ? 'SI' : 'NO' } }).catch(() => {});
  }

  J.seguridad = {
    proteccion: proteccion,
    nativo: !!Geo,
    aplicar: aplicar,
    respaldo: respaldo,
    escuchar(nombre, fn) { oyentes[nombre] = fn; },
    dejar(nombre) { delete oyentes[nombre]; },
    deseado: deseado,
    arrancar: arrancar,
    alVolver: alVolver,
    sosActivo: () => J.LS.get('sos_activo', null) || J.LS.get('sos_pendiente', null)
  };
})();
