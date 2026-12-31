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
  await dialog.getByText('Subtareas',{exact:true}).click();
  await dialog.getByRole('button',{name:'Agregar subtarea'}).press('Enter');
  const stepName=dialog.getByLabel('Nombre de subtarea');
  for(const empty of ['', '   ']) {
    await stepName.fill(empty);
    await dialog.getByText('Subtareas',{exact:true}).click();
    await dialog.getByRole('button',{name:'Guardar',exact:true}).click();
    await expect(stepName).toBeVisible();
    await expect(stepName).toBeFocused();
    assert.equal((await read()).text,'Muestra');
  }
  await dialog.getByLabel('Nombre de subtarea').fill('Practicar ejemplo');
  await dialog.getByRole('checkbox',{name:'Realizada'}).check();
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
  const stepId=task.subtasks[0].id;
  assert.equal(task.subtasks[0].completed,true);
  const editSteps=async page=>{
    await page.getByRole('button',{name:'Editar Muestra revisada'}).click();
    const detail=page.locator('#editar-tarea');
    await detail.getByText('Subtareas',{exact:true}).click();
    return detail;
  };
  const second=await editSteps(desktop);
  await expect(second.getByLabel('Nombre de subtarea')).toHaveValue('Practicar ejemplo');
  await second.getByLabel('Nombre de subtarea').fill('Practicar de nuevo');
  await second.getByRole('checkbox',{name:'Realizada'}).uncheck();
  await second.getByRole('button',{name:'Guardar'}).click();
  await expect(second).toBeHidden();
  task=await read();
  assert.deepEqual(task.subtasks,[{id:stepId,text:'Practicar de nuevo',completed:false}]);
  assert.deepEqual(task.timeBlocks,before.timeBlocks);
  await mobile.reload();
  await editSteps(mobile);
  await dialog.getByRole('button',{name:'Eliminar subtarea'}).click();
  await dialog.getByRole('button',{name:'Cancelar'}).click();
  assert.equal((await read()).subtasks.length,1);
  await editSteps(mobile);
  await dialog.getByRole('button',{name:'Eliminar subtarea'}).click();
  await dialog.getByRole('button',{name:'Guardar'}).click();
  await expect(dialog).toBeHidden();
  task=await read();
  assert.deepEqual(task.subtasks,[]);
  assert.equal(task.completed,false);
  assert.equal(task.dueDate,'2026-07-08');
  assert.deepEqual(task.timeBlocks,before.timeBlocks);
  await mobile.getByRole('link',{name:'Hoy',exact:true}).click();
  await mobile.locator('#cal-ics > summary').click();
  await mobile.getByText('Opciones de importación',{exact:true}).click();
  await mobile.getByLabel(/Bloquear días completos/).check();
  await mobile.locator('#cal-ics input[type=file]').setInputFiles({
    name:'muestra.ics',mimeType:'text/calendar',buffer:Buffer.from([
      'BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:prueba-agenda','SUMMARY:Clase ficticia',
      'DTSTART:20260702T010000Z','DTEND:20260702T013000Z','END:VEVENT','BEGIN:VEVENT','UID:noche','SUMMARY:Noche ficticia','DTSTART:20260702T023000Z','DTEND:20260702T031500Z','END:VEVENT','BEGIN:VEVENT','UID:dia','SUMMARY:Cierre ficticio','DTSTART;VALUE=DATE:20260702','DTEND;VALUE=DATE:20260703','END:VEVENT','END:VCALENDAR',''
    ].join('\r\n'))});
  await mobile.getByRole('button',{name:'Confirmar importación ICS'}).click();
  for(const page of [mobile,desktop]) {
    await page.getByRole('link',{name:'Agenda',exact:true}).click();
    const agenda=page.locator('#agenda');
    await expect(agenda.getByRole('combobox',{name:'Vista',exact:true})).toHaveValue(page===mobile?'day':'week');
    await expect(agenda.getByText('Compromiso · 22:00–22:30 · Clase ficticia')).toBeVisible();
    await expect(agenda.getByText(/Reserva .*Muestra revisada/)).toBeVisible();
    await agenda.getByRole('combobox',{name:'Vista',exact:true}).selectOption('day');
    await expect(agenda.getByText('Compromiso · 23:30–24:00 · Noche ficticia')).toHaveCount(1);
    await agenda.getByRole('button',{name:'Siguiente'}).press('Enter');
    await expect(agenda.getByText('Compromiso · 00:00–00:15 · Noche ficticia')).toHaveCount(1);
    await expect(agenda.getByText('Compromiso · Día completo · Cierre ficticio')).toHaveCount(1);
    await agenda.getByRole('button',{name:'Siguiente'}).click();
    await expect(agenda.getByText(/Cierre ficticio/)).toHaveCount(0);
    await agenda.getByRole('button',{name:'Anterior'}).click();
    await agenda.getByRole('button',{name:'Volver a hoy'}).click();
    await expect(agenda.getByLabel('Fecha de consulta')).toHaveValue('2026-07-01');
    await agenda.getByLabel('Fecha de consulta').fill('2026-07-08');
    await agenda.getByRole('combobox',{name:'Mostrar',exact:true}).selectOption('Vencimiento');
    await expect(agenda.getByText('Vencimiento · Muestra revisada')).toBeVisible();
    await expect(agenda.getByText(/Reserva ·/)).toHaveCount(0);
    await page.getByRole('link',{name:'Tareas',exact:true}).click();
  }
  await mobile.setViewportSize({width:320,height:812});
  for(const id of ['Agenda','Tareas']) {
    await mobile.getByRole('link',{name:id,exact:true}).click();
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await mobile.getByLabel('Buscar tarea').fill('revisada');
  await mobile.getByText('Filtros de tareas',{exact:true}).click();
  const filtros=mobile.locator('#tareas');
  await filtros.getByRole('combobox',{name:'Prioridad de la tarea'}).selectOption('low');
  await expect(mobile.locator('#lista-tareas')).toContainText('Sin tareas');
  await filtros.getByRole('combobox',{name:'Prioridad de la tarea'}).selectOption('high');
  await filtros.getByRole('combobox',{name:'Vencimiento de la tarea'}).selectOption('none');
  await expect(mobile.locator('#lista-tareas')).toContainText('Sin tareas');
  await filtros.getByRole('combobox',{name:'Vencimiento de la tarea'}).selectOption('');
  await filtros.getByRole('combobox',{name:'Estado de la tarea'}).selectOption('done');
  await expect(mobile.locator('#lista-tareas')).toContainText('Sin tareas');
  await filtros.getByRole('combobox',{name:'Estado de la tarea'}).selectOption('');
  console.log('PASS agenda día/semana, fecha local, compromiso ICS, reserva y vencimiento');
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
