/* Entrenar y Cursos (Fase 6): plan semanal, rutina del día, guía de cada ejercicio,
   rutina en curso con temporizador y voz, pausas activas y cursos recomendados. */
(function () {
  'use strict';
  const J = window.J;
  const e = J.esc;
  const U = J.ui;
  const TTS = J.esNativo ? window.Capacitor.registerPlugin('TextToSpeech') : null;

  // ------------------------------------------------------------------
  // Dibujos (figura de palitos, dos posturas por ejercicio)
  // ------------------------------------------------------------------
  const T = 'stroke="#4cc2ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  const R = 'stroke="#ff8a8a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  const cab = (x, y, mal) => `<circle cx="${x}" cy="${y}" r="9" ${mal ? R : T}></circle>`;
  const POSES = {
    de_pie: cab(62, 14) + `<path d="M62 24 L62 60 M62 34 L88 40 M62 60 L62 104" ${T}></path>`,
    brazos_arriba: cab(62, 24) + `<path d="M62 34 L62 66 M62 40 L74 10 M62 40 L50 10 M62 66 L62 104" ${T}></path>`,
    sent_abajo: cab(70, 42) + `<path d="M66 52 L50 78 M64 58 L100 60 M50 78 L84 80 L80 104" ${T}></path>`,
    flex_arriba: cab(20, 50) + `<path d="M30 56 L128 96 M36 58 L36 104" ${T}></path>`,
    flex_abajo: cab(20, 78) + `<path d="M30 86 L128 98 M36 88 L52 82 L38 104" ${T}></path>`,
    zancada: cab(64, 22) + `<path d="M64 32 L64 66 M64 42 L80 56 M64 66 L94 72 L94 104 M64 66 L44 98 L22 98" ${T}></path>`,
    plancha_ok: cab(18, 70) + `<path d="M28 78 L128 96 M30 80 L30 102 L50 102" ${T}></path>`,
    plancha_mal: cab(18, 70, true) + `<path d="M28 78 L78 98 L128 96 M30 80 L30 102 L50 102" ${R}></path>`,
    puente_abajo: cab(18, 94) + `<path d="M28 98 L72 98 L98 74 L110 104 M30 100 L52 102" ${T}></path>`,
    puente_arriba: cab(18, 94) + `<path d="M28 98 L72 74 L100 72 L110 104 M30 100 L52 102" ${T}></path>`,
    cuatro_apoyos: cab(26, 54) + `<path d="M34 60 L96 60 M40 60 L40 104 M92 60 L92 104 L120 104" ${T}></path>`,
    gato: cab(26, 66) + `<path d="M34 64 Q66 36 96 60 M40 62 L40 104 M92 60 L92 104 L120 104" ${T}></path>`,
    sentado: cab(40, 34) + `<path d="M40 44 L44 92 M44 92 L110 100 M42 58 L96 92" ${T}></path>`,
    nino: cab(30, 92) + `<path d="M38 94 Q70 70 96 96 L120 104 M38 96 L12 102" ${T}></path>`
  };
  function figura(a, b, la, lb, malB) {
    const caja = (p, l, mal) => `<figure class="fig"><svg viewBox="0 0 140 112" aria-hidden="true"><line x1="6" y1="104" x2="134" y2="104" stroke="#2a3a4f" stroke-width="2"></line>${POSES[p]}</svg><figcaption${mal ? ' class="mal"' : ''}>${e(l)}</figcaption></figure>`;
    return `<div class="figs">${caja(a, la)}${caja(b, lb, malB)}</div>`;
  }

  // ------------------------------------------------------------------
  // Catálogo
  // ------------------------------------------------------------------
  const EJ = {
    mov: { nombre: 'Movilidad de cadera y hombros', tipo: 'tiempo', series: 1, cant: 120, musculos: 'articulaciones (calentamiento)',
      pasos: ['30 s de círculos grandes de brazos hacia adelante.', '30 s de círculos de brazos hacia atrás.', '30 s de círculos de cadera, manos en la cintura.', '30 s balanceando una pierna y luego la otra, apoyado en una pared.'],
      errores: ['Hacerlo rápido y sin control.', 'Saltarse el calentamiento.'], facil: 'Círculos más pequeños.', dificil: 'Añade 10 sentadillas suaves.',
      fig: ['de_pie', 'brazos_arriba', 'Brazos al frente', 'Círculo completo'] },
    sent: { nombre: 'Sentadilla', tipo: 'reps', series: 3, cant: 12, musculos: 'piernas y glúteos',
      pasos: ['Pies al ancho de los hombros, puntas un poco hacia afuera.', 'Brazos al frente, pecho arriba y mirada al frente.', 'Lleva la cadera atrás y abajo, como si te sentaras, hasta donde puedas sin dolor.', 'Empuja el piso con todo el pie para subir; suelta el aire al subir.'],
      errores: ['Rodillas que se van hacia adentro.', 'Talones que se despegan del piso.', 'Espalda redondeada al bajar.'],
      facil: 'Siéntate y levántate de una silla.', dificil: 'Pausa de 2 s abajo, o sube con salto.',
      fig: ['de_pie', 'sent_abajo', 'Inicio: de pie', 'Abajo: cadera atrás'] },
    flex: { nombre: 'Flexión', tipo: 'reps', series: 3, cant: 8, musculos: 'pecho, hombros y tríceps',
      pasos: ['Manos un poco más abiertas que los hombros; cuerpo en línea de cabeza a talones.', 'Aprieta abdomen y glúteos para que la cadera no caiga.', 'Baja el pecho con los codos a unos 45° del cuerpo, hasta casi tocar el piso.', 'Empuja hasta estirar los brazos; suelta el aire al subir.'],
      errores: ['Cadera caída o muy levantada.', 'Codos abiertos en cruz (90°).', 'Bajar solo la cabeza.'],
      facil: 'Manos en una mesa o de rodillas.', dificil: 'Pies sobre un escalón.',
      fig: ['flex_arriba', 'flex_abajo', 'Arriba: brazos estirados', 'Abajo: pecho cerca del piso'] },
    zanc: { nombre: 'Zancada alterna', tipo: 'reps', series: 3, cant: 10, lado: true, musculos: 'piernas y glúteos',
      pasos: ['De pie, pies al ancho de la cadera.', 'Da un paso largo hacia adelante.', 'Baja hasta que ambas rodillas queden cerca de 90°; la de atrás casi toca el piso.', 'Empuja con el pie de adelante para volver y cambia de pierna.'],
      errores: ['Rodilla de adelante que pasa mucho la punta del pie.', 'Inclinar el tronco hacia adelante.', 'Paso muy corto.'],
      facil: 'Apóyate en una pared o silla.', dificil: 'Zancada hacia atrás con pausa abajo.',
      fig: ['de_pie', 'zancada', 'Inicio: de pie', 'Abajo: dos rodillas a 90°'] },
    plan: { nombre: 'Plancha', tipo: 'tiempo', series: 3, cant: 30, musculos: 'abdomen y zona media',
      pasos: ['Antebrazos en el piso, codos justo debajo de los hombros.', 'Estira las piernas y apóyate en las puntas de los pies.', 'Cuerpo recto de cabeza a talones: aprieta abdomen y glúteos.', 'Respira normal y mantén; si la cadera cae, descansa.'],
      errores: ['Cadera caída (arquea la espalda baja).', 'Cadera muy arriba, en forma de V.', 'Aguantar la respiración.'],
      facil: 'Rodillas apoyadas en el piso.', dificil: 'Levanta un pie 2 s y alterna.',
      fig: ['plancha_ok', 'plancha_mal', 'Correcto: línea recta', 'Evita: cadera caída', true] },
    puen: { nombre: 'Puente de glúteo', tipo: 'reps', series: 3, cant: 12, musculos: 'glúteos y espalda baja',
      pasos: ['Boca arriba, rodillas dobladas y pies apoyados al ancho de la cadera.', 'Brazos a los lados, palmas hacia el piso.', 'Aprieta los glúteos y sube la cadera hasta formar una línea de hombros a rodillas.', 'Mantén 1 s arriba y baja lento.'],
      errores: ['Empujar con la espalda en vez de los glúteos.', 'Subir demasiado y arquear la espalda.', 'Despegar los talones.'],
      facil: 'Sube menos y sin pausa.', dificil: 'Con una sola pierna.',
      fig: ['puente_abajo', 'puente_arriba', 'Abajo', 'Arriba: línea recta'] },
    gato: { nombre: 'Gato-camello', tipo: 'reps', series: 2, cant: 10, musculos: 'columna',
      pasos: ['En cuatro apoyos: manos bajo hombros, rodillas bajo cadera.', 'Al soltar el aire, redondea la espalda hacia el techo y mete el mentón.', 'Al tomar aire, baja el abdomen y mira un poco hacia adelante.', 'Muévete lento, sin forzar.'],
      errores: ['Moverse rápido.', 'Doblar los codos.'], facil: 'Rango más corto.', dificil: 'Pausa de 2 s en cada extremo.',
      fig: ['cuatro_apoyos', 'gato', 'Espalda neutra', 'Espalda redondeada'] },
    rota: { nombre: 'Rotación torácica', tipo: 'reps', series: 2, cant: 8, lado: true, musculos: 'espalda alta',
      pasos: ['En cuatro apoyos, pon una mano detrás de la cabeza.', 'Lleva ese codo hacia la mano de apoyo.', 'Luego ábrelo hacia el techo siguiéndolo con la mirada.', 'Haz las repeticiones y cambia de lado.'],
      errores: ['Mover la cadera en lugar de la espalda.', 'Ir con prisa.'], facil: 'Rango más corto.', dificil: 'Pausa arriba 2 s.',
      fig: ['cuatro_apoyos', 'cuatro_apoyos', 'Inicio', 'Codo al techo'] },
    isqu: { nombre: 'Estiramiento de isquiotibiales', tipo: 'tiempo', series: 2, cant: 30, musculos: 'parte de atrás de las piernas',
      pasos: ['Sentado en el piso con las piernas estiradas.', 'Espalda larga, inclínate desde la cadera hacia los pies.', 'Llega hasta sentir tensión, sin dolor.', 'Respira lento y mantén.'],
      errores: ['Redondear la espalda para llegar más lejos.', 'Rebotar.'], facil: 'Dobla un poco las rodillas.', dificil: 'Toma las puntas de los pies.',
      fig: ['sentado', 'sentado', 'Espalda larga', 'Inclínate desde la cadera'] },
    pech: { nombre: 'Estiramiento de pecho en el marco de la puerta', tipo: 'tiempo', series: 2, cant: 30, musculos: 'pecho y hombros',
      pasos: ['Pon el antebrazo en el marco de una puerta, codo a la altura del hombro.', 'Da un paso al frente hasta sentir el estiramiento en el pecho.', 'Mantén el cuello relajado.', 'Haz la mitad del tiempo de cada lado.'],
      errores: ['Subir los hombros hacia las orejas.', 'Forzar el estiramiento.'], facil: 'Paso más corto.', dificil: 'Codo un poco más alto.',
      fig: ['de_pie', 'brazos_arriba', 'Inicio', 'Brazo en el marco'] },
    nino: { nombre: 'Postura del niño', tipo: 'tiempo', series: 1, cant: 60, musculos: 'espalda y cadera',
      pasos: ['De rodillas, siéntate sobre los talones.', 'Inclínate hacia adelante y estira los brazos en el piso.', 'Apoya la frente y relaja los hombros.', 'Respira hondo y lento.'],
      errores: ['Tensar el cuello.'], facil: 'Rodillas más abiertas.', dificil: 'Lleva las manos a un lado y luego al otro.',
      fig: ['nino', 'nino', 'Postura', 'Respira lento'] },
    cuel: { nombre: 'Cuello lateral', tipo: 'tiempo', series: 1, cant: 40, musculos: 'cuello',
      pasos: ['Sentado y derecho, lleva la oreja hacia el hombro.', 'Mantén 20 s sin subir el hombro.', 'Cambia de lado.'], errores: ['Forzar con la mano.'], facil: 'Menos inclinación.', dificil: 'Mano suave sobre la cabeza.',
      fig: ['de_pie', 'de_pie', 'Derecho', 'Oreja al hombro'] },
    homb: { nombre: 'Círculos de hombros', tipo: 'tiempo', series: 1, cant: 30, musculos: 'hombros',
      pasos: ['Sube los hombros hacia las orejas.', 'Llévalos atrás y abajo en un círculo grande.', 'Mitad del tiempo hacia atrás y mitad hacia adelante.'], errores: ['Hacerlo rápido.'], facil: 'Círculos pequeños.', dificil: 'Brazos estirados a los lados.',
      fig: ['de_pie', 'brazos_arriba', 'Hombros arriba', 'Atrás y abajo'] },
    aper: { nombre: 'Apertura de pecho', tipo: 'tiempo', series: 1, cant: 30, musculos: 'pecho y espalda alta',
      pasos: ['Entrelaza las manos detrás de la espalda.', 'Estira los brazos y abre el pecho.', 'Mira al frente y respira.'], errores: ['Arquear la espalda baja.'], facil: 'Sujeta una toalla en vez de entrelazar.', dificil: 'Sube un poco las manos.',
      fig: ['de_pie', 'de_pie', 'Manos atrás', 'Pecho abierto'] },
    torc: { nombre: 'Rotación de tronco sentado', tipo: 'tiempo', series: 1, cant: 40, musculos: 'espalda',
      pasos: ['Sentado, pies en el piso.', 'Gira el tronco y toma el respaldo de la silla.', 'Mantén 20 s y cambia de lado.'], errores: ['Girar solo el cuello.'], facil: 'Menos giro.', dificil: 'Exhala y gira un poco más.',
      fig: ['sentado', 'sentado', 'Derecho', 'Gira el tronco'] },
    mune: { nombre: 'Estiramiento de munecas', tipo: 'tiempo', series: 1, cant: 30, musculos: 'antebrazos',
      pasos: ['Brazo al frente, palma hacia arriba.', 'Con la otra mano, lleva los dedos hacia abajo suavemente.', 'Repite con la palma hacia abajo y cambia de mano.'], errores: ['Forzar.'], facil: 'Menos presión.', dificil: 'Mantén más tiempo.',
      fig: ['de_pie', 'de_pie', 'Palma arriba', 'Palma abajo'] }
  };

  const RUTINAS = {
    fuerza: { nombre: 'Fuerza en casa', min: 15, desc: 'sin equipo · principiante', ej: ['mov', 'sent', 'flex', 'zanc', 'plan', 'puen'], descanso: 45 },
    movilidad: { nombre: 'Movilidad', min: 12, desc: 'estiramientos suaves', ej: ['gato', 'rota', 'isqu', 'pech', 'nino'], descanso: 20 },
    pausa: { nombre: 'Pausa activa', min: 3, desc: 'cuello, hombros y espalda', ej: ['cuel', 'homb', 'aper', 'torc', 'mune'], descanso: 5 }
  };
  // getDay(): 0 domingo … 6 sábado
  const PLAN = { 1: 'fuerza', 2: 'caminata', 3: 'fuerza', 4: 'caminata', 5: 'fuerza', 6: 'movilidad', 0: 'libre' };
  const NOMBRE_DIA = { fuerza: 'Fuerza', caminata: 'Camina', movilidad: 'Movil.', libre: 'Libre' };

  function dosis(x) {
    const q = x.tipo === 'tiempo' ? (x.cant >= 60 ? (x.cant / 60) + ' min' : x.cant + ' s') : x.cant + (x.lado ? ' por lado' : '');
    return x.series > 1 ? `${x.series} × ${q}` : q;
  }
  function param(n) {
    const q = (location.hash.split('?')[1] || '');
    return new URLSearchParams(q).get(n);
  }

  // ------------------------------------------------------------------
  // Voz (sencilla; la Fase 7 trae los comandos)
  // ------------------------------------------------------------------
  function decir(texto) {
    if (!J.LS.get('ent_voz', true) || !texto) return;
    if (J.voz) { J.voz.decir(texto, true); return; }
    try {
      if (TTS) { TTS.speak({ text: texto, lang: 'es-ES', rate: 1.0 }).catch(() => {}); return; }
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(texto);
        u.lang = 'es-ES';
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    } catch (x) { /* sin voz */ }
  }
  function vibrar(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (x) { /* nada */ } }

  // ------------------------------------------------------------------
  // Envío (con reintento si no hay internet)
  // ------------------------------------------------------------------
  async function enviarPendientes() {
    const pend = J.LS.get('ent_pend', []);
    if (!pend.length) return;
    const quedan = [];
    for (const p of pend) {
      try { await J.api('entreno.registrar', p); } catch (x) { quedan.push(p); }
    }
    J.LS.set('ent_pend', quedan);
  }

  // ------------------------------------------------------------------
  // Vista Entrenar
  // ------------------------------------------------------------------
  const ev = { sem: null };

  function lunes() {
    const hoy = J.inicioDia(new Date(), 0);
    const d = hoy.getDay();
    return J.inicioDia(hoy, d === 0 ? -6 : 1 - d);
  }

  function hoyTipo() { return PLAN[new Date().getDay()]; }

  function tarjetaRutina(clave, principal) {
    const r = RUTINAS[clave];
    const actual = J.LS.get('ent_actual', null);
    const enCurso = actual && actual.r === clave;
    const items = r.ej.map((id, i) => {
      const x = EJ[id];
      const hecho = enCurso && actual.hechos.indexOf(id) >= 0;
      const ahora = enCurso && actual.i === i;
      return `<li class="ej${hecho ? ' hecho' : ''}${ahora ? ' ahora' : ''}"><span class="num">${hecho ? '✓' : i + 1}</span>
        <span class="grow"><b>${e(x.nombre)}</b><small>${e(dosis(x))}</small></span>
        <a href="#ejercicio?id=${id}&r=${clave}" class="como">Cómo</a></li>`;
    }).join('');
    return `<section class="card${principal ? ' destacado' : ''}">
      <div class="fila" style="align-items:flex-start"><div class="grow">
        ${principal ? `<p class="kicker">HOY · ${e(J.cabFecha(new Date()).split(',')[0].toUpperCase())}</p>` : ''}
        <h2 class="rutina-t">${e(r.nombre)}</h2><p class="sub">${r.min} min · ${e(r.desc)}</p></div>
        ${enCurso ? `<span class="pill">${actual.hechos.length} de ${r.ej.length}</span>` : ''}</div>
      <ol class="ejs">${items}</ol>
      <a href="#rutina?r=${clave}" class="btn ancho">${enCurso ? 'Continuar rutina' : 'Empezar rutina'}</a>
    </section>`;
  }

  function htmlEntrenar() {
    const s = ev.sem;
    const tipo = hoyTipo();
    const hechoHoy = s && s.dias.length && s.dias[s.dias.length - 1].sesiones > 0;
    const base = lunes();
    const hoyF = J.fechaISO(Date.now());
    const porFecha = {};
    (s ? s.dias : []).forEach((d) => { porFecha[d.fecha] = d; });
    const semana = [0, 1, 2, 3, 4, 5, 6].map((k) => {
      const dia = J.inicioDia(base, k);
      const f = J.fechaISO(dia.getTime() + 3600000);
      const t = PLAN[dia.getDay()];
      const hecho = porFecha[f] && porFecha[f].sesiones > 0;
      return `<div class="dia${f === hoyF ? ' hoy' : ''}${hecho ? ' ok' : ''}"><span>${e(J.diaCorto(dia).slice(0, 2))}</span><b>${hecho ? '✓' : e(NOMBRE_DIA[t])}</b></div>`;
    }).join('');

    let hoy;
    if (tipo === 'fuerza' || tipo === 'movilidad') hoy = tarjetaRutina(tipo, true);
    else if (tipo === 'caminata') {
      hoy = `<section class="card destacado"><p class="kicker">HOY</p><h2 class="rutina-t">Caminata de 30 min</h2>
        <p class="sub">A paso rápido, que puedas hablar pero no cantar. Cuenta como entrenamiento del día.</p>
        ${J.esNativo ? '<a href="#caminata" class="btn ancho">Iniciar caminata</a>' : '<p class="vacio">La caminata se registra desde el celular.</p>'}
        <a href="#rutina?r=fuerza" class="enlace">Prefiero hacer la rutina de fuerza</a></section>`;
    } else {
      hoy = `<section class="card destacado"><p class="kicker">HOY</p><h2 class="rutina-t">Día libre</h2>
        <p class="sub">Descansar también es parte del plan. Si quieres moverte, haz la movilidad suave.</p>
        <a href="#rutina?r=movilidad" class="btn sec ancho">Hacer movilidad (12 min)</a></section>`;
    }

    const otras = Object.keys(RUTINAS).filter((k) => k !== tipo).map((k) => {
      const r = RUTINAS[k];
      return `<a href="#rutina?r=${k}" class="item" style="color:inherit;text-decoration:none"><span class="grow"><span>${e(r.nombre)}</span><small>${r.min} min · ${e(r.desc)}</small></span><span style="color:#4cc2ff">Empezar</span></a>`;
    }).join('');
    const pausas = s ? s.pausas : false;

    return `<header class="cab"><a href="#actividad" class="icono-btn" aria-label="Volver">${U.ATRAS}</a><h1 style="flex:1">Entrenar</h1>
        ${s && s.racha ? `<span class="pill gris">Racha ${U.plural(s.racha, 'día', 'días')}</span>` : ''}</header>
      <section><h2 class="seccion" style="margin:0 4px 8px">TU SEMANA${hechoHoy ? ' · HOY ✓' : ''}</h2><div class="semana">${semana}</div>
        <p class="vacio" style="margin-top:6px">Fuerza L · Mi · V · Caminata Ma · J · Movilidad S · Libre D</p></section>
      ${hoy}
      <h2 class="seccion">OTRAS RUTINAS</h2>
      <div class="lista">${otras}</div>
      <section class="card"><div class="fila"><div class="grow"><p class="titulo" style="font-size:15px">Recordarme pausas activas</p>
        <p class="sub">L–V a las 10:00, 12:00, 15:00 y 17:00 · 3 min</p></div>
        <label class="switch"><span class="sr">Recordarme pausas activas</span><input type="checkbox" data-input="pausas"${pausas ? ' checked' : ''}${s ? '' : ' disabled'}><span></span></label></div></section>
      <p class="vacio">Si sientes dolor (no solo esfuerzo), detente. Si tienes una lesión o condición de salud, consulta antes con un médico.</p>`;
  }

  J.vistas.entrenar = {
    tabs: true,
    html() { return htmlEntrenar(); },
    async cargar(pintar) {
      await enviarPendientes();
      ev.sem = await J.api('entreno.semana');
      pintar(htmlEntrenar());
    },
    entradas: {
      async pausas(el) {
        el.disabled = true;
        try {
          await J.api('ajustes.guardar', { config: { pausas: el.checked ? 'SI' : 'NO' } });
          ev.sem.pausas = el.checked;
          if (J.avisos) await J.avisos.sincronizar(true);
          J.toast(el.checked ? 'Te recordaré las pausas activas' : 'Pausas activas desactivadas');
        } catch (err) { el.checked = !el.checked; J.toast(err.message, true); }
        el.disabled = false;
      }
    }
  };

  // ------------------------------------------------------------------
  // Cómo hacer un ejercicio
  // ------------------------------------------------------------------
  function htmlEjercicio() {
    const id = param('id');
    const x = EJ[id];
    const volver = param('r') && J.LS.get('ent_actual', null) ? '#rutina?r=' + param('r') : '#entrenar';
    if (!x) return `${U.cabSimple('Ejercicio', '#entrenar')}<p class="vacio">No encontré ese ejercicio.</p>`;
    const f = x.fig;
    return `${U.cabSimple('Cómo hacerlo', volver)}
      <section><h2 class="ej-t">${e(x.nombre)}</h2><p class="sub">${e(dosis(x))} · trabaja ${e(x.musculos)}</p></section>
      ${figura(f[0], f[1], f[2], f[3], f[4])}
      <section class="card"><h2 style="color:#7fd2ff">Paso a paso</h2>
        <ol class="pasos">${x.pasos.map((p) => `<li>${e(p)}</li>`).join('')}</ol></section>
      <section class="card"><h2 style="color:#ffb3b3">Errores comunes</h2>
        <ul class="errores">${x.errores.map((p) => `<li>${e(p)}</li>`).join('')}</ul></section>
      <div class="cifras" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div class="cifra"><span>Más fácil</span><p style="margin:2px 0 0;font-size:13px">${e(x.facil)}</p></div>
        <div class="cifra"><span>Más difícil</span><p style="margin:2px 0 0;font-size:13px">${e(x.dificil)}</p></div>
      </div>
      <button type="button" class="btn sec" data-act="escuchar">Escuchar a Jarvis</button>`;
  }

  J.vistas.ejercicio = {
    tabs: false,
    html() { return htmlEjercicio(); },
    acciones: {
      escuchar() {
        const x = EJ[param('id')];
        if (!x) return;
        const prev = J.LS.get('ent_voz', true);
        J.LS.set('ent_voz', true);
        decir(x.nombre + '. ' + x.pasos.join(' '));
        J.LS.set('ent_voz', prev);
      }
    }
  };

  // ------------------------------------------------------------------
  // Rutina en curso
  // ------------------------------------------------------------------
  const CLAVE = 'ent_actual';
  let tick = null;
  let fin = null; // resumen de la última rutina terminada

  function sesion() { return J.LS.get(CLAVE, null); }
  function guardar(s) { J.LS.set(CLAVE, s); }

  function nueva(r) {
    return { id: 'ent_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), r: r, inicio: Date.now(), i: 0, s: 1, fase: 'listo', hasta: null, hechos: [] };
  }

  function anunciar(s) {
    const x = EJ[RUTINAS[s.r].ej[s.i]];
    decir(`${x.nombre}. ${x.series > 1 ? 'Serie ' + s.s + ' de ' + x.series + '. ' : ''}${x.tipo === 'tiempo' ? x.cant + ' segundos' : x.cant + ' repeticiones' + (x.lado ? ' por lado' : '')}.`);
  }

  /** Termina la serie actual: pasa a descanso, al siguiente ejercicio o al final. */
  function serieLista(s) {
    const rut = RUTINAS[s.r];
    const id = rut.ej[s.i];
    const x = EJ[id];
    vibrar(120);
    if (s.s < x.series) {
      s.s += 1;
      s.fase = 'descanso'; s.hasta = Date.now() + rut.descanso * 1000;
      decir('Descansa.');
    } else {
      if (s.hechos.indexOf(id) < 0) s.hechos.push(id);
      if (s.i < rut.ej.length - 1) {
        s.i += 1; s.s = 1;
        s.fase = 'descanso'; s.hasta = Date.now() + rut.descanso * 1000;
        decir('Bien. Descansa. Sigue ' + EJ[rut.ej[s.i]].nombre + '.');
      } else {
        guardar(s);
        return terminar(true);
      }
    }
    guardar(s);
    return null;
  }

  async function terminar(completa) {
    const s = sesion();
    if (!s) return;
    const rut = RUTINAS[s.r];
    clearInterval(tick);
    J.LS.del(CLAVE);
    if (!s.hechos.length) { fin = null; location.hash = '#entrenar'; return; }
    const datos = { id: s.id, rutina: s.r, inicio: s.inicio, fin: Date.now(), ejercicios: s.hechos, completados: s.hechos.length, total: rut.ej.length };
    fin = { rutina: rut.nombre, completados: s.hechos.length, total: rut.ej.length, minutos: Math.max(1, Math.round((datos.fin - datos.inicio) / 60000)), kcal: null, pendiente: false };
    decir(completa ? '¡Rutina completa! Buen trabajo.' : 'Rutina guardada.');
    vibrar([200, 100, 200]);
    try {
      const r = await J.api('entreno.registrar', datos);
      fin.kcal = r.kcal; fin.minutos = r.minutos;
    } catch (x) {
      const pend = J.LS.get('ent_pend', []); pend.push(datos); J.LS.set('ent_pend', pend);
      fin.pendiente = true;
    }
    if ((location.hash.split('?')[0]) === '#rutina') J.$('#vista').innerHTML = htmlRutina();
  }

  function restante(s) { return Math.max(0, Math.ceil((s.hasta - Date.now()) / 1000)); }
  function mmss(n) { return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); }

  function anillo(valor, total, texto, sub) {
    const r = 84, c = 2 * Math.PI * r, frac = total ? Math.max(0, Math.min(1, valor / total)) : 0;
    return `<svg width="200" height="200" viewBox="0 0 200 200" role="img" aria-label="${e(texto + ' ' + sub)}">
      <circle cx="100" cy="100" r="${r}" fill="none" stroke="#16202e" stroke-width="14"></circle>
      <circle id="ent-arco" cx="100" cy="100" r="${r}" fill="none" stroke="#4cc2ff" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 100 100)"></circle>
      <text id="ent-num" x="100" y="108" text-anchor="middle" fill="#e6edf5" font-family="JetBrains Mono, monospace" font-size="48">${e(texto)}</text>
      <text x="100" y="136" text-anchor="middle" fill="#8b9bb0" font-family="Inter, sans-serif" font-size="14">${e(sub)}</text></svg>`;
  }

  function htmlRutina() {
    if (fin && !sesion()) {
      return `${U.cabSimple('Rutina terminada', '#entrenar')}
        <section class="card destacado" style="align-items:center;text-align:center;padding:24px 16px">${U.ORB}
          <p class="titulo">${e(fin.rutina)} · ${fin.completados} de ${fin.total} ejercicios</p>
          <p class="sub">${fin.minutos} min${fin.kcal != null ? ' · ~' + fin.kcal + ' kcal estimadas' : ''}</p>
          ${fin.pendiente ? '<p class="sub" style="color:#f5c86b">Sin internet: se guardará cuando vuelvas a abrir Entrenar.</p>' : ''}</section>
        <a href="#entrenar" class="btn ancho">Listo</a>`;
    }
    const s = sesion();
    if (!s) return `${U.cabSimple('Rutina', '#entrenar')}<p class="cargando">Preparando…</p>`;
    const rut = RUTINAS[s.r];
    const id = rut.ej[s.i];
    const x = EJ[id];
    const barras = rut.ej.map((k, i) => `<span class="${s.hechos.indexOf(k) >= 0 ? 'ok' : (i === s.i ? 'ahora' : '')}"></span>`).join('');
    const sig = rut.ej[s.i + 1] ? EJ[rut.ej[s.i + 1]] : null;
    const voz = J.LS.get('ent_voz', true);
    const cab = `<header class="cab"><a href="#entrenar" class="icono-btn" aria-label="Salir (la rutina queda guardada)">${U.ATRAS}</a>
      <h1 style="flex:1;font-size:20px">${e(rut.nombre)}</h1>
      <button type="button" class="pill gris" data-act="voz" aria-pressed="${voz}" style="border:0;padding:6px 12px;min-height:36px">${voz ? 'Voz: sí' : 'Voz: no'}</button></header>
      <div class="barras-ej" aria-label="Ejercicio ${s.i + 1} de ${rut.ej.length}">${barras}</div>`;

    let centro, botones;
    if (s.fase === 'descanso') {
      const n = restante(s);
      centro = `<p class="kicker" style="text-align:center">DESCANSO</p>${anillo(n, rut.descanso, mmss(n), 'segundos')}
        <p class="sub" style="text-align:center">Ahora: <b>${e(x.nombre)}</b>${x.series > 1 ? ' · serie ' + s.s + ' de ' + x.series : ''}</p>`;
      botones = '<button type="button" class="btn ancho grande" data-act="saltarDescanso">Saltar descanso</button>';
    } else {
      const q = x.tipo === 'tiempo' ? (s.fase === 'trabajo' ? mmss(restante(s)) : mmss(x.cant)) : String(x.cant);
      centro = `<p class="kicker" style="text-align:center">EJERCICIO ${s.i + 1} DE ${rut.ej.length}${x.series > 1 ? ' · SERIE ' + s.s + ' DE ' + x.series : ''}</p>
        <h2 class="ej-t" style="text-align:center">${e(x.nombre)}</h2>
        ${anillo(x.tipo === 'tiempo' && s.fase === 'trabajo' ? restante(s) : x.series - s.s + 1, x.tipo === 'tiempo' && s.fase === 'trabajo' ? x.cant : x.series, q, x.tipo === 'tiempo' ? 'segundos' : (x.lado ? 'repeticiones por lado' : 'repeticiones'))}
        <section class="card" style="gap:4px"><p class="kicker" style="color:#7fd2ff">CLAVE</p><p style="margin:0;font-size:14px;line-height:1.4">${e(x.pasos[Math.min(2, x.pasos.length - 1)])}</p>
          <a href="#ejercicio?id=${id}&r=${s.r}" class="enlace">Ver cómo hacerlo</a></section>`;
      if (x.tipo === 'tiempo') {
        botones = s.fase === 'trabajo'
          ? '<button type="button" class="btn sec ancho grande" data-act="serieLista">Terminar antes</button>'
          : `<button type="button" class="btn ancho grande" data-act="empezarTiempo">Empezar ${e(mmss(x.cant))}</button>`;
      } else {
        botones = `<button type="button" class="btn ancho grande" data-act="serieLista">${x.series > 1 && s.s < x.series ? 'Serie lista · descanso ' + rut.descanso + ' s' : (s.i < rut.ej.length - 1 ? 'Listo · siguiente ejercicio' : 'Listo · terminar rutina')}</button>`;
      }
    }
    return `${cab}${centro}${botones}
      ${sig ? `<div class="item lista" style="border-radius:14px"><span class="grow"><small>Sigue</small><span>${e(sig.nombre)} · ${e(dosis(sig))}</span></span></div>` : ''}
      <div class="fila" style="gap:8px"><button type="button" class="btn sec" style="flex:1" data-act="saltar">Saltar ejercicio</button>
        <button type="button" class="btn peligro" style="flex:1" data-act="terminar">Terminar</button></div>`;
  }

  /** Avanza solo cuando se acaba un tiempo; si no, actualiza solo el número (no rehace botones). */
  function latido() {
    const s = sesion();
    if (!s || (s.fase !== 'descanso' && s.fase !== 'trabajo')) return;
    const n = restante(s);
    if (n > 0) {
      const num = J.$('#ent-num');
      if (num) num.textContent = mmss(n);
      const arco = J.$('#ent-arco');
      if (arco) {
        const tot = s.fase === 'descanso' ? RUTINAS[s.r].descanso : EJ[RUTINAS[s.r].ej[s.i]].cant;
        const c = 2 * Math.PI * 84;
        arco.setAttribute('stroke-dasharray', (c * n / tot).toFixed(1) + ' ' + c.toFixed(1));
      }
      if (n === 3) vibrar(60);
      return;
    }
    if (s.fase === 'descanso') {
      s.fase = 'listo'; s.hasta = null; guardar(s);
      vibrar(250); anunciar(s);
    } else {
      s.fase = 'listo'; s.hasta = null; guardar(s);
      serieLista(sesion() || s);
    }
    if (sesion()) J.$('#vista').innerHTML = htmlRutina();
  }

  J.vistas.rutina = {
    tabs: false,
    html() { return htmlRutina(); },
    cargar(pintar) {
      const r = param('r');
      let s = sesion();
      if (!s && RUTINAS[r]) {
        fin = null;
        s = nueva(r); guardar(s);
        decir('Empezamos ' + RUTINAS[r].nombre + '.');
        anunciar(s);
      }
      clearInterval(tick);
      tick = setInterval(latido, 500);
      pintar(htmlRutina());
      return Promise.resolve();
    },
    salir() { clearInterval(tick); },
    acciones: {
      serieLista(el, ev2, ctx) {
        const s = sesion(); if (!s) return;
        const r = serieLista(s);
        if (!r && sesion()) { if (sesion().fase === 'listo') anunciar(sesion()); ctx.repintar(); }
      },
      empezarTiempo(el, ev2, ctx) {
        const s = sesion(); if (!s) return;
        const x = EJ[RUTINAS[s.r].ej[s.i]];
        s.fase = 'trabajo'; s.hasta = Date.now() + x.cant * 1000; guardar(s);
        decir('¡Ya!'); vibrar(80);
        ctx.repintar();
      },
      saltarDescanso(el, ev2, ctx) {
        const s = sesion(); if (!s) return;
        s.fase = 'listo'; s.hasta = null; guardar(s); anunciar(s); ctx.repintar();
      },
      saltar(el, ev2, ctx) {
        const s = sesion(); if (!s) return;
        const rut = RUTINAS[s.r];
        if (s.i >= rut.ej.length - 1) { terminar(false); return; }
        s.i += 1; s.s = 1; s.fase = 'listo'; s.hasta = null; guardar(s); anunciar(s); ctx.repintar();
      },
      terminar() {
        const s = sesion(); if (!s) return;
        if (!window.confirm(s.hechos.length ? `¿Terminar y guardar ${U.plural(s.hechos.length, 'ejercicio hecho', 'ejercicios hechos')}?` : '¿Salir sin guardar? No completaste ningún ejercicio.')) return;
        terminar(false);
      },
      voz(el, ev2, ctx) { J.LS.set('ent_voz', !J.LS.get('ent_voz', true)); ctx.repintar(); }
    }
  };

  // ------------------------------------------------------------------
  // Cursos recomendados
  // ------------------------------------------------------------------
  const CURSOS = [
    { t: 'csharp', tema: 'C# · .NET', nombre: 'Foundational C# with Microsoft', plataforma: 'freeCodeCamp + Microsoft Learn', tiempo: '~35 h', costo: 'Gratis · certificado', url: 'https://aka.ms/csharp-certification',
      por: 'Base sólida para tu pase a desarrollo: variables, lógica, métodos y depuración, con examen y certificado para LinkedIn.' },
    { t: 'bi', tema: 'BI · POWER BI', nombre: 'Power BI Data Analyst (ruta PL-300)', plataforma: 'Microsoft Learn', tiempo: 'a tu ritmo', costo: 'Gratis · examen de pago', pago: true, url: 'https://learn.microsoft.com/en-us/credentials/certifications/power-bi-data-analyst-associate/',
      por: 'Power Query, modelado y DAX: lo que piden los puestos de analista de negocio y BI.' },
    { t: 'python', tema: 'PYTHON', nombre: 'CS50P: Introduction to Programming with Python', plataforma: 'Harvard (OpenCourseWare)', tiempo: '~10 semanas', costo: 'Gratis · certificado', url: 'https://cs50.harvard.edu/python/',
      por: 'Ordena lo que ya usas en tus automatizaciones: funciones, pruebas, archivos y clases.' },
    { t: 'python', tema: 'SQL · PANDAS', nombre: 'Kaggle Learn: Pandas y Advanced SQL', plataforma: 'Kaggle', tiempo: 'unas horas cada uno', costo: 'Gratis', url: 'https://www.kaggle.com/learn',
      por: 'Ejercicios cortos para practicar en ratos libres y reforzar análisis de datos.' },
    { t: 'ingles', tema: 'INGLÉS', nombre: '6 Minute English', plataforma: 'BBC Learning English', tiempo: '6 min al día', costo: 'Gratis', url: 'https://www.bbc.co.uk/learningenglish/english/features/6-minute-english',
      por: 'Un episodio diario para entrenar el oído y el vocabulario; repite en voz alta para practicar speaking.' }
  ];
  const cv = { f: 'todos', mios: null };

  function htmlCursos() {
    const chips = [['todos', 'Todos'], ['csharp', 'C#'], ['bi', 'BI'], ['python', 'Python'], ['ingles', 'Inglés']]
      .map(([k, l]) => `<button type="button" class="chip${cv.f === k ? ' on' : ''}" aria-pressed="${cv.f === k}" data-act="filtro" data-f="${k}">${l}</button>`).join('');
    const mios = (cv.mios || []).map((c) => J.norm ? J.norm(c.nombre) : String(c.nombre).toLowerCase().trim());
    const lista = CURSOS.filter((c) => cv.f === 'todos' || c.t === cv.f).map((c) => {
      const ya = mios.indexOf(String(c.nombre).toLowerCase().trim()) >= 0;
      return `<article class="card" style="gap:6px">
        <div class="fila"><span class="kicker grow">${e(c.tema)}</span><span class="pill${c.pago ? ' personal' : ' verde'}">${e(c.costo)}</span></div>
        <h2 class="curso-t">${e(c.nombre)}</h2>
        <p class="sub" style="margin:0">${e(c.plataforma)} · ${e(c.tiempo)}</p>
        <p style="margin:0;font-size:13px;line-height:1.45;color:#c9d4e2">${e(c.por)}</p>
        <div class="fila" style="gap:8px"><a href="${e(c.url)}" target="_blank" rel="noopener" class="btn sec" style="display:flex;align-items:center;text-decoration:none">Abrir</a>
          ${ya ? '<span class="sub" style="margin:0">✓ En tus cursos</span>' : `<button type="button" class="btn" data-act="agregar" data-n="${e(c.nombre)}"${cv.mios ? '' : ' disabled'}>Agregar a mis cursos</button>`}</div>
      </article>`;
    }).join('');
    return `${U.cabSimple('Cursos recomendados', '#aprender')}
      <p class="sub" style="margin:0">Elegidos para tu momento: pase a C#, entrevistas de analista de negocio, automatización con Python e inglés para hablar.</p>
      <div class="chips" role="group" aria-label="Filtrar por tema">${chips}</div>
      ${lista}`;
  }

  J.vistas.cursosrec = {
    tabs: false,
    html() { return htmlCursos(); },
    async cargar(pintar) {
      cv.mios = (await J.api('cursos.listar')).cursos;
      pintar(htmlCursos());
    },
    acciones: {
      filtro(el, ev2, ctx) { cv.f = el.dataset.f; ctx.repintar(); },
      async agregar(el, ev2, ctx) {
        const c = CURSOS.find((x) => x.nombre === el.dataset.n);
        if (!c) return;
        el.disabled = true;
        try {
          await J.api('cursos.guardar', { nombre: c.nombre, plataforma: c.plataforma, url: c.url, progreso: 0, siguiente: '' });
          cv.mios = (cv.mios || []).concat([{ nombre: c.nombre }]);
          J.toast('Agregado a tus cursos');
          ctx.repintar();
        } catch (err) { J.toast(err.message, true); el.disabled = false; }
      }
    }
  };

  // ------------------------------------------------------------------
  // Para otras vistas
  // ------------------------------------------------------------------
  J.entrenar = {
    tarjeta() {
      const t = hoyTipo();
      const s = sesion();
      const txt = s ? `${RUTINAS[s.r].nombre} en curso · ${s.hechos.length} de ${RUTINAS[s.r].ej.length}`
        : (t === 'fuerza' || t === 'movilidad' ? `Hoy: ${RUTINAS[t].nombre} · ${RUTINAS[t].min} min` : (t === 'caminata' ? 'Hoy: caminata de 30 min' : 'Hoy: día libre'));
      return `<a href="${s ? '#rutina?r=' + s.r : '#entrenar'}" class="card" style="flex-direction:row;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#7fd2ff" stroke-width="1.8" aria-hidden="true"><path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"></path></svg>
        <span class="grow"><span class="titulo" style="display:block;font-size:15px">Entrenar</span><span class="sub" style="display:block">${e(txt)}</span></span><span style="color:#4cc2ff">›</span></a>`;
    },
    RUTINAS: RUTINAS,
    EJ: EJ
  };
})();
