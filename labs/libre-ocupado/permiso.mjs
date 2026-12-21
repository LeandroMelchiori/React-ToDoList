import {randomUUID} from 'node:crypto';

// Franja ficticia de Ana en UTC, con extremos semiabiertos.
export const ventana = '14 de julio de 2026 · 09:00–12:00 UTC';
const agenda = [
  {inicio:'08:30', fin:'09:30', titulo:'Muestra privada', id:'privado-a'},
  {inicio:'09:15', fin:'10:00', notas:'Detalle de muestra'},
  {inicio:'13:00', fin:'14:00', id:'privado-b'}
];

export function intervalos() {
  const resultado=[];
  let cursor='09:00';
  for (const evento of [...agenda].sort((a,b)=>a.inicio.localeCompare(b.inicio))) {
    const inicio=evento.inicio<'09:00' ? '09:00' : evento.inicio;
    const fin=evento.fin>'12:00' ? '12:00' : evento.fin;
    if (inicio>=fin || fin<=cursor) continue;
    if (cursor<inicio) resultado.push({inicio:cursor,fin:inicio,estado:'Libre'});
    const anterior=resultado.at(-1);
    if (anterior?.estado==='Ocupado' && inicio<=cursor) anterior.fin=fin;
    else resultado.push({inicio,fin,estado:'Ocupado'});
    cursor=fin;
  }
  if (cursor<'12:00') resultado.push({inicio:cursor,fin:'12:00',estado:'Libre'});
  return resultado;
}

export function laboratorio() {
  let permiso;
  function leer(actor) {
    if (actor==='Ana') return {estado:permiso?.estado ?? 'cerrado'};
    if (!permiso || actor!==permiso.destinatario) return {estado:'cerrado'};
    if (permiso.estado==='invitado') return {estado:'invitado',invitacion:permiso.id};
    return {estado:'aceptado',intervalos:intervalos()};
  }
  function actuar(actor,accion,valor) {
    if (actor==='Ana' && accion==='invitar' && valor==='Bruno' && !permiso)
      permiso={id:randomUUID(),destinatario:valor,estado:'invitado'};
    else if (actor==='Ana' && accion==='revocar') permiso=undefined;
    else if (accion==='aceptar' && permiso?.estado==='invitado' && actor===permiso.destinatario && valor===permiso.id)
      permiso.estado='aceptado';
    else throw Error('Operación no disponible');
  }
  return {leer,actuar};
}
