/* Pantallas de Jarvis. Cada vista devuelve HTML (todo dato pasa por J.esc)
   y declara sus acciones; main.js las conecta por delegación (data-act). */
(function () {
  'use strict';
  const J = window.J;
  const CFG = window.JARVIS_CONFIG;
  const e = J.esc;

  const ORB = '<svg width="60" height="60" viewBox="0 0 64 64" aria-hidden="true" style="flex:0 0 auto"><circle cx="32" cy="32" r="30" fill="none" stroke="#4cc2ff" stroke-opacity=".3"/><circle cx="32" cy="32" r="22" fill="none" stroke="#4cc2ff" stroke-width="1.5" stroke-dasharray="40 12 20 12"/><circle cx="32" cy="32" r="11" fill="#4cc2ff"/></svg>';
  const MAS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ATRAS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const etiquetaFuente = (f) => (f === 'trabajo' ? 'Trabajo' : 'Personal');

  function pronto(fase, titulo, texto) {
    return `<section class="card pronto"><h2>${e(titulo)} · llega en la Fase ${fase}</h2><p>${e(texto)}</p></section>`;
  }

  function cabSimple(titulo, volver) {
    return `<header class="cab">${volver ? `<a href="${volver}" class="volver" aria-label="Volver">${ATRAS}</a>` : ''}<h1 style="flex:1">${e(titulo)}</h1></header>`;
  }

  J.vistas = {};
  J.ui = { pronto: pronto, cabSimple: cabSimple, ORB: ORB, MAS: MAS, ATRAS: ATRAS, plural: plural };

  // ------------------------------------------------------------------
  // Vincular
  // ------------------------------------------------------------------
  J.vistas.vincular = {
    tabs: false,
    html() {
      return `
        <header class="cab"><div><p class="fecha">JARVIS · ${e(CFG.version)}</p><h1>Vincular este dispositivo</h1></div></header>
        <section class="card">
          <p class="sub" style="margin:0">Pega el token que te llegó a tu Gmail al ejecutar <b>crearDispositivo()</b> en Apps Script. Se guarda solo en este dispositivo.</p>
          <form data-form="vincular">
            <label class="lbl" for="v-token">Token</label>
            <input class="inp" id="v-token" autocomplete="off" autocapitalize="off" spellcheck="false" required>
            <details style="margin-top:10px"><summary class="sub" style="cursor:pointer">URL del backend</summary>
              <label class="lbl" for="v-url">URL de Apps Script (/exec)</label>
              <input class="inp" id="v-url" type="url" value="${e(J.sesion.url())}">
            </details>
            <div style="margin-top:14px"><button class="btn" type="submit" style="width:100%">Vincular</button></div>
          </form>
          <p class="vacio" id="v-res"></p>
        </section>`;
    },
    forms: {
      async vincular(f) {
        const token = J.$('#v-token').value.trim();
        const url = J.$('#v-url').value.trim() || CFG.execUrl;
        const res = J.$('#v-res');
        res.textContent = 'Probando…';
        try {
          const d = await J.api('ping', {}, { url: url, token: token });
          J.sesion.guardar(url, token);
          J.toast('Vinculado como ' + d.dispositivo.nombre);
          if (J.avisos) J.avisos.sincronizar(true);
          location.hash = '#inicio';
        } catch (err) { res.textContent = err.message; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Inicio
  // ------------------------------------------------------------------
  function htmlInicio(r) {
    const ahora = new Date();
    const nombre = (r && r.nombre) || 'Jean Paul';
    let resumen = 'Cargando tu día…';
    let proxima = '<p class="vacio">Cargando…</p>';
    let hoy = '';

    if (r) {
      const p = r.proxima;
      const deHoy = p && J.claveDia(new Date(p.inicio)) === J.claveDia(ahora);
      resumen = r.hoy.total
        ? `Hoy tienes ${plural(r.hoy.total, 'reunión', 'reuniones')}${r.hoy.trabajo ? ` (${r.hoy.trabajo} de trabajo)` : ''}. ` +
          (deHoy ? `La próxima empieza ${J.enCuanto(p.inicio)}.` : 'Ya no te quedan más por hoy.')
        : 'Hoy no tienes reuniones en tu agenda.';

      proxima = p
        ? `<div class="fila"><span class="barra ${e(p.fuente)}"></span><div class="grow"><p class="titulo">${e(p.titulo)}</p>
             <p class="sub">${J.hora(p.inicio)}–${J.hora(p.fin)} · ${etiquetaFuente(p.fuente)}${deHoy ? '' : ' · ' + e(J.cabFecha(new Date(p.inicio)).toLowerCase())}</p></div>
             <span class="pill ${p.fuente === 'personal' ? 'personal' : ''}">${e(J.enCuanto(p.inicio))}</span></div>`
        : '<p class="vacio">No tienes reuniones en los próximos 7 días.</p>';
      if (!r.calTrabajoVisible) proxima += '<p class="vacio">No veo tu calendario del trabajo: revisa que esté compartido con tu Gmail.</p>';

      hoy = `<section class="card"><h2>Hoy</h2><div class="cifras">
          <div class="cifra"><b>${r.hoy.total}</b><span>reuniones</span></div>
          <div class="cifra"><b>${r.hoy.trabajo}</b><span>de trabajo</span></div>
          <div class="cifra"><b>${r.hoy.personal}</b><span>personales</span></div></div>
          ${r.hoy.todoElDia.length ? `<div>${r.hoy.todoElDia.map((t) => `<span class="pill gris">${e(t)}</span>`).join(' ')}</div>` : ''}
        </section>`;
    }

    const actualizado = J.LS.get('cache_resumen_ts', 0);
    return `
      <header class="cab">
        <div><p class="fecha">${e(J.cabFecha(ahora))} · ${J.hora(ahora.getTime())}</p><h1>${e(J.saludo(ahora))}, ${e(nombre.split(' ')[0])}</h1></div>
        <div class="cab-acc"><a href="#sos" class="sos" aria-label="Emergencia">SOS</a><a href="#ajustes" class="avatar" aria-label="Ajustes">${e(nombre.slice(0, 1).toUpperCase())}${e((nombre.split(' ')[1] || '').slice(0, 1).toUpperCase())}</a></div>
      </header>
      ${J.seguridad && J.seguridad.sosActivo() ? '<a href="#sos" class="card sos-on" style="text-decoration:none;color:#fff"><p class="kicker" style="color:#fff">● SOS ACTIVO</p><p class="sub" style="margin:0;color:#ffe3e3">Toca para ver el seguimiento o decir que estás bien.</p></a>' : ''}
      <a href="#voz" class="card jarvis">${ORB}<div><p class="kicker">JARVIS · RESUMEN</p><p>${e(resumen)}</p></div></a>
      <div class="grid2">
        <section class="card"><div class="fila"><h2 class="grow">Próxima reunión</h2><a href="#agenda" style="font-size:13px;text-decoration:none">Agenda</a></div>${proxima}</section>
        ${hoy}
      </div>
      <section class="card"><h2>Nota rápida</h2>
        <form data-form="nota" class="form-fila">
          <label for="nota-rapida" class="sr">Nota rápida</label>
          <input id="nota-rapida" class="inp" placeholder="Escribe y guarda…" autocomplete="off">
          <button class="icono-btn" type="submit" aria-label="Guardar nota">${MAS}</button>
        </form>
      </section>
      <div class="grid2">
        ${htmlActividadInicio(r && r.actividad)}
        ${htmlAprenderInicio(r && r.aprender)}
      </div>
      <p class="vacio" style="text-align:center">${actualizado ? 'Actualizado ' + J.hora(actualizado) + ' · ' : ''}<a href="#" data-act="refrescar">Actualizar</a></p>`;
  }

  function htmlActividadInicio(a) {
    if (!a) return '<section class="card"><h2>Actividad</h2><p class="vacio">Cargando…</p></section>';
    const hoy = a.hoy || {};
    const local = J.LS.get('act_local', null);
    let pasos = hoy.pasos;
    if (local && local.hoy != null && J.fechaISO(local.ts) === hoy.fecha) pasos = Math.max(local.hoy, pasos || 0);
    const sinDatos = pasos == null;
    let kcal = hoy.kcal, dist = hoy.distancia_m;
    if (!sinDatos && hoy.pasos > 0 && pasos > hoy.pasos && hoy.kcal_origen !== 'hc') { // conteo local más nuevo: se escala
      const f = pasos / hoy.pasos;
      dist = dist ? dist * f : dist;
      kcal = kcal != null ? Math.round(kcal * f) : kcal;
    }
    return `<a href="#actividad" class="card" style="text-decoration:none;color:inherit">
      <h2>Actividad de hoy</h2>
      <div class="fila">${J.actividad ? J.actividad.anillo(pasos, a.meta, 104) : ''}
        <div class="grow"><p class="sub" style="margin:0">${sinDatos ? (J.esNativo ? 'Activa el conteo de pasos.' : 'Sin datos del celular hoy.') : (kcal != null ? kcal + ' kcal ' + (hoy.kcal_origen === 'hc' ? 'activas' : 'estimadas') : 'Pon tu peso para estimar calorías')}</p>
        ${!sinDatos && dist ? `<p class="sub" style="margin:0">${(dist / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 })} km</p>` : ''}</div></div>
    </a>`;
  }

  function htmlAprenderInicio(ap) {
    if (!ap) return '<section class="card"><h2>Aprender</h2><p class="vacio">Cargando…</p></section>';
    const c = ap.cursoActivo;
    return `<a href="#aprender" class="card" style="text-decoration:none;color:inherit">
      <div class="fila"><h2 class="grow">Seguir aprendiendo</h2>${c ? `<span class="fecha" style="color:#4cc2ff">${c.progreso}%</span>` : ''}</div>
      ${c ? `<p class="titulo" style="font-size:15px">${e(c.nombre)}</p><div class="prog"><span style="width:${c.progreso}%"></span></div>` : '<p class="vacio">Agrega tu primer curso.</p>'}
      <p class="sub" style="margin:0">${ap.pendientes ? plural(ap.pendientes, 'tarjeta', 'tarjetas') + ' por repasar hoy' : (ap.totalTarjetas ? 'Repaso al día ✓' : 'Sin tarjetas de repaso todavía')}${ap.racha ? ' · racha de ' + plural(ap.racha, 'día', 'días') : ''}</p>
    </a>`;
  }

  J.vistas.inicio = {
    tabs: true,
    html() { return htmlInicio(J.LS.get('cache_resumen', null)); },
    async cargar(pintar) {
      const sync = J.actividad ? J.actividad.sincronizar(false) : null; // pasos del celular en paralelo
      const r = await J.api('inicio.resumen');
      J.LS.set('cache_resumen', r);
      J.LS.set('cache_resumen_ts', Date.now());
      pintar(htmlInicio(r));
      if (sync && await sync) pintar(htmlInicio(r)); // repinta con el conteo local recién calculado
    },
    acciones: {
      refrescar(el, ev, ctx) { ev.preventDefault(); ctx.recargar(); }
    },
    forms: {
      async nota() {
        const inp = J.$('#nota-rapida');
        const cuerpo = inp.value.trim();
        if (!cuerpo) return;
        inp.disabled = true;
        try {
          await J.api('notas.guardar', { cuerpo: cuerpo, origen: 'texto' });
          inp.value = '';
          J.toast('Nota guardada');
        } catch (err) { J.toast(err.message, true); }
        inp.disabled = false;
      }
    }
  };

  // ------------------------------------------------------------------
  // Agenda
  // ------------------------------------------------------------------
  const agendaEstado = { dia: 0, filtro: 'todas', cache: {} };

  function htmlAgenda(eventos) {
    const hoy = J.inicioDia(new Date());
    const dias = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(hoy.getTime() + i * 86400000);
      dias.push(`<button type="button" class="dia ${i === agendaEstado.dia ? 'on' : ''}" data-act="dia" data-i="${i}"><span>${e(J.diaCorto(d))}</span><b>${e(J.diaNum(d))}</b></button>`);
    }
    const filtros = ['todas', 'trabajo', 'personal'].map((f) =>
      `<button type="button" class="btn ${agendaEstado.filtro === f ? '' : 'sec'}" style="min-height:36px;padding:0 14px;border-radius:999px;font-size:13px" data-act="filtro" data-f="${f}">${f === 'todas' ? 'Todas' : etiquetaFuente(f)}</button>`).join('');

    let cuerpo = '<p class="cargando">Cargando…</p>';
    if (eventos) {
      const lista = eventos.filter((x) => agendaEstado.filtro === 'todas' || x.fuente === agendaEstado.filtro);
      const todoDia = lista.filter((x) => x.todoElDia);
      const conHora = lista.filter((x) => !x.todoElDia);
      const filas = [];
      conHora.forEach((x, i) => {
        if (i > 0) {
          const finPrev = Math.max.apply(null, conHora.slice(0, i).map((y) => y.fin));
          const hueco = x.inicio - finPrev;
          if (hueco >= 30 * 60000) {
            const h = Math.floor(hueco / 3600000), m = Math.round((hueco % 3600000) / 60000);
            filas.push(`<div class="libre"><span class="hora">${J.hora(finPrev)}</span>Libre · ${h ? h + ' h ' : ''}${m ? m + ' min' : ''}</div>`);
          }
        }
        const tocable = x.fuente === 'personal';
        filas.push(`<${tocable ? 'button type="button"' : 'div'} class="evento${tocable ? ' tocable' : ''}"${tocable ? ` data-act="editar" data-id="${e(x.id)}" data-ini="${x.inicio}"` : ''}><span class="hora">${J.hora(x.inicio)}<br>${J.hora(x.fin)}</span><span class="barra ${e(x.fuente)}"></span>
          <span class="grow" style="min-width:0;text-align:left"><span class="titulo" style="font-size:15px;display:block">${e(x.titulo || '(sin título)')}</span><span class="sub" style="display:block">${etiquetaFuente(x.fuente)}${x.lugar ? ' · ' + e(x.lugar) : ''}${x.recurrente ? ' · se repite' : ''}</span></span></${tocable ? 'button' : 'div'}>`);
      });
      cuerpo = (todoDia.length ? `<div>${todoDia.map((t) => t.fuente === 'personal'
        ? `<button type="button" class="pill gris" style="border:0;cursor:pointer" data-act="editar" data-id="${e(t.id)}" data-ini="${t.inicio}">${e(t.titulo)}</button>`
        : `<span class="pill gris">${e(t.titulo)}</span>`).join(' ')}</div>` : '') +
        (filas.length ? filas.join('') : '<p class="vacio">Sin reuniones este día.</p>');
    }

    return `<header class="cab"><h1 style="flex:1">Agenda</h1><a href="#evento" class="icono-btn" aria-label="Nuevo evento" data-act="nuevo">${MAS}</a></header>
      <div class="dias">${dias.join('')}</div>
      <div class="form-fila" style="gap:8px">${filtros}</div>
      <div style="display:flex;flex-direction:column;gap:8px">${cuerpo}</div>
      <p class="vacio">Las reuniones del trabajo se ven como "Ocupado" porque TiendaPago solo comparte libre/ocupado fuera de la empresa. Toca un evento personal para editarlo.</p>`;
  }

  J.vistas.agenda = {
    tabs: true,
    html() { return htmlAgenda(agendaEstado.cache[agendaEstado.dia] || null); },
    async cargar(pintar) {
      const i = agendaEstado.dia;
      const desde = J.inicioDia(new Date(), i);
      const r = await J.api('agenda.listar', { desde: desde.toISOString(), hasta: new Date(desde.getTime() + 86400000).toISOString() });
      agendaEstado.cache[i] = r.eventos;
      if (agendaEstado.dia === i) pintar(htmlAgenda(r.eventos));
    },
    acciones: {
      dia(el, ev, ctx) { agendaEstado.dia = Number(el.dataset.i); ctx.recargar(); },
      filtro(el, ev, ctx) { agendaEstado.filtro = el.dataset.f; ctx.repintar(); },
      nuevo(el, ev) { ev.preventDefault(); eventoEdicion = null; eventoDiaBase = agendaEstado.dia; location.hash = '#evento'; },
      editar(el) {
        const lista = agendaEstado.cache[agendaEstado.dia] || [];
        const x = lista.find((y) => String(y.id) === el.dataset.id && String(y.inicio) === el.dataset.ini);
        if (!x) return;
        if (!x.editable) { J.toast(x.recurrente ? 'Los eventos que se repiten se editan en Google Calendar.' : 'Este evento solo se puede editar en Google Calendar.'); return; }
        eventoEdicion = x;
        location.hash = '#evento';
      }
    }
  };

  /** Vacía la caché de la agenda (después de crear, editar o borrar). */
  J.agendaInvalidar = () => { agendaEstado.cache = {}; J.LS.del('cache_resumen'); };

  // ------------------------------------------------------------------
  // Evento: crear / editar / borrar (calendario personal)
  // ------------------------------------------------------------------
  let eventoEdicion = null;
  let eventoDiaBase = 0;

  function horaRedonda(ms) {
    const d = new Date(Math.ceil(ms / 3600000) * 3600000);
    return J.hora(d.getTime());
  }

  function htmlEvento() {
    const x = eventoEdicion;
    const base = J.inicioDia(new Date(), eventoDiaBase).getTime();
    const inicioDef = eventoDiaBase === 0 ? Date.now() : base + 9 * 3600000;
    const fecha = x ? J.fechaISO(x.inicio) : J.fechaISO(base);
    const hi = x && !x.todoElDia ? J.hora(x.inicio) : horaRedonda(inicioDef);
    const hf = x && !x.todoElDia ? J.hora(x.fin) : horaRedonda(inicioDef + 3600000);
    const todo = !!(x && x.todoElDia);
    return `${cabSimple(x ? 'Editar evento' : 'Nuevo evento', '#agenda')}
      <form data-form="evento" class="card" style="gap:4px">
        <label class="lbl" for="ev-titulo">Título</label>
        <input class="inp" id="ev-titulo" maxlength="200" required value="${e(x ? x.titulo : '')}" placeholder="Ej. Cena con Darlene">
        <label class="lbl" for="ev-fecha">Fecha</label>
        <input class="inp" id="ev-fecha" type="date" required value="${e(fecha)}">
        <label class="sub" style="display:flex;align-items:center;gap:10px;margin:10px 0 4px;min-height:32px"><input type="checkbox" id="ev-todo" data-act="todoDia" ${todo ? 'checked' : ''} style="width:20px;height:20px;accent-color:#4cc2ff"> Todo el día</label>
        <div id="ev-horas" class="form-fila" ${todo ? 'hidden' : ''}>
          <div style="flex:1"><label class="lbl" for="ev-ini">Inicio</label><input class="inp" id="ev-ini" type="time" value="${e(hi)}"></div>
          <div style="flex:1"><label class="lbl" for="ev-fin">Fin</label><input class="inp" id="ev-fin" type="time" value="${e(hf)}"></div>
        </div>
        <label class="lbl" for="ev-lugar">Lugar (opcional)</label>
        <input class="inp" id="ev-lugar" maxlength="200" value="${e(x ? x.lugar : '')}">
        <button class="btn" type="submit" style="margin-top:14px">${x ? 'Guardar cambios' : 'Crear evento'}</button>
      </form>
      ${x ? '<button type="button" class="btn peligro" data-act="borrarEvento">Borrar evento</button>' : ''}
      <p class="vacio">Se guarda en tu Google Calendar personal. ${J.avisos && J.avisos.nativo ? 'Los avisos se actualizan solos.' : 'Los avisos suenan en el celular.'}</p>`;
  }

  async function trasCambio(msg) {
    J.agendaInvalidar();
    J.toast(msg);
    eventoEdicion = null;
    location.hash = '#agenda';
    if (J.avisos) J.avisos.sincronizar(true);
  }

  J.vistas.evento = {
    tabs: false,
    html() { return htmlEvento(); },
    salir() { eventoEdicion = null; eventoDiaBase = 0; },
    acciones: {
      todoDia(el) { J.$('#ev-horas').hidden = el.checked; },
      async borrarEvento(el) {
        if (!eventoEdicion || !window.confirm('¿Borrar "' + eventoEdicion.titulo + '"?')) return;
        el.disabled = true;
        try { await J.api('agenda.borrar', { id: eventoEdicion.id }); await trasCambio('Evento borrado'); }
        catch (err) { J.toast(err.message, true); el.disabled = false; }
      }
    },
    forms: {
      async evento(f) {
        const btn = f.querySelector('button[type=submit]');
        const datos = {
          titulo: J.$('#ev-titulo').value, fecha: J.$('#ev-fecha').value, todoElDia: J.$('#ev-todo').checked,
          horaInicio: J.$('#ev-ini').value, horaFin: J.$('#ev-fin').value, lugar: J.$('#ev-lugar').value
        };
        btn.disabled = true;
        try {
          if (eventoEdicion) { datos.id = eventoEdicion.id; await J.api('agenda.editar', datos); await trasCambio('Evento actualizado'); }
          else { await J.api('agenda.crear', datos); await trasCambio('Evento creado'); }
        } catch (err) { J.toast(err.message, true); btn.disabled = false; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Pantallas de fases siguientes
  // ------------------------------------------------------------------
  J.vistas.voz = {
    tabs: true,
    html() {
      return `${cabSimple('Jarvis')}
        <section class="card" style="align-items:center;text-align:center;padding:28px 16px">${ORB.replace('width="60" height="60"', 'width="140" height="140"')}
          <p class="kicker">VOZ</p><p class="sub">La conversación por voz y los comandos llegan en la Fase 6. La prueba de voz de la Fase 0 sigue en Ajustes › Diagnóstico.</p></section>`;
    }
  };
  // Actividad, Conectar salud y Caminata viven en actividad.js (Fase 4).
  // ------------------------------------------------------------------
  // SOS provisional (el automático llega en la Fase 5)
  // ------------------------------------------------------------------
  // SOS, Protección y Mapa del día viven en seguridad.js (Fase 5).

  // ------------------------------------------------------------------
  // Ajustes
  // ------------------------------------------------------------------
  let borradorContactos = null;
  let borradorPerfil = null;

  function leerPerfilDOM() {
    const v = (id) => { const n = J.$(id); return n ? n.value : ''; };
    return {
      nombre: v('#a-nombre'), peso_kg: v('#a-peso'), zancada_cm: v('#a-zancada'), meta_pasos: v('#a-meta'),
      aviso_min: v('#a-aviso'), resumen_hora: J.$('#a-resumen-on') && !J.$('#a-resumen-on').checked ? '' : v('#a-resumen'),
      repaso_hora: J.$('#a-repaso-on') && !J.$('#a-repaso-on').checked ? '' : v('#a-repaso')
    };
  }

  function htmlContacto(c, i) {
    return `<div class="contacto" data-contacto="${i}">
      <div class="form-fila"><label class="sr" for="c-nom-${i}">Nombre</label><input class="inp" id="c-nom-${i}" data-c="nombre" placeholder="Nombre" value="${e(c.nombre)}">
        <button type="button" class="icono-btn" data-act="quitarContacto" data-i="${i}" aria-label="Quitar contacto" style="color:#ffb3b3;border-color:#5a2a2a">✕</button></div>
      <label class="sr" for="c-cor-${i}">Correo</label><input class="inp" id="c-cor-${i}" data-c="correo" type="email" placeholder="correo@ejemplo.com" value="${e(c.correo)}">
      <label class="sr" for="c-cel-${i}">Celular</label><input class="inp" id="c-cel-${i}" data-c="celular" inputmode="tel" placeholder="Celular (51XXXXXXXXX)" value="${e(c.celular)}">
      <label class="sub" style="display:flex;align-items:center;gap:8px;margin:2px 0 0"><input type="radio" name="principal" data-c="principal" ${c.principal ? 'checked' : ''} style="width:20px;height:20px;accent-color:#d93a3a"> Contacto principal</label>
    </div>`;
  }

  function htmlAjustes(a) {
    if (!a) return `${cabSimple('Ajustes', '#inicio')}<p class="cargando">Cargando…</p>`;
    const c = Object.assign({ aviso_min: '10', resumen_hora: '07:30', repaso_hora: '20:00' }, a.config, borradorPerfil || {});
    if (!borradorContactos) borradorContactos = a.contactos.map((x) => Object.assign({}, x));
    const campo = (id, etiqueta, valor, modo, ph) =>
      `<label class="item" for="${id}"><span class="grow">${e(etiqueta)}</span><input class="campo" id="${id}" inputmode="${modo}" value="${e(valor)}" placeholder="${e(ph || '')}"></label>`;
    const usoDisp = (d) => d.actual ? '<small style="color:#5fd39a">este dispositivo</small>'
      : `<small>${d.activo ? (d.ultimo_uso ? 'uso ' + e(J.cabFecha(new Date(d.ultimo_uso)).toLowerCase()) : 'sin uso') : 'revocado'}</small>`;

    return `${cabSimple('Ajustes', '#inicio')}
      <h2 class="seccion">PERFIL</h2>
      <div class="lista">
        ${campo('a-nombre', 'Nombre', c.nombre, 'text')}
        ${campo('a-peso', 'Peso (kg)', c.peso_kg, 'decimal', 'Ej. 72')}
        ${campo('a-zancada', 'Zancada (cm)', c.zancada_cm, 'numeric')}
        ${campo('a-meta', 'Meta de pasos', c.meta_pasos, 'numeric')}
      </div>

      <h2 class="seccion">CONTACTOS DE EMERGENCIA</h2>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${borradorContactos.length ? borradorContactos.map(htmlContacto).join('') : '<p class="vacio">Sin contactos. Agrega al menos uno para el SOS.</p>'}
        ${borradorContactos.length < 5 ? `<button type="button" class="btn sec" data-act="agregarContacto">+ Agregar contacto</button>` : ''}
      </div>
      <h2 class="seccion">AVISOS</h2>
      <div class="lista">
        <label class="item" for="a-aviso"><span class="grow">Avisar antes de cada reunión</span>
          <select id="a-aviso" class="campo" style="width:auto;background:#0a111b;border:1px solid #1e2b3c;border-radius:8px;padding:6px 8px;color:#cfe6f7">
            ${['0', '5', '10', '15', '30'].map((m) => `<option value="${m}" ${String(c.aviso_min) === m ? 'selected' : ''}>${m === '0' ? 'No avisar' : m + ' min antes'}</option>`).join('')}
          </select></label>
        <div class="item"><label for="a-resumen-on" style="display:flex;flex-direction:row;align-items:center;gap:10px;flex:1"><input type="checkbox" id="a-resumen-on" ${c.resumen_hora ? 'checked' : ''} style="width:20px;height:20px;accent-color:#4cc2ff"> Resumen del día a las</label>
          <label class="sr" for="a-resumen">Hora del resumen</label><input id="a-resumen" type="time" class="campo" style="width:auto;color-scheme:dark" value="${e(c.resumen_hora || '07:30')}"></div>
        <div class="item"><label for="a-repaso-on" style="display:flex;flex-direction:row;align-items:center;gap:10px;flex:1"><input type="checkbox" id="a-repaso-on" ${c.repaso_hora ? 'checked' : ''} style="width:20px;height:20px;accent-color:#4cc2ff"> Recordar repaso a las</label>
          <label class="sr" for="a-repaso">Hora del recordatorio de repaso</label><input id="a-repaso" type="time" class="campo" style="width:auto;color-scheme:dark" value="${e(c.repaso_hora || '20:00')}"></div>
        ${J.avisos && J.avisos.nativo
          ? `<div class="item"><span class="grow"><span>Estado</span><small>${e(J.LS.get('avisos_estado', 'sin programar'))}${J.LS.get('avisos_ts', 0) ? ' · ' + J.hora(J.LS.get('avisos_ts', 0)) : ''}</small></span><button type="button" class="btn sec" style="min-height:36px" data-act="probarAviso">Probar</button></div>`
          : '<div class="item"><small>Los avisos suenan en la app del celular.</small></div>'}
      </div>

      <button type="button" class="btn" data-act="guardarAjustes">Guardar cambios</button>

      <h2 class="seccion">AGENDA</h2>
      <div class="lista">
        <div class="item"><span class="grow"><span>Google · personal</span><small>${e(a.calendarios.personal.nombre)} · lectura y escritura</small></span><span class="punto" style="background:#f5b54a"></span></div>
        <div class="item"><span class="grow"><span>Trabajo · TiendaPago</span><small>${e(a.calendarios.trabajo.id)} · ${a.calendarios.trabajo.visible ? 'visible (solo libre/ocupado)' : 'no visible: compártelo con tu Gmail'}</small></span><span class="punto" style="background:${a.calendarios.trabajo.visible ? '#4cc2ff' : '#d93a3a'}"></span></div>
      </div>

      <h2 class="seccion">SEGURIDAD</h2>
      <div class="lista">
        <a class="item" href="#proteccion" style="color:inherit;text-decoration:none"><span class="grow"><span>Protección de ubicación</span><small>${J.esNativo ? (J.LS.get('prot_on', false) ? 'Activa en este celular' : 'Apagada') : (c.proteccion_activa === 'SI' ? 'Activa en el celular' : 'Apagada en el celular')}</small></span><span style="color:#4cc2ff">Abrir</span></a>
        <a class="item" href="#mapa" style="color:inherit;text-decoration:none"><span class="grow"><span>Mapa del día</span><small>Por dónde te moviste (protección, caminatas y SOS)</small></span><span style="color:#4cc2ff">Ver</span></a>
        <a class="item" href="diag.html" style="color:inherit;text-decoration:none"><span class="grow"><span>Diagnóstico (Fase 0)</span><small>Apaga la protección antes de usar la prueba T4</small></span><span style="color:#4cc2ff">Abrir</span></a>
      </div>

      <h2 class="seccion">DISPOSITIVOS VINCULADOS</h2>
      <div class="lista">${a.dispositivos.map((d) => `<div class="item"><span class="grow"><span>${e(d.nombre)}</span></span>${usoDisp(d)}</div>`).join('')}</div>

      <button type="button" class="btn peligro" data-act="desvincular">Desvincular este dispositivo</button>
      <p class="vacio" style="text-align:center">Jarvis ${e(CFG.version)} · datos en tu Google Sheet personal</p>`;
  }

  function leerContactosDOM() {
    return Array.from(document.querySelectorAll('[data-contacto]')).map((n) => ({
      nombre: n.querySelector('[data-c="nombre"]').value.trim(),
      correo: n.querySelector('[data-c="correo"]').value.trim(),
      celular: n.querySelector('[data-c="celular"]').value.trim(),
      principal: n.querySelector('[data-c="principal"]').checked,
      activo: true
    }));
  }

  J.vistas.ajustes = {
    tabs: false,
    html() { return htmlAjustes(J.LS.get('cache_ajustes', null)); },
    async cargar(pintar) {
      const a = await J.api('ajustes.leer');
      J.LS.set('cache_ajustes', a);
      borradorContactos = null;
      borradorPerfil = null;
      pintar(htmlAjustes(a));
    },
    salir() { borradorContactos = null; borradorPerfil = null; },
    acciones: {
      agregarContacto(el, ev, ctx) {
        borradorPerfil = leerPerfilDOM();
        borradorContactos = leerContactosDOM();
        borradorContactos.push({ nombre: '', correo: '', celular: '', principal: borradorContactos.length === 0, activo: true });
        ctx.repintar();
      },
      quitarContacto(el, ev, ctx) {
        borradorPerfil = leerPerfilDOM();
        borradorContactos = leerContactosDOM();
        borradorContactos.splice(Number(el.dataset.i), 1);
        ctx.repintar();
      },
      async guardarAjustes(el, ev, ctx) {
        const contactos = leerContactosDOM().filter((x) => x.nombre || x.correo || x.celular);
        const config = leerPerfilDOM();
        el.disabled = true;
        try {
          await J.api('ajustes.guardar', { config: config, contactos: contactos });
          J.LS.del('cache_resumen');
          J.toast('Ajustes guardados');
          if (J.avisos) await J.avisos.sincronizar(true);
          ctx.recargar();
        } catch (err) { J.toast(err.message, true); el.disabled = false; }
      },
      async probarAviso() {
        try { await J.avisos.probar(); J.toast('Aviso de prueba en 1 minuto: puedes cerrar la app'); }
        catch (err) { J.toast(err.message, true); }
      },
      desvincular() {
        if (!window.confirm('¿Desvincular este dispositivo? Tendrás que pegar el token otra vez.')) return;
        J.sesion.salir();
        location.hash = '#vincular';
      }
    }
  };
})();
