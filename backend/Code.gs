/**
 * Jarvis · backend (Fase 2)
 * Script vinculado al Google Sheet "Jarvis_DB" de la cuenta personal.
 *
 * Al pegar esta versión:
 *   1. Guardar.
 *   2. Ejecutar setupSheets()  → crea las hojas nuevas y migra el token de la Fase 0.
 *   3. Ejecutar crearTokenCelular() y crearTokenWeb() → cada token llega a tu Gmail.
 *   4. Implementar › Gestionar implementaciones › ✏️ › Versión: Nueva versión › Implementar.
 *      (Quién tiene acceso: "Cualquier usuario". La URL no cambia.)
 *
 * Reglas heredadas de Brío/Aurora: setup idempotente, escrituras con LockService,
 * token dentro del body (nunca en headers), _norm() en comparaciones, respuesta JSON.
 */

const ZONA = 'America/Lima';
const CAL_TRABAJO = 'jbenites@tiendapago.com';

const HOJAS = {
  Config: ['clave', 'valor'],
  Dispositivos: ['id', 'nombre', 'plataforma', 'token_hash', 'creado_ts', 'ultimo_uso_ts', 'activo'],
  Contactos_SOS: ['nombre', 'correo', 'celular', 'principal', 'activo'],
  Notas: ['id', 'creado_ts', 'editado_ts', 'titulo', 'cuerpo', 'etiquetas', 'origen', 'evento_id', 'borrado'],
  Cursos: ['id', 'nombre', 'plataforma', 'url', 'progreso_pct', 'siguiente', 'activo', 'orden'],
  Tarjetas: ['id', 'etiqueta', 'frente', 'reverso', 'facilidad', 'intervalo_dias', 'repeticiones', 'proxima_fecha', 'creado_ts', 'activo'],
  Repasos: ['ts', 'tarjeta_id', 'calificacion', 'intervalo_nuevo'],
  Estudio: ['id', 'inicio_ts', 'minutos', 'curso_id', 'nota'],
  Actividad_Diaria: ['fecha', 'pasos', 'distancia_m', 'kcal', 'kcal_origen', 'fuente_pasos', 'sync_ts'],
  Caminatas: ['id', 'inicio_ts', 'fin_ts', 'duracion_s', 'distancia_m', 'pasos', 'velocidad_kmh', 'met', 'kcal', 'accuracy_media_m', 'puntos_n', 'cortada'],
  Ubicaciones: ['ts', 'lat', 'lon', 'precision_m', 'velocidad_mps', 'bateria_pct', 'origen', 'sos_id', 'dispositivo_id'],
  SOS: ['id', 'inicio_ts', 'fin_ts', 'estado', 'lat', 'lon', 'precision_m', 'bateria_pct', 'token_publico', 'expira_ts', 'correos', 'nota'],
  Recordatorios: ['id', 'texto', 'cuando_ts', 'origen', 'estado'],
  Log: ['ts', 'accion', 'dispositivo_id', 'ok', 'ms', 'error'],
  // Fase 0 (se conservan para el diagnóstico)
  Fase0_Log: ['ts', 'prueba', 'resultado', 'detalle'],
  Pasos_Muestras: ['ts', 'sensor_total', 'boot_ts']
};

/** Valores por defecto de Config. Solo estas claves se pueden guardar desde la app. */
const CONFIG_DEF = {
  nombre: 'Jean Paul',
  peso_kg: '',
  zancada_cm: '70',
  meta_pasos: '8000',
  voz_id: '',
  calendarios_google: '',          // ids extra separados por coma (el principal siempre entra)
  cal_trabajo: CAL_TRABAJO,
  proteccion_activa: 'NO',         // se activa en la Fase 5
  retencion_dias: '30',
  zona_horaria: ZONA,
  aviso_min: '10',                 // minutos antes de cada reunión (0 = sin aviso)
  resumen_hora: '07:30'            // resumen del día en el celular ('' = sin resumen)
};

// =====================================================================
// Setup y utilidades del editor (se ejecutan a mano)
// =====================================================================

