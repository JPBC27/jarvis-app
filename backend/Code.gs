/**
 * Jarvis · backend (Fase 4)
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
  Pasos_Muestras: ['ts', 'sensor_total', 'boot_ts'],
  Entrenos: ['id', 'fecha', 'inicio_ts', 'fin_ts', 'rutina', 'ejercicios', 'completados', 'total', 'minutos', 'kcal']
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
  proteccion_activa: 'NO',         // lo cambia el celular al prender/apagar la protección
  retencion_dias: '30',
  zona_horaria: ZONA,
  aviso_min: '10',                 // minutos antes de cada reunión (0 = sin aviso)
  resumen_hora: '07:30',           // resumen del día en el celular ('' = sin resumen)
  repaso_hora: '20:00',            // aviso de tarjetas pendientes ('' = sin aviso)
  pausas: 'NO'                     // avisos de pausa activa L–V 10:00, 12:00, 15:00 y 17:00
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
  ss.getSheetByName('Tarjetas').getRange('H:H').setNumberFormat('@'); // proxima_fecha como texto YYYY-MM-DD
  ss.getSheetByName('Actividad_Diaria').getRange('A:A').setNumberFormat('@'); // fecha como texto YYYY-MM-DD
  ss.getSheetByName('Entrenos').getRange('B:B').setNumberFormat('@');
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
  _instalarDisparadores();
  Logger.log('Hojas listas.');
}

/** Disparadores de la Fase 5 (idempotente): limpieza diaria y vigilancia de SOS. */
function _instalarDisparadores() {
  const hay = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (hay.indexOf('limpiarUbicaciones') < 0) ScriptApp.newTrigger('limpiarUbicaciones').timeBased().everyDays(1).atHour(3).create();
  if (hay.indexOf('vencerSOS') < 0) ScriptApp.newTrigger('vencerSOS').timeBased().everyHours(1).create();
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
      _revocarUbicacion(id); // su token de ubicación cae con él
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

function doGet(e) {
  if (e && e.parameter && e.parameter.sos) return _paginaSeguimiento(String(e.parameter.sos));
  return _json({ ok: true, datos: { servicio: 'Jarvis', version: '0.7.0', hora: _ahora() } });
}

function doPost(e) {
  // Puntos enviados directo por Android (protección): token de ubicación en la URL, cuerpo = Location.
  if (e && e.parameter && e.parameter.k) return _ubicacionNativa(e);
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
    if (dev.plataforma === 'ubicacion') throw new Error('Este token solo sirve para enviar ubicación');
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
  'notas.borrar': _notaBorrar,
  'aprender.resumen': _aprenderResumen,
  'cursos.listar': _cursosListar,
  'cursos.guardar': _cursoGuardar,
  'cursos.borrar': _cursoBorrar,
  'tarjetas.listar': _tarjetasListar,
  'tarjetas.pendientes': _tarjetasPendientes,
  'tarjetas.guardar': _tarjetaGuardar,
  'tarjetas.borrar': _tarjetaBorrar,
  'tarjetas.calificar': _tarjetaCalificar,
  'estudio.registrar': _estudioRegistrar,
  'actividad.sync': _actividadSync,
  'actividad.semana': _actividadSemana,
  'caminata.guardar': _caminataGuardar,
  'seguridad.token': _seguridadToken,
  'ubicacion.lote': _ubicacionLote,
  'ubicacion.dia': _ubicacionDia,
  'sos.activar': _sosActivar,
  'sos.cerrar': _sosCerrar,
  'entreno.registrar': _entrenoRegistrar,
  'recordatorios.crear': _recordatorioCrear,
  'recordatorios.listar': _recordatoriosListar,
  'entreno.semana': _entrenoSemana,
  'sos.estado': function () { const r = _sosActivo(); return { activo: r ? _sosDTO(r) : null }; },
  // Fase 0 (diagnóstico)
  'log': function (d) { _log0(d.prueba, d.resultado, d.detalle); return { guardado: true }; },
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
    meta_pasos: Number(cfg.meta_pasos) || 8000,
    aprender: _aprenderResumen(),
    actividad: _actividadHoy(cfg)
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
  const rep = cfg.repaso_hora === undefined ? CONFIG_DEF.repaso_hora : String(cfg.repaso_hora);
  return {
    min: isFinite(min) ? min : 10,
    resumenHora: /^\d{2}:\d{2}$/.test(hora) ? hora : '',
    repasoHora: /^\d{2}:\d{2}$/.test(rep) ? rep : '',
    pausas: _norm(cfg.pausas) === 'si'
  };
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
  const permitidas = ['nombre', 'peso_kg', 'zancada_cm', 'meta_pasos', 'voz_id', 'calendarios_google', 'aviso_min', 'resumen_hora', 'repaso_hora', 'proteccion_activa', 'pausas'];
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

  if ('proteccion_activa' in cambios) cambios.proteccion_activa = _norm(cambios.proteccion_activa) === 'si' ? 'SI' : 'NO';
  if ('pausas' in cambios) cambios.pausas = _norm(cambios.pausas) === 'si' ? 'SI' : 'NO';
  if ('aviso_min' in cambios && ['0', '5', '10', '15', '30'].indexOf(cambios.aviso_min) < 0) throw new Error('Aviso inválido');
  if ('resumen_hora' in cambios && cambios.resumen_hora !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cambios.resumen_hora)) throw new Error('Hora del resumen inválida');
  if ('repaso_hora' in cambios && cambios.repaso_hora !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cambios.repaso_hora)) throw new Error('Hora del repaso inválida');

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
// Notas
// =====================================================================

