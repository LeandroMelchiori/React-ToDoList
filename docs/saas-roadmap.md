# TaskFlow SaaS · Hoja de ruta de producto

**Estado:** borrador de coordinación, 15 de diciembre de 2026. Define propuestas y orden de trabajo, no autoriza implementaciones, fusiones ni despliegues. Lite sigue siendo la versión local y gratuita; su publicación se decide por separado.

## 1. Qué estamos construyendo

TaskFlow ayuda a decidir qué hacer, encontrar tiempo para hacerlo y, más adelante, coordinar horarios con otras personas sin exponer toda la agenda. La SaaS debe sentirse más simple de usar que Lite, aunque haga más por detrás.

| Estado | Alcance |
| --- | --- |
| **Existe en Lite** | Tareas, proyectos, etiquetas, subtareas, prioridades, recordatorios locales; eventos, horarios recurrentes, excepciones, períodos y bloques; agenda, lista, tablero y filtros; respaldo JSON, ICS, modo offline, tema claro/oscuro y pedidos manuales. |
| **Diseñado, no activo** | Base multiusuario, modelo de permisos y disponibilidad, contrato API y estrategia de sincronización. No equivalen a cuentas, API ni nube funcionando. |
| **Primera beta propuesta** | Agenda personal por invitación, misma agenda en dos dispositivos, importación opcional desde Lite y «Encontrar tiempo» como primera diferencia visible. |
| **Después de la beta** | «En espera», revisión semanal, disponibilidad entre dos personas, grupos y reuniones. |
| **Por validar** | Objetivos y hábitos, Google Calendar conectado, Gmail/GitHub como fuentes, registro público y suscripciones. |

