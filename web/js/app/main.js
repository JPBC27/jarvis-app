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
    if (actual && actual.salir && n !== nombreActual) actual.salir();
    const cambio = n !== nombreActual;
    actual = J.vistas[n];
    nombreActual = n;

    tabs.hidden = !actual.tabs;
    tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.tab === n || (n === 'aprender' && a.dataset.tab === 'notas')));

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
    if (actual && actual.cargar && nombreActual !== 'ajustes' && nombreActual !== 'evento') mostrar(false);
    if (J.avisos) J.avisos.sincronizar(false);
  });

  if (J.avisos) { J.avisos.init(); J.avisos.sincronizar(false); }
  mostrar(false);
})();
