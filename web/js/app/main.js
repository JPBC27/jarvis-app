/* Router por hash y conexión de eventos (delegación con data-act / data-form). */
(function () {
  'use strict';
  const J = window.J;
  const vista = J.$('#vista');
  const tabs = J.$('#tabs');
  let actual = null;
  let nombreActual = '';
  let turno = 0; // descarta respuestas viejas si el usuario ya cambió de pantalla

  function nombreDesdeHash() {
    const n = (location.hash || '#inicio').slice(1).split('?')[0];
    return J.vistas[n] ? n : 'inicio';
  }

  const ctx = {
    repintar() { if (actual) vista.innerHTML = actual.html(); },
    recargar() { mostrar(true); }
  };

  async function mostrar(forzar) {
    let n = nombreDesdeHash();
    if (!J.sesion.vinculado() && n !== 'vincular') { n = 'vincular'; if (location.hash !== '#vincular') { location.replace('#vincular'); return; } }
    if (J.sesion.vinculado() && n === 'vincular') { location.replace('#inicio'); return; }
    if (actual && actual.salir && n !== nombreActual) actual.salir();
    const cambio = n !== nombreActual;
    actual = J.vistas[n];
    nombreActual = n;

    tabs.hidden = !actual.tabs;
    const grupo = { aprender: 'notas', nota: 'notas', curso: 'notas', tarjetas: 'notas', tarjeta: 'notas', repaso: 'notas', evento: 'agenda', caminata: 'actividad', salud: 'actividad', proteccion: 'inicio', mapa: 'inicio', sos: 'inicio', entrenar: 'actividad', ejercicio: 'actividad', rutina: 'actividad', cursosrec: 'notas', vozcfg: 'voz' };
    tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (grupo[n] || n)));

    vista.innerHTML = actual.html();
    if (cambio) window.scrollTo(0, 0);

    if (actual.cargar) {
      const mio = ++turno;
      try {
        await actual.cargar((html) => { if (mio === turno && nombreActual === n) vista.innerHTML = html; });
      } catch (err) {
        if (mio !== turno) return;
        J.toast(err.message, true);
        if (!J.sesion.vinculado()) location.replace('#vincular');
      }
    }
    void forzar;
  }

  vista.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || !actual || !actual.acciones) return;
    const fn = actual.acciones[el.dataset.act];
    if (fn) fn(el, ev, ctx);
  });

  vista.addEventListener('input', (ev) => {
    const el = ev.target.closest('[data-input]');
    if (!el || !actual || !actual.entradas) return;
    const fn = actual.entradas[el.dataset.input];
    if (fn) fn(el, ev, ctx);
  });

  vista.addEventListener('submit', (ev) => {
    const f = ev.target.closest('form[data-form]');
    if (!f || !actual || !actual.forms) return;
    ev.preventDefault();
    const fn = actual.forms[f.dataset.form];
    if (fn) fn(f, ev, ctx);
  });

  window.addEventListener('hashchange', () => mostrar(false));

  // Al volver a la app, refrescar lo que se ve (agenda y resumen cambian con la hora).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (actual && actual.cargar && ['ajustes', 'evento', 'nota', 'curso', 'tarjeta', 'repaso', 'caminata', 'salud', 'sos', 'proteccion', 'mapa', 'ejercicio', 'rutina', 'cursosrec', 'voz', 'vozcfg'].indexOf(nombreActual) < 0) mostrar(false);
    if (J.avisos) J.avisos.sincronizar(false);
    if (J.seguridad) J.seguridad.alVolver();
  });

  if (J.avisos) { J.avisos.init(); J.avisos.sincronizar(false); }
  if (J.seguridad) J.seguridad.arrancar();
  if (J.actividad) J.actividad.arrancar();
  mostrar(false);
})();
