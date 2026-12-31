import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {start} from './server.mjs';
import {ownerFor} from './identity.mjs';

if(process.env.NODE_ENV!=='development') throw Error('Solo desarrollo local explícito');
const allowed={issuer:'fixture.local',subject:process.argv.some(arg=>arg.startsWith('--check')) ? randomBytes(12).toString('hex') : 'persona-1'};
const other={issuer:'fixture.local',subject:'persona-2'};
const sessions=new Map();
const verifySession=async req=>sessions.get(req.headers.cookie?.match(/(?:^|; )fixture=([a-f0-9]+)(?:;|$)/)?.[1]);
const origin='http://127.0.0.1:4190';
const waitingCheck=process.argv.includes('--check-wait');
const weekCheck=process.argv.includes('--check-week');
const conflictCheck=process.argv.includes('--check-conflict');
const retryCheck=process.argv.includes('--check-create-retry');
const icsCheck=process.argv.includes('--check-ics');
const recoveryCheck=process.argv.includes('--check-recovery');
const tasksCheck=process.argv.includes('--check-tasks');
const goalsCheck=process.argv.includes('--check-goals');
const check=goalsCheck || tasksCheck || icsCheck || recoveryCheck || retryCheck || conflictCheck || weekCheck || waitingCheck || process.argv.includes('--check');
let instant='2026-07-02T01:35:00Z';
const calendarOptions=check ? {clock:()=>new Date(instant),timeZone:'America/Argentina/Buenos_Aires'} : undefined;
let stop=await start({verifySession,allowed,calendarOptions});
let browser;
try {
  browser=await chromium.launch({headless:check,executablePath:process.env.CHROMIUM||undefined});
  async function open(identity,viewport) {
    const context=await browser.newContext({viewport});
    if(identity) {
      const token=randomBytes(32).toString('hex');
      sessions.set(token,identity);
      await context.addCookies([{name:'fixture',value:token,url:origin,httpOnly:true,sameSite:'Strict'}]);
    }
    const page=await context.newPage();
    await page.goto(origin);
    return page;
  }
  const mobile=await open(allowed,{width:390,height:844});
  const desktop=await open(allowed,{width:1280,height:800});
  if(check) for(const page of [mobile,desktop]) {
    await expect(page.locator('#connection')).toHaveText('En línea');
    await expect(page.locator('#tasks li')).toHaveCount(0);
  }
  if(!check) {
    console.log('Dos ventanas de la misma identidad ficticia. Ctrl+C para terminar.');
    await new Promise(resolve=>process.once('SIGINT',resolve));
  } else if(goalsCheck) {
    const {checkGoals}=await import('./objetivos-check.mjs');
    await checkGoals({mobile,desktop,other:await open(other,{width:390,height:844}),origin,restart:async()=>{
      await stop(); stop=await start({verifySession,allowed,calendarOptions});
    }});
  } else if(tasksCheck) {
    const {checkTasks}=await import('./tareas-check.mjs');
    await checkTasks({mobile,desktop,other:await open(other,{width:390,height:844}),origin});
    await stop(); stop=await start({verifySession,allowed,calendarOptions});
    await desktop.reload();
    await desktop.getByLabel('Mostrar archivadas').check();
    await expect(desktop.locator('#lista-tareas')).toContainText('Archivada');
    console.log('PASS tareas, edición concurrente, reserva, autorización, estados y reinicio');
  } else if(icsCheck) {
    const {comprobarICS}=await import('./ics-check.mjs');
    await comprobarICS({mobile,desktop,denegado:await open(other,{width:390,height:844}),origin});
    await stop();stop=undefined;
    stop=await start({verifySession,allowed,calendarOptions});
    const persistida=await (await desktop.request.get(origin+'/api/read')).json();
    assert.equal(persistida.events.length,4);assert.equal(persistida.tasks[0].timeBlocks.length,1);
    console.log('PASS compromiso y reserva persisten tras reinicio');
  } else if(recoveryCheck) {
    for(const committed of [true,false]) {
      const title='Curso ficticio '+committed;
      const requests=[];
      const track=req=>{if(req.url()===origin+'/api/create') requests.push(req.postDataJSON());};
      mobile.on('request',track);
      await mobile.route('**/api/create',async route=>{
        if(committed) assert.equal((await route.fetch()).status(),200);
        await route.abort('connectionreset');
      },{times:1});
      await mobile.locator('#create').click();
      await mobile.getByLabel('Nombre').fill(title);
      await mobile.locator('#submit').click();
      await expect(mobile.getByRole('alert')).toBeVisible();
      if(committed) await mobile.reload(); else await mobile.locator('#cancel').click();
      const recover=mobile.getByRole('button',{name:'Consultar creación pendiente'});
      await expect(recover).toBeVisible();
      const markers=await mobile.evaluate(()=>Object.entries(sessionStorage));
      assert.equal(markers.length,1);
      assert.equal(markers[0][1],requests[0][1]);
      await stop(); stop=await start({verifySession,allowed,calendarOptions});
      await recover.focus(); await recover.press('Enter');
      if(!committed) {
        await expect(mobile.getByLabel('Nombre')).toHaveValue('');
        await mobile.getByLabel('Nombre').fill(title);
        await mobile.locator('#submit').press('Enter');
        assert.equal(requests[1][1],requests[0][1]);
      }
      await expect(recover).toBeHidden();
      await expect(desktop.locator('#tasks li').filter({hasText:title})).toHaveCount(1);
      assert.equal(requests.length,committed?1:2);
      mobile.off('request',track);
    }
    const tabPromise=mobile.context().waitForEvent('page');
    let entered,release;
    const received=new Promise(resolve=>{entered=resolve;});
    const resume=new Promise(resolve=>{release=resolve;});
    await mobile.route('**/api/create',async route=>{
      entered(route.request().postDataJSON());
      await resume;
      const response=await route.fetch();
      await route.fulfill({response});
    },{times:1});
    await mobile.locator('#create').click();
    await mobile.getByLabel('Nombre').fill('Intento compartido');
    await mobile.locator('#submit').click();
    const data=await received;
    await mobile.evaluate(()=>window.open('/','_blank'));
    const twin=await tabPromise;
    await twin.getByRole('button',{name:'Consultar creación pendiente'}).click();
    await twin.getByLabel('Nombre').fill(data[0]);
    await twin.locator('#submit').click();
    await expect(twin.locator('dialog[open]')).toHaveCount(0);
    release();
    await expect(mobile.locator('dialog[open]')).toHaveCount(0);
    await expect(desktop.locator('#tasks li').filter({hasText:data[0]})).toHaveCount(1);
    const call=(p,method,payload)=>p.request.post(origin+'/api/'+method,{headers:{Origin:origin},data:payload});
    assert.equal((await call(mobile,'create',[data[0]])).status(),400);
    assert.equal((await call(mobile,'create',['Distinto',data[1]])).status(),409);
    const outsider=await open(other,{width:390,height:844});
    assert.equal((await call(outsider,'receipt',[data[1]])).status(),403);
    await mobile.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('bloqueado');};});
    await mobile.locator('#create').click();
    await mobile.getByLabel('Nombre').fill('No enviada');
    await mobile.locator('#submit').click();
    await expect(mobile.getByRole('alert')).toContainText('La creación no se envió');
    assert.equal((await (await desktop.request.get(origin+'/api/read')).json()).tasks.length,3);
    console.log('PASS pestaña copiada, solicitud tardía, recibo privado, payload distinto, almacenamiento bloqueado');
    console.log('PASS consulta explícita tras recarga/cierre y reinicio, ambos cortes, almacenamiento mínimo');
  } else if(retryCheck) {
    const nombre='Mismo título ficticio';
    const tareas=p=>p.locator('#tasks li').filter({hasText:nombre});
    const envios=[];
    mobile.on('request',req=>{
      if(req.url()===origin+'/api/create') envios.push(req.postDataJSON());
    });
    let recibo;
    await mobile.route('**/api/create',async ruta=>{
      const guardada=await ruta.fetch();
      assert.equal(guardada.status(),200);
      recibo=await guardada.json();
      await ruta.abort('connectionreset');
    },{times:1});
    await mobile.locator('#create').click();
    await mobile.getByLabel('Nombre').fill(nombre);
    await mobile.locator('#submit').click();
    await expect(mobile.getByRole('alert')).toBeVisible();
    await expect(tareas(desktop)).toHaveCount(1);
    await mobile.context().setOffline(true);
    await expect(mobile.locator('#connection')).toContainText('Sin conexión');
    await expect(mobile.locator('#submit')).toBeDisabled();
    await stop(); stop=undefined;
    stop=await start({verifySession,allowed,calendarOptions});
    await mobile.context().setOffline(false);
    await expect(mobile.locator('#connection')).toHaveText('En línea');
    assert.equal(envios.length,1);
    const confirmacion=mobile.waitForResponse(r=>r.url()===origin+'/api/create');
    await mobile.locator('#submit').click();
    assert.equal(await (await confirmacion).json(),recibo);
    assert.deepEqual(envios[0],envios[1]);
    await expect(mobile.locator('dialog[aria-labelledby="title"]')).not.toBeVisible();
    assert.equal((await (await desktop.request.get(origin+'/api/read')).json()).tasks.length,1);
    const otro=await open(other,{width:390,height:844});
    const enviar=(p,data)=>p.request.post(origin+'/api/create',{headers:{Origin:origin},data});
    assert.equal((await enviar(otro,envios[0])).status(),403);
    assert.equal((await enviar(mobile,['Otro título',envios[0][1]])).status(),409);
    await mobile.locator('#create').click();
    await mobile.getByLabel('Nombre').fill(nombre);
    await mobile.locator('#submit').click();
    await expect(tareas(desktop)).toHaveCount(2);
    assert.notEqual(envios[2][1],envios[0][1]);
    console.log('PASS respuesta perdida, reconexión sin envío automático, recibo tras reinicio, homónimos y denegación a otra identidad');
  } else if(conflictCheck) {
    const nombre='Revisar muestra';
    const fila=p=>p.locator('#tasks li').filter({hasText:nombre});
    await mobile.locator('#create').click();
    await mobile.getByLabel('Nombre').fill(nombre);
    await mobile.getByLabel('Nombre').press('Enter');
    for(const p of [mobile,desktop]) {
      await fila(p).getByRole('button',{name:'Encontrar tiempo'}).click();
      await p.getByLabel('Disponible desde').fill('22:45');
      await p.getByLabel('Disponible hasta').fill('23:45');
      await p.getByText('Buscar huecos').click();
    }
    await desktop.getByRole('radio').last().check();
    await mobile.getByText('Confirmar reserva').click();
    await expect(fila(mobile)).toContainText('22:45–23:15');
    await desktop.getByText('Confirmar reserva').click();
    await expect(desktop.getByRole('alert')).toContainText('La reserva de esta tarea cambió');
    await desktop.getByText('Cancelar',{exact:true}).first().click();
    await expect(fila(desktop)).toContainText('22:45–23:15');
    await stop(); stop=undefined;
    stop=await start({verifySession,allowed,calendarOptions});
    await desktop.reload();
    await expect(fila(desktop)).toContainText('22:45–23:15');
    await expect(fila(desktop)).toContainText('Pendiente');
    console.log('PASS oferta obsoleta rechazada; reserva original pendiente y durable en dos perfiles');
  } else if(weekCheck) {
    const name='Preparar muestra';
    async function create(title) {
      await mobile.locator('#create').click();
      await mobile.getByLabel('Nombre').fill(title);
      await mobile.getByLabel('Nombre').press('Enter');
    }
    function row(page,group,title=name) {
      return page.locator('[data-group="'+group+'"] details').filter({has:page.getByText(title,{exact:true})});
    }
    async function action(page,group,label,title=name) {
      const target=row(page,group,title);
      if(await target.getAttribute('open')===null) await target.locator('summary').click();
      await target.getByRole('button',{name:label,exact:true}).click();
    }
    async function reserve(group,label,time) {
      await action(mobile,group,label);
      await mobile.getByLabel('Fecha límite').fill('2026-07-02');
      await mobile.getByLabel('Disponible desde').fill(time);
      await mobile.getByText('Buscar huecos').click();
      await mobile.getByRole('radio').first().check();
      await mobile.getByText('Confirmar reserva').click();
    }
    await create(name);
    await create('Archivar muestra');
    for(const page of [mobile,desktop]) await page.locator('#weekly > summary').click();
    await expect(row(desktop,'unplaced')).toHaveCount(1);
    await reserve('unplaced','Encontrar tiempo','09:00');
    await expect(row(desktop,'planned')).toContainText('09:00');
    await expect(row(desktop,'done')).toHaveCount(0);
    await reserve('planned','Reprogramar','15:00');
    await expect(row(desktop,'planned')).toContainText('15:00');
    await action(desktop,'planned','Dejar sin fecha');
    await expect(row(mobile,'unplaced')).toHaveCount(1);
    await expect(row(mobile,'planned')).toHaveCount(0);
    await action(mobile,'unplaced','Marcar realizada');
    await expect(row(desktop,'done')).toHaveCount(1);
    await action(desktop,'unplaced','Archivar','Archivar muestra');
    await expect(mobile.locator('#tasks')).not.toContainText('Archivar muestra');
    await stop(); stop=undefined;
    stop=await start({verifySession,allowed,calendarOptions});
    await desktop.reload();
    await desktop.locator('#weekly > summary').click();
    await expect(row(desktop,'done')).toBeVisible();
    await expect(desktop.locator('#tasks')).not.toContainText('Archivar muestra');
    console.log('PASS revisión semanal móvil/escritorio, reserva, reprogramación, sin fecha, realización, archivo y reinicio.');
  } else if(waitingCheck) {
    const name='Esperar muestra '+randomBytes(4).toString('hex');
    await mobile.locator('#create').click();
    await mobile.getByLabel('Nombre').fill(name);
    await mobile.getByLabel('Nombre').press('Enter');
    const today=p=>p.locator('#tasks li').filter({hasText:name});
    const waiting=p=>p.locator('#waiting li').filter({hasText:name});
    await today(mobile).getByText('Opciones').click();
    await today(mobile).getByRole('button',{name:'En espera'}).click();
    await mobile.getByLabel('Fecha de seguimiento').fill('2026-07-03');
    await mobile.getByRole('button',{name:'Guardar seguimiento'}).click();
    await expect(today(mobile)).toHaveCount(0);
    await desktop.locator('#waiting-count').click();
    await expect(waiting(desktop)).toContainText('Seguimiento · 2026-07-03');
    await stop(); stop=undefined;
    stop=await start({verifySession,allowed,calendarOptions});
    instant='2026-07-03T02:59:59Z';
    await mobile.reload();
    await expect(mobile.locator('#date')).toContainText('2026-07-02');
    await expect(today(mobile)).toHaveCount(0);
    instant='2026-07-03T03:00:00Z';
    await expect(today(mobile)).toContainText('Pendiente');
    await expect(today(desktop)).toContainText('Pendiente');
    await expect(waiting(desktop)).toHaveCount(0);
    console.log('PASS seguimiento, fecha elegida, persistencia, medianoche de Buenos Aires y dos perfiles.');
  } else {
    const name='Muestra '+randomBytes(4).toString('hex');
    const task=page=>page.getByRole('listitem').filter({has:page.getByText(name,{exact:true})});
    await mobile.getByRole('button',{name:/Crear/}).click();
    await mobile.getByLabel('Nombre').fill(name);
    await mobile.getByLabel('Nombre').press('Enter');
    await expect(task(desktop)).toContainText('Pendiente');
    await expect(mobile.locator('#date')).toContainText('2026-07-01 · America/Argentina/Buenos_Aires');
    async function search(page,row) {
      await row.getByRole('button').click();
      await page.getByLabel('Disponible desde').fill('22:45');
      await page.getByLabel('Disponible hasta').fill('23:45');
      await page.getByText('Buscar huecos').click();
    }
    await search(mobile,task(mobile));
    await mobile.getByRole('radio').last().check();
    await expect(task(desktop)).not.toContainText('Reservado');
    const competing=name+' alternativa';
    await desktop.getByRole('button',{name:/Crear/}).click();
    await desktop.getByLabel('Nombre').fill(competing);
    await desktop.getByLabel('Nombre').press('Enter');
    const rival=desktop.getByRole('listitem').filter({hasText:competing});
    await search(desktop,rival);
    await desktop.getByRole('radio').last().check();
    await desktop.getByText('Confirmar reserva').click();
    await expect(rival).toContainText('23:15–23:45');
    await mobile.getByText('Confirmar reserva').click();
    await expect(mobile.getByRole('alert')).toContainText('ya no está disponible');
    await mobile.getByText('Buscar huecos').click();
    await expect(mobile.getByRole('radio')).toHaveCount(1);
    await mobile.getByText('Confirmar reserva').click();
    await expect(task(desktop)).toContainText('22:45–23:15');
    await expect(task(desktop)).toContainText('Pendiente');
    const before=await task(desktop).innerText();
    await stop(); stop=undefined;
    stop=await start({verifySession,allowed,calendarOptions});
    await desktop.reload();
    await expect(task(desktop)).toHaveText(before.replaceAll('\n',' '),{useInnerText:true});
    for(const identity of [other,null]) {
      const denied=await open(identity,{width:390,height:844});
      await expect(denied.getByText('Acceso restringido')).toBeVisible();
      await expect(denied.getByRole('listitem')).toHaveCount(0);
      assert.equal((await denied.request.get(origin+'/api/read')).status(),403);
      assert.equal((await denied.request.post(origin+'/api/create',{data:['Excluida']})).status(),403);
    }
    assert.equal(await ownerFor({},undefined,allowed),null);
    assert.equal(await ownerFor({},async()=>allowed,undefined),null);
    console.log('PASS móvil → escritorio, reserva pendiente, reinicio, segunda identidad y anónimo excluidos');
  }
} finally {await browser?.close(); await stop?.();}
