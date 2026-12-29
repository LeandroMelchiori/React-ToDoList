# Intercambio ICS en la beta personal

En Hoy, abrir **Calendario ICS**, elegir un archivo local y revisar los títulos, fechas y la zona de la agenda. Cada evento excluido aparece con su número y motivo. Confirmar importa los nuevos compromisos del titular en PostgreSQL. Pueden coincidir en horario: la vista previa marca el solapamiento y Encontrar tiempo trata la unión como ocupada. Cancelar o cerrar la sección antes de confirmar descarta la selección. Para descargar, elegir **Exportar compromisos y reservas**, revisar la lista en UTC y confirmar la descarga.

## Alcance del archivo

Se admiten VCALENDAR 2.0 con VEVENT simples, UID, SUMMARY, DTSTART y DTEND; precisión de minutos, UTC o TZID IANA reconocido. Se conservan los instantes UTC y se proyectan en la zona configurada de la beta. Los UID distinguen eventos con el mismo título. Un UID idéntico se omite; un UID con datos distintos conserva la versión existente. Los UID repetidos dentro de un archivo se omiten completos. La confirmación revalida la vista previa bajo el mismo bloqueo del titular que las reservas. La exportación comprende los compromisos importados y los bloques de tareas. Un vencimiento por sí solo no ocupa tiempo.

El límite es 1 MiB por archivo. No se interpretan horas flotantes, ambiguas o inexistentes, recurrencias, eventos de día completo, invitaciones, alarmas ni componentes VTIMEZONE. Los campos de evento adicionales como asistentes y descripciones causan exclusión del evento. Un componente de calendario no admitido rechaza el archivo. Esta versión suma compromisos; no aplica actualizaciones, cancelaciones o borrados procedentes de otro calendario.

## Auditoría y reproducción

Lite ya convierte tareas y horarios en su modelo local en src/shared/calendar/todoCalendarIcs.ts. Sus salidas pueden usar horas flotantes, día completo y recurrencias. La beta hasta #28 ofrecía importación JSON de Lite, pero no un recorrido ICS con titular, PostgreSQL y revalidación de reservas. La rama se basa en #28 para revisar esta extensión de P3 de forma independiente.

Instalar con npm ci en la raíz y en saas/personal. Desde saas/personal:

```sh
npm run build
node --test calendario-ics.test.mjs local-calendar.test.mjs
NODE_ENV=development PGHOST=127.0.0.1 PGPORT=15439 PGUSER=fixture PGDATABASE=postgres CHROMIUM=/ruta/a/chromium node local-demo.mjs --check-ics
```

Usar una base PostgreSQL local descartable. El ensayo usa sesiones ficticias y un reloj fijo; no requiere cuentas ni acceso a calendarios externos. Para una aceptación física posterior, seguir el procedimiento privado de [aceptación](aceptacion.md) con un origen HTTPS ya autorizado y un archivo ficticio. El titular inicia sesión en ambos equipos.
