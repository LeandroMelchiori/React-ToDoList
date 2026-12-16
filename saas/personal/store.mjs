import {readFile} from 'node:fs/promises';
import pg from 'pg';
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
}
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

export function personalAgenda(tasks,{clock=()=>new Date(),timeZone=process.env.TASKFLOW_TIME_ZONE || defaultZone}={}) {
  const now=Temporal.Instant.from(clock().toISOString());
  const today=now.toZonedDateTimeISO(timeZone).toPlainDate();
  const lastDay=today.add({days:6});
  function pending(id) {
    const task=tasks.find(item=>item.id===id && !item.completed);
    if(!task) throw Error('La tarea ya no está pendiente.');
    return task;
  }
  function* available(id,{duration,deadline,from='09:00',until='18:00'}) {
    pending(id);
    const validTime=value=>typeof value==='string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
    if(![30,60,120].includes(duration) || !validTime(from) || !validTime(until) || from>=until)
      throw Error('Revisá la duración y la franja.');
    const limit=Temporal.PlainDate.from(deadline);
    if(limit.toString()!==deadline || Temporal.PlainDate.compare(limit,today)<0 || Temporal.PlainDate.compare(limit,lastDay)>0)
      throw Error('Revisá la fecha límite.');
    const busy=tasks.filter(t=>t.id!==id).flatMap(t=>t.timeBlocks.map(storedInterval));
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
    read() {
      return {today:today.toString(),lastDay:lastDay.toString(),timeZone,
        localTime:hhmm(now.toZonedDateTimeISO(timeZone)),events:[],
        tasks:tasks.map(task=>({...task,timeBlocks:task.timeBlocks.map(b=>({...b,...project(storedInterval(b),timeZone)}))}))};
    },
    suggest(id,request) {
      const options=[];
      for(const slot of available(id,request)) {
        options.push(slot);
        if(options.length===3) break;
      }
      return options;
    },
    reserve(id,request,choice) {
      for(const slot of available(id,request)) {
        if(slot.startsAt!==choice?.startsAt || slot.endsAt!==choice?.endsAt) continue;
        const utc=project({start:Temporal.Instant.from(slot.startsAt),end:Temporal.Instant.from(slot.endsAt)},'UTC');
        pending(id).timeBlocks=[{id:crypto.randomUUID(),...utc}];
        return;
      }
      throw Object.assign(new Error('Ese horario ya no está disponible.'),{code:'SLOT_UNAVAILABLE'});
    }
  };
}

export async function operate(pool,owner,method,args,options) {
  const db=await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query('INSERT INTO personal_agenda VALUES ($1,$2) ON CONFLICT DO NOTHING',[owner,'[]']);
    const row=await db.query('SELECT tasks FROM personal_agenda WHERE owner=$1 FOR UPDATE',[owner]);
    const tasks=row.rows[0].tasks;
    const agenda=personalAgenda(tasks,options);
    const result=await agenda[method](...args);
    if (method==='create' || method==='reserve')
      await db.query('UPDATE personal_agenda SET tasks=$2 WHERE owner=$1',[owner,JSON.stringify(tasks)]);
    await db.query('COMMIT');
    return result ?? null;
  } catch(error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {db.release();}
}
