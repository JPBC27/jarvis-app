# Jarvis · Guía de la Fase 0

Objetivo: comprobar en tu celular que lo difícil funciona **antes** de construir la app completa.
Tiempo total: ~2 h (1 h es la prueba de ubicación caminando).

| # | Prueba | Pasa si |
|---|---|---|
| T1 | La app se instala | Abre y muestra tu celular y versión de Android |
| T2 | Sensor de pasos | 100 pasos reales ≈ 85–115 en la app |
| T3 | Health Connect | Disponible o "no disponible" (en Android 10 lo esperado es "no disponible") |
| T4 | Ubicación con pantalla apagada, 60 min | Puntos en la hoja `Ubicaciones` repartidos en toda la hora |
| T5 | Voz | Entiende "qué tengo hoy" y responde hablando |
| T6 | Notificación con la app cerrada | Llega a los 2 minutos |
| T7 | Power Automate (Outlook) | Eventos en la hoja `Outlook_Raw` |
| T8 | Correo SOS de prueba | Llega, y el enlace del mapa abre tu ubicación |

---

## Paso 1 · GitHub — subir la carpeta (CMD en tu laptop)

1. En **github.com** (tu usuario `JPBC27`): *New repository* → nombre `jarvis-app` → **Public** → sin README → *Create*.
2. En **CMD**:

```
cd %USERPROFILE%\Desktop\jarvis-app
git init
git add .
git commit -m "Fase 0: diagnostico"
git branch -M main
git remote add origin https://github.com/JPBC27/jarvis-app.git
git push -u origin main
```

3. En GitHub, pestaña **Actions**: el flujo *Compilar APK (Fase 0)* arranca solo. Tarda ~8–12 min.
   - Verde ✔ → sigue al paso 2.
   - Rojo ✖ → abre el paso que falló, copia las últimas ~40 líneas del log y pásamelas.

## Paso 2 · Google Sheets + Apps Script (cuenta personal `jeanpaulbenitescoico@gmail.com`)

1. En **Google Sheets** crea una hoja nueva llamada **`Jarvis_DB`**.
2. *Extensiones › Apps Script*. Borra lo que haya en `Code.gs` y pega el contenido de `backend\Code.gs`. Guarda.
3. Arriba elige la función **`setupFase0`** → *Ejecutar* → acepta los permisos (Sheets y enviar correo).
   Te llega a Gmail el correo **"Jarvis · token de la Fase 0"**.
4. *Implementar › Nueva implementación* → tipo **Aplicación web** →
   *Ejecutar como:* **Yo** · *Quién tiene acceso:* **Cualquier usuario** → *Implementar*. Copia la URL que termina en **/exec**.
5. En la hoja **`Contactos_SOS`** pon **un contacto de prueba** que sepa que le llegará un correo de prueba
   (nombre · correo · celular `51XXXXXXXXX` · principal `SI` · activo `SI`). Si la dejas vacía, la prueba solo te llega a ti.

## Paso 3 · Celular — instalar la app

1. En el celular, entra a **github.com** con tu cuenta → `jarvis-app` → **Actions** → la última ejecución verde →
   abajo, en *Artifacts*, descarga **jarvis-fase0-apk** (es un .zip).
   *(Alternativa: descárgalo en la laptop y mándatelo por WhatsApp o Drive.)*
2. Abre el .zip con *Archivos* y toca **jarvis-fase0.apk**. Si pide permiso para "instalar apps desconocidas", dáselo al navegador/Archivos.
   Play Protect puede avisar que es una app desconocida: es la tuya, *Instalar de todas formas*.
3. **Batería:** *Ajustes › Aplicaciones › Jarvis › Batería* → **Sin restricciones** (el nombre cambia según la marca). Sin esto, T4 puede fallar.

## Paso 4 · App — conectar

1. Abre **Jarvis**. En *Conexión* pega la **URL /exec** y el **token** (cópialo del correo en el Gmail del celular).
2. *Guardar* → *Probar conexión* → debe decir **PASA**.

