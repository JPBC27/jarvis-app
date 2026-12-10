# Jarvis · Guía de la Fase 3 (v0.3.0) — Notas y Aprender

Qué trae:
- **Notas completas**: buscar, filtrar por etiqueta, crear (**+**), editar, borrar y **dictar** (micrófono). En el editor, el micrófono agrega lo que dictas al final del texto.
- **Aprender** (pestaña Notas › Aprender):
  - **Cursos** con progreso (barra 0–100 %), plataforma, enlace y "siguiente paso".
  - **Tarjetas** de pregunta y respuesta con etiqueta. "Guardar y otra" para cargar varias seguidas.
  - **Repaso espaciado**: cada día te muestra las que tocan. *Otra vez* la repite hoy; *Bien* la manda a 1 día, luego 3, luego cada vez más lejos; *Fácil* la aleja más rápido.
  - **Registro de tiempo de estudio**, **racha** de días y repasos del día.
- **Inicio**: la tarjeta "Seguir aprendiendo" ahora es real (curso activo, tarjetas pendientes, racha).
- **Aviso de repaso** a las 20:00 si tienes tarjetas pendientes (Ajustes › Avisos › *Recordar repaso*). Tocarlo abre el repaso.

Tiempo: ~25 min.

---

## Paso 1 · Apps Script
1. `Code.gs`: Ctrl+A → borrar → pegar el nuevo `backend\Code.gs` → **Guardar**.
2. Ejecuta **`setupSheets`** (agrega `repaso_hora` y deja la fecha de las tarjetas como texto).
3. **Implementar › Gestionar implementaciones › ✏️ › Nueva versión › Implementar**.

## Paso 2 · Subir el código (CMD)
```
cd %USERPROFILE%\Desktop\jarvis-app
git add .
git commit -m "Fase 3: notas y aprender"
git push
```

## Paso 3 · Celular
Descarga **jarvis-0.3.0.apk** (Actions › Compilar APK › Artifacts › jarvis-apk) e instálalo **encima**.

## Paso 4 · Pruebas

| # | Prueba | Pasa si |
|---|---|---|
| N1 | Notas › **+** › escribe una nota con etiquetas `#ideas #jarvis` › Guardar | Aparece en la lista con sus etiquetas y como chips arriba |
| N2 | Escribe en el buscador una palabra de esa nota | Solo quedan las notas que la contienen |
| N3 | Toca un chip de etiqueta | Filtra por esa etiqueta |
| N4 | Toca la nota › cambia el texto › Guardar | Se actualiza (y en la hoja `Notas`) |
| N5 | Botón **micrófono** de Notas › dicta una frase | Abre el editor con lo dictado › Guardar › aparece "dictada" |
| N6 | Abre una nota › **Borrar nota** | Desaparece (en la hoja queda `borrado = SI`) |
| A1 | Aprender › **+ Agregar** curso con progreso 40 % | Aparece con su barra; Inicio muestra "Seguir aprendiendo" |
| A2 | Toca el curso › mueve el progreso a 60 % › Guardar | La barra cambia |
| A3 | *Ver y crear tarjetas* › **+ Nueva tarjeta** › usa **Guardar y otra** para crear 3 | Las 3 aparecen "para repasar hoy" |
| A4 | Aprender › **Repasar** › en una pon *Otra vez* y en las demás *Bien* | La de *Otra vez* vuelve al final; al terminar: "¡Repaso terminado!" |
| A5 | Vuelve a Tarjetas | Las de *Bien* dicen "próximo repaso" mañana |
| A6 | Registra 20 min de estudio | "min hoy" sube; la racha cuenta hoy |
| A7 | Crea **una tarjeta nueva** (queda pendiente para hoy) › Ajustes › Avisos › *Recordar repaso* a 2 min de la hora actual › Guardar › cierra la app | Llega "Jarvis · repaso"; tocarlo abre el repaso |
| W2 | En la web de la laptop, crea una tarjeta | Aparece en el celular |

Después de A7, deja el recordatorio en la hora que prefieras.
