# Jarvis · Guía de la Fase 2 (v0.2.0) — Agenda completa

Qué trae:
- **Crear, editar y borrar eventos** de tu Google Calendar personal desde la app (botón **+** en Agenda; toca un evento personal para editarlo).
- **Avisos en el celular** N minutos antes de cada reunión, personal o de trabajo (por defecto 10 min), **aunque la app esté cerrada**.
- **Resumen del día** como notificación (por defecto 07:30): cuántas reuniones tienes y a qué hora es la primera.
- Ajustes › **Avisos**: minutos de anticipación, hora del resumen y botón **Probar**.

Límites que hay que saber:
- Los eventos **que se repiten** y las **invitaciones de otros** se ven, pero se editan en Google Calendar (la app te lo dice).
- Los bloques del trabajo no se editan (solo libre/ocupado).
- Los avisos se programan en el celular para los **próximos 7 días** cada vez que abres la app. Si pasas más de una semana sin abrirla, abre Jarvis una vez para renovarlos. (Desde la Fase 5, la protección de ubicación los renovará sola.)
- Si creas una reunión **desde otra app** (Google Calendar, invitación nueva), su aviso se programa la próxima vez que abras Jarvis.

Tiempo: ~25 min.

---

## Paso 1 · Apps Script
1. `Jarvis_DB` → *Extensiones › Apps Script* → `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
2. Ejecuta **`setupSheets`** (agrega las claves `aviso_min` y `resumen_hora` en `Config` y deja esa columna como texto).
3. La primera vez que crees un evento te puede pedir **permiso para modificar tu calendario**: si el registro lo pide, ejecuta cualquier función (por ejemplo `setupSheets`) y acepta.
4. **Implementar › Gestionar implementaciones › ✏️ › Nueva versión › Implementar**.

## Paso 2 · Subir el código (CMD)
```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 2: agenda completa y avisos"
git push
```
Espera los dos flujos en verde en **Actions**.

## Paso 3 · Celular — instalar ENCIMA (prueba F7)
1. Descarga el artefacto **jarvis-apk** → **jarvis-0.2.0.apk** → pásalo por WhatsApp.
2. Instálalo **sin desinstalar** la versión anterior. Debe decir *Actualizar*.
3. Abre Jarvis: **debe seguir vinculado** (no te pide token). Si es así, **F7 PASA**.

## Paso 4 · Pruebas

| # | Prueba | Pasa si |
|---|---|---|
| G1 | Agenda › **+** › crea "Prueba Jarvis" para mañana 10:00–11:00 | Aparece en la Agenda de la app **y** en tu Google Calendar |
| G2 | Toca ese evento › cambia la hora a 11:00–12:00 › Guardar | Cambia en la app y en Google Calendar |
| G3 | Toca el evento › **Borrar evento** | Desaparece de ambos |
| G4 | Toca un evento que se repite o una invitación (si tienes) | Mensaje "se edita en Google Calendar" |
| G5 | Crea un evento que empiece **dentro de 15 min** › cierra la app (deslízala) | A los ~5 min llega el aviso "empieza en 10 min" |
| G6 | Toca ese aviso | Se abre Jarvis en Agenda |
| G7 | Ajustes › Avisos › pon el resumen **2 min más tarde** que la hora actual › Guardar › cierra la app | Llega "Jarvis · tu día" a esa hora |
| G8 | Ajustes › Avisos › **Probar** › cierra la app | Llega el aviso de prueba en 1 min |
| G9 | Revisa Ajustes › Avisos › Estado | Dice "N avisos programados" y la hora |
| W1 | En la web (laptop) crea un evento | Aparece en el celular al abrir Agenda |

Después de G7, vuelve a dejar el resumen en la hora que prefieras.

## T4 (cuando quieras)
Sigue lista en *Ajustes › Diagnóstico* → **T4 Iniciar** → pantalla bloqueada 60 min caminando **sin salir de esa pantalla** → **Detener** → hoja `Ubicaciones`.
