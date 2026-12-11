# Jarvis · Guía de la Fase 7 (v0.7.0) — Jarvis por voz

Qué trae:
- **Pestaña Jarvis**: orbe animado (escucha / habla), conversación, sugerencias, micrófono y caja para escribir.
- **Comandos fijos (sin IA)**, en español natural:

| Pide | Ejemplos |
|---|---|
| Agenda | "¿Qué tengo hoy?", "mi agenda de mañana", "¿qué tengo el viernes?" |
| Próxima reunión | "¿Cuál es mi próxima reunión?" |
| Horas libres | "¿Cuándo estoy libre hoy?" (entre 8:00 y 20:00) |
| Crear evento | "Agenda dentista mañana a las 4", "agenda reunión con Ana el lunes a las 10 de la mañana por 30 minutos" → pregunta antes de crear |
| Pasos | "¿Cuántos pasos llevo?", "¿cuántas calorías?" |
| Notas | "Anota que compro pan", "lee mis últimas notas" |
| Recordatorios | "Recuérdame llamar a Ana en 20 minutos", "recuérdame pagar la luz a las 4 y media" |
| Repaso | "Repasar tarjetas" |
| Enfoque | "Modo enfoque 25 minutos" (te avisa al terminar) |
| Resumen | "Resumen del día" |
| Entrenar | "Empieza la rutina", "pausa activa", "movilidad" |
| Caminata | "Inicia una caminata" (arranca sola), "termina la caminata" |
| Protección | "Activa / apaga la protección" |
| Emergencia | "Emergencia" → abre el SOS con la cuenta de 5 s (puedes cancelar) |
| Otros | "¿Qué hora es?", "ayuda" |

  "A las 4" sin decir mañana/tarde se entiende como 16:00 (de 1 a 7 → tarde). Si la hora ya pasó hoy, es mañana.
- **Voz de Jarvis** (engranaje en la pestaña Jarvis, o Ajustes › Voz de Jarvis): eliges la voz, el **tono** (más grave = más Jarvis) y la velocidad, con botón *Probar*. Se guarda en cada dispositivo (celular y PC por separado). La rutina de Entrenar usa la misma voz.

## Paso 1 · Apps Script
1. `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
2. **Implementar › Gestionar implementaciones › ✏️ › Nueva versión › Implementar** (esta vez no hace falta `setupSheets`).

## Paso 2 · Subir el código (CMD)
```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 7: Jarvis por voz"
git push
```

## Paso 3 · Celular
1. Instala **jarvis-0.7.0.apk** encima.
2. **Para tener una voz masculina** (si al elegir no ves ninguna que te guste): Ajustes del celular › Sistema › Idioma y entrada › **Salida de texto a voz** › motor *Servicios de voz de Google* › ⚙ › **Instalar datos de voz** › Español (Estados Unidos o España) › descarga y elige una voz. Luego en Jarvis › Voz de Jarvis, prueba cada una y baja el tono a ~0.80.

## Paso 4 · Pruebas

| # | Prueba | Pasa si |
|---|---|---|
| V1 | Jarvis › ⚙ › prueba voces y elige una; ajusta el tono | Al tocar *Probar* suena "Hola, Jean Paul. Soy Jarvis…" con esa voz |
| V2 | Micrófono › "¿Qué tengo hoy?" | Responde en voz y texto con tus reuniones (las de trabajo como "bloque de trabajo") |
| V3 | "¿Cuál es mi próxima reunión?" y "¿Cuándo estoy libre mañana?" | Respuestas coherentes con tu agenda |
| V4 | "Agenda prueba Jarvis mañana a las 4" › **Sí** | Pregunta antes; luego aparece en Google Calendar mañana 16:00–17:00 |
| V5 | "¿Cuántos pasos llevo?" | Igual que lo que ves en Actividad |
| V6 | "Anota que tengo que comprar pan" y luego "lee mis últimas notas" | La nota aparece en Notas y la lee |
| V7 | "Recuérdame tomar agua en 2 minutos" y cierra la app | A los 2 min llega "Jarvis · recordatorio" |
| V8 | "Modo enfoque 5 minutos" | A los 5 min llega el aviso de fin |
| V9 | "Pausa activa" | Abre la rutina con la misma voz elegida |
| V10 | "Emergencia" | Abre el SOS con la cuenta de 5 s → toca **Cancelar** (no se envía nada) |
| V11 | "Resumen del día" | Agenda + pasos + tarjetas por repasar |
| V12 | En la PC (Chrome o Edge): Jarvis › micrófono › "¿qué tengo hoy?" | Funciona igual; la voz de la PC se elige aparte |

## Qué esperar
- Sin IA: si dices algo fuera de estos comandos, responde "No te entendí". La IA se puede enchufar después sin rehacer nada.
- El micrófono en el celular usa el reconocimiento de Google (aparece su ventanita).
- Los recordatorios y el enfoque suenan en el celular; en la PC se responden pero no suenan.
