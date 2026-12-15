# TaskFlow personal en la VM compartida de OCI

Proyecto Compose **taskflow-personal**. El proxy de la VM termina TLS y aplica la lista de orígenes permitidos. La app comprueba la IP del proxy, el protocolo HTTPS declarado por ese proxy, el Host canónico y la sesión OIDC del único titular. El salto proxy → app usa HTTP en la red Docker existente, cuyos administradores deben ser de confianza. PostgreSQL 17 escucha solo en un socket Unix, compartido con la app como volumen de solo lectura. Su directorio de datos queda en el volumen taskflow-personal_data. Ningún servicio publica puertos en el host.

## Puerta previa de capacidad y acceso

En una sesión autorizada del operador, registrar en privado:

```sh
uname -m
docker version --format '{{.Server.Os}}/{{.Server.Arch}} {{.Server.Version}}'
docker compose version
docker info --format '{{.DockerRootDir}}'
docker system df
free -m
uptime
docker stats --no-stream
docker compose ls
docker network ls
docker volume ls
```

Consultar espacio e inodos con df -h y df -i sobre DockerRootDir y el destino de las copias. Comprobar también la carga en horas pico. La referencia histórica de NuevaMente indica A1.Flex, 1 OCPU, 6 GiB y 50 GB de arranque. Confirmar linux/arm64, Compose v2, Traefik v3 con proveedor Docker y entrypoint websecure. Verificar en OCI las cuotas, volúmenes, tráfico y retención de copias a costo cero. Estas consultas no confirman capacidad futura.

Los topes iniciales suman 512 MiB y 0,60 CPU (256 MiB por servicio; 0,35 CPU para app y 0,25 para DB). Son límites, no reservas ni un dimensionamiento medido en A1. Como filtro inicial, pedir al menos 1 GiB de MemAvailable en pico y espacio para dos imágenes de app, imagen PostgreSQL, datos, copia y crecimiento. Si no se conocen aún los tamaños, reservar provisionalmente 4 GiB libres y medir antes de admitir datos. El build puede consumir más RAM y disco que el runtime; preferir compilar en un constructor ARM64 ya disponible. Suspender si el cálculo incluye créditos o pone en riesgo las apps existentes.

Identificar la red externa de Traefik y su IPv4 actual en esa red mediante docker network inspect con salida limitada a nombres y direcciones. Si el proxy cambia de IP, la app corta el ingreso hasta actualizar la configuración. Comprobar que el nombre de proyecto, volumen, router, middleware, servicio y Host de TaskFlow estén libres o pertenezcan a esta instalación. No reutilizar el proyecto Compose de NuevaMente.

## Valores y archivos fuera del repositorio

| Valor | Condición |
|---|---|
| TASKFLOW_HOST | Nombre dedicado ya resoluble desde ambos dispositivos, cubierto por un certificado válido que Traefik ya sirve. Sin esquema, puerto, comodines ni ruta. |
| TRAEFIK_NETWORK y TRAEFIK_IPV4 | Red Docker externa preexistente e IP exacta de Traefik en ella. |
| PRIVATE_SOURCE_CIDRS | Direcciones del titular por un camino privado existente, como IP concretas de VPN. Verificar qué IP observa Traefik. Una red abierta, un NAT de terceros o una IP de CDN compartida no restringen el acceso al titular. |
| OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_OWNER_SUB | Emisor HTTPS, cliente público de autorización por código con PKCE S256 y sujeto estable. Registrar exactamente https://TASKFLOW_HOST/auth/callback. El emisor debe ser alcanzable desde ambos dispositivos y la app. |
| DB_ADMIN_PASSWORD_FILE y APP_DB_PASSWORD_FILE | Rutas absolutas a dos archivos distintos y aleatorios, fuera del checkout. El admin solo llega a PostgreSQL. Otorgar lectura del archivo de app a los UID de postgres de la imagen y de node (1000), y del admin únicamente al proceso de inicialización de PostgreSQL. Verificar permisos de montaje sin imprimir contenidos. Los secretos de Compose local se montan desde archivos del host. |
| RELEASE_TAG | Revisión inmutable de la imagen TaskFlow probada. Registrar además el ID de imagen anterior y los digest exactos de las imágenes base probadas. |

