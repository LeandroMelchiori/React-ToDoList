import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {start} from './server.mjs';
import {ownerFor} from './identity.mjs';

if(process.env.NODE_ENV!=='development') throw Error('Solo desarrollo local explícito');
const allowed={issuer:'fixture.local',subject:'persona-1'};
const other={issuer:'fixture.local',subject:'persona-2'};
const sessions=new Map();
const verifySession=async req=>sessions.get(req.headers.cookie?.match(/(?:^|; )fixture=([a-f0-9]+)(?:;|$)/)?.[1]);
const origin='http://127.0.0.1:4190';
const check=process.argv.includes('--check');
const calendarOptions=check ? {clock:()=>new Date('2026-07-02T01:35:00Z'),timeZone:'America/Argentina/Buenos_Aires'} : undefined;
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
  if(!check) {
    console.log('Dos ventanas de la misma identidad ficticia. Ctrl+C para terminar.');
    await new Promise(resolve=>process.once('SIGINT',resolve));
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
