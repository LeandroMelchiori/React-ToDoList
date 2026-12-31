import {Temporal} from '@js-temporal/polyfill';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function requireValue(truth) { if(!truth) throw Error('Datos de objetivo inválidos'); }
function conflict() { throw Object.assign(Error('Objetivo modificado'),{code:'GOAL_CONFLICT'}); }
function localDay(value) {
  requireValue(typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
  return Temporal.PlainDate.from(value);
}
export async function prepareGoals(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS personal_goal (
    owner text REFERENCES personal_agenda(owner), id uuid NOT NULL, week text NOT NULL,
    zone text NOT NULL, category text NOT NULL, unit text NOT NULL, target integer NOT NULL,
    links jsonb NOT NULL, revision integer NOT NULL DEFAULT 1, PRIMARY KEY(owner,id))`);
  await db.query(`CREATE TABLE IF NOT EXISTS personal_practice (
    owner text NOT NULL, operation uuid NOT NULL, goal uuid NOT NULL, day text NOT NULL,
    minutes integer, PRIMARY KEY(owner,operation), FOREIGN KEY(owner,goal) REFERENCES personal_goal(owner,id))`);
}
function candidates(blocks,week,zone) {
  const begin=week.toZonedDateTime(zone).epochMilliseconds;
  const end=week.add({days:7}).toZonedDateTime(zone).epochMilliseconds;
  return blocks.flatMap(({id,title,start,end:finish})=>{
    const minutes=(Math.min(end,finish.epochMilliseconds)-Math.max(begin,start.epochMilliseconds))/60000;
    return minutes>0?[{id,title,date:start.toZonedDateTimeISO(zone).toPlainDate().toString(),minutes,sessions:Number(start.epochMilliseconds>=begin)}]:[];
  });
}
// The caller holds the owner's agenda row lock for this transaction.
export async function goals(db,owner,args,blocks,zone,today) {
  const [action,weekText,input]=args;
  const week=localDay(weekText);
  requireValue(week.dayOfWeek===1);
  const {rows}=await db.query('SELECT id,category,unit,target,links,revision,zone FROM personal_goal WHERE owner=$1 AND week=$2 ORDER BY category,id',[owner,weekText]);
  if(action==='list') {
    const entries=await db.query('SELECT goal,count(*)::int AS sessions,sum(minutes)::int AS minutes FROM personal_practice WHERE owner=$1 AND goal IN (SELECT id FROM personal_goal WHERE owner=$1 AND week=$2) GROUP BY goal',[owner,weekText]);
    return {choices:candidates(blocks,week,zone),items:rows.map(g=>{
      const choices=candidates(blocks,week,g.zone);
      const measure=g.unit==='minutos'?'minutes':'sessions';
      return {...g,choices,planned:choices.filter(b=>g.links.includes(b.id)).reduce((n,b)=>n+b[measure],0),actual:entries.rows.find(p=>p.goal===g.id)?.[measure]??0};
    })};
  }
  requireValue(input && uuid.test(input.id));
  const goal=rows.find(g=>g.id===input.id);
  if(action==='record') {
    requireValue(goal && uuid.test(input.operation));
    const day=localDay(input.day);
    requireValue(day.toString()>=weekText && day.toString()<week.add({days:7}).toString() && day.toString()<=today.toZonedDateTimeISO(goal.zone).toPlainDate().toString());
    requireValue(goal.unit==='sesiones'?input.minutes===null:Number.isInteger(input.minutes) && input.minutes>0 && input.minutes<=1440);
    const receipt=await db.query('SELECT goal,day,minutes FROM personal_practice WHERE owner=$1 AND operation=$2',[owner,input.operation]);
    if(receipt.rowCount) {
      const old=receipt.rows[0];
      if(old.goal!==input.id || old.day!==input.day || old.minutes!==input.minutes) conflict();
      return {operation:input.operation};
    }
    if(input.revision!==goal.revision) conflict();
    await db.query('INSERT INTO personal_practice(owner,operation,goal,day,minutes) VALUES ($1,$2,$3,$4,$5)',[owner,input.operation,input.id,input.day,input.minutes]);
    await db.query('UPDATE personal_goal SET revision=revision+1 WHERE owner=$1 AND id=$2',[owner,input.id]);
    return {operation:input.operation};
  }
  requireValue(['create','edit'].includes(action));
  requireValue(typeof input.category==='string' && input.category.trim().length>0 && input.category.length<=80);
  requireValue(['minutos','sesiones'].includes(input.unit) && Number.isInteger(input.target) && input.target>=1 && input.target<=10080);
  if(action==='edit' && (!goal || goal.revision!==input.revision)) conflict();
  if(action==='create' && (goal || rows.length>=64)) conflict();
  requireValue(!goal || goal.unit===input.unit);
  const allowed=new Set([...candidates(blocks,week,goal?.zone??zone).map(b=>b.id),...(goal?.links??[])]);
  requireValue(Array.isArray(input.links) && input.links.length<=64 && new Set(input.links).size===input.links.length && input.links.every(id=>allowed.has(id)));
  if(action==='create') await db.query('INSERT INTO personal_goal(owner,id,week,zone,category,unit,target,links) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',[owner,input.id,weekText,zone,input.category.trim(),input.unit,input.target,JSON.stringify(input.links)]);
  else await db.query('UPDATE personal_goal SET category=$3,target=$4,links=$5,revision=revision+1 WHERE owner=$1 AND id=$2',[owner,input.id,input.category.trim(),input.target,JSON.stringify(input.links)]);
  return {id:input.id};
}
