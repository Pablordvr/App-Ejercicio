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

## Pendiente (necesita algo que no se puede hacer solo con código)

- **Pagos y suscripciones:** hace falta una cuenta de Stripe (o similar), claves y aspectos legales/fiscales.
- **Gimnasios, marca blanca y app en las tiendas:** cuentas de desarrollador de Apple/Google y empaquetar la app (por ejemplo con Capacitor).
- **Notificaciones push reales:** necesitan claves VAPID y servicio de envío; hoy los avisos se ven al abrir la app (campana con contador).
- **Apple Health / Google Fit y Apple Watch:** solo desde una app nativa.
- **Vídeos propios de cada ejercicio:** hay que grabarlos o licenciarlos.
- **Rutinas con IA generativa:** el generador actual es por reglas; usar un modelo de lenguaje requiere una clave de API y coste por uso.
- **Reglas de un entrenador experto:** las plantillas del generador y los umbrales del validador son orientativos; conviene que los revise un entrenador.
