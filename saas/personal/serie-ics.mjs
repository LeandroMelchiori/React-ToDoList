import {Temporal} from '@js-temporal/polyfill';
import {createHash} from 'node:crypto';

const huella=valor=>createHash('sha256').update(JSON.stringify(valor)).digest('hex');
const error=mensaje=>{throw Error(mensaje);};
export function fecha(valor) {
  if(typeof valor!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) error('Fecha inválida.');
  return Temporal.PlainDate.from(valor);
}
export function diaCompleto(c,zona,opciones) {
  if(opciones.bloquearDias!==true) error('Día completo omitido: elegí bloquear estos días para importarlo.');
  const inicio=c.getFirstProperty('dtstart'),fin=c.getFirstProperty('dtend');
  if(inicio.getParameter('tzid') || fin && (fin.type!=='date' || fin.getParameter('tzid')))
    error('Inicio y fin deben ser fechas sin TZID.');
  const desde=fecha(inicio.toJSON()[3]),hasta=fin?fecha(fin.toJSON()[3]):desde.add({days:1});
  if(Temporal.PlainDate.compare(desde,hasta)>=0) error('El fin exclusivo debe ser posterior.');
  const medianoche=d=>d.toPlainDateTime('00:00').toZonedDateTime(zona,{disambiguation:'reject'}).toInstant().toString();
  return {diaInicio:desde.toString(),diaFin:hasta.toString(),start:medianoche(desde),end:medianoche(hasta)};
}

export function expandir(c,e,zona,opciones) {
  const regla=c.getFirstProperty('rrule');
  if(!regla) {
    if(c.hasProperty('exdate')) error('EXDATE sin serie.');
    return {eventos:[e]};
  }
  if(e.diaInicio || ['dtstart','dtend'].some(k=>!c.getFirstProperty(k)?.toJSON()[3]?.endsWith('Z')))
    error('Solo se expanden series con inicio y fin UTC.');
  if(!opciones.desde || !opciones.hasta) error('Elegí ambas fechas de la ventana para expandir la serie.');
  const desde=fecha(opciones.desde),hasta=fecha(opciones.hasta);
  const dias=desde.until(hasta).days;
  if(dias<0 || dias>=90) error('Elegí una ventana de 1 a 90 días.');
  const r=regla.toJSON()[3],intervalo=r.interval??1;
  if(!['DAILY','WEEKLY'].includes(r.freq) || !Number.isSafeInteger(r.count) || r.count<1 || r.count>100 ||
    !Number.isSafeInteger(intervalo) || intervalo<1 || intervalo>365 ||
    Object.keys(r).some(k=>!['freq','count','interval'].includes(k)))
    error('Solo DAILY/WEEKLY con COUNT de 1 a 100 e INTERVAL de 1 a 365.');
  const excepciones=new Set();
  for(const p of c.getAllProperties('exdate')) {
    if(p.type!=='date-time' || p.getParameter('tzid')) error('EXDATE requiere instantes UTC.');
    for(const v of p.toJSON().slice(3)) {
      if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/.test(v)) error('EXDATE requiere minutos UTC.');
      excepciones.add(Temporal.Instant.from(v).toString());
    }
  }
  const serie=e.uid,firma=huella([e,r.freq,r.count,intervalo,[...excepciones].sort()]);
  const eventos=[];let fuera=0,excluidas=0;
  const comienzo=Temporal.Instant.from(e.start),final=Temporal.Instant.from(e.end);
  for(let i=0;i<r.count;i++) {
    const hours=24*i*intervalo*(r.freq==='WEEKLY'?7:1);
    const t=comienzo.add({hours}),start=t.toString();
    if(excepciones.delete(start)) {excluidas++;continue;}
    const local=t.toZonedDateTimeISO(zona).toPlainDate();
    if(Temporal.PlainDate.compare(local,desde)<0 || Temporal.PlainDate.compare(local,hasta)>0) {fuera++;continue;}
    eventos.push({...e,uid:'serie-'+huella([serie,i])+'@taskflow',start,end:final.add({hours}).toString(),serie,firma});
  }
  if(excepciones.size) error('EXDATE fuera de las ocurrencias admitidas.');
  return {eventos,nota:r.count+' ocurrencias: '+eventos.length+' en ventana, '+fuera+' fuera y '+excluidas+' EXDATE. Se exportan como eventos individuales.'};
}
