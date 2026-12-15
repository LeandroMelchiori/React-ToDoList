import {readFile,writeFile} from 'node:fs/promises';
import {openPool,init} from './store.mjs';
const [action,file]=process.argv.slice(2);
if(!file || !['save','restore'].includes(action)) throw Error('backup.mjs save|restore ARCHIVO');
const pool=openPool();
const db=await pool.connect();
try {
  if(action==='save') {
    const {rows}=await db.query('SELECT owner,tasks FROM personal_agenda ORDER BY owner');
    await writeFile(file,JSON.stringify({version:1,rows}),{flag:'wx',mode:0o600});
  } else {
    const data=JSON.parse(await readFile(file,'utf8'));
    if(data.version!==1 || !Array.isArray(data.rows)) throw Error('Formato desconocido');
    await init(pool);
    await db.query('BEGIN');
    await db.query('LOCK TABLE personal_agenda IN EXCLUSIVE MODE');
    if((await db.query('SELECT 1 FROM personal_agenda LIMIT 1')).rowCount) throw Error('El destino debe estar vacío');
    for(const row of data.rows) {
      if(typeof row.owner!=='string' || !Array.isArray(row.tasks)) throw Error('Fila inválida');
      await db.query('INSERT INTO personal_agenda VALUES ($1,$2)',[row.owner,JSON.stringify(row.tasks)]);
    }
    await db.query('COMMIT');
  }
} catch(error) {await db.query('ROLLBACK');throw error;}
finally {db.release();await pool.end();}
