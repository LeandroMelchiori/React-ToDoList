# Beta personal online · candidato local

Una persona, dos navegadores. PostgreSQL conserva sus tareas y reservas. Hoy consulta cada 1,5 segundos. La confirmación vuelve a comprobar la disponibilidad bajo un bloqueo de fila del titular. La agenda ofrece hoy y mañana entre 09:00 y 12:00 UTC. Cada tarea tiene como máximo un bloque y reservarla mantiene su estado pendiente. La interfaz requiere conexión para escribir. Ante una respuesta perdida, consultar Hoy antes de repetir la creación.

## Ensayo reproducible con datos ficticios

Usar Node 24 y un PostgreSQL local de desarrollo con base dedicada, vacía y permiso de creación de tabla. Configurar PGHOST (socket local o 127.0.0.1), PGPORT, PGUSER y PGDATABASE. Usar el mecanismo local de credenciales de PostgreSQL. El ensayo escribe una tarea por ejecución, por eso conviene empezar con una base vacía.

```sh
npm ci
cd saas/personal
npm ci
npm run build
npx playwright install chromium
NODE_ENV=development node local-demo.mjs --check
```

Para recorrerlo a mano, ejecutar el último comando sin --check en un escritorio local. Abre dos perfiles aislados con la misma identidad ficticia. CHROMIUM permite usar un ejecutable instalado. Solo el runner emite las cookies aleatorias de prueba e inyecta su verificador. El servidor escucha en 127.0.0.1:4190. Arrancado con npm start, la API deniega acceso hasta que una composición confiable suministre verificación y el par exacto emisor/sujeto permitido. El cliente nunca elige el titular de una consulta.

El caso comprobó creación móvil, actualización automática en escritorio, reserva pendiente, reinicio del servicio, y denegación de lectura y escritura a una segunda identidad y al perfil anónimo. Se verificó en Chromium 158 sobre Linux x86-64 con PostgreSQL desechable del paquete de desarrollo 19. Para un destino real elegir una versión estable mantenida y repetir la suite. El build y las dependencias de Lite conservan su configuración.

## Copia portátil y recuperación

Desde esta carpeta y con las variables de conexión de la base origen, ejecutar:

```sh
node backup.mjs save agenda.json
```

El archivo contiene datos del titular en claro. Se crea con permisos 0600 y falla si el nombre ya existe. Para usar datos reales, cifrar antes del traslado, verificar el hash y conservar la clave de recuperación separada. Restaurar una copia de confianza en una base vacía independiente con sus propias variables PG*, volver a exportar y comparar:

```sh
node backup.mjs restore agenda.json
node backup.mjs save resultado.json
cmp agenda.json resultado.json
```

Se ensayó con una segunda base y con un clúster nuevo en otro puerto del mismo equipo. El SHA-256 de las tres exportaciones fue b832546c044111f239e7d0c6ca40f400da3b4e361568bce2a27cc6477752d9df. La restauración rechazó el destino ocupado. El formato v1 cubre la tabla personal_agenda, no configuración del sistema ni claves. Queda pendiente repetir en una máquina distinta.

## Preparación de una instalación privada en Linux a costo cero

1. Identificar primero el recurso AWS existente que admite un proceso Node duradero y PostgreSQL con disco persistente. Comprobar en la cuenta región, arquitectura, memoria libre, disco, CPU, tráfico, dirección de red y copias, incluyendo el consumo de las otras apps y la vigencia de las cuotas gratuitas. Un sitio estático por sí solo no sirve como destino. Si AWS no cumple, aplicar las mismas comprobaciones a una VM OCI Always Free existente o elegible, incluyendo capacidad efectiva y volumen de arranque. Descartar servicios facturables, promociones y créditos. Una alerta presupuestaria por sí sola no garantiza costo cero.
2. Construir en la arquitectura elegida con el lockfile y Node compatible. Distribuir dist, dist-domain, server.mjs, identity.mjs, store.mjs, backup.mjs y el paquete personal con sus dependencias de ejecución. Excluir el runner, navegadores y sesiones ficticias. Los artefactos JS/CSS son portables. Falta probar el runtime en ARM64 si corresponde.
3. Antes de alojar, integrar y probar el verificador de sesión real del titular. Validar emisor, audiencia, expiración, firma y revocación. Configurar exactamente un sujeto estable. Implementar salida con invalidación de sesión y cookies Secure, HttpOnly y SameSite. Repetir los casos de acceso denegado y sesión caducada. Revisar idempotencia ante pérdida de respuesta. Mantener cerrado el acceso mientras falte un control.
4. En el destino autorizado, preparar servicio sin privilegios y base propia en socket local, acceso mínimo y secretos fuera del repositorio. Usar un canal privado disponible en **ambos dispositivos** y HTTPS. Antes de habilitar proxy implementar origen HTTPS canónico explícito para validar Host/Origin y POST. La versión de desarrollo exige el origen loopback. Evitar cabeceras de identidad suministradas por el navegador. Mantener cerrados los puertos de la API y PostgreSQL al exterior.
5. Ensayar copia cifrada fuera de la VM, restaurar en otro equipo y probar acceso del titular, tarea y reserva después de reiniciar. Registrar retención, espacio máximo, versión y recuperación. Verificar en teléfono y computadora reales. Ante mezcla de datos, pérdida o costo incierto, detener el servicio, preservar la base y volver a la versión aprobada tras probar compatibilidad de la copia.

La única intervención de infraestructura solicitada para evaluar viabilidad es identificar el recurso existente y consultar sus cuotas restantes, sin entregar secretos. No se ha verificado ningún plan ni se han creado recursos. El diseño no requiere comprar software. Si cómputo, almacenamiento, acceso privado o copias exceden las cuotas, mantener el candidato local.
