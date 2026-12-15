import {readFile} from 'node:fs/promises';
import pg from 'pg';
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
export async function operate(pool,owner,method,args) {
  const db=await pool.connect();
  try {
    await db.query('BEGIN');
    const now=new Date();
    const tomorrow=new Date(now.getTime()+86400000);
    const window={today:now.toISOString().slice(0,10),lastDay:tomorrow.toISOString().slice(0,10),
      earliest:now.toISOString().slice(11,19),events:[]};
    await db.query('INSERT INTO personal_agenda VALUES ($1,$2) ON CONFLICT DO NOTHING',[owner,'[]']);
    const row=await db.query('SELECT tasks FROM personal_agenda WHERE owner=$1 FOR UPDATE',[owner]);
    const agenda=memoryAgenda(row.rows[0].tasks,window);
    const result=await agenda[method](...args);
    if (method==='create' || method==='reserve')
      await db.query('UPDATE personal_agenda SET tasks=$2 WHERE owner=$1',[owner,JSON.stringify((await agenda.read()).tasks)]);
    await db.query('COMMIT');
    return result ?? null;
  } catch(error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {db.release();}
}