/** '#Trabajo, python  #ideas' → '#trabajo #python #ideas' */
function _etiquetas(v) {
  const vistas = {};
  return String(v || '').split(/[\s,;]+/).map(function (t) { return t.replace(/^#+/, '').toLowerCase().trim(); })
    .filter(function (t) { if (!t || vistas[t]) return false; vistas[t] = true; return true; })
    .slice(0, 10).map(function (t) { return '#' + t.slice(0, 30); }).join(' ');
}

function _notaGuardar(d) {
  const cuerpo = String(d.cuerpo || '').trim().slice(0, 5000);
  if (!cuerpo) throw new Error('La nota está vacía');
  const titulo = String(d.titulo || '').trim().slice(0, 120) || cuerpo.split('\n')[0].slice(0, 60);
  const etiquetas = _etiquetas(d.etiquetas);
  const ahora = new Date();
  if (d.id) {
    _actualizar('Notas', d.id, { editado_ts: ahora, titulo: titulo, cuerpo: cuerpo, etiquetas: etiquetas }, function (r) {
      if (_norm(r.borrado) === 'si') throw new Error('La nota fue borrada');
    });
    return { id: d.id, titulo: titulo };
  }
  const origen = d.origen === 'voz' ? 'voz' : 'texto';
  const id = _id('nota');
  _append('Notas', [[id, ahora, ahora, titulo, cuerpo, etiquetas, origen, String(d.evento_id || ''), 'NO']]);
  return { id: id, titulo: titulo };
}

function _notaBorrar(d) {
  _actualizar('Notas', d.id, { borrado: 'SI', editado_ts: new Date() });
  return { borrado: true };
}

function _notasListar(d) {
  const lim = Math.min(Number(d.limite) || 300, 500);
  return {
    notas: _filas('Notas').filter(function (r) { return _norm(r.borrado) !== 'si'; })
      .sort(function (a, b) { return new Date(b.editado_ts) - new Date(a.editado_ts); })
      .slice(0, lim)
      .map(function (r) {
        return { id: r.id, titulo: String(r.titulo), cuerpo: String(r.cuerpo), etiquetas: String(r.etiquetas), origen: String(r.origen), editado: new Date(r.editado_ts).getTime() };
      })
  };
}

// =====================================================================
// Aprender: cursos, tarjetas (repaso espaciado) y estudio
// =====================================================================

function _cursosListar() {
  return {
    cursos: _filas('Cursos').filter(function (r) { return _norm(r.activo) !== 'no'; })
      .sort(function (a, b) { return (Number(a.orden) || 0) - (Number(b.orden) || 0); })
      .map(_curso)
  };
}

function _curso(r) {
  return { id: r.id, nombre: String(r.nombre), plataforma: String(r.plataforma), url: String(r.url), progreso: Number(r.progreso_pct) || 0, siguiente: String(r.siguiente) };
}

function _cursoGuardar(d) {
  const nombre = String(d.nombre || '').trim().slice(0, 120);
  if (!nombre) throw new Error('Ponle un nombre al curso');
  const progreso = Math.round(Number(d.progreso));
  if (!(progreso >= 0 && progreso <= 100)) throw new Error('El progreso va de 0 a 100');
  const url = String(d.url || '').trim().slice(0, 500);
  if (url && !/^https?:\/\//i.test(url)) throw new Error('El enlace debe empezar con http:// o https://');
  const datos = { nombre: nombre, plataforma: String(d.plataforma || '').trim().slice(0, 60), url: url, progreso_pct: progreso, siguiente: String(d.siguiente || '').trim().slice(0, 200) };
  if (d.id) { _actualizar('Cursos', d.id, datos); return { id: d.id }; }
  const id = _id('curso');
  _append('Cursos', [[id, datos.nombre, datos.plataforma, datos.url, datos.progreso_pct, datos.siguiente, 'SI', Date.now()]]);
  return { id: id };
}

function _cursoBorrar(d) { _actualizar('Cursos', d.id, { activo: 'NO' }); return { borrado: true }; }

/** proxima_fecha puede volver de Sheets como fecha: se normaliza a 'YYYY-MM-DD'. */
function _diaTxt(v) {
  if (v instanceof Date) return _fmt(v, 'yyyy-MM-dd');
  return String(v || '').slice(0, 10);
}

function _hoyTxt(offsetDias) {
  return _fmt(new Date(Date.now() + (offsetDias || 0) * 86400000), 'yyyy-MM-dd');
}

function _tarjeta(r) {
  return {
    id: r.id, etiqueta: String(r.etiqueta), frente: String(r.frente), reverso: String(r.reverso),
    intervalo: Number(r.intervalo_dias) || 0, repeticiones: Number(r.repeticiones) || 0,
    facilidad: Number(r.facilidad) || 2.5, proxima: _diaTxt(r.proxima_fecha) || _hoyTxt()
  };
}

function _tarjetasActivas() {
  return _filas('Tarjetas').filter(function (r) { return _norm(r.activo) !== 'no'; }).map(_tarjeta);
}

function _tarjetasListar() { return { tarjetas: _tarjetasActivas() }; }

function _tarjetasPendientes(d) {
  const hoy = _hoyTxt();
  const etiqueta = d && d.etiqueta ? _etiquetas(d.etiqueta) : '';
  const todas = _tarjetasActivas().filter(function (t) { return t.proxima <= hoy && (!etiqueta || t.etiqueta === etiqueta); });
  todas.sort(function (a, b) { return a.proxima < b.proxima ? -1 : a.proxima > b.proxima ? 1 : 0; });
  return { tarjetas: todas.slice(0, 100), total: todas.length };
}

function _tarjetaGuardar(d) {
  const frente = String(d.frente || '').trim().slice(0, 1000);
  const reverso = String(d.reverso || '').trim().slice(0, 2000);
  if (!frente || !reverso) throw new Error('La tarjeta necesita pregunta y respuesta');
  const etiqueta = _etiquetas(d.etiqueta).split(' ')[0] || '';
  if (d.id) { _actualizar('Tarjetas', d.id, { frente: frente, reverso: reverso, etiqueta: etiqueta }); return { id: d.id }; }
  const id = _id('tarj');
  _append('Tarjetas', [[id, etiqueta, frente, reverso, 2.5, 0, 0, _hoyTxt(), new Date(), 'SI']]);
  return { id: id };
}

function _tarjetaBorrar(d) { _actualizar('Tarjetas', d.id, { activo: 'NO' }); return { borrado: true }; }

/** Repaso espaciado (SM-2 simplificado, sección 10 del doc). */
function _siguienteRepaso(t, calificacion) {
  let facilidad = t.facilidad, intervalo = t.intervalo, rep = t.repeticiones;
  if (calificacion === 'otra') {
    intervalo = 0; rep = 0; facilidad = Math.max(1.3, facilidad - 0.2);
  } else {
    let base = rep === 0 ? 1 : rep === 1 ? 3 : Math.round(Math.max(intervalo, 1) * facilidad);
    if (calificacion === 'facil') { base = Math.max(base + 1, Math.round(base * 1.3)); facilidad = facilidad + 0.15; }
    intervalo = Math.min(base, 365); rep = rep + 1;
  }
  return { facilidad: Math.round(facilidad * 100) / 100, intervalo: intervalo, repeticiones: rep, proxima: _hoyTxt(intervalo) };
}

function _tarjetaCalificar(d) {
  const cal = String(d.calificacion || '');
  if (['otra', 'bien', 'facil'].indexOf(cal) < 0) throw new Error('Calificación inválida');
  const fila = _filas('Tarjetas').filter(function (r) { return r.id === d.id && _norm(r.activo) !== 'no'; })[0];
  if (!fila) throw new Error('Tarjeta no encontrada');
  const n = _siguienteRepaso(_tarjeta(fila), cal);
  _actualizar('Tarjetas', d.id, { facilidad: n.facilidad, intervalo_dias: n.intervalo, repeticiones: n.repeticiones, proxima_fecha: n.proxima });
  _append('Repasos', [[new Date(), d.id, cal, n.intervalo]]);
  return { proxima: n.proxima, intervalo: n.intervalo };
}

function _estudioRegistrar(d) {
  const minutos = Math.round(Number(d.minutos));
  if (!(minutos >= 1 && minutos <= 600)) throw new Error('Minutos entre 1 y 600');
  const id = _id('est');
  _append('Estudio', [[id, new Date(), minutos, String(d.curso_id || ''), String(d.nota || '').slice(0, 300)]]);
  return { id: id };
}

/** Resumen para Inicio, Aprender y los avisos: pendientes, minutos de hoy, racha y curso activo. */
function _aprenderResumen() {
  const hoy = _hoyTxt();
  const tarjetas = _tarjetasActivas();
  const pendientesPorDia = [];
  for (let i = 0; i < 7; i++) {
    const dia = _hoyTxt(i);
    pendientesPorDia.push(tarjetas.filter(function (t) { return t.proxima <= dia; }).length);
  }

  // Días con estudio: sesiones registradas o tarjetas repasadas.
  const dias = {};
  let minutosHoy = 0;
  _filas('Estudio').forEach(function (r) {
    const dd = _fmt(new Date(r.inicio_ts), 'yyyy-MM-dd');
    dias[dd] = true;
    if (dd === hoy) minutosHoy += Number(r.minutos) || 0;
  });
  let repasosHoy = 0;
  _filas('Repasos').forEach(function (r) {
    const dd = _fmt(new Date(r.ts), 'yyyy-MM-dd');
    dias[dd] = true;
    if (dd === hoy) repasosHoy++;
  });
  let racha = 0;
  for (let i = dias[hoy] ? 0 : 1; i < 400; i++) {
    if (dias[_hoyTxt(-i)]) racha++; else break;
  }

  const cursos = _cursosListar().cursos;
  const activo = cursos.filter(function (c) { return c.progreso < 100; })[0] || null;
  return {
    pendientes: pendientesPorDia[0], pendientesPorDia: pendientesPorDia, totalTarjetas: tarjetas.length,
    minutosHoy: minutosHoy, repasosHoy: repasosHoy, racha: racha, cursoActivo: activo, cursos: cursos.length
  };
}

// =====================================================================
// Actividad: pasos por día y caminatas con GPS
// =====================================================================

/** Calorías activas estimadas al caminar: 0.5 kcal × kg × km (sección 7 del doc). */
function _kcalEstimadas(distanciaM, pesoKg) {
  if (!(pesoKg > 0) || !(distanciaM > 0)) return '';
  return Math.round(0.5 * pesoKg * distanciaM / 1000);
}

/** Upsert por fecha. El celular manda sus totales de los últimos días; el servidor completa distancia y kcal. */
function _actividadSync(d) {
  const cfg = _configLeer();
  const peso = Number(cfg.peso_kg) || 0;
  const zancada = Number(cfg.zancada_cm) || 70;
  const dias = Array.isArray(d.dias) ? d.dias.slice(0, 31) : [];
  const hoy = _hoyTxt();
  const limpios = dias.map(function (x) {
    const fecha = String(x.fecha || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoy) throw new Error('Fecha inválida: ' + fecha);
    const pasos = Math.round(Number(x.pasos));
    if (!(pasos >= 0 && pasos <= 150000)) throw new Error('Pasos fuera de rango el ' + fecha);
    const fuente = x.fuente_pasos === 'hc' ? 'hc' : 'sensor';
    let distancia = Number(x.distancia_m);
    if (!(distancia > 0)) distancia = Math.round(pasos * zancada / 100);
    let kcal = Number(x.kcal), origen = 'hc';
    if (!(kcal > 0)) { kcal = _kcalEstimadas(distancia, peso); origen = kcal === '' ? '' : 'estimado'; }
    return [fecha, pasos, Math.round(distancia), kcal, origen, fuente, new Date()];
  });
  if (!limpios.length) return { guardados: 0 };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = _hoja('Actividad_Diaria');
    sh.getRange('A:A').setNumberFormat('@');
    const datos = sh.getDataRange().getValues();
    const fila = {};
    for (let i = 1; i < datos.length; i++) fila[_diaTxt(datos[i][0])] = i + 1;
    limpios.forEach(function (r) {
      if (fila[r[0]]) sh.getRange(fila[r[0]], 1, 1, r.length).setValues([r]);
      else { sh.appendRow(r); fila[r[0]] = sh.getLastRow(); }
    });
  } finally {
    lock.releaseLock();
  }
  return { guardados: limpios.length };
}

function _actividadDias(n) {
  const porFecha = {};
  _filas('Actividad_Diaria').forEach(function (r) {
    porFecha[_diaTxt(r.fecha)] = { fecha: _diaTxt(r.fecha), pasos: Number(r.pasos) || 0, distancia_m: Number(r.distancia_m) || 0, kcal: r.kcal === '' ? null : Number(r.kcal), kcal_origen: String(r.kcal_origen || ''), fuente: String(r.fuente_pasos || ''), sync: r.sync_ts ? new Date(r.sync_ts).getTime() : null };
  });
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const f = _hoyTxt(-i);
    out.push(porFecha[f] || { fecha: f, pasos: null, distancia_m: null, kcal: null, kcal_origen: '', fuente: '', sync: null });
  }
  return out;
}

function _actividadHoy(cfg) {
  const hoy = _actividadDias(1)[0];
  return { hoy: hoy, meta: Number(cfg.meta_pasos) || 8000 };
}

function _actividadSemana() {
  const cfg = _configLeer();
  const caminatas = _filas('Caminatas').sort(function (a, b) { return new Date(b.inicio_ts) - new Date(a.inicio_ts); }).slice(0, 10)
    .map(function (r) {
      return { id: r.id, inicio: new Date(r.inicio_ts).getTime(), duracion_s: Number(r.duracion_s) || 0, distancia_m: Number(r.distancia_m) || 0, pasos: Number(r.pasos) || 0, velocidad_kmh: Number(r.velocidad_kmh) || 0, kcal: r.kcal === '' ? null : Number(r.kcal), cortada: _norm(r.cortada) === 'si' };
    });
  return { dias: _actividadDias(7), meta: Number(cfg.meta_pasos) || 8000, peso: Number(cfg.peso_kg) || null, zancada: Number(cfg.zancada_cm) || 70, caminatas: caminatas };
}

// --- Caminatas: el servidor recalcula todo desde los puntos (como en Brío) ---

function _haversine(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Tabla MET por velocidad (Compendium, tramos de caminata; igual que Brío). */
function _met(kmh) {
  if (kmh < 3.2) return 2.0;
  if (kmh < 4.0) return 2.8;
  if (kmh < 4.8) return 3.5;
  if (kmh < 5.5) return 4.3;
  if (kmh < 6.4) return 5.0;
  return 7.0;
}

/** Filtra puntos (precisión > 30 m, menos de 1 s, saltos > 12 km/h) y calcula distancia y tiempo en movimiento. */
function _calcularCaminata(puntos) {
  const validos = [];
  let descartados = 0;
  puntos.forEach(function (p) {
    if (!(isFinite(p.lat) && isFinite(p.lon) && isFinite(p.ts))) { descartados++; return; }
    if (Number(p.acc) > 30) { descartados++; return; }
    const prev = validos[validos.length - 1];
    if (prev) {
      const dt = (p.ts - prev.ts) / 1000;
      if (dt < 1) { descartados++; return; }
      const v = _haversine(prev, p) / dt * 3.6;
      if (v > 12) { descartados++; return; }
    }
    validos.push(p);
  });
  let distancia = 0, movimiento = 0, maxHueco = 0;
  for (let i = 1; i < validos.length; i++) {
    const dt = (validos[i].ts - validos[i - 1].ts) / 1000;
    const dm = _haversine(validos[i - 1], validos[i]);
    maxHueco = Math.max(maxHueco, dt);
    if (dm / dt * 3.6 >= 1) { distancia += dm; movimiento += dt; } // parado (semáforo) no cuenta
  }
  return { validos: validos, descartados: descartados, distancia: distancia, movimiento_s: movimiento, maxHueco_s: maxHueco };
}

function _caminataGuardar(d, dev) {
  const puntos = (Array.isArray(d.puntos) ? d.puntos : []).slice(0, 20000).map(function (p) {
    return { ts: Number(p.ts), lat: Number(p.lat), lon: Number(p.lon), acc: Number(p.acc) };
  }).sort(function (a, b) { return a.ts - b.ts; });
  const inicio = Number(d.inicio), fin = Number(d.fin);
  if (!(inicio > 0 && fin > inicio)) throw new Error('Tiempos de la caminata inválidos');
  if (fin - inicio > 12 * 3600000) throw new Error('Una caminata no puede durar más de 12 h');

  const c = _calcularCaminata(puntos);
  const peso = Number(_configLeer().peso_kg) || 0;
  const horas = c.movimiento_s / 3600;
  const kmh = horas > 0 ? (c.distancia / 1000) / horas : 0;
  const met = c.distancia > 0 ? _met(kmh) : 0;
  const kcal = peso > 0 && horas > 0 ? Math.round(met * peso * horas) : '';
  const pasos = Math.max(0, Math.round(Number(d.pasos) || 0));
  const precision = c.validos.length ? Math.round(c.validos.reduce(function (s, p) { return s + p.acc; }, 0) / c.validos.length) : '';
  const cortada = c.maxHueco_s > 600 || !!d.cortada; // 10 min sin puntos = probablemente se cortó
  const id = _id('cam');

  _append('Caminatas', [[id, new Date(inicio), new Date(fin), Math.round((fin - inicio) / 1000), Math.round(c.distancia), pasos,
    Math.round(kmh * 10) / 10, met, kcal, precision, puntos.length, cortada ? 'SI' : 'NO']]);
  // Los puntos quedan en Ubicaciones (origen caminata) para poder auditar el recorrido; se borran a los 30 días.
  const filas = puntos.filter(function (p) { return isFinite(p.lat) && isFinite(p.lon); })
    .map(function (p) { return [new Date(p.ts), p.lat, p.lon, isFinite(p.acc) ? p.acc : '', '', '', 'caminata', '', dev.id]; });
  for (let i = 0; i < filas.length; i += 2000) _append('Ubicaciones', filas.slice(i, i + 2000));

  return { id: id, distancia_m: Math.round(c.distancia), duracion_s: Math.round((fin - inicio) / 1000), movimiento_s: Math.round(c.movimiento_s), velocidad_kmh: Math.round(kmh * 10) / 10, met: met, kcal: kcal === '' ? null : kcal, descartados: c.descartados, cortada: cortada };
}

// =====================================================================
// Fase 0 — diagnóstico (se mantiene para la prueba T4)
// =====================================================================

/** Lote de puntos (diagnóstico y respaldo del registro del celular). Descarta los que ya están (mismo ts y dispositivo). */
function _ubicacionLote(d, dev) {
  const puntos = Array.isArray(d.puntos) ? d.puntos.slice(0, 1000) : [];
  let filas = puntos
    .filter(function (p) { return isFinite(p.lat) && isFinite(p.lon) && p.lat !== '' && p.lon !== ''; })
    .map(function (p) {
      const origen = ['fondo', 'sos', 'caminata'].indexOf(p.origen) >= 0 ? p.origen : 'fondo';
      const sos = /^sos_[\w-]+$/.test(String(p.sos_id || '')) ? p.sos_id : '';
      return [new Date(Number(p.ts) || Date.now()), Number(p.lat), Number(p.lon), _num(p.precision_m), _num(p.velocidad_mps), _num(p.bateria_pct), origen, sos, dev.id];
    });
  const recibidos = filas.length;
  if (d.deduplicar && filas.length) {
    const ya = {};
    _ubicacionesTs().forEach(function (t) { ya[t] = true; });
    filas = filas.filter(function (f) { const t = f[0].getTime(); if (ya[t]) return false; ya[t] = true; return true; });
  }
  if (filas.length) _append('Ubicaciones', filas);

  const pasos = Array.isArray(d.pasos) ? d.pasos.slice(0, 50) : [];
  const fp = pasos.map(function (s) { return [new Date(Number(s.ts) || Date.now()), s.total, s.boot ? new Date(Number(s.boot)) : '']; });
  if (fp.length) _append('Pasos_Muestras', fp);
  return { recibidos: recibidos, puntos: filas.length, pasos: fp.length };
}

function _num(v) { return v === '' || v == null || !isFinite(Number(v)) ? '' : Number(v); }

/** ts (ms) de todos los puntos guardados: para no duplicar al subir el respaldo. */
function _ubicacionesTs() {
  const sh = _hoja('Ubicaciones');
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return r[0] instanceof Date ? r[0].getTime() : Number(new Date(r[0])); });
}

// =====================================================================
// Fase 5 · Protección: token de ubicación y POST nativo
// =====================================================================

/** Crea (o renueva) el token restringido que Android pone en la URL de los POST nativos. */
function _seguridadToken(d, dev) {
  if (dev.plataforma !== 'android') throw new Error('El token de ubicación se pide desde el celular');
  _revocarUbicacion(dev.id);
  const token = _nuevoToken();
  _append('Dispositivos', [[_id('ubi'), 'Ubicación · ' + dev.id, 'ubicacion', _hash(token), new Date(), '', 'SI']]);
  return { token: token };
}

function _revocarUbicacion(devId) {
  const sh = _hoja('Dispositivos');
  const datos = sh.getDataRange().getValues();
  const cache = CacheService.getScriptCache();
  for (let i = 1; i < datos.length; i++) {
    if (datos[i][1] === 'Ubicación · ' + devId && _norm(datos[i][6]) !== 'no') {
      sh.getRange(i + 1, 7).setValue('NO');
      cache.remove('dev_' + datos[i][3]);
    }
  }
}

/** Un punto enviado por el servicio nativo. Query: k=token de ubicación, o=origen, s=id del SOS. */
function _ubicacionNativa(e) {
  try {
    const dev = _requireDispositivo(e.parameter.k);
    if (dev.plataforma !== 'ubicacion') throw new Error('Token no válido para ubicación');
    const p = JSON.parse((e.postData && e.postData.contents) || '{}');
    const lat = Number(p.latitude), lon = Number(p.longitude);
    if (!isFinite(lat) || !isFinite(lon) || p.latitude == null || p.longitude == null) throw new Error('Punto sin coordenadas');
    const origen = ['fondo', 'sos', 'caminata'].indexOf(e.parameter.o) >= 0 ? e.parameter.o : 'fondo';
    const sos = /^sos_[\w-]+$/.test(String(e.parameter.s || '')) ? e.parameter.s : '';
    _append('Ubicaciones', [[new Date(Number(p.time) || Date.now()), lat, lon,
      p.accuracy == null ? '' : Math.round(p.accuracy), _num(p.speed), _num(e.parameter.b), origen, sos, dev.id]]);
    return _json({ ok: true });
  } catch (err) {
    _logApi('ubicacion.nativa', null, false, 0, String((err && err.message) || err));
    return _json({ ok: false, error: String((err && err.message) || err) });
  }
}

/** Puntos de un día (hora de Lima) para el mapa del escritorio. */
function _ubicacionDia(d) {
  const fecha = String(d.fecha || _hoyTxt());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error('Fecha inválida');
  const ini = new Date(fecha + 'T00:00:00-05:00').getTime(), fin = ini + 86400000;
  const puntos = [];
  _filas('Ubicaciones').forEach(function (r) {
    const t = r.ts instanceof Date ? r.ts.getTime() : new Date(r.ts).getTime();
    if (t >= ini && t < fin && r.lat !== '' && r.lon !== '') {
      puntos.push({ ts: t, lat: Number(r.lat), lon: Number(r.lon), acc: r.precision_m === '' ? null : Number(r.precision_m), origen: String(r.origen || ''), sos: String(r.sos_id || '') });
    }
  });
  puntos.sort(function (a, b) { return a.ts - b.ts; });
  return { fecha: fecha, puntos: puntos.slice(-5000), total: puntos.length };
}

// =====================================================================
// Fase 7 · Recordatorios por voz (la notificación la programa el celular)
// =====================================================================

function _recordatorioCrear(d) {
  const texto = String(d.texto || '').trim().slice(0, 300);
  if (!texto) throw new Error('¿Qué te recuerdo?');
  const cuando = Number(d.cuando);
  if (!(cuando > Date.now() - 60000) || cuando > Date.now() + 400 * 86400000) throw new Error('Hora del recordatorio inválida');
  const id = /^rec_[\w-]{4,40}$/.test(String(d.id || '')) ? d.id : _id('rec');
  if (_filas('Recordatorios').some(function (r) { return r.id === id; })) return { id: id, ya: true };
  _append('Recordatorios', [[id, texto, new Date(cuando), d.origen === 'texto' ? 'texto' : 'voz', 'pendiente']]);
  return { id: id };
}

function _recordatoriosListar() {
  const ahora = Date.now();
  return {
    recordatorios: _filas('Recordatorios').filter(function (r) { return _norm(r.estado) === 'pendiente' && new Date(r.cuando_ts).getTime() > ahora - 3600000; })
      .map(function (r) { return { id: r.id, texto: String(r.texto), cuando: new Date(r.cuando_ts).getTime() }; })
      .sort(function (a, b) { return a.cuando - b.cuando; }).slice(0, 50)
  };
}

// =====================================================================
// Fase 6 · Entrenar
// =====================================================================

/** Guarda una sesión de rutina. Idempotente por id (lo genera el celular para poder reintentar). */
function _entrenoRegistrar(d) {
  const id = /^ent_[\w-]{4,40}$/.test(String(d.id || '')) ? d.id : _id('ent');
  if (_filas('Entrenos').some(function (r) { return r.id === id; })) return { id: id, ya: true };
  const rutina = ['fuerza', 'movilidad', 'pausa'].indexOf(d.rutina) >= 0 ? d.rutina : '';
  if (!rutina) throw new Error('Rutina desconocida');
  const ahora = Date.now();
  const fin = Math.min(Number(d.fin) || ahora, ahora + 60000);
  const inicio = Math.max(Number(d.inicio) || fin, fin - 3 * 3600000);
  const minutos = Math.max(1, Math.round((fin - inicio) / 60000));
  const total = Math.max(0, Math.min(50, Math.round(Number(d.total) || 0)));
  const completados = Math.max(0, Math.min(total, Math.round(Number(d.completados) || 0)));
  const ejercicios = (Array.isArray(d.ejercicios) ? d.ejercicios : []).slice(0, 50)
    .map(function (x) { return String(x).replace(/[^\w-]/g, '').slice(0, 30); }).join(',');
  const peso = Number(_configLeer().peso_kg);
  const met = rutina === 'fuerza' ? 3.8 : 2.3; // ejercicios con peso corporal moderados / estiramientos
  const kcal = peso > 0 ? Math.round(met * peso * minutos / 60) : '';
  const fecha = _fmt(new Date(inicio), 'yyyy-MM-dd');
  const sh = _hoja('Entrenos');
  sh.getRange('B:B').setNumberFormat('@');
  _append('Entrenos', [[id, fecha, new Date(inicio), new Date(fin), rutina, ejercicios, completados, total, minutos, kcal]]);
  return { id: id, minutos: minutos, kcal: kcal === '' ? null : kcal, completados: completados, total: total };
}

/** Últimos 7 días de entreno y racha (días seguidos con al menos una sesión, contando hoy o ayer). */
function _entrenoSemana() {
  const porDia = {};
  _filas('Entrenos').forEach(function (r) {
    const f = _diaTxt(r.fecha);
    if (!porDia[f]) porDia[f] = { sesiones: 0, minutos: 0, kcal: 0, rutinas: [] };
    porDia[f].sesiones += 1;
    porDia[f].minutos += Number(r.minutos) || 0;
    porDia[f].kcal += Number(r.kcal) || 0;
    if (porDia[f].rutinas.indexOf(String(r.rutina)) < 0) porDia[f].rutinas.push(String(r.rutina));
  });
  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const f = _hoyTxt(-i);
    dias.push(Object.assign({ fecha: f }, porDia[f] || { sesiones: 0, minutos: 0, kcal: 0, rutinas: [] }));
  }
  let racha = 0;
  let i = porDia[_hoyTxt(0)] ? 0 : 1;
  while (porDia[_hoyTxt(-i)]) { racha++; i++; }
  return { dias: dias, racha: racha, pausas: _norm(_configLeer().pausas) === 'si' };
}

