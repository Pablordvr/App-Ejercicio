# Diseño de la interfaz de Entreno

Guía para cambiar el aspecto de la app. Todo el diseño está en dos sitios:

- **`public/index.html`**: los estilos (bloque `<style>`), los iconos y el esqueleto fijo (cabecera, menús, barras flotantes).
- **Los `.js` de `public/`**: cada pantalla se pinta con plantillas de texto HTML que usan las clases de `index.html`.

No hay framework, ni build, ni archivos CSS aparte. Un cambio en `index.html` o en un `.js` se ve al recargar.

## 1. Tokens (variables CSS)

Definidos en `:root`, primera línea del `<style>`. Cambiar uno cambia toda la app.

Estilo: **negro puro + acento lima + cristal** (tarjetas translúcidas con desenfoque, botones píldora, menú flotante). Un brillo lima/menta fijo en el fondo (`body::before`).

| Variable | Valor | Uso |
|---|---|---|
| `--bg` | `#000` | Fondo de la página |
| `--card` | `rgba(255,255,255,.055)` | Tarjetas de cristal (con `backdrop-filter`) |
| `--card2` | `rgba(255,255,255,.08)` | Botones, chips, fondos secundarios |
| `--line` | `rgba(255,255,255,.1)` | Bordes y separadores |
| `--glass` | `rgba(28,28,30,.72)` | Menú flotante, barra de entreno y descanso |
| `--solid` | `#111113` | Fondo opaco de las ventanas modales |
| `--txt` | `#fff` | Texto principal |
| `--mut` | `rgba(255,255,255,.55)` | Texto secundario |
| `--acc` | `#D7FF3A` | Acento lima: botón principal, enlaces, pestaña activa, serie hecha |
| `--on-acc` | `#000` | Texto sobre el acento (siempre negro) |
| `--acc2` | `#3AFFBE` | Acento secundario menta: botón Terminar, degradados, gráfica de técnica |
| `--ok` | `#D7FF3A` | Correcto |
| `--warn` | `#FFB340` | Avisos, calentamiento, molestias |
| `--bad` | `#FF5A5F` | Errores, borrar, al fallo |
| `--r` | `24px` | Radio de las tarjetas |

`.card.hl`: tarjeta destacada con degradado lima ("Te toca", cuestionario pendiente).

Colores escritos a mano: `#b48cff` (drop set y superseries), `#4fc3f7`, `#ff8a65` (rest-pause, myo-reps), `#ffc400` (notas del entrenador, trofeos), `#fff` (fondo de fotos de ejercicios). Las gráficas (`lineChart`, `barChart`) usan `#D7FF3A`. `theme-color` y `manifest.webmanifest`: `#000000`.

## 2. Tipografía y medidas

- Fuente del sistema: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`, 15px, interlineado 1.4.
- Tamaños: `h1` 19px (título de cabecera), `h2` 17px, `h3` 15px, `.sm` 13px, `.xs` 11px, `.score` 48px.
- Negrita: `.b` (600). Botones 600. Logo 800 con `letter-spacing`.
- Radios: tarjetas 14px (`--r`), botones y campos 10px, chips 20px, modal 18px, avatar circular.
- Espaciado habitual: tarjeta 14px de relleno y 12px de margen inferior; huecos de 8 a 10px.

## 3. Dos disposiciones: móvil y escritorio

`app.js` decide el modo (`isMobile()`): móvil si está instalada como app o el ancho es menor de 768px. Pone la clase `m` o `w` en `<body>`.

| | Móvil (`body.m`) | Escritorio (`body.w`) |
|---|---|---|
| Navegación | `nav#nav`, píldora flotante: 4 pestañas (Hoy, Plan, Progreso, Perfil) + botón central `#fab` (hoja «Entrenar»; con entreno en curso muestra el cronómetro) | `aside#side`, barra lateral de 230px |
| Contenido | `main` hasta 720px | `main` hasta 1100px, con margen izquierdo de 230px |
| Modales | Hoja que sube desde abajo | Caja centrada de 560px |
| Columnas | Una | `.wcols` (contenido + lateral de 300px) y `.wex` (lista de 380px + detalle) |

