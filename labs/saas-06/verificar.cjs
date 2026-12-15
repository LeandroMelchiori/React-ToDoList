const {chromium, expect} = require('@playwright/test');
const {readFileSync} = require('node:fs');
const {url,tokens} = JSON.parse(readFileSync(0,'utf8'));

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    async function profile(sessions, width) {
      const context = await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
      await context.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.exposeBinding('takeLabSession', ({frame}) => frame.url() === url+'/' ? sessions.shift() : null);
      await page.goto(url);
      await expect(page.getByRole('status')).toHaveText('Agenda actualizada.');
      return page;
    }
    async function create(page,title) {
      await page.getByRole('button',{name:'＋ Crear'}).click();
      await page.getByLabel('Nombre').fill(title);
      await page.getByRole('button',{name:'Crear tarea',exact:true}).click();
      await expect(page.getByRole('listitem').filter({hasText:title})).toBeVisible();
    }
    const phone = await profile([tokens[0]],390);
    const desk = await profile([tokens[1],tokens[3]],1280);
    const bruno = await profile([tokens[2]],390);
    await create(bruno,'Pedido de Bruno');
    await create(phone,'Muestra de Ana');
    const row = desk.getByRole('listitem').filter({hasText:'Muestra de Ana'});
    await expect(row).toContainText('Pendiente');
    await desk.context().setOffline(true);
    await expect(desk.getByRole('status')).toContainText('Sin conexión');
    await expect(desk.getByRole('button',{name:'＋ Crear'})).toBeDisabled();
    await phone.getByRole('button',{name:'Reservar bloque'}).click();
    await phone.getByLabel('Inicio de hoy').fill('13:00');
    await phone.getByLabel('Fin de hoy').fill('13:30');
    await phone.getByRole('button',{name:'Confirmar reserva'}).click();
    await expect(phone.getByRole('listitem')).toContainText('13:00–13:30');
    await expect(row).not.toContainText('Reservado');
    await desk.context().setOffline(false);
    await expect(row).toContainText('13:00–13:30');
    await expect(row).toContainText('Pendiente');
    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    let hold = true;
    await desk.route('**/changes',async route => {
      if (!hold) return route.fallback();
      hold = false;
      const response = await route.fetch();
      expect(await response.json()).toEqual(expect.arrayContaining([
        expect.objectContaining({task:expect.objectContaining({title:'Muestra de Ana'})})
      ]));
      held.resolve();
      await release.promise;
      await route.fulfill({response,headers:{...response.headers(),'x-lab-delayed':'yes'}});
    });
    await held.promise;
    await desk.getByRole('button',{name:'Cerrar sesión'}).click();
    await expect(desk.getByRole('listitem')).toHaveCount(0);
    await desk.evaluate(() => {
      window.mixed = false;
      new MutationObserver(() => { if (document.body.innerText.includes('Muestra de Ana')) window.mixed = true; })
        .observe(document.body,{childList:true,subtree:true,characterData:true});
    });
    await desk.getByRole('button',{name:'Abrir sesión de prueba'}).click();
    await expect(desk.getByRole('listitem')).toHaveText(/Pedido de Bruno/);
    const delivered = desk.waitForResponse(r => r.url() === url+'/changes' && r.headers()['x-lab-delayed'] === 'yes');
    release.resolve();
    await delivered;
    await desk.waitForResponse(r => r.url() === url+'/changes' && r.status() === 200);
    await expect(desk.getByRole('listitem')).toHaveCount(1);
    await expect(desk.getByRole('listitem')).toContainText('Pedido de Bruno');
    expect(await desk.evaluate(() => window.mixed)).toBe(false);
    console.log('OK · lectura automática, corte y reconexión, reserva pendiente, cambio de sesión y respuesta previa descartada.');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
