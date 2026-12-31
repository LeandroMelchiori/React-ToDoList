import {prepareGoals,goals} from './objetivos.mjs';
import {planICS,escribirICS} from './calendario-ics.mjs';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {Temporal} from '@js-temporal/polyfill';
import { memoryAgenda } from './dist-domain/agenda.js';

export function openPool() {
  const host=process.env.PGHOST;
  if (host!=='127.0.0.1' && !host?.startsWith('/')) throw Error('Usar PostgreSQL local');
  const file=process.env.PGPASSWORD_FILE;
  const password=file ? async()=>(await readFile(file,'utf8')).trimEnd() : undefined;
  return new pg.Pool({host,password,max:4,connectionTimeoutMillis:3000});
}
export async function init(pool) {
  await pool.query('CREATE TABLE IF NOT EXISTS personal_agenda(owner text PRIMARY KEY, tasks jsonb NOT NULL CHECK(jsonb_typeof(tasks)=\'array\'))');
  await pool.query("ALTER TABLE personal_agenda ADD COLUMN IF NOT EXISTS eventos jsonb NOT NULL DEFAULT '[]'");
  await pool.query('ALTER TABLE personal_agenda ADD COLUMN IF NOT EXISTS recovery_scope uuid NOT NULL DEFAULT gen_random_uuid()');
  await prepareGoals(pool);
  await pool.query(`CREATE TABLE IF NOT EXISTS personal_create_receipt (
    owner text REFERENCES personal_agenda(owner) ON DELETE CASCADE,
    operation_id uuid NOT NULL, request_digest text NOT NULL, task_id text NOT NULL,
    PRIMARY KEY(owner,operation_id))`);
}
const operationPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const defaultZone = 'America/Argentina/Buenos_Aires';
const hhmm = time => time.toPlainTime().toString({smallestUnit:'minute'});

function storedInterval(block) {
  // All personal v1 reservations were written in UTC. Never reinterpret them in the display zone.
  const start = Temporal.Instant.from(block.date+'T'+block.startTime+'Z');
  const end = Temporal.Instant.from((block.endDate ?? block.date)+'T'+block.endTime+'Z');
  if (Temporal.Instant.compare(start,end)>=0) throw Error('Revisá el intervalo guardado.');
  return {start,end};
}

function project(interval,zone) {
  const start = interval.start.toZonedDateTimeISO(zone);
  const end = interval.end.toZonedDateTimeISO(zone);
  return {date:start.toPlainDate().toString(),endDate:end.toPlainDate().toString(),
    startTime:hhmm(start),endTime:hhmm(end)};
}

