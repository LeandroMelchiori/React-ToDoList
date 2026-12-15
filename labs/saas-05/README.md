# SAAS-05 · Hoy entre dos navegadores

El teléfono de Ana crea una tarea en Hoy y le reserva un bloque. Su escritorio lee ambos cambios desde la agenda; Bruno abre un tercer perfil con datos propios. El diseño adapta la pantalla, el diálogo y los estilos de [SAAS-01](https://github.com/LeandroMelchiori/React-ToDoList/tree/2a435908338be4fad43cff8fc4793d0bf7b7a01e/prototypes/saas-01). La fuente de datos es el [adaptador HTTP de SAAS-04](../saas-04/README.md) sobre PostgreSQL.

## Reproducir

Se necesitan Python 3.11 o superior con psycopg 3, initdb y pg_ctl en PATH, Node 24 y las dependencias de desarrollo del repositorio. Con Chromium instalado para Playwright, ejecutar desde la raíz como usuario ordinario:

    python labs/saas-05/browser_lab.py

Para preparar el navegador de Playwright se puede usar `npx --no-install playwright install chromium`. La variable opcional CHROMIUM selecciona un ejecutable local. El runner crea y retira un clúster nuevo y abre HTTP y SQL únicamente en 127.0.0.1. Emite tres sesiones de laboratorio y pasa los tokens por un pipe al proceso de prueba. Playwright añade el bearer a las peticiones locales de la API dentro de cada perfil; bloquea otros orígenes. La interfaz no almacena tokens ni ofrece selección de identidad. Tanto las mutaciones como las lecturas pasan por los handlers y las transacciones de SAAS-04.

## Qué se comprueba

1. En el perfil móvil de Ana (390 × 844), abrir Crear, escribir «Preparar muestra de Ana» y confirmar. En el escritorio (1440 × 900), pulsar Actualizar agenda y comprobar que aparece pendiente.
2. En el móvil, reservar de 13:00 a 13:30 en la fecha ficticia del ejemplo. En el escritorio, actualizar y comprobar el intervalo y el estado pendiente. Recargar el navegador y volver a comprobarlos.
3. En otro perfil, Bruno recarga y encuentra su lista vacía. Crea «Entrega de Bruno» y solo ve su tarea. Ana recarga y sigue viendo únicamente la suya.

El ensayo valida la actualización manual y por recarga en tres contextos aislados de Chromium. El API devuelve el feed completo. La fecha y zona del ejemplo están fijadas en la pantalla. Siguen pendientes la actualización automática, la sesión real con revocación, las reservas entre zonas y la prueba en teléfonos físicos. La temporización de recibos y la recuperación tras perder un acuse tienen su prueba independiente en SAAS-04.
