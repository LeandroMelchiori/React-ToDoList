# TaskFlow personal · candidato de revisión

Desde la raíz del checkout, con la versión de Node del proyecto:

```sh
npm ci
node node_modules/vite/bin/vite.js --config saas/review/vite.config.mjs
```

Abrir http://127.0.0.1:4188. En Hoy, crear «Preparar muestra», elegir Encontrar tiempo, 30 minutos y 15 de diciembre de 2026. Confirmar 09:00–09:30. La tarea continúa pendiente. Cancelar después de buscar deja la agenda intacta. Probar 120 minutos el día 15 para ver el estado sin hueco.

Cada pestaña empieza con una copia ficticia en memoria. Recargar la reinicia. El adaptador Agenda concentra lectura, creación, sugerencias y confirmación. La ventana fija abarca el 15 y 16 de diciembre de 09:00 a 12:00 UTC. La reunión ocupa tiempo y el vencimiento de una tarea no lo ocupa. Una nueva reserva para la misma tarea reemplaza su bloque. La confirmación vuelve a calcular la disponibilidad en esa instancia. La revisión de sincronización, identidad, recurrencias y zonas reales queda fuera de esta demo.

## Reproducir la verificación

```sh
npx playwright install chromium
npx playwright test --config saas/review/playwright.config.cjs
npm test
npm run build
```

CHROMIUM puede apuntar a un ejecutable de Chromium instalado. Los dos casos de navegador comprueban el recorrido a 390×844 y 1280×800, la visibilidad inicial, la búsqueda sin resultados, la cancelación, el estado pendiente tras confirmar y el reinicio al recargar. La configuración Vite del candidato tiene raíz propia. Solo reutiliza los tipos y funciones del modelo de calendario de Lite.

## Orden de promoción y retirada

1. Revisar este PR independiente desde main y reproducir ambas resoluciones. Conservar la superficie Hoy, la interfaz Agenda, los modelos compartidos y los casos E2E.
2. Acordar el alcance antes de tratar datos reales. Recomendación para la primera beta por invitación: agenda personal privada, escrituras solo con conexión y sin copia persistente de datos personales en el navegador. Decidir si esto satisface el piloto o si escribir offline es indispensable. En ese caso, añadir antes una cola duradera por cuenta con idempotencia, resolución de conflictos y borrado al salir.
3. Sustituir el adaptador en una entrega aislada. Validar sesión en servidor, revocación, lectura y escritura por actor, confirmación atómica del hueco y recibos idempotentes. Repetir con dos perfiles de una cuenta y una segunda cuenta. Bloquear el avance ante mezcla de cuentas, duplicación o doble reserva.
4. Con datos ficticios, ensayar recuperación desde copia, exportación, cierre de sesión y reversión de versión sin pérdida. Recién después revisar consentimiento, retención, eliminación y autorización para una beta limitada.
5. Ante fuga entre cuentas, pérdida de datos o reservas duplicadas, suspender acceso y escrituras de la beta, revocar sesiones, preservar la base y restaurar la última versión compatible verificada. Reabrir solo tras comprobar aislamiento y reconciliar operaciones. Para retirar este candidato local basta detener Vite y cambiar de rama.

Los siguientes PR son evidencia separada. Probar este candidato requiere únicamente su checkout. Evitar fusionar los laboratorios en cadena.

- [#14](https://github.com/LeandroMelchiori/React-ToDoList/pull/14) PostgreSQL desechable, roles y transacciones.
- [#15](https://github.com/LeandroMelchiori/React-ToDoList/pull/15) adaptador de desarrollo y recibos de reintento.
- [#16](https://github.com/LeandroMelchiori/React-ToDoList/pull/16) recorrido con dos perfiles y aislamiento.
- [#17](https://github.com/LeandroMelchiori/React-ToDoList/pull/17) actualización visible y reconexión.
- [#18](https://github.com/LeandroMelchiori/React-ToDoList/pull/18) sugerencias y revalidación entre clientes.
