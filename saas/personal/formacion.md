# Formación personal

Desde Hoy, abrir Formación y elegir Activar Formación. La preferencia y las fichas se guardan en PostgreSQL para la pareja emisor y sujeto de la sesión autorizada. Desactivar oculta las fichas y conserva su contenido. La siguiente lectura en otro perfil conectado refleja el cambio.

Cada ficha representa un tema con área, prioridad, estado, objetivo y próximo paso. Admite un enlace HTTP o HTTPS y notas en Markdown. La vista interpreta encabezados de primer nivel y listas con guion mediante nodos DOM. El resto del texto se muestra literalmente. Registrar práctica incrementa el contador. Consultar material o crear una tarea conserva el contador.

Preparar tarea copia el próximo paso al formulario de Hoy. Crear tarea requiere confirmación. Una vez creada, Encontrar tiempo permite reservar por separado. Eliminar una ficha conserva la tarea. Exportar JSON descarga las fichas y los contadores en formato versión 1.

## Verificación local

Con PostgreSQL descartable, Chromium y las dependencias instaladas en la raíz y en saas/personal, ejecutar desde saas/personal:

```sh
npm run build
NODE_ENV=development PGHOST=127.0.0.1 PGPORT=15439 PGDATABASE=postgres PGUSER=fixture CHROMIUM=/ruta/a/chromium node formacion-check.mjs
```

El ensayo comprueba dos perfiles del titular, otra identidad denegada, CRUD, notas literales, validación de enlace, recuento de prácticas, cancelación y confirmación de tarea, exportación, reinicio y desactivación. La revisión por titular evita que una ficha abierta sobrescriba cambios concurrentes. Esta versión admite una práctica siguiente por ficha, un material enlazado y exportación JSON. La importación, el historial detallado de prácticas y la repetición espaciada quedan para otra etapa.
