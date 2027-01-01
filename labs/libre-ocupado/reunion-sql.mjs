import {randomUUID} from 'node:crypto';
import {consultarGrupo} from './grupo-sql.mjs';

export async function prepararReunion(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS propuesta_lab (
    id uuid PRIMARY KEY, inicio timestamptz NOT NULL, fin timestamptz NOT NULL,
    vence timestamptz NOT NULL, estado text NOT NULL, permisos jsonb NOT NULL,
    votos text[] NOT NULL, creada bigint GENERATED ALWAYS AS IDENTITY UNIQUE);
    ALTER TABLE propuesta_lab ADD COLUMN IF NOT EXISTS grupo text NOT NULL
      DEFAULT 'Taller de muestra' REFERENCES grupo_lab(nombre);
    CREATE TABLE IF NOT EXISTS ocupacion_lab (
    persona text NOT NULL, inicio timestamptz NOT NULL, fin timestamptz NOT NULL,
    propuesta uuid REFERENCES propuesta_lab, CHECK (inicio < fin), UNIQUE(persona,propuesta))`);
}

// Un solo grupo de ensayo. El bloqueo de las tablas ordena también las revocaciones
// y las escrituras de ocupación desde otras conexiones. No se mantiene entre peticiones.
async function transaccion(db,operacion) {
  const cliente=await db.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('LOCK TABLE miembro_lab, propuesta_lab, ocupacion_lab IN SHARE ROW EXCLUSIVE MODE');
    const resultado=await operacion(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch(error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {cliente.release();}
}

async function contexto(c,actor) {
  const grupo=await consultarGrupo(c,actor);
  if(!['Propietaria','Miembro'].includes(grupo.rol)) return {grupo};
  const miembros=await c.query(`SELECT persona,invitacion FROM miembro_lab
    WHERE grupo='Taller de muestra' AND aceptada ORDER BY persona`);
  const permisos=Object.fromEntries(miembros.rows.map(m=>[m.persona,m.invitacion]));
  const completa=Boolean(permisos.Bruno && permisos.Carla);
  const {rows:[p]}=await c.query(`SELECT *, vence<=clock_timestamp() AS caducada,
    permisos=$1::jsonb AS autorizada FROM propuesta_lab WHERE grupo=$2 ORDER BY creada DESC LIMIT 1`,[permisos,grupo.grupo]);
  if(p?.estado==='Pendiente' && (!p.autorizada || p.caducada)) {
    p.estado=p.autorizada?'Caducada':'Revocada';
    await c.query('UPDATE propuesta_lab SET estado=$2 WHERE id=$1',[p.id,p.estado]);
  }
  const visible=p && (grupo.rol==='Propietaria' || permisos[actor]===p.permisos[actor]);
  const puedeProponer=grupo.rol==='Propietaria' && completa && p?.estado!=='Pendiente';
  return {grupo,permisos,p,visible,puedeProponer};
}

export function vistaEquipo(db,actor) {
  return transaccion(db,async c=>{
    const {grupo,p,visible,puedeProponer}=await contexto(c,actor);
    if(puedeProponer===undefined) return grupo;
    const reunion={puedeProponer};
    if(visible) Object.assign(reunion,{id:p.id,inicio:p.inicio,fin:p.fin,estado:p.estado,
      aceptadas:p.votos.length,puedeAceptar:p.estado==='Pendiente' && !p.votos.includes(actor)});
    return {...grupo,reunion};
  });
}

export function votarReunion(db,actor,accion,id) {
  return transaccion(db,async c=>{
    const {permisos,p,visible,puedeProponer}=await contexto(c,actor);
    if(accion==='proponer') {
      if(!puedeProponer) return 403;
      await c.query(`WITH slot AS (SELECT ((clock_timestamp() AT TIME ZONE 'UTC')::date + 1
        + time '10:00') AT TIME ZONE 'UTC' AS inicio)
        INSERT INTO propuesta_lab(id,inicio,fin,vence,estado,permisos,votos)
        SELECT $1,inicio,inicio+interval '30 minutes',clock_timestamp()+interval '5 minutes',
        'Pendiente',$2,ARRAY[$3::text] FROM slot`,[randomUUID(),permisos,actor]);
      return 200;
    }
    if(!visible) return 403;
    if(p.id!==id || !['Pendiente','Reservada'].includes(p.estado)) return 409;
    if(p.votos.includes(actor)) return 200;
    const votos=[...p.votos,actor];
    let estado='Pendiente';
    if(votos.length===3) {
      const ocupada=await c.query(`SELECT 1 FROM ocupacion_lab WHERE persona=ANY($1::text[])
        AND inicio<$3 AND $2<fin LIMIT 1`,[votos,p.inicio,p.fin]);
      estado=ocupada.rowCount?'Horario ocupado':'Reservada';
      if(estado==='Reservada') await c.query(`INSERT INTO ocupacion_lab(persona,inicio,fin,propuesta)
        SELECT unnest($1::text[]),$2,$3,$4`,[votos,p.inicio,p.fin,id]);
    }
    await c.query('UPDATE propuesta_lab SET votos=$2,estado=$3 WHERE id=$1',[id,votos,estado]);
    return 200;
  });
}
