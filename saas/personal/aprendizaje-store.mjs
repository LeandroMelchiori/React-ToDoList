import {randomUUID} from 'node:crypto';

const niveles=['Sin evaluar','Conocer','Comprender','Aplicar'];

function texto(valor,max,obligatorio=true) {
  if(typeof valor!=='string' || valor.length>max || (obligatorio && !valor.trim())) throw Error('Campo inválido');
  return valor.trim();
}
export function ampliarFicha(ficha) {
  return {materiales:[],pasos:[],historial:[],dominio:'Sin evaluar',...ficha};
}
export function cambiarAprendizaje(ficha,accion,d) {
  switch(accion) {
    case 'material': {
      const url=new URL(texto(d.url,2000));
      if(!['https:','http:'].includes(url.protocol) || url.username || url.password) throw Error('Enlace inválido');
      ficha.materiales.push({id:randomUUID(),nombre:texto(d.nombre,120),url:url.href,nota:texto(d.nota,2000,false)});
      break;
    }
    case 'paso':
      ficha.pasos.push({id:randomUUID(),nombre:texto(d.nombre,120),hecho:false});
      break;
    case 'marcarPaso': {
      const paso=ficha.pasos.find(p=>p.id===d.id);
      if(!paso || typeof d.hecho!=='boolean') throw Error('Paso inválido');
      paso.hecho=d.hecho;
      break;
    }
    case 'practicar':
      if(d) {
        const fecha=texto(d.fecha,10);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || new Date(fecha).toISOString().slice(0,10)!==fecha) throw Error('Fecha inválida');
        ficha.historial.push({id:randomUUID(),fecha,resultado:texto(d.resultado,1000),
          dificultades:texto(d.dificultades,1000,false),aprendido:texto(d.aprendido,1000,false)});
      }
      ficha.practicas++;
      break;
    case 'dominio':
      if(!niveles.includes(d.nivel)) throw Error('Nivel inválido');
      ficha.dominio=d.nivel;
      break;
    default: throw Error('Acción inválida');
  }
}
