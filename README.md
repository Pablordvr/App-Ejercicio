# Entreno (App Ejercicio)

App web instalable (PWA) para registrar entrenos, al estilo de Hevy, con cuentas de usuario y entrenador, análisis de técnica con IA en el propio móvil y seguimiento entre entrenador y cliente.

En producción: Easypanel (proyecto `entreno`, servicio `app`) en el VPS de Hostinger.

## Estructura

```
server.js        Servidor Node sin dependencias (node:sqlite): API, cuentas, sesiones y archivos estáticos
public/
  index.html     Interfaz, estilos e iconos (máscaras SVG)
  app.js         Núcleo: datos, entreno en curso, rutinas, perfil, entrenadores, router y sistema de extensiones
  programa.js    Constructor de rutinas, generador y rediseño según las guías (bloques 2, 5 y 8)
  progreso.js    Puntos, rachas, logros, resumen semanal, estancamiento, peso medio y fotos (bloque 4)
  seguimiento.js Avisos, "me molesta", comentarios, cuestionarios, privacidad y comunidad (bloques 3 y 6)
  tecnica.js     Análisis de técnica por vídeo con MediaPipe (en el dispositivo)
  cardio.js      Carrera y bici por GPS: mapa, ritmo por km, récords, GPX (bloque 7)
  ejercicios.js  Biblioteca de ejercicios (nombres de Hevy)
  imagenes.js    Fotos de ejercicios de free-exercise-db (licencia Unlicense)
  sw.js          Service worker (funciona sin conexión)
tests/           Pruebas de extremo a extremo con Playwright
odd/tasks/       Un documento por cada cambio grande (requisitos, tareas y registro)
MEMORIA.md       Decisiones y trampas que no se ven en el código
.claude/         Subagente verificador y archivos que Claude Code no puede abrir (.env, claves)
Dockerfile       Imagen completa (node:24-alpine)
```

## Ejecutar en local

```bash
DATA_DIR=./data PORT=8790 node server.js
# abre http://localhost:8790 — la primera cuenta que se registra es la de administrador
```

Requiere Node 22.13 o superior (por `node:sqlite`). No hay que instalar nada.
Variables: `PORT` (80), `DATA_DIR` (`/data`), `PUBLIC_DIR` (`./public`). No hay secretos ni claves que configurar.

## Pruebas

```bash
pip install playwright && playwright install chromium
sh tests/run.sh          # todas; un servidor con base de datos vacía para cada una
sh tests/run.sh guias    # solo una (o varias, separadas por espacios)
```

Termina con error si alguna falla. Cómo se trabaja en el proyecto (tamaño, pruebas primero, riesgo): `CLAUDE.md`, «Forma de trabajar».

- `t10` a `t13`: cuentas e invitaciones, rutinas de entrenador, entreno (RIR, récords, kg/lb) y los bloques 2 a 6.
- `sec3`, `sec4`: XSS entre cuentas, límites de login y sesiones.
- `sec5`: URLs y cuerpos mal formados, cabeceras, límites de registro e invitación, contraseña mínima.
- `cardio`: grabación por GPS con posiciones simuladas, parciales, mapa, guardado y GPX.
- `registro`: un solo link para entrar y para crear cuenta, y el interruptor del administrador.
- `pendientes`: los ejercicios que te dejas se mueven al día correcto del programa y desaparecen al hacerlos.
- `guias`: series directas e indirectas, rangos por nivel y rediseño automático de una rutina.
- `sec6`: dos cuentas en el mismo dispositivo no comparten nada en memoria.

## Despliegue en Easypanel

El volumen `datos` está montado en `/data`: ahí vive `entreno.db` (cuentas, datos, avisos, fotos) y no se pierde al redesplegar.
Con este `Dockerfile` se puede desplegar el repositorio directamente si se conecta GitHub en Easypanel (Ajustes → GitHub, con un token de acceso).

## Cómo se amplía

`app.js` expone `window.App` y un registro de extensiones (`App.EXT`): rutas nuevas (`EXT.routes`), acciones de botones (`EXT.actions`),
huecos en pantallas (`EXT.hooks`, por ejemplo `inicioTop`, `editorTop`, `activeItem`, `clienteTab`), opciones del menú de ejercicio
(`EXT.exMenu`) y funciones al terminar un entreno (`EXT.onFinish`). Los módulos `programa.js`, `progreso.js` y `seguimiento.js` usan solo esa API.

## Seguridad

- Contraseñas con scrypt (mínimo 8 caracteres); sesiones con caducidad de 180 días; cambiar la contraseña cierra las demás sesiones.
- Límite de 10 intentos cada 10 minutos por IP real (detrás del proxy) y por email: login, registro, códigos de invitación y cambio de contraseña.
- CSP estricta (solo scripts propios y MediaPipe), `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, HSTS, `Permissions-Policy`.
- Todo lo que pasa de una cuenta a otra (entrenador ↔ usuario, amigos) se limpia en el servidor y se escapa en el cliente.
- El usuario decide qué ve su entrenador (historial, medidas, técnica, fotos); el servidor lo aplica.

A tener en cuenta:

- **El registro está abierto por defecto:** con el link de la app, cualquiera que lo tenga puede crear cuenta (siempre como usuario, nunca como entrenador).
  El administrador lo cierra desde Entrenadores › Invitar amigos; con él cerrado hace falta link de invitación. Para entrar como entrenador siempre hace falta ese link.
- **La primera cuenta que se registra es la de administrador.** Si alguna vez se despliega con el volumen `/data` vacío, regístrate tú antes de compartir el enlace.
- Un entrenador puede asignarse cualquier usuario (decisión actual); el usuario lo limita con sus ajustes de privacidad.
- El token de sesión se guarda en `localStorage`: la protección frente a su robo es la CSP y el escapado de todo el contenido.

## Rutinas según las guías

`programa.js` lleva en `GUIA` las series semanales por músculo y nivel, el rango de repeticiones y la
frecuencia que recomienda la *Guía de entrenamiento* de Ángel7Real (2019); los RIR y descansos salen
del mesociclo de Eneko. Son solo los números, no el texto de las guías, que son material de pago.

`volumen()` cuenta las series separando el **trabajo directo** (el músculo es el principal del
ejercicio) del **indirecto** (aparece como secundario en un multiarticular), y suma el indirecto a la
mitad. Es lo que permite decir lo que dicen las guías: con muchos remos hacen falta menos curls, y con
muchos press menos tríceps. `validate()` compara ese total con el rango del nivel, `fitVolume()` sube o
baja series hasta cuadrarlo y `redesign()` arregla una rutina que ya existe sin tocar el original hasta
que se acepta.

## Mapas

El mapa se dibuja en un `<canvas>` propio (sin librerías) con teselas de CARTO sobre datos de
OpenStreetMap, que es gratis para un uso como este y hay que atribuir: la atribución va pintada
en la esquina del mapa. Si las teselas no cargan, se sigue viendo el recorrido sobre fondo oscuro.
Los dominios están permitidos en la CSP (`img-src`), así que al cambiar de proveedor hay que tocar
también `CSP` en `server.js`.

El recorrido se guarda como polilínea codificada (unos 3 KB por salida), dentro de los datos del
usuario: funciona sin conexión y se sincroniza como todo lo demás.

Ver `PENDIENTE.md` para lo que falta.
