# SAAS-03A · Laboratorio de sincronización

Primer incremento del [plan SAAS-02](https://github.com/LeandroMelchiori/React-ToDoList/blob/d690ba2017709ac9200a64864bb7ea57ab8dfd1a/docs/saas-beta-technical-plan.md). Cada prueba crea su servidor en memoria, un teléfono y un escritorio de Ana y un cliente de Bruno. La pausa de transporte se libera mediante una promesa controlada por el test. Los datos desaparecen al terminar el proceso.

## Reproducir desde la raíz

Con Node 24 y las herramientas de desarrollo del repositorio:

    node --test labs/saas-03a/contrato.test.mts
    npx --no-install tsc --ignoreConfig --strict --target es2024 --module nodenext --rewriteRelativeImportExtensions --types node --outDir /tmp/taskflow-03a-build labs/saas-03a/*.mts
    node --test /tmp/taskflow-03a-build/contrato.test.mjs

## Qué observar

- Tras perder el acuse, la cola retiene la operación con su clave original. Un reintento devuelve el recibo y ambos dispositivos reciben una sola creación y una reserva. La tarea sigue pendiente.
- Cambiar de cuenta con descarte explícito invalida la sesión anterior, vacía la vista y la cola, y descarta respuestas tardías. Ana y Bruno pueden reutilizar el ID local y la clave de operación en sus agendas independientes.
- Una escritura con revisión antigua conserva el borrador para que el usuario lo resuelva. El replay de una creación devuelve su recibo histórico y deja vigente el borrado posterior.
- Dos clientes restauran las mismas filas ficticias en un tablero. Se conserva la edición intermedia y la fuente. Reutilizar la clave con otro contenido produce conflicto.

## Frontera del contrato

El laboratorio usa un calendario por actor, identificadores locales y un desplazamiento interno por cliente. Las sesiones son símbolos emitidos por el doble. El objeto Task se limita a título, completado y bloque en minutos del día. El lector de filas recibe un identificador estable de archivo suministrado por el test. Quedan para el adaptador los UUID remotos, zona horaria, normalización completa de Todo, cursores opacos ligados al actor, paginación y paridad con [OpenAPI](../../docs/backend/openapi.json). Quedan pendientes la vista previa y validación de backups v1/v2, múltiples tableros, retención, recuperación tras reiniciar un proceso y resolución interactiva de conflictos.

Las pruebas ejercitan reglas de cliente y de dominio con datos ficticios. La siguiente puerta exige repetir el aislamiento con sesión verificada, transacciones y políticas reales bajo el rol de aplicación. Este incremento no activa HTTP, cuentas, base de datos ni almacenamiento persistente.
