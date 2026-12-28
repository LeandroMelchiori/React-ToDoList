# Disponibilidad por invitación

Desde la raíz, instalar las dependencias con `npm ci` y el navegador con `npx playwright install chromium`. Ejecutar `node labs/libre-ocupado/demo.mjs --demo`. Ana invita desde escritorio y Bruno acepta desde móvil. Al revocar, desaparecen los intervalos de la ventana de Bruno. El mismo comando sin `--demo` ejecuta las comprobaciones. La variable opcional `CHROMIUM` permite seleccionar un ejecutable compatible.

El runner fija la identidad de cada contexto de Chromium y presenta el HTML localmente. El permiso y la agenda ficticia viven en memoria y se descartan al cerrar. La proyección recorta y une los bloques dentro de una única franja UTC acordada y calcula sus huecos. Cada tramo lleva inicio, fin y estado. El identificador de invitación sirve para que una aceptación anterior no active una invitación nueva.

La revocación impide inmediatamente lecturas nuevas y actualiza las páginas abiertas del ensayo. Una respuesta iniciada antes de la revocación se descarta al llegar. El laboratorio no puede retirar información ya vista o copiada. Quedan pendientes la persistencia de permisos, el transporte de invalidaciones entre dispositivos y una validación con sesiones de producción. La beta personal no importa este laboratorio.

## Grupo y reunión

Ejecutá `node labs/libre-ocupado/equipo-demo.mjs --demo` para abrir los perfiles de Ana, Bruno y Carla. Ana invita a ambos al grupo. Cada destinatario acepta en su ventana. Ana puede revocar una invitación o membresía. Entrar al grupo no concede acceso a la agenda de sus integrantes.

Una vez aceptadas ambas invitaciones, Ana puede proponer la reunión ficticia de 10:00 a 10:30 UTC. Proponer cuenta como su aceptación. Cuando aceptan Bruno y Carla, se comprueba otra vez el intervalo en las tres agendas antes de reservar. Una invitación nueva no recupera votos de una membresía revocada.

Sin `--demo`, el runner verifica los roles y las propuestas en escritorio y móvil. Usa una única propuesta activa, una franja UTC fija y un reloj de prueba controlado; el ensayo avanza cinco minutos para verificar la caducidad. Las membresías, propuestas y reservas se pierden al cerrar. La escritura simultánea entre procesos, la persistencia transaccional y la entrega de revocaciones tras desconexiones requieren pruebas con almacenamiento y transporte reales.

## Permiso durable en loopback

Desde una copia del laboratorio, instalar las dependencias raíz con npm ci y proporcionar pg 8.23.1 al runner (por ejemplo, npm install --no-save --package-lock=false pg@8.23.1 en la copia desechable). Con PostgreSQL vacío exclusivo de prueba en 127.0.0.1 y Chromium instalado, ejecutar:

```sh
NODE_ENV=test PGHOST=127.0.0.1 PGPORT=15432 PGUSER=fixture PGDATABASE=postgres \
  node labs/libre-ocupado/persistencia.test.mjs
```

El runner entrega cookies ficticias directamente a contextos aislados. El servidor comprueba la identidad en cada consulta y escritura. PostgreSQL conserva la invitación, el consentimiento y una instantánea de los intervalos de la franja fija. Revocar elimina la fila antes de avisar por Server-Sent Events a las ventanas abiertas. Las lecturas posteriores consultan PostgreSQL. Las sesiones se reemplazan al reiniciar el servicio. El ensayo usa un proceso HTTP, un solo par titular/destinatario y una agenda ficticia. Queda por probar la invalidación entre procesos y la actualización de los intervalos ante cambios de agenda.

## Revocación entre procesos

Con la misma base local de prueba y las variables del ensayo anterior, ejecutar
`node labs/libre-ocupado/multiproceso.test.mjs`. Dos procesos Node distintos atienden al titular y al destinatario, con sesiones ficticias independientes. PostgreSQL notifica los cambios al confirmar la transacción. El aviso carece de datos de agenda. Cada ventana conectada vuelve a consultar el permiso en su servidor.

