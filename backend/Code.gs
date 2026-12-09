/**
 * Jarvis · Fase 0 — backend de diagnóstico.
 * Script vinculado al Google Sheet "Jarvis_DB" (Extensiones › Apps Script).
 *
 * Pasos (una sola vez):
 *   1. Pegar este archivo en Code.gs y guardar.
 *   2. Ejecutar setupFase0()  → crea las hojas y te envía el token por correo.
 *   3. Implementar › Nueva implementación › Aplicación web
 *        Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
 *      y copiar la URL que termina en /exec.
 *
 * Reglas heredadas de Brío/Aurora: setup idempotente, escrituras con LockService,
 * token dentro del body (nunca en headers), respuesta siempre JSON.
 */

const HOJAS = {
  Fase0_Log: ['ts', 'prueba', 'resultado', 'detalle'],
  Ubicaciones: ['ts', 'lat', 'lon', 'precision_m', 'velocidad_mps', 'bateria_pct', 'origen', 'sos_id', 'dispositivo_id'],
  Pasos_Muestras: ['ts', 'sensor_total', 'boot_ts'],
  Contactos_SOS: ['nombre', 'correo', 'celular', 'principal', 'activo'],
  Outlook_Raw: ['run_id', 'evento_id', 'inicio', 'fin', 'asunto', 'ubicacion', 'enlace', 'todo_el_dia', 'cancelado', 'cantidad']
};

// ---------- Setup ----------

function setupFase0() {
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

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN_HASH')) {
    const token = _nuevoToken();
    props.setProperty('TOKEN_HASH', _hash(token));
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      'Jarvis · token de la Fase 0',
      'Copia este token y pégalo en la app (sección Conexión):\n\n' + token +
      '\n\nNo lo compartas. Si se filtra, ejecuta rotarToken() en Apps Script.');
    Logger.log('Token enviado a tu Gmail.');
  } else {
    Logger.log('Las hojas están listas. El token ya existía (usa rotarToken() si lo perdiste).');
  }
}

function rotarToken() {
  PropertiesService.getScriptProperties().deleteProperty('TOKEN_HASH');
  setupFase0();
}

/** T7: ejecútalo después de que corra el flujo de Power Automate. */
function revisarOutlook() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Outlook_Raw');
  const filas = Math.max(sh.getLastRow() - 1, 0);
  if (!filas) { Logger.log('T7 FALLA · Outlook_Raw está vacía. El flujo no escribió nada.'); return; }
  const datos = sh.getRange(2, 1, filas, HOJAS.Outlook_Raw.length).getValues();
  const fin = datos.filter(function (r) { return r[1] === '__FIN__'; });
  const eventos = datos.filter(function (r) { return r[1] !== '__FIN__'; });
  Logger.log('T7 · filas de eventos: ' + eventos.length + ' · marcadores __FIN__: ' + fin.length);
  if (eventos.length) Logger.log('Ejemplo: ' + JSON.stringify(eventos[0]));
  Logger.log(fin.length ? 'T7 PASA' : 'T7 REVISAR · falta la fila marcador __FIN__');
}

// ---------- Web ----------

function doGet() {
  return _json({ ok: true, datos: { servicio: 'Jarvis Fase 0', hora: _ahora() } });
}

function doPost(e) {
  const t0 = Date.now();
  let req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return _json({ ok: false, error: 'JSON inválido' });
  }
  try {
    _requireToken(req.token);
    const d = req.datos || {};
    switch (req.accion) {
      case 'ping': return _json({ ok: true, datos: { hora: _ahora() } });
      case 'log': return _json({ ok: true, datos: _log(d) });
      case 'ubicacion.lote': return _json({ ok: true, datos: _ubicaciones(d) });
      case 'sos.prueba': return _json({ ok: true, datos: _sosPrueba(d) });
      default: return _json({ ok: false, error: 'Acción desconocida: ' + req.accion });
    }
  } catch (err) {
    return _json({ ok: false, error: String(err.message || err) });
  } finally {
    if (Date.now() - t0 > 20000) console.warn('doPost lento: ' + (Date.now() - t0) + ' ms');
  }
}

