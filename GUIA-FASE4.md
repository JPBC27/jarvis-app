# Jarvis · Guía de la Fase 4 (v0.4.0) — Actividad

Qué trae:
- **Conteo de pasos todo el día** con el sensor del celular (cuenta aunque Jarvis esté cerrada). Jarvis guarda una lectura cada ~30 min y al reiniciar el celular, y con eso arma los pasos de cada día.
- **Health Connect**: si tu celular lo tiene y otra app guarda ahí tus pasos, Jarvis los usa primero. En Android 10 normalmente **no** está: se usa el sensor.
- **Pantalla Actividad**: anillo de pasos contra tu meta, kcal (estimadas), km, % de la meta, barras de la semana con promedio y tus caminatas.
- **Caminata con GPS**: tiempo, distancia, velocidad y precisión en vivo; puedes bloquear la pantalla. Al terminar, el servidor recalcula todo con el filtro de Brío (descarta puntos malos) y calcula kcal por velocidad (MET).
- **Inicio**: la tarjeta "Actividad de hoy" ya es real.
- Todo se guarda en tu Sheet: hojas `Actividad_Diaria` y `Caminatas` (los puntos del recorrido en `Ubicaciones`).

Tiempo: ~20 min + las pruebas de caminata.

---

## Paso 1 · Apps Script
1. `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
2. Ejecuta **`setupSheets`** (crea `Actividad_Diaria`, `Caminatas` y agrega `zancada_cm` y `meta_pasos` a Config).
3. **Implementar › Gestionar implementaciones › ✏️ › Nueva versión › Implementar**.

## Paso 2 · Subir el código (CMD)
```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 4: actividad"
git push
```

## Paso 3 · Celular
1. Descarga **jarvis-0.4.0.apk** (Actions › Compilar APK › Artifacts › jarvis-apk) e instálalo **encima**.
2. **Importante:** Ajustes del celular › Aplicaciones › Jarvis › Batería › **Sin restricciones**. Si no, Android puede saltarse las lecturas de pasos.
3. En Jarvis › Ajustes, revisa que tu **peso** esté puesto (sin peso no hay kcal).

## Paso 4 · Pruebas

| # | Prueba | Pasa si |
|---|---|---|
| P1 | Actividad › tarjeta **Activa el conteo de pasos** (o chip *Configurar*) › **Activar conteo de pasos** › acepta "Actividad física" | Dice *Permiso concedido* y *Lecturas automáticas: activas* |
| P2 | Vuelve a Actividad | El anillo muestra un número (desde ahora empieza a contar; lo de antes de activar no se ve) |
| P3 | Camina ~100 pasos contándolos › vuelve a Actividad | El anillo sube ~100 (margen ±10 %) |
| P4 | Mira la hoja `Actividad_Diaria` | Hay una fila de hoy con pasos, distancia y kcal (`kcal_origen = estimado`) |
| P5 | Cierra Jarvis por completo, camina un rato, ábrela al día siguiente | La barra de ayer tiene pasos (se armaron con las lecturas automáticas) |
| P6 | Reinicia el celular, camina un poco y abre Jarvis | Los pasos de hoy **no** se pierden ni se duplican |
| P7 | Conectar salud | Health Connect dice *No disponible* (Android 10) o, si está, *Conectar* funciona |
| C1 | Actividad › **Iniciar caminata** › Empezar › acepta ubicación (*Permitir siempre* si lo pide) | Aparece la notificación "Jarvis · caminata en curso"; el reloj corre |
| C2 | Camina 10 min **con la pantalla bloqueada** | Al desbloquear, la distancia y los puntos subieron |
| C3 | **Terminar y guardar** | Mensaje "Caminata guardada: X km · Y kcal"; aparece en la lista |
| C4 | Hoja `Caminatas` | Fila con distancia, velocidad, MET, kcal y `cortada = NO` |
| C5 | Empieza otra caminata › cierra Jarvis desde Recientes › ábrela | Vuelve sola a la caminata en **EN PAUSA**; *Continuar registrando* la retoma; *Descartar* la elimina |
| C6 | Inicio | "Actividad de hoy" muestra los mismos pasos que Actividad |
| W1 | Web de la laptop › Actividad | Ves la semana y las caminatas (sin botón de caminata) |

## Qué esperar (límites reales)
- **Los pasos cuentan desde que activas el conteo.** El sensor no guarda historial; el primer día sale parcial.
- **Calorías estimadas**: 0.5 × peso × km para el día; en caminatas, MET según velocidad × peso × horas. Son aproximadas, no de reloj.
- **Distancia del día** = pasos × zancada (70 cm por defecto, `zancada_cm` en Config). Si quieres afinarla: camina 10 pasos normales, mide en cm y divide entre 10.
- **Caminata**: no la cierres desde Recientes mientras caminas; si se cierra, queda en pausa con lo registrado hasta ahí. Si hubo un hueco de más de 10 min sin GPS, se marca **cortada**.
- Si una caminata no se pudo guardar (sin internet), queda en el celular: vuelve a tocar *Terminar y guardar* con conexión.
- La **T4** (ubicación 60 min, Ajustes › Diagnóstico) sigue lista para cuando me la pidas.