function setupSheets() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(HOJAS).forEach(function (nombre) {
    let sh = ss.getSheetByName(nombre);
    if (!sh) sh = ss.insertSheet(nombre);
    const cols = HOJAS[nombre];
    const actual = sh.getRange(1, 1, 1, cols.length).getValues()[0];
    if (actual.join('|') !== cols.join('|')) {
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });

  // Config: la columna valor va como texto (si no, Sheets convierte '07:30' en una hora).
  ss.getSheetByName('Config').getRange('B:B').setNumberFormat('@');
  // Agrega las claves que falten, sin pisar las existentes.
  const actuales = _configLeer();
  const faltan = Object.keys(CONFIG_DEF).filter(function (k) { return !(k in actuales); })
    .map(function (k) { return [k, CONFIG_DEF[k]]; });
  if (faltan.length) _append('Config', faltan);

  // Migra el token de la Fase 0 como un dispositivo más, para que la app actual siga funcionando.
  const props = PropertiesService.getScriptProperties();
  const legado = props.getProperty('TOKEN_HASH');
  if (legado) {
    const ya = _filas('Dispositivos').some(function (r) { return r.token_hash === legado; });
    if (!ya) _append('Dispositivos', [[_id('dev'), 'Celular (token Fase 0)', 'android', legado, new Date(), '', 'SI']]);
    props.deleteProperty('TOKEN_HASH');
    Logger.log('Token de la Fase 0 migrado a la hoja Dispositivos.');
  }
  Logger.log('Hojas listas.');
}

/** Crea un token para un dispositivo y lo envía a tu Gmail. */
function crearDispositivo(nombre) {
  nombre = String(nombre || 'Dispositivo').trim();
  const token = _nuevoToken();
  const plataforma = /web|escritorio|laptop|pc/i.test(nombre) ? 'web' : 'android';
  _append('Dispositivos', [[_id('dev'), nombre, plataforma, _hash(token), new Date(), '', 'SI']]);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
    'Jarvis · token para "' + nombre + '"',
    'Pega este token en la pantalla "Vincular" de Jarvis en ' + nombre + ':\n\n' + token +
    '\n\nNo lo compartas. Para anularlo: revocarDispositivo() en Apps Script, o pon activo = NO en la hoja Dispositivos.');
  Logger.log('Token de "' + nombre + '" enviado a tu Gmail.');
}

/** Atajos para ejecutar desde el editor (el botón Ejecutar no acepta parámetros). */
function crearTokenCelular() { crearDispositivo('Android JP'); }
function crearTokenWeb() { crearDispositivo('Web escritorio'); }

/** Desactiva un dispositivo por su id (columna id de la hoja Dispositivos). */
function revocarDispositivo(id) {
  const sh = _hoja('Dispositivos');
  const datos = sh.getDataRange().getValues();
  for (let i = 1; i < datos.length; i++) {
    if (datos[i][0] === id) {
      sh.getRange(i + 1, 7).setValue('NO');
      CacheService.getScriptCache().remove('dev_' + datos[i][3]);
      Logger.log('Revocado: ' + datos[i][1]);
      return;
    }
  }
  Logger.log('No existe el dispositivo ' + id);
}

/** T7: lee el calendario del trabajo (libre/ocupado por política de TiendaPago). */
function revisarCalendarioCorporativo() {
  const cal = _calTrabajo();
  if (!cal) {
    Logger.log('T7 FALLA · no veo el calendario de ' + CAL_TRABAJO);
    _log0('T7', 'FALLA', 'calendario no visible');
    return;
  }
  const ini = _inicioDia(new Date());
  const eventos = cal.getEvents(ini, new Date(ini.getTime() + 7 * 86400000));
  eventos.slice(0, 8).forEach(function (e) {
    Logger.log('  ' + _fmt(e.getStartTime(), 'EEE dd/MM HH:mm') + '–' + _fmt(e.getEndTime(), 'HH:mm') + ' · ' + (e.getTitle() || '(sin título)'));
  });
  Logger.log('T7 · ' + eventos.length + ' eventos en 7 días');
  _log0('T7', eventos.length ? 'PARCIAL' : 'REVISAR', eventos.length + ' bloques');
}

// =====================================================================
// Web
// =====================================================================

function doGet() {
  return _json({ ok: true, datos: { servicio: 'Jarvis', version: '0.2.0', hora: _ahora() } });
}

