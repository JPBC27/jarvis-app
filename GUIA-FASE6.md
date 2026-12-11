# Jarvis · Guía de la Fase 6 (v0.6.0) — Entrenar, Cursos e ícono

Qué trae:
- **Ícono nuevo** de la app (anillos tipo HUD en cian con una "J"), también como favicon de la web.
- **Entrenar** (Actividad › tarjeta *Entrenar*):
  - Tu semana: Fuerza L · Mi · V, Caminata Ma · J, Movilidad S, Libre D. Los días que entrenaste salen con ✓, y la racha arriba.
  - Rutina de hoy según el día; otras rutinas para hacer cuando quieras: **Fuerza en casa** (15 min, 6 ejercicios), **Movilidad** (12 min) y **Pausa activa** (3 min).
  - **Cómo hacerlo** en cada ejercicio: dibujo de la postura, paso a paso, errores comunes, versión más fácil y más difícil, y "Escuchar a Jarvis".
  - **Rutina en curso**: serie y repeticiones, temporizador para los ejercicios de tiempo, descanso automático, vibración y voz ("Sentadilla. Serie 2 de 3…"). Si cierras la app, la rutina queda donde la dejaste.
  - Al terminar se guarda en la hoja **Entrenos** (minutos y kcal estimadas con tu peso). Sin internet, se guarda cuando vuelves a abrir Entrenar.
  - **Pausas activas**: interruptor para que Jarvis te avise L–V a las 10:00, 12:00, 15:00 y 17:00; tocar el aviso abre la pausa de 3 min.
- **Cursos recomendados** (Aprender › *Cursos recomendados para ti*): Foundational C# with Microsoft, Power BI (ruta PL-300), CS50P, Kaggle Learn y 6 Minute English. Filtros por tema, botón *Abrir* y *Agregar a mis cursos*.

Tiempo: ~10 min + pruebas.

---

## Paso 1 · Apps Script
1. `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
2. Ejecuta **`setupSheets`** (crea la hoja `Entrenos` y la clave `pausas` en Config).
3. **Implementar › Gestionar implementaciones › ✏️ › Nueva versión › Implementar**.

## Paso 2 · Subir el código (CMD)
```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 6: entrenar, cursos e icono"
git push
```

## Paso 3 · Celular
Descarga **jarvis-0.6.0.apk** (Actions › Compilar APK › la ejecución más reciente › Artifacts › jarvis-apk) e instálalo encima.
Si el ícono no cambia enseguida en tu pantalla de inicio, mantén presionado el ícono viejo › quítalo y vuelve a ponerlo desde el cajón de apps (algunos launchers guardan la imagen anterior).

## Paso 4 · Pruebas

| # | Prueba | Pasa si |
|---|---|---|
| E1 | Mira el ícono de Jarvis en el celular y la pestaña del navegador en la web | Sale el ícono nuevo (anillos cian con "J") |
| E2 | Actividad › tarjeta **Entrenar** | Ves tu semana, la rutina de hoy (o caminata / libre según el día) y las otras rutinas |
| E3 | En un ejercicio toca **Cómo** | Dibujo, paso a paso, errores y variantes; *Escuchar a Jarvis* lo lee en voz alta |
| E4 | **Pausa activa › Empezar** y hazla completa | Temporizador por ejercicio, descanso corto, voz y vibración; al final "Rutina terminada" con minutos |
| E5 | Hoja **Entrenos** | Fila con la rutina `pausa`, minutos y kcal (si pusiste tu peso) |
| E6 | Vuelve a Entrenar | Hoy aparece con ✓ y la racha sube |
| E7 | **Fuerza en casa** › haz 2 ejercicios › cierra la app desde Recientes › ábrela › Actividad › Entrenar | La tarjeta dice "en curso · 2 de 6" y *Continuar rutina* sigue donde quedaste |
| E8 | En la rutina, toca **Terminar** | Pide confirmar y guarda los ejercicios hechos |
| E9 | Modo avión › termina una rutina › quita el modo avión › abre Entrenar | Sale "Sin internet…" y luego la fila aparece en `Entrenos` |
| E10 | Prende **Recordarme pausas activas** | Mensaje de confirmación; el siguiente día hábil llega el aviso "Jarvis · pausa activa" a la hora y abre la pausa |
| E11 | Aprender › **Cursos recomendados para ti** › filtro *Inglés* › **Agregar a mis cursos** | Queda "✓ En tus cursos" y aparece en *Mis cursos* |
| E12 | Toca **Abrir** en un curso | Abre la página del curso |

## Qué esperar
- Las kcal de las rutinas son estimadas (MET × peso × minutos), igual que las de las caminatas.
- La voz usa la del celular; los comandos de voz completos llegan en la Fase 7.
- Si sientes dolor (no solo esfuerzo), detente. Si tienes una lesión o condición de salud, consulta antes con un médico.
