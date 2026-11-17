# Estado frente al documento de funciones

## Hecho

**Bloque 1 — Entreno:** RIR por serie, comparación de volumen con la vez anterior (mismo día del programa), resumen con récords y compartir,
barra flotante del entreno, calculadoras de discos y calentamiento, series normal / calentamiento / fallo / drop set / rest-pause / myo-reps, kg o lb.

**Bloque 2 — Constructor:** escritura rápida (`2w 3x8-10 rir2 90s @60`), superseries (el descanso salta al terminar el grupo), notas por rutina,
series por músculo y duración estimada, revisión de la rutina, vista previa como la verá el usuario, programa por días (“Te toca” / siguiente día),
copiar semana (duplicar carpeta), renombrar y revisar carpeta.

**Bloque 3 — Seguimiento:** panel de usuarios activos/inactivos con avisos sin leer, “¿cómo llegas hoy?” (sueño y energía),
botón “me molesta” con aviso inmediato al entrenador, comentarios del entrenador en entrenos y en análisis de técnica (con respuesta),
cuestionarios de seguimiento, mensajes, campana de avisos con contador, y privacidad: el usuario elige qué comparte.

**Bloque 4 — Progreso:** puntos por entreno, racha semanal, 15 logros, resumen de la semana, aviso de estancamiento por ejercicio,
músculos rezagados, media semanal del peso y ritmo, fotos de progreso en el servidor con comparación lado a lado.

**Bloque 5 — Rutinas inteligentes:** biblioteca etiquetada (patrón de movimiento, nivel, ejercicios a evitar por hombro, lumbar, rodilla, codo o muñeca),
alternativas parecidas, entreno exprés (recorta a los minutos que tengas), entreno en otro lugar (hotel, casa con mancuernas, casa sin material),
cuestionario inicial y generador de planes de 2 a 6 días con revisión automática. Un entrenador puede generar el plan directamente para un usuario.
Funciona con reglas en el dispositivo, sin servicios externos de IA.

**Bloque 6 — Comunidad:** compartir entrenos con amigos (opcional), seguir, actividad, “me gusta” y ranking semanal por puntos.

**Bloque 7 — Carrera y bici (tipo Strava):** grabación por GPS de carrera, trail, bici y caminata con mapa en vivo,
distancia, tiempo en marcha con pausa automática, ritmo (min/km) o velocidad (km/h) según el deporte, parciales por kilómetro,
desnivel positivo, calorías aproximadas, bloqueo de pantalla para el bolsillo, aviso por kilómetro, recuperación si se corta la grabación,
mapa del recorrido con teselas y miniatura en la lista, totales por semana/30 días/histórico, récords de 1, 5, 10 y 21 km,
entrada manual (cinta o bici estática), e importación y exportación de GPX.

**Ejercicios que te dejas:** al terminar un entreno con ejercicios sin marcar, la app propone pasarlos al próximo día del programa
que entrene ese músculo o uno de su familia (un bíceps va a un día de espalda, no a uno de pierna). Aparecen al final de esa rutina
marcados como pendientes, y desaparecen en cuanto se hacen; la rutina original no se toca. Se desactiva en Configuración.

**Rutinas según las guías:** las series semanales por músculo y nivel, los rangos de repeticiones y la frecuencia salen de la
guía de Ángel7Real. El volumen se cuenta separando el trabajo directo del indirecto (un remo suma media serie al bíceps), el
generador cuadra el plan con esos rangos y hay un rediseño automático que arregla una rutina ya hecha explicando cada cambio.

## Pendiente (necesita algo que no se puede hacer solo con código)

- **Pagos y suscripciones:** hace falta una cuenta de Stripe (o similar), claves y aspectos legales/fiscales.
- **Gimnasios, marca blanca y app en las tiendas:** cuentas de desarrollador de Apple/Google y empaquetar la app (por ejemplo con Capacitor).
- **Notificaciones push reales:** necesitan claves VAPID y servicio de envío; hoy los avisos se ven al abrir la app (campana con contador).
- **Grabar el GPS con la pantalla apagada:** en el iPhone, una app web deja de recibir posiciones al bloquear el móvil o cambiar de app.
  Mientras se graba se mantiene la pantalla encendida (Wake Lock) y se avisa de los cortes, pero no hay forma de evitarlo sin una app nativa.
- **Sincronizar con Strava o Garmin:** haría falta registrar una aplicación y OAuth en cada servicio. De momento, GPX a mano en los dos sentidos.
- **Segmentos y clasificaciones por tramo:** necesitan comparar recorridos de mucha gente en un servidor; no tiene sentido para un grupo pequeño.
- **Pulsómetro y sensores Bluetooth:** Safari en iPhone no da acceso a Bluetooth; solo desde una app nativa.
- **Cardio en el ranking de amigos y en los logros:** hoy los puntos y el ranking solo cuentan los entrenos de fuerza.
- **Apple Health / Google Fit y Apple Watch:** solo desde una app nativa.
- **Vídeos propios de cada ejercicio:** hay que grabarlos o licenciarlos.
- **Rutinas con IA generativa:** el generador actual es por reglas; usar un modelo de lenguaje requiere una clave de API y coste por uso.
- **Reglas de un entrenador experto:** las plantillas de los días (qué patrón va en cada hueco) siguen siendo criterio propio; los volúmenes y rangos ya salen de las guías.
- **Elegir el ejercicio concreto como en las guías:** hoy se escoge por patrón, material y nivel. Las guías listan ejercicios preferidos por músculo (y en la de Ángel7Real están en imágenes), que habría que teclear a mano para usarlos.