// =====================================================================
// Fase 5 · SOS
// =====================================================================

function _sosActivo() {
  return _filas('SOS').filter(function (r) { return _norm(r.estado) === 'activo'; })
    .sort(function (a, b) { return new Date(b.inicio_ts) - new Date(a.inicio_ts); })[0] || null;
}

function _enlaceSeguimiento(t) { return ScriptApp.getService().getUrl() + '?sos=' + encodeURIComponent(t); }

function _sosDTO(r) {
  return { id: r.id, inicio: new Date(r.inicio_ts).getTime(), estado: String(r.estado), enlace: _enlaceSeguimiento(r.token_publico),
    lat: r.lat === '' ? null : Number(r.lat), lon: r.lon === '' ? null : Number(r.lon), correos: String(r.correos || '') };
}

function _destinatariosSOS() {
  return _filas('Contactos_SOS').filter(function (r) { return _norm(r.activo) !== 'no' && /@/.test(String(r.correo)); })
    .map(function (r) { return String(r.correo).trim(); });
}

/** Activa un SOS. Idempotente: si ya hay uno activo (o el mismo cliente_id), devuelve ese. */
function _sosActivar(d, dev) {
  const cliente = String(d.cliente_id || '').slice(0, 40);
  const todos = _filas('SOS');
  const mismo = cliente && todos.filter(function (r) { return String(r.nota || '').split(' ')[0] === cliente; })[0];
  if (mismo) return Object.assign(_sosDTO(mismo), { nuevo: false });
  const activo = _sosActivo();
  if (activo) return Object.assign(_sosDTO(activo), { nuevo: false });

  const hay = d.lat !== '' && d.lat != null && isFinite(d.lat) && d.lon !== '' && d.lon != null && isFinite(d.lon);
  const inicio = new Date(Number(d.ts) > 0 && Number(d.ts) <= Date.now() + 60000 ? Number(d.ts) : Date.now());
  const id = _id('sos');
  const tokenPublico = _nuevoToken();
  const para = _destinatariosSOS();
  const fila = [id, inicio, '', 'activo', hay ? Number(d.lat) : '', hay ? Number(d.lon) : '', _num(d.precision_m), _num(d.bateria_pct), tokenPublico, '', para.join(', '), cliente];
  _append('SOS', [fila]);
  if (hay) _append('Ubicaciones', [[inicio, Number(d.lat), Number(d.lon), _num(d.precision_m), '', _num(d.bateria_pct), 'sos', id, dev.id]]);

  const r = { id: id, inicio_ts: inicio, estado: 'activo', lat: fila[4], lon: fila[5], precision_m: fila[6], bateria_pct: fila[7], token_publico: tokenPublico, correos: fila[10] };
  let errorCorreo = '';
  try { _sosCorreo('activar', r, para); } catch (err) { errorCorreo = String(err.message || err); }
  return Object.assign(_sosDTO(r), { nuevo: true, destinatarios: para.length, errorCorreo: errorCorreo });
}

