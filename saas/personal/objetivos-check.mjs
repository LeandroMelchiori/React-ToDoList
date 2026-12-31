import assert from 'node:assert/strict';
import {expect} from '@playwright/test';

export async function checkGoals({mobile,desktop,other,origin,restart}) {
  async function open(page) {
    await page.locator('#weekly > summary').click();
    await page.locator('#weekly-goals > summary').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#goal-add')).toBeEnabled();
  }
  await mobile.locator('#create').click();
  await mobile.getByLabel('Nombre').fill('Bloque ficticio');
  await mobile.locator('#submit').click();
  await mobile.getByRole('button',{name:'Encontrar tiempo'}).click();
  await mobile.getByLabel('Disponible desde').fill('22:45');
  await mobile.getByLabel('Disponible hasta').fill('23:45');
  await mobile.getByText('Buscar huecos').click();
  await mobile.getByText('Confirmar reserva').click();
  await open(mobile); await open(desktop);
  await mobile.locator('#goal-add').click();
  await mobile.getByLabel('Categoría',{exact:true}).fill('Práctica ficticia');
  await mobile.getByLabel('Unidad',{exact:true}).selectOption('sesiones');
  await mobile.getByLabel('Meta semanal').fill('2');
  await mobile.getByRole('checkbox',{name:/Bloque ficticio/}).check();
  await mobile.getByRole('button',{name:'Guardar objetivo'}).click();
  await expect(desktop.locator('#goal-list')).toContainText('Meta 2 · Planificado 1 · Realizado 0');
  await desktop.getByRole('button',{name:'Editar Práctica ficticia'}).click();
  await mobile.getByRole('button',{name:'Registrar realizado para Práctica ficticia'}).click();
  await mobile.getByLabel('Día de práctica').fill('2026-07-01');
  const capture=mobile.waitForRequest(r=>r.url().endsWith('/api/goals') && r.postDataJSON()?.[0]==='record');
  await mobile.getByRole('button',{name:'Confirmar registro'}).click();
  const req=await capture;
  await expect(mobile.locator('#goal-list')).toContainText('Realizado 1');
  const send=(page,args)=>page.request.post(origin+'/api/goals',{headers:{Origin:origin,'X-Recovery-Scope':req.headers()['x-recovery-scope']},data:args});
  assert.equal((await send(mobile,req.postDataJSON())).status(),200);
  assert.equal((await send(other,req.postDataJSON())).status(),403);
  await desktop.getByLabel('Meta semanal').fill('5');
  await desktop.getByRole('button',{name:'Guardar objetivo'}).click();
  await expect(desktop.locator('#goal-status')).toContainText('cambió');
  await desktop.getByRole('button',{name:'Cancelar',exact:true}).click();
  await mobile.getByRole('button',{name:'Semana siguiente'}).click();
  await expect(mobile.locator('#goal-list')).toContainText('Sin objetivos');
  await restart(); await desktop.reload(); await open(desktop);
  await expect(desktop.locator('#goal-list')).toContainText('Meta 2 · Planificado 1 · Realizado 1');
  const state=await (await desktop.request.get(origin+'/api/read')).json();
  assert.equal(state.tasks[0].completed,false);
  const archive=await desktop.request.post(origin+'/api/review',{headers:{Origin:origin},data:[state.tasks[0].id,'archive']});
  assert.equal(archive.status(),200);
  await expect(desktop.locator('#goal-list')).toContainText('Meta 2 · Planificado 0 · Realizado 1');
  console.log('PASS hábito semanal, registro explícito, recibo, conflicto, titular, semana, teclado y reinicio');
}