function doPost(e) {
  const t0 = Date.now();
  let req = {};
  let dev = null;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return _json({ ok: false, error: 'JSON inválido' });
  }
  try {
    dev = _requireDispositivo(req.token);
    const d = req.datos || {};
    const fn = ACCIONES[req.accion];
    if (!fn) throw new Error('Acción desconocida: ' + req.accion);
    const datos = fn(d, dev);
    _logApi(req.accion, dev, true, Date.now() - t0, '');
    return _json({ ok: true, datos: datos });
  } catch (err) {
    const msg = String((err && err.message) || err);
    _logApi(req.accion, dev, false, Date.now() - t0, msg);
    return _json({ ok: false, error: msg });
  }
}

const ACCIONES = {
  'ping': function (d, dev) {
    return { hora: _ahora(), dispositivo: { id: dev.id, nombre: dev.nombre } };
  },
  'inicio.resumen': _inicioResumen,
  'agenda.listar': function (d) {
    const desde = d.desde ? new Date(d.desde) : _inicioDia(new Date());
    const hasta = d.hasta ? new Date(d.hasta) : new Date(desde.getTime() + 86400000);
    if (!(hasta > desde)) throw new Error('Rango inválido');
    if (hasta - desde > 62 * 86400000) throw new Error('Rango máximo: 62 días');
    return { eventos: _eventos(desde, hasta), avisos: _avisosConfig() };
  },
  'agenda.crear': _agendaCrear,
  'agenda.editar': _agendaEditar,
  'agenda.borrar': _agendaBorrar,
  'ajustes.leer': _ajustesLeer,
  'ajustes.guardar': _ajustesGuardar,
  'notas.guardar': _notaGuardar,
  'notas.listar': _notasListar,
  // Fase 0 (diagnóstico)
  'log': function (d) { _log0(d.prueba, d.resultado, d.detalle); return { guardado: true }; },
  'ubicacion.lote': _ubicacionLote,
  'sos.prueba': _sosPrueba
};

// =====================================================================
// Inicio y agenda
// =====================================================================

function _inicioResumen() {
  const cfg = _configLeer();
  const ahora = new Date();
  const ini = _inicioDia(ahora);
  const hoy = _eventos(ini, new Date(ini.getTime() + 86400000));
  const proxima = _eventos(ahora, new Date(ahora.getTime() + 7 * 86400000))
    .filter(function (e) { return !e.todoElDia && e.inicio > ahora.getTime(); })[0] || null;

  const conHora = hoy.filter(function (e) { return !e.todoElDia; });
  return {
    nombre: cfg.nombre || 'Jean Paul',
    hoy: {
      total: conHora.length,
      trabajo: conHora.filter(function (e) { return e.fuente === 'trabajo'; }).length,
      personal: conHora.filter(function (e) { return e.fuente === 'personal'; }).length,
      todoElDia: hoy.filter(function (e) { return e.todoElDia; }).map(function (e) { return e.titulo; })
    },
    proxima: proxima,
    calTrabajoVisible: !!_calTrabajo(),
    meta_pasos: Number(cfg.meta_pasos) || 8000
  };
}

/** Eventos de los calendarios personales + bloques del trabajo, ordenados por inicio. */
function _eventos(desde, hasta) {
  const cfg = _configLeer();
  const out = [];
  const vistos = {};

  const personales = [CalendarApp.getDefaultCalendar()];
  String(cfg.calendarios_google || '').split(',').map(function (s) { return s.trim(); }).filter(String)
    .forEach(function (id) { const c = CalendarApp.getCalendarById(id); if (c) personales.push(c); });

  personales.forEach(function (cal, i) {
    cal.getEvents(desde, hasta).forEach(function (e) {
      const clave = e.getId() + '|' + e.getStartTime().getTime();
      if (vistos[clave]) return;
      vistos[clave] = true;
      if (_rechazado(e)) return;
      const ev = _evento(e, 'personal');
      // Solo se editan eventos propios, no recurrentes, del calendario principal.
      ev.editable = i === 0 && !e.isRecurringEvent() && _soyDueno(e);
      ev.recurrente = e.isRecurringEvent();
      out.push(ev);
    });
  });

  const trabajo = _calTrabajo();
  if (trabajo) {
    trabajo.getEvents(desde, hasta).forEach(function (e) {
      const ev = _evento(e, 'trabajo');
      // TiendaPago solo comparte libre/ocupado: sin título real.
      if (!ev.titulo || /^(ocupado|busy)$/i.test(ev.titulo)) ev.titulo = 'Ocupado · trabajo';
      ev.lugar = '';
      ev.editable = false;
      out.push(ev);
    });
  }

  out.sort(function (a, b) { return a.inicio - b.inicio; });
  return out;
}

