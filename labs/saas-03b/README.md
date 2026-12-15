# SAAS-03B · Paridad antes del adaptador

Desde la raíz, con las dependencias del lockfile instaladas:

    node --test labs/saas-03a/contrato.test.mts
    npx --no-install vitest run --config labs/saas-03b/vitest.config.mjs

Los fixtures atraviesan el [lector de workspace](../../src/shared/calendar/todoWorkspaceBackup.ts) y la normalización real de [Todo](../../src/shared/calendar/todoModel.ts). AJV 2020 y ajv-formats, ya presentes en el lockfile, comprueban el esquema ItemWrite de [OpenAPI](../../docs/backend/openapi.json) con su referencia Todo resuelta. Se conservan las restricciones de formatos, campos adicionales, longitud y campos obligatorios. La vista previa devuelve errores por fila. Un archivo v2 con pedidos inválidos se rechaza entero.

| Caso reproducible | Resultado |
| --- | --- |
| v1, dos tableros y tres tareas | Se aceptan dos y se excluye una por título de 201 caracteres. La lista superior refleja el tablero activo y se cuenta una sola vez. |
| v2, mismos tableros y un pedido ficticio válido | Dos tareas aceptadas, una excluida y un pedido excluido del alcance personal. Cero vistas guardadas en el ejemplo. |
| Misma tarea local en dos tableros | Se preservan ambas mediante la pareja tablero/ID. Repetir el mismo archivo agrega cero filas. Un conflicto al final del lote conserva el estado anterior completo. |
| Serie diaria en Nueva York durante el cambio de hora | Se conserva la fecha civil, la excepción del 8 de marzo, la finalización del 7, el fin de serie y el bloque de las 09:00. Se requiere zona IANA explícita por tablero y se rechaza una zona desconocida. |
| Feed personal | Límite 1–100, orden de inserción, repetición de la misma página, escritura durante la paginación y rechazo de cursor desconocido o de otro actor. Un dispositivo de Bruno solo recibe su propia fila. |

## Diferencias verificadas y ajuste propuesto

- El Task reducido de #12 usa title y un par de minutos. ItemWrite exige clientId, timeZone y un Todo completo con text, recurrencia, excepciones y timeBlocks fechados. Una reserva de 09:00 a 09:30 requiere fecha, identificador y zona del tablero. Conservar el objeto normalizado; deducir una fecha de un par de minutos perdería información.
- El lector Lite acepta y conserva un título de 201 caracteres. OpenAPI limita text a 200. La vista previa excluye esa fila y conserva el original. Propuesta: permitir corregir una copia en la vista previa y volver a validar. Para ampliar el máximo habría que acordar un cambio público explícito.
- La zona pertenece al envoltorio remoto. El archivo de ejemplo carece de zona por tablero. Solicitar confirmación de zona antes de importar. Falta definir la resolución de horas locales inexistentes o ambiguas y probar expansión a UTC antes de reservar.
- El [esquema SQL](../../docs/backend/schema.sql) distingue UNIQUE (owner_user_id, client_id) en calendars de UNIQUE (calendar_id, client_id) en calendar_items. El laboratorio usa identificadores ficticios de tablero. El adaptador deberá mantener el mapa a UUID, incluir el actor en la consulta y comprobar propiedad antes de resolver el ID. La clave «alta» de #12 sirve como ejemplo lógico: OpenAPI y operation_id SQL requieren un UUID real para el recibo.
- El cursor de #12 era un desplazamiento interno. Este banco entrega un token de prueba asociado al actor y admite cambios posteriores entre páginas. El feed real necesita las revisiones de sync_heads y sync_changes confirmadas en la misma transacción. Falta representar entityId UUID, operation y payload sanitizado, caducidad, tombstones y snapshot consistente. La página de este laboratorio no se presenta como respuesta Sync de OpenAPI.

## Siguiente puerta

El recuento corresponde a estos fixtures y a la salida del normalizador. Antes de aceptar archivos arbitrarios, comparar todas las transformaciones contra el original (incluidos tableros vacíos o sin ID, filtros, extensiones desconocidas, metadatos y reservas vinculadas a pedidos) e informar las pérdidas. La prueba no promete restaurar adjuntos, preferencias ni pedidos. La sesión sigue simulada; los tokens del feed duran solo durante la prueba.

Con un PostgreSQL desechable, la siguiente suite deberá aplicar migraciones y políticas bajo el rol ordinario de la aplicación, intercalar dos transacciones para una cuenta, abortar una y verificar cursor, recibo y efectos atómicos. Repetir con dos cuentas que tengan el mismo client_id y exigir que las lecturas y escrituras cruzadas fallen. Ninguna de estas garantías se deduce del banco en memoria.
