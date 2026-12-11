/* Jarvis por voz (Fase 7): hablar con la voz elegida, escuchar, interpretar comandos fijos
   (sin IA) y ejecutarlos sobre lo que ya existe en la app. */
(function () {
  'use strict';
  const J = window.J;
  const e = J.esc;
  const U = J.ui;
  const plugin = (n) => (J.esNativo ? window.Capacitor.registerPlugin(n) : null);
  const TTS = plugin('TextToSpeech');
  const Speech = plugin('SpeechRecognition');
  const Notif = plugin('LocalNotifications');

  // ==================================================================
  // Voz: elegir, hablar, escuchar
  // ==================================================================
  const CFG_DEF = { voz: null, tono: 0.85, velocidad: 1.0, hablar: true };
  function cfg() { return Object.assign({}, CFG_DEF, J.LS.get('voz_cfg', {})); }
  function guardarCfg(c) { J.LS.set('voz_cfg', Object.assign(cfg(), c)); }

  let cacheVoces = null;
  /** Voces en español (y la posición que el plugin nativo necesita). */
  async function voces() {
    if (cacheVoces) return cacheVoces;
    let lista = [];
    if (TTS) {
      try {
        const r = await TTS.getSupportedVoices();
        lista = (r.voices || []).map((v, i) => ({ id: String(i), nombre: v.name || v.voiceURI || 'Voz ' + i, lang: v.lang || '', local: !!v.localService }));
      } catch (x) { lista = []; }
    } else if (window.speechSynthesis) {
      const obtener = () => window.speechSynthesis.getVoices();
      let vs = obtener();
      if (!vs.length) {
        await new Promise((ok) => { window.speechSynthesis.onvoiceschanged = ok; setTimeout(ok, 1500); });
        vs = obtener();
      }
      lista = vs.map((v) => ({ id: v.name, nombre: v.name, lang: v.lang || '', local: !!v.localService }));
    }
    cacheVoces = lista.filter((v) => /^es/i.test(v.lang)).sort((a, b) => a.lang.localeCompare(b.lang) || a.nombre.localeCompare(b.nombre));
    return cacheVoces;
  }

  /** Nombre más legible para las voces de Google en Android ("es-us-x-esd-local" → "Español EE. UU. · esd"). */
  function etiqueta(v) {
    const m = /^([a-z]{2})-([a-z]{2})-x-([a-z]+)-(local|network)$/i.exec(v.nombre);
    const pais = { us: 'Latinoamérica', es: 'España', mx: 'México' };
    if (m) return `Español ${pais[m[2].toLowerCase()] || m[2].toUpperCase()} · ${m[3]}${m[4] === 'network' ? ' (internet)' : ''}`;
    return v.nombre;
  }

  let hablando = false;
  async function decir(texto, forzar) {
    const c = cfg();
    if ((!c.hablar && !forzar) || !texto) return;
    hablando = true; marcar();
    try {
      if (TTS) {
        const op = { text: texto, lang: 'es-ES', rate: c.velocidad, pitch: c.tono, volume: 1.0 };
        if (c.voz != null && c.voz !== '') op.voice = Number(c.voz);
        try { await TTS.stop(); } catch (x) { /* nada */ }
        await TTS.speak(op);
      } else if (window.speechSynthesis) {
        await new Promise((ok) => {
          const u = new SpeechSynthesisUtterance(texto);
          u.lang = 'es-ES'; u.rate = c.velocidad; u.pitch = c.tono;
          const v = window.speechSynthesis.getVoices().find((x) => x.name === c.voz);
          if (v) { u.voice = v; u.lang = v.lang; }
          u.onend = ok; u.onerror = ok;
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        });
      }
    } catch (x) { /* sin voz */ }
    hablando = false; marcar();
  }

  let escuchando = false;
  async function escuchar() {
    if (Speech) {
      const av = await Speech.available();
      if (!av.available) throw new Error('El reconocimiento de voz no está disponible en este celular.');
      const p = await Speech.requestPermissions();
      if (p && p.speechRecognition && p.speechRecognition !== 'granted') throw new Error('Sin permiso de micrófono.');
      escuchando = true; marcar();
      try {
        const r = await Speech.start({ language: 'es-PE', maxResults: 1, prompt: 'Te escucho', partialResults: false, popup: true });
        return ((r && r.matches && r.matches[0]) || '').trim();
      } finally { escuchando = false; marcar(); }
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) throw new Error('Este navegador no permite hablar con Jarvis. Usa Chrome o Edge, o escribe el comando.');
    escuchando = true; marcar();
    try {
      return await new Promise((resolve, reject) => {
        const rec = new SR();
        let dicho = '';
        rec.lang = 'es-PE'; rec.interimResults = false; rec.maxAlternatives = 1;
        rec.onresult = (ev) => { dicho = ev.results[0][0].transcript.trim(); };
        rec.onerror = (ev) => reject(new Error(ev.error === 'not-allowed' ? 'Sin permiso de micrófono.' : (ev.error === 'no-speech' ? 'No te escuché.' : 'No se pudo escuchar (' + ev.error + ').')));
        rec.onend = () => resolve(dicho);
        rec.start();
      });
    } finally { escuchando = false; marcar(); }
  }

  function marcar() {
    const orb = document.getElementById('j-orb');
    if (orb) { orb.classList.toggle('escucha', escuchando); orb.classList.toggle('habla', hablando); }
    const est = document.getElementById('j-estado');
    if (est) est.textContent = escuchando ? 'Te escucho…' : (hablando ? 'Hablando…' : 'Toca el micrófono o escribe');
  }

  // ==================================================================
  // Lenguaje: normalizar, números, días y horas
  // ==================================================================
  function norm(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[¿?¡!.,;]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(oye |hola )?jarvis\b\s*/, '');
  }
  const NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
    trece: 13, catorce: 14, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, 'cuarenta y cinco': 45, cincuenta: 50, sesenta: 60, noventa: 90 };
  const NUMRX = Object.keys(NUM).sort((a, b) => b.length - a.length).join('|');
  /** Cambia números en palabras por dígitos solo donde importan (tras "a las", "en", "por", "de", "modo enfoque"). */
  function digitos(t) {
    return t.replace(new RegExp(`\\b(a las?|en|por|de|enfoque|durante)\\s+(${NUMRX})\\b`, 'g'), (m, pre, n) => pre + ' ' + NUM[n]);
  }

  const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

  /** Busca día y hora en el texto. Devuelve {dia: Date 00:00, h, m, at, rel, quitar: [frases]} o lo que encuentre. */
  function cuando(t, ahora) {
    ahora = ahora || Date.now();
    const out = { quitar: [] };
    const rel = /\bdentro de (\d+) (minutos?|horas?)\b|\ben (\d+) (minutos?|horas?)\b/.exec(t);
    if (rel) {
      const n = Number(rel[1] || rel[3]), u = rel[2] || rel[4];
      out.at = ahora + n * (/^hora/.test(u) ? 3600000 : 60000);
      out.rel = true; out.quitar.push(rel[0]);
      return out;
    }
    const base = J.inicioDia(new Date(ahora), 0);
    const t2 = t.replace(/de la manana/g, 'de_la_manana');
    let mm;
    if ((mm = /\bpasado manana\b/.exec(t2))) { out.dia = J.inicioDia(base, 2); out.quitar.push(mm[0]); }
    else if ((mm = /\bmanana\b/.exec(t2))) { out.dia = J.inicioDia(base, 1); out.quitar.push(mm[0]); }
    else if ((mm = /\bhoy\b/.exec(t2))) { out.dia = base; out.quitar.push(mm[0]); }
    else if ((mm = new RegExp(`\\b(el proximo |este |el )?(${DIAS.join('|')})\\b`).exec(t2))) {
      const dw = DIAS.indexOf(mm[2]);
      let k = (dw - base.getDay() + 7) % 7; if (k === 0) k = 7;
      out.dia = J.inicioDia(base, k); out.quitar.push(mm[0].trim());
    }
    if ((mm = /\b(al )?mediodia\b/.exec(t2))) { out.h = 12; out.m = 0; out.quitar.push(mm[0]); }
    else if ((mm = /\ba (?:las|la) (\d{1,2})(?:[:.h ](\d{2}))?(?: (y media|y cuarto|menos cuarto))?(?: ?(am|pm|a m|p m|de_la_manana|de la tarde|de la noche|de la madrugada))?\b/.exec(t2))) {
      let h = Number(mm[1]), m = Number(mm[2] || 0);
      if (mm[3] === 'y media') m = 30; else if (mm[3] === 'y cuarto') m = 15; else if (mm[3] === 'menos cuarto') { h -= 1; m = 45; }
      const suf = mm[4] || '';
      if (/pm|p m|tarde|noche/.test(suf) && h < 12) h += 12;
      else if (/am|a m|manana|madrugada/.test(suf)) { if (h === 12) h = 0; }
      else if (h >= 1 && h <= 7) h += 12; // "a las 4" casi siempre es de la tarde
      if (h > 23 || m > 59) return out;
      out.h = h; out.m = m; out.quitar.push(mm[0].replace('de_la_manana', 'de la manana'));
    }
    if (out.h != null) {
      const dia = out.dia || J.inicioDia(new Date(ahora), 0);
      out.at = dia.getTime() + (out.h * 60 + out.m) * 60000;
      if (!out.dia && out.at <= ahora) out.at += 86400000; // "a las 9" ya pasó → mañana
    }
    return out;
  }

  function quitarFrases(t, frases) {
    let r = ' ' + t + ' ';
    frases.forEach((f) => { r = r.replace(' ' + f + ' ', ' '); });
    return r.replace(/\s+/g, ' ').trim();
  }
  function limpiarTitulo(t) {
    return t.replace(/^(que |para |el |la |un |una |de )+/, '').replace(/( para| el| la| de| a)$/g, '').trim();
  }
  /** Devuelve las palabras del título con sus tildes y mayúsculas originales. */
  function conAcentos(tituloNorm, original) {
    const toks = String(original || '').replace(/[¿?¡!.,;:"]/g, ' ').split(/\s+/).filter(Boolean);
    return tituloNorm.split(' ').filter(Boolean).map((w) => {
      const i = toks.findIndex((x) => norm(x) === w);
      if (i < 0) return w;
      const o = toks[i]; toks.splice(i, 1); return o;
    }).join(' ');
  }
  const mayus = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const hhmm = (ms) => J.hora(ms);
  const diaTxt = (ms) => {
    const d0 = J.inicioDia(new Date(), 0).getTime();
    const k = Math.round((J.inicioDia(new Date(ms), 0).getTime() - d0) / 86400000);
    const nom = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(ms).getDay()];
    return k === 0 ? 'hoy' : k === 1 ? 'mañana' : k === 2 ? 'pasado mañana' : (k > 0 && k < 7 ? 'el ' + nom : 'el ' + nom + ' ' + new Date(ms).getDate());
  };
  const miles = (n) => String(Math.round(Number(n || 0))); // sin separador: la voz lee "5,230" como decimal

  // ==================================================================
  // Acciones
  // ==================================================================
  async function eventosDe(dia) {
    const ini = J.inicioDia(dia, 0), fin = J.inicioDia(dia, 1);
    const r = await J.api('agenda.listar', { desde: ini.toISOString(), hasta: fin.toISOString() });
    return r.eventos.filter((x) => x.fin > ini.getTime() && x.inicio < fin.getTime()).sort((a, b) => a.inicio - b.inicio);
  }
  const nombreEv = (x) => x.fuente === 'trabajo' ? 'un bloque de trabajo' : (x.titulo || 'un evento');

  async function agendaDia(dia) {
    const evs = await eventosDe(dia);
    const cuandoTxt = diaTxt(dia.getTime());
    const conHora = evs.filter((x) => !x.todoElDia && x.fin > Date.now());
    const todo = evs.filter((x) => x.todoElDia).map((x) => x.titulo).filter(Boolean);
    if (!conHora.length && !todo.length) return `No tienes nada en tu agenda ${cuandoTxt}.`;
    let r = conHora.length ? `${mayus(cuandoTxt)} ${conHora.length === 1 ? 'tienes una cosa' : 'tienes ' + conHora.length + ' cosas'}: ` +
      conHora.slice(0, 6).map((x) => `a las ${hhmm(x.inicio)}, ${nombreEv(x)}`).join('; ') + (conHora.length > 6 ? '; y más.' : '.') : `${mayus(cuandoTxt)} no tienes reuniones con hora.`;
    if (todo.length) r += ' Todo el día: ' + todo.join(', ') + '.';
    return r;
  }

  async function proxima() {
    const ahora = Date.now();
    const r = await J.api('agenda.listar', { desde: new Date(ahora).toISOString(), hasta: new Date(ahora + 7 * 86400000).toISOString() });
    const x = r.eventos.filter((v) => !v.todoElDia && v.inicio > ahora).sort((a, b) => a.inicio - b.inicio)[0];
    if (!x) return 'No tienes reuniones en los próximos 7 días.';
    const min = Math.round((x.inicio - ahora) / 60000);
    const en = min < 60 ? `en ${min} minutos` : (min < 24 * 60 ? `en ${Math.floor(min / 60)} h ${min % 60 ? (min % 60) + ' min' : ''}`.trim() : diaTxt(x.inicio));
    return `Tu próxima reunión es ${nombreEv(x)}, a las ${hhmm(x.inicio)}, ${en}.`;
  }

  async function libre(dia) {
    const evs = (await eventosDe(dia)).filter((x) => !x.todoElDia);
    const ini0 = dia.getTime() + 8 * 3600000, fin0 = dia.getTime() + 20 * 3600000;
    let desde = Math.max(ini0, Math.ceil(Date.now() / 900000) * 900000);
    if (desde >= fin0) return `${mayus(diaTxt(dia.getTime()))} ya no quedan horas libres entre las 8 y las 20.`;
    const huecos = [];
    evs.forEach((x) => {
      if (x.inicio - desde >= 30 * 60000 && x.inicio <= fin0) huecos.push([desde, Math.min(x.inicio, fin0)]);
      desde = Math.max(desde, x.fin);
    });
    if (fin0 - desde >= 30 * 60000) huecos.push([desde, fin0]);
    if (!huecos.length) return `${mayus(diaTxt(dia.getTime()))} no tienes huecos de 30 minutos o más entre las 8 y las 20.`;
    return `${mayus(diaTxt(dia.getTime()))} estás libre ` + huecos.map((h) => `de ${hhmm(h[0])} a ${hhmm(h[1])}`).join(', ') + '.';
  }

  async function pasos() {
    if (J.actividad && J.actividad.nativo) await J.actividad.sincronizar(true);
    const r = await J.api('actividad.semana');
    const hoy = r.dias[r.dias.length - 1] || {};
    const local = J.LS.get('act_local', null);
    let p = hoy.pasos;
    if (local && local.hoy != null && J.fechaISO(local.ts) === hoy.fecha) p = Math.max(local.hoy, p || 0);
    if (p == null) return J.esNativo ? 'Todavía no tengo tus pasos de hoy. Activa el conteo en Actividad.' : 'Todavía no tengo pasos de hoy del celular.';
    const falta = Math.max(0, r.meta - p);
    const kcal = hoy.kcal != null && hoy.pasos === p ? hoy.kcal : (r.peso ? Math.round(0.5 * r.peso * p * (r.zancada || 70) / 100000) : null);
    return `Llevas ${miles(p)} pasos${falta ? `, te faltan ${miles(falta)} para tu meta de ${miles(r.meta)}` : ' y ya cumpliste tu meta'}.` +
      (kcal != null ? ` Unas ${kcal} kilocalorías estimadas.` : '');
  }

  async function nota(texto) {
    const cuerpo = mayus(texto.trim());
    if (!cuerpo) return '¿Qué anoto?';
    await J.api('notas.guardar', { cuerpo: cuerpo, origen: 'voz' });
    return { texto: `Anotado: ${cuerpo}`, ir: null };
  }

  async function leerNotas() {
    const r = await J.api('notas.listar', { limite: 3 });
    if (!r.notas.length) return 'No tienes notas todavía.';
    return 'Tus últimas notas: ' + r.notas.slice(0, 3).map((n, i) => `${i + 1}, ${n.titulo}`).join('. ') + '.';
  }

  async function programarAviso(id, titulo, cuerpo, at, ruta) {
    if (!Notif) return false;
    let p = await Notif.checkPermissions();
    if (p.display !== 'granted') p = await Notif.requestPermissions();
    if (p.display !== 'granted') return false;
    try { await Notif.createChannel({ id: 'reuniones', name: 'Reuniones', importance: 5, vibration: true }); } catch (x) { /* ya existe */ }
    await Notif.schedule({ notifications: [{ id: id, title: titulo, body: cuerpo, channelId: 'reuniones', extra: { ruta: ruta || '#voz' }, schedule: { at: new Date(at), allowWhileIdle: true } }] });
    return true;
  }

  async function recordatorio(resto, original) {
    const c = cuando(resto);
    if (!c.at) return 'Dime cuándo: por ejemplo, "recuérdame llamar a Ana a las 6" o "en 20 minutos".';
    if (c.at <= Date.now()) return 'Esa hora ya pasó. Dime otra.';
    const texto = mayus(conAcentos(limpiarTitulo(quitarFrases(resto, c.quitar)), original));
    if (!texto) return '¿Qué te recuerdo?';
    if (!Notif) return 'Los recordatorios suenan en el celular: díselo a Jarvis desde la app.';
    const id = 'rec_' + Date.now().toString(36);
    const ok = await programarAviso(9800000 + Math.floor(Math.random() * 99999), 'Jarvis · recordatorio', texto, c.at, '#voz');
    if (!ok) return 'Necesito permiso de notificaciones para recordártelo.';
    J.api('recordatorios.crear', { id: id, texto: texto, cuando: c.at, origen: 'voz' }).catch(() => {});
    return `Listo, te recuerdo "${texto}" ${diaTxt(c.at)} a las ${hhmm(c.at)}.`;
  }

  async function enfoque(min) {
    const n = Math.max(5, Math.min(180, min || 25));
    const hasta = Date.now() + n * 60000;
    J.LS.set('enfoque_hasta', hasta);
    if (Notif) { try { await Notif.cancel({ notifications: [{ id: 9890001 }] }); } catch (x) { /* nada */ } await programarAviso(9890001, 'Jarvis · fin del enfoque', `Terminaron tus ${n} minutos de enfoque. Toma una pausa.`, hasta, '#voz'); }
    return `Modo enfoque de ${n} minutos. Te aviso a las ${hhmm(hasta)}.`;
  }

  async function resumen() {
    const [agenda, apr] = await Promise.all([agendaDia(J.inicioDia(new Date(), 0)), J.api('aprender.resumen').catch(() => null)]);
    let r = agenda;
    try { r += ' ' + await pasos(); } catch (x) { /* sin pasos */ }
    if (apr) r += apr.pendientes ? ` Tienes ${apr.pendientes} ${apr.pendientes === 1 ? 'tarjeta' : 'tarjetas'} por repasar.` : ' Tu repaso está al día.';
    return r;
  }

  async function crearEventoConfirmado(d) {
    await J.api('agenda.crear', d);
    if (J.avisos) J.avisos.sincronizar(true);
    if (J.agendaInvalidar) J.agendaInvalidar();
    return { texto: `Creado: ${d.titulo}, ${diaTxt(new Date(d.fecha + 'T12:00:00-05:00').getTime())} a las ${d.horaInicio}.`, ir: null };
  }

  function prepararEvento(resto, original) {
    const dur = /\b(?:por|de|durante) (\d+) (minutos?|horas?)\b/.exec(resto);
    let t = resto;
    let minutos = 60;
    if (dur) { minutos = Number(dur[1]) * (/^hora/.test(dur[2]) ? 60 : 1); t = quitarFrases(t, [dur[0]]); }
    const c = cuando(t);
    if (c.h == null) return { texto: 'Dime la hora. Por ejemplo: "agenda dentista mañana a las 4".' };
    const titulo = mayus(conAcentos(limpiarTitulo(quitarFrases(t, c.quitar)), original));
    if (!titulo) return { texto: '¿Qué título le pongo?' };
    const ini = new Date(c.at), fin = new Date(c.at + Math.min(minutos, 12 * 60) * 60000);
    const dos = (n) => String(n).padStart(2, '0');
    const datos = { titulo: titulo, fecha: J.fechaISO(ini.getTime()), horaInicio: dos(ini.getHours()) + ':' + dos(ini.getMinutes()), horaFin: dos(fin.getHours()) + ':' + dos(fin.getMinutes()) };
    return { texto: `¿Creo "${titulo}" ${diaTxt(c.at)} de ${datos.horaInicio} a ${datos.horaFin}, en tu calendario personal?`, confirmar: { tipo: 'evento', datos: datos } };
  }

  const AYUDA = ['¿Qué tengo hoy?', '¿Cuál es mi próxima reunión?', '¿Cuándo estoy libre mañana?', 'Agenda dentista el lunes a las 4',
    '¿Cuántos pasos llevo?', 'Anota comprar pan', 'Lee mis últimas notas', 'Recuérdame llamar a Ana en 20 minutos',
    'Repasar tarjetas', 'Modo enfoque 25 minutos', 'Resumen del día', 'Inicia una caminata', 'Empieza la rutina', 'Pausa activa',
    'Activa la protección', 'Emergencia'];

  /** Interpreta un texto y devuelve {texto, ir?, confirmar?}. Sin IA: reglas fijas, en orden. */
  async function interpretar(original) {
    const t = digitos(norm(original));
    if (!t) return { texto: 'No te escuché. Intenta de nuevo.' };
    let m;

    if (estado.pendiente) {
      if (/^(si|claro|dale|ok|okay|hazlo|confirmo|confirma|correcto|de acuerdo)\b/.test(t)) return confirmar(true);
      if (/^(no|cancela|cancelar|mejor no|olvidalo)\b/.test(t)) return confirmar(false);
    }
    if (/^(ayuda|que puedes hacer|que sabes hacer|comandos|que te puedo decir)\b/.test(t)) {
      return { texto: 'Puedo ayudarte con tu agenda, pasos, notas, recordatorios, repaso, enfoque, entrenamiento, protección y emergencias. Toca una sugerencia para probar.', ayuda: true };
    }
    if (/\b(emergencia|sos|auxilio|necesito ayuda)\b/.test(t)) return { texto: 'Abro la emergencia. Tienes 5 segundos para cancelar.', ir: '#sos?auto=1' };
    if ((m = /\b(activa|prende|enciende|desactiva|apaga)( la)? proteccion\b/.test(t))) {
      const on = /\b(activa|prende|enciende)\b/.test(t) && !/\bdesactiva\b/.test(t);
      if (!J.seguridad || !J.seguridad.nativo) return 'La protección se prende desde la app del celular.';
      if (on && !J.LS.get('prot_aceptada', false) && !J.LS.get('prot_on', false)) return { texto: 'Primero revisa qué se guarda. Te abro la protección.', ir: '#proteccion' };
      await J.seguridad.proteccion(on);
      return on ? 'Protección activada. Guardo tu ubicación mientras te mueves.' : 'Protección apagada.';
    }
    if (/\bque hora es\b/.test(t)) return `Son las ${hhmm(Date.now())}.`;
    if ((m = /^(?:agenda(?:me)?|agendar|crea(?:r)? (?:un )?evento|programa(?:r)?|pon (?:una )?reunion|crea (?:una )?reunion)\s+(.+)$/.exec(t))) return prepararEvento(m[1], original);
    if ((m = /^(?:recuerdame|recordarme|recuerda(?:me)?|ponme un recordatorio(?: de| para)?)\s+(.+)$/.exec(t))) return recordatorio(m[1], original);
    if ((m = /^(?:anota|apunta|toma nota(?: de)?|crea una nota|nueva nota|guarda una nota)(?: que)?[:\s]+(.+)$/.exec(t))) return nota(original.replace(/^\s*(oye |hola )?jarvis[,\s]*/i, '').replace(/^\s*(anota|apunta|toma nota( de)?|crea una nota|nueva nota|guarda una nota)( que)?[:,\s]*/i, ''));
    if (/\b(lee|leeme|cuales son|dime)\b.*\bnotas\b/.test(t)) return leerNotas();
    if (/\bproxima reunion\b|\bsiguiente reunion\b|\bmi proxima\b/.test(t)) return proxima();
    if (/\b(libre|huecos?|disponible)\b/.test(t)) { const c = cuando(t); return libre(c.dia || J.inicioDia(new Date(), 0)); }
    if (/\b(que tengo|mi agenda|mis reuniones|reuniones|eventos|agenda de)\b/.test(t)) { const c = cuando(t); return agendaDia(c.dia || J.inicioDia(new Date(), 0)); }
    if (/\b(pasos|calorias|kilocalorias|kcal)\b/.test(t)) return pasos();
    if (/\bresumen\b/.test(t)) return resumen();
    if (/\b(repasar|repaso|tarjetas)\b/.test(t)) return { texto: 'Vamos a repasar.', ir: '#repaso' };
    if ((m = /\b(?:modo )?enfoque(?: (?:de |por |durante )?(\d+))?/.exec(t))) return enfoque(Number(m[1]) || 25);
    if (/\b(inicia|empieza|comienza|arranca)\b.*\bcaminata\b/.test(t)) {
      if (!J.esNativo) return 'La caminata se registra desde el celular.';
      return { texto: 'Iniciando caminata. Puedes bloquear la pantalla.', ir: '#caminata?auto=1' };
    }
    if (/\b(termina|detente|para|finaliza)\b.*\bcaminata\b/.test(t)) return { texto: 'Te abro la caminata: toca "Terminar y guardar".', ir: '#caminata' };
    if (/\bpausa activa\b/.test(t)) return { texto: 'Pausa activa de 3 minutos. ¡Arriba!', ir: '#rutina?r=pausa' };
    if (/\b(movilidad|estiramientos?)\b/.test(t)) return { texto: 'Rutina de movilidad.', ir: '#rutina?r=movilidad' };
    if (/\b(rutina|entrenamiento|entrenar|ejercicios?)\b/.test(t)) return { texto: 'Vamos con la rutina de fuerza.', ir: '#rutina?r=fuerza' };
    return { texto: 'No te entendí. Di "ayuda" para ver lo que puedo hacer.', noEntendido: true };
  }

  async function confirmar(si) {
    const p = estado.pendiente;
    estado.pendiente = null;
    if (!p) return { texto: 'No había nada por confirmar.' };
    if (!si) return { texto: 'Cancelado.' };
    if (p.tipo === 'evento') return crearEventoConfirmado(p.datos);
    return { texto: 'Hecho.' };
  }

  // ==================================================================
  // Vista Jarvis
  // ==================================================================
  const estado = { log: J.LS.get('jarvis_log', []), pendiente: null, ocupado: false };

  function agregar(quien, texto) {
    estado.log.push({ q: quien, t: texto, ts: Date.now() });
    estado.log = estado.log.slice(-30);
    J.LS.set('jarvis_log', estado.log);
  }

  async function procesar(texto, ctx) {
    if (!texto || estado.ocupado) return;
    estado.ocupado = true;
    agregar('yo', texto);
    ctx.repintar();
    let r;
    try {
      r = await interpretar(texto);
      if (typeof r === 'string') r = { texto: r };
    } catch (err) { r = { texto: 'No pude hacerlo: ' + err.message }; }
    if (r.confirmar) estado.pendiente = r.confirmar;
    agregar('jarvis', r.texto);
    estado.ocupado = false;
    ctx.repintar();
    bajar();
    await decir(r.texto);
    if (r.ir) location.hash = r.ir;
  }

  function bajar() { const c = document.getElementById('j-chat'); if (c) c.scrollTop = c.scrollHeight; }

  const ORB = `<svg id="j-orb" class="j-orb" viewBox="0 0 200 200" aria-hidden="true">
    <circle cx="100" cy="100" r="94" fill="none" stroke="#4cc2ff" stroke-opacity=".35" stroke-width="2"></circle>
    <g class="giro"><circle cx="100" cy="100" r="80" fill="none" stroke="#4cc2ff" stroke-width="6" stroke-dasharray="60 18 24 18 90 30" opacity=".7"></circle></g>
    <g class="giro2"><circle cx="100" cy="100" r="64" fill="none" stroke="#9fe6ff" stroke-width="2" stroke-dasharray="4 8"></circle></g>
    <circle class="nucleo" cx="100" cy="100" r="40" fill="#0b2a40" stroke="#4cc2ff" stroke-width="3"></circle>
    <circle class="pulso" cx="100" cy="100" r="18" fill="#4cc2ff"></circle></svg>`;

  function htmlVoz() {
    const enf = J.LS.get('enfoque_hasta', 0);
    const chat = estado.log.length ? estado.log.map((x) => `<p class="burbuja ${x.q === 'yo' ? 'yo' : 'jv'}">${e(x.t)}</p>`).join('')
      : '<p class="vacio" style="text-align:center">Pregúntame por tu agenda, tus pasos o tus notas.</p>';
    const ultimo = estado.log[estado.log.length - 1];
    const ayuda = ultimo && ultimo.q === 'jarvis' && /Toca una sugerencia|Di "ayuda"/.test(ultimo.t);
    const sugerencias = (ayuda ? AYUDA : ['¿Qué tengo hoy?', '¿Cuántos pasos llevo?', 'Resumen del día', 'Ayuda'])
      .map((s) => `<button type="button" class="chip" data-act="sugerencia" data-t="${e(s)}">${e(s)}</button>`).join('');
    return `<header class="cab"><h1 style="flex:1">Jarvis</h1>
        <button type="button" class="pill gris" data-act="silencio" style="border:0;padding:6px 12px;min-height:36px" aria-pressed="${!cfg().hablar}">${cfg().hablar ? 'Voz: sí' : 'Voz: no'}</button>
        <a href="#vozcfg" class="icono-btn" aria-label="Elegir la voz de Jarvis"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"></path></svg></a></header>
      <div class="j-centro">${ORB}<p id="j-estado" class="sub" style="margin:0">${escuchando ? 'Te escucho…' : 'Toca el micrófono o escribe'}</p></div>
      ${enf > Date.now() ? `<p class="pill" style="align-self:center">Modo enfoque hasta las ${hhmm(enf)}</p>` : ''}
      <div id="j-chat" class="j-chat" aria-live="polite">${chat}${estado.ocupado ? '<p class="burbuja jv">…</p>' : ''}</div>
      ${estado.pendiente ? '<div class="fila" style="gap:8px"><button type="button" class="btn" style="flex:1" data-act="si">Sí, hazlo</button><button type="button" class="btn sec" style="flex:1" data-act="no">No</button></div>' : ''}
      <div class="chips j-sug">${sugerencias}</div>
      <form data-form="comando" class="form-fila">
        <label class="sr" for="j-texto">Escribe un comando</label><input class="inp" id="j-texto" placeholder="Escribe o toca el micrófono" autocomplete="off" style="flex:1">
        <button type="button" class="j-mic" data-act="mic" aria-label="Hablar con Jarvis"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3"></path></svg></button>
      </form>`;
  }

  J.vistas.voz = {
    tabs: true,
    html() { return htmlVoz(); },
    cargar(pintar) { pintar(htmlVoz()); setTimeout(bajar, 0); return Promise.resolve(); },
    acciones: {
      async mic(el, ev, ctx) {
        try {
          const t = await escuchar();
          if (!t) { J.toast('No te escuché.'); return; }
          await procesar(t, ctx);
        } catch (err) { J.toast(err.message, true); }
      },
      sugerencia(el, ev, ctx) { procesar(el.dataset.t, ctx); },
      si(el, ev, ctx) { procesar('sí', ctx); },
      no(el, ev, ctx) { procesar('no', ctx); },
      silencio(el, ev, ctx) { guardarCfg({ hablar: !cfg().hablar }); if (TTS) TTS.stop().catch(() => {}); else if (window.speechSynthesis) window.speechSynthesis.cancel(); ctx.repintar(); }
    },
    forms: {
      comando(f, ev, ctx) {
        const i = J.$('#j-texto');
        const t = i.value.trim();
        i.value = '';
        procesar(t, ctx);
      }
    }
  };

  // ==================================================================
  // Elegir la voz
  // ==================================================================
  const vc = { lista: null };
  function htmlVozCfg() {
    const c = cfg();
    const lista = vc.lista == null ? '<p class="cargando">Buscando voces…</p>'
      : (vc.lista.length ? `<div class="lista">${vc.lista.map((v) => `<div class="item">
          <label class="grow" style="flex-direction:row;align-items:center;gap:10px;cursor:pointer"><input type="radio" name="voz" value="${e(v.id)}" data-input="voz"${String(c.voz) === v.id ? ' checked' : ''} style="width:20px;height:20px;accent-color:#4cc2ff">
          <span style="display:flex;flex-direction:column"><span>${e(etiqueta(v))}</span><small>${e(v.lang)}${v.local ? '' : ' · necesita internet'}</small></span></label>
          <button type="button" class="btn sec" style="min-height:36px" data-act="probar" data-id="${e(v.id)}">Probar</button></div>`).join('')}</div>`
        : '<p class="vacio">No encontré voces en español en este dispositivo.</p>');
    return `${U.cabSimple('Voz de Jarvis', '#voz')}
      <section class="card"><p class="sub" style="margin:0">Elige la voz que más te suene a Jarvis. ${J.esNativo
        ? 'Si no ves voces masculinas: Ajustes del celular › Sistema › Idioma › <b>Salida de texto a voz</b> › motor de Google › ⚙ › Instalar datos de voz › Español, y descarga las voces; luego vuelve aquí.'
        : 'En la laptop, Edge suele traer más voces (por ejemplo "Microsoft … Online").'}</p></section>
      <section class="card"><label class="lbl" for="vz-tono">Tono: <b id="vz-tono-v">${c.tono.toFixed(2)}</b> (más bajo = más grave)</label>
        <input id="vz-tono" type="range" min="0.5" max="1.5" step="0.05" value="${c.tono}" data-input="tono" style="width:100%;accent-color:#4cc2ff;height:32px">
        <label class="lbl" for="vz-vel">Velocidad: <b id="vz-vel-v">${c.velocidad.toFixed(2)}</b></label>
        <input id="vz-vel" type="range" min="0.6" max="1.5" step="0.05" value="${c.velocidad}" data-input="velocidad" style="width:100%;accent-color:#4cc2ff;height:32px">
        <button type="button" class="btn" data-act="probar">Probar con estos ajustes</button></section>
      <button type="button" class="btn sec" data-act="porDefecto">Usar la voz del sistema</button>
      ${lista}`;
  }

  J.vistas.vozcfg = {
    tabs: false,
    html() { return htmlVozCfg(); },
    async cargar(pintar) { vc.lista = await voces(); pintar(htmlVozCfg()); },
    acciones: {
      async probar(el) {
        const prev = cfg().voz;
        if (el.dataset.id != null) guardarCfg({ voz: el.dataset.id });
        await decir('Hola, Jean Paul. Soy Jarvis. Todos los sistemas en línea.', true);
        if (el.dataset.id != null) guardarCfg({ voz: prev });
      },
      porDefecto(el, ev, ctx) { guardarCfg({ voz: null }); J.toast('Usaré la voz del sistema'); ctx.repintar(); }
    },
    entradas: {
      voz(el) { guardarCfg({ voz: el.value }); J.toast('Voz guardada en este dispositivo'); },
      tono(el) { guardarCfg({ tono: Number(el.value) }); J.$('#vz-tono-v').textContent = Number(el.value).toFixed(2); },
      velocidad(el) { guardarCfg({ velocidad: Number(el.value) }); J.$('#vz-vel-v').textContent = Number(el.value).toFixed(2); }
    }
  };

  J.voz = { decir: decir, escuchar: escuchar, interpretar: interpretar, cuando: cuando, norm: norm, digitos: digitos, voces: voces, cfg: cfg,
    _reset() { estado.pendiente = null; }, conAcentos: conAcentos };
})();