Guardar las variables en un archivo de entorno privado del operador. La base inicializa el rol taskflow_app sin privilegios de administración cuando el volumen está vacío. Cambiar archivos de contraseña de un volumen existente requiere coordinar la rotación del rol PostgreSQL. El modo de producción arranca únicamente con OIDC y HTTPS canónico. Los ejecutables de identidad ficticia y el emisor de pruebas quedan fuera de la imagen.

## Construcción y aceptación tras autorizar el destino

Desde esta carpeta en un checkout de la revisión aprobada, usar un único proyecto:

```sh
tf() { docker compose -p taskflow-personal --env-file "$TASKFLOW_ENV_FILE" -f compose.yaml "$@"; }
tf config --quiet
tf config --format json | python3 check-package.py
docker buildx inspect
```

Confirmar soporte linux/arm64, disponibilidad de ambas imágenes oficiales en esa arquitectura y permiso para las descargas dentro de las cuotas. En un constructor ARM64 autorizado, tf build app produce la imagen local etiquetada. Para transferirla de forma privada usar docker image save/load y verificar su hash; el proyecto no requiere registro de imágenes. Antes del primer arranque disponer también localmente de la imagen PostgreSQL 17 verificada.

```sh
tf up -d --no-build --pull never
tf ps
tf exec -T app node -e "fetch('http://127.0.0.1:4190/readyz').then(r=>{ console.log(r.status); process.exit(r.status===204?0:1) })"
```

/healthz verifica el proceso y /readyz comprueba acceso a la tabla. Ambas sondas son locales. Verificar imagen/plataforma, topes, consumo, certificado válido sin excepciones y que el proxy conserve Host y el origen HTTPS. Confirmar desde celular y computadora: acceso denegado sin sesión, entrar como titular, crear y reservar, observar pendiente en el otro, cerrar una sesión y volver a entrar tras reiniciar solo la app. Confirmar rechazo fuera de la red privada y para otra identidad ficticia durante el ensayo. Comprobar que NuevaMente conserva su estado y sus rutas. Ante cualquier fallo, detener solo TaskFlow.

## Respaldo y retirada

Antes de cada actualización exportar a un nombre nuevo y a un directorio privado del operador con umask 077:

```sh
umask 077
name="agenda-$(date -u +%Y%m%dT%H%M%SZ).json"
tf exec -T app node backup.mjs save "/tmp/$name"
tf cp "app:/tmp/$name" "$BACKUP_DIR/$name"
sha256sum "$BACKUP_DIR/$name"
```

El archivo contiene datos en claro. Cifrar con el mecanismo del titular, trasladar fuera de la VM a almacenamiento ya disponible y verificar hash y recuperación de la clave. Retirar el temporal del contenedor tras verificar la copia. La tabla se exporta de una sola lectura consistente. En otro entorno PostgreSQL vacío, sin router ni conexión a NuevaMente, ejecutar backup.mjs restore sobre la copia descifrada, volver a exportar y comparar como indica la guía personal. Probar el acceso mediante la misma identidad estable. El backup lógico no contiene sesiones, secretos ni configuración del host.

Para retirar el acceso usar tf stop app. En la primera instalación, sin imagen previa aprobada, dejar la app detenida y conservar sus volúmenes. En actualizaciones posteriores, preservar la base, reponer el RELEASE_TAG e imagen anteriores compatibles y ejecutar tf up -d --no-build --pull never --no-deps app. Si el esquema dejó de ser compatible, mantener cerrada la app y restaurar en un destino nuevo; verificar antes de sustituir la conexión. Para retirar ambos servicios usar tf down sin opciones de borrado de volúmenes. El volumen de datos y la red externa permanecen. Evitar operaciones globales de limpieza.

## Evidencia local y límites

