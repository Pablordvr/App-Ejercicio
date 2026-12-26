# Memoria del proyecto

Decisiones y trampas que no se ven leyendo el código. Se lee antes de preguntar y se actualiza al cerrar un cambio.

- Una línea por tema: qué, por qué y dónde. Si un tema cambia, se reescribe su línea; no se añade otra.
- Lo que ya está en `CLAUDE.md`, `README.md` o `DISENO.md` no se repite aquí.
- Si algo de aquí no coincide con el código, manda el código: corrige la línea.
- El repositorio es público: nada personal, ni claves, ni datos de usuarios.

## Decisiones

- **Service worker, red primero** (7864cec): con la caché primero, el HTML llegaba nuevo y los JS viejos, y los botones nuevos no hacían nada. La caché es solo para cuando no hay conexión. `public/sw.js`.
- **iOS antiguos** (7864cec): sin `structuredClone` ni `Object.hasOwn`, que no existen antes de iOS 15.4. Para copiar, `clone()` de `programa.js`.
- **El entreno se guarda antes de preguntar nada al terminar** (23ba659): si se cierra la app en mitad de una pregunta, no se pierde. `EXT.onFinishAsk` en `app.js`.
- **Las rutinas originales no se tocan solas** (23ba659, 0550bda): los ejercicios pendientes se añaden al empezar y el rediseño enseña cada cambio hasta que se acepta.

## Trampas

- **Sincronización:** `PUT /api/data` guarda todos los datos del usuario de una vez. Con dos dispositivos a la vez, gana el último que escribe.
- **Pruebas que solo enseñan valores:** `t10`, `t11`, `t12`, `sec3` y `sec4` imprimen resultados sin decir si están bien. Que terminen no basta: hay que leer su salida. Las demás marcan cada punto con `OK` o `FALLO`.
