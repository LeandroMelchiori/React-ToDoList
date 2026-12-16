# Beta personal online · candidato local

Una persona, dos navegadores. PostgreSQL conserva sus tareas y reservas. Hoy consulta cada 1,5 segundos. La confirmación vuelve a comprobar la disponibilidad bajo un bloqueo de fila del titular. La agenda busca desde hoy hasta una fecha límite dentro de siete fechas locales. El titular elige la franja en cada búsqueda (inicialmente 09:00–18:00). Cada tarea tiene como máximo un bloque y reservarla mantiene su estado pendiente. La interfaz requiere conexión para escribir. Ante una respuesta perdida, consultar Hoy antes de repetir la creación.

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

Para recorrerlo a mano, ejecutar el último comando sin --check en un escritorio local. Abre dos perfiles aislados con la misma identidad ficticia. CHROMIUM permite usar un ejecutable instalado. Solo el runner emite las cookies aleatorias de prueba e inyecta su verificador. El servidor escucha en 127.0.0.1:4190. El arranque con npm start requiere la configuración OIDC y TLS documentada abajo. El cliente nunca elige el titular de una consulta.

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

## Inicio y cierre de sesión

Usa el cliente público OIDC de código de autorización de [openid-client 6](https://github.com/panva/openid-client/tree/v6.9.1). El emisor debe anunciar S256, admitir un cliente público con token_endpoint_auth_method=none y registrar exactamente APP_ORIGIN/auth/callback. Cada intento almacena en el servidor su estado, nonce y verificador PKCE durante cinco minutos. La biblioteca valida el intercambio y la firma del ID token. Solo el par exacto de emisor y sujeto configurado puede abrir una sesión.

El servidor requiere APP_ORIGIN (origen HTTPS sin barra final), OIDC_ISSUER (identificador exacto del emisor), OIDC_CLIENT_ID, OIDC_OWNER_SUB y, para TLS directo, archivos TLS_CERT_FILE y TLS_KEY_FILE. APP_PORT selecciona el puerto local. En modo TLS directo el proceso escucha en 127.0.0.1. En el despliegue Compose, Traefik termina TLS y el backend solo admite solicitudes del proxy configurado con HTTPS y Host canónico. Conservar las variables PG* del ensayo local. Instalar dependencias de ejecución con npm ci --omit=dev después del build. La imagen incluye oidc.mjs e ingress.mjs. npm start falla si falta la configuración esencial.

Las cookies opacas de la aplicación son Secure, HttpOnly y SameSite=Lax. Cada sesión caduca al vencer el ID token o al cumplirse una hora, lo que ocurra antes. Cerrar sesión invalida esa sesión de TaskFlow en el servidor. El emisor conserva su propia sesión SSO y la otra computadora conserva la suya. Reiniciar el proceso invalida todas las sesiones de TaskFlow. Esta versión admite un solo proceso. No hay refresh tokens ni revocación remota iniciada por el emisor.

### Ensayo OIDC en Chromium

Desde saas/personal con las dependencias de desarrollo, un PostgreSQL local desechable configurado y Chromium instalado, ejecutar en bash:

```sh
npm run build
tlsdir=$(mktemp -d)
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' \
  -keyout "$tlsdir/test.key" -out "$tlsdir/test.crt"
NODE_ENV=test TLS_CERT_FILE="$tlsdir/test.crt" TLS_KEY_FILE="$tlsdir/test.key" \
  NODE_EXTRA_CA_CERTS="$tlsdir/test.crt" node oidc-check.mjs
```

El emisor ficticio usa oidc-provider como dependencia de desarrollo. La prueba limita la navegación a los dos orígenes locales y acepta en Chromium la clave pública del certificado efímero. Los puertos de la app y del emisor son 4290 y 4291. Eliminar el directorio temporal al terminar. El caso comprueba denegación sin sesión, otra identidad, creación y lectura entre dos perfiles del titular, cierre de sesión, reinicio y recuperación de datos tras identificarse otra vez. El runner anterior de desarrollo continúa disponible para probar las reservas.

## Destino gratuito pendiente

La [guía de NuevaMente](https://github.com/LeandroMelchiori/nuevamente-g10-latam-equipo21/blob/main/deploy/oci/README.md) documenta una VM OCI ARM64 de 1 OCPU, 6 GB y volumen de 50 GB con Traefik compartido. Verificar su existencia y capacidad **actuales** antes de decidir. Desde una sesión de administración ya autorizada, las consultas de solo lectura son:

```sh
uname -m
uptime
free -h
df -h
docker stats --no-stream
docker compose ls
docker network ls
ss -lnt
```

Revisar también picos habituales, espacio para PostgreSQL y copias, disponibilidad de acceso privado desde ambos dispositivos y cuotas de cómputo, volúmenes, red y copias fuera de la VM. AWS existente es otra opción si cumple a costo cero. Evitar créditos promocionales y cualquier recurso con cargo. La elección queda abierta.

El [runbook OCI ARM64](deploy/README.md) contiene el preflight, los valores imprescindibles, la prueba de aceptación, la copia y el rollback del proyecto TaskFlow.


## Calendario de Encontrar tiempo

Hoy usa America/Argentina/Buenos_Aires. Se puede fijar otra zona IANA en el proceso con TASKFLOW_TIME_ZONE. La búsqueda recorre cada fecha hasta el límite inclusive y ofrece hasta tres huecos, en pasos de 30 minutos desde la hora inicial. La franja se aplica a esa búsqueda, incluidos sábados y domingos. Debe empezar y terminar en el mismo día. El vencimiento de una tarea por sí solo deja el tiempo libre.

Las reservas antiguas de la beta se leen como UTC. La interfaz convierte sus instantes para mostrarlos; la exportación conserva los datos de origen. Para una nueva reserva que cruza medianoche UTC, endDate guarda la fecha UTC del extremo final. Un cambio de zona altera la presentación y mantiene el instante. Los horarios ambiguos, inexistentes o cuya duración real difiere al cruzar un cambio de hora quedan excluidos. El buscador no expande reglas de recurrencia ni importa agendas externas.

Desde esta carpeta, ejecutar npm ci, npm run build y node --test local-calendar.test.mjs. Con PostgreSQL local de prueba vacío y Chromium, el ensayo NODE_ENV=development node local-demo.mjs --check usa un reloj fijo, dos perfiles, una reserva concurrente y un reinicio. Ejecutar el ensayo sobre una base nueva en cada corrida: las reservas persisten.

## Importación opcional desde Lite

En Hoy, elegir **Importar desde Lite**, seleccionar el JSON y revisar cada alta y omisión. Confirmar escribe el lote en una transacción del titular. Cancelar conserva ambas agendas. La aplicación necesita conexión; ante una respuesta perdida se puede volver a seleccionar el mismo archivo. El ID de origen por tablero permite reconocer altas anteriores y preservar modificaciones de la beta.

Se admiten la lista exportada v1 con identificadores estables y el workspace taskflow-workspace v1/v2. La lista superior debe coincidir con el tablero activo. Se importa título, estado y vencimiento de tareas simples. Se omiten completas las filas con ID duplicado en el mismo tablero, título inválido, adjuntos, bloques sin zona, recurrencia u otros campos fuera del alcance. La vista previa muestra el motivo; pedidos, vistas y agrupación en tableros se informan por separado. Conservar el JSON original, especialmente cuando haya exclusiones. Tamaño máximo del archivo: 1 MiB.

Con los requisitos del ensayo personal y una base PostgreSQL ficticia, ejecutar npm run build y NODE_ENV=development node import-check.mjs desde saas/personal. El test usa un titular aleatorio por corrida.

## Cola del producto

1. Beta personal: En espera con seguimiento local; luego revisión semanal con realización explícita, reprogramación y archivo.
2. Equipo, en borradores independientes y desactivado para el titular: libre/ocupado por invitación revocable sin títulos, detalles ni notas; después grupos, miembros y roles; finalmente propuestas de reunión que solo reservan tras cumplirse la aceptación y revalidar disponibilidad. Probar aislamiento entre cuentas, revocación y colisiones con identidades ficticias.
3. Nanami y su integración MCP quedan excluidos. Las capacidades MCP genéricas existentes quedan fuera de estos cambios. Cuentas públicas, cobros y conexiones a servicios reales requieren una decisión posterior.

### En espera

En Hoy, abrir **Opciones → En espera** y elegir una fecha local futura. La sección plegable permite cambiar el seguimiento o volver antes a Hoy. Al llegar el día en la zona de la agenda, la tarea reaparece pendiente en ambos dispositivos. Sus reservas existentes continúan ocupando su horario. Con los mismos requisitos del ensayo personal, ejecutar NODE_ENV=development node local-demo.mjs --check-wait.

### Revisión semanal personal

En Hoy, abrí **Revisión semanal**. La semana va del lunes al domingo en la zona de la agenda. «Con reserva» cuenta tareas con un bloque que se superpone a la semana. «Realizadas» requiere una marca explícita de finalización dentro de la semana. Una tarea puede figurar en ambos grupos. «Sin lugar» reúne las pendientes sin bloque, incluido un vencimiento sin reserva. Se excluyen las archivadas y las que esperan seguimiento futuro.

Reprogramar vuelve a validar la disponibilidad. Dejar sin fecha quita vencimiento, seguimiento y bloques. Archivar conserva los bloques terminados y libera los demás. Las cifras reflejan los datos actuales. La beta todavía carece de historial de reprogramaciones y de medición de horas trabajadas.

Con PostgreSQL local y el entorno de desarrollo indicado arriba, ejecutá `npm run build` y `NODE_ENV=development node local-demo.mjs --check-week`. Usa una identidad ficticia distinta en cada corrida.
