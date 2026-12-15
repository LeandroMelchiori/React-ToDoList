const {chromium, expect} = require('@playwright/test');
const {readFileSync} = require('node:fs');
const {url, tokens} = JSON.parse(readFileSync(0, 'utf8'));
async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    async function profile(token, viewport) {
      const context = await browser.newContext({viewport, serviceWorkers:'block'});
      // El runner equivale a una sesión preestablecida; ninguna respuesta se simula.
      await context.route('**/*', route => {
        const address = new URL(route.request().url());
        if (address.origin !== url) return route.abort();
        const headers = route.request().headers();
        if (['/tasks','/blocks','/changes'].includes(address.pathname)) headers.authorization = 'Bearer ' + token;
        return route.continue({headers});
      });
      const page = await context.newPage();
      await page.goto(url);
      await expect(page.getByRole('status')).toHaveText('Agenda actualizada.');
      return page;
    }
    const phone = await profile(tokens[0], {width:390,height:844});
    const desk = await profile(tokens[1], {width:1440,height:900});
    const other = await profile(tokens[2], {width:390,height:844});
    async function create(page, name) {
      await page.getByRole('button',{name:'＋ Crear'}).click();
      await page.getByLabel('Nombre').fill(name);
      await page.getByRole('button',{name:'Crear tarea',exact:true}).click();
      await expect(page.getByRole('listitem').filter({hasText:name})).toBeVisible();
    }
    async function update(page) {
      const response = page.waitForResponse(r => new URL(r.url()).pathname === '/changes' && r.status() === 200);
      await page.getByRole('button',{name:'Actualizar agenda'}).click();
      await response;
    }
    await create(phone,'Preparar muestra de Ana');
    await update(desk);
    const task = desk.getByRole('listitem').filter({hasText:'Preparar muestra de Ana'});
    await expect(task).toContainText('Pendiente');
    await phone.getByRole('button',{name:'Reservar bloque'}).click();
    await phone.getByLabel('Inicio de hoy').fill('13:00');
    await phone.getByLabel('Fin de hoy').fill('13:30');
    await phone.getByRole('button',{name:'Confirmar reserva'}).click();
    await expect(phone.getByRole('listitem')).toContainText('Reservado · 13:00–13:30');
    await update(desk);
    await expect(task).toContainText('Reservado · 13:00–13:30');
    await expect(task).toContainText('Pendiente');
    await desk.reload();
    await expect(task).toContainText('13:00–13:30');
    await other.reload();
    await expect(other.getByRole('status')).toHaveText('Agenda actualizada.');
    await expect(other.getByRole('listitem')).toHaveCount(0);
    await create(other,'Entrega de Bruno');
    await expect(other.getByRole('listitem')).toHaveCount(1);
    await expect(other.getByText('Preparar muestra de Ana',{exact:true})).toHaveCount(0);
    await desk.reload();
    await expect(task).toContainText('Pendiente');
    await expect(desk.getByRole('listitem')).toHaveCount(1);
    console.log('OK · móvil crea y reserva, escritorio lee el bloque pendiente tras recarga, Bruno y Ana solo ven su agenda.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
