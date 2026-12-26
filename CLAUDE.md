# Entreno (App Ejercicio)

PWA de entrenamiento tipo Hevy. Responde siempre en español, de forma clara y concisa.

## Mapa rápido

- `server.js`: servidor Node sin dependencias (`node:sqlite`). API en `/api/*` y archivos de `public/`.
- `public/index.html`: todos los estilos (bloque `<style>`), iconos y esqueleto de la página.
- `public/app.js`: núcleo y la mayoría de pantallas. `programa.js`, `progreso.js`, `seguimiento.js`, `tecnica.js` y `cardio.js` son módulos que se enganchan con `App.on(...)`, `App.EXT.routes` y `App.EXT.actions`.
- `DISENO.md`: guía del diseño (colores, componentes, iconos, qué función pinta cada pantalla). **Léela antes de tocar la interfaz.**
- `README.md`: cómo ejecutar, probar y desplegar. `PENDIENTE.md`: lo que falta.
- `MEMORIA.md`: decisiones y trampas ya descubiertas. `odd/tasks/`: un documento por cada cambio grande.

## Comandos

```bash
DATA_DIR=./data PORT=8790 node server.js   # arrancar en local
sh tests/run.sh guias cardio               # solo las pruebas de lo que has tocado
sh tests/run.sh                            # todas las pruebas (Playwright); termina con error si algo falla
node --check server.js public/app.js       # comprobación rápida de sintaxis
```

## Forma de trabajar

Adaptada de [gentle-ai](https://github.com/Gentleman-Programming/gentle-ai) (Organic Driven Development, licencia MIT).

1. **Autorización.** Preguntar, analizar, revisar o comparar no autoriza a cambiar archivos. Si no está claro que se pida un cambio, una pregunta y esperar.
2. **Mirar antes de preguntar.** Leer el código que toca, `MEMORIA.md` y, si hay algo a medias, su documento en `odd/tasks/`. Preguntar solo si la respuesta cambia el alcance, los datos guardados, la seguridad, el coste o lo que se entrega, y todo junto. Lo demás se decide y se cuenta al final.
3. **Tamaño.** No lo decide el número de archivos.
   - **Pequeño:** se sabe qué cambiar y otra sesión podría terminarlo solo con la petición y el `git diff`. Se hace directamente, sin documento. Si toca la lista de riesgo, además se verifica (punto 7).
   - **Grande:** con eso no bastaría (varias sesiones, espera a algo de fuera, entregas separadas o demasiados requisitos para recordarlos). Antes de tocar código, crear `odd/tasks/<nombre>.md` copiando `odd/tasks/_plantilla.md`, con la petición palabra por palabra, y decirlo en una línea. Para retomarlo: leer el documento y seguir por la primera tarea sin marcar.
4. **Prueba primero.** Por cada regla pedida, una prueba en `tests/` que falle antes del cambio y pase después, usando la app o la API como lo haría una persona. Si es un fallo, reproducirlo antes de arreglarlo. En textos, estilos y documentación basta con mirarlo (captura en móvil si es interfaz).
5. **Subagentes, solo con un motivo:** partes independientes de varios minutos cada una, una exploración de más de unas 5 búsquedas seguidas, o la verificación del punto 7. Nunca por tamaño; en la duda, sin ellos. Se les da la ruta del documento y su tarea, o la petición literal; nunca un resumen.
6. **Comprobar.** Las pruebas de lo tocado y, al final, la suite entera una vez (tarda unos minutos; no hace falta pasarla antes de empezar). No decir que algo funciona sin haberlo visto.
7. **Riesgo.** Todo cambio de código se cierra con `Riesgo: ninguno` o `Riesgo: N (motivo)`:
   1. Datos que no se recuperan: tablas de `entreno.db`, forma de los datos guardados del usuario (`db`), borrar o migrar.
   2. Seguridad: sesiones, contraseñas, invitaciones, roles, `clean()`, `shareOf()`, `esc()`, CSP.
   3. Algo que usa más gente o más código y no se pidió cambiar: rutas de `/api`, `App.EXT`, `volumen()`, funciones compartidas, formato GPX.
   4. Simultaneidad: dos dispositivos con la misma cuenta, sincronización, temporizadores.
   5. Despliegue: `Dockerfile`, variables, volumen `/data`, estrategia de `sw.js` (subir `CACHE` no cuenta).
   6. Ninguna prueba detectaría que se ha roto.

   Si hay riesgo, el subagente `verificador` lo comprueba aparte antes de darlo por terminado. Se corrige lo que encuentre y se vuelve a comprobar solo eso, una vez; si sigue mal, decirlo y preguntar.
8. **Cerrar.** Decir qué ha cambiado, qué se ha visto funcionar, qué no se ha podido comprobar y la línea de riesgo. Si ha salido una decisión o una trampa que otra sesión necesitará, apuntarla en `MEMORIA.md`.

## Reglas

- Sin frameworks, sin build y sin dependencias npm en la app.
- Escapar con `esc()` todo dato que se meta en HTML. Nada de `onclick` ni scripts en línea (los bloquea la CSP): usar `data-a="accion"`.
- Los pesos se guardan siempre en kg; se convierten al mostrar (`fW`, `toU`, `fromU`). Las distancias de cardio, en metros.
- El volumen se cuenta con `volumen()`: series directas + la mitad de las indirectas, contra la tabla `GUIA` (series semanales por músculo y nivel). No volver al conteo plano.
- El menú inferior flota sobre el contenido: cualquier pantalla nueva necesita el hueco de abajo que ya da `main` (no quitarlo).
- Al cambiar algo de `public/`, subir el número de `CACHE` en `public/sw.js`.
- Lo que una cuenta enseña a otra pasa por `clean()` en el servidor y respeta los ajustes de privacidad (`shareOf`).
- Los módulos se enganchan al entreno con `EXT.onStart` (ejercicios al empezar) y `EXT.onFinishAsk` (preguntar al terminar); `db.pending` guarda los ejercicios movidos a otro día.
- Con el registro abierto (`meta.open`, por defecto sí), el link de la app sirve para entrar y para crear cuenta; el rol entrenador solo se da por link de invitación.
- El repositorio es público: nada personal, ni claves, ni datos de usuarios en el código, las pruebas, `MEMORIA.md` u `odd/tasks/`.

## Despliegue

Easypanel, proyecto `entreno`, servicio `app` (Dockerfile del repositorio; datos en el volumen `/data`). No tocar los proyectos `reservas` ni `tracker`.
