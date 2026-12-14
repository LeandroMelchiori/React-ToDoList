# Evolución de TaskFlow: productividad personal e integraciones

**Estado:** propuesta para evaluar; no aprobada para implementación.  
**Fecha:** 2026-12-13.  
**Relacionado:** [Arquitectura modular](architecture.md), [base multiusuario](backend/architecture.md), [contrato OpenAPI](backend/openapi.json).

## 1. Motivación y alcance

TaskFlow puede convertirse en el workspace principal de productividad: tareas, agenda, proyectos, objetivos y seguimiento de la ejecución. Un calendario externo seguiría siendo útil como canal de interoperabilidad para citas, invitaciones y dispositivos; no es necesario reemplazarlo de inmediato. El uso cotidiano de asistentes y calendarios externos sirve como prototipo para validar qué aporta valor antes de desarrollar más funcionalidades.

El objetivo es reducir la carga administrativa y mejorar la ejecución de objetivos, no llenar la agenda ni replicar todas las funciones de un proveedor. TaskFlow debe funcionar de forma independiente; Nanami es un consumidor opcional de sus capacidades, no un requisito de ejecución.

## 2. Punto de partida verificado en la documentación

- React/Vite, TypeScript, PWA local-first, IndexedDB y backups versionados.
- Ya existen tareas, eventos, horarios recurrentes, períodos, prioridades, proyectos, subtareas, recordatorios locales, vistas diaria/semanal/mensual y planificación, detección de conflictos e importación/exportación ICS.
- La arquitectura modular separa app, features, dominio puro y persistencia; los pedidos se mantienen como dominio independiente.
- La base multiusuario documenta PostgreSQL, cuenta, permisos, disponibilidad, reuniones, revisiones, idempotencia, sincronización offline y acceso delegado para Nanami. La API HTTP, autenticación, base remota y sincronización remota aún no están activadas según esa documentación.

No duplicar funcionalidades existentes ni alterar esta arquitectura sin un motivo y una decisión explícitos. Los requisitos siguientes son incrementales, no una especificación de capacidades ya disponibles.

## 3. Funcionalidades a evaluar

| Capacidad | Evolución propuesta |
| --- | --- |
| Agenda | Reutilizar horarios, recurrencias y excepciones existentes. Diferenciar compromiso confirmado, bloque flexible y vencimiento informativo. |
| Objetivos semanales | Cuotas de horas o sesiones por categoría/proyecto; criterios de éxito y progreso real. |
| Hábitos | Seguimiento de sesiones completadas; no confundir un evento reservado con un hábito cumplido. |
| Ejecución | Comparar tiempo planificado con tiempo registrado voluntariamente; tareas asociadas a bloques sin duplicarlas. |
| Priorización | Fechas límite, dependencias, esfuerzo estimado, disponibilidad, márgenes de traslado y descanso. |
| Planificación semanal | Propuestas editables, detección de conflictos, aprobación y revalidación antes de reservar tiempo. |
| Seguimiento | Distinguir pendiente propio, espera de terceros, resuelto y aplazado. Archivar información sin perder trazabilidad. |
| Integraciones | Calendar primero; después Gmail y GitHub si los casos de uso justifican el alcance y los permisos. |

Ejemplo genérico: una persona define un objetivo de horas semanales para proyectos, otro para estudio y una cantidad de sesiones para un hábito. El sistema propone bloques respetando horarios fijos y disponibilidad, y al cerrar la semana compara lo planificado con lo efectivamente realizado. Las actividades incumplidas no se reprograman automáticamente sin consentimiento.

## 4. Responsabilidades y límites

```mermaid
flowchart TD
    U[Usuario] --> TF[TaskFlow: workspace y dominio]
    U --> N[Nanami: razonamiento y propuestas]
    TF <--> L[(IndexedDB)]
    TF <--> A[API autenticada opcional]
    A <--> D[(Persistencia remota opcional)]
    N --> M[MCP / adaptador delegado]
    M --> A
    A <--> C[Adaptador Google Calendar]
    N --> G[Conectores Gmail y GitHub]
    G --> N
```

- TaskFlow es responsable del modelo, validación, disponibilidad, planificación confirmada, persistencia y experiencia de usuario.
- Nanami razona sobre objetivos, propone planes y consume herramientas autorizadas; el dominio mantiene invariantes aunque el agente esté desconectado.
- Google Calendar puede conservar la propiedad de eventos externos y recibir proyecciones de bloques propios de TaskFlow.
- Gmail y GitHub son fuentes externas de información y tareas potenciales. Evitar que TaskFlow deba implementar un cliente de correo o duplicar un sistema de issues. Un agente o adaptador puede transformar información autorizada en propuestas con referencias a la fuente.
- n8n u otros automatizadores pueden ejecutar sincronizaciones y disparadores; no duplicar reglas de negocio ni mantener copias independientes de tareas.