Fuentes: [base local y entrega de Lite](local-base.md), [base multiusuario](backend/architecture.md), [propuesta de integraciones (PR #6)](https://github.com/LeandroMelchiori/React-ToDoList/pull/6). Este archivo ordena decisiones de producto; el documento técnico conserva contratos e invariantes. No duplica el detalle del PR #6.

## 2. Interfaz: qué aparece primero

- **Hoy:** próximo compromiso, vencimientos y bloques del día. Una acción principal: **Crear**. Separar «vence hoy», «tiene tiempo reservado hoy» y «está hecha».
- **Agenda:** día en móvil y semana en escritorio. Desde un bloque libre o una tarea, programar; dejar mes, tres días y filtros como modos de consulta, no destinos principales.
- **Tareas:** título, estado y fecha como base. Mostrar etiquetas, subtareas y acciones secundarias al abrir el detalle o cuando aporten contexto. Crear una tarea pide nombre; crear un evento, nombre e intervalo. No pedir metadatos de entrada.
- **Ajustes → Datos:** importación, exportación y respaldo siguen localizables sin competir con la tarea del momento. Pedidos permanece en Lite; en la SaaS personal solo se considera como módulo opcional.

## 3. Fases y cómo saber si terminamos

| Fase | Entrega | Criterio de salida |
| --- | --- | --- |
| **P0 · Prototipo** | Hoy → crear tarea → reservar bloque, con datos ficticios; móvil y escritorio. No requiere backend. | En 390 × 844, se ve una tarea y el próximo compromiso sin scroll con el ejemplo normal; hay una acción principal; se distingue un vencimiento de un bloque; se puede cancelar o deshacer la reserva sin completar la tarea. Probar teclado, modo oscuro y estado vacío. |
| **P1 · Beta personal** | Cuenta privada por invitación, agenda personal en dos dispositivos, importación desde Lite y «Encontrar tiempo». | Una tarea y su reserva aparecen en el segundo dispositivo; otra cuenta no las puede ver. Reimportar el mismo respaldo no duplica ni borra el origen. La interfaz distingue sincronizando, sin conexión y conflicto; documentar qué escribe o queda pendiente offline. |
| **P2 · Seguimiento y coordinación** | Probar «En espera» y revisión semanal sin sumar navegación. Luego comparar libre/ocupado entre dos contactos; grupos y reuniones después de validar ese flujo. | Vuelve el pendiente al llegar su fecha de seguimiento; la revisión distingue plan de ejecución. El destinatario autorizado ve intervalos, no detalles; revocar corta acceso. Una propuesta no reserva por sí sola; toda confirmación revalida disponibilidad. |
| **P3 · Extensiones** | Evaluar objetivos, hábitos y tiempo real. ICS antes de sincronizar Google Calendar; Nanami y su integración MCP quedan fuera del alcance acordado. Registro público y suscripciones como decisiones aparte. | Cada integración tiene caso de uso y pruebas propias de permisos, revocación y recuperación. Ninguna es requisito para usar Lite ni para usar la agenda personal. |

**Encontrar tiempo (P1):** desde una tarea, pedir duración y fecha límite; sugerir hasta tres huecos que respeten compromisos y la disponibilidad configurada. Mostrar por qué encajan y ofrecer un estado claro si no hay huecos. Un vencimiento sin reserva no ocupa tiempo. Ninguna sugerencia crea un bloque hasta confirmarla, y al confirmar se vuelve a comprobar el hueco.

**En espera (P2):** estado y fecha de seguimiento elegida por el usuario. **Revisión semanal (P2):** mostrar planificado, realizado y sin lugar; permitir reprogramar, dejar sin fecha o archivar. Nunca contar un bloque como ejecución automática.

## 4. Trabajo entre varias IA

Usar el **PR de cada tarea** como registro de cambios y resultados, no la memoria de un chat. Una IA responsable por tarea, rama y conjunto de archivos; una segunda IA puede revisar sin editar la misma rama. Si dos tareas tocan el mismo componente o contrato, hacerlas en serie o acordar primero una interfaz estable. No abrir dos implementaciones de la misma función.

| ID | Tarea inicial | Qué puede avanzar en paralelo | Entrega |
| --- | --- | --- | --- |
| **SAAS-01** | Diseñar/prototipar Hoy y reserva | Puede ir en paralelo con SAAS-02, sin editar la app existente. | Prototipo aislado, capturas móvil/escritorio y notas de recorrido. |
| **SAAS-02** | Revisar contrato y secuencia de cuenta, importación y sync | Solo análisis técnico y casos de prueba; no activar proveedores. | Riesgos, decisiones pendientes y pruebas de dos usuarios y dos dispositivos. |
| **SAAS-03** | Implementar el primer recorrido | Después de acordar SAAS-01 y el contrato pertinente de SAAS-02. | Rama propia, PR en borrador y evidencia de las pruebas P0/P1 que correspondan. |

**Ficha para copiar al asignar una tarea**

```text
ID y resultado esperado:
Repositorio y rama/commit base comprobados:
Responsable único y revisor:
Archivos que se pueden tocar y dependencias:
Qué queda explícitamente fuera:
Criterios de aceptación y pruebas:
Entrega: PR/commit, capturas o corrida, probado/no probado y decisiones.
```

Antes de empezar, verificar ramas y PR abiertos. Al entregar, separar «implementado», «probado» y «pendiente». No incluir datos reales o secretos. No cambiar Lite ni sus PR de cierre, no fusionar a `main`, no publicar y no abrir servicios sin decisión de Sacha. No asumir que #6, #7, #8 ni el #4 del catálogo ya entraron; confirmar su estado antes de elegir una base de implementación.

## 5. Estado de revisión de la beta personal

| Borrador | Implementación y evidencia | Pendiente |
| --- | --- | --- |
| [#29](https://github.com/LeandroMelchiori/React-ToDoList/pull/29) · `aad0011` | Vite 8.3.7 y parse5 8.1.1, auditoría y CI del PR aprobados. Fusionado exclusivamente por autorización de Sacha en `37c70cde1a8441d02effbebe7e43f5d3c9a83f0f`. | Verificar CI de main y despliegue de Lite tras la fusión. |
| [#28](https://github.com/LeandroMelchiori/React-ToDoList/pull/28) · `4b20b05` | Hoy, reserva, importación JSON de Lite, seguimiento, revisión semanal, aislamiento por titular, reintentos y conflictos. PostgreSQL y Chromium con identidades ficticias. | Origen HTTPS privado autorizado e ingreso del titular en celular y computadora. |
| [#30](https://github.com/LeandroMelchiori/React-ToDoList/pull/30) · `8f7e74e` | Formación opcional, prácticas, dominio, repasos e intercambio JSON v1/v2. La prueba de reapertura rápida del importador fallaba con dos diálogos; la corrección mantiene uno y conserva el foco. | Aceptación física y lector de pantalla. |
| [#31](https://github.com/LeandroMelchiori/React-ToDoList/pull/31) · `2a2f8d6` | ICS con vista previa, confirmación, zona local y reimportación. Los días completos ocupados exigen consentimiento; las series UTC admitidas se expanden en una ventana acotada. | Validar archivos de interés del titular. Los límites de recurrencia y zona están documentados en #31. |
| [#27](https://github.com/LeandroMelchiori/React-ToDoList/pull/27) · `b23343d` | Laboratorio separado. Permisos, revocación, reuniones y reservas probados en dos procesos HTTP sobre PostgreSQL. CI verde. | Una decisión posterior sobre el producto de equipo. La beta personal sigue siendo de un titular. |

### Ensayo conjunto y orden propuesto

1. #29 se fusionó por autorización expresa el 29/12/2026; es exclusivamente una corrección de dependencias de Lite. #28 ya incluye sus correcciones y su propio ajuste de Koa para el emisor ficticio; sigue en borrador. Los fallos del CI de #9 anteriores (ejecuciones 52625561085, 52626435057 y 52628326515) corresponden a la auditoría de Vite y parse5 en main antes de #29. Comprobar el CI con la base corregida; no se autoriza integrar los otros PR.
2. Sobre #28, tomar #30 y después incorporar #31 en una copia de ensayo. Ambas extensiones parten del mismo HEAD de #28. No hace falta integrar la cadena de prototipos y laboratorios.
3. Resolver tres archivos de saas/personal. En app.js conservar ambos imports e inicializadores, el manejo de conflicto de Formación y la presentación de días completos. En index.html conservar una sola vista Hoy y una sola acción Importar desde Lite, con las secciones Formación y Calendario ICS independientes. En server.mjs mantener la autorización por titular antes de ambos módulos, añadir las tres operaciones ICS junto a formación y conservar los límites HTTP de 2 200 000 bytes para formación y vista previa/confirmación ICS, 1 100 000 para importación Lite y 4096 para el resto.
4. La resolución inicial reprodujo el árbol `2426a9ca22a63b72af135ef198513834630f84e3` usando #30 en `af2f60d`. La regresión del importador se aisló en #30. El árbol final local con el arreglo es `1228b0ef90da7e455e5ca41c610b84ef6775a1af`. Estas son huellas Git de árboles locales, no commits publicados. El diff funcional respecto de #28 queda en saas/personal.
5. Desde Hoy en Chromium, una ficha produjo una tarea; el segundo perfil importó un ICS y Encontrar tiempo ofreció el hueco siguiente. La reserva persistió como pendiente y la práctica conservó su contador. Pasaron JSON de Formación y Lite, reimportación ICS, conflictos entre perfiles, reintento tras una respuesta perdida, seguimiento, revisión semanal y OIDC de prueba (acceso denegado, cierre y reingreso). Sobre el candidato se ejecutaron tipos, builds, auditorías, 204 unitarias raíz, 33 E2E raíz y 17 pruebas de dominio personal. Tras el arreglo específico se recompiló la beta y se repitió el recorrido de Formación tanto aislado como combinado. La combinación solo se probó en local.
6. La siguiente puerta es la aceptación privada del titular en sus dos dispositivos, siguiendo saas/personal/aceptacion.md. Integrar, desplegar o eliminar ramas son decisiones separadas.

Tras aprobación y una revisión de referencias y dependientes, podrían archivarse las ramas históricas prototype/saas-01-hoy, review/saas-08-personal y las etapas feature/personal-* ya consolidadas hasta #26. Conservar la evidencia de los PR y revisar los cambios exclusivos (incluidos los ensayos de despliegue) antes de cualquier limpieza. Las ramas activas de #27–#31 y el roadmap siguen como referencias de revisión.

### Repetición integral sobre el árbol final

El ancestro común de Formación y Calendario fue #28 en `4b20b054a5bfc7f31e2492574b29d95959a884b9`; los extremos comprobados fueron #30 en `8f7e74e7360a9b438c91b7b0d42bd754f0bbacfa` y #31 en `2a2f8d6d3b9691366a3f77030df62fdb77908d38`. Para reproducir el ensamblado en un clon descartable con el parche de integración guardado localmente:

```sh
git fetch origin refs/pull/30/head
git checkout --detach 8f7e74e7360a9b438c91b7b0d42bd754f0bbacfa
echo "bab90e4f2a9324ab8c085aefe4c73bf9907c27f9333847087f04a69dd3b4baa7  $PARCHE" | sha256sum -c -
git apply --index "$PARCHE"
test "$(git write-tree)" = 1228b0ef90da7e455e5ca41c610b84ef6775a1af
```

Sobre ese árbol se instalaron ambos lockfiles con `npm ci`. Las dos auditorías devolvieron cero vulnerabilidades. Pasaron el typecheck raíz, ambos builds, las 204 pruebas raíz, las 33 E2E Chromium y las 17 pruebas de dominio de la beta. En PostgreSQL descartable y Chromium se repitieron Formación y su importador JSON, importación Lite, reimportación ICS, Encontrar tiempo y reserva, conflicto entre clientes, reintento tras respuesta perdida, seguimiento, semana y OIDC de prueba sobre HTTPS local. Para reproducir los recorridos, desde saas/personal usar formacion-check.mjs, import-check.mjs, oidc-check.mjs y local-demo.mjs con --check, --check-ics, --check-conflict, --check-create-retry, --check-wait y --check-week con los entornos de prueba documentados. Queda pendiente la aceptación del titular con sus dispositivos.

### Creación interrumpida y revisión móvil de Hoy

En Chromium con dos perfiles del titular ficticio y PostgreSQL, interceptar una sola solicitud a /api/create. En el primer ensayo se dejó confirmar la transacción antes de cortar la respuesta. Tras recargar y volver a crear desde Hoy con el mismo nombre se observaron dos claves y dos tareas en el segundo perfil. En el segundo se cortó la solicitud antes de enviarla al servidor. Cerrar el formulario, abrirlo y volver a crear produjo dos claves y una tarea. En ambos casos la segunda solicitud requirió pulsar Crear. El recibo persistente protege el reintento con el diálogo abierto. Al cerrar o recargar se pierde la referencia a ese recibo.

**Criterio de salida del diagnóstico inicial.** Una recuperación completa requiere una consulta de recibo autorizada por el servidor. Guardar solo un identificador opaco de intento, acotado a sesión/titular, antes del POST; excluir título, notas y borrador. Al regresar, ofrecer una consulta explícita. Si hay recibo, mostrar la tarea existente. Si la consulta aún no encuentra recibo, permitir al titular volver a introducir el título y confirmar con la misma clave: una respuesta tardía nunca debe producir otra tarea. Mantener separada la acción de crear otra tarea deliberadamente, incluso con el mismo título. Verificar recarga, cierre, reinicio, cambio de identidad, recibo tardío y fallo de almacenamiento; limpiar la marca al resolver o cerrar sesión. En esa revisión todavía faltaba este protocolo; el resultado posterior se registra abajo. Deducir el resultado por el título o conservar una clave global no satisface el criterio.

En Hoy combinado, Tab recorrió las acciones de tarea, revisión semanal, Formación, Calendario ICS e importación Lite. Enter abrió ambas secciones opcionales. En 320 y 390 px el selector de archivo ICS expandía el documento a 393 px. El ajuste de #31 en `586829156cde19317dd77c2aec62d5d367f68606` limita su ancho. Con ambas secciones abiertas, Chromium midió 320/390/1280 px de documento en los respectivos anchos y axe informó cero infracciones en las vistas examinadas. Pasó el recorrido ICS con previsualización, cancelación, reimportación y reinicio. La prueba se hizo con teclado y automatización, sin lector de pantalla ni dispositivos físicos.

El parche original sigue válido para el árbol anterior. Desde el mismo #30 corregido, aplicar el parche local beta-personal-calendario-movil.patch (SHA-256 `c8d97d5ce2b02ab83f4f4f2b6ab80ed504a91e4cd99bb6903ba5bb435b87e392`) reproduce el árbol `b57e9bb7544cd9d26e9ad428192c00323b5bdac2` con git apply --index y git write-tree. Las pruebas de este incremento se concentraron en los recorridos afectados.

### Recuperación explícita implementada en #28

El commit `bcb0417adfa241df7630ade5d0a382ebba6e73d6` agrega Consultar creación pendiente en Hoy. Antes de enviar, la pestaña conserva únicamente el UUID de la tentativa bajo un espacio opaco. En OIDC el espacio cambia al ingresar y al salir se elimina la marca. El servidor obtiene el titular de la sesión, consulta su recibo y exige UUID para toda creación. Si no hay recibo, el titular vuelve a introducir el nombre y confirma el mismo intento. La reconexión no escribe. Si el navegador bloquea el almacenamiento, se informa el problema y no se envía la creación. Cerrar toda la pestaña puede perder su almacenamiento de sesión. En OIDC un reinicio invalida la sesión: tras reingresar, revisar las tareas sincronizadas antes de iniciar otra operación.

La regresión falló primero en el código anterior por ausencia del control de consulta. En PostgreSQL efímero y Chromium pasaron `local-demo.mjs --check-recovery` y `--check-create-retry`: corte antes y después de guardar, cierre/recarga, consulta por teclado, reinicio con sesión ficticia vigente, copia de pestaña con solicitud tardía, identidad ajena, rechazo de solicitud sin UUID, conflicto por título distinto (409), bloqueo del almacenamiento y creaciones deliberadas homónimas. `oidc-check.mjs` verificó dos sesiones independientes, logout con marca pendiente, denegación y reingreso tras reiniciar.

Sobre #28 pasaron 204 unitarias y 33 E2E raíz, tipos, ambos builds, 6 pruebas personales y dos auditorías sin hallazgos. Sobre la combinación local con #30 `8f7e74e` y #31 `5868291` pasaron el build personal, 17 pruebas de dominio y los recorridos de recuperación, OIDC, Formación, JSON Lite e ICS. Se conservaron ambas extensiones al resolver local-demo.mjs, server.mjs y store.mjs. El parche beta-personal-recuperacion.patch aplicado con git apply --index sobre #30 reconstruye el árbol `7e2c957d9d8e3e1ef5a2ee5b92ba77af6b90223d`; SHA-256 del parche `e9ce598e46349c51a80cec82c4175fb812628f25c662ed8a4662ee782f7a21aa`.

### CI alojada de la beta personal

El único cambio de [`02876ca`](https://github.com/LeandroMelchiori/React-ToDoList/commit/02876caa359f6e80ee44616ae13fe5471366b50f) en #28 es el workflow de la beta. Se ejecuta para pull requests hacia main con cambios en saas/ o en su propio archivo, con un trabajo por PR, Ubuntu 24.04 estándar, permiso de lectura y límite de 15 minutos.

La [corrida 52669248413, trabajo 162996225153](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52669248413/job/162996225153) finalizó correctamente. Pasaron las instalaciones y auditorías de ambos lockfiles, el build y dominio personal, la recuperación y el reintento en Chromium con PostgreSQL efímero y el ingreso y cierre de sesión con OIDC ficticio. La corrida corresponde a #28. La prueba conjunta de Formación y Calendario sigue identificada por el árbol local `7e2c957d9d8e3e1ef5a2ee5b92ba77af6b90223d` y su parche indicados arriba. Sigue pendiente la aceptación privada del titular en dos dispositivos.

### Consolidación y fusión autorizada de la beta personal (30/12/2026)

Sacha autorizó la integración de #28, #30 (Formación) y #31 (Calendario ICS). El candidato [`672bfff`](https://github.com/LeandroMelchiori/React-ToDoList/commit/672bfffe77b5e40f3cf6c4145204670662eca96e) conserva sus tres historiales y reproduce exactamente el árbol local validado más el workflow SaaS de #28. La comparación con `main` anterior (`37c70cd`) mostró cambios solo en `saas/personal`, `saas/review` y `.github/workflows/beta-personal.yml`; no cambió el código de Lite ni sus dependencias. El árbol Git `ff66499784cae1efcf9b1293c949b4e8733318cc` coincide con el merge simulado y con el resultado real.

Antes de fusionar quedaron verdes [CI SaaS 52682425878](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52682425878) y [CI raíz 52682425874](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52682425874). El PR #28 se fusionó a `main` en [`809f0fa`](https://github.com/LeandroMelchiori/React-ToDoList/commit/809f0fae3a01b0d192991a2eb4a77029753699a7); #30 y #31 se cerraron como integrados en #28. El laboratorio #27 queda separado. No se desplegó SaaS ni se activó infraestructura; la aceptación del titular en dos dispositivos con origen HTTPS privado y cuenta real continúa pendiente. Este documento continúa en revisión en #9.

### Agenda y Tareas · siguiente incremento (30/12/2026)

Tras la consolidación de la beta, se confirma la prioridad de pasar de Hoy a un gestor cotidiano. Conservamos la navegación **Hoy · Agenda · Tareas**, dejando el formulario inicial breve y los detalles a demanda. El [PR #32](https://github.com/LeandroMelchiori/React-ToDoList/pull/32) parte de `809f0fa` y contiene el primer checkpoint `079fe235bff6a4b12018547f3c519d31a14f99e5`: Tareas independiente de Hoy y edición de título, vencimiento, prioridad y estado, con huella de revisión por titular. Su CI SaaS inicial (52684891007) fue verde, pero no equivale a una aceptación completa.

**Defecto reproducido en el primer checkpoint:** en ese checkpoint, archivar desde Tareas conserva una reserva futura que desaparece de Hoy pero bloquea Encontrar tiempo y permanece planificada. Reproducción de dominio con reloj fijo 02/07/2026 12:00 UTC, tarea A reservada 13:00–14:00 y tarea B buscando 60 minutos en esa franja: desde Tareas queda 1 reserva, 0 huecos y A en planificadas; desde Revisión queda 0 reserva, 1 hueco y A sale de planificadas. Unificar ambas vías de archivado: avisar antes de liberar una reserva futura, conservar historial pasado y no modificar bloques al cambiar el nombre, prioridad o vencimiento ni al marcar realizada/reabrir. Incorporar una prueba que falle con la primera conducta. No fusionar #32 hasta resolverlo.

**Siguiente entrega:** Agenda muestra día en móvil y semana en escritorio, desplazamiento de fechas y volver a Hoy; orden cronológico por fecha/zona de la agenda, días completos y eventos que atraviesan medianoche, y distinción visual/textual entre compromisos, reservas y vencimientos sin reserva. Un vencimiento no ocupa un intervalo. No duplicar un compromiso de ICS al navegar. Mantener una UI vacía clara y navegación por teclado; no añadir acciones destructivas de eventos ni OAuth en este incremento. Tareas añade búsqueda y filtros sencillos por estado/prioridad/vencimiento, conserva archivo como vista explícita; subtareas y otros metadatos solo después de comprobar contrato, importación y aislamiento. Criterios: dos perfiles del mismo titular sincronizan cambios, otro no puede acceder; conflicto de edición no pierde cambios; navegación 320/390/1280 px, sin scroll horizontal ni escrituras automáticas al reconectar; pruebas de regresión en Chromium/PostgreSQL y CI de #32. Mantener un único PR en borrador por este incremento; no tocar Lite, #27, Nanami, OCI ni publicar SaaS.

### Resultado de la revisión de #32

| Criterio | Evidencia en el borrador |
| --- | --- |
| Archivar sin ocupación oculta | `6e43ded` comparte la operación entre Tareas y Revisión. Ambas avisan de la liberación de reservas aún no terminadas. Regresión a reloj fijo: el hueco vuelve a ofrecerse y se conserva el bloque histórico. Chromium/PostgreSQL verificó que la exportación deja de incluir la reserva liberada. Editar, realizar y reabrir mantienen los bloques. |
| Consulta de Agenda | `78cb9b7`: día en móvil, semana en escritorio, fecha local, anterior/siguiente y volver a hoy. Con fixtures ICS se comprobó un evento repartido entre dos fechas, el fin exclusivo de un día completo y la distinción entre reserva, compromiso y vencimiento. |
| Tareas | Búsqueda por nombre y filtros de estado, prioridad y vencimiento. Dos sesiones probaron conflicto y sincronización; identidad ajena denegada. Se verificaron archivo tras reinicio, teclado, ausencia de escrituras al reconectar y ancho de 320 px. |
| Regresiones | Pasaron 18 pruebas de dominio y los recorridos locales de Tareas, Agenda, revisión semanal, Formación, ICS y respaldo Lite. La automatización de Formación e importación selecciona controles dentro de su propio formulario. |
| CI y alcance | HEAD del [borrador #32](https://github.com/LeandroMelchiori/React-ToDoList/pull/32): `a8d10d7b099f51f0f3752cae773088d2f43b171e`. [CI raíz](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52709522723) y [CI SaaS](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52709524555) verdes. Agenda permite consulta; la reserva se hace desde Hoy. Quedan para revisión posterior las subtareas y la aceptación en dispositivos físicos. |


### Estabilidad verificada sobre `18c671a73b10f74d5c9c8973d964f3c87e4caad1`

- En 8 recorridos ordinarios por revisión (main `809f0fa` y #32 `21884dd`), la edición, la persistencia y la recarga dieron «Capacitaciones», pero el primer valor observable del campo era vacío en todos los montajes. Para controlar el orden, un MutationObserver enfoca y selecciona el input en su montaje, se espera que su valor sea «Talleres» y Chromium inserta «Capacitaciones» con el teclado. Antes del arreglo el efecto pasivo desplazaba la selección a [8,8]: 3/3 reproducciones de «TalleresCapacitaciones» en cada revisión. Después del arreglo la selección queda [0,8] y las 3/3 reproducciones reemplazan correctamente. También pasaron ocho repeticiones del E2E reforzado que compara valor inicial, reemplazo exacto, nombre persistido y valor tras recargar. Cambio aislado en `21d15fe`.
- Guardar con el nombre de subtarea vacío o solo espacios dentro de la checklist cerrada ahora expone y enfoca el campo inválido. Se conserva la tarea original. La regresión falló antes de `e3ddb34` y pasó en Chromium con PostgreSQL. Se verificaron las operaciones de subtareas desde dos perfiles, rechazo de otra identidad, conflicto de revisión, Agenda, ICS, Formación e importación Lite. Pasaron las 19 pruebas personales de dominio.
- Ambas CI encontraron un bloqueo posterior en la auditoría raíz. El commit `18c671a` actualizó solo las dos resoluciones transitivas de desarrollo de ws (7.5.16 y 8.23.4). Ambas auditorías locales informaron cero vulnerabilidades. Pasaron la [CI raíz](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52908097522) y la [CI SaaS](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52908097552) del mismo HEAD. La beta sigue en el borrador #32; main continúa en `809f0fa`.

### P3 · Diseño inicial de objetivos y hábitos

El [ensayo del balance semanal](objetivos-personales.md) usa objetivos privados por semana local y separa meta, reservas seleccionadas y actividad realizada. Se ejecutó en PostgreSQL con tablas temporales y datos ficticios. El borrador #32 incorpora la persistencia, la API privada y la interfaz bajo Revisión semanal.

En [#32](https://github.com/LeandroMelchiori/React-ToDoList/pull/32), `3430a2c` incorpora metas en minutos o sesiones, reservas elegidas y registros explícitos del titular. `3064225` incorpora el ensayo reproducible con Chromium y PostgreSQL mediante `NODE_ENV=development node local-demo.mjs --check-goals` desde `saas/personal`, después del build y con la base descartable configurada como en la CI SaaS.

| Criterio | Resultado |
| --- | --- |
| Semana local en Buenos Aires | Con meta de 180 minutos, dos bloques aportaron 120 planificados y el registro explícito aportó 60 realizados. Al mover el primer bloque a la semana siguiente quedaron 60 planificados y 60 realizados. Para la meta de dos sesiones el balance pasó de 2/1 a 1/1. |
| Persistencia y concurrencia | Chromium a 390 y 1280 px, dos perfiles, teclado, consulta tras recarga y reinicio, rechazo de identidad ajena y conflicto al guardar una versión vieja. Repetir el registro con la misma UUID conservó una práctica. Archivar la tarea liberó el bloque futuro y conservó lo realizado. |
| Regresión | Pasaron [CI raíz](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52936171351) y [CI SaaS](https://github.com/LeandroMelchiori/React-ToDoList/actions/runs/52936171388) en el mismo HEAD. |
| Pendiente | Aceptación del titular con dos dispositivos físicos. Las metas y los hábitos de esta entrega se configuran por semana; las prácticas se registran manualmente. |
