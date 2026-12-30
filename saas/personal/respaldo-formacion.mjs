import {isDeepStrictEqual} from 'node:util';
import {ampliarFicha} from './aprendizaje-store.mjs';

function exigir(ok) {if(!ok) throw Error('Respaldo de Formación inválido');}
const texto=max=>v=>typeof v==='string' && v.length<=max;
const requerido=max=>v=>texto(max)(v) && Boolean(v.trim());
const unoDe=(...valores)=>v=>valores.includes(v);
const uuid=v=>typeof v==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
export function fechaValida(v) {
  if(typeof v!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const fecha=new Date(v);return Number.isFinite(+fecha) && fecha.toISOString().slice(0,10)===v;
}
function enlace(v) {
  if(!texto(8192)(v)) return false;
  try {const url=new URL(v);return ['http:','https:'].includes(url.protocol) && !url.username && !url.password;}
  catch {return false;}
}
const registro=campos=>v=>v!==null && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===Object.keys(campos).length &&
  Object.entries(campos).every(([k,validar])=>Object.hasOwn(v,k) && validar(v[k]));
const lista=campos=>v=>Array.isArray(v) && v.every(registro(campos)) && new Set(v.map(x=>x.id)).size===v.length;
export const repasoValido=registro({dias:unoDe(1,3,7,14,30),fecha:fechaValida});
const base={id:uuid,tema:requerido(120),area:texto(100),objetivo:texto(500),practica:requerido(120),
  notas:texto(8000),material:v=>v==='' || enlace(v),prioridad:unoDe('Alta','Media','Baja'),
  estado:unoDe('Por empezar','En curso','Pausada','Finalizada'),practicas:v=>Number.isSafeInteger(v) && v>=0};
const completa={...base,materiales:lista({id:uuid,nombre:requerido(120),url:enlace,nota:texto(2000)}),
  pasos:lista({id:uuid,nombre:requerido(120),hecho:v=>typeof v==='boolean'}),
  historial:lista({id:uuid,fecha:fechaValida,resultado:requerido(1000),dificultades:texto(1000),aprendido:texto(1000)}),
  dominio:unoDe('Sin evaluar','Conocer','Comprender','Aplicar')};

export function planImportacion(respaldo,actuales) {
  exigir(registro({version:unoDe(1,2),fichas:Array.isArray})(respaldo));
  const existentes=new Map(actuales.map(f=>[f.id,ampliarFicha(f)])),vistas=new Set();
  const nuevas=[],duplicadas=[],conflictos=[];
  for(const f of respaldo.fichas) {
    const esquema=respaldo.version===1?base:completa;
    exigir(registro(respaldo.version===2 && Object.hasOwn(f??{},'repaso')?{...esquema,repaso:repasoValido}:esquema)(f));
    exigir(!vistas.has(f.id) && (f.historial?.length??0)<=f.practicas);
    vistas.add(f.id);
    const ficha=ampliarFicha(f),actual=existentes.get(f.id);
    if(!actual) nuevas.push(ficha);
    else if(isDeepStrictEqual(actual,ficha)) duplicadas.push(f.tema);
    else conflictos.push(f.tema);
  }
  return {nuevas,duplicadas,conflictos};
}
