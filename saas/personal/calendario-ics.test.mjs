import test from 'node:test';
import assert from 'node:assert/strict';
import {planICS,escribirICS} from './calendario-ics.mjs';

const base={uid:'muestra@local',title:'Revisión, práctica; muestra',start:'2026-07-01T13:00:00Z',end:'2026-07-01T14:00:00Z'};
test('el intercambio conserva el texto y los instantes, y separa identidad y solapamiento',()=>{
  const archivo=escribirICS([base]);
  assert.deepEqual(planICS(archivo,[],'UTC').nuevos,[base]);
  assert.equal(planICS(archivo,[base],'UTC').omitidos.length,1);
  const otro={...base,uid:'segundo@local'};
  const plan=planICS(archivo,[otro],'UTC');
  assert.deepEqual(plan.solapados,[base.uid]);
  assert.notEqual(plan.token,planICS(archivo,[],'UTC').token);
  assert.equal(planICS(escribirICS([base,base]),[],'UTC').nuevos.length,0);
});
test('recurrencias, horas flotantes y días completos quedan fuera de la importación',()=>{
  const file=escribirICS([base]);
  for(const from of ['DTSTART:20260701T130000','DTSTART;VALUE=DATE:20260701','RRULE:FREQ=DAILY\r\nDTSTART:20260701T130000Z']) {
    const plan=planICS(file.replace('DTSTART:20260701T130000Z',from),[],'UTC');
    assert.equal(plan.nuevos.length,0);assert.ok(plan.omitidos[0].motivo);
  }
});

const calendario=(...eventos)=>['BEGIN:VCALENDAR','VERSION:2.0',...eventos.flatMap(lineas=>
  ['BEGIN:VEVENT',...lineas,'END:VEVENT']),'END:VCALENDAR'].join('\r\n');
const dia=['UID:dia','SUMMARY:Cierre de muestra','DTSTART;VALUE=DATE:20260308','DTEND;VALUE=DATE:20260309'];
const diaria=['UID:curso','SUMMARY:Práctica','DTSTART:20260307T140000Z','DTEND:20260307T143000Z','RRULE:FREQ=DAILY;COUNT=4'];
const zona='America/New_York',ventana={desde:'2026-03-07',hasta:'2026-03-09'};

test('día completo local de 23 horas: consentimiento explícito, fin exclusivo y exportación DATE',()=>{
  const f=calendario(dia);
  assert.equal(planICS(f,[],zona).nuevos.length,0);
  const {nuevos}=planICS(f,[],zona,{bloquearDias:true});
  assert.equal(nuevos[0].start,'2026-03-08T05:00:00Z');
  assert.equal(nuevos[0].end,'2026-03-09T04:00:00Z');
  const salida=escribirICS(nuevos);
  assert.match(salida,/DTEND;VALUE=DATE:20260309/);
  assert.equal(planICS(salida,nuevos,zona,{bloquearDias:true}).nuevos.length,0);
  assert.equal(planICS(calendario([...dia,'TRANSP:TRANSPARENT']),[],zona,{bloquearDias:true}).nuevos.length,0);
});
test('ventanas inclusivas y EXDATE UTC: identidad estable y conservación de la serie previa',()=>{
  const f=calendario([...diaria,'EXDATE:20260308T140000Z']);
  const p=planICS(f,[],zona,ventana);
  assert.deepEqual(p.nuevos.map(e=>e.start),['2026-03-07T14:00:00Z','2026-03-09T14:00:00Z']);
  assert.match(p.notas[0],/1 fuera y 1 EXDATE/);
  assert.equal(planICS(f,p.nuevos,zona,ventana).nuevos.length,0);
  const mas={...ventana,hasta:'2026-03-10'};
  assert.equal(planICS(f,p.nuevos,zona,mas).nuevos.length,1);
  assert.equal(planICS(f.replace('COUNT=4','COUNT=5'),p.nuevos,zona,mas).nuevos.length,0);
  const salida=escribirICS(p.nuevos);
  assert.equal(planICS(salida,p.nuevos,zona).nuevos.length,0);
});
test('reglas fuera de alcance y límite total excluyen la serie completa',()=>{
  for(const cambio of ['FREQ=DAILY;COUNT=101','FREQ=MONTHLY;COUNT=4','FREQ=WEEKLY;COUNT=3;BYDAY=MO']) {
    assert.equal(planICS(calendario(diaria).replace('FREQ=DAILY;COUNT=4',cambio),[],zona,ventana).nuevos.length,0);
  }
  assert.equal(planICS(calendario(diaria),[],zona,{...ventana,hasta:'2027-01-01'}).nuevos.length,0);
  const extensa=diaria.map(l=>l.replace('COUNT=4','COUNT=90'));
  const p=planICS(calendario(extensa,extensa.map(l=>l.replace('UID:curso','UID:otro'))),[],zona,{...ventana,hasta:'2026-06-04'});
  assert.equal(p.nuevos.length,90);assert.match(p.omitidos[0].motivo,/Máximo/);
});
test('la agenda solo bloquea el día elegido y libera el límite exclusivo',async()=>{
  const {personalAgenda}=await import('./store.mjs');
  const oferta=(opciones,limite)=>{
    const eventos=planICS(calendario(dia),[],zona,opciones).nuevos;
    return personalAgenda([{id:'t',text:'Práctica',timeBlocks:[]}],{eventos,timeZone:zona,
      clock:()=>new Date('2026-03-08T05:00:00Z')}).suggest('t',{duration:30,deadline:limite,from:'09:00',until:'09:30'});
  };
  assert.equal(oferta({},'2026-03-08').length,1);
  assert.equal(oferta({bloquearDias:true},'2026-03-08').length,0);
  assert.equal(oferta({bloquearDias:true},'2026-03-09')[0].date,'2026-03-09');
});
test('serie semanal UTC conserva el instante al cruzar DST y muestra el límite de VTIMEZONE',()=>{
  const archivo=calendario(diaria).replace('DAILY;COUNT=4','WEEKLY;COUNT=2');
  const p=planICS(archivo,[],zona,{desde:'2026-03-07',hasta:'2026-03-14'});
  assert.deepEqual(p.nuevos.map(e=>e.start),['2026-03-07T14:00:00Z','2026-03-14T14:00:00Z']);
  const custom=archivo.replace('BEGIN:VEVENT','BEGIN:VTIMEZONE\r\nTZID:ZonaLocal\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT');
  assert.match(planICS(custom,[],zona,ventana).omitidos[0].motivo,/VTIMEZONE/);
});
