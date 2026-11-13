# Entreno (App Ejercicio)

App web instalable (PWA) para registrar entrenos, al estilo de Hevy, con cuentas de usuario y entrenador, análisis de técnica con IA en el propio móvil y seguimiento entre entrenador y cliente.

En producción: Easypanel (proyecto `entreno`, servicio `app`) en el VPS de Hostinger.

## Estructura

```
server.js        Servidor Node sin dependencias (node:sqlite): API, cuentas, sesiones y archivos estáticos
public/
  index.html     Interfaz, estilos e iconos (máscaras SVG)
  app.js         Núcleo: datos, entreno en curso, rutinas, perfil, entrenadores, router y sistema de extensiones
  programa.js    Constructor de rutinas y rutinas inteligentes (bloques 2 y 5)
  progreso.js    Puntos, rachas, logros, resumen semanal, estancamiento, peso medio y fotos (bloque 4)
  seguimiento.js Avisos, "me molesta", comentarios, cuestionarios, privacidad y comunidad (bloques 3 y 6)
  tecnica.js     Análisis de técnica por vídeo con MediaPipe (en el dispositivo)
  ejercicios.js  Biblioteca de ejercicios (nombres de Hevy)
  imagenes.js    Fotos de ejercicios de free-exercise-db (licencia Unlicense)
  sw.js          Service worker (funciona sin conexión)
tests/           Pruebas de extremo a extremo con Playwright
Dockerfile       Imagen completa (node:24-alpine)
```

## Ejecutar en local

```bash
DATA_DIR=./data PORT=8790 node server.js
# abre http://localhost:8790 — la primera cuenta que se registra es la de administrador
```

Requiere Node 22.13 o superior (por `node:sqlite`). No hay que instalar nada.

## Pruebas

```bash
pip install playwright && playwright install chromium
# con el servidor arrancado en el puerto 8790 y una carpeta de datos vacía:
python3 tests/t13.py   # flujo completo de los bloques 2 a 6
python3 tests/t12.py   # entreno: RIR, volumen, récords, calculadoras, kg/lb
python3 tests/t10.py   # cuentas, roles e invitaciones
# sec3.py y sec4.py prueban la seguridad (XSS, límites de login, sesiones) en el puerto 8791
```

## Despliegue en Easypanel

El volumen `datos` está montado en `/data`: ahí vive `entreno.db` (cuentas, datos, avisos, fotos) y no se pierde al redesplegar.
Con este `Dockerfile` se puede desplegar el repositorio directamente si se conecta GitHub en Easypanel (Ajustes → GitHub, con un token de acceso).

## Cómo se amplía

`app.js` expone `window.App` y un registro de extensiones (`App.EXT`): rutas nuevas (`EXT.routes`), acciones de botones (`EXT.actions`),
huecos en pantallas (`EXT.hooks`, por ejemplo `inicioTop`, `editorTop`, `activeItem`, `clienteTab`), opciones del menú de ejercicio
(`EXT.exMenu`) y funciones al terminar un entreno (`EXT.onFinish`). Los módulos `programa.js`, `progreso.js` y `seguimiento.js` usan solo esa API.

## Seguridad

- Contraseñas con scrypt; sesiones con caducidad de 180 días; cambiar la contraseña cierra las demás sesiones.
- Límite de intentos de login por IP real (detrás del proxy) y por email.
- CSP estricta, `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, HSTS.
- Todo lo que pasa de una cuenta a otra (entrenador ↔ usuario, amigos) se limpia en el servidor y se escapa en el cliente.
- El usuario decide qué ve su entrenador (historial, medidas, técnica, fotos); el servidor lo aplica.

Ver `PENDIENTE.md` para lo que falta.
