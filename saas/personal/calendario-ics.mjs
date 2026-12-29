import {diaCompleto,expandir} from './serie-ics.mjs';
import ICAL from 'ical.js';
import {Temporal} from '@js-temporal/polyfill';
import {createHash} from 'node:crypto';

const rechazar=mensaje=>{throw Error(mensaje);};
function instante(p) {
  if(!p || p.type!=='date-time') rechazar('Se requieren inicio y fin con hora.');
  const valor=p.toJSON()[3],zona=p.getParameter('tzid');
  if(typeof valor!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z?$/.test(valor))
    rechazar('Se admiten eventos con precisión de minutos.');
  if(valor.endsWith('Z') && !zona) return Temporal.Instant.from(valor).toString();
  if(!zona || valor.endsWith('Z')) rechazar('Falta una zona horaria inequívoca.');
  try {return Temporal.PlainDateTime.from(valor).toZonedDateTime(zona,{disambiguation:'reject'}).toInstant().toString();}
  catch {rechazar('Zona u hora local ambigua, inexistente o inválida.');}
}

function evento(c,zona,opciones) {
  const campos=new Set(['uid','dtstart','dtend','summary','dtstamp','created','last-modified','sequence','class','status','transp','rrule','exdate']);
  if(c.getAllSubcomponents().length || c.getAllProperties().some(p=>!campos.has(p.name)))
    rechazar('Contiene recurrencias, detalles u otros campos sin soporte.');
  for(const campo of campos) if(campo!=='exdate' && c.getAllProperties(campo).length>1) rechazar('Propiedad repetida.');
  const valor=k=>c.getFirstPropertyValue(k);
  if(valor('status') && valor('status')!=='CONFIRMED' || valor('transp') && valor('transp')!=='OPAQUE')
    rechazar('Solo se admiten compromisos confirmados y ocupados.');
  const uid=valor('uid'),title=valor('summary');
  if(typeof uid!=='string' || !uid.trim() || uid.length>255 || typeof title!=='string' || !title.trim() || title.length>200)
    rechazar('UID o título inválido.');
  if(c.getFirstProperty('dtstart')?.type==='date') return {uid,title,...diaCompleto(c,zona,opciones)};
  const start=instante(c.getFirstProperty('dtstart')),end=instante(c.getFirstProperty('dtend'));
  if(start>=end) rechazar('El fin debe ser posterior al inicio.');
  return {uid,title,start,end};
}

export function planICS(texto,existentes,zona,opciones={}) {
  if(typeof texto!=='string' || Buffer.byteLength(texto)>1048576) rechazar('Archivo inválido.');
  const raiz=new ICAL.Component(ICAL.parse(texto));
  if(raiz.getAllSubcomponents('vtimezone').length) return {zona,nuevos:[],solapados:[],notas:[],
    omitidos:[{numero:'—',motivo:'Archivo excluido: VTIMEZONE no interpretable por esta versión. Exportá en UTC.'}],token:null};
  if(raiz.name!=='vcalendar' || raiz.getFirstPropertyValue('version')!=='2.0' ||
    raiz.hasProperty('method') && raiz.getFirstPropertyValue('method')!=='PUBLISH' ||
    raiz.getAllSubcomponents().some(c=>c.name!=='vevent')) rechazar('Se requiere un calendario 2.0 con eventos simples.');
  const componentes=raiz.getAllSubcomponents('vevent'),conteo=new Map();
  for(const c of componentes) {const uid=c.getFirstPropertyValue('uid');conteo.set(uid,(conteo.get(uid)??0)+1);}
  const anteriores=new Map(existentes.map(e=>[e.uid,e])),nuevos=[],omitidos=[],notas=[];
  const firmas=new Map(existentes.filter(e=>e.serie).map(e=>[e.serie,e.firma]));
  let expandidos=0;
  for(const [i,c] of componentes.entries()) {
    try {
      const e=evento(c,zona,opciones);
      if(conteo.get(e.uid)>1) rechazar('UID repetido o excepción modificada: grupo omitido.');
      const {eventos,nota}=expandir(c,e,zona,opciones);
      if(nota) {
        if(expandidos+eventos.length>100) rechazar('Máximo de 100 ocurrencias por archivo: serie omitida completa.');
        if(eventos.some(x=>conteo.has(x.uid))) rechazar('Colisión de UID con otra entrada del archivo.');
        if(eventos.some(x=>firmas.has(x.serie) && firmas.get(x.serie)!==x.firma) || anteriores.has(e.uid))
          rechazar('Serie cambiada: se conserva la versión guardada.');
        expandidos+=eventos.length;notas.push(e.title+' · '+nota);
      } else if(firmas.has(e.uid)) rechazar('UID de una serie guardada: se conserva la versión actual.');
      for(const x of eventos) {
        const previo=anteriores.get(x.uid);
        if(!previo) nuevos.push(x);
        else omitidos.push({numero:i+1,motivo:previo.title===x.title && previo.start===x.start && previo.end===x.end &&
          previo.diaInicio===x.diaInicio && previo.diaFin===x.diaFin ? 'Ya existe.' : 'Conflicto de UID: se conserva la versión actual.'});
      }
    } catch(error) {omitidos.push({numero:i+1,motivo:error.message});}
  }
  const coinciden=new Set();
  let anterior;
  for(const e of [...existentes,...nuevos].sort((a,b)=>a.start.localeCompare(b.start))) {
    if(anterior && e.start<anterior.end) {
      coinciden.add(e.uid);coinciden.add(anterior.uid);
    }
    if(!anterior || anterior.end<e.end) anterior=e;
  }
  const solapados=nuevos.filter(e=>coinciden.has(e.uid)).map(e=>e.uid);
  const resumen={zona,nuevos,omitidos,solapados,notas};
  return {...resumen,token:createHash('sha256').update(JSON.stringify([texto,resumen])).digest('hex')};
}

export function escribirICS(eventos) {
  const cal=new ICAL.Component('vcalendar');
  cal.addPropertyWithValue('prodid','-//TaskFlow//Agenda personal//ES');
  cal.addPropertyWithValue('version','2.0');
  const sello=ICAL.Time.fromJSDate(new Date(),true);
  for(const {uid,title,start,end,diaInicio,diaFin} of eventos) {
    const e=new ICAL.Component('vevent');
    for(const [k,v] of [['uid',uid],['summary',title],['dtstamp',sello],['dtstart',diaInicio?ICAL.Time.fromDateString(diaInicio):ICAL.Time.fromDateTimeString(start)],['dtend',diaFin?ICAL.Time.fromDateString(diaFin):ICAL.Time.fromDateTimeString(end)]])
      e.addPropertyWithValue(k,v);
    cal.addSubcomponent(e);
  }
  return cal.toString()+'\r\n';
}