Las reglas de escritorio están agrupadas bajo el comentario `/* --- Versión web (como hevy.com) --- */`. Por debajo de 1000px las columnas se apilan.

Otras clases de estado en `<body>`: `auth` (pantalla de acceso: oculta cabecera y menús) y `hasbar` (hay entreno en curso: deja hueco para la barra flotante).

## 4. Esqueleto fijo (`index.html`, dentro de `<body>`)

| Elemento | Qué es |
|---|---|
| `header` | Cabecera fija: botón atrás `#back`, título `#title`, acciones `#hact`. La campana `#bell` la añade `seguimiento.js`. Se rellena con `setHeader(título, atrás, accionesHtml)` |
| `main#view` | Donde se pinta cada pantalla |
| `a#wbar` | Barra flotante "entreno en curso" |
| `div#rest` | Barra flotante del temporizador de descanso |
| `nav#nav` | Menú inferior (móvil) |
| `aside#side` | Menú lateral (escritorio) |

Los textos y el orden de los menús se cambian directamente en ese HTML. `class="navT"` marca lo que solo ven los entrenadores.

## 5. Componentes (clases)

| Clase | Componente |
|---|---|
| `.card` | Tarjeta. `.card.ss` = ejercicio dentro de una superserie |
| `.row` + `.sp` | Fila flexible; `.sp` ocupa el espacio sobrante |
| `.grid2` | Rejilla de dos columnas |
| `.btn`, `button` | Botón. Variantes: `.btn-p` principal, `.btn-d` peligro, `.btn-ok` verde, `.btn-s` pequeño, `.btn-w` ancho completo, `.ib` solo icono |
| `input`, `select`, `textarea` | Campos, ancho completo por defecto |
| `.chip`, `.chip.on` | Píldora seleccionable (pestañas, filtros, escalas 1 a 5) |
| `.list` > `.it` | Lista con separadores; `.it.sel` = fila seleccionada |
| `.av`, `img.av` | Avatar circular con inicial; miniatura cuadrada de ejercicio |
| `.stats` | Fila de cifras: `<div><span>etiqueta</span><b>valor</b></div>` |
| `table.sets` | Tabla de series; `tr.done` = serie hecha |
| `.stype` (+ `.W .F .D .R .M`) | Botón del tipo de serie |
| `.chk` | Casilla de serie completada |
| `.modal` > `.box` | Ventana modal. Se crea con `modal(html)` y se cierra con `closeModal()` |
| `.toast` | Aviso flotante, `toast(texto)` |
| `.cue` | Nota destacada del entrenador (amarilla) |
| `.sslab` | Etiqueta "Superserie A" |
| `.pendl` | Etiqueta "Pendiente de Día A" en un ejercicio recuperado de otro día |
| `.badge` | Contador rojo (avisos sin leer) |
| `.ach`, `.ach.off` | Logro conseguido / pendiente |
| `.photos` | Rejilla de fotos de progreso (3 columnas, 3:4) |
| `.prog` > `div` | Barra de progreso |
| `.cal` | Calendario mensual; `.k0`–`.k5` día entrenado con el color de su rutina (`rColor`), `.hoy` hoy |
| `.score` | Nota grande del análisis de técnica |
| `.iss` (+ `.major`, `.good`) | Observación del análisis de técnica |
| `.vwrap` | Vídeo con el esqueleto dibujado encima |
| `.tag` | Etiqueta gris pequeña |
| `.empty` | Mensaje de lista vacía |
| `.authbox` | Caja de inicio de sesión y registro |
| `.exph` | Fotos grandes en la ficha del ejercicio |
| `.cmap` / `.cmapc` | Mapa: caja y lienzo. `.cmap.big` es el de la pantalla de grabación |
| `.bignum` | Cifra grande con su unidad (los km mientras corres) |
| `.cstats` | Tres recuadros de datos en vivo (tiempo, ritmo, desnivel) |
| `.stats3` | Rejilla de datos en tres columnas, sin recuadro |
| `.gpsb` | Estado del GPS. Variantes `.ok`, `.mid`, `.bad` |
| `.splits` + `.sbar` | Tabla de parciales por kilómetro con su barra |
| `.mini` | Miniatura SVG del recorrido en la lista de actividades |
| `#cbar` | Barra flotante mientras se graba una salida (como `#wbar`) |
| `.lockov` | Pantalla de bloqueo para llevar el móvil en el bolsillo |
| `.mut`, `.sm`, `.xs`, `.b` | Utilidades de texto |
| `.kick` | Rótulo pequeño en versalitas (cabecera y tarjetas) |
| `.tabs` | Pestañas en píldora (Plan, Progreso); la activa en blanco |
| `.hero` | Tarjeta grande lima «Te toca» con flecha circular `.go` |
| `.tiles` > `.tile` | Rejilla de accesos con icono de color (`.tic` + `.c-lime/.c-mint/.c-amber/.c-violet/.c-gold/.c-red`) |
| `.prow` | Fila de Perfil con icono `.pic`, título y flecha |
| `.week` | Semana en tira (L–D); `.d` día hecho, `.hoy` hoy |
| `.rt` | Tarjeta de rutina con barra de color `.bar .dotN` y botón `.play` |
| `.seg` | Selector segmentado (check-in, RIR); `.lime` activa en lima |
| `.setrow` | Chips de series del modo foco; `.d` hecha, `.c` actual |
| `.st` | Caja grande de kg/reps con `+`/`−` |
| `.donebtn` | Botón ancho «Serie hecha»; `.undo` para deshacer |
| `.fprog` | Barra de progreso por ejercicio bajo la cabecera del entreno |
| `.fab` | Botón central del menú; `.run` muestra el cronómetro |
| `.map` + `.mleg` | Mapa muscular de Progreso → Cuerpo (`bodyMap`) |