function _evento(e, fuente) {
  return {
    id: e.getId(),
    titulo: e.getTitle() || '',
    inicio: e.getStartTime().getTime(),
    fin: e.getEndTime().getTime(),
    todoElDia: e.isAllDayEvent(),
    lugar: e.getLocation() || '',
    fuente: fuente
  };
}

function _soyDueno(e) {
  try { return e.isOwnedByMe(); } catch (err) { return true; }
}

function _rechazado(e) {
  try { return e.getMyStatus() === CalendarApp.GuestStatus.NO; } catch (err) { return false; }
}

function _calTrabajo() {
  const id = _configLeer().cal_trabajo || CAL_TRABAJO;
  let cal = CalendarApp.getCalendarById(id);
  if (!cal) {
    try { CalendarApp.subscribeToCalendar(id); cal = CalendarApp.getCalendarById(id); } catch (err) { cal = null; }
  }
  return cal;
}

// =====================================================================
// Agenda: crear, editar y borrar (solo calendario personal principal)
// =====================================================================

function _avisosConfig() {
  const cfg = _configLeer();
  const min = cfg.aviso_min === undefined || cfg.aviso_min === '' ? Number(CONFIG_DEF.aviso_min) : Number(cfg.aviso_min);
  const hora = cfg.resumen_hora === undefined ? CONFIG_DEF.resumen_hora : String(cfg.resumen_hora);
  return { min: isFinite(min) ? min : 10, resumenHora: /^\d{2}:\d{2}$/.test(hora) ? hora : '' };
}