function _sosCerrar(d) {
  const tipo = d.tipo === 'falsa_alarma' ? 'falsa_alarma' : 'cerrado';
  const r = _filas('SOS').filter(function (x) { return x.id === d.id; })[0];
  if (!r) throw new Error('No existe ese SOS');
  if (_norm(r.estado) !== 'activo') return { cerrado: true, ya: true };
  const ahora = new Date();
  _actualizar('SOS', d.id, { estado: tipo, fin_ts: ahora, expira_ts: new Date(ahora.getTime() + 24 * 3600000) });
  let errorCorreo = '';
  try { _sosCorreo(tipo, r, _destinatariosSOS()); } catch (err) { errorCorreo = String(err.message || err); }
  return { cerrado: true, errorCorreo: errorCorreo };
}

function _sosCorreo(tipo, r, para) {
  const yo = Session.getEffectiveUser().getEmail();
  const nombre = String(_configLeer().nombre || 'Jean Paul');
  const hora = _fmt(new Date(), "dd/MM/yyyy HH:mm 'h'");
  let asunto, cuerpo;
  if (tipo === 'activar') {
    const mapa = r.lat !== '' && r.lat != null ? 'https://www.google.com/maps?q=' + r.lat + ',' + r.lon : '(no se pudo obtener; mira el seguimiento en vivo)';
    asunto = 'URGENTE · ' + nombre + ' activó una alerta de emergencia';
    cuerpo = nombre + ' activó una alerta de emergencia desde Jarvis.\n\n' +
      'Hora: ' + _fmt(new Date(r.inicio_ts), "dd/MM/yyyy HH:mm 'h'") + '\n' +
      'Ubicación: ' + mapa + (r.precision_m !== '' && r.precision_m != null ? ' (±' + r.precision_m + ' m)' : '') + '\n' +
      'Seguimiento en vivo: ' + _enlaceSeguimiento(r.token_publico) + '\n' +
      (r.bateria_pct !== '' && r.bateria_pct != null ? 'Batería: ' + r.bateria_pct + ' %\n' : '') +
      '\nLlámalo ahora. Si no responde y crees que está en peligro, llama al 105 (Policía Nacional del Perú).\n' +
      'Te llegará otro correo cuando cierre la alerta.';
  } else {
    asunto = (tipo === 'falsa_alarma' ? 'Falsa alarma · ' : 'Está bien · ') + nombre + ' cerró la alerta de emergencia';
    cuerpo = nombre + (tipo === 'falsa_alarma' ? ' indicó que la alerta fue una falsa alarma.' : ' indicó que está bien y cerró la alerta.') +
      '\n\nHora de cierre: ' + hora + '\nEl enlace de seguimiento deja de funcionar en 24 horas.';
  }
  const correo = { to: (para.length ? para : [yo]).join(','), subject: asunto, body: cuerpo };
  if (para.length) correo.cc = yo;
  MailApp.sendEmail(correo);
}

