import {randomUUID} from 'node:crypto';

export const inicio=Date.parse('2026-07-14T10:00:00Z');
const fin=inicio+30*60_000;
const participantes=['Ana','Bruno','Carla'];

export function reuniones(grupo,agendas,reloj) {
  let propuesta;
  function vigente() {
    if(propuesta?.estado!=='Pendiente') return;
    if(reloj()>=propuesta.vence) propuesta.estado='Caducada';
    else if(participantes.some(p=>grupo.membresia(p)!==propuesta.permisos.get(p)))
      propuesta.estado='Revocada';
  }
  function leer(actor) {
    vigente();
    if(!grupo.membresia(actor)) return {};
    if(!propuesta || propuesta.permisos.get(actor)!==grupo.membresia(actor))
      return {puedeProponer:actor==='Ana' && participantes.every(p=>grupo.membresia(p))};
    return {estado:propuesta.estado,id:propuesta.id,aceptadas:propuesta.aceptadas.size,
      puedeAceptar:propuesta.estado==='Pendiente' && !propuesta.aceptadas.has(actor),
      puedeProponer:actor==='Ana' && propuesta.estado!=='Pendiente' && participantes.every(p=>grupo.membresia(p))};
  }
  function actuar(actor,accion,id) {
    vigente();
    if(accion==='proponer' && leer(actor).puedeProponer) {
      propuesta={id:randomUUID(),estado:'Pendiente',aceptadas:new Set([actor]),
        permisos:new Map(participantes.map(p=>[p,grupo.membresia(p)])),vence:Math.min(inicio,reloj()+300_000)};
      vigente();
      return;
    }
    if(accion!=='confirmar' || !leer(actor).puedeAceptar || propuesta.id!==id)
      throw Error('Propuesta no disponible');
    propuesta.aceptadas.add(actor);
    if(propuesta.aceptadas.size!==participantes.length) return;
    if(participantes.some(p=>agendas.get(p).some(b=>b.inicio<fin && inicio<b.fin))) {
      propuesta.estado='Horario ocupado';
      return;
    }
    // Validación y escrituras síncronas en un único proceso del laboratorio.
    for(const p of participantes) agendas.get(p).push({inicio,fin});
    propuesta.estado='Reservada';
  }
  return {leer,actuar};
}
