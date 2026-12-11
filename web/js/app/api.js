/* Cliente del backend (Apps Script /exec).
   Web: fetch con las reglas de Brío (text/plain, sin headers propios, token en el body).
   Android: HTTP nativo de Capacitor (sin CORS y sin freno en segundo plano). */
(function () {
  'use strict';
  const J = window.J;
  const CFG = window.JARVIS_CONFIG;
  const Http = window.capacitorExports ? window.capacitorExports.CapacitorHttp : null;

  J.sesion = {
    url: () => J.LS.get('url', '') || CFG.execUrl,
    token: () => J.LS.get('token', ''),
    vinculado: () => !!J.LS.get('token', ''),
    guardar(url, token) { J.LS.set('url', url); J.LS.set('token', token); },
    salir() { J.LS.del('token'); J.LS.del('tok_ubi'); J.LS.del('cache_resumen'); J.LS.del('cache_ajustes'); }
  };

  async function postTexto(url, body) {
    if (J.esNativo && Http) {
      let r = await Http.post({ url: url, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: body, responseType: 'text', connectTimeout: 20000, readTimeout: 30000 });
      const loc = r.headers && (r.headers.Location || r.headers.location);
      if ((r.status === 301 || r.status === 302) && loc) r = await Http.get({ url: loc, responseType: 'text' });
      return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
    }
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow', signal: ctl.signal });
      return await r.text();
    } finally { clearTimeout(t); }
  }

  /** Llama a una acción. Lanza Error con un mensaje en español si algo falla. */
  J.api = async function (accion, datos, opciones) {
    const url = (opciones && opciones.url) || J.sesion.url();
    const token = (opciones && opciones.token) || J.sesion.token();
    if (!token) throw new Error('Este dispositivo no está vinculado.');
    let texto;
    try {
      texto = await postTexto(url, JSON.stringify({ token: token, accion: accion, datos: datos || {} }));
    } catch (e) {
      throw new Error(navigator.onLine === false ? 'Sin conexión a internet.' : 'No se pudo contactar al backend.');
    }
    let json;
    try { json = JSON.parse(texto); } catch (e) {
      if (/accounts\.google\.com|ServiceLogin/i.test(texto)) throw new Error('El backend pide iniciar sesión: la implementación debe ser "Cualquier usuario".');
      throw new Error('Respuesta no válida del backend.');
    }
    if (!json.ok) {
      if (/Token inválido|revocado/i.test(json.error || '')) { J.sesion.salir(); }
      throw new Error(json.error || 'Error del backend');
    }
    return json.datos;
  };
})();