/** Valida y arma fechas del evento. Fechas en 'YYYY-MM-DD' y horas en 'HH:MM' (hora de Lima). */
function _fechasEvento(d) {
  const fecha = String(d.fecha || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error('Fecha inválida');
  const hoy = _inicioDia(new Date());
  const dia = new Date(fecha + 'T00:00:00-05:00');
  if (dia < new Date(hoy.getTime() - 86400000)) throw new Error('No se pueden crear eventos en el pasado');
  if (dia > new Date(hoy.getTime() + 400 * 86400000)) throw new Error('Fecha demasiado lejana');
  if (d.todoElDia) return { todoElDia: true, dia: new Date(fecha + 'T12:00:00-05:00') };

  const hi = String(d.horaInicio || ''), hf = String(d.horaFin || '');
  if (!/^\d{2}:\d{2}$/.test(hi) || !/^\d{2}:\d{2}$/.test(hf)) throw new Error('Hora inválida');
  const inicio = new Date(fecha + 'T' + hi + ':00-05:00');
  let fin = new Date(fecha + 'T' + hf + ':00-05:00');
  if (fin <= inicio) fin = new Date(fin.getTime() + 86400000); // termina después de medianoche
  if (fin - inicio > 24 * 3600000) throw new Error('Un evento no puede durar más de 24 h');
  return { todoElDia: false, inicio: inicio, fin: fin };
}

function _tituloEvento(d) {
  const t = String(d.titulo || '').trim().slice(0, 200);
  if (!t) throw new Error('Ponle un título al evento');
  return t;
}

function _agendaCrear(d) {
  const titulo = _tituloEvento(d);
  const f = _fechasEvento(d);
  const cal = CalendarApp.getDefaultCalendar();
  const opciones = {};
  const lugar = String(d.lugar || '').trim().slice(0, 200);
  if (lugar) opciones.location = lugar;
  const ev = f.todoElDia ? cal.createAllDayEvent(titulo, f.dia, opciones) : cal.createEvent(titulo, f.inicio, f.fin, opciones);
  return { evento: Object.assign(_evento(ev, 'personal'), { editable: true }) };
}

function _eventoPropio(id) {
  const ev = id ? CalendarApp.getDefaultCalendar().getEventById(String(id)) : null;
  if (!ev) throw new Error('Evento no encontrado');
  if (ev.isRecurringEvent()) throw new Error('Los eventos que se repiten se editan en Google Calendar');
  if (!_soyDueno(ev)) throw new Error('Solo puedes editar eventos que creaste tú');
  return ev;
}

function _agendaEditar(d) {
  const ev = _eventoPropio(d.id);
  const titulo = _tituloEvento(d);
  const f = _fechasEvento(d);
  if (ev.getTitle() !== titulo) ev.setTitle(titulo);
  if ('lugar' in d) ev.setLocation(String(d.lugar || '').trim().slice(0, 200));
  if (f.todoElDia) ev.setAllDayDate(f.dia);
  else ev.setTime(f.inicio, f.fin);
  return { evento: Object.assign(_evento(ev, 'personal'), { editable: true }) };
}

function _agendaBorrar(d) {
  const ev = _eventoPropio(d.id);
  ev.deleteEvent();
  return { borrado: true };
}

// =====================================================================
// Ajustes
// =====================================================================

function _ajustesLeer(d, dev) {
  const cfg = _configLeer();
  const config = {};
  Object.keys(CONFIG_DEF).forEach(function (k) { config[k] = k in cfg ? String(cfg[k]) : CONFIG_DEF[k]; });

  const contactos = _filas('Contactos_SOS').map(function (r) {
    return { nombre: String(r.nombre), correo: String(r.correo), celular: String(r.celular), principal: _norm(r.principal) === 'si', activo: _norm(r.activo) !== 'no' };
  });

  const dispositivos = _filas('Dispositivos').map(function (r) {
    return {
      id: r.id, nombre: r.nombre, plataforma: r.plataforma,
      ultimo_uso: r.ultimo_uso_ts ? new Date(r.ultimo_uso_ts).getTime() : null,
      activo: _norm(r.activo) !== 'no', actual: r.id === dev.id
    };
  });

  const principal = CalendarApp.getDefaultCalendar();
  const trabajo = _calTrabajo();
  return {
    config: config,
    contactos: contactos,
    dispositivos: dispositivos,
    calendarios: {
      personal: { nombre: principal.getName(), id: principal.getId() },
      trabajo: { id: config.cal_trabajo, visible: !!trabajo }
    }
  };
}

function _ajustesGuardar(d) {
  const permitidas = ['nombre', 'peso_kg', 'zancada_cm', 'meta_pasos', 'voz_id', 'calendarios_google', 'aviso_min', 'resumen_hora'];
  const cambios = {};
  const c = d.config || {};
  permitidas.forEach(function (k) { if (k in c) cambios[k] = String(c[k] == null ? '' : c[k]).trim().slice(0, 300); });

  if ('peso_kg' in cambios && cambios.peso_kg !== '') {
    const p = Number(cambios.peso_kg.replace(',', '.'));
    if (!(p >= 30 && p <= 250)) throw new Error('Peso fuera de rango (30–250 kg)');
    cambios.peso_kg = String(p);
  }
  if ('zancada_cm' in cambios) {
    const z = Number(cambios.zancada_cm);
    if (!(z >= 40 && z <= 120)) throw new Error('Zancada fuera de rango (40–120 cm)');
  }
  if ('meta_pasos' in cambios) {
    const m = Number(cambios.meta_pasos);
    if (!(m >= 1000 && m <= 50000)) throw new Error('Meta fuera de rango (1 000–50 000)');
  }

  if ('aviso_min' in cambios && ['0', '5', '10', '15', '30'].indexOf(cambios.aviso_min) < 0) throw new Error('Aviso inválido');
  if ('resumen_hora' in cambios && cambios.resumen_hora !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cambios.resumen_hora)) throw new Error('Hora del resumen inválida');

  let contactos = null;
  if (Array.isArray(d.contactos)) {
    contactos = d.contactos.slice(0, 5).map(function (x) {
      const correo = String(x.correo || '').trim();
      const nombre = String(x.nombre || '').trim().slice(0, 80);
      const celular = String(x.celular || '').replace(/[^\d]/g, '');
      if (!nombre) throw new Error('Cada contacto necesita nombre');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new Error('Correo inválido: ' + (correo || nombre));
      if (celular && !/^\d{9,15}$/.test(celular)) throw new Error('Celular inválido para ' + nombre + ' (usa 51XXXXXXXXX)');
      return [nombre, correo, celular, x.principal ? 'SI' : 'NO', x.activo === false ? 'NO' : 'SI'];
    });
    if (contactos.length && !contactos.some(function (r) { return r[3] === 'SI'; })) contactos[0][3] = 'SI';
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (Object.keys(cambios).length) {
      const sh = _hoja('Config');
      sh.getRange('B:B').setNumberFormat('@');
      const datos = sh.getDataRange().getValues();
      Object.keys(cambios).forEach(function (k) {
        let fila = -1;
        for (let i = 1; i < datos.length; i++) if (_norm(datos[i][0]) === k) { fila = i + 1; break; }
        if (fila > 0) sh.getRange(fila, 2).setValue(cambios[k]);
        else { sh.appendRow([k, cambios[k]]); datos.push([k, cambios[k]]); }
      });
      CacheService.getScriptCache().remove('config');
    }
    if (contactos) {
      const sh = _hoja('Contactos_SOS');
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).clearContent();
      if (contactos.length) sh.getRange(2, 1, contactos.length, 5).setValues(contactos);
    }
  } finally {
    lock.releaseLock();
  }
  return { guardado: true };
}

