# SAAS-07 · Encontrar tiempo desde Hoy

## Una ruta para la demo local

Desde la raíz del checkout de este PR, usar Python 3.11+ con psycopg 3, PostgreSQL con initdb y pg_ctl en PATH, Node 24 y las dependencias de desarrollo del repositorio. Instalar Chromium para Playwright con `npx --no-install playwright install chromium` o indicar CHROMIUM con la ruta al ejecutable. Ejecutar como usuario ordinario:

    python labs/saas-07/browser_lab.py

El comando abre dos perfiles de Chromium, recorre Hoy y elimina la base temporal al terminar. Para explorar el mismo recorrido en escritorio con pantalla disponible, anteponer DEMO=1 al comando. El inspector de Playwright pausa después de crear las dos tareas. Usar «Resume» para continuar la prueba con los datos iniciales. El modo automático es el recorrido verificado.

## Qué revisar

1. En el móvil de Ana, abrir **Encontrar tiempo** desde «Diseñar muestra». Elegir duración y fecha límite. Se ofrecen hasta tres intervalos con su fecha, hora y motivo. El ejemplo usa el 15 y 16 de diciembre de 2026, entre 09:00 y 12:00 UTC, con inicios cada media hora.
2. Para 120 minutos con límite el martes, se muestra el estado sin huecos. Con límite el miércoles aparecen opciones. Escape o Cancelar cierra el diálogo y conserva la agenda.
3. El martes hay un bloque fijo 09:00–09:30, un evento 10:00–10:30 y una entrega que vence a las 09:45. Para 30 minutos, la primera opción es 09:30–10:00. La entrega no ocupa el intervalo. Se descuentan también las reservas existentes de otras tareas de la cuenta.
4. Desde el escritorio, reservar 09:30 para «Enviar propuesta» mientras el móvil aún tiene abierta esa opción. El móvil recibe conflicto al confirmar. Su tarea sigue pendiente y sin reserva. Buscar otra vez, reservar 10:30 con teclado y observar el cambio automáticamente en el escritorio.

## Qué hace la confirmación

Las sugerencias se mantienen en memoria, se vinculan a la sesión ficticia y no escriben en la agenda. Al confirmar, el servidor toma el bloqueo de la cabeza de sincronización del actor, recalcula la disponibilidad y comprueba la revisión de la tarea dentro de la transacción. Una reserva confirmada usa su recibo para los reintentos de la misma oferta. La ruta manual de reserva está cerrada en este laboratorio. Las políticas de filas y el adaptador de escritura provienen de SAAS-03C/04.

## Checklist antes de una beta real

- **Producto.** Validar la explicación de los huecos, el conflicto y el estado vacío con personas y teléfonos físicos. Esta prueba usa Chromium a 390 × 844 y 1440 × 900.
- **Agenda.** Sustituir el ejemplo de dos días UTC por disponibilidad del usuario y compromisos autorizados. Resolver recurrencias, excepciones, zonas IANA y horas ambiguas. Definir horizonte y caducidad de ofertas.
- **Identidad y concurrencia.** Repetir el recorrido con sesiones verificadas y revocables, pool real y confirmaciones concurrentes bajo carga. Aquí se prueba una propuesta obsoleta entre dos clientes HTTP de un servidor local que procesa las peticiones en serie.
- **Datos y operación.** Integrar el contrato público, migración y recuperación, cursores y política offline. La guía de [SAAS-06](../saas-06/README.md) enlaza la evidencia previa. La demo no requiere proveedor externo ni agenda personal.
