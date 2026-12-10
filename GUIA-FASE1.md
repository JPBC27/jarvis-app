# Jarvis · Guía de la Fase 1 (v0.1.0)

Qué trae esta versión:
- **App real**: Vincular, Inicio, Agenda (7 días, tus dos calendarios), Notas (lista + nota rápida), Ajustes y una pantalla de SOS provisional con los números de emergencia.
- **Tokens por dispositivo** (uno para el celular, otro para la web), revocables.
- **Firma fija del APK**: desde ahora las actualizaciones se instalan encima, sin desinstalar.
- **Web de escritorio** en `https://jpbc27.github.io/jarvis-app/`.
- El **diagnóstico de la Fase 0** sigue en *Ajustes › Diagnóstico* (para la T4 de mañana).

Tiempo: ~30 min.

---

## Paso 1 · GitHub — firma y web (una sola vez)

En tu escritorio hay una carpeta nueva **`jarvis-firma`** (fuera del repo, nunca la subas a GitHub).

1. En github.com → `jarvis-app` → **Settings › Secrets and variables › Actions › New repository secret**. Crea dos:
   - Nombre `JARVIS_KEYSTORE_BASE64` → valor: **todo** el contenido de `jarvis-firma\keystore-base64.txt` (ábrelo con el Bloc de notas, Ctrl+A, Ctrl+C).
   - Nombre `JARVIS_KEYSTORE_PASSWORD` → valor: la contraseña que está en `jarvis-firma\LEEME-FIRMA.txt`.
2. **Settings › Pages** → en *Build and deployment*, *Source*: **GitHub Actions**.
3. Guarda una copia de la carpeta `jarvis-firma` en un lugar seguro (por ejemplo, tu Google Drive personal). Si se pierde, la app no se podrá actualizar sin desinstalarla.

## Paso 2 · Subir el código (CMD)

```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 1: app base, tokens por dispositivo y firma"
git push
```

En **Actions** corren dos flujos: **Compilar APK** (~5 min) y **Publicar web** (~1 min). Los dos deben salir en verde. Si alguno sale rojo, pásame las últimas líneas del log.

## Paso 3 · Apps Script (cuenta personal)

1. Abre `Jarvis_DB` → *Extensiones › Apps Script*.
2. En `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
3. Ejecuta, una por una (lista de funciones arriba → *Ejecutar*):
   - **`setupSheets`** → crea las hojas nuevas (Config, Dispositivos, Notas, …) y convierte tu token de la Fase 0 en un dispositivo.
   - **`crearTokenCelular`** → te llega a Gmail el token del celular.
   - **`crearTokenWeb`** → te llega el token de la web.
4. **Implementar › Gestionar implementaciones › ✏️** → *Versión*: **Nueva versión** → *Implementar*. (Acceso sigue en **Cualquier usuario**; la URL no cambia.)

## Paso 4 · Celular

1. **Desinstala la app Jarvis de diagnóstico** (mantén pulsado el ícono → Desinstalar). Es necesario solo esta vez: la nueva tiene otra firma.
2. GitHub → Actions → **Compilar APK** (el verde más reciente) → *Artifacts* → **jarvis-apk** → descomprime → **jarvis-0.1.0.apk** → pásalo por WhatsApp como documento → instálalo.
3. Abre Jarvis → pantalla **Vincular** → pega el token del correo *"Jarvis · token para Android JP"* → **Vincular**.
4. Batería: *Ajustes del celular › Aplicaciones › Jarvis › Batería* → **Sin restricciones** (se pierde al desinstalar).

## Paso 5 · Web (laptop)

Abre **https://jpbc27.github.io/jarvis-app/** → pega el token de *"Jarvis · token para Web escritorio"* → **Vincular**.

## Paso 6 · Probar

| # | Prueba | Pasa si |
|---|---|---|
| F1 | Inicio | Muestra tu próxima reunión (las del trabajo como "Ocupado · trabajo") y cuántas tienes hoy |
| F2 | Agenda | Los 7 días cambian al tocarlos; filtros Trabajo / Personal; huecos libres entre reuniones |
| F3 | Nota rápida | Guardas una en Inicio → aparece en Notas y en la hoja `Notas` |
| F4 | Ajustes | Peso, meta y contactos se guardan (hojas `Config` y `Contactos_SOS`) y siguen ahí al volver |
| F5 | Dispositivos | En Ajustes aparecen el celular y la web; "este dispositivo" marca el correcto |
| F6 | Web y celular | Lo que guardas en uno se ve en el otro |
| F7 | Actualización | (Próxima versión) se instala encima sin desinstalar |

**Limpieza:** cuando todo funcione, en la hoja `Dispositivos` pon `activo = NO` en *"Celular (token Fase 0)"* (ya no se usa).

## Paso 7 · T4 (mañana)

*Ajustes › Diagnóstico (Fase 0)* (la URL y el token ya vienen llenos) → **T4 Iniciar** → bloquea la pantalla y camina 60 min **sin salir de esa pantalla** → **Detener** → revisa la hoja `Ubicaciones`.
