# Formación personal

Desde Hoy, abrir Formación y elegir Activar Formación. La preferencia y las fichas se guardan en PostgreSQL para la pareja emisor y sujeto de la sesión autorizada. Desactivar oculta las fichas y conserva su contenido. La siguiente lectura en otro perfil conectado refleja el cambio.

Cada ficha representa un tema con área, prioridad, estado, objetivo y próximo paso. Biblioteca conserva el enlace principal y admite materiales adicionales HTTP o HTTPS con nombre y nota. La ficha conserva también sus notas en Markdown. La vista interpreta encabezados de primer nivel y listas con guion mediante nodos DOM. El resto del texto se muestra literalmente. Registrar práctica incrementa el contador. Consultar material o crear una tarea conserva el contador.

Preparar tarea copia el próximo paso al formulario de Hoy. Crear tarea requiere confirmación. Una vez creada, Encontrar tiempo permite reservar por separado. Eliminar una ficha conserva la tarea. Exportar JSON descarga las fichas y los contadores en formato versión 2, incluidos materiales, pasos, prácticas y dominio.

## Verificación local

Con PostgreSQL descartable, Chromium y las dependencias instaladas en la raíz y en saas/personal, ejecutar desde saas/personal:

```sh
npm run build
NODE_ENV=development PGHOST=127.0.0.1 PGPORT=15439 PGDATABASE=postgres PGUSER=fixture CHROMIUM=/ruta/a/chromium node formacion-check.mjs
```

El ensayo comprueba dos perfiles del titular, otra identidad denegada, CRUD, notas literales, validación de enlace, recuento de prácticas, cancelación y confirmación de tarea, exportación, reinicio y desactivación. La revisión por titular evita que una ficha abierta sobrescriba cambios concurrentes. El plan permite marcar o reabrir ejercicios y preparar una tarea desde un paso. En Prácticas e historial se anotan fecha local, resultado, dificultades y conocimiento adquirido. Dominio es una autoevaluación independiente: conocer conceptos, comprenderlos para explicarlos o aplicarlos en un ejercicio.

Las fichas anteriores conservan enlace principal, notas, próximo paso y contador. Las prácticas anteriores sin detalle mantienen su cantidad; las nuevas tienen registros fechados. Se puede comprobar esta compatibilidad con `node --test aprendizaje.test.mjs`. Para la prueba física usar el único procedimiento de [aceptación privada](aceptacion.md).
