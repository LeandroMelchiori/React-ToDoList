# Objetivos semanales y hábitos del titular

Propuesta de datos para revisión en P3. El primer recorrido parte de Revisión semanal. La persona elige una categoría y una meta para la semana local, vincula explícitamente las reservas que cuentan para esa meta y registra la actividad que realizó. Para un hábito, cada registro voluntario representa una sesión. Un bloque reservado, una tarea completada o una ficha leída nunca genera ese registro.

La clave del titular procede de la sesión verificada por el servidor. La semana empieza el lunes en la zona IANA que se guarda al crear la meta. La meta usa minutos enteros o sesiones, con una sola unidad por objetivo y semana. El plan se calcula a partir de los instantes de las reservas vinculadas. Al sumar minutos, se toma la intersección con la semana; una reserva que cruza el límite cuenta como sesión en la semana donde comienza. El realizado se asigna al día local declarado por la persona. Una entrada de minutos que abarca dos días se registra por separado si se quiere repartir.

## Ensayo reproducible en PostgreSQL

Ejecutar el bloque en una conexión de prueba. Las tres tablas temporales representan la meta, una proyección de los bloques seleccionados y el registro voluntario. En una futura implementación la proyección leería la agenda vigente por identificador de tarea y bloque. Cambiar o retirar una reserva afectaría solo al plan. El ensayo comprueba el ejemplo de tres horas de meta, dos planificadas y una realizada, y el de dos prácticas previstas con una realizada.

```sql
BEGIN;
CREATE TEMP TABLE objetivo (
  titular text NOT NULL, id text NOT NULL, categoria text NOT NULL,
  lunes date NOT NULL CHECK (extract(isodow FROM lunes) = 1),
  zona text NOT NULL, unidad text NOT NULL CHECK (unidad IN ('minutos','sesiones')),
  meta integer NOT NULL CHECK (meta > 0), PRIMARY KEY (titular,id)
);
CREATE TEMP TABLE reserva_elegida (
  titular text NOT NULL, objetivo_id text NOT NULL, bloque text NOT NULL,
  inicio timestamptz NOT NULL, fin timestamptz NOT NULL CHECK (fin > inicio),
  PRIMARY KEY (titular,objetivo_id,bloque),
  FOREIGN KEY (titular,objetivo_id) REFERENCES objetivo(titular,id)
);
CREATE TEMP TABLE practica (
  titular text NOT NULL, objetivo_id text NOT NULL, intento uuid NOT NULL,
  dia date NOT NULL, minutos integer CHECK (minutos > 0),
  PRIMARY KEY (titular,intento),
  FOREIGN KEY (titular,objetivo_id) REFERENCES objetivo(titular,id)
);
INSERT INTO objetivo VALUES
  ('fixture','estudio','Estudio','2026-07-06','America/Argentina/Buenos_Aires','minutos',180),
  ('fixture','practicar','Práctica','2026-07-06','America/Argentina/Buenos_Aires','sesiones',2);
INSERT INTO reserva_elegida
SELECT 'fixture',id,'lunes',timestamptz '2026-07-06 03:00Z',timestamptz '2026-07-06 04:00Z' FROM objetivo
UNION ALL
SELECT 'fixture',id,'domingo',timestamptz '2026-07-13 02:00Z',timestamptz '2026-07-13 03:30Z' FROM objetivo;
INSERT INTO practica VALUES
  ('fixture','estudio','00000000-0000-4000-8000-000000000001','2026-07-06',60),
  ('fixture','practicar','00000000-0000-4000-8000-000000000002','2026-07-06',NULL);
CREATE TEMP VIEW balance AS
WITH semanas AS (
  SELECT *, lunes::timestamp AT TIME ZONE zona AS desde,
    (lunes+7)::timestamp AT TIME ZONE zona AS hasta FROM objetivo
)
SELECT o.titular,o.id,o.meta,coalesce((
  SELECT CASE WHEN o.unidad='sesiones' THEN count(*) FILTER (WHERE r.inicio>=o.desde)
    ELSE sum(extract(epoch FROM least(r.fin,o.hasta)-greatest(r.inicio,o.desde))/60) END
  FROM reserva_elegida r WHERE (r.titular,r.objetivo_id)=(o.titular,o.id)
    AND r.inicio<o.hasta AND r.fin>o.desde
),0) AS plan,coalesce((
  SELECT CASE WHEN o.unidad='sesiones' THEN count(*) ELSE sum(p.minutos) END
  FROM practica p WHERE (p.titular,p.objetivo_id)=(o.titular,o.id)
    AND p.dia>=o.lunes AND p.dia<o.lunes+7
),0) AS realizado FROM semanas o;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM balance WHERE id='estudio' AND (meta,plan,realizado)=(180,120,60))
    OR NOT EXISTS (SELECT FROM balance WHERE id='practicar' AND (meta,plan,realizado)=(2,2,1))
    THEN RAISE EXCEPTION 'Balance incorrecto'; END IF;
END $$;
UPDATE reserva_elegida SET inicio=inicio+interval '7 days', fin=fin+interval '7 days' WHERE bloque='lunes';
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM balance WHERE id='estudio' AND (meta,plan,realizado)=(180,60,60))
    OR NOT EXISTS (SELECT FROM balance WHERE id='practicar' AND (meta,plan,realizado)=(2,1,1))
    THEN RAISE EXCEPTION 'Reprogramación incorrecta'; END IF;
END $$;
ROLLBACK;
```

## Primera entrega funcional pendiente

1. Añadir persistencia privada y validación de zona, semana y cantidades en el servidor. Para los hábitos admitir sesiones sin declarar duración; la duración solo es obligatoria en metas de minutos. Vincular únicamente bloques existentes del titular.
2. Añadir «Registrar realizado» bajo Revisión semanal con confirmación explícita. Proteger el reintento del registro mediante UUID y comparación del contenido dentro de una transacción. Dos sesiones deliberadas del mismo día pueden ser distintas. Una edición obsoleta debe devolver conflicto.
3. Probar desde dos perfiles sincronización, reprogramación, revocación de sesión, cierre de semana y conservación de registros al archivar. El ensayo SQL verifica el cálculo; la autorización HTTP, los recibos y la UI requieren su propia implementación y pruebas.
