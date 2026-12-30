import assert from 'node:assert/strict';
import test from 'node:test';
import {personalAgenda} from './store.mjs';

const opts = {clock:()=>new Date('2026-07-02T01:35:00Z')};
const request = {duration:30,deadline:'2026-07-01',from:'21:15',until:'23:45'};
const seed = () => [{id:'a',text:'A',completed:false,timeBlocks:[]},{id:'b',text:'B',completed:false,timeBlocks:[]}];

test('medianoche UTC, hora pasada, bloque antiguo y proyección sin mutar',()=>{
  const tasks=seed();
  tasks[1].timeBlocks=[{id:'legacy',date:'2026-07-02',startTime:'02:15',endTime:'02:45'}];
  const before=structuredClone(tasks);
  const agenda=personalAgenda(tasks,opts);
  assert.equal(agenda.read().today,'2026-07-01');
  assert.equal(agenda.read().tasks[1].timeBlocks[0].startTime,'23:15');
  const offers=agenda.suggest('a',request);
  assert.deepEqual(offers.map(x=>x.startTime),['22:45']);
  assert.equal(offers[0].startsAt,'2026-07-02T01:45:00Z');
  assert.deepEqual(tasks,before);
});

test('selección, competencia por el hueco y reloj nuevo al confirmar',()=>{
  const tasks=seed();
  const agenda=personalAgenda(tasks,opts);
  const offers=agenda.suggest('a',request);
  assert.equal(offers.length,2);
  assert.deepEqual(tasks[0].timeBlocks,[]);
  agenda.reserve('b',request,offers[1]);
  assert.throws(()=>agenda.reserve('a',request,offers[1]),{code:'SLOT_UNAVAILABLE'});
  assert.throws(()=>personalAgenda(tasks,{clock:()=>new Date('2026-07-02T01:46:00Z')}).reserve('a',request,offers[0]),{code:'SLOT_UNAVAILABLE'});
  assert.deepEqual(tasks[0].timeBlocks,[]);
  agenda.reserve('a',request,offers[0]);
  assert.equal(tasks[0].timeBlocks[0].date,'2026-07-02');
  assert.equal(tasks[0].completed,false);
  assert.equal(agenda.read().tasks[0].timeBlocks[0].date,'2026-07-01');
});

test('fin UTC al día siguiente y lectura en otra zona conservan ambos instantes',()=>{
  const tasks=seed();
  const options={clock:()=>new Date('2026-07-01T19:00:00Z')};
  const agenda=personalAgenda(tasks,options);
  const range={duration:60,deadline:'2026-07-01',from:'20:30',until:'21:30'};
  agenda.reserve('a',range,agenda.suggest('a',range)[0]);
  const utc=personalAgenda(tasks,{...options,timeZone:'UTC'}).read().tasks[0].timeBlocks[0];
  assert.deepEqual([utc.date,utc.startTime,utc.endDate,utc.endTime],['2026-07-01','23:30','2026-07-02','00:30']);
});

test('descarta horas inexistentes, ambiguas o con cambio de offset dentro del bloque',()=>{
  for(const [date,from,until,duration] of [['2026-03-08','02:00','03:00',30],['2026-11-01','01:00','02:00',30],['2026-03-08','01:30','03:30',120]]) {
    const agenda=personalAgenda(seed(),{timeZone:'America/New_York',clock:()=>new Date(date+'T04:00:00Z')});
    const offers=agenda.suggest('a',{duration,deadline:date,from,until});
    assert.equal(offers.some(s=>s.date===date),false);
  }
});

test('franja, fecha límite y horizonte de siete fechas locales',()=>{
  const agenda=personalAgenda(seed(),opts);
  assert.equal(agenda.read().lastDay,'2026-07-07');
  assert.throws(()=>agenda.suggest('a',{...request,until:request.from}));
  assert.throws(()=>agenda.suggest('a',{...request,deadline:'2026-07-08'}));
  assert.equal(agenda.suggest('a',{...request,deadline:'2026-07-07'}).length,3);
});

test('una oferta anterior no sobrescribe una reserva de otro cliente ni revive una retirada',()=>{
  const tasks=seed();
  const agenda=personalAgenda(tasks,opts);
  const [primera,segunda]=agenda.suggest('a',request);
  agenda.reserve('a',request,primera);
  const guardado=structuredClone(tasks[0]);
  assert.throws(()=>agenda.reserve('a',request,segunda),{code:'RESERVATION_CHANGED'});
  assert.deepEqual(tasks[0],guardado);
  const vigente=agenda.suggest('a',request)[1];
  agenda.review('a','unschedule');
  assert.throws(()=>agenda.reserve('a',request,vigente),{code:'RESERVATION_CHANGED'});
  assert.deepEqual(tasks[0].timeBlocks,[]);
  agenda.reserve('a',request,agenda.suggest('a',request)[1]);
  assert.equal(tasks[0].completed,false);
});

test('archivar desde Tareas o revisión libera el hueco y conserva el historial',()=>{
  const solicitud={duration:60,deadline:'2026-07-02',from:'13:00',until:'14:00'};
  for(const via of ['edit','review']) {
    const tasks=seed();
    const pasado={id:'ayer',date:'2026-06-28',startTime:'10:00',endTime:'11:00'};
    tasks[0].timeBlocks=[pasado,{id:'futuro',date:'2026-07-02',startTime:'13:00',endTime:'14:00'}];
    const agenda=personalAgenda(tasks,{clock:()=>new Date('2026-07-02T12:00Z'),timeZone:'UTC'});
    assert.equal(agenda.suggest('b',solicitud).length,0);
    if(via==='edit') agenda.editTask('a',agenda.read().tasks[0].revision,{text:'A',dueDate:null,priority:'medium',state:'archived'});
    else agenda.review('a','archive');
    assert.deepEqual(tasks[0].timeBlocks,[pasado]);
    assert.equal(agenda.suggest('b',solicitud).length,1);
    assert.deepEqual(agenda.read().week.planned,[]);
  }
});

test('subtareas de una tarea antigua: validación atómica, revisión y padre independiente',()=>{
  const tasks=seed(), agenda=personalAgenda(tasks,opts);
  const prior=agenda.read().tasks[0].revision;
  const fields={text:'A',dueDate:null,priority:'medium',state:'pending'};
  const step={id:crypto.randomUUID(),text:'Practicar',completed:true};
  for(const subtasks of [[step,step],Array(13).fill(step),[{...step,text:'x'.repeat(81)}],
    [{...step,completed:1}],[{...step,id:'otro'}],[{...step,text:'  '}]]) {
    assert.throws(()=>agenda.editTask('a',prior,{...fields,subtasks}));
    assert.equal(agenda.read().tasks[0].revision,prior);
  }
  agenda.editTask('a',prior,{...fields,subtasks:[step]});
  assert.equal(tasks[0].completed,false);
  assert.deepEqual(tasks[0].subtasks,[step]);
  assert.throws(()=>agenda.editTask('a',prior,{...fields,subtasks:[]}),{code:'TASK_CHANGED'});
  agenda.editTask('a',agenda.read().tasks[0].revision,{...fields,text:'Otro nombre'});
  assert.deepEqual(tasks[0].subtasks,[step]);
});