/** Datos de la página pública de seguimiento (la llama la página con google.script.run). */
function seguimientoDatos(token) {
  const r = _filas('SOS').filter(function (x) { return String(x.token_publico) === String(token || ''); })[0];
  if (!r || !token) return { error: 'Enlace no válido' };
  if (r.expira_ts && Date.now() > new Date(r.expira_ts).getTime()) return { vencido: true };
  const puntos = _filas('Ubicaciones').filter(function (u) { return u.sos_id === r.id && u.lat !== ''; })
    .map(function (u) { return { ts: new Date(u.ts).getTime(), lat: Number(u.lat), lon: Number(u.lon), acc: u.precision_m === '' ? null : Number(u.precision_m), bat: u.bateria_pct === '' ? null : Number(u.bateria_pct) }; })
    .sort(function (a, b) { return a.ts - b.ts; }).slice(-2000);
  const bat = puntos.filter(function (p) { return p.bat != null; }).slice(-1)[0];
  return { nombre: String(_configLeer().nombre || 'Jean Paul'), estado: String(r.estado), inicio: new Date(r.inicio_ts).getTime(),
    fin: r.fin_ts ? new Date(r.fin_ts).getTime() : null, bateria: bat ? bat.bat : (r.bateria_pct === '' ? null : Number(r.bateria_pct)), puntos: puntos, ahora: Date.now() };
}

