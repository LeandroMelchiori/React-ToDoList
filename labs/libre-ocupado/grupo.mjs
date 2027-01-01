import {randomUUID} from 'node:crypto';

export function grupoPrivado() {
  const miembros=new Map([['Ana',randomUUID()]]);
  const invitaciones=new Map();
  const candidatos=['Bruno','Carla'];
  function leer(actor) {
    if(actor==='Ana') return {rol:'Propietaria',personas:candidatos.map(nombre=>({
      nombre,estado:miembros.has(nombre)?'Miembro':invitaciones.has(nombre)?'Invitación pendiente':'Sin acceso'
    }))};
    if(miembros.has(actor)) return {rol:'Miembro'};
    if(invitaciones.has(actor)) return {rol:'Invitado',invitacion:invitaciones.get(actor)};
    return {rol:'Sin acceso'};
  }
  function actuar(actor,accion,valor) {
    if(actor==='Ana' && candidatos.includes(valor)) {
      if(accion==='invitar' && !miembros.has(valor) && !invitaciones.has(valor)) {
        invitaciones.set(valor,randomUUID());
        return;
      }
      if(accion==='revocar') {
        invitaciones.delete(valor);
        miembros.delete(valor);
        return;
      }
    }
    if(accion==='unirse' && invitaciones.has(actor) && invitaciones.get(actor)===valor) {
      invitaciones.delete(actor);
      miembros.set(actor,randomUUID());
      return;
    }
    throw Error('Acción no disponible');
  }
  return {leer,actuar,membresia:actor=>miembros.get(actor)};
}