Muchas plantillas llevan además `style="..."` en línea para ajustes puntuales (márgenes, colores sueltos). Para un rediseño a fondo conviene buscarlos: `grep -n 'style="' public/*.js`.

## 6. Iconos

Son máscaras SVG en CSS: `<i class="ic ic-nombre"></i>`. Toman el color del texto (`currentColor`) y el tamaño de la fuente (1.2em).

Cada icono es una regla `.ic-nombre{--m:url("data:image/svg+xml,...")}` en `index.html`, con trazo de 2.2 sobre una caja de 24×24. Para añadir uno, copia una regla y cambia el `path`.

Disponibles: `home dumbbell clipboard video user users gear target timer trophy trash folder plus chart ruler calendar download upload import undo pencil copy swap check x up down angle body phone bell scissors lock alert ok warn info arrow dots back link logout share key bulb run bike walk mountain`.

Nota: no se usan emojis ni atributos `onclick` (la política de seguridad CSP los bloquea). Los botones funcionan con `data-a="accion"`.

## 7. Pantallas: dónde está cada una

| Pantalla | Ruta | Función | Archivo |
|---|---|---|---|
| Acceso y registro | (sin sesión) | `renderAuth` | `app.js` |
| Hoy (saludo, «Te toca», check-in, anillos) | `#/inicio` | `renderInicio` (`heroCard`, `moodCard`, `weekCard`) | `app.js` |
| Detalle de un entreno | `#/workout/ID` | `renderWorkout` | `app.js` |
| Plan (pestañas Rutinas / Calendario / Ejercicios) | `#/rutinas`, `#/calendario`, `#/ejercicios` | `renderRutinas` (`weekStrip`, `routineCard`, `planCal`) | `app.js` |
| Editor de rutina | `#/rutina/ID` | `renderRutina`, `renderRemoteRutina` | `app.js` |
| Entreno en curso (modo foco: un ejercicio cada vez) | `#/entreno` | `renderActive` (`focusHtml`, `exListHtml`, `setDone`) | `app.js` |
| Hoja «Entrenar» (botón central) | — | `fabSheet` | `app.js` |
| Ficha de ejercicio | `#/ejercicio/ID` | `renderEjercicio` | `app.js` |
| Progreso (Cuerpo con mapa muscular y accesos / Resumen con gráfica, medidas y fotos / Historial) | `#/progreso` | `renderProgreso` (`bodyMap`, `recentPRs`) | `app.js` |
| Perfil (filas con icono) | `#/perfil` | `renderPerfil` (`prow`) | `app.js` |
| Estadísticas, Medidas, Configuración | `#/estadisticas` etc. | `renderSub` | `app.js` |
| Entrenadores (lista de usuarios) | `#/entrenadores` | `renderEntrenadores` | `app.js` |
| Ficha de un usuario | `#/cliente/ID` | `renderCliente` | `app.js` |
| Técnica IA | `#/tecnica` | `Tecnica.render` | `tecnica.js` |
| Carrera y bici | `#/cardio` | `renderList` | `cardio.js` |
| Grabando (GPS en vivo) | `#/cardio/grabar` | `renderLive` | `cardio.js` |
| Detalle de una salida | `#/cardio/ID` | `renderDetail` | `cardio.js` |
| Crear plan | `#/plan` | `X.routes.plan` | `programa.js` |
| Logros | `#/logros` | `X.routes.logros` | `progreso.js` |
| Fotos de progreso | `#/fotos` | `X.routes.fotos` | `progreso.js` |
| Avisos | `#/avisos` | `X.routes.avisos` | `seguimiento.js` |
| Comunidad | `#/amigos` | `X.routes.amigos` | `seguimiento.js` |

