/* Utilidades compartidas. Todo cuelga de window.J. */
(function () {
  'use strict';
  const J = (window.J = window.J || {});
  const CFG = window.JARVIS_CONFIG;

  J.$ = (sel, raiz) => (raiz || document).querySelector(sel);

  /** Guardado local en JSON (mismas claves que el diagnóstico de la Fase 0). */
  J.LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
  };

  /** Escapa texto para insertarlo en HTML. Todo dato del servidor pasa por aquí. */
  J.esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const fmt = (opts) => new Intl.DateTimeFormat('es-PE', Object.assign({ timeZone: CFG.zona }, opts));
  const fHora = fmt({ hour: '2-digit', minute: '2-digit', hour12: false });
  const fDiaCorto = fmt({ weekday: 'short' });
  const fDiaNum = fmt({ day: 'numeric' });
  const fCab = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
  const fClave = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });

  J.hora = (ms) => fHora.format(new Date(ms));
  J.diaCorto = (d) => fDiaCorto.format(d).replace('.', '').slice(0, 3);
  J.diaNum = (d) => fDiaNum.format(d);
  J.cabFecha = (d) => fCab.format(d).replace(/\./g, '').toUpperCase();
  J.claveDia = (d) => fClave.format(d); // dd/mm/aaaa en Lima, para comparar días

  /** Medianoche de Lima del día de `d`, más `n` días. */
  J.inicioDia = (d, n) => {
    const p = fClave.formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {});
    const base = new Date(`${p.year}-${p.month}-${p.day}T00:00:00-05:00`);
    return new Date(base.getTime() + (n || 0) * 86400000);
  };

  /** 'YYYY-MM-DD' en hora de Lima (para <input type="date">). */
  J.fechaISO = (ms) => {
    const p = fClave.formatToParts(new Date(ms)).reduce((o, x) => (o[x.type] = x.value, o), {});
    return `${p.year}-${p.month}-${p.day}`;
  };

  J.saludo = (d) => {
    const h = Number(fmt({ hour: '2-digit', hour12: false }).format(d));
    return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  };

  J.enCuanto = (ms) => {
    const min = Math.round((ms - Date.now()) / 60000);
    if (min <= 0) return 'ahora';
    if (min < 60) return `en ${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    if (h < 24) return m ? `en ${h} h ${m} min` : `en ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'mañana' : `en ${d} días`;
  };

  let tTimer = null;
  J.toast = (msg, err) => {
    const t = J.$('#toast');
    t.textContent = msg;
    t.className = 'toast' + (err ? ' err' : '');
    t.hidden = false;
    clearTimeout(tTimer);
    tTimer = setTimeout(() => { t.hidden = true; }, err ? 4500 : 2500);
  };

  J.esNativo = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
})();
