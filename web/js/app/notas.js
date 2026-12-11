/* Notas y Aprender (Fase 3): notas con etiquetas y dictado, cursos, tarjetas de repaso
   espaciado, sesión de repaso y registro de estudio. */
(function () {
  'use strict';
  const J = window.J;
  const e = J.esc;
  const U = J.ui;

  const MIC = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

  // ------------------------------------------------------------------
  // Dictado: plugin nativo en Android, Web Speech en Chrome de escritorio
  // ------------------------------------------------------------------
  const Speech = J.esNativo ? window.Capacitor.registerPlugin('SpeechRecognition') : null;

  J.dictar = async function () {
    if (Speech) {
      const av = await Speech.available();
      if (!av.available) throw new Error('El reconocimiento de voz no está disponible en este celular.');
      const p = await Speech.requestPermissions();
      if (p && p.speechRecognition && p.speechRecognition !== 'granted') throw new Error('Sin permiso de micrófono.');
      const r = await Speech.start({ language: 'es-PE', maxResults: 1, prompt: 'Dicta tu nota', partialResults: false, popup: true });
      return ((r && r.matches && r.matches[0]) || '').trim();
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) throw new Error('Este navegador no permite dictar. Usa Chrome.');
    return new Promise((resolve, reject) => {
      const rec = new SR();
      rec.lang = 'es-PE'; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (ev) => resolve(ev.results[0][0].transcript.trim());
      rec.onerror = (ev) => reject(new Error(ev.error === 'not-allowed' ? 'Sin permiso de micrófono.' : 'No se pudo dictar (' + ev.error + ').'));
      rec.onend = () => resolve('');
      rec.start();
      J.toast('Escuchando…');
    });
  };

  const segmento = (activo) => `<div class="segmento">
      <a href="#notas" class="${activo === 'notas' ? 'on' : ''}" ${activo === 'notas' ? 'aria-current="page"' : ''}>Notas</a>
      <a href="#aprender" class="${activo === 'aprender' ? 'on' : ''}" ${activo === 'aprender' ? 'aria-current="page"' : ''}>Aprender</a></div>`;

  // ------------------------------------------------------------------
  // Notas: lista
  // ------------------------------------------------------------------
  const notasEstado = { lista: null, q: '', etiqueta: '' };
  let notaEdicion = null;
  let notaDictada = '';

  function filtrarNotas() {
    const q = notasEstado.q.toLowerCase();
    return (notasEstado.lista || []).filter((n) =>
      (!notasEstado.etiqueta || (' ' + n.etiquetas + ' ').indexOf(' ' + notasEstado.etiqueta + ' ') >= 0) &&
      (!q || (n.titulo + ' ' + n.cuerpo + ' ' + n.etiquetas).toLowerCase().indexOf(q) >= 0));
  }

  function htmlListaNotas() {
    if (!notasEstado.lista) return '<p class="cargando">Cargando…</p>';
    const lista = filtrarNotas();
    if (!lista.length) return `<p class="vacio">${notasEstado.lista.length ? 'Ninguna nota coincide.' : 'Aún no tienes notas. Crea una con + o díctala con el micrófono.'}</p>`;
    return lista.map((n) => `<button type="button" class="card nota" data-act="abrir" data-id="${e(n.id)}">
        <span class="fila"><span class="titulo grow" style="font-size:15px">${e(n.titulo)}</span><span class="fecha">${e(J.cabFecha(new Date(n.editado)))}</span></span>
        <span class="sub recorte">${e(n.cuerpo)}</span>
        ${n.etiquetas || n.origen === 'voz' ? `<span class="sub" style="font-size:12px">${n.etiquetas ? `<span style="color:#7fd2ff">${e(n.etiquetas)}</span>` : ''}${n.origen === 'voz' ? ' · dictada' : ''}</span>` : ''}
      </button>`).join('');
  }

  function htmlNotas() {
    const etiquetas = {};
    (notasEstado.lista || []).forEach((n) => n.etiquetas.split(' ').filter(Boolean).forEach((t) => { etiquetas[t] = (etiquetas[t] || 0) + 1; }));
    const chips = Object.keys(etiquetas).sort((a, b) => etiquetas[b] - etiquetas[a]).slice(0, 12);
    return `<header class="cab"><h1 style="flex:1">Notas</h1></header>
      ${segmento('notas')}
      <label class="sr" for="n-buscar">Buscar notas</label>
      <input class="inp" id="n-buscar" type="search" placeholder="Buscar en tus notas…" value="${e(notasEstado.q)}" data-input="buscar" autocomplete="off">
      ${chips.length ? `<div class="chips"><button type="button" class="chip ${notasEstado.etiqueta ? '' : 'on'}" data-act="etiqueta" data-t="">Todas</button>${chips.map((t) => `<button type="button" class="chip ${notasEstado.etiqueta === t ? 'on' : ''}" data-act="etiqueta" data-t="${e(t)}">${e(t)}</button>`).join('')}</div>` : ''}
      <div id="n-lista" style="display:flex;flex-direction:column;gap:10px">${htmlListaNotas()}</div>
      <div class="fabs"><button type="button" class="fab sec" data-act="dictar" aria-label="Dictar una nota">${MIC}</button><a href="#nota" class="fab" data-act="nueva" aria-label="Nueva nota">${U.MAS.replace('width="18" height="18"', 'width="24" height="24"')}</a></div>`;
  }

  J.vistas.notas = {
    tabs: true,
    html() { return htmlNotas(); },
    async cargar(pintar) {
      const r = await J.api('notas.listar', {});
      notasEstado.lista = r.notas;
      pintar(htmlNotas());
    },
    entradas: {
      buscar(el) { notasEstado.q = el.value; J.$('#n-lista').innerHTML = htmlListaNotas(); }
    },
    acciones: {
      etiqueta(el, ev, ctx) { notasEstado.etiqueta = el.dataset.t; ctx.repintar(); },
      abrir(el) {
        notaEdicion = (notasEstado.lista || []).find((n) => n.id === el.dataset.id) || null;
        if (notaEdicion) location.hash = '#nota';
      },
      nueva(el, ev) { ev.preventDefault(); notaEdicion = null; notaDictada = ''; location.hash = '#nota'; },
      async dictar() {
        try {
          const texto = await J.dictar();
          if (!texto) { J.toast('No se escuchó nada.'); return; }
          notaEdicion = null; notaDictada = texto; location.hash = '#nota';
        } catch (err) { J.toast(err.message, true); }
      }
    }
  };

  // ------------------------------------------------------------------
  // Nota: crear / editar / borrar
  // ------------------------------------------------------------------
  J.vistas.nota = {
    tabs: false,
    html() {
      const n = notaEdicion;
      return `${U.cabSimple(n ? 'Editar nota' : 'Nueva nota', '#notas')}
        <form data-form="nota" class="card" style="gap:4px">
          <label class="lbl" for="no-titulo">Título (opcional)</label>
          <input class="inp" id="no-titulo" maxlength="120" value="${e(n ? n.titulo : '')}">
          <label class="lbl" for="no-cuerpo">Nota</label>
          <textarea class="inp" id="no-cuerpo" rows="8" maxlength="5000" required>${e(n ? n.cuerpo : notaDictada)}</textarea>
          <label class="lbl" for="no-etiquetas">Etiquetas</label>
          <input class="inp" id="no-etiquetas" placeholder="#trabajo #ideas" value="${e(n ? n.etiquetas : '')}" autocapitalize="off">
          <div class="form-fila" style="margin-top:14px"><button class="btn" type="submit" style="flex:1">Guardar</button><button type="button" class="icono-btn" data-act="dictarMas" aria-label="Dictar y agregar al texto">${MIC}</button></div>
        </form>
        ${n ? '<button type="button" class="btn peligro" data-act="borrar">Borrar nota</button>' : ''}`;
    },
    salir() { notaEdicion = null; notaDictada = ''; },
    acciones: {
      async dictarMas() {
        try {
          const t = await J.dictar();
          if (!t) return;
          const area = J.$('#no-cuerpo');
          area.value = (area.value.trim() ? area.value.trim() + '\n' : '') + t;
        } catch (err) { J.toast(err.message, true); }
      },
      async borrar(el) {
        if (!notaEdicion || !window.confirm('¿Borrar esta nota?')) return;
        el.disabled = true;
        try { await J.api('notas.borrar', { id: notaEdicion.id }); J.toast('Nota borrada'); location.hash = '#notas'; }
        catch (err) { J.toast(err.message, true); el.disabled = false; }
      }
    },
    forms: {
      async nota(f) {
        const btn = f.querySelector('button[type=submit]');
        const datos = { titulo: J.$('#no-titulo').value, cuerpo: J.$('#no-cuerpo').value, etiquetas: J.$('#no-etiquetas').value };
        if (notaEdicion) datos.id = notaEdicion.id;
        else if (notaDictada) datos.origen = 'voz';
        btn.disabled = true;
        try { await J.api('notas.guardar', datos); J.toast('Nota guardada'); location.hash = '#notas'; }
        catch (err) { J.toast(err.message, true); btn.disabled = false; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Aprender
  // ------------------------------------------------------------------
  const ap = { resumen: null, cursos: null };
  let cursoEdicion = null;

  function htmlAprender() {
    const r = ap.resumen;
    const repaso = !r ? '<p class="cargando">Cargando…</p>'
      : `<div class="fila"><div class="grow"><p class="titulo">${r.pendientes ? U.plural(r.pendientes, 'tarjeta', 'tarjetas') + ' por repasar' : (r.totalTarjetas ? 'Repaso al día ✓' : 'Sin tarjetas todavía')}</p>
          <p class="sub">${r.totalTarjetas ? U.plural(r.totalTarjetas, 'tarjeta', 'tarjetas') + ' en total' : 'Crea tarjetas de pregunta y respuesta para repasar.'}</p></div>
          ${r.pendientes ? '<a href="#repaso" class="btn" style="display:flex;align-items:center;text-decoration:none">Repasar</a>' : ''}</div>
        <a href="#tarjetas" style="font-size:13px;text-decoration:none">Ver y crear tarjetas</a>`;

    const cursos = !ap.cursos ? '<p class="cargando">Cargando…</p>'
      : (ap.cursos.length ? ap.cursos.map((c) => `<button type="button" class="card nota" data-act="curso" data-id="${e(c.id)}">
          <span class="fila"><span class="titulo grow" style="font-size:15px">${e(c.nombre)}</span><span class="fecha" style="color:#4cc2ff">${c.progreso}%</span></span>
          <span class="prog"><span style="width:${c.progreso}%"></span></span>
          ${c.siguiente || c.plataforma ? `<span class="sub" style="font-size:12px">${e([c.plataforma, c.siguiente ? 'Siguiente: ' + c.siguiente : ''].filter(Boolean).join(' · '))}</span>` : ''}
        </button>`).join('') : '<p class="vacio">Sin cursos todavía.</p>');

    const opciones = (ap.cursos || []).map((c) => `<option value="${e(c.id)}">${e(c.nombre)}</option>`).join('');
    return `<header class="cab"><h1 style="flex:1">Aprender</h1></header>
      ${segmento('aprender')}
      <section class="card" style="border-color:#1a3550;background:#0a1220"><h2>Repaso de hoy</h2>${repaso}</section>
      ${r ? `<div class="cifras"><div class="cifra"><b>${r.minutosHoy}</b><span>min hoy</span></div><div class="cifra"><b>${r.racha}</b><span>días de racha</span></div><div class="cifra"><b>${r.repasosHoy}</b><span>repasos hoy</span></div></div>` : ''}
      <div class="fila"><h2 class="seccion grow" style="margin:6px 4px 0">MIS CURSOS</h2><a href="#curso" data-act="nuevoCurso" style="font-size:13px;text-decoration:none">+ Agregar</a></div>
      <div style="display:flex;flex-direction:column;gap:8px">${cursos}</div>
      <a href="#cursosrec" class="card" style="flex-direction:row;align-items:center;gap:12px;text-decoration:none;color:inherit;border-color:#1a3550;background:#0a1220"><span class="grow"><span class="titulo" style="display:block;font-size:15px">Cursos recomendados para ti</span><span class="sub" style="display:block">C#, Power BI, Python e inglés · gratis</span></span><span style="color:#4cc2ff">›</span></a>
      <section class="card"><h2>Registrar tiempo de estudio</h2>
        <form data-form="estudio" class="form-fila" style="flex-wrap:wrap">
          <label class="sr" for="es-min">Minutos</label><input class="inp" id="es-min" type="number" min="1" max="600" placeholder="Minutos" style="flex:0 0 110px" required>
          <label class="sr" for="es-curso">Curso</label><select class="inp" id="es-curso" style="flex:1 1 140px"><option value="">Sin curso</option>${opciones}</select>
          <button class="btn" type="submit">Guardar</button>
        </form></section>`;
  }

  J.vistas.aprender = {
    tabs: true,
    html() { return htmlAprender(); },
    async cargar(pintar) {
      const [r, c] = await Promise.all([J.api('aprender.resumen'), J.api('cursos.listar')]);
      ap.resumen = r; ap.cursos = c.cursos;
      pintar(htmlAprender());
    },
    acciones: {
      curso(el) { cursoEdicion = (ap.cursos || []).find((c) => c.id === el.dataset.id) || null; if (cursoEdicion) location.hash = '#curso'; },
      nuevoCurso(el, ev) { ev.preventDefault(); cursoEdicion = null; location.hash = '#curso'; }
    },
    forms: {
      async estudio(f, ev, ctx) {
        const btn = f.querySelector('button');
        btn.disabled = true;
        try {
          await J.api('estudio.registrar', { minutos: J.$('#es-min').value, curso_id: J.$('#es-curso').value });
          J.toast('Tiempo registrado'); J.LS.del('cache_resumen'); ctx.recargar();
        } catch (err) { J.toast(err.message, true); btn.disabled = false; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Curso: crear / editar
  // ------------------------------------------------------------------
  J.vistas.curso = {
    tabs: false,
    html() {
      const c = cursoEdicion;
      const prog = c ? c.progreso : 0;
      return `${U.cabSimple(c ? 'Editar curso' : 'Nuevo curso', '#aprender')}
        <form data-form="curso" class="card" style="gap:4px">
          <label class="lbl" for="cu-nombre">Nombre</label><input class="inp" id="cu-nombre" maxlength="120" required value="${e(c ? c.nombre : '')}" placeholder="Ej. Python para análisis de datos">
          <label class="lbl" for="cu-plat">Plataforma (opcional)</label><input class="inp" id="cu-plat" maxlength="60" value="${e(c ? c.plataforma : '')}" placeholder="Platzi, Udemy, YouTube…">
          <label class="lbl" for="cu-url">Enlace (opcional)</label><input class="inp" id="cu-url" type="url" value="${e(c ? c.url : '')}" placeholder="https://…">
          <label class="lbl" for="cu-prog">Progreso: <b id="cu-prog-v">${prog}</b>%</label>
          <input id="cu-prog" type="range" min="0" max="100" step="1" value="${prog}" data-input="progreso" style="width:100%;accent-color:#4cc2ff;height:32px">
          <label class="lbl" for="cu-sig">Siguiente paso (opcional)</label><input class="inp" id="cu-sig" maxlength="200" value="${e(c ? c.siguiente : '')}" placeholder="Ej. Módulo 7 · groupby">
          <button class="btn" type="submit" style="margin-top:14px">${c ? 'Guardar cambios' : 'Agregar curso'}</button>
        </form>
        ${c && c.url ? `<a class="btn sec" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="${e(c.url)}" target="_blank" rel="noopener">Abrir el curso</a>` : ''}
        ${c ? '<button type="button" class="btn peligro" data-act="borrar">Quitar curso</button>' : ''}`;
    },
    salir() { cursoEdicion = null; },
    entradas: { progreso(el) { J.$('#cu-prog-v').textContent = el.value; } },
    acciones: {
      async borrar(el) {
        if (!cursoEdicion || !window.confirm('¿Quitar "' + cursoEdicion.nombre + '"?')) return;
        el.disabled = true;
        try { await J.api('cursos.borrar', { id: cursoEdicion.id }); J.toast('Curso quitado'); location.hash = '#aprender'; }
        catch (err) { J.toast(err.message, true); el.disabled = false; }
      }
    },
    forms: {
      async curso(f) {
        const btn = f.querySelector('button[type=submit]');
        const datos = { nombre: J.$('#cu-nombre').value, plataforma: J.$('#cu-plat').value, url: J.$('#cu-url').value, progreso: J.$('#cu-prog').value, siguiente: J.$('#cu-sig').value };
        if (cursoEdicion) datos.id = cursoEdicion.id;
        btn.disabled = true;
        try { await J.api('cursos.guardar', datos); J.LS.del('cache_resumen'); J.toast('Curso guardado'); location.hash = '#aprender'; }
        catch (err) { J.toast(err.message, true); btn.disabled = false; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Tarjetas: lista y editor
  // ------------------------------------------------------------------
  const tj = { lista: null, etiqueta: '' };
  let tarjetaEdicion = null;
  let ultimaEtiqueta = '';

  function htmlTarjetas() {
    const todas = tj.lista;
    const etiquetas = {};
    (todas || []).forEach((t) => { if (t.etiqueta) etiquetas[t.etiqueta] = true; });
    const lista = (todas || []).filter((t) => !tj.etiqueta || t.etiqueta === tj.etiqueta);
    const hoy = J.fechaISO(Date.now());
    return `${U.cabSimple('Tarjetas', '#aprender')}
      ${Object.keys(etiquetas).length ? `<div class="chips"><button type="button" class="chip ${tj.etiqueta ? '' : 'on'}" data-act="etiqueta" data-t="">Todas</button>${Object.keys(etiquetas).sort().map((t) => `<button type="button" class="chip ${tj.etiqueta === t ? 'on' : ''}" data-act="etiqueta" data-t="${e(t)}">${e(t)}</button>`).join('')}</div>` : ''}
      <a href="#tarjeta" class="btn sec" data-act="nueva" style="display:flex;align-items:center;justify-content:center;text-decoration:none">+ Nueva tarjeta</a>
      ${!todas ? '<p class="cargando">Cargando…</p>' : (lista.length ? lista.map((t) => `<button type="button" class="card nota" data-act="editar" data-id="${e(t.id)}">
          <span class="titulo" style="font-size:15px">${e(t.frente)}</span><span class="sub recorte">${e(t.reverso)}</span>
          <span class="sub" style="font-size:12px">${t.etiqueta ? `<span style="color:#7fd2ff">${e(t.etiqueta)}</span> · ` : ''}${t.proxima <= hoy ? 'para repasar hoy' : 'próximo repaso ' + e(t.proxima.split('-').reverse().slice(0, 2).join('/'))}</span>
        </button>`).join('') : '<p class="vacio">Sin tarjetas.</p>')}`;
  }

  J.vistas.tarjetas = {
    tabs: true,
    html() { return htmlTarjetas(); },
    async cargar(pintar) { const r = await J.api('tarjetas.listar'); tj.lista = r.tarjetas; pintar(htmlTarjetas()); },
    acciones: {
      etiqueta(el, ev, ctx) { tj.etiqueta = el.dataset.t; ctx.repintar(); },
      nueva(el, ev) { ev.preventDefault(); tarjetaEdicion = null; location.hash = '#tarjeta'; },
      editar(el) { tarjetaEdicion = (tj.lista || []).find((t) => t.id === el.dataset.id) || null; if (tarjetaEdicion) location.hash = '#tarjeta'; }
    }
  };

  J.vistas.tarjeta = {
    tabs: false,
    html() {
      const t = tarjetaEdicion;
      return `${U.cabSimple(t ? 'Editar tarjeta' : 'Nueva tarjeta', '#tarjetas')}
        <form data-form="tarjeta" class="card" style="gap:4px">
          <label class="lbl" for="tj-frente">Pregunta (frente)</label><textarea class="inp" id="tj-frente" rows="3" maxlength="1000" required>${e(t ? t.frente : '')}</textarea>
          <label class="lbl" for="tj-reverso">Respuesta (reverso)</label><textarea class="inp" id="tj-reverso" rows="4" maxlength="2000" required>${e(t ? t.reverso : '')}</textarea>
          <label class="lbl" for="tj-etiqueta">Etiqueta (opcional)</label><input class="inp" id="tj-etiqueta" placeholder="#python" autocapitalize="off" value="${e(t ? t.etiqueta : (tj.etiqueta || ultimaEtiqueta))}">
          <div class="form-fila" style="margin-top:14px"><button class="btn" type="submit" style="flex:1" data-otra="0">Guardar</button>${t ? '' : '<button class="btn sec" type="submit" data-otra="1" style="flex:1">Guardar y otra</button>'}</div>
        </form>
        ${t ? '<button type="button" class="btn peligro" data-act="borrar">Borrar tarjeta</button>' : ''}`;
    },
    salir() { tarjetaEdicion = null; },
    acciones: {
      async borrar(el) {
        if (!tarjetaEdicion || !window.confirm('¿Borrar esta tarjeta?')) return;
        el.disabled = true;
        try { await J.api('tarjetas.borrar', { id: tarjetaEdicion.id }); J.toast('Tarjeta borrada'); location.hash = '#tarjetas'; }
        catch (err) { J.toast(err.message, true); el.disabled = false; }
      }
    },
    forms: {
      async tarjeta(f, ev, ctx) {
        const otra = ev.submitter && ev.submitter.dataset.otra === '1';
        const datos = { frente: J.$('#tj-frente').value, reverso: J.$('#tj-reverso').value, etiqueta: J.$('#tj-etiqueta').value };
        if (tarjetaEdicion) datos.id = tarjetaEdicion.id;
        f.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try {
          await J.api('tarjetas.guardar', datos);
          ultimaEtiqueta = datos.etiqueta;
          J.LS.del('cache_resumen');
          J.toast('Tarjeta guardada');
          if (otra) { ctx.repintar(); J.$('#tj-frente').focus(); } else location.hash = '#tarjetas';
        } catch (err) { J.toast(err.message, true); f.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
      }
    }
  };

  // ------------------------------------------------------------------
  // Sesión de repaso
  // ------------------------------------------------------------------
  const rs = { cola: null, total: 0, hechas: 0, mostrando: false, otraVez: {} };

  function htmlRepaso() {
    if (!rs.cola) return `${U.cabSimple('Repaso', '#aprender')}<p class="cargando">Cargando…</p>`;
    if (!rs.cola.length) {
      return `${U.cabSimple('Repaso', '#aprender')}
        <section class="card" style="align-items:center;text-align:center;padding:28px 16px">${U.ORB}
          <p class="titulo">${rs.total ? '¡Repaso terminado!' : 'No tienes tarjetas para hoy'}</p>
          <p class="sub">${rs.total ? `Repasaste ${U.plural(rs.hechas, 'tarjeta', 'tarjetas')}.` : 'Vuelve mañana o crea tarjetas nuevas.'}</p></section>
        <a href="#aprender" class="btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Volver a Aprender</a>`;
    }
    const t = rs.cola[0];
    return `${U.cabSimple('Repaso', '#aprender')}
      <p class="fecha" style="text-align:center">TARJETA ${Math.min(rs.hechas + 1, rs.total)} DE ${rs.total}${t.etiqueta ? ' · ' + e(t.etiqueta.toUpperCase()) : ''}</p>
      <section class="card" style="border-color:#1a3550;background:#0a1220;gap:14px;min-height:220px">
        <p style="margin:0;font-family:var(--disp);font-size:20px;line-height:1.35;font-weight:500;white-space:pre-line">${e(t.frente)}</p>
        ${rs.mostrando ? `<p style="margin:0;padding:12px;border-radius:10px;background:#0d1a28;font-size:15px;line-height:1.5;color:#cfe6f7;white-space:pre-line">${e(t.reverso)}</p>` : ''}
      </section>
      ${rs.mostrando
        ? `<div class="cifras"><button type="button" class="btn peligro" data-act="calificar" data-c="otra">Otra vez</button><button type="button" class="btn sec" data-act="calificar" data-c="bien">Bien</button><button type="button" class="btn sec" style="border-color:#1e5a3e;color:#7fe0b0" data-act="calificar" data-c="facil">Fácil</button></div>`
        : '<button type="button" class="btn" data-act="mostrar" style="min-height:52px">Mostrar respuesta</button>'}`;
  }

  J.vistas.repaso = {
    tabs: false,
    html() { return htmlRepaso(); },
    async cargar(pintar) {
      if (rs.cola) return; // sesión en curso: no recargar
      const r = await J.api('tarjetas.pendientes', {});
      rs.cola = r.tarjetas; rs.total = r.tarjetas.length; rs.hechas = 0; rs.mostrando = false; rs.otraVez = {};
      pintar(htmlRepaso());
    },
    salir() { rs.cola = null; J.LS.del('cache_resumen'); if (J.avisos) J.avisos.sincronizar(true); },
    acciones: {
      mostrar(el, ev, ctx) { rs.mostrando = true; ctx.repintar(); },
      async calificar(el, ev, ctx) {
        const t = rs.cola[0];
        const c = el.dataset.c;
        el.parentNode.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try {
          await J.api('tarjetas.calificar', { id: t.id, calificacion: c });
          rs.cola.shift();
          // "Otra vez": vuelve al final de esta sesión (hasta 3 veces por tarjeta).
          if (c === 'otra' && (rs.otraVez[t.id] = (rs.otraVez[t.id] || 0) + 1) <= 3) rs.cola.push(t);
          else rs.hechas++;
          rs.mostrando = false;
          ctx.repintar();
        } catch (err) { J.toast(err.message, true); el.parentNode.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
      }
    }
  };
})();
