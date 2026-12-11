# Jarvis · Guía de la Fase 5 (v0.5.0) — Seguridad

Qué trae:
- **Protección de ubicación** (Ajustes › Seguridad › Protección): la prendes y apagas tú. Mientras está prendida, guarda un punto cada ~50 m de movimiento **aunque cierres Jarvis desde Recientes**: Android envía cada punto directo a tu Sheet. Si no hay señal, el punto queda en un archivo del celular y se sube al abrir Jarvis.
- **Token de ubicación** aparte: solo sirve para guardar puntos (no lee nada). Se crea solo al prender la protección; si revocas el celular, cae con él.
- **SOS real** (botón SOS de Inicio):
  - Mantén presionado 2 s → cuenta de 5 s con *Cancelar* → toma tu ubicación (máx. 15 s) y tu batería.
  - **Correo automático** a tus contactos con mapa, enlace de **seguimiento en vivo** y batería.
  - Comparte tu ubicación cada ~30 s hasta que lo cierres.
  - Pantalla activa: llamar al 105, llamar / WhatsApp / SMS a tu contacto principal (con el enlace ya escrito), **Estoy bien** (mantener 2 s) y *Fue una falsa alarma*. Al cerrar, tus contactos reciben otro correo y el enlace vence en 24 h.
  - **Sin internet:** queda pendiente, el SMS pasa primero y se reintenta cada 15 s.
  - Si un SOS sigue activo 6 h sin ubicación, te llega un correo.
- **Página de seguimiento** (la que abren tus contactos): mapa con tu recorrido, hora de la última ubicación, batería, "Abrir en Google Maps" y "Llamar al 105". Se actualiza cada minuto.
- **Mapa del día** (Ajustes › Seguridad › Mapa del día, también en la web): recorrido por fecha; azul = protección, verde = caminata, rojo = SOS.
- **Limpieza automática** cada día a las 03:00: se borran los puntos de más de 30 días, salvo los de un SOS.
- La caminata ahora convive con la protección y con el SOS (un solo GPS).

Tiempo: ~20 min + pruebas.

---

## Paso 1 · Apps Script
1. `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
2. Ejecuta **`setupSheets`**. La primera vez pedirá **permisos nuevos** (disparadores y página web): *Revisar permisos › tu cuenta › Avanzado › Ir a Jarvis › Permitir*. Esto crea los disparadores `limpiarUbicaciones` (diario) y `vencerSOS` (cada hora); los ves en el reloj ⏰ de la izquierda.
3. **Implementar › Gestionar implementaciones › ✏️ › Nueva versión › Implementar** (la URL no cambia).

## Paso 2 · Subir el código (CMD)
```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 5: seguridad"
git push
```

## Paso 3 · Celular
1. Instala **jarvis-0.5.0.apk** encima.
2. Revisa en Ajustes de Jarvis que tu contacto principal tenga **correo y celular** (51XXXXXXXXX).

## Paso 4 · Pruebas

Avísale antes a tu contacto que vas a hacer una prueba de SOS.

| # | Prueba | Pasa si |
|---|---|---|
| S1 | Ajustes › Seguridad › Protección › **Entiendo, prender protección** | Aparece la notificación "Jarvis · protección activa" |
| S2 | En la misma pantalla › **Abrir permisos de Jarvis** › Ubicación › **Permitir todo el tiempo** | Queda marcado "todo el tiempo" |
| S3 | Muévete 15 min con la app abierta en segundo plano | En la hoja `Ubicaciones` aparecen filas `origen = fondo` mientras te mueves |
| S4 | **Cierra Jarvis desde Recientes** y muévete 20 min | Siguen llegando filas a `Ubicaciones` (la notificación sigue visible) |
| S5 | Modo avión 5 min mientras caminas › quítalo › abre Jarvis › Protección › **Subir ahora** | "N puntos recuperados" y no se duplican filas |
| S6 | Ajustes › Seguridad › **Mapa del día** (celular y laptop) | Ves tu recorrido de hoy; ‹ › cambia de día |
| S7 | Botón **SOS** › mantén 1 s y suelta | No pasa nada (hace falta mantener 2 s) |
| S8 | SOS › mantén 2 s › **Cancelar** en la cuenta | No se envía nada |
| S9 | SOS › mantén 2 s › deja terminar la cuenta | Pantalla roja "SOS ACTIVO"; tu contacto recibe el correo con mapa y enlace; notificación "Jarvis · SOS activo" |
| S10 | Tu contacto abre el **enlace de seguimiento** | Ve el mapa con tu punto; al caminar 2 min y esperar 1 min, el recorrido avanza |
| S11 | Toca **WhatsApp a …** y **Enviar SMS a …** | Se abren con el mensaje y el enlace ya escritos (no los envíes si no quieres) |
| S12 | Inicio | Banner rojo "SOS ACTIVO" |
| S13 | SOS › **mantén "Estoy bien" 2 s** | Tu contacto recibe "Está bien · cerró la alerta"; vuelve la notificación de protección (o se apaga si estaba apagada) |
| S14 | Modo avión › SOS › mantén 2 s › espera la cuenta | Dice "Sin conexión", el primer botón es SMS. Quita el modo avión sin salir de la pantalla: en ≤ 15 s pasa a "SOS ACTIVO" y llega el correo. Ciérralo con *Fue una falsa alarma* |
| S15 | Protección prendida › Actividad › Iniciar caminata › termina | La caminata se guarda y la notificación vuelve a "protección activa" |
| S16 | Protección › **Apagar protección** | Desaparece la notificación |

## Qué esperar (límites reales)
- **Quieto no guarda puntos**: es a propósito (batería). En el mapa verás huecos cuando no te moviste.
- **Si reinicias el celular**, abre Jarvis una vez para que la protección vuelva a arrancar.
- **WhatsApp y SMS** se abren listos, pero el envío final lo tocas tú (Android no deja a una app enviarlos sola). El **correo** sí sale solo.
- La prueba **T4** del diagnóstico usa el mismo GPS: apaga la protección antes de usarla.
- La página de seguimiento usa OpenStreetMap; es pública solo para quien tenga el enlace, y vence 24 h después de cerrar el SOS.
- Jarvis complementa a los servicios de emergencia; no los reemplaza.