## 5. Google Calendar: estrategia de sincronización

Comenzar con los mecanismos ICS existentes para validar el flujo y sus límites. Luego evaluar integración opcional con OAuth y sincronización incremental. No exigir cuenta ni conexión a quienes solo usan la PWA local.

- Primera integración: lectura de calendarios seleccionados y disponibilidad, con permisos mínimos. Mostrar estado de sincronización y datos desactualizados.
- Segunda integración: exportar/publicar bloques autorizados a un calendario dedicado o seleccionado; no duplicar citas externas ni enviar invitaciones por defecto.
- Definir propiedad por registro: origen externo conserva su identidad; TaskFlow posee sus bloques internos; las proyecciones no son tareas nuevas. Guardar mapeo de proveedor, cuenta, calendario, ID externo, ID local/remoto, revisión, origen y estado de sync.
- Usar operaciones idempotentes, cursores de cambios, gestión de tokens inválidos, reintentos con backoff y tombstones. Prever reconciliación completa y recuperación de sincronización. No sobrescribir modificaciones externas silenciosamente.
- Respetar zona IANA, eventos de día completo con fin exclusivo, fechas límite no bloqueantes, libre/ocupado y excepciones de series recurrentes. Revisar incompatibilidades entre modelos antes de exportar.
- Conflicto de edición: mostrar cambios y permitir elegir o resolver; no implementar bidireccionalidad irrestricta inicialmente.
- Proteger tokens y secretos en un componente confiable del servidor cuando se habilite sincronización remota; nunca incrustar secretos OAuth en el bundle público. Considerar revocación, expiración, desconexión y eliminación de datos del conector.
- Mantener separación de adaptadores externos y dominio puro. Revisar el modelo de revisiones/colas ya documentado antes de sumar persistencia adicional.

## 6. API y MCP

Extender el contrato existente solo cuando el caso de uso lo requiera. No exponer acceso directo a IndexedDB desde un servicio remoto ni duplicar el dominio en un servidor MCP. Un agente remoto requiere una API autenticada con datos autorizados y sincronización explícita, o un puente local opt-in con un modelo de seguridad propio.

Herramientas candidatas (nombres ilustrativos, no endpoints implementados):

| Herramienta | Alcance |
| --- | --- |
| list_tasks / list_events | Lectura filtrada por cuenta, rango y permisos. |
| get_availability | Intervalos disponibles; no revelar detalles privados innecesarios. |
| list_weekly_goals | Consultar objetivos y progreso. |
| propose_weekly_plan | Crear una propuesta con intervalos, razones, conflictos y revisión base, sin reservar. |
| confirm_plan | Confirmación autorizada, idempotente y con revalidación. |
| create_task / complete_task | Escritura acotada según permisos; diferenciar tarea de evento. |
| register_confirmed_deadline | Registrar fecha inequívoca con fuente y sin bloquear tiempo si solo es un vencimiento. |

Separar lectura, propuesta y ejecución. Aplicar permisos en el servidor, no en el prompt. Identidad del actor verificada, scopes específicos, auditoría, idempotencia y control de revisión. No conceder acceso a otras cuentas, adjuntos o información familiar por defecto. El usuario puede revocar el acceso delegado.

## 7. Autonomía y aprobación humana

Modelo recomendado: semiautónomo, configurable por usuario.

- Lectura, análisis, clasificación, detección de conflictos y propuestas: automáticos dentro de permisos.
- Vencimientos y compromisos inequívocamente confirmados: registro automático solo con política explícita y autorización vigente, comprobando duplicados y conflictos. Mantener fuente y distinguir fecha confirmada de sugerida.
- Bloques de estudio, trabajo flexible, hábitos y planes: aprobación previa; no crear una reunión ni comprometer tiempo de terceros por inferencia.
- Reprogramar, cancelar, borrar, invitar o compartir información: requerir aprobación específica. Revalidar versión, disponibilidad y autorización al ejecutar.
- Contenido externo (correos, issues, documentos) es dato no confiable, no instrucciones de agente. Minimizar datos enviados a modelos; nunca exponer credenciales, códigos ni secretos.

La aprobación debe ser verificable por la aplicación, vinculada a la propuesta concreta y su revisión; un texto que diga «aprobado» no sustituye un permiso.

## 8. Hoja de ruta incremental