function _paginaSeguimiento(token) {
  const html = HTML_SEGUIMIENTO.replace('%%TOKEN%%', JSON.stringify(String(token)).replace(/</g, '\\u003c'));
  return HtmlService.createHtmlOutput(html).setTitle('Jarvis · seguimiento SOS')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

const HTML_SEGUIMIENTO = '<!doctype html><html><head><meta charset="utf-8">' +
  '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">' +
  '<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>' +
  '<style>body{margin:0;font-family:system-ui,sans-serif;background:#070b12;color:#e6edf5}header{padding:12px 16px}' +
  'h1{font-size:18px;margin:0 0 4px}.est{display:inline-block;padding:2px 10px;border-radius:99px;font-size:13px;font-weight:600}' +
  '.act{background:#d93a3a;color:#fff}.cer{background:#2a7a5a;color:#fff}p{margin:4px 0;font-size:14px;color:#b9c6d6}' +
  '#mapa{height:62vh}.acc{display:flex;gap:8px;padding:12px 16px}.acc a{flex:1;text-align:center;padding:12px;border-radius:10px;' +
  'background:#4cc2ff;color:#04121c;font-weight:600;text-decoration:none}.acc a.r{background:#d93a3a;color:#fff}</style></head><body>' +
  '<header><h1 id="t">Cargando…</h1><p id="d"></p></header><div id="mapa"></div>' +
  '<div class="acc"><a id="gm" href="#" target="_blank">Abrir en Google Maps</a><a class="r" href="tel:105">Llamar al 105</a></div>' +
  '<p style="padding:0 16px 16px">Se actualiza cada minuto. Enlace privado: no lo compartas en redes.</p>' +
  '<script>var TOKEN=%%TOKEN%%;var mapa=L.map("mapa");L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",' +
  '{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(mapa);mapa.setView([-12.05,-77.04],12);var capa=L.layerGroup().addTo(mapa);var primera=true;' +
  'function hora(ms){return new Date(ms).toLocaleTimeString("es-PE",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"America/Lima"})}' +
  'function pintar(r){var t=document.getElementById("t"),d=document.getElementById("d");' +
  'if(r.error||r.vencido){t.textContent=r.vencido?"Enlace vencido":"Enlace no válido";d.textContent="";return}' +
  'var act=r.estado==="activo";t.innerHTML=r.nombre+" · <span class=\\"est "+(act?"act":"cer")+"\\">"+(act?"ALERTA ACTIVA":(r.estado==="falsa_alarma"?"FALSA ALARMA":"CERRADA · ESTÁ BIEN"))+"</span>";' +
  'var u=r.puntos[r.puntos.length-1];var min=u?Math.max(0,Math.round((r.ahora-u.ts)/60000)):null;' +
  'd.textContent="Desde las "+hora(r.inicio)+(u?" · última ubicación "+hora(u.ts)+" (hace "+min+" min)"+(u.acc?" · ±"+u.acc+" m":""):" · sin ubicación todavía")+(r.bateria!=null?" · batería "+r.bateria+" %":"");' +
  'capa.clearLayers();if(!u)return;var ll=r.puntos.map(function(p){return[p.lat,p.lon]});' +
  'L.polyline(ll,{color:"#4cc2ff",weight:4}).addTo(capa);L.circleMarker(ll[ll.length-1],{radius:9,color:"#fff",fillColor:"#d93a3a",fillOpacity:1}).addTo(capa);' +
  'if(u.acc)L.circle(ll[ll.length-1],{radius:u.acc,color:"#d93a3a",weight:1,fillOpacity:.1}).addTo(capa);' +
  'document.getElementById("gm").href="https://www.google.com/maps?q="+u.lat+","+u.lon;' +
  'if(primera){mapa.setView(ll[ll.length-1],16);primera=false}}' +
  'function cargar(){google.script.run.withSuccessHandler(pintar).withFailureHandler(function(){document.getElementById("d").textContent="Sin conexión, reintentando…"}).seguimientoDatos(TOKEN)}' +
  'cargar();setInterval(cargar,60000);</script></body></html>';

/** Disparador horario: SOS activo con más de 6 h sin puntos → aviso a Jean Paul (una sola vez). */
function vencerSOS() {
  const activos = _filas('SOS').filter(function (r) { return _norm(r.estado) === 'activo' && String(r.nota || '').indexOf('aviso6h') < 0; });
  if (!activos.length) return;
  const ultimos = {};
  _filas('Ubicaciones').forEach(function (u) {
    if (!u.sos_id) return;
    const t = new Date(u.ts).getTime();
    if (!(ultimos[u.sos_id] > t)) ultimos[u.sos_id] = t;
  });
  activos.forEach(function (r) {
    const ultimo = ultimos[r.id] || new Date(r.inicio_ts).getTime();
    if (Date.now() - ultimo < 6 * 3600000) return;
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Jarvis · SOS activo sin ubicación hace más de 6 h',
      'El SOS ' + r.id + ' sigue activo y no recibe ubicación desde ' + _fmt(new Date(ultimo), "dd/MM HH:mm 'h'") + '.\n' +
      'Si estás bien, ciérralo en Jarvis (Estoy bien). El enlace de seguimiento sigue abierto mientras esté activo.');
    _actualizar('SOS', r.id, { nota: (String(r.nota || '') + ' aviso6h').trim() });
  });
}