// =====================================================================
// Notas (nota rápida de Inicio; el módulo completo llega en la Fase 3)
// =====================================================================

function _notaGuardar(d) {
  const cuerpo = String(d.cuerpo || '').trim().slice(0, 5000);
  if (!cuerpo) throw new Error('La nota está vacía');
  const titulo = String(d.titulo || '').trim().slice(0, 120) || cuerpo.split('\n')[0].slice(0, 60);
  const etiquetas = String(d.etiquetas || '').trim().slice(0, 200);
  const origen = d.origen === 'voz' ? 'voz' : 'texto';
  const id = _id('nota');
  const ahora = new Date();
  _append('Notas', [[id, ahora, ahora, titulo, cuerpo, etiquetas, origen, String(d.evento_id || ''), 'NO']]);
  return { id: id, titulo: titulo };
}

function _notasListar(d) {
  const lim = Math.min(Number(d.limite) || 50, 200);
  return {
    notas: _filas('Notas').filter(function (r) { return _norm(r.borrado) !== 'si'; })
      .sort(function (a, b) { return new Date(b.editado_ts) - new Date(a.editado_ts); })
      .slice(0, lim)
      .map(function (r) {
        return { id: r.id, titulo: String(r.titulo), cuerpo: String(r.cuerpo), etiquetas: String(r.etiquetas), origen: r.origen, editado: new Date(r.editado_ts).getTime() };
      })
  };
}

// =====================================================================
// Fase 0 — diagnóstico (se mantiene para la prueba T4)
// =====================================================================

function _ubicacionLote(d, dev) {
  const puntos = Array.isArray(d.puntos) ? d.puntos.slice(0, 500) : [];
  const filas = puntos
    .filter(function (p) { return isFinite(p.lat) && isFinite(p.lon); })
    .map(function (p) {
      return [new Date(Number(p.ts) || Date.now()), Number(p.lat), Number(p.lon), p.precision_m, p.velocidad_mps, p.bateria_pct, p.origen || 'fondo', '', dev.id];
    });
  if (filas.length) _append('Ubicaciones', filas);

  const pasos = Array.isArray(d.pasos) ? d.pasos.slice(0, 50) : [];
  const fp = pasos.map(function (s) { return [new Date(Number(s.ts) || Date.now()), s.total, s.boot ? new Date(Number(s.boot)) : '']; });
  if (fp.length) _append('Pasos_Muestras', fp);
  return { puntos: filas.length, pasos: fp.length };
}

function _sosPrueba(d) {
  const contactos = _filas('Contactos_SOS').filter(function (r) { return _norm(r.activo) !== 'no' && /@/.test(String(r.correo)); });
  const yo = Session.getEffectiveUser().getEmail();
  const para = contactos.length ? contactos.map(function (c) { return String(c.correo).trim(); }) : [yo];
  const hay = d.lat !== '' && d.lat != null && d.lon !== '' && d.lon != null;
  const mapa = hay ? 'https://www.google.com/maps?q=' + d.lat + ',' + d.lon : '(no se pudo obtener la ubicación)';
  const cuerpo =
    'ESTO ES UNA PRUEBA. No hace falta que hagas nada.\n\n' +
    'Así se verá una alerta real de Jarvis cuando Jean Paul pida ayuda:\n\n' +
    'Hora: ' + _fmt(new Date(), "dd/MM/yyyy HH:mm 'h'") + '\n' +
    'Ubicación: ' + mapa + '\n' +
    (d.precision_m ? 'Precisión: ' + d.precision_m + ' m\n' : '') +
    (d.bateria_pct !== '' && d.bateria_pct != null ? 'Batería: ' + d.bateria_pct + ' %\n' : '') +
    '\nEn una alerta real llegará además un enlace de seguimiento en vivo.';
  const correo = { to: para.join(','), subject: '[PRUEBA] Jarvis · alerta SOS', body: cuerpo };
  if (contactos.length) correo.cc = yo;
  MailApp.sendEmail(correo);
  _log0('T8', 'ENVIADO', para.join(', ') + ' · ' + mapa);
  return { destinatarios: para };
}

