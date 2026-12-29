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
