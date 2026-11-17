# Entreno (App Ejercicio)

PWA de entrenamiento tipo Hevy. Responde siempre en español, de forma clara y concisa.

## Mapa rápido

- `server.js`: servidor Node sin dependencias (`node:sqlite`). API en `/api/*` y archivos de `public/`.
- `public/index.html`: todos los estilos (bloque `<style>`), iconos y esqueleto de la página.
- `public/app.js`: núcleo y la mayoría de pantallas. `programa.js`, `progreso.js`, `seguimiento.js`, `tecnica.js` y `cardio.js` son módulos que se enganchan con `App.on(...)`, `App.EXT.routes` y `App.EXT.actions`.
- `DISENO.md`: guía del diseño (colores, componentes, iconos, qué función pinta cada pantalla). **Léela antes de tocar la interfaz.**
- `README.md`: cómo ejecutar, probar y desplegar. `PENDIENTE.md`: lo que falta.

## Comandos

```bash
DATA_DIR=./data PORT=8790 node server.js   # arrancar en local
sh tests/run.sh                            # todas las pruebas (Playwright)
node --check server.js public/app.js       # comprobación rápida de sintaxis
```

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
- Pasar las pruebas antes de dar un cambio por terminado.

## Despliegue

Easypanel, proyecto `entreno`, servicio `app` (Dockerfile del repositorio; datos en el volumen `/data`). No tocar los proyectos `reservas` ni `tracker`.
