# SAAS-03C · Ensayo SQL con dos cuentas ficticias

Desde la raíz del repositorio, como usuario sin privilegios del sistema, con Bash e initdb, pg_ctl y psql de PostgreSQL en PATH:

    bash labs/saas-03c/run.sh

El runner crea un clúster en un directorio privado, aplica [el esquema del repositorio](../../docs/backend/schema.sql) y después el fixture de esta carpeta. El administrador instala el esquema. Las comprobaciones abren conexiones independientes con ana y bruno, roles ordinarios distintos del propietario. El ensayo comprueba row_security_active, rolsuper y rolbypassrls en esas conexiones.

Por defecto usa solo un socket Unix privado. Si el sistema prohíbe esos sockets, ejecutar con **--loopback** y OpenSSL disponible. Ese modo escucha solo en 127.0.0.1:55439, usa SCRAM y genera secretos aleatorios de un uso para los roles del fixture. El proceso descarta la configuración PG heredada y solo abre conexiones después de iniciar su propio servidor. Una colisión de puerto impide el arranque. La salida normal o por error detiene la instancia y elimina su directorio temporal.

## Evidencia local

PostgreSQL 16.2, modo loopback. Secuencia observada:

| Operación | Resultado exigido |
| --- | --- |
| Ana crea un ítem dentro de una transacción y hace rollback | Ítems, recibos, feed y cabeza vuelven a cero. |
| Ana confirma la misma operación | Ana observa 1/1/1/1. Bruno observa 0/0/0/0. La actualización sobre el calendario ajeno afecta cero filas y la inserción se deniega. |
| Bruno usa el mismo ID local y UUID de operación en su propia agenda | Bruno observa su primer ítem. Cuando Ana repite su UUID con otro ítem, falla exactamente la clave primaria del recibo; el intento deja sus cuatro contadores en uno. |
| Una conexión de Ana escribe la revisión 2 sin confirmar | Otra conexión de Ana aún ve 1/1/1/1. Una segunda escritura encuentra bloqueada la cabeza del mismo actor. |
| La primera conexión confirma y la segunda reintenta | Las páginas posteriores a 1 y 2 devuelven 2 y 3. Estado final de Ana 3/3/3/3, Bruno 1/1/1/1. |

El recibo prueba unicidad física y rollback. Para devolver la misma respuesta ante pérdida del acuse, el adaptador deberá comparar clave, actor y hash y recuperar el recibo anterior. El ejemplo usa una carga mínima y marca el hash con un valor ficticio.

## Puerta para beta real

Las políticas del fixture resuelven el actor desde el nombre del rol y cubren agenda personal, ítems, recibos y feed. Antes de admitir usuarios: diseñar una migración revisada con identidad de sesión verificada, permisos mínimos, revocación y aislamiento en el pool; validar ItemWrite; encapsular las escrituras del feed y recibos en operaciones autorizadas y atómicas; definir expiración de recibos, tombstones y snapshot para cursor vencido. Repetir la suite con ese rol y ese adaptador reales. Aquí se ejercitó paginación por revisión bajo READ COMMITTED y contención sobre una cabeza; faltan pruebas de fallo de proceso, restauración durable y concurrencia a escala.
