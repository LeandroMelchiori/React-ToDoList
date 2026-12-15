# SAAS-06 · Hoy con actualización automática

Desde la raíz, con los [requisitos locales de SAAS-05](../saas-05/README.md), ejecutar:

    python labs/saas-06/browser_lab.py

El runner prepara PostgreSQL temporal, el adaptador de SAAS-04 en loopback y tres perfiles de Chromium. CHROMIUM permite seleccionar un ejecutable local. Los tokens ficticios se entregan en memoria mediante una función que solo instala el runner en el origen del ensayo. No se ofrece una ruta HTTP de login. La salida detiene los servicios y elimina el clúster.

## Recorrido y estados

Hoy lee el feed personal al abrir, al recuperar la red y 1,2 segundos después de terminar cada consulta. Una revisión visible se actualiza aunque el segundo cliente no interactúe con la pantalla. Una lista idéntica mantiene sus nodos y el foco. Cada lectura tiene un límite de ocho segundos.

Ante una desconexión se conservan en memoria los últimos datos visibles, se indica «Lectura pendiente» y se bloquean las escrituras hasta recibir una lectura válida. Un envío en curso muestra «Guardado pendiente de confirmación». Si falta el acuse, el formulario permite reintentar los mismos datos con la misma clave mientras permanezca abierto. No hay cola durable ni envío automático de ediciones offline. Cerrar la sesión local invalida la generación de lecturas y vacía lista, próximo bloque y formulario antes de abrir otra sesión.

La prueba crea una tarea desde el móvil de Ana y la ve automáticamente en el escritorio. Corta la red del escritorio, verifica su indicador y botón de creación deshabilitado, reserva desde el móvil y recupera la conexión. El escritorio recibe la reserva y mantiene la tarea pendiente. Para el cambio de cuenta, Playwright retiene una respuesta auténtica de Ana después de recibirla del servidor. Se cierra Ana, se abre Bruno en la misma página y recién entonces se entrega la respuesta anterior. Un observador del DOM y el conteo final comprueban que la tarea de Ana no vuelve a mostrarse. Se verifica el retorno de la respuesta marcada y una consulta posterior. No se recarga la página en el recorrido.

## Checklist antes de un piloto real

| Evidencia disponible | Pendiente |
| --- | --- |
| [#9](https://github.com/LeandroMelchiori/React-ToDoList/pull/9) define fases; [#10](https://github.com/LeandroMelchiori/React-ToDoList/pull/10) prueba Hoy; [#11](https://github.com/LeandroMelchiori/React-ToDoList/pull/11) documenta contrato y puertas. | Validar comprensión del recorrido con personas y un teléfono físico. |
| [#12](https://github.com/LeandroMelchiori/React-ToDoList/pull/12) prueba conflictos y reintentos en memoria; [#13](https://github.com/LeandroMelchiori/React-ToDoList/pull/13) compara backups, zonas y cursores. | Acordar alcance offline, tratamiento de cambios sin confirmar, expiración de cursores y recuperación con snapshot. |
| [#14](https://github.com/LeandroMelchiori/React-ToDoList/pull/14) ejecuta RLS y rollback en PostgreSQL; [#15](https://github.com/LeandroMelchiori/React-ToDoList/pull/15) recupera un recibo tras perder el acuse HTTP. | Vincular identidad verificada al actor y ejercitar revocación, concurrencia y restauración con el adaptador real. |
| [#16](https://github.com/LeandroMelchiori/React-ToDoList/pull/16) verifica Hoy entre perfiles con actualización manual; SAAS-06 añade lectura automática, reconexión y descarte de respuestas tardías. | Medir carga, definir paginación y política de sondeo en segundo plano; probar cierre y revocación entre pestañas. |

El cierre de sesión de este ensayo retira el token de la UI. La revocación remota y la durabilidad frente al cierre del proceso requieren otras pruebas.
