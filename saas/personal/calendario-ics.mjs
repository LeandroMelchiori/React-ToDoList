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

function evento(c) {
  const campos=new Set(['uid','dtstart','dtend','summary','dtstamp','created','last-modified','sequence','class','status','transp']);
  if(c.getAllSubcomponents().length || c.getAllProperties().some(p=>!campos.has(p.name)))
    rechazar('Contiene recurrencias, detalles u otros campos sin soporte.');
  for(const campo of campos) if(c.getAllProperties(campo).length>1) rechazar('Propiedad repetida.');
  const valor=k=>c.getFirstPropertyValue(k);
  if(valor('status') && valor('status')!=='CONFIRMED' || valor('transp') && valor('transp')!=='OPAQUE')
    rechazar('Solo se admiten compromisos confirmados y ocupados.');
  const uid=valor('uid'),title=valor('summary');
  if(typeof uid!=='string' || !uid.trim() || uid.length>255 || typeof title!=='string' || !title.trim() || title.length>200)
    rechazar('UID o título inválido.');
  const start=instante(c.getFirstProperty('dtstart')),end=instante(c.getFirstProperty('dtend'));
  if(start>=end) rechazar('El fin debe ser posterior al inicio.');
  return {uid,title,start,end};
}

export function planICS(texto,existentes,zona) {
  if(typeof texto!=='string' || Buffer.byteLength(texto)>1048576) rechazar('Archivo inválido.');
  const raiz=new ICAL.Component(ICAL.parse(texto));
  if(raiz.name!=='vcalendar' || raiz.getFirstPropertyValue('version')!=='2.0' ||
    raiz.hasProperty('method') && raiz.getFirstPropertyValue('method')!=='PUBLISH' ||
    raiz.getAllSubcomponents().some(c=>c.name!=='vevent')) rechazar('Se requiere un calendario 2.0 con eventos simples.');
  const componentes=raiz.getAllSubcomponents('vevent'),conteo=new Map();
  for(const c of componentes) {const uid=c.getFirstPropertyValue('uid');conteo.set(uid,(conteo.get(uid)??0)+1);}
  const anteriores=new Map(existentes.map(e=>[e.uid,e])),nuevos=[],omitidos=[];
  for(const [i,c] of componentes.entries()) {
    try {
      const e=evento(c),previo=anteriores.get(e.uid);
      if(conteo.get(e.uid)>1) rechazar('UID repetido dentro del archivo.');
      if(previo) rechazar(previo.title===e.title && previo.start===e.start && previo.end===e.end?'Ya existe.':'Conflicto de UID: se conserva la versión actual.');
      nuevos.push(e);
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
  const resumen={zona,nuevos,omitidos,solapados};
  return {...resumen,token:createHash('sha256').update(JSON.stringify([texto,resumen])).digest('hex')};
}

export function escribirICS(eventos) {
  const cal=new ICAL.Component('vcalendar');
  cal.addPropertyWithValue('prodid','-//TaskFlow//Agenda personal//ES');
  cal.addPropertyWithValue('version','2.0');
  const sello=ICAL.Time.fromJSDate(new Date(),true);
  for(const {uid,title,start,end} of eventos) {
    const e=new ICAL.Component('vevent');
    for(const [k,v] of [['uid',uid],['summary',title],['dtstamp',sello],['dtstart',ICAL.Time.fromDateTimeString(start)],['dtend',ICAL.Time.fromDateTimeString(end)]])
      e.addPropertyWithValue(k,v);
    cal.addSubcomponent(e);
  }
  return cal.toString()+'\r\n';
}