function localInstant(date,time,zone) {
  try {
    return date.toPlainDateTime(time).toZonedDateTime(zone,{disambiguation:'reject'}).toInstant();
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

export function personalAgenda(tasks,{eventos=[],clock=()=>new Date(),timeZone=process.env.TASKFLOW_TIME_ZONE || defaultZone}={}) {
  const now=Temporal.Instant.from(clock().toISOString());
  const today=now.toZonedDateTimeISO(timeZone).toPlainDate();
  const lastDay=today.add({days:6});
  function pending(id) {
    const task=tasks.find(item=>item.id===id && !item.completed && !item.archivedAt);
    if(!task) throw Error('La tarea ya no está pendiente.');
    return task;
  }
  function archive(task) {
    task.archivedAt=now.toString();
    task.timeBlocks=task.timeBlocks.filter(block=>storedInterval(block).end.epochMilliseconds<=now.epochMilliseconds);
  }
  function* available(id,{duration,deadline,from='09:00',until='18:00'}) {
    if(pending(id).followUpDate>today.toString()) throw Object.assign(Error('Tarea en espera'),{code:'SLOT_UNAVAILABLE'});
    const validTime=value=>typeof value==='string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
    if(![30,60,120].includes(duration) || !validTime(from) || !validTime(until) || from>=until)
      throw Error('Revisá la duración y la franja.');
    const limit=Temporal.PlainDate.from(deadline);
    if(limit.toString()!==deadline || Temporal.PlainDate.compare(limit,today)<0 || Temporal.PlainDate.compare(limit,lastDay)>0)
      throw Error('Revisá la fecha límite.');
    const busy=tasks.filter(t=>t.id!==id).flatMap(t=>t.timeBlocks.map(storedInterval)).concat(eventos.map(e=>({start:Temporal.Instant.from(e.start),end:Temporal.Instant.from(e.end)})));
    for(let date=today; Temporal.PlainDate.compare(date,limit)<=0; date=date.add({days:1})) {
      const boundary=date.toPlainDateTime(until);
      for(let local=date.toPlainDateTime(from);;local=local.add({minutes:30})) {
        const finish=local.add({minutes:duration});
        if(Temporal.PlainDateTime.compare(finish,boundary)>0) break;
        const start=localInstant(date,local.toPlainTime(),timeZone);
        const end=localInstant(date,finish.toPlainTime(),timeZone);
        if(!start || !end || start.epochMilliseconds<now.epochMilliseconds ||
          end.epochMilliseconds-start.epochMilliseconds!==duration*60000) continue;
        if(busy.some(b=>start.epochMilliseconds<b.end.epochMilliseconds && end.epochMilliseconds>b.start.epochMilliseconds)) continue;
        yield {date:date.toString(),startTime:local.toPlainTime().toString({smallestUnit:'minute'}),
          endTime:finish.toPlainTime().toString({smallestUnit:'minute'}),startsAt:start.toString(),endsAt:end.toString()};
      }
    }
  }
  return {
    create:title=>memoryAgenda(tasks).create(title),
    editTask(id,revision,changes) {
      const task=tasks.find(item=>item.id===id);
      if(!task || task.archivedAt || digest(task)!==revision)
        throw Object.assign(Error('La tarea cambió'),{code:'TASK_CHANGED'});
      if(!record(changes) || !['dueDate,priority,state,text','dueDate,priority,state,subtasks,text'].includes(Object.keys(changes).sort().join(',')))
        throw Error('Campos de tarea inválidos');
      const {text,dueDate,priority,state}=changes;
      if(typeof text!=='string' || !text.trim() || text.trim().length>200 ||
        !['low','medium','high'].includes(priority) || !['pending','done','archived'].includes(state))
        throw Error('Datos de tarea inválidos');
      if(dueDate!==null && (typeof dueDate!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ||
        Temporal.PlainDate.from(dueDate).toString()!==dueDate)) throw Error('Fecha inválida');
      if(Object.hasOwn(changes,'subtasks')) {
        const items=changes.subtasks;
        if(!Array.isArray(items) || items.length>12) throw Error('Máximo de 12 subtareas');
        const ids=new Set();
        const validated=items.map(item=>{
          if(!record(item) || Object.keys(item).sort().join(',')!=='completed,id,text' ||
            typeof item.id!=='string' || !operationPattern.test(item.id) || ids.has(item.id) ||
            typeof item.text!=='string' || !item.text.trim() || item.text.trim().length>80 ||
            typeof item.completed!=='boolean') throw Error('Subtarea inválida');
          ids.add(item.id);
          return {id:item.id,text:item.text.trim(),completed:item.completed};
        });
        task.subtasks=validated;
      }
      Object.assign(task,{text:text.trim(),priority,dueDate});
      if(state==='archived') archive(task);
      else if(task.completed!==(state==='done')) {
        task.completed=state==='done';
        task.completedAt=task.completed ? now.toString() : null;
      }
    },
    followUp(id,date) {
      const task=pending(id);
      if(date!==null) {
        const day=Temporal.PlainDate.from(date);
        if(day.toString()!==date || Temporal.PlainDate.compare(day,today)<=0) throw Error('Elegí una fecha local futura.');
      }
      task.followUpDate=date;
    },
    review(id,action) {
      const task=pending(id);
      if(action==='complete') {task.completed=true; task.completedAt=now.toString();}
      else if(action==='unschedule') {
        task.timeBlocks=[];
        task.dueDate=null;
        task.followUpDate=null;
        task.reservationVersion=(task.reservationVersion ?? 0)+1;
      }
      else if(action==='archive') archive(task);
      else throw Error('Acción desconocida');
    },
    read() {
      const first=today.subtract({days:today.dayOfWeek-1});
      const next=first.add({weeks:1});
      const begin=first.toZonedDateTime(timeZone).epochMilliseconds;
      const end=next.toZonedDateTime(timeZone).epochMilliseconds;
      const week={first:first.toString(),last:next.subtract({days:1}).toString(),planned:[],done:[],unplaced:[]};
      for(const task of tasks) {
        if(task.timeBlocks.some(block=>{
          const b=storedInterval(block);
          return b.start.epochMilliseconds<end && b.end.epochMilliseconds>begin;
        })) week.planned.push(task.id);
        if(task.completed && task.completedAt) {
          // Old imports may have a floating timestamp with no known instant.
          let instant;
          try {instant=Temporal.Instant.from(task.completedAt).epochMilliseconds;} catch {}
          if(instant>=begin && instant<end) week.done.push(task.id);
        }
        if(!task.archivedAt && !task.completed && !(task.followUpDate>today.toString()) && !task.timeBlocks.length)
          week.unplaced.push(task.id);
      }
      return {week,today:today.toString(),lastDay:lastDay.toString(),timeZone,
        localTime:hhmm(now.toZonedDateTimeISO(timeZone)),events:eventos.map(e=>({title:e.title,...(e.diaInicio?{diaInicio:e.diaInicio,diaFin:e.diaFin}:{}),...project({start:Temporal.Instant.from(e.start),end:Temporal.Instant.from(e.end)},timeZone)})),
        tasks:tasks.map(task=>({...task,revision:digest(task),timeBlocks:task.timeBlocks.map(b=>({...b,...project(storedInterval(b),timeZone)}))}))};
    },
    suggest(id,request) {
      const reservationVersion=pending(id).reservationVersion ?? 0;
      const options=[];
      for(const slot of available(id,request)) {
        options.push({...slot,reservationVersion});
        if(options.length===3) break;
      }
      return options;
    },
    reserve(id,request,choice) {
      const task=pending(id);
      const version=task.reservationVersion ?? 0;
      if(choice?.reservationVersion!==version)
        throw Object.assign(Error('La reserva cambió.'),{code:'RESERVATION_CHANGED'});
      for(const slot of available(id,request)) {
        if(slot.startsAt!==choice?.startsAt || slot.endsAt!==choice?.endsAt) continue;
        const utc=project({start:Temporal.Instant.from(slot.startsAt),end:Temporal.Instant.from(slot.endsAt)},'UTC');
        task.timeBlocks=[{id:task.timeBlocks.length===1 && task.timeBlocks[0].id || crypto.randomUUID(),...utc}];
        task.reservationVersion=version+1;
        return;
      }
      throw Object.assign(new Error('Ese horario ya no está disponible.'),{code:'SLOT_UNAVAILABLE'});
    }
  };
}

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const stableId = value => typeof value === 'string' && value.trim() !== '' && value.length <= 200;
const invalidBackup = () => {throw Object.assign(Error('Respaldo Lite inválido'),{code:'INVALID_BACKUP'});};

function liteBoards(file) {
  if (!record(file) || !Array.isArray(file.todos)) invalidBackup();
  if (!file.kind && file.version===1 && !('boards' in file))
    return [{id:'personal',name:'Personal',todos:file.todos}];
  if (file.kind!=='taskflow-workspace' || ![1,2].includes(file.version) ||
      !Array.isArray(file.boards) || !Array.isArray(file.savedViews) ||
      (file.version===2 && !Array.isArray(file.orders))) invalidBackup();
  const ids=new Set();
  for (const board of file.boards) {
    if (!record(board) || !stableId(board.id) || ids.has(board.id) || !Array.isArray(board.todos)) invalidBackup();
    ids.add(board.id);
  }
  const active=file.boards.find(b=>b.id===file.activeBoardId);
  if (!active || !isDeepStrictEqual(active.todos,file.todos)) invalidBackup();
  return file.boards;
}

const neutralFields = {kind:'task',dateType:'due',priority:'medium',recurrence:'none',reminder:'none',
  description:null,startDate:null,endDate:null,startTime:null,endTime:null,recurrenceEndDate:null,
  recurrenceCount:null,archivedAt:null,project:null,recurrenceDays:[],completedOccurrences:[],
  excludedOccurrences:[],tags:[],timeBlocks:[],subtasks:[]};
function exclusion(item) {
  if (!record(item) || !stableId(item.id) || typeof item.text!=='string' ||
      !item.text.trim() || item.text.length>200) return 'ID o título inválido';
  if ('completed' in item && typeof item.completed!=='boolean') return 'estado inválido';
  if (item.dueDate!=null) {
    try {if (Temporal.PlainDate.from(item.dueDate).toString()!==item.dueDate) return 'vencimiento inválido';}
    catch {return 'vencimiento inválido';}
  }
  const supported=['id','text','completed','dueDate','order','createdAt','completedAt'];
  if (item.order!=null && !Number.isFinite(item.order)) return 'orden inválido';
  for (const key of ['createdAt','completedAt']) {
    if (item[key]!=null && (typeof item[key]!=='string' || !Number.isFinite(Date.parse(item[key])))) return 'marca temporal inválida';
  }
  const extras=Object.keys(item).filter(k=>!supported.includes(k) &&
    !(Object.hasOwn(neutralFields,k) && isDeepStrictEqual(item[k],neutralFields[k])));
  return extras.length ? 'campos sin soporte: '+extras.join(', ') : '';
}

export function previewLite(file,tasks,owner) {
  const boards=liteBoards(file), existing=new Set(tasks.map(t=>t.id)), additions=[], skipped=[], notes=[];
  const known=['todos','version','exportedAt',...(file.kind ? ['kind','boards','activeBoardId','savedViews','orders'] : [])];
  for(const key of Object.keys(file)) {
    if(!known.includes(key)) notes.push('Se omite la sección '+key);
  }
  if(file.kind) {
    notes.push('Las tareas de los tableros se reúnen en la agenda personal. Se omiten la organización y los metadatos de tablero.');
    if(file.savedViews.length) notes.push('Vistas guardadas omitidas: '+file.savedViews.length);
    if(file.orders?.length) notes.push('Pedidos omitidos: '+file.orders.length);
  }
  for(const board of boards) {
    const counts=new Map();
    for(const item of board.todos) if(stableId(item?.id)) counts.set(item.id,(counts.get(item.id)||0)+1);
    for(const item of board.todos) {
      const label=(typeof board.name==='string' ? board.name : board.id)+' · '+(typeof item?.text==='string' ? item.text.slice(0,200) : '(sin título)');
      const id='lite:'+digest([board.id,item?.id]);
      const reason=exclusion(item) || (counts.get(item.id)>1 ? 'ID repetido en el tablero' :
        existing.has(id) ? 'ya existe; se conserva la versión de la beta' : '');
      if(reason) skipped.push({label,reason});
      else additions.push({id,label,item});
    }
  }
  return {additions,summary:{add:additions.map(a=>a.label),skipped,notes,
    token:digest([owner,file,additions.map(a=>a.id)])}};
}

async function importLite(method,args,tasks,owner) {
  const [file,token]=args;
  const {additions,summary}=previewLite(file,tasks,owner);
  if(method==='previewLite') return summary;
  if(typeof token!=='string' || (additions.length && token!==summary.token))
    throw Object.assign(Error('Cambió la vista previa'),{code:'IMPORT_CONFLICT'});
  for(const {id,item} of additions) {
    const draft=[];
    await memoryAgenda(draft).create(item.text);
    const task=draft[0];
    Object.assign(task,{id,text:item.text,completed:item.completed ?? false,dueDate:item.dueDate ?? null});
    for(const key of ['order','createdAt','completedAt']) if(Object.hasOwn(item,key)) task[key]=item[key];
    tasks.push(task);
  }
  return {added:additions.length,skipped:summary.skipped.length};
}

// Called inside the transaction after locking this owner's agenda.
async function createOnce(db,owner,agenda,title,operationId) {
  if(typeof title!=='string' || typeof operationId!=='string' ||
      !operationPattern.test(operationId))
    throw Error('Solicitud de creación inválida');
  const fingerprint=digest(title.trim());
  const {rows}=await db.query(
    'SELECT request_digest,task_id FROM personal_create_receipt WHERE owner=$1 AND operation_id=$2',
    [owner,operationId]);
  if(rows.length) {
    if(rows[0].request_digest!==fingerprint)
      throw Object.assign(Error('La operación ya se usó con otro nombre'),{code:'CREATE_CONFLICT'});
    return rows[0].task_id;
  }
  const id=await agenda.create(title);
  await db.query('INSERT INTO personal_create_receipt(owner,operation_id,request_digest,task_id) VALUES ($1,$2,$3,$4)',
    [owner,operationId,fingerprint,id]);
  return id;
}

export async function operate(pool,owner,method,args,options,sessionScope,expectedScope) {
  const db=await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query('INSERT INTO personal_agenda(owner,tasks) VALUES ($1,$2) ON CONFLICT DO NOTHING',[owner,'[]']);
    const row=await db.query('SELECT tasks,eventos,recovery_scope FROM personal_agenda WHERE owner=$1 FOR UPDATE',[owner]);
    const tasks=row.rows[0].tasks;
    const eventos=row.rows[0].eventos;
    const agenda=personalAgenda(tasks,{...options,eventos});
    const importing=method==='previewLite' || method==='confirmLite';
    let result;
    const scope=sessionScope ?? row.rows[0].recovery_scope;
    if(expectedScope && expectedScope!==scope) throw Object.assign(Error('Sesión cambiada'),{code:'STALE_SESSION'});
    if(method==='goals') {
      if(!expectedScope) throw Object.assign(Error('Falta sesión'),{code:'STALE_SESSION'});
      const blocks=tasks.flatMap(t=>t.timeBlocks.filter(b=>b.id).map(b=>({id:JSON.stringify([t.id,b.id]),title:t.text,...storedInterval(b)})));
      result=await goals(db,owner,args,blocks,options?.timeZone??process.env.TASKFLOW_TIME_ZONE??defaultZone,Temporal.Instant.from((options?.clock?.()??new Date()).toISOString()));
    } else if(['previewICS','confirmICS','exportICS'].includes(method)) {
      const bloques=tasks.flatMap(t=>t.timeBlocks.map(b=>{
        const {start,end}=storedInterval(b);
        return {uid:'bloque-'+digest([owner,t.id,b.id??b])+'@taskflow',title:t.text,start:start.toString(),end:end.toString()};
      }));
      const existentes=[...eventos,...bloques];
      if(method==='exportICS') result={contenido:escribirICS(existentes),eventos:existentes.map(({title,start,end,diaInicio,diaFin})=>({title,start,end,diaInicio,diaFin}))};
      else {
        const plan=planICS(args[0],existentes,options?.timeZone??process.env.TASKFLOW_TIME_ZONE??defaultZone,args[method==='previewICS'?1:2]);
        if(method==='previewICS') result=plan;
        else {
          if(args[1]!==plan.token) throw Object.assign(Error('Revisar archivo'),{code:'IMPORT_CONFLICT'});
          if(plan.nuevos.length) await db.query('UPDATE personal_agenda SET eventos=$2 WHERE owner=$1',[owner,JSON.stringify([...eventos,...plan.nuevos])]);
          result={agregados:plan.nuevos.length};
        }
      }
    }
    else if(method==='create') {
      if(args.length!==2) throw Error('Se requiere una clave de operación');
      result=await createOnce(db,owner,agenda,...args);
    } else if(method==='receipt') {
      if(args.length!==1 || typeof args[0]!=='string' || !operationPattern.test(args[0])) throw Error('Clave inválida');
      const receipt=await db.query('SELECT task_id FROM personal_create_receipt WHERE owner=$1 AND operation_id=$2',[owner,args[0]]);
      result={taskId:receipt.rows[0]?.task_id ?? null};
    } else if(method==='read') result={...await agenda.read(),recoveryScope:scope};
    else if(importing) result=await importLite(method,args,tasks,owner);
    else result=await agenda[method](...args);
    if (method==='editTask' || method==='create' || method==='reserve' || method==='followUp' || method==='review' || (method==='confirmLite' && result.added>0))
      await db.query('UPDATE personal_agenda SET tasks=$2 WHERE owner=$1',[owner,JSON.stringify(tasks)]);
    await db.query('COMMIT');
    return result ?? null;
  } catch(error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {db.release();}
}