## Paso 5 · App — pruebas (en este orden)

- **T1** → *Ver datos del celular*.
- **T2** → *Dar permiso* (actividad física) → *Leer ahora* → camina **100 pasos contándolos** → *Leer ahora* otra vez.
- **T3** → *Revisar y leer pasos de hoy*. Si sale "no disponible", está bien.
- **T5** → *Hablar* → di **"qué tengo hoy"**.
- **T6** → *Programar aviso* → **cierra la app** (deslízala fuera de recientes) → espera 2 min.
- **T8** → *Enviar prueba SOS* → revisa que llegue el correo y que el enlace del mapa abra bien.
- **T4** (al final, toma 1 h) → *Iniciar* → acepta ubicación **"Permitir solo con la app en uso"** está bien → **bloquea la pantalla** y sal a moverte 60 min →
  vuelve, abre la app, *Detener*. En el Sheet, hoja **`Ubicaciones`**: debe haber puntos repartidos durante toda la hora.
  Mientras corre, verás la notificación fija **"Jarvis · protección activa"**: es normal y obligatoria.

Todos los resultados quedan además en la hoja **`Fase0_Log`**.

## Paso 6 · Power Automate — T7 (cuenta corporativa)

> Antes: confirma que la empresa permite copiar tu calendario corporativo a tu cuenta personal.

En **make.powerautomate.com** → *Crear › Flujo de nube programado* → nombre `Jarvis – Outlook a Sheet` → cada **30 minutos**.

1. **Inicializar variable** · Nombre `runId` · Tipo Cadena · Valor (expresión): `formatDateTime(utcNow(),'yyyyMMddHHmmss')`
2. **Office 365 Outlook › Obtener vista de calendario de eventos (V3)**
   - Calendario: *Calendario*
   - Hora de inicio (expresión): `addDays(utcNow(),-1)`
   - Hora de finalización (expresión): `addDays(utcNow(),14)`
3. **Aplicar a cada** (`value` del paso 2) → dentro: **Google Sheets › Insertar fila**
   - Inicia sesión con tu Google **personal** → archivo `Jarvis_DB` → hoja `Outlook_Raw`
   - run_id = `runId` · evento_id = *Id* · inicio = *Start* · fin = *End* · asunto = *Subject* ·
     ubicacion = *Location* · enlace = *Web link* · todo_el_dia = *Is all day* · cancelado = *Is cancelled*
4. Fuera del bucle: **Google Sheets › Insertar fila** (marcador)
   - run_id = `runId` · evento_id = `__FIN__` · cantidad (expresión): `length(body('Obtener_vista_de_calendario_de_eventos_(V3)')?['value'])`
     *(si el nombre del paso 2 es distinto, usa el contenido dinámico en vez de escribirlo)*
5. *Guardar* → *Probar › Manualmente*.

Resultado:
- **Corre bien** → en Apps Script ejecuta **`revisarOutlook()`** y mira el registro: debe decir **T7 PASA**.
- **Error de "directiva de datos" / DLP al guardar** → la empresa bloquea el conector de Google. Avísame y armamos la **opción B** (correo a tu Gmail).

## Paso 7 · Avisarme

Pégame el contenido de la hoja **`Fase0_Log`** (o dime PASA/FALLA por prueba) y lo que dijo `revisarOutlook()`.
Con eso cierro la Fase 0 y arranco la app completa.

---

### Qué hay en esta carpeta
| Ruta | Qué es |
|---|---|
| `web/` | La pantalla de diagnóstico (HTML + JS) |
| `android/` | Proyecto Android de Capacitor + plugin propio de pasos (`StepCounterPlugin.java`) |
| `backend/Code.gs` | Backend de Apps Script para pegar en tu Sheet |
| `.github/workflows/android.yml` | Compila el APK en GitHub (no necesitas instalar nada) |
| `package.json` · `capacitor.config.json` | Configuración del proyecto |
