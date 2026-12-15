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
| **Por validar** | Objetivos y hábitos, Google Calendar conectado, Gmail/GitHub como fuentes, Nanami/MCP, registro público y suscripciones. |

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
| **P3 · Extensiones** | Evaluar objetivos, hábitos y tiempo real. ICS antes de sincronizar Google Calendar; Nanami opcional y con permisos acotados. Registro público y suscripciones como decisiones aparte. | Cada integración tiene caso de uso y pruebas propias de permisos, revocación y recuperación. Ninguna es requisito para usar Lite ni para usar la agenda personal. |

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

**Primero:** SAAS-01, prototipo aislado. Decisiones que siguen abiertas: base de la rama de implementación, proveedor de identidad/base remota, alcance offline de beta y momento de abrir acceso público. Ninguna bloquea el prototipo.
