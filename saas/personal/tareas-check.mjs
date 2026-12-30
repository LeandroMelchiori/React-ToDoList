import assert from 'node:assert/strict';
import {expect} from '@playwright/test';

export async function checkTasks({mobile,desktop,other,origin}) {
  await mobile.locator('#create').click();
  await mobile.getByLabel('Nombre').fill('Muestra');
  await mobile.locator('#submit').click();
  await mobile.getByRole('button',{name:'Encontrar tiempo'}).click();
  await mobile.getByLabel('Disponible desde').fill('22:45');
  await mobile.getByLabel('Disponible hasta').fill('23:45');
  await mobile.getByText('Buscar huecos').click();
  await mobile.getByText('Confirmar reserva').click();
  const read=async()=>(await (await desktop.request.get(origin+'/api/read')).json()).tasks[0];
  const before=await read();
  assert.equal(before.timeBlocks.length,1);
  for(const page of [mobile,desktop]) {
    await page.getByRole('link',{name:'Tareas',exact:true}).click();
    await page.getByRole('button',{name:'Editar Muestra'}).click();
  }
  const dialog=mobile.locator('#editar-tarea');
  await dialog.getByLabel('Título').fill('Muestra revisada');
  await dialog.getByLabel('Vencimiento').fill('2026-07-08');
  await dialog.getByLabel('Prioridad').selectOption('high');
  await dialog.getByRole('button',{name:'Guardar'}).press('Enter');
  await expect(dialog).toBeHidden();
  await desktop.locator('#editar-tarea').getByRole('button',{name:'Guardar'}).click();
  await expect(desktop.locator('#editar-tarea [role=status]')).toContainText('otra sesión');
  await desktop.locator('#editar-tarea').getByText('Cancelar').click();
  let task=await read();
  assert.equal(task.text,'Muestra revisada');
  assert.equal(task.dueDate,'2026-07-08');
  assert.equal(task.priority,'high');
  assert.equal(task.completed,false);
  const post=(p,data)=>p.request.post(origin+'/api/editTask',{headers:{Origin:origin},data});
  const changes={text:'Inválida',dueDate:'2026-02-30',priority:'high',state:'pending'};
  assert.equal((await post(desktop,[task.id,task.revision,changes])).status(),400);
  assert.equal((await post(other,[task.id,task.revision,changes])).status(),403);
  let writes=0;
  mobile.on('request',r=>{if(r.url()===origin+'/api/editTask') writes++;});
  await mobile.context().setOffline(true);
  await expect(mobile.locator('#lista-tareas')).toContainText('Sin conexión');
  await mobile.context().setOffline(false);
  await expect(mobile.getByRole('button',{name:'Editar Muestra revisada'})).toBeVisible();
  assert.equal(writes,0);
  for(const state of ['done','pending','archived']) {
    await mobile.getByRole('button',{name:'Editar Muestra revisada'}).click();
    await dialog.getByLabel('Estado').selectOption(state);
    if(state==='archived') await expect(dialog.getByRole('status')).toContainText('liberarán');
    await dialog.getByRole('button',{name:'Guardar',exact:true}).click();
    await expect(dialog).toBeHidden();
    task=await read();
    assert.equal(task.completed,state==='done');
    assert.equal(Boolean(task.archivedAt),state==='archived');
    assert.deepEqual(task.timeBlocks,state==='archived'?[]:before.timeBlocks);
  }
  const exported=await desktop.request.post(origin+'/api/exportICS',{headers:{Origin:origin},data:[]});
  assert.equal(exported.status(),200);
  assert.doesNotMatch((await exported.json()).contenido,/Muestra revisada/);
}
