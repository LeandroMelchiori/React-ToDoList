import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {start} from './server.mjs';
import {previewLite} from './store.mjs';

if(process.env.NODE_ENV!=='development') throw Error('Usar solo una base local de prueba.');
const origin='http://127.0.0.1:4190';
const owner={issuer:'fixture.local',subject:randomUUID()};
const key=randomUUID();
const boot=()=>start({allowed:owner,verifySession:r=>r.headers.cookie==='fixture='+key ? owner : null});
let stop=await boot(), browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  async function page(viewport) {
    const context=await browser.newContext({viewport});
    await context.addCookies([{name:'fixture',value:key,url:origin,httpOnly:true,sameSite:'Strict'}]);
    const p=await context.newPage();
    await p.goto(origin);
    return p;
  }
  const mobile=await page({width:390,height:844}), desktop=await page({width:1280,height:800});
  const a={id:'same',text:'Preparar muestra',completed:false};
  const b={id:'same',text:'Enviar muestra',completed:true};
  const excluded={id:'adj',text:'Fotos',attachments:[{name:'ficticio.txt'}]};
  const lite={version:2,kind:'taskflow-workspace',activeBoardId:'personal',todos:[a,excluded],
    boards:[{id:'personal',name:'Personal',todos:[a,excluded]},{id:'extra',name:'Taller',todos:[b]}],savedViews:[],orders:[]};
  const original=JSON.stringify(lite);
  const file=data=>({name:'respaldo.json',mimeType:'application/json',buffer:Buffer.from(data)});
  const dialog=p=>p.locator('#import-dialog');
  const tasks=p=>p.locator('#tasks > li');
  async function select(p,data) {
    if(!await dialog(p).isVisible()) await p.getByRole('button',{name:'Importar desde Lite',exact:true}).click();
    await p.getByLabel('Respaldo JSON de Lite').setInputFiles(file(data));
  }
  const confirm=p=>p.getByText('Confirmar importación',{exact:true}).click();
  await select(mobile,'{');
  await expect(dialog(mobile)).toContainText('JSON inválido');
  await select(mobile,JSON.stringify({version:99,todos:[]}));
  await expect(dialog(mobile)).toContainText('no es un respaldo Lite compatible');
  await select(mobile,original);
  await expect(dialog(mobile)).toContainText('Para agregar: 2 · Omitidas: 1');
  await expect(dialog(mobile)).toContainText('attachments');
  await mobile.locator('#import-dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(tasks(desktop)).toHaveCount(0);
  await select(mobile,original);
  await expect(dialog(mobile)).toContainText('Para agregar: 2');
  await select(desktop,JSON.stringify({version:1,todos:[a]}));
  await confirm(desktop);
  await confirm(mobile);
  await expect(dialog(mobile)).toContainText('Conflicto');
  await expect(tasks(desktop)).toHaveCount(1);
  await mobile.getByText('Actualizar vista previa').click();
  await expect(dialog(mobile)).toContainText('Para agregar: 1');
  await select(desktop,original);
  await expect(dialog(desktop)).toContainText('Para agregar: 1');
  await Promise.all([confirm(mobile),confirm(desktop)]);
  await expect(tasks(desktop)).toHaveCount(2);
  await expect(tasks(mobile)).toHaveCount(2);
  const task=desktop.getByRole('listitem').filter({hasText:'Preparar muestra'});
  await task.getByRole('button').click();
  const limit=desktop.getByLabel('Fecha límite');
  await limit.fill(await limit.getAttribute('max'));
  await desktop.getByText('Buscar huecos').click();
  await desktop.getByText('Confirmar reserva').click();
  await expect(task).toContainText('Reservado');
  // Retry after an acknowledgement was lost, using the original preview.
  const {summary}=previewLite(lite,[],JSON.stringify([owner.issuer,owner.subject]));
  const response=await desktop.request.post(origin+'/api/confirmLite',{headers:{Origin:origin},data:[lite,summary.token]});
  assert.equal(response.status(),200);
  assert.equal((await response.json()).added,0);
  await select(mobile,original);
  await expect(dialog(mobile)).toContainText('Para agregar: 0');
  await mobile.locator('#import-dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
  await mobile.context().setOffline(true);
  await expect(mobile.locator('#connection')).toContainText('Sin conexión');
  await expect(mobile.locator('#import-open')).toBeDisabled();
  await mobile.context().setOffline(false);
  await expect(tasks(mobile)).toHaveCount(2);
  await stop(); stop=undefined;
  stop=await boot();
  await desktop.reload();
  await expect(task).toContainText('Reservado');
  await expect(task).toContainText('Pendiente');
  await expect(tasks(desktop)).toHaveCount(2);
  assert.equal(JSON.stringify(lite),original);
  console.log('PASS inválido, cancelar, v1/v2, exclusión, conflicto, concurrencia, reintento, offline, reserva preservada y reinicio.');
} finally {await browser?.close();await stop?.();}
