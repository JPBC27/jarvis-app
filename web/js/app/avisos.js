/* Avisos locales del celular: N minutos antes de cada reunión y un resumen diario.
   Se programan en el propio celular para los próximos 7 días, así suenan aunque
   la app esté cerrada. Se reprograman al abrir la app y al crear/editar eventos. */
(function () {
  'use strict';
  const J = window.J;
  const DIAS = 7;
  const CANAL = 'reuniones';
  const Notif = J.esNativo ? window.Capacitor.registerPlugin('LocalNotifications') : null;

  function hashId(texto) {
    let h = 0;
    for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) | 0;
    return 100000 + (Math.abs(h) % 800000); // 100000–899999: reuniones
  }

  /** Función pura: arma la lista de avisos. Exportada para poder probarla. */
  function construir(eventos, cfg, ahora, aprender) {
    const out = [];
    const usados = {};
    const unico = (id) => { while (usados[id]) id++; usados[id] = true; return id; };
    const limite = ahora + DIAS * 86400000;

    if (cfg.min > 0) {
      eventos.filter((e) => !e.todoElDia).forEach((e) => {
        const at = e.inicio - cfg.min * 60000;
        if (at <= ahora + 30000 || e.inicio > limite) return;
        out.push({
          id: unico(hashId(String(e.id) + '|' + e.inicio)),
          title: e.titulo || 'Reunión',
          body: `${J.hora(e.inicio)}–${J.hora(e.fin)} · ${e.fuente === 'trabajo' ? 'Trabajo' : 'Personal'} · empieza en ${cfg.min} min`,
          at: at,
          extra: { ruta: '#agenda' }
        });
      });
    }

    if (/^\d{2}:\d{2}$/.test(cfg.resumenHora || '')) {
      const [hh, mm] = cfg.resumenHora.split(':').map(Number);
      for (let i = 0; i < DIAS; i++) {
        const dia = J.inicioDia(new Date(ahora), i).getTime();
        const at = dia + (hh * 60 + mm) * 60000;
        if (at <= ahora + 30000) continue;
        const delDia = eventos.filter((e) => e.inicio < dia + 86400000 && e.fin > dia);
        const conHora = delDia.filter((e) => !e.todoElDia && e.inicio >= dia).sort((a, b) => a.inicio - b.inicio);
        const trabajo = conHora.filter((e) => e.fuente === 'trabajo').length;
        let body;
        if (!conHora.length) body = 'Hoy no tienes reuniones en tu agenda.';
        else {
          body = `Hoy tienes ${conHora.length} ${conHora.length === 1 ? 'reunión' : 'reuniones'}` +
            (trabajo ? ` (${trabajo} de trabajo)` : '') + `. La primera a las ${J.hora(conHora[0].inicio)}.`;
        }
        const todoDia = delDia.filter((e) => e.todoElDia).map((e) => e.titulo).filter(Boolean);
        if (todoDia.length) body += ' Todo el día: ' + todoDia.join(', ') + '.';
        const md = J.claveDia(new Date(dia)).split('/'); // dd/mm/aaaa
        out.push({ id: unico(950000 + Number(md[1]) * 100 + Number(md[0])), title: 'Jarvis · tu día', body: body, at: at, extra: { ruta: '#inicio' } });
      }
    }
    if (aprender && /^\d{2}:\d{2}$/.test(cfg.repasoHora || '')) {
      const [hh, mm] = cfg.repasoHora.split(':').map(Number);
      (aprender.pendientesPorDia || []).forEach((n, i) => {
        if (!n || i >= DIAS) return;
        const dia = J.inicioDia(new Date(ahora), i).getTime();
        const at = dia + (hh * 60 + mm) * 60000;
        if (at <= ahora + 30000) return;
        const md = J.claveDia(new Date(dia)).split('/');
        out.push({ id: unico(960000 + Number(md[1]) * 100 + Number(md[0])), title: 'Jarvis · repaso', body: `Tienes ${n} ${n === 1 ? 'tarjeta' : 'tarjetas'} por repasar.`, at: at, extra: { ruta: '#repaso' } });
      });
    }
    if (cfg.pausas) {
      [10, 12, 15, 17].forEach((hh, k) => {
        for (let i = 0; i < DIAS; i++) {
          const d = J.inicioDia(new Date(ahora), i);
          if (d.getDay() === 0 || d.getDay() === 6) continue;
          const at = d.getTime() + hh * 3600000;
          if (at <= ahora + 30000) continue;
          const md = J.claveDia(d).split('/');
          out.push({ id: unico(9700000 + Number(md[1]) * 1000 + Number(md[0]) * 10 + k), title: 'Jarvis · pausa activa', body: 'Levántate 3 minutos: cuello, hombros y espalda.', at: at, extra: { ruta: '#rutina?r=pausa' } });
        }
      });
    }
    return out.sort((a, b) => a.at - b.at);
  }

  let enCurso = null;

  async function sincronizar(forzar) {
    if (!Notif || !J.sesion.vinculado()) return null;
    const ultimo = J.LS.get('avisos_ts', 0);
    if (!forzar && Date.now() - ultimo < 10 * 60000) return null;
    if (enCurso) return enCurso;

    enCurso = (async () => {
      try {
        let p = await Notif.checkPermissions();
        if (p.display !== 'granted') p = await Notif.requestPermissions();
        if (p.display !== 'granted') { J.LS.set('avisos_estado', 'sin permiso'); return null; }
        try { await Notif.createChannel({ id: CANAL, name: 'Reuniones', description: 'Avisos antes de cada reunión y resumen del día', importance: 5, vibration: true, visibility: 1 }); } catch (e) { /* ya existe */ }

        const ahora = Date.now();
        const [r, apr] = await Promise.all([
          J.api('agenda.listar', { desde: new Date(ahora).toISOString(), hasta: new Date(ahora + DIAS * 86400000).toISOString() }),
          J.api('aprender.resumen').catch(() => null)
        ]);
        const lista = construir(r.eventos, r.avisos, ahora, apr);

        const previos = J.LS.get('avisos_ids', []);
        if (previos.length) { try { await Notif.cancel({ notifications: previos.map((id) => ({ id: id })) }); } catch (e) { /* nada que cancelar */ } }
        if (lista.length) {
          await Notif.schedule({
            notifications: lista.map((n) => ({
              id: n.id, title: n.title, body: n.body, channelId: CANAL, extra: n.extra,
              schedule: { at: new Date(n.at), allowWhileIdle: true }
            }))
          });
        }
        J.LS.set('avisos_ids', lista.map((n) => n.id));
        J.LS.set('avisos_ts', Date.now());
        J.LS.set('avisos_estado', `${lista.length} avisos programados`);
        return lista.length;
      } catch (err) {
        J.LS.set('avisos_estado', 'error: ' + err.message);
        return null;
      } finally {
        enCurso = null;
      }
    })();
    return enCurso;
  }

  async function probar() {
    if (!Notif) throw new Error('Los avisos suenan solo en la app del celular.');
    let p = await Notif.checkPermissions();
    if (p.display !== 'granted') p = await Notif.requestPermissions();
    if (p.display !== 'granted') throw new Error('Sin permiso de notificaciones.');
    try { await Notif.createChannel({ id: CANAL, name: 'Reuniones', importance: 5, vibration: true }); } catch (e) { /* ya existe */ }
    await Notif.schedule({ notifications: [{ id: 990001, title: 'Jarvis · prueba de aviso', body: 'Así te avisaré antes de cada reunión.', channelId: CANAL, extra: { ruta: '#agenda' }, schedule: { at: new Date(Date.now() + 60000), allowWhileIdle: true } }] });
  }

  function init() {
    if (!Notif) return;
    Notif.addListener('localNotificationActionPerformed', (a) => {
      const ruta = a && a.notification && a.notification.extra && a.notification.extra.ruta;
      if (ruta) location.hash = ruta;
    });
  }

  J.avisos = { construir: construir, sincronizar: sincronizar, probar: probar, init: init, nativo: !!Notif };
})();