// ---------- Acciones ----------

function _log(d) {
  _append('Fase0_Log', [[new Date(), String(d.prueba || ''), String(d.resultado || ''), String(d.detalle || '').slice(0, 1000)]]);
  return { guardado: true };
}

function _ubicaciones(d) {
  const puntos = Array.isArray(d.puntos) ? d.puntos.slice(0, 500) : [];
  const filas = puntos
    .filter(function (p) { return isFinite(p.lat) && isFinite(p.lon); })
    .map(function (p) {
      return [new Date(Number(p.ts) || Date.now()), Number(p.lat), Number(p.lon), p.precision_m, p.velocidad_mps, p.bateria_pct, p.origen || 'fondo', '', 'fase0'];
    });
  if (filas.length) _append('Ubicaciones', filas);

  const pasos = Array.isArray(d.pasos) ? d.pasos.slice(0, 50) : [];
  const fp = pasos.map(function (s) { return [new Date(Number(s.ts) || Date.now()), s.total, s.boot ? new Date(Number(s.boot)) : '']; });
  if (fp.length) _append('Pasos_Muestras', fp);

  return { puntos: filas.length, pasos: fp.length };
}

function _sosPrueba(d) {
  const contactos = _contactosActivos();
  const yo = Session.getEffectiveUser().getEmail();
  const para = contactos.length ? contactos.map(function (c) { return c.correo; }) : [yo];

  const hay = d.lat !== '' && d.lat != null && d.lon !== '' && d.lon != null;
  const mapa = hay ? 'https://www.google.com/maps?q=' + d.lat + ',' + d.lon : '(no se pudo obtener la ubicación)';
  const hora = Utilities.formatDate(new Date(), 'America/Lima', "dd/MM/yyyy HH:mm 'h'");

  const cuerpo =
    'ESTO ES UNA PRUEBA. No hace falta que hagas nada.\n\n' +
    'Así se verá una alerta real de Jarvis cuando Jean Paul pida ayuda:\n\n' +
    'Hora: ' + hora + '\n' +
    'Ubicación: ' + mapa + '\n' +
    (d.precision_m ? 'Precisión: ' + d.precision_m + ' m\n' : '') +
    (d.bateria_pct !== '' && d.bateria_pct != null ? 'Batería: ' + d.bateria_pct + ' %\n' : '') +
    '\nEn una alerta real llegará además un enlace de seguimiento en vivo.';

  const correo = { to: para.join(','), subject: '[PRUEBA] Jarvis · alerta SOS', body: cuerpo };
  if (contactos.length) correo.cc = yo;
  MailApp.sendEmail(correo);
  _log({ prueba: 'T8', resultado: 'ENVIADO', detalle: para.join(', ') + ' · ' + mapa });
  return { destinatarios: para };
}

// ---------- Utilidades ----------

function _contactosActivos() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Contactos_SOS');
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues()
    .filter(function (r) { return _norm(r[4]) !== 'no' && /@/.test(String(r[1])); })
    .map(function (r) { return { nombre: r[0], correo: String(r[1]).trim(), celular: r[2], principal: _norm(r[3]) === 'si' }; });
}

function _requireToken(token) {
  if (!token) throw new Error('Falta el token');
  const guardado = PropertiesService.getScriptProperties().getProperty('TOKEN_HASH');
  if (!guardado) throw new Error('Backend sin configurar: ejecuta setupFase0()');
  if (_hash(String(token).trim()) !== guardado) throw new Error('Token inválido');
}

function _append(nombre, filas) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(nombre);
    if (!sh) throw new Error('Falta la hoja ' + nombre + ': ejecuta setupFase0()');
    sh.getRange(sh.getLastRow() + 1, 1, filas.length, filas[0].length).setValues(filas);
  } finally {
    lock.releaseLock();
  }
}

function _nuevoToken() {
  return Utilities.base64EncodeWebSafe(Utilities.getUuid() + Utilities.getUuid()).replace(/=+$/, '');
}

function _hash(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function _norm(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

function _ahora() { return Utilities.formatDate(new Date(), 'America/Lima', 'yyyy-MM-dd HH:mm:ss'); }

function _json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
