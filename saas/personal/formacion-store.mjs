import {planImportacion,repasoValido} from './respaldo-formacion.mjs';
import {ampliarFicha,cambiarAprendizaje} from './aprendizaje-store.mjs';
import {randomUUID} from 'node:crypto';

export async function prepararFormacion(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS personal_formacion (
    titular text PRIMARY KEY, activa boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 0, fichas jsonb NOT NULL DEFAULT '[]')`);
}

function fichaValida(datos) {
  const ficha={};
  for(const [clave,max] of Object.entries({tema:120,area:100,objetivo:500,practica:120,notas:8000,material:2000})) {
    if(typeof datos?.[clave]!=='string' || datos[clave].length>max) throw Error('Valor inválido');
    ficha[clave]=datos[clave].trim();
  }
  if(!ficha.tema || !ficha.practica || !['Alta','Media','Baja'].includes(datos.prioridad) ||
    !['Por empezar','En curso','Pausada','Finalizada'].includes(datos.estado)) throw Error('Ficha inválida');
  if(ficha.material) {
    const url=new URL(ficha.material);
    if(!['https:','http:'].includes(url.protocol) || url.username || url.password) throw Error('Enlace inválido');
    ficha.material=url.href;
  }
  return {...ficha,prioridad:datos.prioridad,estado:datos.estado};
}

export async function formacion(db,titular,[accion,revision,id,datos]) {
  const consulta='SELECT activa,revision,fichas FROM personal_formacion WHERE titular=$1';
  const vista=fila=>fila?.activa ? {...fila,fichas:fila.fichas.map(ampliarFicha)} : {activa:false,revision:fila?.revision??0};
  if(accion==='leer') return vista((await db.query(consulta,[titular])).rows[0]);
  const c=await db.connect();
  try {
    await c.query('BEGIN');
    if(accion==='activar') await c.query('INSERT INTO personal_formacion(titular) VALUES($1) ON CONFLICT DO NOTHING',[titular]);
    const fila=(await c.query(consulta+' FOR UPDATE',[titular])).rows[0];
    if(!fila || (!fila.activa && accion!=='activar')) throw Error('Módulo desactivado');
    if(fila.revision!==revision) throw Object.assign(Error('Actualizar ficha'),{code:'FORMACION_CONFLICT'});
    if(accion==='previsualizar' || accion==='importar') {
      const plan=planImportacion(datos,fila.fichas);
      if(accion==='previsualizar' || !plan.nuevas.length) {
        await c.query('COMMIT');
        return accion==='previsualizar' ? {revision,nuevas:plan.nuevas.map(f=>f.tema),duplicadas:plan.duplicadas,conflictos:plan.conflictos} : vista(fila);
      }
      fila.fichas.push(...plan.nuevas);
    }
    else if(accion==='activar' || accion==='desactivar') fila.activa=accion==='activar';
    else if(accion==='crear') fila.fichas.push({...fichaValida(datos),id:randomUUID(),practicas:0});
    else {
      fila.fichas=fila.fichas.map(ampliarFicha);
      const ficha=fila.fichas.find(item=>item.id===id);
      if(!ficha) throw Error('Ficha inexistente');
      if(accion==='editar') Object.assign(ficha,fichaValida(datos));
      else if(accion==='eliminar') fila.fichas=fila.fichas.filter(item=>item.id!==id);
      else if(accion==='configurarRepaso') {
        if(datos===null) delete ficha.repaso;
        else if(repasoValido(datos)) ficha.repaso=datos;
        else throw Error('Repaso inválido');
      }
      else cambiarAprendizaje(ficha,accion,datos);
    }
    fila.revision++;
    await c.query('UPDATE personal_formacion SET activa=$2,revision=$3,fichas=$4 WHERE titular=$1',
      [titular,fila.activa,fila.revision,JSON.stringify(fila.fichas)]);
    await c.query('COMMIT');
    return vista(fila);
  } catch(error) {await c.query('ROLLBACK');throw error;}
  finally {c.release();}
}
