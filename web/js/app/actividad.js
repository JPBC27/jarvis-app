/* Actividad (Fase 4): pasos por día (Health Connect o sensor del celular), calorías,
   semana, caminatas con GPS y la pantalla "Conectar salud". */
(function () {
  'use strict';
  const J = window.J;
  const e = J.esc;
  const U = J.ui;
  const plugin = (n) => (J.esNativo ? window.Capacitor.registerPlugin(n) : null);
  const Steps = plugin('StepCounter');
  const Health = plugin('Health');
  
  // ------------------------------------------------------------------
  // Cálculos puros (probados aparte)
  // ------------------------------------------------------------------

  /** Pasos por día a partir de lecturas del contador {ts, total, boot}. */
  function pasosPorDia(muestras) {
    const lista = (muestras || []).filter((m) => m && m.ts > 0 && m.total >= 0).sort((a, b) => a.ts - b.ts);
    const dias = {};
    for (let i = 1; i < lista.length; i++) {
      const a = lista[i - 1], b = lista[i];
      const mismoArranque = Math.abs((a.boot || 0) - (b.boot || 0)) <= 120000;
      let d = mismoArranque ? b.total - a.total : b.total;
      if (d < 0) d = b.total;                  // el contador se reinició sin que lo notáramos
      if (d > 30000) continue;                // salto absurdo entre dos lecturas: se ignora
      const f = J.fechaISO(b.ts);
      dias[f] = (dias[f] || 0) + d;
    }
    return dias;
  }

  function haversine(a, b) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  /** Mismo filtro que el servidor (y que Brío): precisión, intervalos y saltos. */
  function calcularCaminata(puntos) {
    const validos = [];
    puntos.forEach((p) => {
      if (!(p.acc <= 30)) return;
      const prev = validos[validos.length - 1];
      if (prev) {
        const dt = (p.ts - prev.ts) / 1000;
        if (dt < 1 || haversine(prev, p) / dt * 3.6 > 12) return;
      }
      validos.push(p);
    });
    let distancia = 0, movimiento = 0;
    for (let i = 1; i < validos.length; i++) {
      const dt = (validos[i].ts - validos[i - 1].ts) / 1000;
      const dm = haversine(validos[i - 1], validos[i]);
      if (dm / dt * 3.6 >= 1) { distancia += dm; movimiento += dt; }
    }
    return { validos: validos.length, distancia: distancia, movimiento_s: movimiento, kmh: movimiento > 0 ? distancia / 1000 / (movimiento / 3600) : 0 };
  }

  // ------------------------------------------------------------------
  // Fuentes de pasos
  // ------------------------------------------------------------------
  async function estadoSensor() {
    if (!Steps) return { disponible: false };
    try {
      const a = await Steps.isAvailable();
      const m = await Steps.getSamples();
      return { disponible: a.available, permiso: a.permission, muestreo: !!m.activo, muestras: (m.muestras || []).length, ultima: (m.muestras || []).slice(-1)[0] || null };
    } catch (err) { return { disponible: false, error: err.message }; }
  }

  async function estadoHealth() {
    if (!Health) return { disponible: false };
    try { const a = await Health.isAvailable(); return { disponible: !!a.available, motivo: a.reason || '' }; }
    catch (err) { return { disponible: false, motivo: err.message }; }
  }

  async function activarSensor() {
    const p = await Steps.requestActivityPermission();
    if (p.permission !== 'granted') throw new Error('Sin el permiso de actividad física no se pueden contar los pasos.');
    await Steps.startSampling();
    J.LS.set('act_sensor_ok', true);
  }

  async function conectarHealth() {
    await Health.requestAuthorization({ read: ['steps', 'distance', 'calories'] });
    J.LS.set('act_hc', true);
  }

  /** Lee Health Connect (si se conectó) para los últimos `n` días. Devuelve {fecha: {pasos, distancia_m, kcal}}. */
  async function leerHealth(n) {
    if (!Health || !J.LS.get('act_hc', false)) return {};
    const ini = J.inicioDia(new Date(), -(n - 1));
    const fin = new Date();
    const out = {};
    const q = async (tipo, campo) => {
      try {
        const r = await Health.queryAggregated({ dataType: tipo, startDate: ini.toISOString(), endDate: fin.toISOString(), bucket: 'day', aggregation: 'sum' });
        (r.samples || []).forEach((s) => {
          const f = J.fechaISO(new Date(s.startDate).getTime() + 3600000);
          out[f] = out[f] || {};
          out[f][campo] = Math.round(Number(s.value) || 0);
        });
      } catch (err) { /* sin permiso o sin datos de ese tipo */ }
    };
    await q('steps', 'pasos');
    await q('distance', 'distancia_m');
    await q('calories', 'kcal');
    return out;
  }

  /** Arma los últimos 7 días con la mejor fuente disponible y los guarda en caché local. */
  async function calcular() {
    if (!Steps) return null;
    const dias = [];
    let sensor = {};
    if (J.LS.get('act_sensor_ok', false)) {
      try { await Steps.read(); } catch (err) { /* sin permiso: se usa lo guardado */ }
      try { sensor = pasosPorDia((await Steps.getSamples()).muestras); } catch (err) { sensor = {}; }
    }
    const hc = await leerHealth(7);
    for (let i = 6; i >= 0; i--) {
      const f = J.fechaISO(J.inicioDia(new Date(), -i).getTime() + 3600000);
      const h = hc[f] || {};
      if (h.pasos > 0) dias.push({ fecha: f, pasos: h.pasos, distancia_m: h.distancia_m || 0, kcal: h.kcal || 0, fuente_pasos: 'hc' });
      else if (f in sensor) dias.push({ fecha: f, pasos: sensor[f], fuente_pasos: 'sensor' });
    }
    const hoy = dias.find((d) => d.fecha === J.fechaISO(Date.now()));
    J.LS.set('act_local', { ts: Date.now(), hoy: hoy ? hoy.pasos : null, fuente: hoy ? hoy.fuente_pasos : '' });
    return dias;
  }

  let enCurso = null;
  /** Calcula y sube al servidor (como mucho cada 15 min salvo que se fuerce). */
  async function sincronizar(forzar) {
    if (!Steps || !J.sesion.vinculado()) return null;
    if (!J.LS.get('act_sensor_ok', false) && !J.LS.get('act_hc', false)) return null;
    if (!forzar && Date.now() - J.LS.get('act_sync_ts', 0) < 15 * 60000) return null;
    if (enCurso) return enCurso;
    enCurso = (async () => {
      try {
        const dias = await calcular();
        if (dias && dias.length) await J.api('actividad.sync', { dias: dias });
        J.LS.set('act_sync_ts', Date.now());
        return dias;
      } catch (err) { return null; } finally { enCurso = null; }
    })();
    return enCurso;
  }

  /** Al abrir la app: reasegura las lecturas automáticas (idempotente) y retoma una caminata abierta. */
  async function arrancar() {
    if (!Steps) return;
    if (J.LS.get('act_sensor_ok', false)) {
      try { const a = await Steps.isAvailable(); if (a.permission === 'granted') await Steps.startSampling(); } catch (err) { /* nada */ }
    }
    if (J.LS.get('cam_actual', null) && location.hash !== '#caminata') location.hash = '#caminata';
  }

  J.actividad = { pasosPorDia: pasosPorDia, calcularCaminata: calcularCaminata, sincronizar: sincronizar, arrancar: arrancar, nativo: !!Steps };

  // ------------------------------------------------------------------
  // Vista Actividad
  // ------------------------------------------------------------------
  const act = { datos: null };

  function anillo(pasos, meta, tam) {
    const r = tam * 0.41, c = 2 * Math.PI * r, frac = Math.max(0, Math.min(1, (pasos || 0) / meta));
    return `<svg width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}" role="img" aria-label="${pasos || 0} de ${meta} pasos" style="flex:0 0 auto">
      <circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" fill="none" stroke="#16202e" stroke-width="${tam * 0.08}"/>
      <circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" fill="none" stroke="#4cc2ff" stroke-width="${tam * 0.08}" stroke-linecap="round" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${tam / 2} ${tam / 2})"/>
      <text x="50%" y="${tam / 2}" text-anchor="middle" fill="#e6edf5" font-family="JetBrains Mono, monospace" font-size="${tam * 0.16}">${pasos == null ? '—' : Number(pasos).toLocaleString('es-PE')}</text>
      <text x="50%" y="${tam / 2 + tam * 0.13}" text-anchor="middle" fill="#8b9bb0" font-family="Inter, sans-serif" font-size="${tam * 0.07}">de ${meta.toLocaleString('es-PE')} pasos</text></svg>`;
  }
  J.actividad.anillo = anillo;

  const km = (m) => (m / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 });
  const dur = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

  function htmlActividad() {
    const d = act.datos;
    const local = J.LS.get('act_local', null);
    const sinFuente = J.actividad.nativo && !J.LS.get('act_sensor_ok', false) && !J.LS.get('act_hc', false);
    const fuenteTxt = local && local.fuente === 'hc' ? 'Health Connect' : 'Sensor del celular';
    const cab = `<header class="cab"><h1 style="flex:1">Actividad</h1>${J.actividad.nativo ? `<a href="#salud" class="pill gris" style="text-decoration:none;padding:6px 12px">${sinFuente ? 'Configurar' : e(fuenteTxt)}</a>` : ''}</header>`;
    if (!d) return `${cab}<p class="cargando">Cargando…</p>`;

    const hoy = d.dias[d.dias.length - 1];
    const pasosHoy = J.actividad.nativo && local && local.hoy != null && J.fechaISO(local.ts) === hoy.fecha ? Math.max(local.hoy, hoy.pasos || 0) : hoy.pasos;
    // Si el conteo local va por delante del servidor (sensor), distancia y kcal se recalculan aquí.
    const adelantado = pasosHoy > (hoy.pasos || 0) && hoy.kcal_origen !== 'hc';
    const dist = !adelantado && hoy.distancia_m ? hoy.distancia_m : (pasosHoy ? pasosHoy * (d.zancada || 70) / 100 : 0);
    const kcal = !adelantado && hoy.kcal != null ? hoy.kcal : (d.peso && dist ? Math.round(0.5 * d.peso * dist / 1000) : null);
    const max = Math.max(d.meta, ...d.dias.map((x) => x.pasos || 0));
    const conDatos = d.dias.filter((x) => x.pasos != null);
    const prom = conDatos.length ? Math.round(conDatos.reduce((s, x) => s + x.pasos, 0) / conDatos.length) : null;

    return `${cab}
      ${sinFuente ? '<a href="#salud" class="card alerta" style="text-decoration:none;color:inherit"><p class="titulo">Activa el conteo de pasos</p><p class="sub">Un toque para dar el permiso y empezar a contar.</p></a>' : ''}
      <section class="card" style="align-items:center">${anillo(pasosHoy, d.meta, 170)}</section>
      <div class="cifras">
        <div class="cifra"><b>${kcal == null ? '—' : kcal}</b><span>kcal ${hoy.kcal_origen === 'hc' ? 'activas' : 'estimadas'}</span></div>
        <div class="cifra"><b>${dist ? km(dist) : '—'}</b><span>km</span></div>
        <div class="cifra"><b>${pasosHoy == null ? '—' : Math.round(100 * pasosHoy / d.meta) + '%'}</b><span>de la meta</span></div>
      </div>
      ${!d.peso ? '<p class="vacio">Pon tu peso en Ajustes para estimar las calorías.</p>' : ''}
      <section class="card"><h2>Esta semana${prom != null ? ' · promedio ' + prom.toLocaleString('es-PE') : ''}</h2>
        <div class="barras">${d.dias.map((x, i) => `<div><span style="height:${x.pasos ? Math.max(3, Math.round(56 * x.pasos / max)) : 2}px;background:${i === d.dias.length - 1 ? '#4cc2ff' : (x.pasos >= d.meta ? '#2a7a5a' : '#1f3a52')}"></span><small>${e(J.diaCorto(new Date(x.fecha + 'T12:00:00-05:00')))}</small></div>`).join('')}</div>
      </section>
      ${J.entrenar ? J.entrenar.tarjeta() : ''}
      <section class="card"><h2>Caminatas con GPS</h2>
        ${d.caminatas.length ? d.caminatas.slice(0, 5).map((c) => `<div class="fila" style="padding:6px 0;border-top:1px solid #16202e">
          <div class="grow"><p class="titulo" style="font-size:14px">${e(J.cabFecha(new Date(c.inicio)).toLowerCase())} · ${J.hora(c.inicio)}${c.cortada ? ' <span class="pill personal">cortada</span>' : ''}</p>
          <p class="sub">${km(c.distancia_m)} km · ${dur(c.duracion_s)} · ${c.velocidad_kmh} km/h${c.pasos ? ' · ' + c.pasos.toLocaleString('es-PE') + ' pasos' : ''}</p></div>
          <span class="fecha" style="color:#7fd2ff">${c.kcal == null ? '' : c.kcal + ' kcal'}</span></div>`).join('') : '<p class="vacio">Todavía no registras caminatas.</p>'}
      </section>
      ${J.actividad.nativo ? '<a href="#caminata" class="btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none;min-height:50px">Iniciar caminata</a>' : '<p class="vacio">Las caminatas se registran desde la app del celular.</p>'}`;
  }

  J.vistas.actividad = {
    tabs: true,
    html() { return htmlActividad(); },
    async cargar(pintar) {
      if (J.actividad.nativo) await sincronizar(true);
      act.datos = await J.api('actividad.semana');
      pintar(htmlActividad());
    }
  };

  // ------------------------------------------------------------------
  // Conectar salud
  // ------------------------------------------------------------------
  const sal = { sensor: null, hc: null };

  function htmlSalud() {
    const s = sal.sensor, h = sal.hc;
    if (!J.actividad.nativo) return `${U.cabSimple('Conectar salud', '#actividad')}<p class="vacio">Esto se configura desde la app del celular.</p>`;
    if (!s) return `${U.cabSimple('Conectar salud', '#actividad')}<p class="cargando">Revisando el celular…</p>`;
    const ultima = s.ultima ? `${J.cabFecha(new Date(s.ultima.ts)).toLowerCase()} ${J.hora(s.ultima.ts)}` : 'ninguna';
    return `${U.cabSimple('Conectar salud', '#actividad')}
      <section class="card"><p class="kicker">SENSOR DE PASOS DEL CELULAR</p>
        <p class="sub" style="margin:0">Cuenta en el chip aunque Jarvis esté cerrada. Jarvis guarda una lectura cada ~30 min para calcular tus pasos de cada día.</p>
        <div class="lista" style="margin-top:4px">
          <div class="item"><span class="grow">Sensor</span><small>${s.disponible ? 'disponible' : 'no disponible'}</small></div>
          <div class="item"><span class="grow">Permiso de actividad física</span><small>${s.permiso === 'granted' ? 'concedido' : 'falta'}</small></div>
          <div class="item"><span class="grow">Lecturas automáticas</span><small>${s.muestreo ? 'activas' : 'apagadas'} · ${s.muestras} guardadas</small></div>
          <div class="item"><span class="grow">Última lectura</span><small>${e(ultima)}</small></div>
        </div>
        ${s.disponible ? `<button type="button" class="btn" data-act="sensor">${s.muestreo && s.permiso === 'granted' ? 'Volver a activar' : 'Activar conteo de pasos'}</button>` : ''}
      </section>
      <section class="card"><p class="kicker">HEALTH CONNECT</p>
        <p class="sub" style="margin:0">${h.disponible ? 'Disponible. Si otra app (Samsung Health, un reloj…) guarda tus pasos ahí, Jarvis los usará primero.' : 'No disponible en este celular' + (h.motivo ? ' (' + e(h.motivo) + ')' : '') + '. En Android 10 es lo normal: Jarvis usa el sensor.'}</p>
        ${h.disponible ? `<button type="button" class="btn sec" data-act="hc">${J.LS.get('act_hc', false) ? 'Revisar permisos' : 'Conectar Health Connect'}</button>` : ''}
      </section>
      <section class="card"><p class="kicker">BATERÍA</p>
        <p class="sub" style="margin:0">Para que las lecturas no se pierdan, en los ajustes del celular deja la batería de Jarvis en <b>Sin restricciones</b>.</p></section>
      <p class="vacio">Los datos se guardan en tu celular y en tu Google Sheet. Solo tú los ves.</p>`;
  }

  J.vistas.salud = {
    tabs: false,
    html() { return htmlSalud(); },
    async cargar(pintar) {
      [sal.sensor, sal.hc] = await Promise.all([estadoSensor(), estadoHealth()]);
      pintar(htmlSalud());
    },
    acciones: {
      async sensor(el, ev, ctx) {
        el.disabled = true;
        try { await activarSensor(); J.toast('Conteo de pasos activado'); await sincronizar(true); ctx.recargar(); }
        catch (err) { J.toast(err.message, true); el.disabled = false; }
      },
      async hc(el, ev, ctx) {
        el.disabled = true;
        try { await conectarHealth(); J.toast('Health Connect conectado'); await sincronizar(true); ctx.recargar(); }
        catch (err) { J.toast(err.message || 'No se pudo conectar', true); el.disabled = false; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Caminata con GPS
  // ------------------------------------------------------------------
  const CLAVE = 'cam_actual';
  let reloj = null;
  let ocupado = false; // mientras se guarda, no se repinta (evita doble envío)

  function camActual() { return J.LS.get(CLAVE, null); }

  async function leerPasos() {
    if (!Steps || !J.LS.get('act_sensor_ok', false)) return null;
    try { return (await Steps.read()).steps; } catch (err) { return null; }
  }

  // El GPS lo maneja J.seguridad (un solo dueño del plugin: protección, caminata y SOS conviven).
  function grabando() { return !!J.LS.get('cam_grabando', false); }

  function alPuntoCaminata(p) {
    const c = camActual();
    if (!c || !grabando()) return;
    c.puntos.push({ ts: p.ts, lat: p.lat, lon: p.lon, acc: p.acc });
    J.LS.set(CLAVE, c);
  }

  async function escuchar() {
    J.seguridad.escuchar('caminata', alPuntoCaminata);
    J.LS.set('cam_grabando', true);
    await J.seguridad.aplicar(true);
  }

  async function detenerGeo() {
    J.LS.set('cam_grabando', false);
    J.seguridad.dejar('caminata');
    await J.seguridad.aplicar(true);
  }

  function htmlCaminata() {
    const c = camActual();
    if (!J.actividad.nativo) return `${U.cabSimple('Caminata', '#actividad')}<p class="vacio">Las caminatas se registran desde la app del celular.</p>`;
    if (!c) {
      return `${U.cabSimple('Caminata', '#actividad')}
        <section class="card" style="align-items:center;text-align:center;padding:24px 16px">${U.ORB}
          <p class="titulo">Lista para salir</p>
          <p class="sub">Puedes bloquear la pantalla: Jarvis sigue registrando y verás la notificación "caminata en curso".</p></section>
        <button type="button" class="btn" data-act="empezar" style="min-height:56px;font-size:16px">Empezar</button>`;
    }
    const r = calcularCaminata(c.puntos);
    const seg = Math.round((Date.now() - c.inicio) / 1000);
    const hh = String(Math.floor(seg / 3600)).padStart(2, '0'), mm = String(Math.floor(seg / 60) % 60).padStart(2, '0'), ss = String(seg % 60).padStart(2, '0');
    const ult = c.puntos[c.puntos.length - 1];
    return `${U.cabSimple('Caminata', '#actividad')}
      <section class="card" style="align-items:center;gap:4px;border-color:#1a3550;background:#0a1220">
        <p class="kicker">${grabando() ? '● REGISTRANDO' : 'EN PAUSA (la app se cerró)'}</p>
        <p style="margin:0;font-family:var(--mono);font-size:44px" id="cam-reloj">${hh}:${mm}:${ss}</p>
      </section>
      <div class="cifras">
        <div class="cifra"><b>${km(r.distancia)}</b><span>km</span></div>
        <div class="cifra"><b>${r.kmh ? r.kmh.toFixed(1) : '—'}</b><span>km/h</span></div>
        <div class="cifra"><b>${ult ? ult.acc + ' m' : '—'}</b><span>precisión</span></div>
      </div>
      <p class="vacio" style="text-align:center">${c.puntos.length} puntos · ${r.validos} válidos</p>
      ${grabando() ? '' : '<button type="button" class="btn sec" data-act="continuar">Continuar registrando</button>'}
      <button type="button" class="btn" data-act="terminar" style="min-height:56px;font-size:16px">Terminar y guardar</button>
      <button type="button" class="btn peligro" data-act="descartar">Descartar</button>`;
  }

  J.vistas.caminata = {
    tabs: false,
    html() { return htmlCaminata(); },
    cargar(pintar) {
      clearInterval(reloj);
      reloj = setInterval(() => { if (camActual() && !ocupado) pintar(htmlCaminata()); }, 2000);
      if (/[?&]auto=1/.test(location.hash)) {
        history.replaceState(null, '', '#caminata');
        if (!camActual() && J.actividad.nativo) J.vistas.caminata.acciones.empezar({ disabled: false }, null, { repintar() { pintar(htmlCaminata()); } });
      }
      return Promise.resolve();
    },
    salir() { clearInterval(reloj); },
    acciones: {
      async empezar(el, ev, ctx) {
        el.disabled = true;
        try {
          J.LS.set(CLAVE, { inicio: Date.now(), pasos0: await leerPasos(), puntos: [] });
          await escuchar();
          ctx.repintar();
        } catch (err) { J.LS.del(CLAVE); J.toast(err.message, true); el.disabled = false; }
      },
      async continuar(el, ev, ctx) {
        try { await escuchar(); ctx.repintar(); } catch (err) { J.toast(err.message, true); }
      },
      async terminar(el, ev, ctx) {
        const c = camActual();
        if (!c || ocupado || !window.confirm('¿Terminar la caminata?')) return;
        ocupado = true;
        el.disabled = true;
        el.textContent = 'Guardando…';
        await detenerGeo();
        const p1 = await leerPasos();
        const pasos = c.pasos0 != null && p1 != null && p1 >= c.pasos0 ? p1 - c.pasos0 : 0;
        try {
          const r = await J.api('caminata.guardar', { inicio: c.inicio, fin: Date.now(), puntos: c.puntos, pasos: pasos });
          J.LS.del(CLAVE);
          ocupado = false;
          J.toast(`Caminata guardada: ${km(r.distancia_m)} km${r.kcal ? ' · ' + r.kcal + ' kcal' : ''}`);
          location.hash = '#actividad';
        } catch (err) {
          J.toast(err.message + ' — queda guardada en el celular; vuelve a intentar.', true);
          ocupado = false; ctx.repintar();
        }
      },
      async descartar() {
        if (!window.confirm('¿Descartar esta caminata? No se guardará.')) return;
        await detenerGeo();
        J.LS.del(CLAVE);
        location.hash = '#actividad';
      }
    }
  };
})();
