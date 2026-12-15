# SAAS-01 · Hoy

Abrí `index.html` en un navegador. El recorrido funciona desde archivo, sin instalar dependencias, abrir cuentas ni iniciar un servidor. Cada recarga recupera el ejemplo ficticio del martes 15 de diciembre. Para empezar con la agenda vacía, agregá `?vacio` al final de la dirección.

## Recorrido de revisión

1. En Hoy, identificá el próximo compromiso, la tarea que vence y la que tiene 30 minutos reservados. El ejemplo también incluye una tarea completada. En móvil el compromiso aparece primero; en escritorio, al lado de la lista.
2. Elegí **Crear**, escribí un nombre y confirmá. La nueva tarea queda pendiente y el foco pasa a **Reservar bloque**.
3. Abrí la reserva y cancelá con el botón o Escape. Volvé a abrirla y probá 11:00, durante la reunión. Luego reservá a las 13:00 por 30 minutos.
4. Elegí **Deshacer reserva** y comprobá que la tarea sigue pendiente. La casilla de la tarea controla el completado. **Cambiar reserva** permite mover un bloque existente.
5. Probá el tema oscuro y la vista vacía. Para evaluar la carga visual con personas, pediles que identifiquen qué vence, qué tiene tiempo asignado y qué está hecho antes de explicar los controles.

## Evidencia

[390 × 844](capturas/hoy-movil.png) · [Móvil en modo oscuro](capturas/hoy-oscuro.png) · [1440 × 900](capturas/hoy-escritorio.png)

Desde la raíz del repo, con Node y las dependencias de desarrollo instaladas:

    npx playwright install chromium
    node prototypes/saas-01/verificar.cjs

También se acepta la variable CHROMIUM con la ruta a un ejecutable local. La prueba entra por el archivo HTML, comprueba visibilidad completa sin desplazamiento inicial y recorre creación, cancelación, conflicto, reserva, deshacer, completado explícito y teclado. Verifica la vista vacía y regenera las tres capturas. La revisión se realizó con Chromium 149. La comprensión por personas y el comportamiento en dispositivos físicos quedan para la revisión de producto.