Los módulos también insertan bloques dentro de pantallas de `app.js` mediante "huecos": `on('inicioTop', () => html)`. Huecos que existen: `inicioTop`, `inicioSide`, `perfilTop`, `perfilPanel`, `perfilLinks`, `stats`, `meas`, `settings`, `workout`, `activeTop`, `activeItem`, `exMenu`, `folder`, `rutinasTop`, `rutinasLinks`, `ssLabel`, `editorTop`, `editorItem`, `editorBottom`, `trainerTop`, `clienteTab`, `clienteW`, `clienteA`. Para saber quién pinta un bloque: `grep -n "on('inicioTop'" public/*.js`.

Además de los huecos, un módulo puede engancharse a `EXT.onStart` (cambiar los ejercicios al empezar un entreno), `EXT.onFinish` y `EXT.onFinishAsk` (preguntar algo al terminar), y `EXT.onLogin` / `EXT.onLogout`.

Gráficas: `lineChart` y `barChart` en `app.js` generan SVG; sus colores están en esas funciones (por defecto `#2f8cff`).

## 8. Reglas al tocar el diseño

1. **Escapar siempre** el texto que venga de datos con `esc()` al meterlo en una plantilla. Es lo que impide que una cuenta inyecte código en otra.
2. **Sin `onclick` ni `<script>` en línea**: usar `data-a` y registrar la acción.
3. Al cambiar cualquier archivo de `public/`, **subir el número de `CACHE` en `public/sw.js`** (`entreno-v16` → `v17`). Si no, los móviles siguen viendo la versión anterior.
4. Probar en los dos modos (ventana estrecha y ancha) y pasar `sh tests/run.sh`. Las pruebas buscan textos y `data-a`, así que cambiar colores y tamaños no las rompe; cambiar textos de botones sí puede.
5. Respetar `env(safe-area-inset-*)` en lo que vaya pegado a los bordes: es lo que evita que el iPhone tape la cabecera y el menú.
6. El menú inferior **flota por encima** del contenido. `main` ya reserva el hueco de abajo (`padding-bottom`), y `body.hasbar` / `body.hasrest` lo amplían cuando hay barras flotantes. Si se tocan esos valores hay que comprobar que se llega al último botón de cada pantalla.

## 9. Ver los cambios en local

```bash
DATA_DIR=./data PORT=8790 node server.js   # http://localhost:8790
```

En el navegador, con las herramientas de desarrollo, activa "Disable cache" o desregistra el service worker para ver los cambios al momento.
