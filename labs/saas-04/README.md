# SAAS-04 · Primer recorrido personal por HTTP y PostgreSQL

Con Python 3.11+, psycopg 3 instalado en un entorno de desarrollo y los binarios initdb y pg_ctl de PostgreSQL en PATH, ejecutar como usuario ordinario desde la raíz:

    python labs/saas-04/run.py

La prueba inicia una instancia nueva en un directorio temporal, aplica el esquema de docs/backend y el fixture de roles y políticas de SAAS-03C. Tanto la API como PostgreSQL escuchan únicamente en 127.0.0.1 y eligen puertos temporales. La instalación del esquema termina antes de abrir la conexión ordinaria del adaptador. El runner limpia el entorno PG heredado, genera claves locales efímeras, cierra HTTP y PostgreSQL y elimina el directorio. No necesita una URL de base existente.

## Recorrido reproducible

El servidor emite tres tokens opacos en memoria para los clientes del ensayo. El fixture recibe esos tokens dentro del proceso; ninguna ruta HTTP emite sesiones ni permite elegir el actor. Cada cliente se conecta por HTTP con su propio token. En cada petición autenticada, el adaptador selecciona el rol de una lista cerrada y ejecuta SET LOCAL ROLE dentro de una transacción. Las políticas RLS de #14 determinan las filas visibles. El servidor atiende en serie con una única conexión SQL para que alternar Ana → Bruno → Ana obligue a reutilizar exactamente el mismo backend.

1. El teléfono de Ana crea una tarea. El servidor confirma el cambio en SQL y el ensayo corta la conexión HTTP antes de enviar la respuesta. Al repetir la petición, la clave y el hash coinciden y se devuelve el recibo original.
2. El escritorio de Ana lee la creación. Bruno encuentra su feed vacío y una petición de reserva sobre esa tarea devuelve conflicto sin emitir cambios.
3. El teléfono reserva 09:00–09:30 UTC. El escritorio recibe la revisión 2 con el bloque y completed=false. Repetir la reserva conserva el recibo; repetir la creación después devuelve la revisión 1 original.
4. Bruno crea su tarea con la misma clave. Su feed solo contiene su creación. El de Ana mantiene exactamente dos cambios. El ensayo comprueba el PID SQL y que al final la conexión volvió al rol lab_pool.

## Alcance y puerta de revisión

El contrato HTTP de laboratorio expone POST /tasks, POST /blocks y GET /changes; las escrituras requieren Idempotency-Key con UUID. GET entrega el feed completo de la cuenta para este recorrido. La reserva usa un intervalo UTC de un solo día y una revisión esperada. Quedan pendientes el contrato ItemWrite completo, paginación y caducidad de cursores, conflictos entre horarios, sesiones reales con revocación, varias conexiones concurrentes y manejo de errores operativos. La prueba de acuse perdido corta HTTP después del commit; no simula una caída del servidor PostgreSQL.

Se usa Python/psycopg como transporte de laboratorio para probar transacciones SQL reales sin añadir dependencias al runtime de Lite. La elección de runtime y proveedor para la beta permanece abierta. Antes de aceptar una invitación real hay que acordar cómo se verifica y revoca la identidad y repetir el aislamiento con ese adaptador y su pool.