Una consulta iniciada tras el acuse de revocación lee el estado cerrado en el primario. La retirada en pantalla depende de la entrega asíncrona de PostgreSQL, SSE y la nueva lectura. Una lectura anterior al commit puede haber mostrado intervalos y una ventana desconectada puede conservar información ya recibida. No hay garantía de latencia máxima. Tras perder la conexión LISTEN, el proceso debe reiniciarse para volver a servir. Al reconectar SSE, el aviso inicial fuerza una lectura actual. El ensayo reinicia ambos servidores y comprueba el permiso desde sesiones nuevas de ambos. No se ensayaron particiones de red, réplicas ni alta disponibilidad.

### Membresía durable del grupo ficticio

Con el mismo entorno PostgreSQL desechable, ejecutar `node labs/libre-ocupado/grupo-sql.test.mjs`. La ruta local `/grupo` reutiliza el panel del laboratorio. El servidor obtiene la identidad de la sesión y comprueba la propietaria, el destinatario y la invitación al escribir en PostgreSQL. Las lecturas posteriores a la revocación excluyen el grupo. Una ventana conectada vuelve a consultar cada segundo. Las reuniones del ensayo anterior siguen en memoria y no usan estas tablas.

### Reunión durable en el panel de grupo

En una base vacía dedicada, usar las variables del ensayo de membresía y ejecutar
`node labs/libre-ocupado/reunion-sql.test.mjs`. La prueba abre el panel HTTP
`/grupo` en Chromium, en escritorio y móvil. Las invitaciones y los votos
pertenecen a la membresía vigente. Ana propone para mañana de 10:00 a 10:30 UTC.
Los votos caducan a los cinco minutos. La última aceptación vuelve a comprobar
las membresías y las ocupaciones de las tres personas. Solo la unanimidad con el
hueco disponible inserta las tres reservas, en una transacción. Ninguna acción
crea, completa ni modifica tareas. Una revocación posterior a la confirmación
retira el acceso al grupo y conserva la reserva confirmada.

La prueba usa dos clientes concurrentes de la misma identidad, reinicia el
servidor HTTP y abre sesiones nuevas. Incluye ocupación ficticia agregada después
del segundo voto. La tabla de ocupación contiene únicamente persona, intervalo
y referencia opcional a la propuesta. La vista autorizada muestra el intervalo
de la propuesta y el total de votos. El identificador de propuesta sirve para
votar. Los intervalos privados que impidieron reservar quedan en el servidor.

Este recorrido admite un grupo ficticio, una propuesta activa y una franja
diaria. Los bloqueos de tabla serializan también los cambios de membresía.
Quedan pendientes la integración con agendas reales, la prueba de carga con
varios grupos y la aceptación desde dispositivos físicos.

### Dos servidores y dos grupos de prueba

En una base de ensayo vacía, ejecutar `node labs/libre-ocupado/multiproceso.test.mjs`
con las variables de PostgreSQL y Chromium indicadas arriba. El mismo ensayo
comprueba la retirada de disponibilidad por SSE y la confirmación de reuniones
en dos procesos HTTP con sesiones independientes. El panel abre el Taller de
muestra. En la misma base, Bruno es propietario de otro grupo y Carla es miembro.
Esas membresías no conceden permisos en el taller. Una propuesta más reciente
del segundo grupo conserva sus votos y estado mientras se opera en el primero.

El ensayo hace vencer una propuesta antes del último voto y añade ocupación
privada después del penúltimo. Ambas situaciones dejan cero reservas.
Dos sesiones de Carla envían la confirmación final a procesos distintos:
se comprueba una reserva por participante y su persistencia al reiniciar ambos
servidores. El panel sigue limitado al grupo ficticio del taller. La prueba
del segundo grupo usa filas de control en PostgreSQL; no hay selector de grupos,
prueba de carga, réplicas ni aceptación en dispositivos físicos.