function _log0(prueba, resultado, detalle) {
  _append('Fase0_Log', [[new Date(), String(prueba || ''), String(resultado || ''), String(detalle || '').slice(0, 1000)]]);
}

// =====================================================================
// Seguridad: tokens por dispositivo
// =====================================================================

function _requireDispositivo(token) {
  token = String(token || '').trim();
  if (!token) throw new Error('Falta el token');
  const h = _hash(token);
  const cache = CacheService.getScriptCache();
  const enCache = cache.get('dev_' + h);
  if (enCache) return JSON.parse(enCache);

  const sh = _hoja('Dispositivos');
  const datos = sh.getDataRange().getValues();
  for (let i = 1; i < datos.length; i++) {
    if (datos[i][3] === h) {
      if (_norm(datos[i][6]) === 'no') throw new Error('Dispositivo revocado');
      const dev = { id: datos[i][0], nombre: datos[i][1], plataforma: datos[i][2] };
      sh.getRange(i + 1, 6).setValue(new Date());
      cache.put('dev_' + h, JSON.stringify(dev), 300);
      return dev;
    }
  }
  throw new Error('Token inválido');
}

// =====================================================================
// Utilidades
// =====================================================================

function _hoja(nombre) {
  const sh = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!sh) throw new Error('Falta la hoja ' + nombre + ': ejecuta setupSheets()');
  return sh;
}

/** Filas de una hoja como objetos, usando los encabezados de la fila 1. */
function _filas(nombre) {
  const sh = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!sh || sh.getLastRow() < 2) return [];
  const datos = sh.getDataRange().getValues();
  const cab = datos[0];
  return datos.slice(1).filter(function (r) { return r.join('') !== ''; }).map(function (r) {
    const o = {};
    cab.forEach(function (c, i) { o[c] = r[i]; });
    return o;
  });
}

function _configLeer() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('config');
  if (c) return JSON.parse(c);
  const o = {};
  _filas('Config').forEach(function (r) {
    // Una hora guardada antes como fecha (07:30 → 1899-12-30 07:30) se devuelve como texto.
    o[_norm(r.clave)] = r.valor instanceof Date ? Utilities.formatDate(r.valor, ZONA, 'HH:mm') : r.valor;
  });
  cache.put('config', JSON.stringify(o), 300);
  return o;
}

function _append(nombre, filas) {
  if (!filas.length) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = _hoja(nombre);
    sh.getRange(sh.getLastRow() + 1, 1, filas.length, filas[0].length).setValues(filas);
  } finally {
    lock.releaseLock();
  }
  if (nombre === 'Config') CacheService.getScriptCache().remove('config');
}

function _logApi(accion, dev, ok, ms, error) {
  // Solo se registran errores y acciones de escritura, para no llenar la hoja con lecturas.
  if (ok && /^(ping|inicio\..*|agenda\.listar|ajustes\.leer|notas\.listar|log)$/.test(String(accion))) return;
  try {
    _append('Log', [[new Date(), String(accion || ''), dev ? dev.id : '', ok ? 'SI' : 'NO', ms, String(error || '').slice(0, 500)]]);
  } catch (e) { /* el log nunca debe romper la respuesta */ }
}

function _nuevoToken() {
  return Utilities.base64EncodeWebSafe(Utilities.getUuid() + Utilities.getUuid()).replace(/=+$/, '');
}

function _hash(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function _id(prefijo) { return prefijo + '_' + Utilities.getUuid().slice(0, 8); }

function _inicioDia(d) {
  const s = Utilities.formatDate(d, ZONA, "yyyy-MM-dd'T'00:00:00XXX");
  return new Date(s);
}

function _fmt(d, patron) { return Utilities.formatDate(d, ZONA, patron); }

function _norm(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

function _ahora() { return _fmt(new Date(), 'yyyy-MM-dd HH:mm:ss'); }

function _json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
