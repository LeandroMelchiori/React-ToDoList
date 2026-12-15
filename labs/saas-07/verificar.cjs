const { chromium, expect } = require('@playwright/test');
const {readFileSync} = require('node:fs');
const {url,tokens} = JSON.parse(readFileSync(0,'utf8'));
const interactive = process.env.DEMO === '1';
async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined,headless:!interactive});
  try {
    async function profile(token,width,height) {
      const ctx = await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
      await ctx.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
      const page = await ctx.newPage();
      await page.exposeBinding('takeLabSession', ({frame}) => frame.url() === url+'/' ? token : null);
      await page.goto(url);
      await expect(page.getByRole('status')).toHaveText('Agenda actualizada.');
      return page;
    }
    const phone = await profile(tokens[0],390,844);
    const desk = await profile(tokens[1],1440,900);
    const row = (page,title) => page.getByRole('listitem').filter({hasText:title});
    async function create(page,title) {
      await page.getByRole('button',{name:'＋ Crear'}).click();
      await page.getByLabel('Nombre').fill(title);
      await page.getByRole('button',{name:'Crear tarea',exact:true}).click();
      await expect(row(page,title)).toBeVisible();
    }
    async function open(page,title) {
      await row(page,title).getByRole('button',{name:'Encontrar tiempo'}).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByLabel('Duración')).toBeFocused();
    }
    async function search(page) {
      await page.getByRole('button',{name:'Buscar huecos'}).click();
    }
    await expect(phone.getByText('Todavía no tenés tareas para hoy.')).toBeVisible();
    await create(phone,'Diseñar muestra');
    await create(desk,'Enviar propuesta');
    if (interactive) await desk.pause();
    await open(phone,'Diseñar muestra');
    await phone.getByLabel('Duración').selectOption('120');
    await search(phone);
    await expect(phone.getByText(/No hay huecos/)).toBeVisible();
    await phone.getByLabel('Fecha límite').fill('2026-12-16');
    await search(phone);
    await expect(phone.getByRole('radio').first()).toHaveAccessibleName(/2026-12-16/);
    await phone.keyboard.press('Escape');
    await expect(row(phone,'Diseñar muestra')).not.toContainText('Reservado');
    await open(phone,'Diseñar muestra');
    await search(phone);
    const options = phone.getByRole('radio');
    await expect(options).toHaveCount(3);
    await expect(options.first()).toHaveAccessibleName(/09:30–10:00.*30 min libres/);
    await expect(options.nth(1)).toHaveAccessibleName(/10:30–11:00/);
    await expect(options.first()).toBeFocused();
    expect(await phone.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
    await open(desk,'Enviar propuesta');
    await search(desk);
    await desk.getByRole('button',{name:'Confirmar reserva'}).click();
    await expect(row(desk,'Enviar propuesta')).toContainText('09:30–10:00');
    await phone.getByRole('button',{name:'Confirmar reserva'}).click();
    await expect(phone.getByRole('alert')).toContainText('Buscá un nuevo hueco');
    await expect(row(phone,'Diseñar muestra')).not.toContainText('Reservado');
    await search(phone);
    await expect(options.first()).toHaveAccessibleName(/10:30–11:00/);
    await phone.keyboard.press('Tab');
    await phone.keyboard.press('Tab');
    await expect(phone.getByRole('button',{name:'Confirmar reserva'})).toBeFocused();
    await phone.keyboard.press('Enter');
    await expect(row(desk,'Diseñar muestra')).toContainText('10:30–11:00');
    await expect(row(desk,'Diseñar muestra')).toContainText('Pendiente');
    await expect(row(phone,'Enviar propuesta')).toContainText('Pendiente');
    console.log('OK · vacío, límite, tres opciones, teclado, cancelación, conflicto y reserva visible entre perfiles.');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
