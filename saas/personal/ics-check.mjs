import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {expect} from '@playwright/test';
import {planICS} from './calendario-ics.mjs';

export async function comprobarICS({mobile,desktop,denegado,origin}) {
  const ejemplo=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:taller@fixture',
    'DTSTART;TZID=America/Argentina/Buenos_Aires:20260701T230000','DTEND;TZID=America/Argentina/Buenos_Aires:20260701T233000',
    'SUMMARY:Taller ficticio','END:VEVENT','END:VCALENDAR'].join('\r\n');
  const vista=async p=>(await p.request.get(origin+'/api/read')).json();
  const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
  const archivo=(p,texto)=>p.getByLabel(/Archivo ICS/).setInputFiles({
    name:'agenda.ics',mimeType:'text/calendar',buffer:Buffer.from(texto)});
  await mobile.locator('#cal-ics > summary').focus();await mobile.keyboard.press('Enter');
  await archivo(mobile,ejemplo);
  await expect(mobile.getByText(/1 para agregar · 0 omitidos/)).toBeVisible();
  await click(mobile,'Cancelar selección');assert.equal((await vista(desktop)).events.length,0);
  await desktop.locator('#cal-ics > summary').click();await archivo(desktop,ejemplo);
  await expect(desktop.getByRole('button',{name:'Confirmar importación ICS'})).toBeEnabled();
  await archivo(mobile,ejemplo);await click(mobile,'Confirmar importación ICS');
  await expect(desktop.locator('#event')).toContainText('Taller ficticio');
  await click(desktop,'Confirmar importación ICS');
  await expect(desktop.getByText(/No se pudo confirmar/)).toBeVisible();
  const actual=await vista(desktop);assert.equal(actual.tasks.length,0);
  assert.equal(actual.events[0].date,'2026-07-01');assert.equal(actual.events[0].startTime,'23:00');
  await archivo(mobile,ejemplo.replace('Taller ficticio','Cambio de nombre'));
  await expect(mobile.getByText(/Conflicto de UID/)).toBeVisible();
  await click(desktop,'＋ Crear');await desktop.getByLabel('Nombre').fill('Trabajo de muestra');
  await desktop.getByLabel('Nombre').press('Enter');
  await click(desktop,'Encontrar tiempo');await desktop.getByLabel('Disponible desde').fill('23:00');
  await desktop.getByLabel('Disponible hasta').fill('23:59');await click(desktop,'Buscar huecos');
  await expect(desktop.getByText(/No hay huecos/)).toBeVisible();
  await expect(desktop.getByRole('radio')).toHaveCount(0);await click(desktop,'Cancelar');
  await click(desktop,'Encontrar tiempo');await desktop.getByLabel('Disponible desde').fill('22:30');
  await desktop.getByLabel('Disponible hasta').fill('23:00');await click(desktop,'Buscar huecos');
  // El reloj del ensayo marca 22:35: reservar en el día siguiente.
  await desktop.getByLabel('Fecha límite').fill('2026-07-02');
  await click(desktop,'Buscar huecos');await click(desktop,'Confirmar reserva');
  await expect(desktop.locator('#tasks')).toContainText('Reservado');
  await click(mobile,'Exportar compromisos y reservas');
  const download=mobile.waitForEvent('download');await click(mobile,'Confirmar descarga ICS');
  const texto=await readFile(await (await download).path(),'utf8');
  assert.match(texto,/DTSTART:20260702T020000Z/);assert.equal(texto.match(/BEGIN:VEVENT/g).length,2);
  await archivo(mobile,texto);await expect(mobile.getByText(/Ya existe/)).toHaveCount(2);
  await expect(mobile.getByRole('button',{name:'Confirmar importación ICS'})).toBeDisabled();
  assert.equal((await denegado.request.post(origin+'/api/exportICS',{headers:{Origin:origin},data:[]})).status(),403);
  const antes=(await vista(desktop)).tasks;
  const ampliado=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:dia@fixture','SUMMARY:Cierre simulado',
    'DTSTART;VALUE=DATE:20260703','DTEND;VALUE=DATE:20260704','END:VEVENT','BEGIN:VEVENT','UID:serie@fixture',
    'SUMMARY:Curso simulado','DTSTART:20260702T120000Z','DTEND:20260702T123000Z','RRULE:FREQ=DAILY;COUNT=3',
    'EXDATE:20260703T120000Z','END:VEVENT','END:VCALENDAR'].join('\r\n');
  await archivo(mobile,ampliado);
  await expect(mobile.getByRole('button',{name:'Confirmar importación ICS'})).toBeDisabled();
  await mobile.getByText('Opciones de importación',{exact:true}).click();
  await mobile.getByLabel(/Bloquear días completos/).check();
  await mobile.getByLabel('Series desde').fill('2026-07-02');
  await mobile.getByLabel(/Series hasta/).fill('2026-07-04');
  await expect(mobile.getByText(/3 para agregar · 0 omitidos/)).toBeVisible();
  await expect(mobile.getByText(/2 en ventana, 0 fuera y 1 EXDATE/)).toBeVisible();
  await click(mobile,'Confirmar importación ICS');
  await expect(mobile.getByText('Compromisos agregados: 3')).toBeVisible();
  await archivo(mobile,ampliado);await expect(mobile.getByText(/Ya existe/)).toHaveCount(3);
  assert.deepEqual((await vista(desktop)).tasks,antes);
  const ambiguo=ejemplo.replaceAll('America/Argentina/Buenos_Aires','America/New_York')
    .replace('20260701T230000','20261101T013000').replace('20260701T233000','20261101T023000');
  assert.equal(planICS(ambiguo,[],'UTC').nuevos.length,0);
  console.log('PASS vista previa/cancelación, Buenos Aires y UTC, lectura entre perfiles, ocupación, conflicto, descarga y reimportación, identidad y hora ambigua');
}
