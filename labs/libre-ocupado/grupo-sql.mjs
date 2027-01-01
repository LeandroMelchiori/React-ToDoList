import {randomUUID} from 'node:crypto';

const grupo='Taller de muestra';
const candidatos=['Bruno','Carla'];
export async function prepararGrupo(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS grupo_lab (
    nombre text PRIMARY KEY, propietaria text NOT NULL);
    CREATE TABLE IF NOT EXISTS miembro_lab (
    grupo text REFERENCES grupo_lab(nombre), persona text NOT NULL,
    invitacion uuid NOT NULL, aceptada boolean NOT NULL DEFAULT false,
    PRIMARY KEY(grupo,persona));
    INSERT INTO grupo_lab VALUES ('Taller de muestra','Ana') ON CONFLICT DO NOTHING`);
}
export async function consultarGrupo(db,actor) {
  const {rows}=await db.query(`SELECT g.propietaria, m.persona, m.aceptada, m.invitacion
    FROM grupo_lab g LEFT JOIN miembro_lab m ON m.grupo=g.nombre
    WHERE g.nombre=$1 AND (g.propietaria=$2 OR m.persona=$2)`,[grupo,actor]);
  if(!rows.length) return {rol:'Sin acceso'};
  if(rows[0].propietaria===actor) return {rol:'Propietaria',grupo,personas:candidatos.map(nombre=>{
    const miembro=rows.find(m=>m.persona===nombre);
    return {nombre,estado:miembro?(miembro.aceptada?'Miembro':'Invitación pendiente'):'Sin acceso'};
  })};
  return rows[0].aceptada?{rol:'Miembro',grupo}:{rol:'Invitado',invitacion:rows[0].invitacion};
}
export async function cambiarGrupo(db,actor,accion,valor) {
  if(accion==='unirse') {
    const r=await db.query(`UPDATE miembro_lab SET aceptada=true WHERE grupo=$1
      AND persona=$2 AND invitacion::text=$3 AND NOT aceptada`,[grupo,actor,valor]);
    return r.rowCount?200:403;
  }
  if(!candidatos.includes(valor)) return 403;
  if(accion==='invitar') {
    const r=await db.query(`INSERT INTO miembro_lab(grupo,persona,invitacion)
      SELECT nombre,$3,$4 FROM grupo_lab WHERE nombre=$1 AND propietaria=$2
      ON CONFLICT DO NOTHING`,[grupo,actor,valor,randomUUID()]);
    return r.rowCount?200:403;
  }
  if(accion==='revocar') {
    const r=await db.query(`DELETE FROM miembro_lab m USING grupo_lab g WHERE
      m.grupo=g.nombre AND g.nombre=$1 AND g.propietaria=$2 AND m.persona=$3`,[grupo,actor,valor]);
    return r.rowCount?200:403;
  }
  return 403;
}