Se validó Compose con Docker Compose v2.39.4. La compilación del cliente y del dominio pasó en Linux x86-64. Se probó HTTPS con Traefik 3.5.4 en loopback, Chromium, OIDC de laboratorio y PostgreSQL 17.12: creación, segunda sesión, rechazo de otra identidad, cierre, reinicio y exportación. Para reproducir, seguir el ensayo TLS de [la guía personal](../README.md), ejecutar node --test deploy/ingress.test.mjs y, desde saas/personal, exportar TRAEFIK_TEST_BIN con la ruta al binario local y ejecutar sh deploy/check-proxy.sh. La configuración efímera usa el proveedor de archivos de Traefik. En el destino, las etiquetas de Compose usan su proveedor Docker.

El entorno de revisión no ofrecía daemon Docker, emulación ni máquina ARM64. Quedan por verificar la construcción y el arranque de los contenedores en ARM64, inicialización real de la imagen PostgreSQL con los secretos montados, descubrimiento de etiquetas por el Traefik existente, capacidad, dispositivos físicos y restauración fuera de la VM. No hubo conexión al host.

## Ensayo de recuperación antes del host

Desde saas/personal, con el build de producción local, Python 3, Node 24 y los binarios de PostgreSQL 17, ejecutar como usuario sin privilegios:

```sh
python3 deploy/check-recovery.py --pg-bin "$(pg_config --bindir)"
```

El ensayo crea dos clústeres con contraseñas aleatorias y puertos loopback propios. Crea una tarea con reserva a través del almacén, la exporta, detiene el origen, restaura en el segundo clúster y compara los archivos byte a byte. Comprueba identidad, texto, estado pendiente y bloque. Vuelve a abrir el origen, comprueba su contenido y cierra ambas instancias. No necesita datos, credenciales ni servicios existentes.

Para ensayar compatibilidad con otra versión, añadir `--previous-app /ruta/al/checkout-anterior/saas/personal` apuntando a un checkout confiable ya compilado con sus dependencias. Se arrancan y detienen las APIs locales de ambas versiones y se lee el mismo dato desde el destino independiente. En esta corrida pasaron el candidato c20e040 y la API de #21 (45c28df); las tres exportaciones coincidieron. SHA-256 de esta corrida: a1ce097d64779c5b2bece4a1a9790fe6d461c4a41dd785fa8085c2993b945d04. Los identificadores de la tarea y del bloque se generan en cada ejecución.

**Límite del rollback:** #21 acepta el archivo estándar PGPASSFILE para el ensayo local. Carece del soporte de PGPASSWORD_FILE y de ingreso por Traefik que requiere este Compose. Volver a #21 cambiando solo la etiqueta de la imagen no es una retirada compatible. La prueba entre clústeres se hizo en una sola máquina x86-64.

## Checklist única al confirmar acceso

- [ ] Aplicar la puerta de capacidad y acceso de arriba. Registrar arquitectura, margen en pico, almacenamiento y cuotas gratuitas. Detenerse si falta margen comprobable.
- [ ] Confirmar las variables privadas de la tabla, el certificado y la IP efectiva de ambos dispositivos; registrar el callback OIDC y comprobar permisos de los dos archivos en el host.
- [ ] Desde este directorio definir tf como se indica arriba. Ejecutar `tf config --quiet` y `tf config --format json | python3 check-package.py`. El segundo comando consume el manifiesto local y solo imprime el resultado. Se verificó también que rechaza publicar el puerto de la base o sustituir el comando de la app por el runner de desarrollo.
- [ ] En el destino ARM64 aprobado, preparar la imagen de PostgreSQL y construir o cargar la app con su revisión identificada. Ejecutar el arranque sin pull indicado arriba; comprobar `tf ps`, readiness 204 y el estado previo de NuevaMente.
- [ ] Por la URL privada y con certificado válido, crear/reservar desde un dispositivo, leer en el otro y comprobar cierre de sesión y rechazo fuera del acceso permitido.
- [ ] Antes de ingresar datos personales, exportar una tarea ficticia, cifrarla y restaurarla en otra máquina fuera de la VM. Comparar la exportación y comprobar titular, reserva y estado. Ensayar `tf stop app`, verificar que el proxy compartido y NuevaMente siguen operativos, y reanudar solo TaskFlow. Si ya existe una imagen compatible aprobada, probar el rollback de la sección anterior.
