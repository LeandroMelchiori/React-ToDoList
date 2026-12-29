# Intercambio ICS en la beta personal

En Hoy, abrir **Calendario ICS**, elegir un archivo local y revisar los títulos, fechas y la zona de la agenda. Cada evento excluido aparece con su número y motivo. Confirmar importa los nuevos compromisos del titular en PostgreSQL. Pueden coincidir en horario: la vista previa marca el solapamiento y Encontrar tiempo trata la unión como ocupada. Cancelar o cerrar la sección antes de confirmar descarta la selección. Para descargar, elegir **Exportar compromisos y reservas**, revisar la lista en UTC y confirmar la descarga.

## Alcance del archivo

Se admiten VCALENDAR 2.0 con VEVENT simples, UID, SUMMARY, DTSTART y DTEND; precisión de minutos, UTC o TZID IANA reconocido. Se conservan los instantes UTC y se proyectan en la zona configurada de la beta. Los UID distinguen eventos con el mismo título. Un UID idéntico se omite; un UID con datos distintos conserva la versión existente. Los UID repetidos dentro de un archivo se omiten completos. La confirmación revalida la vista previa bajo el mismo bloqueo del titular que las reservas. La exportación comprende los compromisos importados y los bloques de tareas. Un vencimiento por sí solo no ocupa tiempo.

El límite es 1 MiB por archivo. Los días completos con VALUE=DATE se omiten inicialmente. Para ocuparlos, marcar la opción explícita y confirmar la vista previa en la zona de la agenda. DTEND es exclusivo; si falta, se usa el día civil siguiente. Exportar conserva las fechas DATE. TRANSPARENT siempre se omite. Se rechazan horas flotantes, ambiguas o inexistentes, invitaciones, alarmas y calendarios con VTIMEZONE.

Para series UTC, elegir desde y hasta (ambos incluidos, máximo 90 días). Se admite DAILY o WEEKLY con COUNT entre 1 y 100, INTERVAL opcional entre 1 y 365 y EXDATE de minutos UTC que coincidan con la regla. Se eligen ocurrencias por fecha local de inicio. El máximo es 100 ocurrencias expandidas por archivo. Una serie que supere el presupuesto restante se omite completa. La vista previa cuenta fechas fuera de la ventana y EXDATE. Una ventana más amplia puede agregar fechas de la misma regla. Una serie cambiada conserva las ocurrencias ya guardadas. La exportación materializa eventos individuales con UID estable. Series locales TZID, series de día completo, excepciones modificadas y demás reglas quedan fuera. Los campos de evento adicionales como asistentes y descripciones causan exclusión del evento. Un componente de calendario no admitido rechaza el archivo. Esta versión suma compromisos; no aplica actualizaciones, cancelaciones o borrados procedentes de otro calendario.

## Auditoría y reproducción

Lite ya convierte tareas y horarios en su modelo local en src/shared/calendar/todoCalendarIcs.ts. Sus salidas pueden usar horas flotantes, día completo y recurrencias. La beta hasta #28 ofrecía importación JSON de Lite, pero no un recorrido ICS con titular, PostgreSQL y revalidación de reservas. La rama se basa en #28 para revisar esta extensión de P3 de forma independiente.

Instalar con npm ci en la raíz y en saas/personal. Desde saas/personal:

```sh
npm run build
node --test calendario-ics.test.mjs local-calendar.test.mjs
NODE_ENV=development PGHOST=127.0.0.1 PGPORT=15439 PGUSER=fixture PGDATABASE=postgres CHROMIUM=/ruta/a/chromium node local-demo.mjs --check-ics
```

Usar una base PostgreSQL local descartable. El ensayo usa sesiones ficticias y un reloj fijo; no requiere cuentas ni acceso a calendarios externos. Para una aceptación física posterior, seguir el procedimiento privado de [aceptación](aceptacion.md) con un origen HTTPS ya autorizado y un archivo ficticio. El titular inicia sesión en ambos equipos.
