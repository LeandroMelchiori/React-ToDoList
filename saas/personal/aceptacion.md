# Aceptación de la beta personal

Registrar fecha, SHA, modelo de celular, navegador de cada dispositivo y resultado de cada paso. Usar una tarea ficticia. Omitir identificadores personales, cookies, enlaces de retorno OIDC, tokens y capturas de la pantalla de identidad.

## Preparación privada

Usar un mismo origen HTTPS privado accesible y de confianza desde ambos equipos. El servidor de Node escucha exclusivamente en 127.0.0.1. Se requiere una ruta privada autorizada al servicio, por ejemplo un proxy HTTPS en una red privada que conserve el origen y valide TLS hacia el proceso local. Mantener PostgreSQL en loopback o socket. Verificar desde ambos equipos el certificado y la pantalla de ingreso antes de usar una cuenta. Evitar puertos públicos y excepciones de certificado.

En el host de prueba configurar APP_ORIGIN (origen exacto), APP_PORT, TLS_CERT_FILE y TLS_KEY_FILE, OIDC_ISSUER, OIDC_CLIENT_ID y OIDC_OWNER_SUB. El cliente OIDC es público con código y PKCE S256. Registrar exactamente APP_ORIGIN seguido de /auth/callback. Configurar PGHOST, PGDATABASE, PGUSER y, cuando proceda, PGPORT y PGPASSWORD_FILE. Guardar los archivos privados fuera del repositorio. Instalar con npm ci en la raíz y en saas/personal, ejecutar npm run build y npm start desde saas/personal. Usar el servidor con OIDC para este ensayo físico. local-demo.mjs y oidc-check.mjs sirven exclusivamente para pruebas con identidades ficticias.

## Recorrido con el titular

1. En un perfil sin sesión, abrir la URL privada. Verificar que se solicita ingreso y que no aparece la agenda. Si se dispone de una segunda identidad autorizada para hacer la prueba de denegación, verificar «Acceso restringido». Si falta, registrar el caso como probado solo con emisor ficticio.
2. Ingresar como titular por separado en el celular y la computadora. Crear una tarea ficticia en el celular. Verificar que aparece una sola vez en la computadora sin recargar.
3. Abrir «Encontrar tiempo» en ambos dispositivos antes de confirmar. Reservar en uno e intentar confirmar la oferta anterior en el otro. Comprobar el conflicto, refrescar las sugerencias y verificar que ambos muestran una sola reserva y la tarea pendiente.
4. Desconectar temporalmente el celular. Comprobar el indicador sin conexión y que no permite guardar. Reconectar y verificar que recupera la lectura sin enviar operaciones automáticamente. La pérdida exacta de respuesta después de guardar se controla con el ensayo local indicado abajo.
5. Cerrar sesión en el celular. Verificar que vuelve a solicitar ingreso y que la computadora conserva su sesión. Reingresar en el celular y comprobar que persisten la tarea y su reserva. Registrar cada resultado como pasa, falla o pendiente.

Para incluir Formación en la misma sesión, activar el módulo con el titular. En el celular crear una ficha ficticia, añadir un material, dos pasos y una práctica con resultado. En la computadora abrir la misma ficha, verificar los datos y elegir un nivel de dominio. Exportar JSON y comprobar el nivel, los pasos y la fecha de práctica. Preparar una tarea de un paso y cancelarla; verificar que Hoy conserva su lista. Desactivar Formación y verificar que el otro dispositivo deja de mostrar las fichas.

## Ensayo reproducible con datos ficticios

En un PostgreSQL descartable en loopback y con Chromium, instalar las dependencias de ambos paquetes y compilar saas/personal. Desde ese directorio establecer PGHOST=127.0.0.1, PGPORT, PGUSER y PGDATABASE correspondientes a la base temporal y CHROMIUM con la ruta del ejecutable. Ejecutar:

```sh
NODE_ENV=development node local-demo.mjs --check
NODE_ENV=development node local-demo.mjs --check-conflict
NODE_ENV=development node local-demo.mjs --check-create-retry
NODE_ENV=test NODE_EXTRA_CA_CERTS="$TLS_CERT_FILE" node oidc-check.mjs
```

Para el último comando exportar TLS_CERT_FILE y TLS_KEY_FILE de un certificado de prueba válido para localhost y 127.0.0.1. El emisor y los clientes son locales. El ensayo de reintento corta la respuesta después de persistir y verifica el recibo original, incluso tras reiniciar. El ensayo OIDC verifica los accesos, el cierre y el reingreso. Registrar la ejecución física por separado.

La intervención del titular se concentra en una sesión: disponer de ambos dispositivos en la red privada aprobada, confirmar la identidad permitida en el entorno y entrar personalmente en ambos. Mantener las credenciales en el proveedor.