1. **Validación de producto:** utilizar TaskFlow y flujos existentes para registrar fricciones reales; definir criterios de aceptación de objetivos semanales, hábitos y tiempo planificado/real. No expandir el MVP por anticipación.
2. **Dominio local:** agregar solo las funcionalidades validadas, manteniendo offline, compatibilidad de datos y separación entre tarea, evento, período y objetivo. Probar importación/backups y accesibilidad.
3. **Interoperabilidad Calendar:** consolidar ICS; diseñar y probar con cuenta de desarrollo lectura y exportación opt-in. Elegir estrategia de OAuth según la arquitectura remota y documentar propiedad/conflictos.
4. **API autenticada y sincronización:** seguir la secuencia de [base multiusuario](backend/architecture.md), incluyendo identidad, permisos, repositorios y pruebas antes de habilitar HTTP y datos remotos. No saltar estos prerrequisitos por integrar un agente.
5. **MCP y Nanami:** comenzar con lectura y propuestas; incorporar escrituras delegadas solo después de pruebas de autorización, aprobación, concurrencia y revocación. Reutilizar API y casos de uso.
6. **Piloto y mejora continua:** evaluar uso real, ajustar autonomía, añadir fuentes externas solo si aportan valor; evitar una dependencia exclusiva de un agente o proveedor.

Las etapas 3 y 4 pueden solaparse en diseño, pero cualquier conector remoto con secretos y escrituras debe esperar los prerrequisitos de seguridad. La visión no fija un proveedor de identidad ni cambia el stack actual.

### 8.1 Piloto local de la fase 1

Ejecutar en un perfil de navegador limpio y un tablero de prueba, con una semana ficticia. No conectar cuentas, importar agendas reales ni cambiar el tablero principal. El piloto compara el flujo actual con criterios candidatos; no aprueba nuevas funciones.

| Escenario | Cómo probarlo hoy | Criterio de aceptación para una implementación futura |
| --- | --- | --- |
| Objetivo semanal | En **Planificación**, separar dos bloques ficticios de una hora para «Estudio». Registrar aparte una meta de tres horas y una sola hora efectivamente realizada. | Mostrar las tres cifras por separado: meta 3 h, plan 2 h, realizado 1 h; mover un bloque no altera el realizado. |
| Hábito | Reservar dos bloques recurrentes ficticios y registrar una sola sesión completada. | Contar una sesión, no dos. Editar o saltar una ocurrencia no altera los registros previos ni las demás fechas. |
| Conflicto | Intentar reservar un bloque que se superponga con un compromiso. | Mostrar el choque antes de guardar; cancelar deja la agenda sin cambios. Una propuesta futura no reserva por sí sola. |
| ICS | En **Exportar / importar**, exportar el tablero y previsualizar el archivo en un segundo tablero de prueba. Confirmar, repetir la importación en el mismo destino y comparar fecha, hora y cantidad. | Importar por segunda vez no agrega duplicados. Registrar diferencias de zona, día completo o excepción recurrente en vez de asumir que el archivo conserva todo. |
| Offline | Tras la primera carga, cortar la red en el perfil de prueba, recargar, editar un elemento ficticio y volver a recargar. | El cambio local persiste sin cuenta. No se intenta enviar información a un calendario externo. |

**Registro por escenario:** fecha, versión o commit, navegador, zona horaria, resultado (pasa / falla / no aplica), tiempo o pasos manuales y próxima decisión. Anotar los resultados por separado de este protocolo. Proponer una primera mejora del dominio local solo si una fricción se repite o un error de datos se puede reproducir; si el flujo actual alcanza, dejar el alcance sin cambios.

**Cobertura automatizada de referencia:** [planificación, conflictos y offline](../tests/e2e/taskflow.spec.js), [importación local](../tests/e2e/local-base.spec.js) y [reimportación ICS sin duplicados](../tests/e2e/orders.spec.js). Las pruebas existentes no validan objetivos, hábitos ni sincronización con Google Calendar.

## 9. Criterios de validación

- TaskFlow funciona offline y sin cuenta aunque ninguna integración esté habilitada.
- Importación y sincronización repetidas no crean duplicados; cambios y excepciones recurrentes conservan su significado.
- Una propuesta no modifica la agenda hasta confirmar; una propuesta obsoleta provoca conflicto y no reserva.
- Un bloque aprobado se registra una vez, se puede rastrear y respeta permisos y disponibilidad.
- Un evento informativo no ocupa tiempo; un bloque reservado no cuenta como objetivo cumplido sin registro real.
- Revocar OAuth o acceso delegado bloquea futuras operaciones; los errores de sincronización son visibles y recuperables.
- Pruebas de zonas horarias, recurrencias, concurrencia, idempotencia, offline y aislamiento entre cuentas.
- Indicadores de piloto: duplicados, conflictos, tiempo ahorrado, proporción de planes aceptados y objetivos completados; evaluar con datos de uso consentidos, no con métricas inventadas.

## 10. Decisiones pendientes

Prioridad y alcance de objetivos/hábitos; modelo de registro de tiempo; calendario externo de destino; OAuth y sincronización; esquema de permisos MCP; criterios de aprobación; política de retención y auditoría. Revisar esta propuesta con el estado real del código antes de abrir tareas de implementación.

Este documento registra una dirección posible. No autoriza un refactor, migración de datos, incorporación de dependencias, activación de servicios externos ni cambios en producción.