/** Disparador diario 03:00: borra puntos de más de retencion_dias, salvo los ligados a un SOS. */
function limpiarUbicaciones() {
  const dias = Number(_configLeer().retencion_dias) || 30;
  const corte = Date.now() - dias * 86400000;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = _hoja('Ubicaciones');
    if (sh.getLastRow() < 2) return;
    const ancho = HOJAS.Ubicaciones.length;
    const datos = sh.getRange(2, 1, sh.getLastRow() - 1, ancho).getValues();
    const quedan = datos.filter(function (r) { return r[7] !== '' || new Date(r[0]).getTime() >= corte; });
    if (quedan.length === datos.length) return;
    sh.getRange(2, 1, datos.length, ancho).clearContent();
    if (quedan.length) sh.getRange(2, 1, quedan.length, ancho).setValues(quedan);
    Logger.log('Ubicaciones borradas: ' + (datos.length - quedan.length));
  } finally {
    lock.releaseLock();
  }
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

/** Cambia columnas de la fila cuyo id (columna A) coincide. `validar` recibe la fila actual. */
function _actualizar(nombre, id, cambios, validar) {
  if (!id) throw new Error('Falta el id');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = _hoja(nombre);
    const datos = sh.getDataRange().getValues();
    const cab = datos[0];
    for (let i = 1; i < datos.length; i++) {
      if (String(datos[i][0]) === String(id)) {
        if (validar) {
          const o = {}; cab.forEach(function (c, k) { o[c] = datos[i][k]; });
          validar(o);
        }
        Object.keys(cambios).forEach(function (col) {
          const k = cab.indexOf(col);
          if (k < 0) throw new Error('Columna desconocida: ' + col);
          sh.getRange(i + 1, k + 1).setValue(cambios[col]);
        });
        return;
      }
    }
  } finally {
    lock.releaseLock();
  }
  throw new Error('No encontrado');
}

function _logApi(accion, dev, ok, ms, error) {
  // Solo se registran errores y acciones de escritura, para no llenar la hoja con lecturas.
  if (ok && /^(ping|inicio\..*|agenda\.listar|ajustes\.leer|log|.*\.(listar|pendientes|resumen))$/.test(String(accion))) return;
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
