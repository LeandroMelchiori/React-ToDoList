import test from 'node:test';
import assert from 'node:assert/strict';
import {Temporal} from '@js-temporal/polyfill';
import {goals} from './objetivos.mjs';

test('El domingo que cruza el lunes local aporta solo su tramo semanal; reprogramar conserva la práctica',async()=>{
  const zone='America/Argentina/Buenos_Aires', week='2026-07-06';
  const goalsRows=['minutos','sesiones'].map((unit,i)=>({id:String(i),zone,unit,links:['lunes','domingo']}));
  const db={query:async sql=>({rows:sql.includes('personal_practice')?
    [{goal:'0',minutes:60},{goal:'1',sessions:1}]:goalsRows})};
  const block=(id,start,end)=>({id,title:'Ficticio',start:Temporal.Instant.from(start),end:Temporal.Instant.from(end)});
  const blocks=[block('lunes','2026-07-06T13:00Z','2026-07-06T14:00Z'),block('domingo','2026-07-13T02:00Z','2026-07-13T03:30Z')];
  async function totals() {
    const {items}=await goals(db,'fixture',['list',week],blocks,zone);
    return items.map(({planned,actual})=>[planned,actual]);
  }
  assert.deepEqual(await totals(),[[120,60],[2,1]]);
  blocks[0]=block('lunes','2026-07-13T13:00Z','2026-07-13T14:00Z');
  assert.deepEqual(await totals(),[[60,60],[1,1]]);
  blocks.push(block('previo','2026-07-06T02:30Z','2026-07-06T03:30Z'));
  goalsRows.forEach(g=>g.links.push('previo'));
  assert.deepEqual(await totals(),[[90,60],[1,1]]);
});
